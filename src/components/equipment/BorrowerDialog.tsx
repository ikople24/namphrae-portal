import { useState, type ChangeEvent } from 'react';
import { Dialog, Field, TextAreaField } from '@/components/equipment/ui';
import { equipmentErrorText, postEquipmentBorrower, putEquipmentBorrower } from '@/lib/equipment-api';
import type { Borrower } from '@/types/equipment';

type FormState = { name: string; department: string; phone: string; note: string };

/** borrower = null → เพิ่มใหม่ */
export default function BorrowerDialog({
  borrower,
  onClose,
  onSaved,
}: {
  borrower: Borrower | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState<FormState>(() => ({
    name: borrower?.name ?? '',
    department: borrower?.department ?? '',
    phone: borrower?.phone ?? '',
    note: borrower?.note ?? '',
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof FormState) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (borrower) await putEquipmentBorrower(borrower.id, form);
      else await postEquipmentBorrower(form);
      onSaved(borrower ? 'แก้ไขผู้ยืมแล้ว' : 'เพิ่มผู้ยืมแล้ว');
    } catch (err) {
      setError(equipmentErrorText(err));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={borrower ? 'แก้ไขผู้ยืม' : 'เพิ่มผู้ยืม'}
      busy={busy}
      error={error}
      submitLabel="บันทึก"
      onClose={onClose}
      onSubmit={() => void submit()}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="ชื่อ–นามสกุล" required maxLength={160} value={form.name} onChange={set('name')} disabled={busy} />
        <Field label="หน่วยงาน" maxLength={160} value={form.department} onChange={set('department')} disabled={busy} />
        <Field label="โทรศัพท์" type="tel" maxLength={60} value={form.phone} onChange={set('phone')} disabled={busy} />
      </div>
      <TextAreaField label="หมายเหตุ" maxLength={1000} value={form.note} onChange={set('note')} disabled={busy} />
    </Dialog>
  );
}
