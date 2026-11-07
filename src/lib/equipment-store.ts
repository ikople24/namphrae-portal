// src/lib/equipment-store.ts
// ข้อมูลระบบยืม–คืนครุภัณฑ์ — Mongo `equipment*` | ไฟล์ data/equipment-*.json (dev fallback) — SERVER ONLY
// กันยืมเกินด้วยตัวนับ Asset.onLoan + อัปเดตแบบมีเงื่อนไขทีละเอกสาร ไม่พึ่ง transaction
// (สเปก 2026-11-07 ข้อ 2) · dev fallback อ่าน–ตรวจ–เขียนไม่มี lock เหมือน file-library-store.ts

import crypto from 'node:crypto';
import type { Collection, Document, Filter, OptionalUnlessRequiredId } from 'mongodb';
import { getDb, isMongoConfigured } from '@/lib/mongodb';
import { cacheUntilRejected } from '@/lib/promise-cache';
import { readJsonArray, writeJsonArray } from '@/lib/saraban-file';
import {
  byCode,
  canReserve,
  canReturn,
  isDuplicateKeyError,
  joinLoans,
  joinReturns,
  nowBangkok,
  reserveThenInsert,
  summarize,
  toAssetView,
} from '@/lib/equipment';
import type { AssetInput, BorrowerInput, LoanInput, ReturnInput } from '@/lib/equipment-schema';
import type {
  Actor,
  Asset,
  AssetView,
  AuditAction,
  AuditEntry,
  Borrower,
  EquipmentReturn,
  EquipmentSummary,
  Loan,
  LoanView,
  ReturnView,
} from '@/types/equipment';

/** error ที่ route แปลงเป็น { error: code } ตาม status */
export class EquipmentError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, status: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

const notFound = () => new EquipmentError('not_found', 404);

// ---- ที่เก็บ ----------------------------------------------------------------

type Kind = 'assets' | 'borrowers' | 'loans' | 'returns' | 'audit';

const COLLECTIONS: Record<Kind, string> = {
  assets: 'equipmentAssets',
  borrowers: 'equipmentBorrowers',
  loans: 'equipmentLoans',
  returns: 'equipmentReturns',
  audit: 'equipmentAudit',
};

const FILES: Record<Kind, string> = {
  assets: 'equipment-assets.json',
  borrowers: 'equipment-borrowers.json',
  loans: 'equipment-loans.json',
  returns: 'equipment-returns.json',
  audit: 'equipment-audit.json',
};

const INDEXES: Record<Kind, { key: Record<string, 1 | -1>; unique?: true }[]> = {
  assets: [{ key: { id: 1 }, unique: true }, { key: { code: 1 }, unique: true }],
  borrowers: [{ key: { id: 1 }, unique: true }],
  loans: [{ key: { id: 1 }, unique: true }, { key: { createdAt: -1 } }, { key: { assetId: 1 } }],
  returns: [{ key: { id: 1 }, unique: true }, { key: { createdAt: -1 } }],
  audit: [{ key: { at: -1 } }],
};

const indexed = new Map<Kind, Promise<void>>();
const NO_ID = { projection: { _id: 0 } } as const;

async function collection<T extends Document>(kind: Kind): Promise<Collection<T>> {
  const col = (await getDb()).collection<T>(COLLECTIONS[kind]);
  await cacheUntilRejected(
    () => indexed.get(kind),
    (value) => {
      if (value) indexed.set(kind, value);
      else indexed.delete(kind);
    },
    async () => {
      for (const { key, unique } of INDEXES[kind]) {
        await col.createIndex(key, unique ? { unique } : {});
      }
    }
  );
  return col;
}

async function readAll<T extends Document>(kind: Kind): Promise<T[]> {
  if (isMongoConfigured()) {
    const docs = await (await collection<T>(kind)).find({}, NO_ID).toArray();
    return docs as unknown as T[];
  }
  return readJsonArray<T>(FILES[kind]);
}

async function findById<T extends Document & { id: string }>(kind: Kind, id: string): Promise<T | null> {
  if (isMongoConfigured()) {
    const doc = await (await collection<T>(kind)).findOne({ id } as Filter<T>, NO_ID);
    return doc as T | null;
  }
  return (await readJsonArray<T>(FILES[kind])).find((r) => r.id === id) ?? null;
}

