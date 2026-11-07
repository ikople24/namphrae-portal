import { useState } from 'react';
import useSWR from 'swr';
import { withMemberGuard } from '@/components/admin/MemberGuard';
import Icon from '@/components/Icon';
import BorrowerDialog from '@/components/equipment/BorrowerDialog';
import EquipmentShell from '@/components/equipment/EquipmentShell';
import { inputClass, Notice, primaryButton, TableBody, TableCard, tdClass, thClass } from '@/components/equipment/ui';
import { adminFetcher } from '@/lib/admin-api';
import { getFeatureSsrProps } from '@/lib/auth-server';
import { matchesSearch } from '@/lib/equipment';
import { EQUIPMENT_KEYS, refreshEquipment } from '@/lib/equipment-api';
import type { Borrower } from '@/types/equipment';

function BorrowersPage() {
  const { data, error, mutate } = useSWR<Borrower[]>(EQUIPMENT_KEYS.borrowers, adminFetcher);
  const [term, setTerm] = useState('');
  const [editing, setEditing] = useState<Borrower | 'new' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const shown = data?.filter((b) => matchesSearch([b.name, b.department, b.phone], term));

  async function onSaved(message: string) {
    setEditing(null);
    setNotice(message);
    await refreshEquipment('borrowers', 'loans', 'summary', 'returns');
  }

  return (
    <EquipmentShell
      actions={
        <button onClick={() => setEditing('new')} className={primaryButton}>
          <Icon name="add" size={18} />
          เพิ่มผู้ยืม
        </button>
      }
    >
      {notice ? <Notice tone="success">{notice}</Notice> : null}

      <input
        type="search"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
        placeholder="ค้นหาชื่อ หน่วยงาน หรือเบอร์โทร…"
        aria-label="ค้นหาผู้ยืม"
        className={inputClass}
      />

      <TableCard
        head={
          <>
            <th className={thClass}>ชื่อ</th>
            <th className={thClass}>หน่วยงาน</th>
            <th className={`${thClass} hidden sm:table-cell`}>โทรศัพท์</th>
            <th className="w-16 px-4 py-3">
              <span className="sr-only">จัดการ</span>
            </th>
          </>
        }
      >
        <TableBody
          items={shown}
          error={error}
          colSpan={4}
          onRetry={() => void mutate()}
          emptyText={term.trim() ? `ไม่พบผู้ยืมที่ตรงกับ “${term.trim()}”` : 'ยังไม่มีผู้ยืม'}
        >
          {(b) => (
            <tr key={b.id} className="border-b border-black/5 last:border-b-0">
              <td className={`${tdClass} text-ink`}>{b.name}</td>
              <td className={tdClass}>{b.department}</td>
              <td className={`${tdClass} hidden whitespace-nowrap sm:table-cell`}>{b.phone}</td>
              <td className={`${tdClass} text-right`}>
                <button
                  onClick={() => setEditing(b)}
                  aria-label={`แก้ไข ${b.name}`}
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
        <BorrowerDialog
          // key: เปลี่ยนเป้าหมาย (เพิ่ม ↔ แก้ไข / แถวอื่น) แล้วฟอร์มต้องเริ่มใหม่ ไม่งั้นข้อมูลที่พิมพ์ค้างจะบันทึกทับรายการอื่น
          key={editing === 'new' ? 'new' : editing.id}
          borrower={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(message) => void onSaved(message)}
        />
      ) : null}
    </EquipmentShell>
  );
}

export const getServerSideProps = getFeatureSsrProps('equipment');

export default withMemberGuard(BorrowersPage);
