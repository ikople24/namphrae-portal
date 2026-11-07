// ชิ้น UI ที่หน้า /admin/equipment/* ใช้ร่วม — หน้าตาตามหน้าคลังไฟล์ (src/pages/admin/files.tsx)
import {
  useEffect,
  useId,
  useRef,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

export const inputClass =
  'w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm text-ink outline-none transition focus:border-emerald disabled:bg-black/[0.03]';
export const primaryButton =
  'inline-flex items-center gap-1.5 rounded-full bg-emerald px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-deep disabled:opacity-50';
export const ghostButton =
  'rounded-full px-4 py-2 text-sm font-medium text-ink-soft transition hover:bg-black/5 disabled:opacity-50';
export const thClass = 'px-4 py-3 text-left font-semibold';
export const tdClass = 'px-4 py-2.5 align-top';

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border border-black/[0.07] bg-surface p-5">
      <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

export function Field({ label, ...props }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      <input {...props} className={inputClass} />
    </label>
  );
}

export function TextAreaField({
  label,
  ...props
}: { label: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      <textarea rows={2} {...props} className={inputClass} />
    </label>
  );
}

export function SelectField({
  label,
  options,
  placeholder,
  ...props
}: {
  label: string;
  options: { value: string; label: string }[];
  placeholder: string;
} & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      <select {...props} className={inputClass}>
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Notice({ tone, children }: { tone: 'success' | 'error'; children: ReactNode }) {
  const cls = tone === 'success' ? 'bg-emerald-050 text-emerald-deep' : 'bg-red-50 text-red-700';
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={`rounded-lg px-4 py-3 text-sm ${cls}`}>
      {children}
    </p>
  );
}

export function OverdueBadge({ overdue }: { overdue: boolean }) {
  return overdue ? (
    <span className="whitespace-nowrap rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">
      เกินกำหนด
    </span>
  ) : (
    <span className="text-xs text-ink-soft">ปกติ</span>
  );
}

export function TableCard({ head, children }: { head: ReactNode; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-black/[0.07] bg-surface">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-black/[0.07] font-display text-[13px] text-ink-soft">{head}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** แถวของตาราง หรือแถวสถานะ (กำลังโหลด / โหลดล้ม + ลองใหม่ / ว่าง) */
/** สถานะก่อนฟอร์มพร้อม: ยังโหลด / โหลดล้ม + ลองใหม่ (ไม่ค้าง "กำลังโหลด…" ตลอดเมื่อ API ล้มถาวร) */
export function FormLoading({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  if (!failed) return <p className="text-sm text-ink-mute">กำลังโหลด…</p>;
  return (
    <p className="text-sm text-ink-soft">
      โหลดข้อมูลไม่สำเร็จ{' '}
      <button type="button" onClick={onRetry} className="font-semibold text-emerald-deep underline">
        ลองใหม่
      </button>
    </p>
  );
}

export function TableBody<T>({
  items,
  error,
  colSpan,
  onRetry,
  emptyText,
  children,
}: {
  items: T[] | undefined;
  error: unknown;
  colSpan: number;
  onRetry: () => void;
  emptyText: string;
  children: (item: T) => ReactNode;
}) {
  const state = (content: ReactNode, tone = 'text-ink-mute') => (
    <tr>
      <td colSpan={colSpan} className={`px-4 py-8 text-center ${tone}`}>
        {content}
      </td>
    </tr>
  );
  if (!items && error) {
    return state(
      <>
        โหลดข้อมูลไม่สำเร็จ{' '}
        <button onClick={onRetry} className="font-semibold text-emerald-deep underline">
          ลองใหม่
        </button>
      </>,
      'text-ink-soft'
    );
  }
  if (!items) return state('กำลังโหลด…');
  if (items.length === 0) return state(emptyText);
  return <>{items.map(children)}</>;
}

export function Dialog({
  title,
  busy,
  error,
  submitLabel,
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  busy: boolean;
  error: string | null;
  submitLabel: string;
  onClose: () => void;
  onSubmit: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  // เปิดแล้วย้ายโฟกัสเข้าช่องแรก (ไม่งั้น Escape ไม่ถึง onKeyDown เพราะโฟกัสค้างที่ปุ่มนอกกล่อง)
  // ปิดแล้วคืนโฟกัสให้ปุ่มที่กดเปิด
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const form = formRef.current;
    const first = form?.querySelector<HTMLElement>('input, select, textarea, button');
    (first ?? form)?.focus();
    return () => opener?.focus();
  }, []);
  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit();
  }
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !busy) onClose();
      }}
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/40 p-4"
    >
      <form
        ref={formRef}
        tabIndex={-1}
        onSubmit={submit}
        className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-xl outline-none"
      >
        <h2 id={titleId} className="font-display text-lg font-semibold text-ink">
          {title}
        </h2>
        {children}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className={ghostButton}>
            ยกเลิก
          </button>
          <button type="submit" disabled={busy} className={primaryButton}>
            {busy ? 'กำลังบันทึก…' : submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
