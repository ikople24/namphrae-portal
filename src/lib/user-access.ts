// Pure model ของชั้นสิทธิ์รายฟีเจอร์ (namphrae_portal.userAccess) — client-safe,
// ห้าม import mongo/clerk. กฎทั้งหมดตรึงด้วย user-access.test.ts
// (แพทเทิร์นเดียวกับ admin-registry-gate.ts)

// ต่อท้ายสุดโดยตั้งใจ — firstAllowedPath() เลือกหน้าแรกตามลำดับนี้ ฟีเจอร์ใหม่ต่อท้ายไว้
// สมาชิกเดิมที่ได้สิทธิ์เพิ่มจะยังเข้าหน้าเดิมก่อนเหมือนเคย
export const FEATURES = [
  'links',
  'categories',
  'calendar',
  'map',
  'forest',
  'data',
  'settings',
  'saraban',
  'files',
  'equipment',
] as const;
export type FeatureKey = (typeof FEATURES)[number];

// สมาชิกที่ผู้จัดการยังไม่เคยตั้งค่า (รวมสมาชิกเก่าทุกคน ณ วันเปิดใช้ระบบสิทธิ์)
export const DEFAULT_FEATURES: readonly FeatureKey[] = ['calendar', 'data'];

// หน้าแรกของแต่ละฟีเจอร์ — ใช้เป็นปลายทาง redirect เมื่อเข้าหน้าที่ไม่มีสิทธิ์
// ลำดับความสำคัญ = ลำดับใน FEATURES
export const FEATURE_HOME: Record<FeatureKey, string> = {
  links: '/admin',
  categories: '/admin/categories',
  calendar: '/admin/calendar',
  map: '/admin/map',
  forest: '/admin/forest',
  data: '/admin/data',
  settings: '/admin/settings',
  // นอก /admin — ระบบสารบรรณมี shell ของตัวเอง (สเปก 2026-09-13 ข้อ 1.3)
  saraban: '/saraban',
  // สิทธิ์ files คือสิทธิ์ "จัดการ" (อัปโหลด/แก้ชื่อ/ลบ) — การดูคลังไฟล์เปิดให้สมาชิกทุกคน
  // (สเปก 2026-10-31 ข้อ 3) แต่หน้าแรกของคนที่มีสิทธิ์นี้อย่างเดียวก็คือคลังไฟล์
  files: '/admin/files',
  equipment: '/admin/equipment',
};

export const FEATURE_LABELS: { key: FeatureKey; label: string }[] = [
  { key: 'links', label: 'ลิงก์บริการ' },
  { key: 'categories', label: 'หมวดหมู่' },
  { key: 'calendar', label: 'ปฏิทิน' },
  { key: 'map', label: 'แผนที่' },
  { key: 'forest', label: 'ข้อมูลป่าไม้' },
  { key: 'data', label: 'นำเข้า/ส่งออก' },
  { key: 'settings', label: 'ตั้งค่าเว็บ' },
  { key: 'saraban', label: 'ระบบสารบรรณ' },
  { key: 'files', label: 'คลังไฟล์ (อัปโหลด/ลบ)' },
  { key: 'equipment', label: 'ยืม–คืนครุภัณฑ์' },
];

export type ResolvedAccess = { features: FeatureKey[]; isManager: boolean };

export function isEnvManager(
  clerkId: string | null | undefined,
  managerEnvId: string | undefined
): boolean {
  return Boolean(managerEnvId) && clerkId === managerEnvId;
}

// doc ไม่มี = ใช้ default; doc มีแต่ features ว่าง = ไม่เห็นอะไรเลย (ตั้งใจ —
// ผู้จัดการถอดหมดแล้ว ต้องไม่เด้งกลับเป็น default เอง)
export function resolveAccess(args: {
  doc: { features?: unknown; isManager?: unknown } | null;
  clerkId: string;
  managerEnvId: string | undefined;
}): ResolvedAccess {
  const isManager =
    isEnvManager(args.clerkId, args.managerEnvId) || args.doc?.isManager === true;
  if (isManager) return { isManager: true, features: [...FEATURES] };
  if (!args.doc) return { isManager: false, features: [...DEFAULT_FEATURES] };
  const stored = Array.isArray(args.doc.features) ? args.doc.features : [];
  return { isManager: false, features: FEATURES.filter((f) => stored.includes(f)) };
}

export function hasFeature(
  access: { features: FeatureKey[]; isManager: boolean },
  feature: FeatureKey
): boolean {
  return access.isManager || access.features.includes(feature);
}

export function firstAllowedPath(access: ResolvedAccess): string | null {
  if (access.isManager) return '/admin';
  const first = FEATURES.find((f) => access.features.includes(f));
  return first ? FEATURE_HOME[first] : null;
}
