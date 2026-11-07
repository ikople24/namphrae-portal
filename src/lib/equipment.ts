// src/lib/equipment.ts
// ตรรกะของระบบยืม–คืนครุภัณฑ์ (สเปก 2026-11-07) — client-safe บริสุทธิ์ ไม่ import mongo/fs
// store (equipment-store.ts) เรียกการตัดสินจากที่นี่ เพื่อให้เทสต์ได้โดยไม่มี DB

import { LOCAL_DATETIME } from '@/lib/equipment-schema';
import { thaiDate } from '@/lib/saraban-view';
import type {
  Actor,
  Asset,
  AssetView,
  AuditAction,
  Borrower,
  EquipmentReturn,
  EquipmentSummary,
  ExportType,
  Loan,
  LoanView,
  ReturnView,
} from '@/types/equipment';

const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;
const MISSING = '(ไม่พบ)';
export const RECENT_LIMIT = 12;

// ---- เวลา ------------------------------------------------------------------

/** ตอนนี้เป็น 'YYYY-MM-DDTHH:mm' เวลาไทย — คำนวณจาก UTC ไม่พึ่ง timezone ของเครื่อง */
export function nowBangkok(now: Date = new Date()): string {
  return new Date(now.getTime() + BANGKOK_OFFSET_MS).toISOString().slice(0, 16);
}

/** '2026-11-07T14:30' → '7 พ.ย. 2569 14:30' · ผิดรูป → '' */
export function formatLocalDateTime(value: string): string {
  if (!LOCAL_DATETIME.test(value ?? '')) return '';
  const date = thaiDate(value.slice(0, 10));
  return date ? `${date} ${value.slice(11, 16)}` : '';
}

/** ยังค้างและเลยกำหนดแล้ว — พอดีนาทีกำหนดยังไม่นับว่าเกิน (เหมือนแอปเดิม) */
export function isOverdue(loan: Pick<Loan, 'qty' | 'returned' | 'dueAt'>, now: string): boolean {
  return loan.qty - loan.returned > 0 && loan.dueAt < now;
}

// ---- ยอด -------------------------------------------------------------------

export function availableOf(asset: Pick<Asset, 'quantity' | 'onLoan'>): number {
  return Math.max(0, asset.quantity - asset.onLoan);
}

/** เงื่อนไขเดียวกับ filter $expr ของ Mongo ใน store */
export function canReserve(asset: Pick<Asset, 'quantity' | 'onLoan'>, qty: number): boolean {
  return asset.onLoan + qty <= asset.quantity;
}

export function canReturn(loan: Pick<Loan, 'qty' | 'returned'>, qty: number): boolean {
  return loan.returned + qty <= loan.qty;
}

/**
 * จองยอด → insert · จองไม่ได้ = null · insert ล้ม = คืนยอดที่จอง แล้วโยน error เดิม
 * (คืนยอดล้มด้วย = log ไว้ ยังโยน error ของ insert — ผู้ใช้ต้องรู้ว่าการยืมไม่สำเร็จ)
 */
export async function reserveThenInsert<T>(steps: {
  reserve: () => Promise<boolean>;
  insert: () => Promise<T>;
  release: () => Promise<void>;
}): Promise<T | null> {
  if (!(await steps.reserve())) return null;
  try {
    return await steps.insert();
  } catch (err) {
    await steps
      .release()
      .catch((releaseErr) =>
        console.error('reserveThenInsert: คืนยอดที่จองไว้ไม่สำเร็จ onLoan อาจสูงกว่าจริง', releaseErr)
      );
    throw err;
  }
}

// ---- มุมมอง ----------------------------------------------------------------

export function byCode(a: Pick<Asset, 'code'>, b: Pick<Asset, 'code'>): number {
  return a.code.localeCompare(b.code, 'th', { numeric: true });
}

export function newestFirst(
  a: { createdAt: string; id: string },
  b: { createdAt: string; id: string }
): number {
  return b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);
}

export function toAssetView(asset: Asset): AssetView {
  return { ...asset, available: availableOf(asset) };
}

