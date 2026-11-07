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
