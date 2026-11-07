import Link from 'next/link';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Field,
  FormLoading,
  Notice,
  primaryButton,
  SelectField,
  TextAreaField,
} from '@/components/equipment/ui';
import { DATETIME_MAX, DATETIME_MIN, nowBangkok } from '@/lib/equipment';
import { equipmentErrorText, postEquipmentLoan, refreshEquipment } from '@/lib/equipment-api';
import type { AssetView, Borrower } from '@/types/equipment';

type FormState = {
  assetId: string;
  borrowerId: string;
  qty: string;
  borrowedAt: string;
  dueAt: string;
  place: string;
  purpose: string;
  note: string;
};

// initializer รันตอน SSR ด้วย แต่ค่าเวลาไม่ถูกวาด — ฟอร์มวาดหลัง SWR (ฝั่ง client) ได้ข้อมูลเท่านั้น
// client คำนวณใหม่ตอน hydrate เวลาเซิร์ฟเวอร์จึงไม่ปนกับ hydration
const blank = (): FormState => ({
  assetId: '',
  borrowerId: '',
  qty: '1',
  borrowedAt: nowBangkok(),
  dueAt: nowBangkok(),
  place: '',
  purpose: '',
  note: '',
});

export default function LoanForm({
  assets,
  borrowers,
  loadFailed,
  onRetry,
}: {
  assets: AssetView[] | undefined;
  borrowers: Borrower[] | undefined;
  loadFailed: boolean;
  onRetry: () => void;
}) {
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  if (!assets || !borrowers) return <FormLoading failed={loadFailed} onRetry={onRetry} />;

  const ready = assets.filter((a) => a.available > 0);
  const picked = ready.find((a) => a.id === form.assetId);

  const set = (key: keyof FormState) =>
    (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      await postEquipmentLoan({ ...form, qty: Number(form.qty) });
      setForm(blank());
      setResult({ tone: 'success', text: 'บันทึกการยืมแล้ว' });
      await refreshEquipment('loans', 'assets', 'summary');
    } catch (err) {
      setResult({ tone: 'error', text: equipmentErrorText(err) });
      // ถูกปฏิเสธ (เช่น คนอื่นยืมไปก่อน) → ดึงยอดคงเหลือใหม่ให้ dropdown ตรงความจริง
      await refreshEquipment('assets', 'borrowers');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {ready.length === 0 ? <Notice tone="error">ไม่มีครุภัณฑ์ที่พร้อมให้ยืม</Notice> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField
          label="ครุภัณฑ์"
          required
          placeholder="— เลือกครุภัณฑ์ —"
          value={form.assetId}
          onChange={set('assetId')}
          disabled={busy}
          options={ready.map((a) => ({
            value: a.id,
            label: `${a.code} — ${a.name} (คงเหลือ ${a.available} ${a.unit})`,
          }))}
        />
        <div className="space-y-1">
          <SelectField
            label="ผู้ยืม"
            required
            placeholder="— เลือกผู้ยืม —"
            value={form.borrowerId}
            onChange={set('borrowerId')}
            disabled={busy}
            options={borrowers.map((b) => ({
              value: b.id,
              label: b.department ? `${b.name} — ${b.department}` : b.name,
            }))}
          />
          <Link href="/admin/equipment/borrowers" className="text-xs font-medium text-emerald-deep underline">
            เพิ่มผู้ยืมใหม่
          </Link>
        </div>
        <Field
          label={picked ? `จำนวน (สูงสุด ${picked.available} ${picked.unit})` : 'จำนวน'}
          type="number"
          required
          min={1}
          max={picked?.available}
          step={1}
          value={form.qty}
          onChange={set('qty')}
          disabled={busy}
        />
        <Field label="วันและเวลายืม" type="datetime-local" required min={DATETIME_MIN} max={DATETIME_MAX} value={form.borrowedAt} onChange={set('borrowedAt')} disabled={busy} />
        <Field label="กำหนดคืน" type="datetime-local" required min={form.borrowedAt || DATETIME_MIN} max={DATETIME_MAX} value={form.dueAt} onChange={set('dueAt')} disabled={busy} />
        <Field label="สถานที่นำไปใช้" maxLength={250} value={form.place} onChange={set('place')} disabled={busy} />
        <Field label="วัตถุประสงค์" maxLength={350} value={form.purpose} onChange={set('purpose')} disabled={busy} />
      </div>
      <TextAreaField label="หมายเหตุ" maxLength={1000} value={form.note} onChange={set('note')} disabled={busy} />
      {result ? <Notice tone={result.tone}>{result.text}</Notice> : null}
      <button type="submit" disabled={busy || ready.length === 0} className={primaryButton}>
        {busy ? 'กำลังบันทึก…' : 'บันทึกการยืม'}
      </button>
    </form>
  );
}