export function joinLoans(
  loans: Loan[],
  assets: Asset[],
  borrowers: Borrower[],
  now: string
): LoanView[] {
  const assetById = new Map(assets.map((a) => [a.id, a]));
  const borrowerById = new Map(borrowers.map((b) => [b.id, b]));
  return [...loans].sort(newestFirst).map((loan) => {
    const asset = assetById.get(loan.assetId);
    const borrower = borrowerById.get(loan.borrowerId);
    return {
      ...loan,
      assetCode: asset?.code ?? '',
      assetName: asset?.name ?? MISSING,
      unit: asset?.unit ?? '',
      borrowerName: borrower?.name ?? MISSING,
      department: borrower?.department ?? '',
      outstanding: loan.qty - loan.returned,
      overdue: isOverdue(loan, now),
    };
  });
}

export function joinReturns(
  returns: EquipmentReturn[],
  loans: Loan[],
  assets: Asset[],
  borrowers: Borrower[]
): ReturnView[] {
  const loanById = new Map(loans.map((l) => [l.id, l]));
  const assetById = new Map(assets.map((a) => [a.id, a]));
  const borrowerById = new Map(borrowers.map((b) => [b.id, b]));
  return [...returns].sort(newestFirst).map((ret) => {
    const loan = loanById.get(ret.loanId);
    const asset = loan ? assetById.get(loan.assetId) : undefined;
    const borrower = loan ? borrowerById.get(loan.borrowerId) : undefined;
    return {
      ...ret,
      assetCode: asset?.code ?? '',
      assetName: asset?.name ?? MISSING,
      borrowerName: borrower?.name ?? MISSING,
    };
  });
}

/** loans ต้องเรียงใหม่ก่อนแล้ว (ผลของ joinLoans) */
export function summarize(assets: Asset[], loans: LoanView[]): EquipmentSummary {
  const open = loans.filter((l) => l.outstanding > 0);
  return {
    assets: assets.length,
    total: assets.reduce((sum, a) => sum + a.quantity, 0),
    available: assets.reduce((sum, a) => sum + availableOf(a), 0),
    borrowed: open.reduce((sum, l) => sum + l.outstanding, 0),
    overdue: open.filter((l) => l.overdue).length,
    recent: open.slice(0, RECENT_LIMIT),
  };
}

export function matchesSearch(fields: (string | undefined)[], term: string): boolean {
  const t = term.trim().toLocaleLowerCase('th');
  if (!t) return true;
  return fields.some((f) => (f ?? '').toLocaleLowerCase('th').includes(t));
}

// ---- CSV -------------------------------------------------------------------

export const EXPORT_TYPES: readonly ExportType[] = ['assets', 'borrowers', 'loans', 'returns'];

export function isExportType(value: unknown): value is ExportType {
  return typeof value === 'string' && (EXPORT_TYPES as readonly string[]).includes(value);
}

export function exportFileName(type: ExportType, today: string): string {
  return `equipment-${type}-${today}.csv`;
}

// ค่าที่ขึ้นต้นด้วยอักขระเหล่านี้ Excel/Sheets ตีความเป็นสูตร — เติม ' นำหน้า (เหมือนแอปเดิม)
const CSV_FORMULA = /^[=+\-@\t\r]/;

function csvCell(value: unknown): string {
  let s = value == null ? '' : String(value);
  if (CSV_FORMULA.test(s)) s = `'${s}`;
  return `"${s.replaceAll('"', '""')}"`;
}

/** BOM นำหน้าให้ Excel อ่าน UTF-8 ถูก · ไม่มีแถว = BOM + หัวคอลัมน์ */
/** ขอบช่อง datetime-local ฝั่ง browser — ตรงกับ isLocalDateTime (ปี ค.ศ. 1900–2100) กันกรอกปี พ.ศ. */
export const DATETIME_MIN = '1900-01-01T00:00';
export const DATETIME_MAX = '2100-12-31T23:59';

export function toCsv(header: string[], rows: unknown[][]): string {
  return '\uFEFF' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}

const csvDateTime = (value: string) => value.replace('T', ' ');

export function assetsCsv(assets: AssetView[]): string {
  return toCsv(
    ['รหัส', 'ชื่อครุภัณฑ์', 'ประเภท', 'หน่วยนับ', 'จำนวนทั้งหมด', 'พร้อมให้ยืม', 'ที่เก็บ', 'สภาพ', 'หมายเหตุ'],
    assets.map((a) => [a.code, a.name, a.category, a.unit, a.quantity, a.available, a.location, a.condition, a.note])
  );
}

