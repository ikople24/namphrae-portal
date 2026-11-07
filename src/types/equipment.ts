// src/types/equipment.ts
// ระบบยืม–คืนครุภัณฑ์ (สเปก 2026-11-07) — วันเวลาที่ผู้ใช้กรอกเก็บเป็น 'YYYY-MM-DDTHH:mm' เวลาไทย
// ส่วน createdAt / at เป็น ISO ที่เซิร์ฟเวอร์ประทับเอง

/** สมาชิก portal ณ ตอนบันทึก */
export type Actor = { userId: string; email?: string };

export type Asset = {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
  /** ยอดที่ยืมค้างอยู่ — ตัวนับที่ store อัปเดตแบบมีเงื่อนไข (สเปกข้อ 2) */
  onLoan: number;
  location: string;
  condition: string;
  note: string;
  createdAt: string;
};

export type Borrower = {
  id: string;
  name: string;
  department: string;
  phone: string;
  note: string;
};

export type Loan = {
  id: string;
  assetId: string;
  borrowerId: string;
  qty: number;
  returned: number;
  borrowedAt: string;
  dueAt: string;
  place: string;
  purpose: string;
  note: string;
  createdBy: Actor;
  createdAt: string;
};

export type EquipmentReturn = {
  id: string;
  loanId: string;
  qty: number;
  returnedAt: string;
  condition: string;
  note: string;
  receivedBy: Actor;
  createdAt: string;
};

export type AuditAction =
  | 'create-asset'
  | 'update-asset'
  | 'create-borrower'
  | 'update-borrower'
  | 'create-loan'
  | 'return';

export type AuditEntry = {
  id: string;
  at: string;
  userId: string;
  email?: string;
  action: AuditAction;
  details: string;
};

export type AssetView = Asset & { available: number };

export type LoanView = Loan & {
  assetCode: string;
  assetName: string;
  unit: string;
  borrowerName: string;
  department: string;
  outstanding: number;
  overdue: boolean;
};

export type ReturnView = EquipmentReturn & {
  assetCode: string;
  assetName: string;
  borrowerName: string;
};

export type EquipmentSummary = {
  assets: number;
  total: number;
  available: number;
  borrowed: number;
  overdue: number;
  recent: LoanView[];
};

export type ExportType = 'assets' | 'borrowers' | 'loans' | 'returns';
