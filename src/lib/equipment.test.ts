// src/lib/equipment.test.ts
import { describe, expect, it, vi } from 'vitest';
import {
  AUDIT_LABELS,
  assetsCsv,
  availableOf,
  canReserve,
  canReturn,
  equipmentErrorMessage,
  exportFileName,
  formatLocalDateTime,
  isDuplicateKeyError,
  isExportType,
  isOverdue,
  joinLoans,
  joinReturns,
  loansCsv,
  matchesSearch,
  nowBangkok,
  reserveThenInsert,
  summarize,
  toActor,
  toCsv,
} from '@/lib/equipment';
import type { Asset, Borrower, EquipmentReturn, Loan } from '@/types/equipment';

const asset = (over: Partial<Asset> = {}): Asset => ({
  id: 'a1',
  code: 'EQ-001',
  name: 'เลื่อยยนต์',
  category: '',
  unit: 'เครื่อง',
  quantity: 3,
  onLoan: 0,
  location: '',
  condition: 'ปกติ',
  note: '',
  createdAt: '2026-11-01T00:00:00.000Z',
  ...over,
});

const borrower: Borrower = { id: 'b1', name: 'นายสมชาย', department: 'อปพร.', phone: '', note: '' };

const loan = (over: Partial<Loan> = {}): Loan => ({
  id: 'l1',
  assetId: 'a1',
  borrowerId: 'b1',
  qty: 2,
  returned: 0,
  borrowedAt: '2026-11-07T09:00',
  dueAt: '2026-11-07T17:00',
  place: '',
  purpose: '',
  note: '',
  createdBy: { userId: 'u1' },
  createdAt: '2026-11-07T02:00:00.000Z',
  ...over,
});

describe('nowBangkok', () => {
  it('UTC 17:30 = วันถัดไป 00:30 เวลาไทย', () => {
    expect(nowBangkok(new Date('2026-11-07T17:30:00Z'))).toBe('2026-11-08T00:30');
  });
});

describe('isOverdue', () => {
  it('ก่อนกำหนด / พอดีนาที = ไม่เกิน', () => {
    expect(isOverdue(loan(), '2026-11-07T16:59')).toBe(false);
    expect(isOverdue(loan(), '2026-11-07T17:00')).toBe(false);
  });

  it('เลยกำหนดและยังค้าง = เกิน', () => {
    expect(isOverdue(loan(), '2026-11-07T17:01')).toBe(true);
  });

  it('คืนครบแล้วไม่เกินแม้เลยกำหนด', () => {
    expect(isOverdue(loan({ returned: 2 }), '2026-12-01T00:00')).toBe(false);
  });
});

describe('availableOf / canReserve / canReturn', () => {
  it('คงเหลือ = จำนวน − ยืมค้าง', () => {
    expect(availableOf(asset({ quantity: 5, onLoan: 2 }))).toBe(3);
  });

  it('ยืมพอดียอดผ่าน เกินหนึ่งชิ้นไม่ผ่าน', () => {
    expect(canReserve(asset({ quantity: 3, onLoan: 1 }), 2)).toBe(true);
    expect(canReserve(asset({ quantity: 3, onLoan: 1 }), 3)).toBe(false);
  });

  it('ยืมสองครั้งรวมกันเกินยอด ครั้งที่สองไม่ผ่าน', () => {
    const a = asset({ quantity: 3 });
    expect(canReserve(a, 2)).toBe(true);
    a.onLoan += 2;
    expect(canReserve(a, 2)).toBe(false);
  });

  it('คืนบางส่วนแล้วคืนเกินยอดค้างไม่ผ่าน', () => {
    const l = loan({ qty: 3, returned: 2 });
    expect(canReturn(l, 1)).toBe(true);
    expect(canReturn(l, 2)).toBe(false);
  });
});