async function insertRow<T extends Document>(kind: Kind, row: T): Promise<void> {
  if (isMongoConfigured()) {
    // spread เพื่อไม่ให้ driver แปะ _id ลงบน object ของผู้เรียก (แนวเดียวกับ file-library-store)
    await (await collection<T>(kind)).insertOne({ ...row } as unknown as OptionalUnlessRequiredId<T>);
    return;
  }
  const rows = await readJsonArray<T>(FILES[kind]);
  rows.push(row);
  await writeJsonArray(FILES[kind], rows);
}

const newId = () => crypto.randomUUID();

async function audit(actor: Actor, action: AuditAction, details: string): Promise<void> {
  const entry: AuditEntry = {
    id: newId(),
    at: new Date().toISOString(),
    userId: actor.userId,
    ...(actor.email ? { email: actor.email } : {}),
    action,
    details,
  };
  // บันทึกหลักสำเร็จไปแล้ว — audit ล้มต้องไม่ทำให้ผู้ใช้เห็นว่าการบันทึกล้ม
  await insertRow('audit', entry).catch((err) =>
    console.error('equipment audit: บันทึกไม่สำเร็จ', action, details, err)
  );
}

// ---- ครุภัณฑ์ ----------------------------------------------------------------

export async function listAssets(): Promise<AssetView[]> {
  return (await readAll<Asset>('assets')).sort(byCode).map(toAssetView);
}

export async function createAsset(input: AssetInput, actor: Actor): Promise<AssetView> {
  const asset: Asset = { id: newId(), ...input, onLoan: 0, createdAt: new Date().toISOString() };
  if (isMongoConfigured()) {
    try {
      await insertRow('assets', asset);
    } catch (err) {
      if (isDuplicateKeyError(err)) throw new EquipmentError('duplicate_code', 409);
      throw err;
    }
  } else {
    const rows = await readJsonArray<Asset>(FILES.assets);
    if (rows.some((a) => a.code === asset.code)) throw new EquipmentError('duplicate_code', 409);
    rows.push(asset);
    await writeJsonArray(FILES.assets, rows);
  }
  await audit(actor, 'create-asset', asset.code);
  return toAssetView(asset);
}

/** แก้ได้ทุกช่องยกเว้น onLoan · จำนวนใหม่ต้องไม่ต่ำกว่ายอดยืมค้าง (เงื่อนไขอยู่ใน filter) */
export async function updateAsset(id: string, input: AssetInput, actor: Actor): Promise<AssetView> {
  let updated: Asset | null;
  if (isMongoConfigured()) {
    const col = await collection<Asset>('assets');
    try {
      updated = await col.findOneAndUpdate(
        { id, onLoan: { $lte: input.quantity } },
        { $set: input },
        { returnDocument: 'after', ...NO_ID }
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) throw new EquipmentError('duplicate_code', 409);
      throw err;
    }
    if (!updated) {
      const exists = await col.countDocuments({ id }, { limit: 1 });
      throw exists ? new EquipmentError('qty_below_on_loan', 400) : notFound();
    }
  } else {
    const rows = await readJsonArray<Asset>(FILES.assets);
    const row = rows.find((a) => a.id === id);
    if (!row) throw notFound();
    if (row.onLoan > input.quantity) throw new EquipmentError('qty_below_on_loan', 400);
    if (rows.some((a) => a.id !== id && a.code === input.code)) {
      throw new EquipmentError('duplicate_code', 409);
    }
    Object.assign(row, input);
    await writeJsonArray(FILES.assets, rows);
    updated = row;
  }
  await audit(actor, 'update-asset', updated.code);
  return toAssetView(updated);
}

/** จองยอด onLoan += qty เมื่อยังพอเท่านั้น · false = ไม่พบหรือไม่พอ */
async function reserveAsset(assetId: string, qty: number): Promise<boolean> {
  if (isMongoConfigured()) {
    const updated = await (await collection<Asset>('assets')).findOneAndUpdate(
      { id: assetId, $expr: { $lte: [{ $add: ['$onLoan', qty] }, '$quantity'] } },
      { $inc: { onLoan: qty } }
    );
    return Boolean(updated);
  }
  const rows = await readJsonArray<Asset>(FILES.assets);
  const asset = rows.find((a) => a.id === assetId);
  if (!asset || !canReserve(asset, qty)) return false;
  asset.onLoan += qty;
  await writeJsonArray(FILES.assets, rows);
  return true;
}

