import type { NextApiRequest, NextApiResponse } from 'next';
import { requireFeature } from '@/lib/auth-server';
import {
  assetsCsv,
  borrowersCsv,
  exportFileName,
  isExportType,
  loansCsv,
  nowBangkok,
  returnsCsv,
} from '@/lib/equipment';
import { sendEquipmentError } from '@/lib/equipment-http';
import { listAssets, listBorrowers, listLoans, listReturns } from '@/lib/equipment-store';
import type { ExportType } from '@/types/equipment';

const BUILDERS: Record<ExportType, () => Promise<string>> = {
  assets: async () => assetsCsv(await listAssets()),
  borrowers: async () => borrowersCsv(await listBorrowers()),
  loans: async () => loansCsv(await listLoans()),
  returns: async () => returnsCsv(await listReturns()),
};

// GET /api/admin/equipment/export?type=assets|borrowers|loans|returns — ดาวน์โหลด CSV
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const admin = await requireFeature(req, res, 'equipment');
  if (!admin) return;

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  const type = req.query.type;
  if (!isExportType(type)) return res.status(400).json({ error: 'invalid_export_type' });
  try {
    const csv = await BUILDERS[type]();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${exportFileName(type, nowBangkok().slice(0, 10))}"`
    );
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // res.end ส่งสตริงตรง ๆ ไม่ผ่านการแปลงของ res.send/json
    res.status(200).end(csv);
  } catch (err) {
    return sendEquipmentError(res, err, 'GET /api/admin/equipment/export');
  }
}
