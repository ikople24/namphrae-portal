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
