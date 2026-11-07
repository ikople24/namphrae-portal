// ตารางรายการที่ยังค้างคืน — ใช้ทั้งหน้าภาพรวมและรายการเกินกำหนดในหน้ารายงาน
import { formatLocalDateTime } from '@/lib/equipment';
import type { LoanView } from '@/types/equipment';
import { OverdueBadge, TableBody, TableCard, tdClass, thClass } from '@/components/equipment/ui';

export default function OutstandingTable({
  loans,
  error,
  onRetry,
  emptyText,
}: {
  loans: LoanView[] | undefined;
  error: unknown;
  onRetry: () => void;
  emptyText: string;
}) {
  return (
    <TableCard
      head={
        <>
          <th className={thClass}>ครุภัณฑ์</th>
          <th className={thClass}>ผู้ยืม</th>
          <th className={`${thClass} text-right`}>จำนวนค้าง</th>
          <th className={thClass}>ครบกำหนด</th>
          <th className={`${thClass} hidden md:table-cell`}>สถานที่</th>
          <th className={thClass}>สถานะ</th>
        </>
      }
    >
      <TableBody items={loans} error={error} colSpan={6} onRetry={onRetry} emptyText={emptyText}>
        {(l) => (
          <tr key={l.id} className="border-b border-black/5 last:border-b-0">
            <td className={tdClass}>
              <span className="text-ink">{l.assetName}</span>
              <span className="block text-xs text-ink-mute">{l.assetCode}</span>
            </td>
            <td className={tdClass}>
              {l.borrowerName}
              {l.department ? <span className="block text-xs text-ink-mute">{l.department}</span> : null}
            </td>
            <td className={`${tdClass} text-right`}>
              {l.outstanding.toLocaleString('th-TH')} {l.unit}
            </td>
            <td className={`${tdClass} whitespace-nowrap`}>{formatLocalDateTime(l.dueAt)}</td>
            <td className={`${tdClass} hidden md:table-cell`}>{l.place}</td>
            <td className={tdClass}>
              <OverdueBadge overdue={l.overdue} />
            </td>
          </tr>
        )}
      </TableBody>
    </TableCard>
  );
}
