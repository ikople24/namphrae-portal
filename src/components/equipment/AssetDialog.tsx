import { useState, type ChangeEvent } from 'react';
import { Dialog, Field, TextAreaField } from '@/components/equipment/ui';
import { equipmentErrorText, postEquipmentAsset, putEquipmentAsset } from '@/lib/equipment-api';
import type { AssetView } from '@/types/equipment';

type FormState = {
  code: string;
  name: string;
  category: string;
  unit: string;
  quantity: string;
  location: string;
  condition: string;
  note: string;
};

function initial(asset: AssetView | null): FormState {
  return {
    code: asset?.code ?? '',
    name: asset?.name ?? '',
    category: asset?.category ?? '',
    unit: asset?.unit ?? 'ชิ้น',
    quantity: String(asset?.quantity ?? 1),
    location: asset?.location ?? '',
    condition: asset?.condition ?? 'ปกติ',
    note: asset?.note ?? '',
  };
}

/** asset = null → เพิ่มใหม่ */
export default function AssetDialog({
  asset,
  onClose,
  onSaved,
}: {
  asset: AssetView | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState(() => initial(asset));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof FormState) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit() {
    setBusy(true);
    setError(null);
    const input = { ...form, quantity: Number(form.quantity) };
    try {
      if (asset) await putEquipmentAsset(asset.id, input);
      else await postEquipmentAsset(input);
      onSaved(asset ? 'แก้ไขครุภัณฑ์แล้ว' : 'เพิ่มครุภัณฑ์แล้ว');
    } catch (err) {
      setError(equipmentErrorText(err));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={asset ? 'แก้ไขครุภัณฑ์' : 'เพิ่มครุภัณฑ์'}
      busy={busy}
      error={error}
      submitLabel="บันทึก"
      onClose={onClose}
      onSubmit={() => void submit()}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="รหัสครุภัณฑ์" required maxLength={80} value={form.code} onChange={set('code')} disabled={busy} />
        <Field label="ชื่อครุภัณฑ์" required maxLength={200} value={form.name} onChange={set('name')} disabled={busy} />
        <Field label="ประเภท" maxLength={100} value={form.category} onChange={set('category')} disabled={busy} />
        <Field label="หน่วยนับ" maxLength={30} value={form.unit} onChange={set('unit')} disabled={busy} />
        <Field
          label={asset && asset.onLoan > 0 ? `จำนวนทั้งหมด (ยืมค้างอยู่ ${asset.onLoan})` : 'จำนวนทั้งหมด'}
          type="number"
          required
          min={Math.max(1, asset?.onLoan ?? 0)}
          step={1}
          value={form.quantity}
          onChange={set('quantity')}
          disabled={busy}
        />
        <Field label="ที่เก็บปกติ" maxLength={200} value={form.location} onChange={set('location')} disabled={busy} />
        <Field label="สภาพ" maxLength={100} value={form.condition} onChange={set('condition')} disabled={busy} />
      </div>
      <TextAreaField label="หมายเหตุ" maxLength={1000} value={form.note} onChange={set('note')} disabled={busy} />
    </Dialog>
  );
}
