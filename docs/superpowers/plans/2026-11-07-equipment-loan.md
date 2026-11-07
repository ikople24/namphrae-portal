# ยืม–คืนครุภัณฑ์ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** นำระบบยืม–คืนครุภัณฑ์ (แอป `equipment-loan` เดิม Node + SQLite) เข้ามาเป็นหน้าย่อยของ portal ใต้ `/admin/equipment` โดยใช้ล็อกอิน (Clerk) และสิทธิ์รายฟีเจอร์ของ portal แทนระบบบัญชีเดิม

**Architecture:** ฟีเจอร์ใหม่ `equipment` ใน `user-access.ts` · ข้อมูล 5 collection ใน Mongo (dev fallback เป็นไฟล์ JSON ผ่าน `readJsonArray`/`writeJsonArray`) · กันยืมเกินด้วยตัวนับ `Asset.onLoan` + อัปเดตแบบมีเงื่อนไขทีละเอกสาร · ตรรกะบริสุทธิ์ทั้งหมดอยู่ใน `src/lib/equipment.ts` / `equipment-schema.ts` (เทสต์ได้โดยไม่มี DB) · API ใต้ `/api/admin/equipment/*` guard ด้วย `requireFeature('equipment')` · หน้าจอ 6 หน้าใน `AdminLayout` พร้อมแถบแท็บ

**Tech Stack:** Next.js 16 Pages Router · React 19 · SWR · zod 4 · MongoDB driver 7 · Tailwind 4 · vitest

**สเปก:** [docs/superpowers/specs/2026-11-07-equipment-loan-design.md](../specs/2026-11-07-equipment-loan-design.md)

**Branch:** `feat/equipment-loan` (แตกจาก `main` แล้ว)

---

## ข้อควรรู้ก่อนเริ่ม

- `AGENTS.md`: Next เวอร์ชันนี้มี breaking changes — ถ้าจะใช้ API ของ Next ที่ไม่มีในโค้ดเดิม ให้อ่าน `node_modules/next/dist/docs/` ก่อน แผนนี้ใช้เฉพาะแพทเทิร์นที่มีอยู่แล้วใน repo (API routes ของ Pages Router, `getServerSideProps`, `next/link`, `next/router`)
- vitest ครอบเฉพาะ logic บริสุทธิ์ (`vitest.config.ts`: ไม่มี DB/network) — **ห้ามวางไฟล์เทสต์ใต้ `src/pages/**`** (จะกลายเป็น route)
- `api-guard-coverage.test.ts` เดินทุกไฟล์ใต้ `src/pages/api/admin` และตกถ้าไม่มี `requireFeature(` / `requireManager(`
- dev ที่ไม่ตั้ง Clerk = dev-open: identity `{ userId: 'dev-open', email: 'dev@local', isManager: true }` เห็นทุกเมนู
- ไอคอนต้องอยู่ใน `ICON_NAMES` ของ `src/lib/icons.ts` ไม่งั้นแสดงเป็นข้อความ
- class สี/ตัวอักษรของ Tailwind ที่ใช้ในแผน (`text-ink`, `text-ink-soft`, `text-ink-mute`, `text-ink-faint`, `bg-surface`, `bg-emerald`, `bg-emerald-deep`, `bg-emerald-050`, `text-emerald-deep`, `font-display`) มีอยู่แล้ว — ดูตัวอย่างใน `src/pages/admin/files.tsx`
- ฟังก์ชันฝั่ง client ตั้งชื่อไม่ให้ชนกับ store ฝั่ง server (เหตุผลเดียวกับคอมเมนต์ใน `admin-api.ts` บรรทัด ~204): store = `createAsset`, client = `postEquipmentAsset`

## ส่วนที่ปรับจากสเปก (ทำในงานที่ 1 ขั้นสุดท้าย)

1. **เทสต์ store** — สเปกข้อ 7 เขียนว่าเทสต์ store บน dev fallback แต่ `vitest.config.ts` ตั้งใจให้เทสต์เฉพาะ logic บริสุทธิ์
   แผนนี้จึงแยกการตัดสินออกเป็นฟังก์ชันบริสุทธิ์ (`canReserve`, `canReturn`, `reserveThenInsert`) แล้วเทสต์ตัวนั้น
   store แค่ต่อสายไป Mongo/ไฟล์ — ทดสอบมือในงานที่ 16
2. **audit `details`** — แทน id รายการยืมด้วยข้อความที่อ่านรู้เรื่อง: ยืม = `"<รหัส> ×<จำนวน> → <ผู้ยืม>"` · คืน = `"<รหัส> ×<จำนวน>"`
3. **CSV ไม่มีแถว** — ได้ BOM + บรรทัดหัวคอลัมน์ (ไม่ใช่ BOM อย่างเดียว) เพื่อให้ Excel เปิดได้คอลัมน์ครบ

---

## โครงไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `src/types/equipment.ts` | type ของข้อมูล + รูปแบบที่ API คืน |
| `src/lib/equipment-schema.ts` | zod schema ของ input 4 ชุด + `isLocalDateTime` + `firstIssueField` |
| `src/lib/equipment-schema.test.ts` | เทสต์ schema |
| `src/lib/equipment.ts` | pure (client-safe): เวลาไทย · เกินกำหนด · ยอดคงเหลือ · การตัดสินจอง/คืน · join · สรุป · ค้นหา · CSV · ข้อความ error |
| `src/lib/equipment.test.ts` | เทสต์ของข้างบน |
| `src/lib/equipment-store.ts` | SERVER ONLY: อ่าน/เขียน Mongo + dev fallback |
| `src/lib/equipment-http.ts` | SERVER ONLY: แปลง error ของ store/zod เป็น response |
| `src/lib/equipment-api.ts` | client: เรียก API + SWR keys + refresh |
| `src/pages/api/admin/equipment/{summary,loans,returns,export,audit}.ts` · `assets/{index,[id]}.ts` · `borrowers/{index,[id]}.ts` | route |
| `src/components/equipment/ui.tsx` | ชิ้น UI ที่ใช้ร่วม (Panel, Field, Dialog, TableCard, TableBody, Notice, OverdueBadge) |
| `src/components/equipment/EquipmentShell.tsx` | `AdminLayout` + แถบแท็บ |
| `src/components/equipment/OutstandingTable.tsx` | ตารางรายการค้างคืน (ภาพรวม + รายงาน) |
| `src/components/equipment/AssetDialog.tsx` · `BorrowerDialog.tsx` · `LoanForm.tsx` · `ReturnForm.tsx` | ฟอร์ม |
| `src/pages/admin/equipment/{index,assets,borrowers,loans,returns,reports}.tsx` | หน้าจอ |
| แก้ `src/lib/user-access.ts`, `src/lib/user-access.test.ts`, `src/lib/icons.ts`, `src/components/admin/AdminLayout.tsx`, `.gitignore`, สเปก | สิทธิ์ · ไอคอน · เมนู |

---

### Task 1: สิทธิ์ `equipment` · ไอคอน · gitignore · ปรับสเปก

**Files:**
- Modify: `src/lib/user-access.ts`
- Modify: `src/lib/user-access.test.ts`
- Modify: `src/lib/icons.ts`
- Modify: `.gitignore`
- Modify: `docs/superpowers/specs/2026-11-07-equipment-loan-design.md`

- [ ] **Step 1: แก้เทสต์เดิมที่ผูกกับตำแหน่งท้ายสุด และเพิ่มเทสต์ของ equipment**

ใน `src/lib/user-access.test.ts`:

แก้บรรทัด (ใน describe ของสารบรรณ):
```ts
    expect(FEATURES.slice(-2)).toEqual(['saraban', 'files']);
```
เป็น:
```ts
    expect(FEATURES.slice(-3, -1)).toEqual(['saraban', 'files']);
```

แก้ test แรกใน `describe('สิทธิ์ files (คลังไฟล์)'`:
```ts
  it('อยู่ท้ายสุดของ FEATURES แต่ไม่อยู่ในชุดเริ่มต้น — ผู้จัดการต้องติ๊กเปิดเอง', () => {
    expect(FEATURES.at(-1)).toBe('files');
    expect(DEFAULT_FEATURES).not.toContain('files');
  });
```
เป็น:
```ts
  it('ต่อจากสารบรรณ แต่ไม่อยู่ในชุดเริ่มต้น — ผู้จัดการต้องติ๊กเปิดเอง', () => {
    expect(FEATURES.at(-2)).toBe('files');
    expect(DEFAULT_FEATURES).not.toContain('files');
  });
```

ต่อท้ายไฟล์:
```ts
describe('สิทธิ์ equipment (ยืม–คืนครุภัณฑ์)', () => {
  it('อยู่ท้ายสุดของ FEATURES แต่ไม่อยู่ในชุดเริ่มต้น — ผู้จัดการต้องติ๊กเปิดเอง', () => {
    expect(FEATURES.at(-1)).toBe('equipment');
    expect(DEFAULT_FEATURES).not.toContain('equipment');
  });

  it('สมาชิกเดิมที่ยังไม่เคยถูกตั้งค่า ไม่ได้สิทธิ์ติดมาเงียบ ๆ', () => {
    const r = resolveAccess({ doc: null, clerkId: 'user_a', managerEnvId: undefined });
    expect(hasFeature({ features: r.features, isManager: false }, 'equipment')).toBe(false);
  });

  it('ผู้จัดการได้สิทธิ์ equipment', () => {
    const r = resolveAccess({ doc: null, clerkId: 'mgr', managerEnvId: 'mgr' });
    expect(hasFeature(r, 'equipment')).toBe(true);
  });

  it('มีหน้าแรกและป้ายภาษาไทยในหน้าจัดการผู้ใช้', () => {
    expect(FEATURE_HOME.equipment).toBe('/admin/equipment');
    expect(firstAllowedPath({ isManager: false, features: ['equipment'] })).toBe('/admin/equipment');
    expect(FEATURE_LABELS.find((f) => f.key === 'equipment')?.label).toBe('ยืม–คืนครุภัณฑ์');
  });
});
```

- [ ] **Step 2: รันเทสต์ให้เห็นว่าตก**

Run: `npx vitest run src/lib/user-access.test.ts`
Expected: FAIL — `FEATURES.at(-1)` ได้ `'files'` ไม่ใช่ `'equipment'` และ TypeScript/vitest บ่น `FEATURE_HOME.equipment` เป็น undefined

- [ ] **Step 3: เพิ่มฟีเจอร์ใน `src/lib/user-access.ts`**

ใน `FEATURES` ต่อท้ายหลัง `'files',`:
```ts
  'files',
  'equipment',
] as const;
```

ใน `FEATURE_HOME` ต่อท้ายหลัง `files: '/admin/files',`:
```ts
  files: '/admin/files',
  equipment: '/admin/equipment',
};
```

ใน `FEATURE_LABELS` ต่อท้าย:
```ts
  { key: 'files', label: 'คลังไฟล์ (อัปโหลด/ลบ)' },
  { key: 'equipment', label: 'ยืม–คืนครุภัณฑ์' },
];
```

- [ ] **Step 4: รันเทสต์ให้ผ่าน**

Run: `npx vitest run src/lib/user-access.test.ts`
Expected: PASS ทุกข้อ

- [ ] **Step 5: เพิ่มไอคอนใน `src/lib/icons.ts`**

ใน `ICON_NAMES` (เรียงตามตัวอักษร) แทรก `'download'` หลัง `'description',` และ `'inventory_2'` หลัง `'home',`:
```ts
  'description',
  'download',
  'drag_indicator',
```
```ts
  'home',
  'inventory_2',
  'layers',
```

- [ ] **Step 6: gitignore ไฟล์ dev fallback**

ใน `.gitignore` ต่อจากบล็อกคลังไฟล์:
```
# คลังไฟล์ — dev fallback ของ Mongo
/data/file-library.json

# ยืม–คืนครุภัณฑ์ — dev fallback ของ Mongo
/data/equipment-*.json
```

- [ ] **Step 7: ปรับสเปกตาม "ส่วนที่ปรับจากสเปก"**

ใน `docs/superpowers/specs/2026-11-07-equipment-loan-design.md`:

ข้อ 1 type `AuditEntry` แก้คอมเมนต์ของ `details`:
```ts
  details: string;     // ครุภัณฑ์: รหัส · ผู้ยืม: ชื่อ · ยืม: "<รหัส> ×<จำนวน> → <ผู้ยืม>" · คืน: "<รหัส> ×<จำนวน>"
```

ข้อ 4.1 แก้บรรทัดแรกเป็น:
```
- นำหน้าด้วย BOM (`﻿`) ให้ Excel อ่านภาษาไทยถูก · แยกบรรทัด `\r\n` · ทุกช่องครอบ `"` และ `"` → `""` · ไม่มีแถว = BOM + หัวคอลัมน์
```

ข้อ 7 แทนหัวข้อ `equipment-store.test.ts` ทั้งก้อนด้วย:
```
- การตัดสินของ store แยกเป็นฟังก์ชันบริสุทธิ์ใน `equipment.ts` แล้วเทสต์ตรงนั้น (vitest ของ repo ครอบเฉพาะ logic ไม่มี DB):
  - `canReserve`: ยืมพอดียอด ผ่าน · เกินหนึ่งชิ้น ไม่ผ่าน · ยืมสองครั้งรวมกันเกินยอด ครั้งที่สองไม่ผ่าน
  - `canReturn`: คืนบางส่วนแล้วคืนเกินยอดค้าง ไม่ผ่าน
  - `reserveThenInsert`: จองไม่ได้ = null ไม่ insert · insert ล้ม = release แล้วโยน error เดิม
  - store ที่ต่อ Mongo/ไฟล์ ทดสอบมือด้วย `npm run dev`
```
และในตารางข้อ 6 แก้แถว `src/lib/equipment-store.test.ts` เป็น
`| src/lib/equipment-http.ts | SERVER ONLY: แปลง error ของ store/zod เป็น response |`

