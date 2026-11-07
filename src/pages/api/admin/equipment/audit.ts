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
