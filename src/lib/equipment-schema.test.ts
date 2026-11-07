// src/lib/equipment-schema.test.ts
import { describe, expect, it } from 'vitest';
import {
  assetInputSchema,
  borrowerInputSchema,
  firstIssueField,
  isLocalDateTime,
  loanInputSchema,
  returnInputSchema,
} from '@/lib/equipment-schema';

const asset = { code: 'EQ-001', name: 'เลื่อยยนต์', quantity: 3 };
const loan = {
  assetId: 'a1',
  borrowerId: 'b1',
  qty: 1,
  borrowedAt: '2026-11-07T09:00',
  dueAt: '2026-11-08T17:00',
};

describe('isLocalDateTime', () => {
  it('รับ YYYY-MM-DDTHH:mm ที่เป็นวันเวลาจริง', () => {
    expect(isLocalDateTime('2026-11-07T14:30')).toBe(true);
    expect(isLocalDateTime('2028-02-29T00:00')).toBe(true);
  });

  it('ปฏิเสธรูปแบบอื่นและวันที่ไม่มีจริง', () => {
    expect(isLocalDateTime('2026-11-07 14:30')).toBe(false);
    expect(isLocalDateTime('2026-11-07T14:30:00')).toBe(false);
    expect(isLocalDateTime('2026-13-01T00:00')).toBe(false);
    expect(isLocalDateTime('2026-02-30T10:00')).toBe(false);
    expect(isLocalDateTime('2026-11-07T24:00')).toBe(false);
    expect(isLocalDateTime('')).toBe(false);
  });

  it('ปฏิเสธปีนอกช่วง ค.ศ. 1900–2100 (เช่นกรอกเป็น พ.ศ.)', () => {
    expect(isLocalDateTime('2569-11-07T14:30')).toBe(false);
    expect(isLocalDateTime('1899-12-31T23:59')).toBe(false);
    expect(isLocalDateTime('2100-12-31T23:59')).toBe(true);
  });
});

describe('assetInputSchema', () => {
  it('เติมค่าเริ่มต้น unit/condition และช่องว่างอื่นเป็น ""', () => {
    const r = assetInputSchema.parse(asset);
    expect(r).toEqual({
      code: 'EQ-001',
      name: 'เลื่อยยนต์',
      category: '',
      unit: 'ชิ้น',
      quantity: 3,
      location: '',
      condition: 'ปกติ',
      note: '',
    });
  });

  it('unit/condition ที่ส่งมาเป็นช่องว่าง ได้ค่าเริ่มต้น', () => {
    const r = assetInputSchema.parse({ ...asset, unit: '  ', condition: '' });
    expect(r.unit).toBe('ชิ้น');
    expect(r.condition).toBe('ปกติ');
  });

  it('trim ข้อความ', () => {
    expect(assetInputSchema.parse({ ...asset, code: '  EQ-9  ' }).code).toBe('EQ-9');
  });

  it('ช่องบังคับว่างหรือช่องว่างล้วนไม่ผ่าน', () => {
    expect(assetInputSchema.safeParse({ ...asset, code: '' }).success).toBe(false);
    expect(assetInputSchema.safeParse({ ...asset, name: '   ' }).success).toBe(false);
  });

  it('เกินความยาวไม่ผ่าน', () => {
    expect(assetInputSchema.safeParse({ ...asset, code: 'x'.repeat(81) }).success).toBe(false);
    expect(assetInputSchema.safeParse({ ...asset, note: 'x'.repeat(1001) }).success).toBe(false);
  });

  it('จำนวนต้องเป็นจำนวนเต็มบวกชนิด number', () => {
    for (const quantity of [0, -1, 1.5, '3', Number.NaN]) {
      expect(assetInputSchema.safeParse({ ...asset, quantity }).success).toBe(false);
    }
  });

  it('ไม่รับ onLoan / id จาก client (ถูกตัดทิ้ง)', () => {
    const r = assetInputSchema.parse({ ...asset, onLoan: 99, id: 'hack' });
    expect(r).not.toHaveProperty('onLoan');
    expect(r).not.toHaveProperty('id');
  });
});

describe('borrowerInputSchema', () => {
  it('ชื่อบังคับ ที่เหลือว่างได้', () => {
    expect(borrowerInputSchema.parse({ name: 'นายสมชาย' })).toEqual({
      name: 'นายสมชาย',
      department: '',
      phone: '',
      note: '',
    });
    expect(borrowerInputSchema.safeParse({ name: '' }).success).toBe(false);
  });
});

describe('loanInputSchema', () => {
  it('ผ่านเมื่อครบ', () => {
    expect(loanInputSchema.parse(loan)).toMatchObject({ ...loan, place: '', purpose: '', note: '' });
  });

  it('วันเวลาผิดรูปไม่ผ่าน', () => {
    expect(loanInputSchema.safeParse({ ...loan, dueAt: '2026-11-08' }).success).toBe(false);
  });

  it('ไม่มี assetId ไม่ผ่าน', () => {
    expect(loanInputSchema.safeParse({ ...loan, assetId: '' }).success).toBe(false);
  });
});

describe('returnInputSchema', () => {
  it('ค่าเริ่มต้นสภาพ = ปกติ', () => {
    const r = returnInputSchema.parse({ loanId: 'l1', qty: 1, returnedAt: '2026-11-08T10:00' });
    expect(r.condition).toBe('ปกติ');
    expect(r.note).toBe('');
  });
});

describe('firstIssueField', () => {
  it('คืนชื่อช่องแรกที่ผิด', () => {
    const r = assetInputSchema.safeParse({ ...asset, quantity: 0 });
    expect(r.success).toBe(false);
    if (!r.success) expect(firstIssueField(r.error)).toBe('quantity');
  });
});