- [ ] **Step 8: Commit**

```bash
git add src/lib/user-access.ts src/lib/user-access.test.ts src/lib/icons.ts .gitignore docs/superpowers/specs/2026-11-07-equipment-loan-design.md
git commit -m "feat(equipment): สิทธิ์ equipment ไอคอนเมนู และไม่ commit ไฟล์ dev fallback"
```

---

### Task 2: type และ schema

**Files:**
- Create: `src/types/equipment.ts`
- Create: `src/lib/equipment-schema.ts`
- Test: `src/lib/equipment-schema.test.ts`

- [ ] **Step 1: สร้าง type `src/types/equipment.ts`**

```ts
// src/types/equipment.ts
// ระบบยืม–คืนครุภัณฑ์ (สเปก 2026-11-07) — วันเวลาที่ผู้ใช้กรอกเก็บเป็น 'YYYY-MM-DDTHH:mm' เวลาไทย
// ส่วน createdAt / at เป็น ISO ที่เซิร์ฟเวอร์ประทับเอง

/** สมาชิก portal ณ ตอนบันทึก */
export type Actor = { userId: string; email?: string };

export type Asset = {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  /** ยอดที่ยืมค้างอยู่ — ตัวนับที่ store อัปเดตแบบมีเงื่อนไข (สเปกข้อ 2) */
  onLoan: number;
  location: string;
  condition: string;
  note: string;
  createdAt: string;
};

export type Borrower = {
  id: string;
  name: string;
  department: string;
  phone: string;
  note: string;
};

export type Loan = {
  id: string;
  assetId: string;
  borrowerId: string;
  qty: number;
  returned: number;
  borrowedAt: string;
  dueAt: string;
  place: string;
  purpose: string;
  note: string;
  createdBy: Actor;
  createdAt: string;
};

export type EquipmentReturn = {
  id: string;
  loanId: string;
  qty: number;
  returnedAt: string;
  condition: string;
  note: string;
  receivedBy: Actor;
  createdAt: string;
};

export type AuditAction =
  | 'create-asset'
  | 'update-asset'
  | 'create-borrower'
  | 'update-borrower'
  | 'create-loan'
  | 'return';

export type AuditEntry = {
  id: string;
  at: string;
  userId: string;
  email?: string;
  action: AuditAction;
  details: string;
};

export type AssetView = Asset & { available: number };

export type LoanView = Loan & {
  assetCode: string;
  assetName: string;
  unit: string;
  borrowerName: string;
  department: string;
  outstanding: number;
  overdue: boolean;
};

export type ReturnView = EquipmentReturn & {
  assetCode: string;
  assetName: string;
  borrowerName: string;
};

export type EquipmentSummary = {
  assets: number;
  total: number;
  available: number;
  borrowed: number;
  overdue: number;
  recent: LoanView[];
};

export type ExportType = 'assets' | 'borrowers' | 'loans' | 'returns';
```

- [ ] **Step 2: เขียนเทสต์ schema ที่ตก `src/lib/equipment-schema.test.ts`**

```ts
// src/lib/equipment-schema.test.ts
import { describe, expect, it } from 'vitest';
import {
  assetInputSchema,
  borrowerInputSchema,
  firstIssueField,
  isLocalDateTime,
  loanInputSchema,
  returnInputSchema,
} from '@/lib/equipment-schema';

const asset = { code: 'EQ-001', name: 'เลื่อยยนต์', quantity: 3 };
const loan = {
  assetId: 'a1',
  borrowerId: 'b1',
  qty: 1,
  borrowedAt: '2026-11-07T09:00',
  dueAt: '2026-11-08T17:00',
};

describe('isLocalDateTime', () => {
  it('รับ YYYY-MM-DDTHH:mm ที่เป็นวันเวลาจริง', () => {
    expect(isLocalDateTime('2026-11-07T14:30')).toBe(true);
    expect(isLocalDateTime('2028-02-29T00:00')).toBe(true);
  });

  it('ปฏิเสธรูปแบบอื่นและวันที่ไม่มีจริง', () => {
    expect(isLocalDateTime('2026-11-07 14:30')).toBe(false);
    expect(isLocalDateTime('2026-11-07T14:30:00')).toBe(false);
    expect(isLocalDateTime('2026-13-01T00:00')).toBe(false);
    expect(isLocalDateTime('2026-02-30T10:00')).toBe(false);
    expect(isLocalDateTime('2026-11-07T24:00')).toBe(false);
    expect(isLocalDateTime('')).toBe(false);
  });
});

describe('assetInputSchema', () => {
  it('เติมค่าเริ่มต้น unit/condition และช่องว่างอื่นเป็น ""', () => {
    const r = assetInputSchema.parse(asset);
    expect(r).toEqual({
      code: 'EQ-001',
      name: 'เลื่อยยนต์',
      category: '',
      unit: 'ชิ้น',
      quantity: 3,
      location: '',
      condition: 'ปกติ',
      note: '',
    });
  });

  it('unit/condition ที่ส่งมาเป็นช่องว่าง ได้ค่าเริ่มต้น', () => {
    const r = assetInputSchema.parse({ ...asset, unit: '  ', condition: '' });
    expect(r.unit).toBe('ชิ้น');
    expect(r.condition).toBe('ปกติ');
  });

  it('trim ข้อความ', () => {
    expect(assetInputSchema.parse({ ...asset, code: '  EQ-9  ' }).code).toBe('EQ-9');
  });

  it('ช่องบังคับว่างหรือช่องว่างล้วนไม่ผ่าน', () => {
    expect(assetInputSchema.safeParse({ ...asset, code: '' }).success).toBe(false);
    expect(assetInputSchema.safeParse({ ...asset, name: '   ' }).success).toBe(false);
  });

  it('เกินความยาวไม่ผ่าน', () => {
    expect(assetInputSchema.safeParse({ ...asset, code: 'x'.repeat(81) }).success).toBe(false);
    expect(assetInputSchema.safeParse({ ...asset, note: 'x'.repeat(1001) }).success).toBe(false);
  });

  it('จำนวนต้องเป็นจำนวนเต็มบวกชนิด number', () => {
    for (const quantity of [0, -1, 1.5, '3', Number.NaN]) {
      expect(assetInputSchema.safeParse({ ...asset, quantity }).success).toBe(false);
    }
  });

  it('ไม่รับ onLoan / id จาก client (ถูกตัดทิ้ง)', () => {
    const r = assetInputSchema.parse({ ...asset, onLoan: 99, id: 'hack' });
    expect(r).not.toHaveProperty('onLoan');
    expect(r).not.toHaveProperty('id');
  });
});

describe('borrowerInputSchema', () => {
  it('ชื่อบังคับ ที่เหลือว่างได้', () => {
    expect(borrowerInputSchema.parse({ name: 'นายสมชาย' })).toEqual({
      name: 'นายสมชาย',
      department: '',
      phone: '',
      note: '',
    });
    expect(borrowerInputSchema.safeParse({ name: '' }).success).toBe(false);
  });
});

describe('loanInputSchema', () => {
  it('ผ่านเมื่อครบ', () => {
    expect(loanInputSchema.parse(loan)).toMatchObject({ ...loan, place: '', purpose: '', note: '' });
  });

  it('วันเวลาผิดรูปไม่ผ่าน', () => {
    expect(loanInputSchema.safeParse({ ...loan, dueAt: '2026-11-08' }).success).toBe(false);
  });

  it('ไม่มี assetId ไม่ผ่าน', () => {
    expect(loanInputSchema.safeParse({ ...loan, assetId: '' }).success).toBe(false);
  });
});

describe('returnInputSchema', () => {
  it('ค่าเริ่มต้นสภาพ = ปกติ', () => {
    const r = returnInputSchema.parse({ loanId: 'l1', qty: 1, returnedAt: '2026-11-08T10:00' });
    expect(r.condition).toBe('ปกติ');
    expect(r.note).toBe('');
  });
});

describe('firstIssueField', () => {
  it('คืนชื่อช่องแรกที่ผิด', () => {
    const r = assetInputSchema.safeParse({ ...asset, quantity: 0 });
    expect(r.success).toBe(false);
    if (!r.success) expect(firstIssueField(r.error)).toBe('quantity');
  });
});
```

- [ ] **Step 3: รันให้เห็นว่าตก**

Run: `npx vitest run src/lib/equipment-schema.test.ts`
Expected: FAIL — `Failed to resolve import "@/lib/equipment-schema"`

- [ ] **Step 4: เขียน `src/lib/equipment-schema.ts`**

```ts
// src/lib/equipment-schema.ts
// zod schema ของ input ระบบยืม–คืนครุภัณฑ์ (สเปก 2026-11-07 ข้อ 1) — client-safe บริสุทธิ์
// ความยาวสูงสุดเท่าแอปเดิม · z.object ตัดคีย์ที่ไม่รู้จักทิ้ง (client ตั้ง onLoan/id เองไม่ได้)

import { z } from 'zod';

export const LOCAL_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** 'YYYY-MM-DDTHH:mm' ที่เป็นวันเวลาจริง — 2026-02-30T10:00 / T24:00 ไม่ผ่าน (เทียบไป–กลับ) */
export function isLocalDateTime(value: string): boolean {
  if (!LOCAL_DATETIME.test(value)) return false;
  const t = Date.parse(`${value}:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 16) === value;
}

const requiredText = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v ?? '');
const textOr = (max: number, fallback: string) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || fallback);
const quantity = z.number().int().positive().max(1_000_000);
const entityId = z.string().trim().min(1).max(64);
const localDateTime = z.string().refine(isLocalDateTime);

export const assetInputSchema = z.object({
  code: requiredText(80),
  name: requiredText(200),
  category: optionalText(100),
  unit: textOr(30, 'ชิ้น'),
  quantity,
  location: optionalText(200),
  condition: textOr(100, 'ปกติ'),
  note: optionalText(1000),
});

export const borrowerInputSchema = z.object({
  name: requiredText(160),
  department: optionalText(160),
  phone: optionalText(60),
  note: optionalText(1000),
});

export const loanInputSchema = z.object({
  assetId: entityId,
  borrowerId: entityId,
  qty: quantity,
  borrowedAt: localDateTime,
  dueAt: localDateTime,
  place: optionalText(250),
  purpose: optionalText(350),
  note: optionalText(1000),
});

export const returnInputSchema = z.object({
  loanId: entityId,
  qty: quantity,
  returnedAt: localDateTime,
  condition: textOr(100, 'ปกติ'),
  note: optionalText(1000),
});

/** ค่าที่ผ่านการตรวจแล้ว (store รับ) */
export type AssetInput = z.output<typeof assetInputSchema>;
export type BorrowerInput = z.output<typeof borrowerInputSchema>;
export type LoanInput = z.output<typeof loanInputSchema>;
export type ReturnInput = z.output<typeof returnInputSchema>;

/** ค่าที่หน้าเว็บส่ง (ช่องเผื่อเลือกละได้) */
export type AssetForm = z.input<typeof assetInputSchema>;
export type BorrowerForm = z.input<typeof borrowerInputSchema>;
export type LoanForm = z.input<typeof loanInputSchema>;
export type ReturnForm = z.input<typeof returnInputSchema>;

/** ชื่อช่องแรกที่ไม่ผ่าน — route แนบไปกับ invalid_input */
export function firstIssueField(error: z.ZodError): string {
  const key = error.issues[0]?.path[0];
  return typeof key === 'string' ? key : '';
}
```

- [ ] **Step 5: รันให้ผ่าน**

Run: `npx vitest run src/lib/equipment-schema.test.ts`
Expected: PASS ทุกข้อ

- [ ] **Step 6: Commit**

```bash
git add src/types/equipment.ts src/lib/equipment-schema.ts src/lib/equipment-schema.test.ts
git commit -m "feat(equipment): ชนิดข้อมูลและ schema ของครุภัณฑ์ ผู้ยืม การยืม และการคืน"
```

---

### Task 3: ตรรกะบริสุทธิ์ `equipment.ts`

**Files:**
- Create: `src/lib/equipment.ts`
- Test: `src/lib/equipment.test.ts`

- [ ] **Step 1: เขียนเทสต์ที่ตก `src/lib/equipment.test.ts`**

```ts
// src/lib/equipment.test.ts
import { describe, expect, it, vi } from 'vitest';
import {
  AUDIT_LABELS,
  assetsCsv,
  availableOf,
  canReserve,
  canReturn,
  equipmentErrorMessage,
  exportFileName,
  formatLocalDateTime,
  isDuplicateKeyError,
  isExportType,
  isOverdue,
  joinLoans,
  joinReturns,
  loansCsv,
  matchesSearch,
  nowBangkok,
  reserveThenInsert,
  summarize,
  toActor,
  toCsv,
} from '@/lib/equipment';
import type { Asset, Borrower, EquipmentReturn, Loan } from '@/types/equipment';

const asset = (over: Partial<Asset> = {}): Asset => ({
  id: 'a1',
  code: 'EQ-001',
  name: 'เลื่อยยนต์',
  category: '',
  unit: 'เครื่อง',
  quantity: 3,
  onLoan: 0,
  location: '',
  condition: 'ปกติ',
  note: '',
  createdAt: '2026-11-01T00:00:00.000Z',
  ...over,
});

const borrower: Borrower = { id: 'b1', name: 'นายสมชาย', department: 'อปพร.', phone: '', note: '' };