describe('reserveThenInsert', () => {
  it('จองไม่ได้ → null และไม่ insert', async () => {
    const insert = vi.fn();
    const r = await reserveThenInsert({ reserve: async () => false, insert, release: async () => {} });
    expect(r).toBeNull();
    expect(insert).not.toHaveBeenCalled();
  });

  it('จองได้ → คืนผลของ insert ไม่ release', async () => {
    const release = vi.fn(async () => {});
    const r = await reserveThenInsert({ reserve: async () => true, insert: async () => 'ok', release });
    expect(r).toBe('ok');
    expect(release).not.toHaveBeenCalled();
  });

  it('insert ล้ม → release แล้วโยน error เดิม', async () => {
    const release = vi.fn(async () => {});
    const boom = new Error('insert failed');
    await expect(
      reserveThenInsert({ reserve: async () => true, insert: async () => Promise.reject(boom), release })
    ).rejects.toBe(boom);
    expect(release).toHaveBeenCalledOnce();
  });

  it('release ล้มด้วย → ยังโยน error ของ insert', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const boom = new Error('insert failed');
    await expect(
      reserveThenInsert({
        reserve: async () => true,
        insert: async () => Promise.reject(boom),
        release: async () => Promise.reject(new Error('release failed')),
      })
    ).rejects.toBe(boom);
    spy.mockRestore();
  });
});

describe('joinLoans / joinReturns / summarize', () => {
  const now = '2026-11-08T00:00';
  const loans = [
    loan({ id: 'old', createdAt: '2026-11-01T00:00:00.000Z', returned: 2 }),
    loan({ id: 'new', createdAt: '2026-11-07T00:00:00.000Z' }),
  ];

  it('เติมชื่อครุภัณฑ์/ผู้ยืม ยอดค้าง เกินกำหนด และเรียงใหม่ก่อน', () => {
    const r = joinLoans(loans, [asset()], [borrower], now);
    expect(r.map((l) => l.id)).toEqual(['new', 'old']);
    expect(r[0]).toMatchObject({
      assetCode: 'EQ-001',
      assetName: 'เลื่อยยนต์',
      unit: 'เครื่อง',
      borrowerName: 'นายสมชาย',
      department: 'อปพร.',
      outstanding: 2,
      overdue: true,
    });
    expect(r[1]).toMatchObject({ outstanding: 0, overdue: false });
  });

  it('หาครุภัณฑ์/ผู้ยืมไม่เจอ → ป้าย (ไม่พบ)', () => {
    const [r] = joinLoans([loan()], [], [], now);
    expect(r.assetName).toBe('(ไม่พบ)');
    expect(r.borrowerName).toBe('(ไม่พบ)');
  });

  it('joinReturns เติมชื่อจากรายการยืม', () => {
    const ret: EquipmentReturn = {
      id: 'r1',
      loanId: 'new',
      qty: 1,
      returnedAt: '2026-11-07T12:00',
      condition: 'ปกติ',
      note: '',
      receivedBy: { userId: 'u1' },
      createdAt: '2026-11-07T05:00:00.000Z',
    };
    const [r] = joinReturns([ret], loans, [asset()], [borrower]);
    expect(r).toMatchObject({ assetCode: 'EQ-001', assetName: 'เลื่อยยนต์', borrowerName: 'นายสมชาย' });
  });

  it('summarize นับเฉพาะรายการที่ยังค้าง', () => {
    const views = joinLoans(loans, [asset({ quantity: 5, onLoan: 2 })], [borrower], now);
    const s = summarize([asset({ quantity: 5, onLoan: 2 })], views);
    expect(s).toMatchObject({ assets: 1, total: 5, available: 3, borrowed: 2, overdue: 1 });
    expect(s.recent.map((l) => l.id)).toEqual(['new']);
  });
});

describe('matchesSearch', () => {
  it('คำค้นว่างผ่านทุกแถว · ไม่สนตัวพิมพ์ · ตรงช่องใดช่องหนึ่ง', () => {
    expect(matchesSearch(['EQ-001'], '  ')).toBe(true);
    expect(matchesSearch(['EQ-001', 'เลื่อยยนต์'], 'eq-0')).toBe(true);
    expect(matchesSearch(['EQ-001', 'เลื่อยยนต์'], 'เลื่อย')).toBe(true);
    expect(matchesSearch(['EQ-001', undefined], 'ไฟฉาย')).toBe(false);
  });
});