/** คืนยอด onLoan -= qty · ไม่ปล่อยให้ติดลบ (dev clamp ที่ 0 เหมือนกัน) — ไม่ match = ตัวนับเพี้ยน log ไว้ */
async function releaseAsset(assetId: string, qty: number): Promise<void> {
  if (isMongoConfigured()) {
    const result = await (await collection<Asset>('assets')).updateOne(
      { id: assetId, onLoan: { $gte: qty } },
      { $inc: { onLoan: -qty } }
    );
    if (result.matchedCount === 0) {
      console.error('releaseAsset: ไม่พบครุภัณฑ์หรือ onLoan น้อยกว่ายอดที่คืน', { assetId, qty });
    }
    return;
  }
  const rows = await readJsonArray<Asset>(FILES.assets);
  const asset = rows.find((a) => a.id === assetId);
  if (!asset) return;
  asset.onLoan = Math.max(0, asset.onLoan - qty);
  await writeJsonArray(FILES.assets, rows);
}

// ---- ผู้ยืม -------------------------------------------------------------------

export async function listBorrowers(): Promise<Borrower[]> {
  return (await readAll<Borrower>('borrowers')).sort((a, b) => a.name.localeCompare(b.name, 'th'));
}

export async function createBorrower(input: BorrowerInput, actor: Actor): Promise<Borrower> {
  const borrower: Borrower = { id: newId(), ...input };
  await insertRow('borrowers', borrower);
  await audit(actor, 'create-borrower', borrower.name);
  return borrower;
}

export async function updateBorrower(id: string, input: BorrowerInput, actor: Actor): Promise<Borrower> {
  let updated: Borrower | null;
  if (isMongoConfigured()) {
    updated = await (await collection<Borrower>('borrowers')).findOneAndUpdate(
      { id },
      { $set: input },
      { returnDocument: 'after', ...NO_ID }
    );
  } else {
    const rows = await readJsonArray<Borrower>(FILES.borrowers);
    const row = rows.find((b) => b.id === id);
    if (row) {
      Object.assign(row, input);
      await writeJsonArray(FILES.borrowers, rows);
    }
    updated = row ?? null;
  }
  if (!updated) throw notFound();
  await audit(actor, 'update-borrower', updated.name);
  return updated;
}

// ---- ยืม --------------------------------------------------------------------

async function loadJoinSources(): Promise<[Loan[], Asset[], Borrower[]]> {
  return Promise.all([readAll<Loan>('loans'), readAll<Asset>('assets'), readAll<Borrower>('borrowers')]);
}

export async function listLoans(): Promise<LoanView[]> {
  const [loans, assets, borrowers] = await loadJoinSources();
  return joinLoans(loans, assets, borrowers, nowBangkok());
}

export async function getSummary(): Promise<EquipmentSummary> {
  const [loans, assets, borrowers] = await loadJoinSources();
  return summarize(assets, joinLoans(loans, assets, borrowers, nowBangkok()));
}

export async function createLoan(input: LoanInput, actor: Actor): Promise<Loan> {
  if (input.dueAt < input.borrowedAt) throw new EquipmentError('due_before_borrow', 400);
  const [asset, borrower] = await Promise.all([
    findById<Asset>('assets', input.assetId),
    findById<Borrower>('borrowers', input.borrowerId),
  ]);
  if (!asset || !borrower) throw notFound();

  const loan: Loan = {
    id: newId(),
    ...input,
    returned: 0,
    createdBy: actor,
    createdAt: new Date().toISOString(),
  };
  const created = await reserveThenInsert({
    reserve: () => reserveAsset(loan.assetId, loan.qty),
    insert: async () => {
      await insertRow('loans', loan);
      return loan;
    },
    release: () => releaseAsset(loan.assetId, loan.qty),
  });
  if (!created) throw new EquipmentError('not_enough_available', 400);

  await audit(actor, 'create-loan', `${asset.code} ×${loan.qty} → ${borrower.name}`);
  return created;
}

// ---- คืน --------------------------------------------------------------------