const loan = (over: Partial<Loan> = {}): Loan => ({
  id: 'l1',
  assetId: 'a1',
  borrowerId: 'b1',
  qty: 2,
  returned: 0,
  borrowedAt: '2026-11-07T09:00',
  dueAt: '2026-11-07T17:00',
  place: '',
  purpose: '',
  note: '',
  createdBy: { userId: 'u1' },
  createdAt: '2026-11-07T02:00:00.000Z',
  ...over,
});

describe('nowBangkok', () => {
  it('UTC 17:30 = วันถัดไป 00:30 เวลาไทย', () => {
    expect(nowBangkok(new Date('2026-11-07T17:30:00Z'))).toBe('2026-11-08T00:30');
  });
});

describe('isOverdue', () => {
  it('ก่อนกำหนด / พอดีนาที = ไม่เกิน', () => {
    expect(isOverdue(loan(), '2026-11-07T16:59')).toBe(false);
    expect(isOverdue(loan(), '2026-11-07T17:00')).toBe(false);
  });

  it('เลยกำหนดและยังค้าง = เกิน', () => {
    expect(isOverdue(loan(), '2026-11-07T17:01')).toBe(true);
  });

  it('คืนครบแล้วไม่เกินแม้เลยกำหนด', () => {
    expect(isOverdue(loan({ returned: 2 }), '2026-12-01T00:00')).toBe(false);
  });
});

describe('availableOf / canReserve / canReturn', () => {
  it('คงเหลือ = จำนวน − ยืมค้าง', () => {
    expect(availableOf(asset({ quantity: 5, onLoan: 2 }))).toBe(3);
  });

  it('ยืมพอดียอดผ่าน เกินหนึ่งชิ้นไม่ผ่าน', () => {
    expect(canReserve(asset({ quantity: 3, onLoan: 1 }), 2)).toBe(true);
    expect(canReserve(asset({ quantity: 3, onLoan: 1 }), 3)).toBe(false);
  });

  it('ยืมสองครั้งรวมกันเกินยอด ครั้งที่สองไม่ผ่าน', () => {
    const a = asset({ quantity: 3 });
    expect(canReserve(a, 2)).toBe(true);
    a.onLoan += 2;
    expect(canReserve(a, 2)).toBe(false);
  });

  it('คืนบางส่วนแล้วคืนเกินยอดค้างไม่ผ่าน', () => {
    const l = loan({ qty: 3, returned: 2 });
    expect(canReturn(l, 1)).toBe(true);
    expect(canReturn(l, 2)).toBe(false);
  });
});

describe('reserveThenInsert', () => {
  it('จองไม่ได้ → null และไม่ insert', async () => {
    const insert = vi.fn();
    const r = await reserveThenInsert({ reserve: async () => false, insert, release: async () => {} });
    expect(r).toBeNull();
    expect(insert).not.toHaveBeenCalled();
  });

  it('จองได้ → คืนผลของ insert ไม่ release', async () => {
    const release = vi.fn(async () => {});
    const r = await reserveThenInsert({ reserve: async () => true, insert: async () => 'ok', release });
    expect(r).toBe('ok');
    expect(release).not.toHaveBeenCalled();
  });

  it('insert ล้ม → release แล้วโยน error เดิม', async () => {
    const release = vi.fn(async () => {});
    const boom = new Error('insert failed');
    await expect(
      reserveThenInsert({ reserve: async () => true, insert: async () => Promise.reject(boom), release })
    ).rejects.toBe(boom);
    expect(release).toHaveBeenCalledOnce();
  });

  it('release ล้มด้วย → ยังโยน error ของ insert', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const boom = new Error('insert failed');
    await expect(
      reserveThenInsert({
        reserve: async () => true,
        insert: async () => Promise.reject(boom),
        release: async () => Promise.reject(new Error('release failed')),
      })
    ).rejects.toBe(boom);
    spy.mockRestore();
  });
});

describe('joinLoans / joinReturns / summarize', () => {
  const now = '2026-11-08T00:00';
  const loans = [
    loan({ id: 'old', createdAt: '2026-11-01T00:00:00.000Z', returned: 2 }),
    loan({ id: 'new', createdAt: '2026-11-07T00:00:00.000Z' }),
  ];

  it('เติมชื่อครุภัณฑ์/ผู้ยืม ยอดค้าง เกินกำหนด และเรียงใหม่ก่อน', () => {
    const r = joinLoans(loans, [asset()], [borrower], now);
    expect(r.map((l) => l.id)).toEqual(['new', 'old']);
    expect(r[0]).toMatchObject({
      assetCode: 'EQ-001',
      assetName: 'เลื่อยยนต์',
      unit: 'เครื่อง',
      borrowerName: 'นายสมชาย',
      department: 'อปพร.',
      outstanding: 2,
      overdue: true,
    });
    expect(r[1]).toMatchObject({ outstanding: 0, overdue: false });
  });

  it('หาครุภัณฑ์/ผู้ยืมไม่เจอ → ป้าย (ไม่พบ)', () => {
    const [r] = joinLoans([loan()], [], [], now);
    expect(r.assetName).toBe('(ไม่พบ)');
    expect(r.borrowerName).toBe('(ไม่พบ)');
  });

  it('joinReturns เติมชื่อจากรายการยืม', () => {
    const ret: EquipmentReturn = {
      id: 'r1',
      loanId: 'new',
      qty: 1,
      returnedAt: '2026-11-07T12:00',
      condition: 'ปกติ',
      note: '',
      receivedBy: { userId: 'u1' },
      createdAt: '2026-11-07T05:00:00.000Z',
    };
    const [r] = joinReturns([ret], loans, [asset()], [borrower]);
    expect(r).toMatchObject({ assetCode: 'EQ-001', assetName: 'เลื่อยยนต์', borrowerName: 'นายสมชาย' });
  });

  it('summarize นับเฉพาะรายการที่ยังค้าง', () => {
    const views = joinLoans(loans, [asset({ quantity: 5, onLoan: 2 })], [borrower], now);
    const s = summarize([asset({ quantity: 5, onLoan: 2 })], views);
    expect(s).toMatchObject({ assets: 1, total: 5, available: 3, borrowed: 2, overdue: 1 });
    expect(s.recent.map((l) => l.id)).toEqual(['new']);
  });
});

describe('matchesSearch', () => {
  it('คำค้นว่างผ่านทุกแถว · ไม่สนตัวพิมพ์ · ตรงช่องใดช่องหนึ่ง', () => {
    expect(matchesSearch(['EQ-001'], '  ')).toBe(true);
    expect(matchesSearch(['EQ-001', 'เลื่อยยนต์'], 'eq-0')).toBe(true);
    expect(matchesSearch(['EQ-001', 'เลื่อยยนต์'], 'เลื่อย')).toBe(true);
    expect(matchesSearch(['EQ-001', undefined], 'ไฟฉาย')).toBe(false);
  });
});

describe('formatLocalDateTime', () => {
  it('แสดงวันเวลาแบบไทย', () => {
    expect(formatLocalDateTime('2026-11-07T14:30')).toBe('7 พ.ย. 2569 14:30');
  });

  it('ผิดรูป = ""', () => {
    expect(formatLocalDateTime('')).toBe('');
  });
});

describe('CSV', () => {
  it('มี BOM แยกบรรทัด \\r\\n และ escape เครื่องหมายคำพูด', () => {
    expect(toCsv(['ก', 'ข'], [['a"b', 1]])).toBe('﻿"ก","ข"\r\n"a""b","1"');
  });

  it('ค่าที่ขึ้นต้นด้วย = + - @ ถูกเติม \' กันสูตร', () => {
    expect(toCsv(['x'], [['=SUM(A1)'], ['+1'], ['-1'], ['@x']])).toBe(
      '﻿"x"\r\n"\'=SUM(A1)"\r\n"\'+1"\r\n"\'-1"\r\n"\'@x"'
    );
  });

  it('ไม่มีแถว = BOM + หัวคอลัมน์', () => {
    expect(toCsv(['x'], [])).toBe('﻿"x"');
  });

  it('assetsCsv ใช้หัวคอลัมน์ไทย ไม่ส่ง id / onLoan', () => {
    const csv = assetsCsv([{ ...asset({ onLoan: 1 }), available: 2 }]);
    const [header, row] = csv.slice(1).split('\r\n');
    expect(header).toBe(
      '"รหัส","ชื่อครุภัณฑ์","ประเภท","หน่วยนับ","จำนวนทั้งหมด","พร้อมให้ยืม","ที่เก็บ","สภาพ","หมายเหตุ"'
    );
    expect(row).toBe('"EQ-001","เลื่อยยนต์","","เครื่อง","3","2","","ปกติ",""');
  });

  it('loansCsv แสดงวันเวลาแบบ "YYYY-MM-DD HH:mm"', () => {
    const [view] = joinLoans([loan()], [asset()], [borrower], '2026-11-08T00:00');
    const row = loansCsv([view]).split('\r\n')[1];
    expect(row).toContain('"2026-11-07 09:00"');
    expect(row).toContain('"ใช่"');
  });

  it('isExportType / exportFileName', () => {
    expect(isExportType('loans')).toBe(true);
    expect(isExportType('users')).toBe(false);
    expect(isExportType(['loans'])).toBe(false);
    expect(exportFileName('loans', '2026-11-07')).toBe('equipment-loans-2026-11-07.csv');
  });
});

