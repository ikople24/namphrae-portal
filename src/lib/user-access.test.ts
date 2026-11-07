import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEATURES,
  FEATURES,
  FEATURE_HOME,
  FEATURE_LABELS,
  firstAllowedPath,
  hasFeature,
  isEnvManager,
  resolveAccess,
} from '@/lib/user-access';

describe('resolveAccess', () => {
  it('ไม่มี doc → ชุดเริ่มต้น calendar+data ไม่ใช่ผู้จัดการ', () => {
    const r = resolveAccess({ doc: null, clerkId: 'user_a', managerEnvId: undefined });
    expect(r).toEqual({ isManager: false, features: ['calendar', 'data'] });
    expect(r.features).toEqual([...DEFAULT_FEATURES]);
  });

  it('clerkId ตรงกับ env → ผู้จัดการเสมอ เห็นครบ แม้ doc บอกไม่ใช่', () => {
    const r = resolveAccess({
      doc: { features: [], isManager: false },
      clerkId: 'user_mgr',
      managerEnvId: 'user_mgr',
    });
    expect(r.isManager).toBe(true);
    expect(r.features).toEqual([...FEATURES]);
  });

  it('doc.isManager → เห็นทุกฟีเจอร์', () => {
    const r = resolveAccess({
      doc: { features: ['map'], isManager: true },
      clerkId: 'user_b',
      managerEnvId: undefined,
    });
    expect(r.isManager).toBe(true);
    expect(r.features).toEqual([...FEATURES]);
  });

  it('doc มี features [] → ไม่เห็นอะไรเลย (ไม่ fallback เป็น default)', () => {
    const r = resolveAccess({
      doc: { features: [], isManager: false },
      clerkId: 'user_c',
      managerEnvId: undefined,
    });
    expect(r.features).toEqual([]);
  });

  it('กรอง key แปลกทิ้ง และคืนตามลำดับ canonical', () => {
    const r = resolveAccess({
      doc: { features: ['settings', 'hack', 'links'], isManager: false },
      clerkId: 'user_d',
      managerEnvId: undefined,
    });
    expect(r.features).toEqual(['links', 'settings']);
  });

  it('env ว่าง ("" หรือ undefined) ไม่ทำให้ใครเป็นผู้จัดการ', () => {
    expect(resolveAccess({ doc: null, clerkId: '', managerEnvId: '' }).isManager).toBe(false);
    expect(isEnvManager('', '')).toBe(false);
    expect(isEnvManager(null, undefined)).toBe(false);
  });
});

describe('hasFeature / firstAllowedPath', () => {
  it('ผู้จัดการมีทุกฟีเจอร์ และหน้าแรกคือ /admin', () => {
    const mgr = { isManager: true, features: [...FEATURES] };
    expect(hasFeature(mgr, 'settings')).toBe(true);
    expect(firstAllowedPath(mgr)).toBe('/admin');
  });

  it('สมาชิก default → หน้าแรกคือ /admin/calendar', () => {
    const r = resolveAccess({ doc: null, clerkId: 'u', managerEnvId: undefined });
    expect(hasFeature(r, 'links')).toBe(false);
    expect(firstAllowedPath(r)).toBe('/admin/calendar');
  });

  it('ไม่มีสิทธิ์เลย → null', () => {
    expect(firstAllowedPath({ isManager: false, features: [] })).toBe(null);
  });
});

describe('สิทธิ์ forest', () => {
  it('อยู่ใน FEATURES แต่ไม่อยู่ในชุดเริ่มต้น — ผู้จัดการต้องติ๊กเปิดเอง', () => {
    expect(FEATURES).toContain('forest');
    expect(DEFAULT_FEATURES).not.toContain('forest');
  });

  it('สมาชิกเดิมที่ยังไม่เคยถูกตั้งค่า ไม่ได้สิทธิ์นี้ติดมาเงียบ ๆ', () => {
    const r = resolveAccess({ doc: null, clerkId: 'user_a', managerEnvId: undefined });
    expect(hasFeature({ features: r.features, isManager: false }, 'forest')).toBe(false);
  });

  it('ผู้จัดการเห็นทุกฟีเจอร์รวม forest', () => {
    const r = resolveAccess({ doc: null, clerkId: 'mgr', managerEnvId: 'mgr' });
    expect(hasFeature({ features: r.features, isManager: r.isManager }, 'forest')).toBe(true);
  });

  it('มีหน้าแรกและป้ายภาษาไทยครบเหมือนฟีเจอร์อื่น', () => {
    expect(FEATURE_HOME.forest).toBe('/admin/forest');
    expect(FEATURE_LABELS.map((f) => f.key)).toContain('forest');
  });
});

