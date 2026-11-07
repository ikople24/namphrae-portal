import useSWR from 'swr';
import { withMemberGuard } from '@/components/admin/MemberGuard';
import EquipmentShell from '@/components/equipment/EquipmentShell';
import LoanForm from '@/components/equipment/LoanForm';
import { OverdueBadge, Panel, TableBody, TableCard, tdClass, thClass } from '@/components/equipment/ui';
import { adminFetcher } from '@/lib/admin-api';
import { getFeatureSsrProps } from '@/lib/auth-server';
import { formatLocalDateTime } from '@/lib/equipment';
import { EQUIPMENT_KEYS } from '@/lib/equipment-api';
import type { AssetView, Borrower, LoanView } from '@/types/equipment';

function LoansPage() {
  const assets = useSWR<AssetView[]>(EQUIPMENT_KEYS.assets, adminFetcher);
  const borrowers = useSWR<Borrower[]>(EQUIPMENT_KEYS.borrowers, adminFetcher);
  const loans = useSWR<LoanView[]>(EQUIPMENT_KEYS.loans, adminFetcher);

  return (
    <EquipmentShell>
      <Panel title="ทำรายการยืม">
        <LoanForm
          assets={assets.data}
          borrowers={borrowers.data}
          loadFailed={Boolean(assets.error || borrowers.error)}
          onRetry={() => {
            void assets.mutate();
            void borrowers.mutate();
          }}
        />
      </Panel>

      <Panel title="ประวัติการยืม">
        <TableCard
          head={
            <>
              <th className={thClass}>ครุภัณฑ์</th>
              <th className={thClass}>ผู้ยืม</th>
              <th className={`${thClass} text-right`}>ยืม</th>
              <th className={`${thClass} text-right`}>ค้างคืน</th>
              <th className={`${thClass} hidden lg:table-cell`}>วันยืม</th>
              <th className={thClass}>ครบกำหนด</th>
              <th className={`${thClass} hidden md:table-cell`}>สถานที่</th>
            </>
          }
        >
          <TableBody
            items={loans.data}
            error={loans.error}
            colSpan={7}
            onRetry={() => void loans.mutate()}
            emptyText="ยังไม่มีรายการยืม"
          >
            {(l) => (
              <tr key={l.id} className="border-b border-black/5 last:border-b-0">
                <td className={tdClass}>
                  <span className="text-ink">{l.assetName}</span>
                  <span className="block text-xs text-ink-mute">{l.assetCode}</span>
                </td>
                <td className={tdClass}>{l.borrowerName}</td>
                <td className={`${tdClass} text-right`}>{l.qty}</td>
                <td className={`${tdClass} text-right`}>
                  {l.outstanding > 0 ? l.outstanding : <span className="text-ink-mute">คืนครบ</span>}
                </td>
                <td className={`${tdClass} hidden whitespace-nowrap lg:table-cell`}>
                  {formatLocalDateTime(l.borrowedAt)}
                </td>
                <td className={`${tdClass} whitespace-nowrap`}>
                  {formatLocalDateTime(l.dueAt)}
                  {l.overdue ? (
                    <span className="mt-1 block">
                      <OverdueBadge overdue />
                    </span>
                  ) : null}
                </td>
                <td className={`${tdClass} hidden md:table-cell`}>{l.place}</td>
              </tr>
            )}
          </TableBody>
        </TableCard>
      </Panel>
    </EquipmentShell>
  );
}

export const getServerSideProps = getFeatureSsrProps('equipment');

export default withMemberGuard(LoansPage);