describe('ตัวช่วยอื่น', () => {
  it('toActor ไม่ใส่ email เมื่อไม่มี (Mongo จะเก็บ undefined เป็น null)', () => {
    expect(toActor({ userId: 'u1' })).toEqual({ userId: 'u1' });
    expect(toActor({ userId: 'u1', email: 'a@b' })).toEqual({ userId: 'u1', email: 'a@b' });
  });

  it('isDuplicateKeyError จับ code 11000 เท่านั้น', () => {
    expect(isDuplicateKeyError({ code: 11000 })).toBe(true);
    expect(isDuplicateKeyError(new Error('x'))).toBe(false);
    expect(isDuplicateKeyError(null)).toBe(false);
  });

  it('ข้อความ error: code ที่รู้จัก / ไม่รู้จัก / ชื่อใน Object.prototype', () => {
    expect(equipmentErrorMessage('not_enough_available')).toBe('จำนวนคงเหลือไม่เพียงพอ');
    expect(equipmentErrorMessage('whatever')).toBe('เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
    expect(equipmentErrorMessage('constructor')).toBe('เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
    expect(equipmentErrorMessage(undefined)).toBe('เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
  });

  it('มีป้ายไทยครบทุก action ของ audit', () => {
    expect(Object.keys(AUDIT_LABELS).sort()).toEqual(
      ['create-asset', 'create-borrower', 'create-loan', 'return', 'update-asset', 'update-borrower']
    );
  });
});
```

- [ ] **Step 2: รันให้เห็นว่าตก**

Run: `npx vitest run src/lib/equipment.test.ts`
Expected: FAIL — `Failed to resolve import "@/lib/equipment"`

- [ ] **Step 3: เขียน `src/lib/equipment.ts`**

```ts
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
export function toCsv(header: string[], rows: unknown[][]): string {
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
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
```

- [ ] **Step 4: รันให้ผ่าน**

Run: `npx vitest run src/lib/equipment.test.ts`
Expected: PASS ทุกข้อ

- [ ] **Step 5: Commit**

```bash
git add src/lib/equipment.ts src/lib/equipment.test.ts
git commit -m "feat(equipment): ตรรกะยอดคงเหลือ เกินกำหนด การจอง/คืน รายงาน CSV และข้อความ error"
```

---

### Task 4: store (Mongo + dev fallback)

**Files:**
- Create: `src/lib/equipment-store.ts`

store ต่อสายไป DB อย่างเดียว การตัดสินอยู่ใน `equipment.ts` แล้ว (เทสต์ในงานที่ 3) — งานนี้ตรวจด้วย `tsc` และทดสอบมือในงานที่ 16

- [ ] **Step 1: เขียน `src/lib/equipment-store.ts`**

```ts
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

async function releaseAsset(assetId: string, qty: number): Promise<void> {
  if (isMongoConfigured()) {
    await (await collection<Asset>('assets')).updateOne({ id: assetId }, { $inc: { onLoan: -qty } });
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
  try {
    await releaseAsset(loan.assetId, input.qty);
    await insertRow('returns', record);
  } catch (err) {
    // ยอดค้างของรายการยืมนับไปแล้ว (ตัวจริงที่ผู้ใช้เห็น) — ขั้นตามหลังล้ม ต้อง log ไว้ไล่แก้มือ
    console.error(
      'createReturn: นับยอดคืนในรายการยืมแล้ว แต่ปรับยอดครุภัณฑ์/บันทึกประวัติคืนไม่สำเร็จ',
      { loanId: loan.id, assetId: loan.assetId, qty: input.qty },
      err
    );
    throw err;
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
```

- [ ] **Step 2: ตรวจ type**

Run: `npx tsc --noEmit -p .`
Expected: ไม่มี error จากไฟล์ `src/lib/equipment-store.ts`

- [ ] **Step 3: Commit**

```bash
git add src/lib/equipment-store.ts
git commit -m "feat(equipment): store ครุภัณฑ์ ผู้ยืม ยืม คืน และ audit — กันยืมเกินด้วยอัปเดตแบบมีเงื่อนไข"
```

---

### Task 5: ตัวช่วย HTTP + route ครุภัณฑ์และผู้ยืม

**Files:**
- Create: `src/lib/equipment-http.ts`
- Create: `src/pages/api/admin/equipment/assets/index.ts`
- Create: `src/pages/api/admin/equipment/assets/[id].ts`
- Create: `src/pages/api/admin/equipment/borrowers/index.ts`
- Create: `src/pages/api/admin/equipment/borrowers/[id].ts`

- [ ] **Step 1: เขียน `src/lib/equipment-http.ts`**

```ts
// src/lib/equipment-http.ts
// แปลง error ของ store/zod เป็น response ของ route ยืม–คืนครุภัณฑ์ — SERVER ONLY

import type { NextApiResponse } from 'next';
import type { z } from 'zod';
import { firstIssueField } from '@/lib/equipment-schema';
import { EquipmentError } from '@/lib/equipment-store';

export function sendInvalidInput(res: NextApiResponse, error: z.ZodError): void {
  res.status(400).json({ error: 'invalid_input', field: firstIssueField(error) });
}

/** EquipmentError → status/code ของมัน · อื่น ๆ → log แล้ว 500 server_error */
export function sendEquipmentError(res: NextApiResponse, err: unknown, label: string): void {
  if (err instanceof EquipmentError) {
    res.status(err.status).json({ error: err.code });
    return;
  }
  console.error(`${label} failed`, err);
  res.status(500).json({ error: 'server_error' });
}

export function queryId(value: string | string[] | undefined): string {
  return typeof value === 'string' ? value : '';
}
```

- [ ] **Step 2: เขียน `src/pages/api/admin/equipment/assets/index.ts`**

```ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { requireFeature } from '@/lib/auth-server';
import { toActor } from '@/lib/equipment';
import { sendEquipmentError, sendInvalidInput } from '@/lib/equipment-http';
import { assetInputSchema } from '@/lib/equipment-schema';
import { createAsset, listAssets } from '@/lib/equipment-store';

// GET  /api/admin/equipment/assets — ครุภัณฑ์ทั้งหมด เรียงตามรหัส พร้อม available
// POST /api/admin/equipment/assets — เพิ่มครุภัณฑ์
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const admin = await requireFeature(req, res, 'equipment');
  if (!admin) return;

  try {
    if (req.method === 'GET') return res.status(200).json(await listAssets());
    if (req.method === 'POST') {
      const parsed = assetInputSchema.safeParse(req.body);
      if (!parsed.success) return sendInvalidInput(res, parsed.error);
      return res.status(201).json(await createAsset(parsed.data, toActor(admin)));
    }
  } catch (err) {
    return sendEquipmentError(res, err, `${req.method} /api/admin/equipment/assets`);
  }
  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'method_not_allowed' });
}
```

- [ ] **Step 3: เขียน `src/pages/api/admin/equipment/assets/[id].ts`**

```ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { requireFeature } from '@/lib/auth-server';
import { toActor } from '@/lib/equipment';
import { queryId, sendEquipmentError, sendInvalidInput } from '@/lib/equipment-http';
import { assetInputSchema } from '@/lib/equipment-schema';
import { updateAsset } from '@/lib/equipment-store';

// PUT /api/admin/equipment/assets/[id] — แก้ไขครุภัณฑ์ (จำนวนต้องไม่ต่ำกว่ายอดยืมค้าง)
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const admin = await requireFeature(req, res, 'equipment');
  if (!admin) return;

  if (req.method !== 'PUT') {
    res.setHeader('Allow', 'PUT');
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  const id = queryId(req.query.id);
  if (!id) return res.status(400).json({ error: 'invalid_input', field: 'id' });
  const parsed = assetInputSchema.safeParse(req.body);
  if (!parsed.success) return sendInvalidInput(res, parsed.error);
  try {
    return res.status(200).json(await updateAsset(id, parsed.data, toActor(admin)));
  } catch (err) {
    return sendEquipmentError(res, err, 'PUT /api/admin/equipment/assets/[id]');
  }
}
```

- [ ] **Step 4: เขียน `src/pages/api/admin/equipment/borrowers/index.ts`**

```ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { requireFeature } from '@/lib/auth-server';
import { toActor } from '@/lib/equipment';
import { sendEquipmentError, sendInvalidInput } from '@/lib/equipment-http';
import { borrowerInputSchema } from '@/lib/equipment-schema';
import { createBorrower, listBorrowers } from '@/lib/equipment-store';

// GET  /api/admin/equipment/borrowers — ผู้ยืมทั้งหมด เรียงชื่อ
// POST /api/admin/equipment/borrowers — เพิ่มผู้ยืม
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const admin = await requireFeature(req, res, 'equipment');
  if (!admin) return;

  try {
    if (req.method === 'GET') return res.status(200).json(await listBorrowers());
    if (req.method === 'POST') {
      const parsed = borrowerInputSchema.safeParse(req.body);
      if (!parsed.success) return sendInvalidInput(res, parsed.error);
      return res.status(201).json(await createBorrower(parsed.data, toActor(admin)));
    }
  } catch (err) {
    return sendEquipmentError(res, err, `${req.method} /api/admin/equipment/borrowers`);
  }
  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'method_not_allowed' });
}
```

- [ ] **Step 5: เขียน `src/pages/api/admin/equipment/borrowers/[id].ts`**

```ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { requireFeature } from '@/lib/auth-server';
import { toActor } from '@/lib/equipment';
import { queryId, sendEquipmentError, sendInvalidInput } from '@/lib/equipment-http';
import { borrowerInputSchema } from '@/lib/equipment-schema';
import { updateBorrower } from '@/lib/equipment-store';

// PUT /api/admin/equipment/borrowers/[id] — แก้ไขผู้ยืม
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const admin = await requireFeature(req, res, 'equipment');
  if (!admin) return;

  if (req.method !== 'PUT') {
    res.setHeader('Allow', 'PUT');
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  const id = queryId(req.query.id);
  if (!id) return res.status(400).json({ error: 'invalid_input', field: 'id' });
  const parsed = borrowerInputSchema.safeParse(req.body);
  if (!parsed.success) return sendInvalidInput(res, parsed.error);
  try {
    return res.status(200).json(await updateBorrower(id, parsed.data, toActor(admin)));
  } catch (err) {
    return sendEquipmentError(res, err, 'PUT /api/admin/equipment/borrowers/[id]');
  }
}
```

- [ ] **Step 6: รันเทสต์ guard coverage**

Run: `npx vitest run src/lib/api-guard-coverage.test.ts`
Expected: PASS — มีแถวใหม่ `equipment/assets/index.ts`, `equipment/assets/[id].ts`, `equipment/borrowers/index.ts`, `equipment/borrowers/[id].ts` ผ่านทั้งหมด

- [ ] **Step 7: ตรวจ type และ commit**

Run: `npx tsc --noEmit -p .`
Expected: ไม่มี error

```bash
git add src/lib/equipment-http.ts src/pages/api/admin/equipment/assets src/pages/api/admin/equipment/borrowers
git commit -m "feat(equipment): API ทะเบียนครุภัณฑ์และผู้ยืม"
```

---

### Task 6: route ยืม คืน และสรุป

**Files:**
- Create: `src/pages/api/admin/equipment/loans.ts`
- Create: `src/pages/api/admin/equipment/returns.ts`
- Create: `src/pages/api/admin/equipment/summary.ts`

- [ ] **Step 1: เขียน `src/pages/api/admin/equipment/loans.ts`**

```ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { requireFeature } from '@/lib/auth-server';
import { toActor } from '@/lib/equipment';
import { sendEquipmentError, sendInvalidInput } from '@/lib/equipment-http';
import { loanInputSchema } from '@/lib/equipment-schema';
import { createLoan, listLoans } from '@/lib/equipment-store';

// GET  /api/admin/equipment/loans — รายการยืมใหม่ก่อน พร้อมชื่อครุภัณฑ์/ผู้ยืม ยอดค้าง เกินกำหนด
// POST /api/admin/equipment/loans — ทำรายการยืม (กันยืมเกินยอดคงเหลือ)
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const admin = await requireFeature(req, res, 'equipment');
  if (!admin) return;

  try {
    if (req.method === 'GET') return res.status(200).json(await listLoans());
    if (req.method === 'POST') {
      const parsed = loanInputSchema.safeParse(req.body);
      if (!parsed.success) return sendInvalidInput(res, parsed.error);
      return res.status(201).json(await createLoan(parsed.data, toActor(admin)));
    }
  } catch (err) {
    return sendEquipmentError(res, err, `${req.method} /api/admin/equipment/loans`);
  }
  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'method_not_allowed' });
}
```

- [ ] **Step 2: เขียน `src/pages/api/admin/equipment/returns.ts`**

```ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { requireFeature } from '@/lib/auth-server';
import { toActor } from '@/lib/equipment';
import { sendEquipmentError, sendInvalidInput } from '@/lib/equipment-http';
import { returnInputSchema } from '@/lib/equipment-schema';
import { createReturn, listReturns } from '@/lib/equipment-store';

// GET  /api/admin/equipment/returns — ประวัติรับคืนใหม่ก่อน
// POST /api/admin/equipment/returns — บันทึกรับคืน (บางส่วนได้ ไม่เกินยอดค้าง)
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const admin = await requireFeature(req, res, 'equipment');
  if (!admin) return;

  try {
    if (req.method === 'GET') return res.status(200).json(await listReturns());
    if (req.method === 'POST') {
      const parsed = returnInputSchema.safeParse(req.body);
      if (!parsed.success) return sendInvalidInput(res, parsed.error);
      return res.status(201).json(await createReturn(parsed.data, toActor(admin)));
    }
  } catch (err) {
    return sendEquipmentError(res, err, `${req.method} /api/admin/equipment/returns`);
  }
  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'method_not_allowed' });
}
```

- [ ] **Step 3: เขียน `src/pages/api/admin/equipment/summary.ts`**

```ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { requireFeature } from '@/lib/auth-server';
import { sendEquipmentError } from '@/lib/equipment-http';
import { getSummary } from '@/lib/equipment-store';

// GET /api/admin/equipment/summary — ตัวเลขภาพรวม 5 ช่อง + รายการค้างคืนล่าสุด 12 รายการ
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const admin = await requireFeature(req, res, 'equipment');
  if (!admin) return;

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  try {
    return res.status(200).json(await getSummary());
  } catch (err) {
    return sendEquipmentError(res, err, 'GET /api/admin/equipment/summary');
  }
}
```

- [ ] **Step 4: เทสต์ guard + type แล้ว commit**

Run: `npx vitest run src/lib/api-guard-coverage.test.ts && npx tsc --noEmit -p .`
Expected: PASS และไม่มี type error

```bash
git add src/pages/api/admin/equipment/loans.ts src/pages/api/admin/equipment/returns.ts src/pages/api/admin/equipment/summary.ts
git commit -m "feat(equipment): API ยืม รับคืน และสรุปภาพรวม"
```

---

### Task 7: route ส่งออก CSV และ audit

**Files:**
- Create: `src/pages/api/admin/equipment/export.ts`
- Create: `src/pages/api/admin/equipment/audit.ts`

- [ ] **Step 1: เขียน `src/pages/api/admin/equipment/export.ts`**

```ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { requireFeature } from '@/lib/auth-server';
import {
  assetsCsv,
  borrowersCsv,
  exportFileName,
  isExportType,
  loansCsv,
  nowBangkok,
  returnsCsv,
} from '@/lib/equipment';
import { sendEquipmentError } from '@/lib/equipment-http';
import { listAssets, listBorrowers, listLoans, listReturns } from '@/lib/equipment-store';
import type { ExportType } from '@/types/equipment';

const BUILDERS: Record<ExportType, () => Promise<string>> = {
  assets: async () => assetsCsv(await listAssets()),
  borrowers: async () => borrowersCsv(await listBorrowers()),
  loans: async () => loansCsv(await listLoans()),
  returns: async () => returnsCsv(await listReturns()),
};

// GET /api/admin/equipment/export?type=assets|borrowers|loans|returns — ดาวน์โหลด CSV
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const admin = await requireFeature(req, res, 'equipment');
  if (!admin) return;

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  const type = req.query.type;
  if (!isExportType(type)) return res.status(400).json({ error: 'invalid_export_type' });
  try {
    const csv = await BUILDERS[type]();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${exportFileName(type, nowBangkok().slice(0, 10))}"`
    );
    res.setHeader('Cache-Control', 'no-store');
    // res.end ส่งสตริงตรง ๆ ไม่ผ่านการแปลงของ res.send/json
    res.status(200).end(csv);
  } catch (err) {
    return sendEquipmentError(res, err, 'GET /api/admin/equipment/export');
  }
}
```

- [ ] **Step 2: เขียน `src/pages/api/admin/equipment/audit.ts`**

```ts
import type { NextApiRequest, NextApiResponse } from 'next';
import { requireManager } from '@/lib/auth-server';
import { sendEquipmentError } from '@/lib/equipment-http';
import { listAudit } from '@/lib/equipment-store';

// GET /api/admin/equipment/audit — 200 รายการล่าสุด เฉพาะผู้จัดการ portal
// (แอปเดิมให้เฉพาะ admin ดู — สเปก 2026-11-07 ข้อ 3)
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const admin = await requireManager(req, res);
  if (!admin) return;

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  try {
    return res.status(200).json(await listAudit(200));
  } catch (err) {
    return sendEquipmentError(res, err, 'GET /api/admin/equipment/audit');
  }
}
```

- [ ] **Step 3: เทสต์ guard + type แล้ว commit**

Run: `npx vitest run src/lib/api-guard-coverage.test.ts && npx tsc --noEmit -p .`
Expected: PASS และไม่มี type error

```bash
git add src/pages/api/admin/equipment/export.ts src/pages/api/admin/equipment/audit.ts
git commit -m "feat(equipment): ส่งออก CSV และ audit log เฉพาะผู้จัดการ"
```

---

### Task 8: client API

**Files:**
- Create: `src/lib/equipment-api.ts`

- [ ] **Step 1: เขียน `src/lib/equipment-api.ts`**

```ts
// src/lib/equipment-api.ts
// client wrapper ของ /api/admin/equipment — โยน EquipmentApiError ที่มี code ให้หน้าจอเลือกข้อความ
// ชื่อฟังก์ชันขึ้นต้นด้วย post/put โดยตั้งใจ ไม่ให้ชนกับ store ฝั่ง server (createAsset ฯลฯ)