describe('สิทธิ์ saraban', () => {
  it('อยู่ใน FEATURES แต่ไม่อยู่ในชุดเริ่มต้น — ผู้จัดการต้องติ๊กเปิดเอง', () => {
    expect(FEATURES).toContain('saraban');
    expect(DEFAULT_FEATURES).not.toContain('saraban');
  });

  it('สมาชิกเดิมที่ยังไม่เคยถูกตั้งค่า ไม่ได้สิทธิ์นี้ติดมาเงียบ ๆ', () => {
    const r = resolveAccess({ doc: null, clerkId: 'user_a', managerEnvId: undefined });
    expect(hasFeature({ features: r.features, isManager: false }, 'saraban')).toBe(false);
  });

  it('หน้าแรกอยู่นอก /admin เพราะสารบรรณมี shell ของตัวเอง', () => {
    expect(FEATURE_HOME.saraban).toBe('/saraban');
    expect(firstAllowedPath({ isManager: false, features: ['saraban'] })).toBe('/saraban');
  });

  it('ต่อท้ายฟีเจอร์เดิม — สมาชิกที่มีทั้งปฏิทินและสารบรรณยังเข้าปฏิทินก่อนเหมือนเดิม', () => {
    expect(FEATURES.slice(-3, -1)).toEqual(['saraban', 'files']);
    expect(firstAllowedPath({ isManager: false, features: ['calendar', 'saraban'] })).toBe(
      '/admin/calendar'
    );
  });

  it('มีป้ายภาษาไทยในหน้าจัดการผู้ใช้', () => {
    expect(FEATURE_LABELS.find((f) => f.key === 'saraban')?.label).toBe('ระบบสารบรรณ');
  });
});

describe('สิทธิ์ files (คลังไฟล์)', () => {
  it('ต่อจากสารบรรณ แต่ไม่อยู่ในชุดเริ่มต้น — ผู้จัดการต้องติ๊กเปิดเอง', () => {
    expect(FEATURES.at(-2)).toBe('files');
    expect(DEFAULT_FEATURES).not.toContain('files');
  });

  it('สมาชิกเดิมที่ยังไม่เคยถูกตั้งค่า ไม่ได้สิทธิ์อัปโหลด/ลบติดมาเงียบ ๆ', () => {
    const r = resolveAccess({ doc: null, clerkId: 'user_a', managerEnvId: undefined });
    expect(hasFeature({ features: r.features, isManager: false }, 'files')).toBe(false);
  });

  it('ผู้จัดการได้สิทธิ์ files', () => {
    const r = resolveAccess({ doc: null, clerkId: 'mgr', managerEnvId: 'mgr' });
    expect(hasFeature(r, 'files')).toBe(true);
  });

  it('มีหน้าแรกและป้ายภาษาไทยในหน้าจัดการผู้ใช้', () => {
    expect(FEATURE_HOME.files).toBe('/admin/files');
    expect(firstAllowedPath({ isManager: false, features: ['files'] })).toBe('/admin/files');
    expect(FEATURE_LABELS.find((f) => f.key === 'files')?.label).toBe('คลังไฟล์ (อัปโหลด/ลบ)');
  });
});

describe('สิทธิ์ equipment (ยืม–คืนครุภัณฑ์)', () => {
  it('อยู่ท้ายสุดของ FEATURES แต่ไม่อยู่ในชุดเริ่มต้น — ผู้จัดการต้องติ๊กเปิดเอง', () => {
    expect(FEATURES.at(-1)).toBe('equipment');
    expect(DEFAULT_FEATURES).not.toContain('equipment');
  });

  it('สมาชิกเดิมที่ยังไม่เคยถูกตั้งค่า ไม่ได้สิทธิ์ติดมาเงียบ ๆ', () => {
    const r = resolveAccess({ doc: null, clerkId: 'user_a', managerEnvId: undefined });
    expect(hasFeature({ features: r.features, isManager: false }, 'equipment')).toBe(false);
  });

  it('ผู้จัดการได้สิทธิ์ equipment', () => {
    const r = resolveAccess({ doc: null, clerkId: 'mgr', managerEnvId: 'mgr' });
    expect(hasFeature(r, 'equipment')).toBe(true);
  });

  it('มีหน้าแรกและป้ายภาษาไทยในหน้าจัดการผู้ใช้', () => {
    expect(FEATURE_HOME.equipment).toBe('/admin/equipment');
    expect(firstAllowedPath({ isManager: false, features: ['equipment'] })).toBe('/admin/equipment');
    expect(FEATURE_LABELS.find((f) => f.key === 'equipment')?.label).toBe('ยืม–คืนครุภัณฑ์');
  });
});
