import useSWR from 'swr';
import { withMemberGuard } from '@/components/admin/MemberGuard';
import EquipmentShell from '@/components/equipment/EquipmentShell';
import OutstandingTable from '@/components/equipment/OutstandingTable';
import { Panel } from '@/components/equipment/ui';
import { adminFetcher } from '@/lib/admin-api';
import { getFeatureSsrProps } from '@/lib/auth-server';
import { EQUIPMENT_KEYS } from '@/lib/equipment-api';
import type { EquipmentSummary } from '@/types/equipment';

function OverviewPage() {
  const { data, error, mutate } = useSWR<EquipmentSummary>(EQUIPMENT_KEYS.summary, adminFetcher);

  const cards: { label: string; value: number | undefined; alert?: boolean }[] = [
    { label: 'รายการครุภัณฑ์', value: data?.assets },
    { label: 'จำนวนทั้งหมด', value: data?.total },
    { label: 'คงเหลือ', value: data?.available },
    { label: 'กำลังยืม', value: data?.borrowed },
    { label: 'เกินกำหนด', value: data?.overdue, alert: true },
  ];

  return (
    <EquipmentShell>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-black/[0.07] bg-surface px-4 py-3">
            <p className="text-xs text-ink-soft">{c.label}</p>
            <p
              className={`mt-1 font-display text-2xl font-bold ${
                c.alert && (c.value ?? 0) > 0 ? 'text-red-700' : 'text-ink'
              }`}
            >
              {c.value === undefined ? '—' : c.value.toLocaleString('th-TH')}
            </p>
          </div>
        ))}
      </div>

      <Panel title="รายการค้างคืนล่าสุด (สูงสุด 12 รายการ)">
        <OutstandingTable
          loans={data?.recent}
          error={error}
          onRetry={() => void mutate()}
          emptyText="ไม่มีรายการค้างคืน"
        />
      </Panel>
    </EquipmentShell>
  );
}

export const getServerSideProps = getFeatureSsrProps('equipment');

export default withMemberGuard(OverviewPage);
