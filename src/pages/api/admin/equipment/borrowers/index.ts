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
