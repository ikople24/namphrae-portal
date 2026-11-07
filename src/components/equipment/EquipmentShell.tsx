// AdminLayout + แถบแท็บของระบบยืม–คืนครุภัณฑ์ (สเปก 2026-11-07 ข้อ 5)
import Link from 'next/link';
import { useRouter } from 'next/router';
import type { ReactNode } from 'react';
import AdminLayout from '@/components/admin/AdminLayout';

const TABS = [
  { href: '/admin/equipment', label: 'ภาพรวม' },
  { href: '/admin/equipment/assets', label: 'ครุภัณฑ์' },
  { href: '/admin/equipment/borrowers', label: 'ผู้ยืม' },
  { href: '/admin/equipment/loans', label: 'ยืม' },
  { href: '/admin/equipment/returns', label: 'รับคืน' },
  { href: '/admin/equipment/reports', label: 'รายงาน' },
] as const;

export default function EquipmentShell({
  actions,
  children,
}: {
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { pathname } = useRouter();
  return (
    <AdminLayout title="ยืม–คืนครุภัณฑ์" actions={actions}>
      <nav
        aria-label="เมนูยืม–คืนครุภัณฑ์"
        className="-mt-1 mb-5 flex gap-1 overflow-x-auto border-b border-black/[0.07]"
      >
        {TABS.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 font-display text-[13px] font-medium transition ${
                active
                  ? 'border-emerald text-emerald-deep'
                  : 'border-transparent text-ink-faint hover:text-ink'
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
      <div className="space-y-5">{children}</div>
    </AdminLayout>
  );
}
