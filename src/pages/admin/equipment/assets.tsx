import { useState } from 'react';
import useSWR from 'swr';
import { withMemberGuard } from '@/components/admin/MemberGuard';
import Icon from '@/components/Icon';
import AssetDialog from '@/components/equipment/AssetDialog';
import EquipmentShell from '@/components/equipment/EquipmentShell';
import { inputClass, Notice, primaryButton, TableBody, TableCard, tdClass, thClass } from '@/components/equipment/ui';
import { adminFetcher } from '@/lib/admin-api';
import { getFeatureSsrProps } from '@/lib/auth-server';
import { matchesSearch } from '@/lib/equipment';
import { EQUIPMENT_KEYS, refreshEquipment } from '@/lib/equipment-api';
import type { AssetView } from '@/types/equipment';

function AssetsPage() {
  const { data, error, mutate } = useSWR<AssetView[]>(EQUIPMENT_KEYS.assets, adminFetcher);
  const [term, setTerm] = useState('');
  const [editing, setEditing] = useState<AssetView | 'new' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const shown = data?.filter((a) => matchesSearch([a.code, a.name, a.category, a.location], term));

  async function onSaved(message: string) {
    setEditing(null);
    setNotice(message);
    await refreshEquipment('assets', 'summary', 'loans', 'returns');
  }

  return (
    <EquipmentShell
      actions={
        <button onClick={() => setEditing('new')} className={primaryButton}>
          <Icon name="add" size={18} />
          เพิ่มครุภัณฑ์
        </button>
      }
    >
      {notice ? <Notice tone="success">{notice}</Notice> : null}

      <input
        type="search"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        placeholder="ค้นหารหัส ชื่อ ประเภท หรือที่เก็บ…"
        aria-label="ค้นหาครุภัณฑ์"
        className={inputClass}
      />

      <TableCard
        head={
          <>
            <th className={thClass}>รหัส</th>
            <th className={thClass}>ชื่อ</th>
            <th className={`${thClass} text-right`}>จำนวน</th>
            <th className={`${thClass} text-right`}>พร้อมให้ยืม</th>
            <th className={`${thClass} hidden md:table-cell`}>ที่เก็บ</th>
            <th className="w-16 px-4 py-3">
              <span className="sr-only">จัดการ</span>
            </th>
          </>
        }
      >
        <TableBody
          items={shown}
          error={error}
          colSpan={6}
          onRetry={() => void mutate()}
          emptyText={term.trim() ? `ไม่พบครุภัณฑ์ที่ตรงกับ “${term.trim()}”` : 'ยังไม่มีครุภัณฑ์'}
        >
          {(a) => (
            <tr key={a.id} className="border-b border-black/5 last:border-b-0">
              <td className={`${tdClass} whitespace-nowrap text-ink-soft`}>{a.code}</td>
              <td className={tdClass}>
                <span className="text-ink">{a.name}</span>
                {a.category ? <span className="block text-xs text-ink-mute">{a.category}</span> : null}
              </td>
              <td className={`${tdClass} whitespace-nowrap text-right`}>
                {a.quantity.toLocaleString('th-TH')} {a.unit}
              </td>
              <td
                className={`${tdClass} text-right font-semibold ${
                  a.available === 0 ? 'text-red-700' : 'text-emerald-deep'
                }`}
              >
                {a.available.toLocaleString('th-TH')}
              </td>
              <td className={`${tdClass} hidden md:table-cell`}>{a.location}</td>
              <td className={`${tdClass} text-right`}>
                <button
                  onClick={() => setEditing(a)}
                  aria-label={`แก้ไข ${a.name}`}
                  title="แก้ไข"
                  className="rounded-lg p-1.5 text-ink-faint transition hover:bg-black/5 hover:text-ink"
                >
                  <Icon name="edit" size={18} />
                </button>
              </td>
            </tr>
          )}
        </TableBody>
      </TableCard>

      {editing ? (
        <AssetDialog
          // key: เปลี่ยนเป้าหมาย (เพิ่ม ↔ แก้ไข / แถวอื่น) แล้วฟอร์มต้องเริ่มใหม่ ไม่งั้นข้อมูลที่พิมพ์ค้างจะบันทึกทับรายการอื่น
          key={editing === 'new' ? 'new' : editing.id}
          asset={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(message) => void onSaved(message)}
        />
      ) : null}
    </EquipmentShell>
  );
}

export const getServerSideProps = getFeatureSsrProps('equipment');

export default withMemberGuard(AssetsPage);
