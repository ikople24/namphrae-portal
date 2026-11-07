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