export function borrowersCsv(borrowers: Borrower[]): string {
  return toCsv(
    ['ชื่อ', 'หน่วยงาน', 'โทรศัพท์', 'หมายเหตุ'],
    borrowers.map((b) => [b.name, b.department, b.phone, b.note])
  );
}

export function loansCsv(loans: LoanView[]): string {
  return toCsv(
    [
      'เลขรายการยืม', 'รหัสครุภัณฑ์', 'ชื่อครุภัณฑ์', 'ผู้ยืม', 'หน่วยงาน', 'จำนวนยืม', 'คืนแล้ว',
      'ค้างคืน', 'วันเวลายืม', 'กำหนดคืน', 'สถานที่', 'วัตถุประสงค์', 'หมายเหตุ', 'เกินกำหนด', 'ผู้บันทึก',
    ],
    loans.map((l) => [
      l.id, l.assetCode, l.assetName, l.borrowerName, l.department, l.qty, l.returned,
      l.outstanding, csvDateTime(l.borrowedAt), csvDateTime(l.dueAt), l.place, l.purpose, l.note,
      l.overdue ? 'ใช่' : '', l.createdBy.email ?? l.createdBy.userId,
    ])
  );
}

export function returnsCsv(returns: ReturnView[]): string {
  return toCsv(
    ['เลขรายการยืม', 'รหัสครุภัณฑ์', 'ชื่อครุภัณฑ์', 'ผู้ยืม', 'จำนวนคืน', 'วันเวลาคืน', 'สภาพ', 'หมายเหตุ', 'ผู้รับคืน'],
    returns.map((r) => [
      r.loanId, r.assetCode, r.assetName, r.borrowerName, r.qty, csvDateTime(r.returnedAt),
      r.condition, r.note, r.receivedBy.email ?? r.receivedBy.userId,
    ])
  );
}

// ---- อื่น ๆ -----------------------------------------------------------------

/** ไม่ใส่ email เมื่อไม่มี — Mongo driver เก็บ undefined เป็น null */
export function toActor(identity: { userId: string; email?: string }): Actor {
  return identity.email ? { userId: identity.userId, email: identity.email } : { userId: identity.userId };
}

export function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;
}

export const AUDIT_LABELS: Record<AuditAction, string> = {
  'create-asset': 'เพิ่มครุภัณฑ์',
  'update-asset': 'แก้ไขครุภัณฑ์',
  'create-borrower': 'เพิ่มผู้ยืม',
  'update-borrower': 'แก้ไขผู้ยืม',
  'create-loan': 'ยืม',
  return: 'รับคืน',
};

// Map ไม่ใช่ object literal — ERROR_MESSAGES['constructor'] ของ object literal คืนฟังก์ชันของ
// Object.prototype (บทเรียนเดียวกับ file-library.ts)
const ERROR_MESSAGES = new Map<string, string>([
  ['invalid_input', 'กรุณากรอกข้อมูลให้ถูกต้อง'],
  ['due_before_borrow', 'กำหนดคืนต้องไม่ก่อนวันยืม'],
  ['not_enough_available', 'จำนวนคงเหลือไม่เพียงพอ'],
  ['qty_below_on_loan', 'จำนวนใหม่ต่ำกว่าจำนวนที่ยืมค้าง'],
  ['return_exceeds_outstanding', 'จำนวนคืนเกินยอดค้าง'],
  ['return_before_borrow', 'วันที่คืนต้องไม่ก่อนวันยืม'],
  ['not_found', 'ไม่พบข้อมูล อาจถูกแก้ไขไปแล้ว ลองรีเฟรช'],
  ['duplicate_code', 'รหัสครุภัณฑ์ซ้ำในระบบ'],
  ['feature_denied', 'คุณไม่มีสิทธิ์ใช้ระบบยืม–คืนครุภัณฑ์'],
]);

export function equipmentErrorMessage(code: string | undefined): string {
  return (code && ERROR_MESSAGES.get(code)) || 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง';
}
