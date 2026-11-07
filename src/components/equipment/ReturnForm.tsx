import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Field,
  FormLoading,
  Notice,
  primaryButton,
  SelectField,
  TextAreaField,
} from '@/components/equipment/ui';
import { DATETIME_MAX, DATETIME_MIN, formatLocalDateTime, nowBangkok } from '@/lib/equipment';
import { equipmentErrorText, postEquipmentReturn, refreshEquipment } from '@/lib/equipment-api';
import type { LoanView } from '@/types/equipment';

type FormState = { loanId: string; qty: string; returnedAt: string; condition: string; note: string };

// initializer รันตอน SSR ด้วย แต่ค่าเวลาไม่ถูกวาด — ฟอร์มวาดหลัง SWR (ฝั่ง client) ได้ข้อมูลเท่านั้น
const blank = (): FormState => ({
  loanId: '',
  qty: '1',
  returnedAt: nowBangkok(),
  condition: 'ปกติ',
  note: '',
});

export default function ReturnForm({
  loans,
  loadFailed,
  onRetry,
}: {
  loans: LoanView[] | undefined;
  loadFailed: boolean;
  onRetry: () => void;
}) {
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  if (!loans) return <FormLoading failed={loadFailed} onRetry={onRetry} />;

  const open = loans.filter((l) => l.outstanding > 0);
  const picked = open.find((l) => l.id === form.loanId);

  const set = (key: keyof FormState) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  // เลือกรายการแล้วตั้งจำนวนคืนเป็นยอดค้างทั้งหมด (กรณีที่พบบ่อยที่สุด)
  function pickLoan(e: ChangeEvent<HTMLSelectElement>) {
    const loan = open.find((l) => l.id === e.target.value);
    setForm((f) => ({ ...f, loanId: e.target.value, qty: loan ? String(loan.outstanding) : '1' }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      await postEquipmentReturn({ ...form, qty: Number(form.qty) });
      setForm(blank());
      setResult({ tone: 'success', text: 'บันทึกรับคืนแล้ว' });
      await refreshEquipment('returns', 'loans', 'assets', 'summary');
    } catch (err) {
      setResult({ tone: 'error', text: equipmentErrorText(err) });
      // ถูกปฏิเสธ (เช่น คนอื่นรับคืนไปก่อน) → ดึงยอดค้างใหม่ให้ dropdown ตรงความจริง
      await refreshEquipment('loans');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {open.length === 0 ? <Notice tone="success">ไม่มีรายการที่ค้างคืน</Notice> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <SelectField
            label="รายการยืมที่ยังค้าง"
            required
            placeholder="— เลือกรายการ —"
            value={form.loanId}
            onChange={pickLoan}
            disabled={busy}
            options={open.map((l) => ({
              value: l.id,
              label: `${l.assetName} / ${l.borrowerName} (ค้าง ${l.outstanding}, ครบกำหนด ${formatLocalDateTime(l.dueAt)})`,
            }))}
          />
        </div>
        <Field
          label={picked ? `จำนวนคืน (ค้าง ${picked.outstanding} ${picked.unit})` : 'จำนวนคืน'}
          type="number"
          required
          min={1}
          max={picked?.outstanding}
          step={1}
          value={form.qty}
          onChange={set('qty')}
          disabled={busy}
        />
        <Field
          label="วันและเวลาที่คืน"
          type="datetime-local"
          required
          min={picked?.borrowedAt ?? DATETIME_MIN}
          max={DATETIME_MAX}
          value={form.returnedAt}
          onChange={set('returnedAt')}
          disabled={busy}
        />
        <Field label="สภาพเมื่อรับคืน" maxLength={100} value={form.condition} onChange={set('condition')} disabled={busy} />
      </div>
      <TextAreaField label="หมายเหตุการคืน" maxLength={1000} value={form.note} onChange={set('note')} disabled={busy} />
      {result ? <Notice tone={result.tone}>{result.text}</Notice> : null}
      <button type="submit" disabled={busy || open.length === 0} className={primaryButton}>
        {busy ? 'กำลังบันทึก…' : 'บันทึกรับคืน'}
      </button>
    </form>
  );
}