describe('formatLocalDateTime', () => {
  it('แสดงวันเวลาแบบไทย', () => {
    expect(formatLocalDateTime('2026-11-07T14:30')).toBe('7 พ.ย. 2569 14:30');
  });

  it('ผิดรูป = ""', () => {
    expect(formatLocalDateTime('')).toBe('');
  });
});

describe('CSV', () => {
  it('มี BOM แยกบรรทัด \\r\\n และ escape เครื่องหมายคำพูด', () => {
    expect(toCsv(['ก', 'ข'], [['a"b', 1]])).toBe('﻿"ก","ข"\r\n"a""b","1"');
  });

  it('ค่าที่ขึ้นต้นด้วย = + - @ ถูกเติม \' กันสูตร', () => {
    expect(toCsv(['x'], [['=SUM(A1)'], ['+1'], ['-1'], ['@x']])).toBe(
      '﻿"x"\r\n"\'=SUM(A1)"\r\n"\'+1"\r\n"\'-1"\r\n"\'@x"'
    );
  });

  it('ไม่มีแถว = BOM + หัวคอลัมน์', () => {
    expect(toCsv(['x'], [])).toBe('﻿"x"');
  });

  it('assetsCsv ใช้หัวคอลัมน์ไทย ไม่ส่ง id / onLoan', () => {
    const csv = assetsCsv([{ ...asset({ onLoan: 1 }), available: 2 }]);
    const [header, row] = csv.slice(1).split('\r\n');
    expect(header).toBe(
      '"รหัส","ชื่อครุภัณฑ์","ประเภท","หน่วยนับ","จำนวนทั้งหมด","พร้อมให้ยืม","ที่เก็บ","สภาพ","หมายเหตุ"'
    );
    expect(row).toBe('"EQ-001","เลื่อยยนต์","","เครื่อง","3","2","","ปกติ",""');
  });

  it('loansCsv แสดงวันเวลาแบบ "YYYY-MM-DD HH:mm"', () => {
    const [view] = joinLoans([loan()], [asset()], [borrower], '2026-11-08T00:00');
    const row = loansCsv([view]).split('\r\n')[1];
    expect(row).toContain('"2026-11-07 09:00"');
    expect(row).toContain('"ใช่"');
  });

  it('isExportType / exportFileName', () => {
    expect(isExportType('loans')).toBe(true);
    expect(isExportType('users')).toBe(false);
    expect(isExportType(['loans'])).toBe(false);
    expect(exportFileName('loans', '2026-11-07')).toBe('equipment-loans-2026-11-07.csv');
  });
});

describe('ตัวช่วยอื่น', () => {
  it('toActor ไม่ใส่ email เมื่อไม่มี (Mongo จะเก็บ undefined เป็น null)', () => {
    expect(toActor({ userId: 'u1' })).toEqual({ userId: 'u1' });
    expect(toActor({ userId: 'u1', email: 'a@b' })).toEqual({ userId: 'u1', email: 'a@b' });
  });

  it('isDuplicateKeyError จับ code 11000 เท่านั้น', () => {
    expect(isDuplicateKeyError({ code: 11000 })).toBe(true);
    expect(isDuplicateKeyError(new Error('x'))).toBe(false);
    expect(isDuplicateKeyError(null)).toBe(false);
  });

  it('ข้อความ error: code ที่รู้จัก / ไม่รู้จัก / ชื่อใน Object.prototype', () => {
    expect(equipmentErrorMessage('not_enough_available')).toBe('จำนวนคงเหลือไม่เพียงพอ');
    expect(equipmentErrorMessage('whatever')).toBe('เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
    expect(equipmentErrorMessage('constructor')).toBe('เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
    expect(equipmentErrorMessage(undefined)).toBe('เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
  });

  it('มีป้ายไทยครบทุก action ของ audit', () => {
    expect(Object.keys(AUDIT_LABELS).sort()).toEqual(
      ['create-asset', 'create-borrower', 'create-loan', 'return', 'update-asset', 'update-borrower']
    );
  });
});
