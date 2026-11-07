// src/lib/equipment-schema.ts
// zod schema ของ input ระบบยืม–คืนครุภัณฑ์ (สเปก 2026-11-07 ข้อ 1) — client-safe บริสุทธิ์
// ความยาวสูงสุดเท่าแอปเดิม · z.object ตัดคีย์ที่ไม่รู้จักทิ้ง (client ตั้ง onLoan/id เองไม่ได้)

import { z } from 'zod';

export const LOCAL_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/**
 * 'YYYY-MM-DDTHH:mm' ที่เป็นวันเวลาจริง — 2026-02-30T10:00 / T24:00 ไม่ผ่าน (เทียบไป–กลับ)
 * ปี ค.ศ. 1900–2100 เท่านั้น: ช่อง datetime-local รับปี พ.ศ. 2569 ได้เงียบ ๆ แล้วคลาด 543 ปี
 * (กำหนดคืนไม่มีวันเกิน) — กันแบบเดียวกับ iso-date.ts / saraban-schema.ts
 */
export function isLocalDateTime(value: string): boolean {
  if (!LOCAL_DATETIME.test(value)) return false;
  const year = Number(value.slice(0, 4));
  if (year < 1900 || year > 2100) return false;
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
