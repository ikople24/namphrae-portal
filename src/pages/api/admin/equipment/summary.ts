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