/** returned += qty เมื่อไม่เกินยอดยืมเท่านั้น · false = เกินยอดค้าง */
async function takeReturn(loanId: string, qty: number): Promise<boolean> {
  if (isMongoConfigured()) {
    const updated = await (await collection<Loan>('loans')).findOneAndUpdate(
      { id: loanId, $expr: { $lte: [{ $add: ['$returned', qty] }, '$qty'] } },
      { $inc: { returned: qty } }
    );
    return Boolean(updated);
  }
  const rows = await readJsonArray<Loan>(FILES.loans);
  const loan = rows.find((l) => l.id === loanId);
  if (!loan || !canReturn(loan, qty)) return false;
  loan.returned += qty;
  await writeJsonArray(FILES.loans, rows);
  return true;
}

/** ย้อน takeReturn เมื่อบันทึกประวัติคืนไม่สำเร็จ — ผู้ใช้กดส่งซ้ำได้โดยยอดไม่ถูกนับสองครั้ง */
async function untakeReturn(loanId: string, qty: number): Promise<void> {
  if (isMongoConfigured()) {
    await (await collection<Loan>('loans')).updateOne(
      { id: loanId, returned: { $gte: qty } },
      { $inc: { returned: -qty } }
    );
    return;
  }
  const rows = await readJsonArray<Loan>(FILES.loans);
  const loan = rows.find((l) => l.id === loanId);
  if (!loan) return;
  loan.returned = Math.max(0, loan.returned - qty);
  await writeJsonArray(FILES.loans, rows);
}

export async function listReturns(): Promise<ReturnView[]> {
  const [returns, [loans, assets, borrowers]] = await Promise.all([
    readAll<EquipmentReturn>('returns'),
    loadJoinSources(),
  ]);
  return joinReturns(returns, loans, assets, borrowers);
}

export async function createReturn(input: ReturnInput, actor: Actor): Promise<EquipmentReturn> {
  const loan = await findById<Loan>('loans', input.loanId);
  if (!loan) throw notFound();
  if (input.returnedAt < loan.borrowedAt) throw new EquipmentError('return_before_borrow', 400);

  if (!(await takeReturn(loan.id, input.qty))) {
    throw new EquipmentError('return_exceeds_outstanding', 400);
  }

  const record: EquipmentReturn = {
    id: newId(),
    ...input,
    receivedBy: actor,
    createdAt: new Date().toISOString(),
  };
  // บันทึกประวัติก่อนแล้วค่อยคืนยอดครุภัณฑ์:
  // - บันทึกประวัติล้ม → ย้อนยอดคืนในรายการยืม แล้วโยน error (กดซ้ำได้ ไม่นับซ้ำ)
  // - คืนยอดครุภัณฑ์ล้ม → การคืนสำเร็จแล้วจริง ไม่โยน (ไม่ชวนกดซ้ำ) · onLoan สูงกว่าจริง
  //   = ทิศปลอดภัย (ยืมได้น้อยลง ไม่ใช่ยืมเกิน) log ไว้ไล่แก้มือ
  try {
    await insertRow('returns', record);
  } catch (err) {
    await untakeReturn(loan.id, input.qty).catch((undoErr) =>
      console.error(
        'createReturn: บันทึกประวัติคืนไม่สำเร็จ และย้อนยอดคืนในรายการยืมไม่สำเร็จ',
        { loanId: loan.id, qty: input.qty },
        undoErr
      )
    );
    throw err;
  }
  try {
    await releaseAsset(loan.assetId, input.qty);
  } catch (err) {
    console.error(
      'createReturn: บันทึกการคืนแล้ว แต่คืนยอดครุภัณฑ์ (onLoan) ไม่สำเร็จ',
      { loanId: loan.id, assetId: loan.assetId, qty: input.qty },
      err
    );
  }

  const asset = await findById<Asset>('assets', loan.assetId);
  await audit(actor, 'return', `${asset?.code ?? loan.assetId} ×${input.qty}`);
  return record;
}

// ---- audit ------------------------------------------------------------------

export async function listAudit(limit = 200): Promise<AuditEntry[]> {
  if (isMongoConfigured()) {
    const docs = await (await collection<AuditEntry>('audit'))
      .find({}, NO_ID)
      .sort({ at: -1 })
      .limit(limit)
      .toArray();
    return docs as unknown as AuditEntry[];
  }
  return (await readJsonArray<AuditEntry>(FILES.audit))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}
