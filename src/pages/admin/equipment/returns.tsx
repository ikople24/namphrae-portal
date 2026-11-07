import useSWR from 'swr';
import { withMemberGuard } from '@/components/admin/MemberGuard';
import EquipmentShell from '@/components/equipment/EquipmentShell';
import ReturnForm from '@/components/equipment/ReturnForm';
import { Panel, TableBody, TableCard, tdClass, thClass } from '@/components/equipment/ui';
import { adminFetcher } from '@/lib/admin-api';
import { getFeatureSsrProps } from '@/lib/auth-server';
import { formatLocalDateTime } from '@/lib/equipment';
import { EQUIPMENT_KEYS } from '@/lib/equipment-api';
import type { LoanView, ReturnView } from '@/types/equipment';

function ReturnsPage() {
  const loans = useSWR<LoanView[]>(EQUIPMENT_KEYS.loans, adminFetcher);
  const returns = useSWR<ReturnView[]>(EQUIPMENT_KEYS.returns, adminFetcher);

  return (
    <EquipmentShell>
      <Panel title="บันทึกรับคืน">
        <ReturnForm
          loans={loans.data}
          loadFailed={Boolean(loans.error)}
          onRetry={() => void loans.mutate()}
        />
      </Panel>

      <Panel title="ประวัติรับคืน">
        <TableCard
          head={
            <>
              <th className={thClass}>ครุภัณฑ์</th>
              <th className={thClass}>ผู้ยืม</th>
              <th className={`${thClass} text-right`}>จำนวนคืน</th>
              <th className={thClass}>วันที่คืน</th>
              <th className={`${thClass} hidden sm:table-cell`}>สภาพ</th>
              <th className={`${thClass} hidden md:table-cell`}>ผู้รับคืน</th>
            </>
          }
        >
          <TableBody
            items={returns.data}
            error={returns.error}
            colSpan={6}
            onRetry={() => void returns.mutate()}
            emptyText="ยังไม่มีประวัติรับคืน"
          >
            {(r) => (
              <tr key={r.id} className="border-b border-black/5 last:border-b-0">
                <td className={tdClass}>
                  <span className="text-ink">{r.assetName}</span>
                  <span className="block text-xs text-ink-mute">{r.assetCode}</span>
                </td>
                <td className={tdClass}>{r.borrowerName}</td>
                <td className={`${tdClass} text-right`}>{r.qty}</td>
                <td className={`${tdClass} whitespace-nowrap`}>{formatLocalDateTime(r.returnedAt)}</td>
                <td className={`${tdClass} hidden sm:table-cell`}>{r.condition}</td>
                <td className={`${tdClass} hidden md:table-cell text-ink-soft`}>
                  {r.receivedBy.email ?? r.receivedBy.userId}
                </td>
              </tr>
            )}
          </TableBody>
        </TableCard>
      </Panel>
    </EquipmentShell>
  );
}

export const getServerSideProps = getFeatureSsrProps('equipment');

export default withMemberGuard(ReturnsPage);
