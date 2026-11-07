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