import { mutate } from 'swr';
import { equipmentErrorMessage } from '@/lib/equipment';
import type { AssetForm, BorrowerForm, LoanForm, ReturnForm } from '@/lib/equipment-schema';
import type { AssetView, Borrower, EquipmentReturn, ExportType, Loan } from '@/types/equipment';

const BASE = '/api/admin/equipment';

export const EQUIPMENT_KEYS = {
  summary: `${BASE}/summary`,
  assets: `${BASE}/assets`,
  borrowers: `${BASE}/borrowers`,
  loans: `${BASE}/loans`,
  returns: `${BASE}/returns`,
  audit: `${BASE}/audit`,
} as const;

export type EquipmentKey = keyof typeof EQUIPMENT_KEYS;

export class EquipmentApiError extends Error {
  readonly code: string | undefined;

  constructor(code: string | undefined) {
    super(equipmentErrorMessage(code));
    this.code = code;
  }
}

export function equipmentErrorText(err: unknown): string {
  return err instanceof EquipmentApiError ? err.message : equipmentErrorMessage(undefined);
}

async function send<T>(url: string, method: 'POST' | 'PUT', body: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.ok) return (await res.json()) as T;
  let code: string | undefined;
  try {
    const data = (await res.json()) as { error?: unknown };
    code = typeof data?.error === 'string' ? data.error : undefined;
  } catch {
    // body ไม่ใช่ JSON — ใช้ข้อความทั่วไป
  }
  throw new EquipmentApiError(code);
}

const byId = (key: EquipmentKey, id: string) => `${EQUIPMENT_KEYS[key]}/${encodeURIComponent(id)}`;

export const postEquipmentAsset = (input: AssetForm) =>
  send<AssetView>(EQUIPMENT_KEYS.assets, 'POST', input);
export const putEquipmentAsset = (id: string, input: AssetForm) =>
  send<AssetView>(byId('assets', id), 'PUT', input);
export const postEquipmentBorrower = (input: BorrowerForm) =>
  send<Borrower>(EQUIPMENT_KEYS.borrowers, 'POST', input);
export const putEquipmentBorrower = (id: string, input: BorrowerForm) =>
  send<Borrower>(byId('borrowers', id), 'PUT', input);
export const postEquipmentLoan = (input: LoanForm) =>
  send<Loan>(EQUIPMENT_KEYS.loans, 'POST', input);
export const postEquipmentReturn = (input: ReturnForm) =>
  send<EquipmentReturn>(EQUIPMENT_KEYS.returns, 'POST', input);

export function equipmentExportUrl(type: ExportType): string {
  return `${BASE}/export?type=${type}`;
}

/** revalidate SWR key ที่ได้รับผลจากการบันทึก */
export async function refreshEquipment(...keys: EquipmentKey[]): Promise<void> {
  await Promise.all(keys.map((key) => mutate(EQUIPMENT_KEYS[key])));
}
```

- [ ] **Step 2: ตรวจ type และ commit**

Run: `npx tsc --noEmit -p .`
Expected: ไม่มี error

```bash
git add src/lib/equipment-api.ts
git commit -m "feat(equipment): client API และ SWR keys"
```

---

### Task 9: เมนู แถบแท็บ และชิ้น UI ที่ใช้ร่วม

**Files:**
- Modify: `src/components/admin/AdminLayout.tsx`
- Create: `src/components/equipment/ui.tsx`
- Create: `src/components/equipment/EquipmentShell.tsx`
- Create: `src/components/equipment/OutstandingTable.tsx`

- [ ] **Step 1: เพิ่มเมนูใน `src/components/admin/AdminLayout.tsx`**

ใน `NAV` ต่อจากแถวคลังไฟล์:
```ts
  { href: '/admin/files', label: 'คลังไฟล์', icon: 'folder', exact: false, feature: 'member' },
  { href: '/admin/equipment', label: 'ยืม–คืนครุภัณฑ์', icon: 'inventory_2', exact: false, feature: 'equipment' },
