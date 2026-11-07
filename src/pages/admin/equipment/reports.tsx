import useSWR from 'swr';
import { withMemberGuard } from '@/components/admin/MemberGuard';
import Icon from '@/components/Icon';
import EquipmentShell from '@/components/equipment/EquipmentShell';
import OutstandingTable from '@/components/equipment/OutstandingTable';
import { Panel, TableBody, TableCard, tdClass, thClass } from '@/components/equipment/ui';
import { adminFetcher } from '@/lib/admin-api';
import { getFeatureSsrProps } from '@/lib/auth-server';
import { AUDIT_LABELS } from '@/lib/equipment';
import { EQUIPMENT_KEYS, equipmentExportUrl } from '@/lib/equipment-api';
import { thaiDateTime } from '@/lib/saraban-view';
import type { AuditEntry, ExportType, LoanView } from '@/types/equipment';

const EXPORTS: { type: ExportType; label: string }[] = [
  { type: 'assets', label: 'ทะเบียนครุภัณฑ์' },
  { type: 'borrowers', label: 'ทะเบียนผู้ยืม' },
  { type: 'loans', label: 'ประวัติการยืม' },
  { type: 'returns', label: 'ประวัติรับคืน' },
];

function ReportsPage() {
  const loans = useSWR<LoanView[]>(EQUIPMENT_KEYS.loans, adminFetcher);
  // key เดียวกับ AdminLayout — SWR ใช้ผลร่วมกัน ไม่ยิงซ้ำ (โหมด dev-open AdminLayout ไม่ยิง หน้านี้ยิงเอง)
  const { data: me } = useSWR<{ isManager?: boolean }>('/api/admin/me', adminFetcher, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  const audit = useSWR<AuditEntry[]>(me?.isManager ? EQUIPMENT_KEYS.audit : null, adminFetcher);

  const overdue = loans.data?.filter((l) => l.overdue);

  return (
    <EquipmentShell>
      <Panel title="ส่งออกข้อมูล">
        <p className="text-sm text-ink-soft">
          ดาวน์โหลดไฟล์ CSV เปิดด้วย Excel หรือนำเข้า Google Sheets แล้วเชื่อมต่อ Looker Studio ได้
        </p>
        <div className="flex flex-wrap gap-2">
          {EXPORTS.map((e) => (
            <a
              key={e.type}
              href={equipmentExportUrl(e.type)}
              className="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-white px-4 py-2 text-sm font-medium text-emerald-deep transition hover:bg-emerald-050"
            >
              <Icon name="download" size={18} />
              {e.label}
            </a>
          ))}
        </div>
      </Panel>

      <Panel title="รายการยืมเกินกำหนด">
        <OutstandingTable
          loans={overdue}
          error={loans.error}
          onRetry={() => void loans.mutate()}
          emptyText="ไม่มีรายการเกินกำหนด"
        />
      </Panel>

      {me?.isManager ? (
        <Panel title="บันทึกการใช้งาน (200 รายการล่าสุด)">
          <TableCard
            head={
              <>
                <th className={thClass}>เวลา</th>
                <th className={thClass}>ผู้ทำรายการ</th>
                <th className={thClass}>การกระทำ</th>
                <th className={thClass}>รายละเอียด</th>
              </>
            }
          >
            <TableBody
              items={audit.data}
              error={audit.error}
              colSpan={4}
              onRetry={() => void audit.mutate()}
              emptyText="ยังไม่มีบันทึก"
            >
              {(a) => (
                <tr key={a.id} className="border-b border-black/5 last:border-b-0">
                  <td className={`${tdClass} whitespace-nowrap text-ink-soft`}>{thaiDateTime(a.at)}</td>
                  <td className={tdClass}>{a.email ?? a.userId}</td>
                  <td className={`${tdClass} whitespace-nowrap`}>{AUDIT_LABELS[a.action] ?? a.action}</td>
                  <td className={tdClass}>{a.details}</td>
                </tr>
              )}
            </TableBody>
          </TableCard>
        </Panel>
      ) : null}
    </EquipmentShell>
  );
}

export const getServerSideProps = getFeatureSsrProps('equipment');

export default withMemberGuard(ReportsPage);
