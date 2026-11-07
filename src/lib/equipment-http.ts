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