```

- [ ] **Step 2: เขียน `src/components/equipment/ui.tsx`**

```tsx
// ชิ้น UI ที่หน้า /admin/equipment/* ใช้ร่วม — หน้าตาตามหน้าคลังไฟล์ (src/pages/admin/files.tsx)
import type {
  FormEvent,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

export const inputClass =
  'w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm text-ink outline-none transition focus:border-emerald disabled:bg-black/[0.03]';
export const primaryButton =
  'inline-flex items-center gap-1.5 rounded-full bg-emerald px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-deep disabled:opacity-50';
export const ghostButton =
  'rounded-full px-4 py-2 text-sm font-medium text-ink-soft transition hover:bg-black/5 disabled:opacity-50';
export const thClass = 'px-4 py-3 text-left font-semibold';
export const tdClass = 'px-4 py-2.5 align-top';

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border border-black/[0.07] bg-surface p-5">
      <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

export function Field({ label, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      <input {...props} className={inputClass} />
    </label>
  );
}

export function TextAreaField({
  label,
  ...props
}: { label: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      <textarea rows={2} {...props} className={inputClass} />
    </label>
  );
}

export function SelectField({
  label,
  options,
  placeholder,
  ...props
}: {
  label: string;
  options: { value: string; label: string }[];
  placeholder: string;
} & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      <select {...props} className={inputClass}>
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Notice({ tone, children }: { tone: 'success' | 'error'; children: ReactNode }) {
  const cls = tone === 'success' ? 'bg-emerald-050 text-emerald-deep' : 'bg-red-50 text-red-700';
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={`rounded-lg px-4 py-3 text-sm ${cls}`}>
      {children}
    </p>
  );
}

export function OverdueBadge({ overdue }: { overdue: boolean }) {
  return overdue ? (
    <span className="whitespace-nowrap rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">
      เกินกำหนด
    </span>
  ) : (
    <span className="text-xs text-ink-soft">ปกติ</span>
  );
}

export function TableCard({ head, children }: { head: ReactNode; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-black/[0.07] bg-surface">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-black/[0.07] font-display text-[13px] text-ink-soft">{head}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** แถวของตาราง หรือแถวสถานะ (กำลังโหลด / โหลดล้ม + ลองใหม่ / ว่าง) */
export function TableBody<T>({
  items,
  error,
  colSpan,
  onRetry,
  emptyText,
  children,
}: {
  items: T[] | undefined;
  error: unknown;
  colSpan: number;
  onRetry: () => void;
  emptyText: string;
  children: (item: T) => ReactNode;
}) {
  const state = (content: ReactNode, tone = 'text-ink-mute') => (
    <tr>
      <td colSpan={colSpan} className={`px-4 py-8 text-center ${tone}`}>
        {content}
      </td>
    </tr>
  );
  if (!items && error) {
    return state(
      <>
        โหลดข้อมูลไม่สำเร็จ{' '}
        <button onClick={onRetry} className="font-semibold text-emerald-deep underline">
          ลองใหม่
        </button>
      </>,
      'text-ink-soft'
    );
  }
  if (!items) return state('กำลังโหลด…');
  if (items.length === 0) return state(emptyText);
  return <>{items.map(children)}</>;
}

export function Dialog({
  title,
  busy,
  error,
  submitLabel,
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  busy: boolean;
  error: string | null;
  submitLabel: string;
  onClose: () => void;
  onSubmit: () => void;
  children: ReactNode;
}) {
  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit();
  }
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="equipment-dialog-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !busy) onClose();
      }}
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/40 p-4"
    >
      <form onSubmit={submit} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-xl">
        <h2 id="equipment-dialog-title" className="font-display text-lg font-semibold text-ink">
          {title}
        </h2>
        {children}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className={ghostButton}>
            ยกเลิก
          </button>
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy ? 'กำลังบันทึก…' : submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
```

- [ ] **Step 3: เขียน `src/components/equipment/EquipmentShell.tsx`**

```tsx
// AdminLayout + แถบแท็บของระบบยืม–คืนครุภัณฑ์ (สเปก 2026-11-07 ข้อ 5)
import Link from 'next/link';
import { useRouter } from 'next/router';
import type { ReactNode } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';

const TABS = [
  { href: '/admin/equipment', label: 'ภาพรวม' },
  { href: '/admin/equipment/assets', label: 'ครุภัณฑ์' },
  { href: '/admin/equipment/borrowers', label: 'ผู้ยืม' },
  { href: '/admin/equipment/loans', label: 'ยืม' },
  { href: '/admin/equipment/returns', label: 'รับคืน' },
  { href: '/admin/equipment/reports', label: 'รายงาน' },
] as const;

export default function EquipmentShell({
  actions,
  children,
}: {
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { pathname } = useRouter();
  return (
    <AdminLayout title="ยืม–คืนครุภัณฑ์" actions={actions}>
      <nav
        aria-label="เมนูยืม–คืนครุภัณฑ์"
        className="-mt-1 mb-5 flex gap-1 overflow-x-auto border-b border-black/[0.07]"
      >
        {TABS.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 font-display text-[13px] font-medium transition ${
                active
                  ? 'border-emerald text-emerald-deep'
                  : 'border-transparent text-ink-faint hover:text-ink'
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
      <div className="space-y-5">{children}</div>
    </AdminLayout>
  );
}
```

- [ ] **Step 4: เขียน `src/components/equipment/OutstandingTable.tsx`**

```tsx
// ตารางรายการที่ยังค้างคืน — ใช้ทั้งหน้าภาพรวมและรายการเกินกำหนดในหน้ารายงาน
import { formatLocalDateTime } from '@/lib/equipment';
import type { LoanView } from '@/types/equipment';
import { OverdueBadge, TableBody, TableCard, tdClass, thClass } from '@/components/equipment/ui';

export default function OutstandingTable({
  loans,
  error,
  onRetry,
  emptyText,
}: {
  loans: LoanView[] | undefined;
  error: unknown;
  onRetry: () => void;
  emptyText: string;
}) {
  return (
    <TableCard
      head={
        <>
          <th className={thClass}>ครุภัณฑ์</th>
          <th className={thClass}>ผู้ยืม</th>
          <th className={`${thClass} text-right`}>จำนวนค้าง</th>
          <th className={thClass}>ครบกำหนด</th>
          <th className={`${thClass} hidden md:table-cell`}>สถานที่</th>
          <th className={thClass}>สถานะ</th>
        </>
      }
    >
      <TableBody items={loans} error={error} colSpan={6} onRetry={onRetry} emptyText={emptyText}>
        {(l) => (
          <tr key={l.id} className="border-b border-black/5 last:border-b-0">
            <td className={tdClass}>
              <span className="text-ink">{l.assetName}</span>
              <span className="block text-xs text-ink-mute">{l.assetCode}</span>
            </td>
            <td className={tdClass}>
              {l.borrowerName}
              {l.department ? <span className="block text-xs text-ink-mute">{l.department}</span> : null}
            </td>
            <td className={`${tdClass} text-right`}>
              {l.outstanding.toLocaleString('th-TH')} {l.unit}
            </td>
            <td className={`${tdClass} whitespace-nowrap`}>{formatLocalDateTime(l.dueAt)}</td>
            <td className={`${tdClass} hidden md:table-cell`}>{l.place}</td>
            <td className={tdClass}>
              <OverdueBadge overdue={l.overdue} />
            </td>
          </tr>
        )}
      </TableBody>
    </TableCard>
  );
}
```

- [ ] **Step 5: ตรวจ type/lint แล้ว commit**

Run: `npx tsc --noEmit -p . && npx eslint src/components/equipment src/components/admin/AdminLayout.tsx`
Expected: ไม่มี error

```bash
git add src/components/admin/AdminLayout.tsx src/components/equipment
git commit -m "feat(equipment): เมนูหลังบ้าน แถบแท็บ และชิ้น UI ที่ใช้ร่วม"
```

---

### Task 10: หน้าภาพรวม

**Files:**
- Create: `src/pages/admin/equipment/index.tsx`

- [ ] **Step 1: เขียน `src/pages/admin/equipment/index.tsx`**

```tsx
import useSWR from 'swr';
import { withMemberGuard } from '@/components/admin/MemberGuard';
import EquipmentShell from '@/components/equipment/EquipmentShell';
import OutstandingTable from '@/components/equipment/OutstandingTable';
import { Panel } from '@/components/equipment/ui';
import { adminFetcher } from '@/lib/admin-api';
import { getFeatureSsrProps } from '@/lib/auth-server';
import { EQUIPMENT_KEYS } from '@/lib/equipment-api';
import type { EquipmentSummary } from '@/types/equipment';

function OverviewPage() {
  const { data, error, mutate } = useSWR<EquipmentSummary>(EQUIPMENT_KEYS.summary, adminFetcher);

  const cards: { label: string; value: number | undefined; alert?: boolean }[] = [
    { label: 'รายการครุภัณฑ์', value: data?.assets },
    { label: 'จำนวนทั้งหมด', value: data?.total },
    { label: 'คงเหลือ', value: data?.available },
    { label: 'กำลังยืม', value: data?.borrowed },
    { label: 'เกินกำหนด', value: data?.overdue, alert: true },
  ];

  return (
    <EquipmentShell>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-black/[0.07] bg-surface px-4 py-3">
            <p className="text-xs text-ink-soft">{c.label}</p>
            <p
              className={`mt-1 font-display text-2xl font-bold ${
                c.alert && (c.value ?? 0) > 0 ? 'text-red-700' : 'text-ink'
              }`}
            >
              {c.value === undefined ? '—' : c.value.toLocaleString('th-TH')}
            </p>
          </div>
        ))}
      </div>

      <Panel title="รายการที่ยังไม่คืน">
        <OutstandingTable
          loans={data?.recent}
          error={error}
          onRetry={() => void mutate()}
          emptyText="ไม่มีรายการค้างคืน"
        />
      </Panel>
    </EquipmentShell>
  );
}

export const getServerSideProps = getFeatureSsrProps('equipment');

export default withMemberGuard(OverviewPage);
```

- [ ] **Step 2: ทดสอบมือ**

Run: `npm run dev` แล้วเปิด `http://localhost:3000/admin/equipment`
Expected: เห็นเมนู "ยืม–คืนครุภัณฑ์" ใน sidebar พร้อมไอคอน (ไม่ใช่ข้อความ `inventory_2`) · แถบแท็บ 6 แท็บโดย "ภาพรวม" ไฮไลต์ · การ์ด 5 ช่องเป็น 0 · ตาราง "ไม่มีรายการค้างคืน"

- [ ] **Step 3: Commit**

```bash
git add src/pages/admin/equipment/index.tsx
git commit -m "feat(equipment): หน้าภาพรวม ตัวเลขสรุปและรายการค้างคืน"
```

---

### Task 11: หน้าครุภัณฑ์ + กล่องเพิ่ม/แก้ไข

**Files:**
- Create: `src/components/equipment/AssetDialog.tsx`
- Create: `src/pages/admin/equipment/assets.tsx`

- [ ] **Step 1: เขียน `src/components/equipment/AssetDialog.tsx`**

```tsx
import { useState, type ChangeEvent } from 'react';
import { Dialog, Field, TextAreaField } from '@/components/equipment/ui';
import { equipmentErrorText, postEquipmentAsset, putEquipmentAsset } from '@/lib/equipment-api';
import type { AssetView } from '@/types/equipment';

type FormState = {
  code: string;
  name: string;
  category: string;
  unit: string;
  quantity: string;
  location: string;
  condition: string;
  note: string;
};

function initial(asset: AssetView | null): FormState {
  return {
    code: asset?.code ?? '',
    name: asset?.name ?? '',
    category: asset?.category ?? '',
    unit: asset?.unit ?? 'ชิ้น',
    quantity: String(asset?.quantity ?? 1),
    location: asset?.location ?? '',
    condition: asset?.condition ?? 'ปกติ',
    note: asset?.note ?? '',
  };
}

/** asset = null → เพิ่มใหม่ */
export default function AssetDialog({
  asset,
  onClose,
  onSaved,
}: {
  asset: AssetView | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState(() => initial(asset));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof FormState) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit() {
    setBusy(true);
    setError(null);
    const input = { ...form, quantity: Number(form.quantity) };
    try {
      if (asset) await putEquipmentAsset(asset.id, input);
      else await postEquipmentAsset(input);
      onSaved(asset ? 'แก้ไขครุภัณฑ์แล้ว' : 'เพิ่มครุภัณฑ์แล้ว');
    } catch (err) {
      setError(equipmentErrorText(err));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={asset ? 'แก้ไขครุภัณฑ์' : 'เพิ่มครุภัณฑ์'}
      busy={busy}
      error={error}
      submitLabel="บันทึก"
      onClose={onClose}
      onSubmit={() => void submit()}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="รหัสครุภัณฑ์" required maxLength={80} value={form.code} onChange={set('code')} disabled={busy} />
        <Field label="ชื่อครุภัณฑ์" required maxLength={200} value={form.name} onChange={set('name')} disabled={busy} />
        <Field label="ประเภท" maxLength={100} value={form.category} onChange={set('category')} disabled={busy} />
        <Field label="หน่วยนับ" maxLength={30} value={form.unit} onChange={set('unit')} disabled={busy} />
        <Field
          label={asset && asset.onLoan > 0 ? `จำนวนทั้งหมด (ยืมค้างอยู่ ${asset.onLoan})` : 'จำนวนทั้งหมด'}
          type="number"
          required
          min={Math.max(1, asset?.onLoan ?? 0)}
          step={1}
          value={form.quantity}
          onChange={set('quantity')}
          disabled={busy}
        />
        <Field label="ที่เก็บปกติ" maxLength={200} value={form.location} onChange={set('location')} disabled={busy} />
        <Field label="สภาพ" maxLength={100} value={form.condition} onChange={set('condition')} disabled={busy} />
      </div>
      <TextAreaField label="หมายเหตุ" maxLength={1000} value={form.note} onChange={set('note')} disabled={busy} />
    </Dialog>
  );
}
```

- [ ] **Step 2: เขียน `src/pages/admin/equipment/assets.tsx`**

```tsx
import { useState } from 'react';
import useSWR from 'swr';
import { withMemberGuard } from '@/components/admin/MemberGuard';
import Icon from '@/components/Icon';
import AssetDialog from '@/components/equipment/AssetDialog';
import EquipmentShell from '@/components/equipment/EquipmentShell';
import { inputClass, Notice, primaryButton, TableBody, TableCard, tdClass, thClass } from '@/components/equipment/ui';
import { adminFetcher } from '@/lib/admin-api';
import { getFeatureSsrProps } from '@/lib/auth-server';
import { matchesSearch } from '@/lib/equipment';
import { EQUIPMENT_KEYS, refreshEquipment } from '@/lib/equipment-api';
import type { AssetView } from '@/types/equipment';

function AssetsPage() {
  const { data, error, mutate } = useSWR<AssetView[]>(EQUIPMENT_KEYS.assets, adminFetcher);
  const [term, setTerm] = useState('');
  const [editing, setEditing] = useState<AssetView | 'new' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const shown = data?.filter((a) => matchesSearch([a.code, a.name, a.category, a.location], term));

  async function onSaved(message: string) {
    setEditing(null);
    setNotice(message);
    await refreshEquipment('assets', 'summary', 'loans');
  }

  return (
    <EquipmentShell
      actions={
        <button onClick={() => setEditing('new')} className={primaryButton}>
          <Icon name="add" size={18} />
          เพิ่มครุภัณฑ์
        </button>
      }
    >
      {notice ? <Notice tone="success">{notice}</Notice> : null}

      <input
        type="search"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        placeholder="ค้นหารหัส ชื่อ ประเภท หรือที่เก็บ…"
        aria-label="ค้นหาครุภัณฑ์"
        className={inputClass}
      />

      <TableCard
        head={
          <>
            <th className={thClass}>รหัส</th>
            <th className={thClass}>ชื่อ</th>
            <th className={`${thClass} text-right`}>จำนวน</th>
            <th className={`${thClass} text-right`}>พร้อมให้ยืม</th>
            <th className={`${thClass} hidden md:table-cell`}>ที่เก็บ</th>
            <th className="w-16 px-4 py-3">
              <span className="sr-only">จัดการ</span>
            </th>
          </>
        }
      >
        <TableBody
          items={shown}
          error={error}
          colSpan={6}
          onRetry={() => void mutate()}
          emptyText={term.trim() ? `ไม่พบครุภัณฑ์ที่ตรงกับ “${term.trim()}”` : 'ยังไม่มีครุภัณฑ์'}
        >
          {(a) => (
            <tr key={a.id} className="border-b border-black/5 last:border-b-0">
              <td className={`${tdClass} whitespace-nowrap text-ink-soft`}>{a.code}</td>
              <td className={tdClass}>
                <span className="text-ink">{a.name}</span>
                {a.category ? <span className="block text-xs text-ink-mute">{a.category}</span> : null}
              </td>
              <td className={`${tdClass} whitespace-nowrap text-right`}>
                {a.quantity.toLocaleString('th-TH')} {a.unit}
              </td>
              <td
                className={`${tdClass} text-right font-semibold ${
                  a.available === 0 ? 'text-red-700' : 'text-emerald-deep'
                }`}
              >
                {a.available.toLocaleString('th-TH')}
              </td>
              <td className={`${tdClass} hidden md:table-cell`}>{a.location}</td>
              <td className={`${tdClass} text-right`}>
                <button
                  onClick={() => setEditing(a)}
                  aria-label={`แก้ไข ${a.name}`}
                  title="แก้ไข"
                  className="rounded-lg p-1.5 text-ink-faint transition hover:bg-black/5 hover:text-ink"
                >
                  <Icon name="edit" size={18} />
                </button>
              </td>
            </tr>
          )}
        </TableBody>
      </TableCard>

      {editing ? (
        <AssetDialog
          asset={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(message) => void onSaved(message)}
        />
      ) : null}
    </EquipmentShell>
  );
}

export const getServerSideProps = getFeatureSsrProps('equipment');

export default withMemberGuard(AssetsPage);
```

- [ ] **Step 3: ทดสอบมือ**

Run: `npm run dev` แล้วเปิด `/admin/equipment/assets`
Expected:
- เพิ่ม "EQ-001 เลื่อยยนต์ 3 เครื่อง" → กล่องปิด ข้อความ "เพิ่มครุภัณฑ์แล้ว" แถวขึ้นในตาราง พร้อมให้ยืม 3
- เพิ่มรหัส EQ-001 ซ้ำ → ข้อความ "รหัสครุภัณฑ์ซ้ำในระบบ" ในกล่อง กล่องไม่ปิด
- แก้ไขชื่อ → ตารางเปลี่ยน · ค้นหา "เลื่อย" และ "eq-0" เจอ · ค้นหา "ไฟฉาย" ได้ "ไม่พบครุภัณฑ์ที่ตรงกับ “ไฟฉาย”"
- `data/equipment-assets.json` และ `data/equipment-audit.json` ถูกสร้าง (กรณีไม่มี MONGODB_URI) และ `git status` ไม่เห็นไฟล์เหล่านี้

- [ ] **Step 4: Commit**

```bash
git add src/components/equipment/AssetDialog.tsx src/pages/admin/equipment/assets.tsx
git commit -m "feat(equipment): หน้าทะเบียนครุภัณฑ์ ค้นหา เพิ่ม และแก้ไข"
```

---

### Task 12: หน้าผู้ยืม + กล่องเพิ่ม/แก้ไข

**Files:**
- Create: `src/components/equipment/BorrowerDialog.tsx`
- Create: `src/pages/admin/equipment/borrowers.tsx`

- [ ] **Step 1: เขียน `src/components/equipment/BorrowerDialog.tsx`**

```tsx
import { useState, type ChangeEvent } from 'react';
import { Dialog, Field, TextAreaField } from '@/components/equipment/ui';
import { equipmentErrorText, postEquipmentBorrower, putEquipmentBorrower } from '@/lib/equipment-api';
import type { Borrower } from '@/types/equipment';

type FormState = { name: string; department: string; phone: string; note: string };

/** borrower = null → เพิ่มใหม่ */
export default function BorrowerDialog({
  borrower,
  onClose,
  onSaved,
}: {
  borrower: Borrower | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState<FormState>(() => ({
    name: borrower?.name ?? '',
    department: borrower?.department ?? '',
    phone: borrower?.phone ?? '',
    note: borrower?.note ?? '',
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof FormState) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (borrower) await putEquipmentBorrower(borrower.id, form);
      else await postEquipmentBorrower(form);
      onSaved(borrower ? 'แก้ไขผู้ยืมแล้ว' : 'เพิ่มผู้ยืมแล้ว');
    } catch (err) {
      setError(equipmentErrorText(err));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={borrower ? 'แก้ไขผู้ยืม' : 'เพิ่มผู้ยืม'}
      busy={busy}
      error={error}
      submitLabel="บันทึก"
      onClose={onClose}
      onSubmit={() => void submit()}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="ชื่อ–นามสกุล" required maxLength={160} value={form.name} onChange={set('name')} disabled={busy} />
        <Field label="หน่วยงาน" maxLength={160} value={form.department} onChange={set('department')} disabled={busy} />
        <Field label="โทรศัพท์" type="tel" maxLength={60} value={form.phone} onChange={set('phone')} disabled={busy} />
      </div>
      <TextAreaField label="หมายเหตุ" maxLength={1000} value={form.note} onChange={set('note')} disabled={busy} />
    </Dialog>
  );
}
```

- [ ] **Step 2: เขียน `src/pages/admin/equipment/borrowers.tsx`**

```tsx
import { useState } from 'react';
import useSWR from 'swr';
import { withMemberGuard } from '@/components/admin/MemberGuard';
import Icon from '@/components/Icon';
import BorrowerDialog from '@/components/equipment/BorrowerDialog';
import EquipmentShell from '@/components/equipment/EquipmentShell';
import { inputClass, Notice, primaryButton, TableBody, TableCard, tdClass, thClass } from '@/components/equipment/ui';
import { adminFetcher } from '@/lib/admin-api';
import { getFeatureSsrProps } from '@/lib/auth-server';
import { matchesSearch } from '@/lib/equipment';
import { EQUIPMENT_KEYS, refreshEquipment } from '@/lib/equipment-api';
import type { Borrower } from '@/types/equipment';

function BorrowersPage() {
  const { data, error, mutate } = useSWR<Borrower[]>(EQUIPMENT_KEYS.borrowers, adminFetcher);
  const [term, setTerm] = useState('');
  const [editing, setEditing] = useState<Borrower | 'new' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const shown = data?.filter((b) => matchesSearch([b.name, b.department, b.phone], term));

  async function onSaved(message: string) {
    setEditing(null);
    setNotice(message);
    await refreshEquipment('borrowers', 'loans', 'summary');
  }

  return (
    <EquipmentShell
      actions={
        <button onClick={() => setEditing('new')} className={primaryButton}>
          <Icon name="add" size={18} />
          เพิ่มผู้ยืม
        </button>
      }
    >
      {notice ? <Notice tone="success">{notice}</Notice> : null}

      <input
        type="search"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        placeholder="ค้นหาชื่อ หน่วยงาน หรือเบอร์โทร…"
        aria-label="ค้นหาผู้ยืม"
        className={inputClass}
      />

      <TableCard
        head={
          <>
            <th className={thClass}>ชื่อ</th>
            <th className={thClass}>หน่วยงาน</th>
            <th className={`${thClass} hidden sm:table-cell`}>โทรศัพท์</th>
            <th className="w-16 px-4 py-3">
              <span className="sr-only">จัดการ</span>
            </th>
          </>
        }
      >
        <TableBody
          items={shown}
          error={error}
          colSpan={4}
          onRetry={() => void mutate()}
          emptyText={term.trim() ? `ไม่พบผู้ยืมที่ตรงกับ “${term.trim()}”` : 'ยังไม่มีผู้ยืม'}
        >
          {(b) => (
            <tr key={b.id} className="border-b border-black/5 last:border-b-0">
              <td className={`${tdClass} text-ink`}>{b.name}</td>
              <td className={tdClass}>{b.department}</td>
              <td className={`${tdClass} hidden whitespace-nowrap sm:table-cell`}>{b.phone}</td>
              <td className={`${tdClass} text-right`}>
                <button
                  onClick={() => setEditing(b)}
                  aria-label={`แก้ไข ${b.name}`}
                  title="แก้ไข"
                  className="rounded-lg p-1.5 text-ink-faint transition hover:bg-black/5 hover:text-ink"
                >
                  <Icon name="edit" size={18} />
                </button>
              </td>
            </tr>
          )}
        </TableBody>
      </TableCard>

      {editing ? (
        <BorrowerDialog
          borrower={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(message) => void onSaved(message)}
        />
      ) : null}
    </EquipmentShell>
  );
}

export const getServerSideProps = getFeatureSsrProps('equipment');

export default withMemberGuard(BorrowersPage);
```

- [ ] **Step 3: ทดสอบมือ**

Run: `npm run dev` แล้วเปิด `/admin/equipment/borrowers`
Expected: เพิ่ม "นายสมชาย / อปพร.หมู่ 3" ได้ · แก้ไขได้ · ชื่อว่างแล้วกดบันทึก เบราว์เซอร์ไม่ยอมส่ง (required) · ค้นหาตามหน่วยงานเจอ

- [ ] **Step 4: Commit**

```bash
git add src/components/equipment/BorrowerDialog.tsx src/pages/admin/equipment/borrowers.tsx
git commit -m "feat(equipment): หน้าทะเบียนผู้ยืม ค้นหา เพิ่ม และแก้ไข"
```

---

### Task 13: หน้ายืม + ฟอร์มยืม

**Files:**
- Create: `src/components/equipment/LoanForm.tsx`
- Create: `src/pages/admin/equipment/loans.tsx`

- [ ] **Step 1: เขียน `src/components/equipment/LoanForm.tsx`**

```tsx
import Link from 'next/link';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Field, Notice, primaryButton, SelectField, TextAreaField } from '@/components/equipment/ui';
import { nowBangkok } from '@/lib/equipment';
import { equipmentErrorText, postEquipmentLoan, refreshEquipment } from '@/lib/equipment-api';
import type { AssetView, Borrower } from '@/types/equipment';

type FormState = {
  assetId: string;
  borrowerId: string;
  qty: string;
  borrowedAt: string;
  dueAt: string;
  place: string;
  purpose: string;
  note: string;
};

// เรียกตอน client เท่านั้น (ฟอร์มวาดหลัง SWR ได้ข้อมูล) — เวลาเซิร์ฟเวอร์ไม่ปนกับ hydration
const blank = (): FormState => ({
  assetId: '',
  borrowerId: '',
  qty: '1',
  borrowedAt: nowBangkok(),
  dueAt: nowBangkok(),
  place: '',
  purpose: '',
  note: '',
});

export default function LoanForm({
  assets,
  borrowers,
}: {
  assets: AssetView[] | undefined;
  borrowers: Borrower[] | undefined;
}) {
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  if (!assets || !borrowers) return <p className="text-sm text-ink-mute">กำลังโหลด…</p>;

  const ready = assets.filter((a) => a.available > 0);
  const picked = ready.find((a) => a.id === form.assetId);

  const set = (key: keyof FormState) =>
    (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      await postEquipmentLoan({ ...form, qty: Number(form.qty) });
      setForm(blank());
      setResult({ tone: 'success', text: 'บันทึกการยืมแล้ว' });
      await refreshEquipment('loans', 'assets', 'summary');
    } catch (err) {
      setResult({ tone: 'error', text: equipmentErrorText(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {ready.length === 0 ? <Notice tone="error">ไม่มีครุภัณฑ์ที่พร้อมให้ยืม</Notice> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          label="ครุภัณฑ์"
          required
          placeholder="— เลือกครุภัณฑ์ —"
          value={form.assetId}
          onChange={set('assetId')}
          disabled={busy}
          options={ready.map((a) => ({
            value: a.id,
            label: `${a.code} — ${a.name} (คงเหลือ ${a.available} ${a.unit})`,
          }))}
        />
        <div className="space-y-1">
          <SelectField
            label="ผู้ยืม"
            required
            placeholder="— เลือกผู้ยืม —"
            value={form.borrowerId}
            onChange={set('borrowerId')}
            disabled={busy}
            options={borrowers.map((b) => ({
              value: b.id,
              label: b.department ? `${b.name} — ${b.department}` : b.name,
            }))}
          />
          <Link href="/admin/equipment/borrowers" className="text-xs font-medium text-emerald-deep underline">
            เพิ่มผู้ยืมใหม่
          </Link>
        </div>
        <Field
          label={picked ? `จำนวน (สูงสุด ${picked.available} ${picked.unit})` : 'จำนวน'}
          type="number"
          required
          min={1}
          max={picked?.available}
          step={1}
          value={form.qty}
          onChange={set('qty')}
          disabled={busy}
        />
        <Field label="วันและเวลายืม" type="datetime-local" required value={form.borrowedAt} onChange={set('borrowedAt')} disabled={busy} />
        <Field label="กำหนดคืน" type="datetime-local" required min={form.borrowedAt} value={form.dueAt} onChange={set('dueAt')} disabled={busy} />
        <Field label="สถานที่นำไปใช้" maxLength={250} value={form.place} onChange={set('place')} disabled={busy} />
        <Field label="วัตถุประสงค์" maxLength={350} value={form.purpose} onChange={set('purpose')} disabled={busy} />
      </div>
      <TextAreaField label="หมายเหตุ" maxLength={1000} value={form.note} onChange={set('note')} disabled={busy} />
      {result ? <Notice tone={result.tone}>{result.text}</Notice> : null}
      <button type="submit" disabled={busy || ready.length === 0} className={primaryButton}>
        {busy ? 'กำลังบันทึก…' : 'บันทึกการยืม'}
      </button>
    </form>
  );
}
```

- [ ] **Step 2: เขียน `src/pages/admin/equipment/loans.tsx`**

```tsx
import useSWR from 'swr';
import { withMemberGuard } from '@/components/admin/MemberGuard';
import EquipmentShell from '@/components/equipment/EquipmentShell';
import LoanForm from '@/components/equipment/LoanForm';
import { OverdueBadge, Panel, TableBody, TableCard, tdClass, thClass } from '@/components/equipment/ui';
import { adminFetcher } from '@/lib/admin-api';
import { getFeatureSsrProps } from '@/lib/auth-server';
import { formatLocalDateTime } from '@/lib/equipment';
import { EQUIPMENT_KEYS } from '@/lib/equipment-api';
import type { AssetView, Borrower, LoanView } from '@/types/equipment';

function LoansPage() {
  const assets = useSWR<AssetView[]>(EQUIPMENT_KEYS.assets, adminFetcher);
  const borrowers = useSWR<Borrower[]>(EQUIPMENT_KEYS.borrowers, adminFetcher);
  const loans = useSWR<LoanView[]>(EQUIPMENT_KEYS.loans, adminFetcher);

  return (
    <EquipmentShell>
      <Panel title="ทำรายการยืม">
        <LoanForm assets={assets.data} borrowers={borrowers.data} />
      </Panel>

      <Panel title="ประวัติการยืม">
        <TableCard
          head={
            <>
              <th className={thClass}>ครุภัณฑ์</th>
              <th className={thClass}>ผู้ยืม</th>
              <th className={`${thClass} text-right`}>ยืม</th>
              <th className={`${thClass} text-right`}>ค้างคืน</th>
              <th className={`${thClass} hidden lg:table-cell`}>วันยืม</th>
              <th className={thClass}>ครบกำหนด</th>
              <th className={`${thClass} hidden md:table-cell`}>สถานที่</th>
            </>
          }
        >
          <TableBody
            items={loans.data}
            error={loans.error}
            colSpan={7}
            onRetry={() => void loans.mutate()}
            emptyText="ยังไม่มีรายการยืม"
          >
            {(l) => (
              <tr key={l.id} className="border-b border-black/5 last:border-b-0">
                <td className={tdClass}>
                  <span className="text-ink">{l.assetName}</span>
                  <span className="block text-xs text-ink-mute">{l.assetCode}</span>
                </td>
                <td className={tdClass}>{l.borrowerName}</td>
                <td className={`${tdClass} text-right`}>{l.qty}</td>
                <td className={`${tdClass} text-right`}>
                  {l.outstanding > 0 ? l.outstanding : <span className="text-ink-mute">คืนครบ</span>}
                </td>
                <td className={`${tdClass} hidden whitespace-nowrap lg:table-cell`}>
                  {formatLocalDateTime(l.borrowedAt)}
                </td>
                <td className={`${tdClass} whitespace-nowrap`}>
                  {formatLocalDateTime(l.dueAt)}
                  {l.overdue ? (
                    <span className="mt-1 block">
                      <OverdueBadge overdue />
                    </span>
                  ) : null}
                </td>
                <td className={`${tdClass} hidden md:table-cell`}>{l.place}</td>
              </tr>
            )}
          </TableBody>
        </TableCard>
      </Panel>
    </EquipmentShell>
  );
}

export const getServerSideProps = getFeatureSsrProps('equipment');

export default withMemberGuard(LoansPage);
```

- [ ] **Step 3: ทดสอบมือ**

Run: `npm run dev` แล้วเปิด `/admin/equipment/loans` (มี EQ-001 จำนวน 3 และผู้ยืมจากงานก่อนหน้า)
Expected:
- ยืม 2 เครื่อง → "บันทึกการยืมแล้ว" ประวัติขึ้นแถวใหม่บนสุด · dropdown แสดง "คงเหลือ 1"
- ยืมอีก 2 (พิมพ์เลขเกินช่อง max ไม่ได้ ให้ลองผ่าน DevTools ลบ `max` ออก) → "จำนวนคงเหลือไม่เพียงพอ"
- ตั้งกำหนดคืนก่อนวันยืม (ลบ `min` ใน DevTools) → "กำหนดคืนต้องไม่ก่อนวันยืม"
- ยืมจนคงเหลือ 0 → EQ-001 หายจาก dropdown

- [ ] **Step 4: Commit**

```bash
git add src/components/equipment/LoanForm.tsx src/pages/admin/equipment/loans.tsx
git commit -m "feat(equipment): หน้าทำรายการยืมและประวัติการยืม"
```

---

### Task 14: หน้ารับคืน + ฟอร์มรับคืน

**Files:**
- Create: `src/components/equipment/ReturnForm.tsx`
- Create: `src/pages/admin/equipment/returns.tsx`

- [ ] **Step 1: เขียน `src/components/equipment/ReturnForm.tsx`**

```tsx
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Field, Notice, primaryButton, SelectField, TextAreaField } from '@/components/equipment/ui';
import { formatLocalDateTime, nowBangkok } from '@/lib/equipment';
import { equipmentErrorText, postEquipmentReturn, refreshEquipment } from '@/lib/equipment-api';
import type { LoanView } from '@/types/equipment';

type FormState = { loanId: string; qty: string; returnedAt: string; condition: string; note: string };

const blank = (): FormState => ({
  loanId: '',
  qty: '1',
  returnedAt: nowBangkok(),
  condition: 'ปกติ',
  note: '',
});

export default function ReturnForm({ loans }: { loans: LoanView[] | undefined }) {
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  if (!loans) return <p className="text-sm text-ink-mute">กำลังโหลด…</p>;

  const open = loans.filter((l) => l.outstanding > 0);
  const picked = open.find((l) => l.id === form.loanId);

  const set = (key: keyof FormState) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  // เลือกรายการแล้วตั้งจำนวนคืนเป็นยอดค้างทั้งหมด (กรณีที่พบบ่อยที่สุด)
  function pickLoan(e: ChangeEvent<HTMLSelectElement>) {
    const loan = open.find((l) => l.id === e.target.value);
    setForm((f) => ({ ...f, loanId: e.target.value, qty: loan ? String(loan.outstanding) : '1' }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      await postEquipmentReturn({ ...form, qty: Number(form.qty) });
      setForm(blank());
      setResult({ tone: 'success', text: 'บันทึกรับคืนแล้ว' });
      await refreshEquipment('returns', 'loans', 'assets', 'summary');
    } catch (err) {
      setResult({ tone: 'error', text: equipmentErrorText(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {open.length === 0 ? <Notice tone="success">ไม่มีรายการที่ค้างคืน</Notice> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <SelectField
            label="รายการยืมที่ยังค้าง"
            required
            placeholder="— เลือกรายการ —"
            value={form.loanId}
            onChange={pickLoan}
            disabled={busy}
            options={open.map((l) => ({
              value: l.id,
              label: `${l.assetName} / ${l.borrowerName} (ค้าง ${l.outstanding}, ครบกำหนด ${formatLocalDateTime(l.dueAt)})`,
            }))}
          />
        </div>
        <Field
          label={picked ? `จำนวนคืน (ค้าง ${picked.outstanding} ${picked.unit})` : 'จำนวนคืน'}
          type="number"
          required
          min={1}
          max={picked?.outstanding}
          step={1}
          value={form.qty}
          onChange={set('qty')}
          disabled={busy}
        />
        <Field
          label="วันและเวลาที่คืน"
          type="datetime-local"
          required
          min={picked?.borrowedAt}
          value={form.returnedAt}
          onChange={set('returnedAt')}
          disabled={busy}
        />
        <Field label="สภาพเมื่อรับคืน" maxLength={100} value={form.condition} onChange={set('condition')} disabled={busy} />
      </div>
      <TextAreaField label="หมายเหตุการคืน" maxLength={1000} value={form.note} onChange={set('note')} disabled={busy} />
      {result ? <Notice tone={result.tone}>{result.text}</Notice> : null}
      <button type="submit" disabled={busy || open.length === 0} className={primaryButton}>
        {busy ? 'กำลังบันทึก…' : 'บันทึกรับคืน'}
      </button>
    </form>
  );
}
```

- [ ] **Step 2: เขียน `src/pages/admin/equipment/returns.tsx`**

```tsx
import useSWR from 'swr';
import { withMemberGuard } from '@/components/admin/MemberGuard';
import EquipmentShell from '@/components/equipment/EquipmentShell';
import ReturnForm from '@/components/equipment/ReturnForm';
import { Panel, TableBody, TableCard, tdClass, thClass } from '@/components/equipment/ui';
import { adminFetcher } from '@/lib/admin-api';
import { getFeatureSsrProps } from '@/lib/auth-server';
import { formatLocalDateTime } from '@/lib/equipment';
import { EQUIPMENT_KEYS } from '@/lib/equipment-api';
import type { LoanView, ReturnView } from '@/types/equipment';

function ReturnsPage() {
  const loans = useSWR<LoanView[]>(EQUIPMENT_KEYS.loans, adminFetcher);
  const returns = useSWR<ReturnView[]>(EQUIPMENT_KEYS.returns, adminFetcher);

  return (
    <EquipmentShell>
      <Panel title="บันทึกรับคืน">
        <ReturnForm loans={loans.data} />
      </Panel>

      <Panel title="ประวัติรับคืน">
        <TableCard
          head={
            <>
              <th className={thClass}>ครุภัณฑ์</th>
              <th className={thClass}>ผู้ยืม</th>
              <th className={`${thClass} text-right`}>จำนวนคืน</th>
              <th className={thClass}>วันที่คืน</th>
              <th className={`${thClass} hidden sm:table-cell`}>สภาพ</th>
              <th className={`${thClass} hidden md:table-cell`}>ผู้รับคืน</th>
            </>
          }
        >
          <TableBody
            items={returns.data}
            error={returns.error}
            colSpan={6}
            onRetry={() => void returns.mutate()}
            emptyText="ยังไม่มีประวัติรับคืน"
          >
            {(r) => (
              <tr key={r.id} className="border-b border-black/5 last:border-b-0">
                <td className={tdClass}>
                  <span className="text-ink">{r.assetName}</span>
                  <span className="block text-xs text-ink-mute">{r.assetCode}</span>
                </td>
                <td className={tdClass}>{r.borrowerName}</td>
                <td className={`${tdClass} text-right`}>{r.qty}</td>
                <td className={`${tdClass} whitespace-nowrap`}>{formatLocalDateTime(r.returnedAt)}</td>
                <td className={`${tdClass} hidden sm:table-cell`}>{r.condition}</td>
                <td className={`${tdClass} hidden md:table-cell text-ink-soft`}>
                  {r.receivedBy.email ?? r.receivedBy.userId}
                </td>
              </tr>
            )}
          </TableBody>
        </TableCard>
      </Panel>
    </EquipmentShell>
  );
}

export const getServerSideProps = getFeatureSsrProps('equipment');

export default withMemberGuard(ReturnsPage);
```

- [ ] **Step 3: ทดสอบมือ**

Run: `npm run dev` แล้วเปิด `/admin/equipment/returns`
Expected:
- เลือกรายการที่ยืม 2 → ช่องจำนวนเป็น 2 · แก้เป็น 1 แล้วบันทึก → "บันทึกรับคืนแล้ว" ประวัติขึ้น ผู้รับคืน = `dev@local`
- รายการเดิมใน dropdown แสดง "ค้าง 1" · คืนอีก 2 (ลบ `max` ใน DevTools) → "จำนวนคืนเกินยอดค้าง"
- คืนอีก 1 → รายการหายจาก dropdown · หน้าครุภัณฑ์ พร้อมให้ยืมกลับเป็น 3 · หน้ายืมคอลัมน์ค้างคืน = "คืนครบ"

- [ ] **Step 4: Commit**

```bash
git add src/components/equipment/ReturnForm.tsx src/pages/admin/equipment/returns.tsx
git commit -m "feat(equipment): หน้ารับคืนแบบบางส่วนและประวัติรับคืน"
```

---

### Task 15: หน้ารายงาน

**Files:**
- Create: `src/pages/admin/equipment/reports.tsx`

- [ ] **Step 1: เขียน `src/pages/admin/equipment/reports.tsx`**

```tsx
import useSWR from 'swr';
import { withMemberGuard } from '@/components/admin/MemberGuard';
import Icon from '@/components/Icon';
import EquipmentShell from '@/components/equipment/EquipmentShell';
import OutstandingTable from '@/components/equipment/OutstandingTable';
import { Panel, TableBody, TableCard, tdClass, thClass } from '@/components/equipment/ui';
import { adminFetcher } from '@/lib/admin-api';
import { getFeatureSsrProps } from '@/lib/auth-server';
import { AUDIT_LABELS } from '@/lib/equipment';
import { EQUIPMENT_KEYS, equipmentExportUrl } from '@/lib/equipment-api';
import { thaiDateTime } from '@/lib/saraban-view';
import type { AuditEntry, ExportType, LoanView } from '@/types/equipment';

const EXPORTS: { type: ExportType; label: string }[] = [
  { type: 'assets', label: 'ทะเบียนครุภัณฑ์' },
  { type: 'borrowers', label: 'ทะเบียนผู้ยืม' },
  { type: 'loans', label: 'ประวัติการยืม' },
  { type: 'returns', label: 'ประวัติรับคืน' },
];

function ReportsPage() {
  const loans = useSWR<LoanView[]>(EQUIPMENT_KEYS.loans, adminFetcher);
  // key เดียวกับ AdminLayout — SWR ใช้ผลร่วมกัน ไม่ยิงซ้ำ
  const { data: me } = useSWR<{ isManager?: boolean }>('/api/admin/me', adminFetcher, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  const audit = useSWR<AuditEntry[]>(me?.isManager ? EQUIPMENT_KEYS.audit : null, adminFetcher);

  const overdue = loans.data?.filter((l) => l.overdue);

  return (
    <EquipmentShell>
      <Panel title="ส่งออกข้อมูล">
        <p className="text-sm text-ink-soft">
          ดาวน์โหลดไฟล์ CSV เปิดด้วย Excel หรือนำเข้า Google Sheets แล้วเชื่อมต่อ Looker Studio ได้
        </p>
        <div className="flex flex-wrap gap-2">
          {EXPORTS.map((e) => (
            <a
              key={e.type}
              href={equipmentExportUrl(e.type)}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-4 py-2 text-sm font-medium text-emerald-deep transition hover:bg-emerald-050"
            >
              <Icon name="download" size={18} />
              {e.label}
            </a>
          ))}
        </div>
      </Panel>

      <Panel title="รายการยืมเกินกำหนด">
        <OutstandingTable
          loans={overdue}
          error={loans.error}
          onRetry={() => void loans.mutate()}
          emptyText="ไม่มีรายการเกินกำหนด"
        />
      </Panel>

      {me?.isManager ? (
        <Panel title="บันทึกการใช้งาน (200 รายการล่าสุด)">
          <TableCard
            head={
              <>
                <th className={thClass}>เวลา</th>
                <th className={thClass}>ผู้ทำรายการ</th>
                <th className={thClass}>การกระทำ</th>
                <th className={thClass}>รายละเอียด</th>
              </>
            }
          >
            <TableBody
              items={audit.data}
              error={audit.error}
              colSpan={4}
              onRetry={() => void audit.mutate()}
              emptyText="ยังไม่มีบันทึก"
            >
              {(a) => (
                <tr key={a.id} className="border-b border-black/5 last:border-b-0">
                  <td className={`${tdClass} whitespace-nowrap text-ink-soft`}>{thaiDateTime(a.at)}</td>
                  <td className={tdClass}>{a.email ?? a.userId}</td>
                  <td className={`${tdClass} whitespace-nowrap`}>{AUDIT_LABELS[a.action] ?? a.action}</td>
                  <td className={tdClass}>{a.details}</td>
                </tr>
              )}
            </TableBody>
          </TableCard>
        </Panel>
      ) : null}
    </EquipmentShell>
  );
}

export const getServerSideProps = getFeatureSsrProps('equipment');

export default withMemberGuard(ReportsPage);
```

- [ ] **Step 2: ทดสอบมือ**

Run: `npm run dev` แล้วเปิด `/admin/equipment/reports`
Expected:
- กดปุ่มทั้ง 4 ได้ไฟล์ `equipment-<type>-<วันนี้>.csv` · เปิดใน Excel/Numbers ภาษาไทยไม่เพี้ยน หัวคอลัมน์ไทย
- ยืมรายการที่กำหนดคืนเป็นเมื่อวาน (แก้ช่องวันยืม/กำหนดคืนให้ย้อนหลัง) → ขึ้นในตาราง "รายการยืมเกินกำหนด" ป้ายแดง · หน้าภาพรวมการ์ด "เกินกำหนด" เป็นตัวแดง
- dev-open = ผู้จัดการ → เห็นบันทึกการใช้งาน: "เพิ่มครุภัณฑ์ EQ-001", "ยืม EQ-001 ×2 → นายสมชาย", "รับคืน EQ-001 ×1"

- [ ] **Step 3: Commit**

```bash
git add src/pages/admin/equipment/reports.tsx
git commit -m "feat(equipment): หน้ารายงาน ส่งออก CSV รายการเกินกำหนด และบันทึกการใช้งาน"
```

---

### Task 16: ตรวจทั้งหมด

**Files:** ไม่มีไฟล์ใหม่ (แก้เฉพาะสิ่งที่ตรวจเจอ)

- [ ] **Step 1: เทสต์ทั้งหมด**

Run: `npm test`
Expected: PASS ทุกไฟล์ รวม `equipment.test.ts`, `equipment-schema.test.ts`, `user-access.test.ts`, `api-guard-coverage.test.ts`

- [ ] **Step 2: lint**

Run: `npm run lint`
Expected: ไม่มี error

- [ ] **Step 3: build**

Run: `npm run build`
Expected: สำเร็จ · รายการ route มี `/admin/equipment`, `/admin/equipment/assets`, `/admin/equipment/borrowers`, `/admin/equipment/loans`, `/admin/equipment/returns`, `/admin/equipment/reports` และ `/api/admin/equipment/*`

- [ ] **Step 4: ทดสอบสิทธิ์ (ต้องตั้ง Clerk ใน `.env.local`)**

ถ้ามี Clerk ในเครื่อง dev:
- สมาชิกที่ไม่มีสิทธิ์ `equipment` → ไม่เห็นเมนู · เปิด `/admin/equipment` ตรง ๆ ถูกเด้งไปหน้าแรกที่ตัวเองมีสิทธิ์ · `curl` `/api/admin/equipment/assets` ได้ 403 `feature_denied`
- ผู้จัดการติ๊กสิทธิ์ "ยืม–คืนครุภัณฑ์" ให้ในหน้าจัดการผู้ใช้ → เห็นเมนูและใช้งานได้ · หน้ารายงานไม่เห็นบันทึกการใช้งาน · `/api/admin/equipment/audit` ได้ 403 `manager_only`

ถ้าไม่มี Clerk ให้บันทึกในรายงานส่งงานว่าข้อนี้ยังไม่ได้ทดสอบ

- [ ] **Step 5: ทดสอบกับ Mongo (ถ้ามี `MONGODB_URI` ของ dev)**

ทำซ้ำขั้นทดสอบมือของงาน 11–15 กับ Mongo แล้วตรวจใน Mongo shell / Compass:
- collection `equipmentAssets` มี index `id_1` และ `code_1` แบบ unique
- เอกสารไม่มี `_id` รั่วออกใน API (ดู response ใน DevTools)
- `onLoan` ของครุภัณฑ์ = ผลรวม `qty − returned` ของรายการยืมของมัน

ถ้าไม่มี Mongo ของ dev ให้บันทึกว่าข้อนี้ยังไม่ได้ทดสอบ

- [ ] **Step 6: Commit การแก้จากการตรวจ (ถ้ามี)**

```bash
git status
git add <ไฟล์ที่แก้>
git commit -m "fix(equipment): แก้ตามการตรวจรวม"
```
