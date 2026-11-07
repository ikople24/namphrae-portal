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
