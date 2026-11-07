# ยืม–คืนครุภัณฑ์ — นำแอป equipment-loan เข้ามาเป็นหน้าของ portal

**วันที่:** 2026-11-07
**ต้นทาง:** แอป `equipment-loan` (Node.js + SQLite ไฟล์เดียว ล็อกอินเอง) ของงานป้องกันและบรรเทาสาธารณภัย
**ต่อยอดจาก:** [2026-08-11-portal-feature-permissions-design.md](2026-08-11-portal-feature-permissions-design.md) (สิทธิ์รายฟีเจอร์) ·
[2026-10-31-file-library-design.md](2026-10-31-file-library-design.md) (แพทเทิร์น store + dev fallback)

---

## คำถามตั้งต้น

> "อ่านไฟล์ equipment-loan ที่อยู่ในดาวน์โหลด แล้วนำมาดัดแปลงเข้ามาเป็นอีกหน้าของ portal
> โดยการตัดการล็อกอินออกไปใช้ของ Portal แทน"

แอปเดิมมี: ทะเบียนครุภัณฑ์ (ยอดทั้งหมด/คงเหลือ) · ทะเบียนผู้ยืม · ยืม (กันยืมเกินยอด) ·
รับคืนแบบบางส่วน · dashboard · รายการเกินกำหนด · ส่งออก CSV · audit log ·
บัญชีผู้ใช้ admin/staff + session ในหน่วยความจำ + CSRF

## ข้อสรุปจากการคุย

| เรื่อง | ตัดสิน |
|---|---|
| ล็อกอิน | ตัดทิ้งทั้งหมด (users, login/logout, change-password, CSRF) ใช้ Clerk + ทะเบียนสมาชิกของ portal |
| สิทธิ์ | ฟีเจอร์ใหม่ `equipment` ตัวเดียว — มีสิทธิ์ = ทำได้ทุกอย่าง · audit log ดูได้เฉพาะผู้จัดการ portal |
| ผู้ยืม | ทะเบียนผู้ยืมแยกต่างหากเหมือนแอปเดิม (คนนอก portal ยืมได้ เจ้าหน้าที่บันทึกแทน) |
| ข้อมูลเดิม | เริ่มใหม่ ไม่ย้ายจาก SQLite |
| ที่เก็บข้อมูล | Mongo (ฐานเดียวกับ `getDb()`) + dev fallback เป็นไฟล์ JSON |
| ที่อยู่หน้า | หน้าย่อยใต้ `/admin/equipment` ใน `AdminLayout` แต่ละแท็บเป็น route ของตัวเอง |

แนวทางที่ตัดทิ้ง:
- **shell แยกที่ `/equipment` แบบสารบรรณ** — ต้องสร้าง layout/guard ใหม่ ไม่คุ้มกับระบบขนาดนี้
- **หน้าเดียวสลับแท็บด้วย state แบบแอปเดิม** — ไฟล์ใหญ่ เทสต์ยาก URL ไม่บอกแท็บ back ไม่ได้

---

## 1. ข้อมูล

type อยู่ใน `src/types/equipment.ts` · id ทุกตัวเป็น uuid (string)

```ts
type Actor = { userId: string; email?: string };   // สมาชิก portal ณ ตอนบันทึก

type Asset = {
  id: string;
  code: string;        // รหัสครุภัณฑ์ 1–80 ตัวอักษร unique
  name: string;        // 1–200
  category: string;    // 0–100
  unit: string;        // 1–30 ค่าเริ่มต้น 'ชิ้น'
  quantity: number;    // จำนวนเต็มบวก
  onLoan: number;      // ยอดที่ยืมค้างอยู่ (ตัวนับ ดูข้อ 2) 0 ≤ onLoan ≤ quantity
  location: string;    // 0–200
  condition: string;   // 0–100 ค่าเริ่มต้น 'ปกติ'
  note: string;        // 0–1000
  createdAt: string;   // ISO
};

type Borrower = {
  id: string;
  name: string;        // 1–160
  department: string;  // 0–160
  phone: string;       // 0–60
  note: string;        // 0–1000
};

type Loan = {
  id: string;
  assetId: string;
  borrowerId: string;
  qty: number;         // จำนวนเต็มบวก
  returned: number;    // 0 ≤ returned ≤ qty
  borrowedAt: string;  // 'YYYY-MM-DDTHH:mm' เวลาไทย
  dueAt: string;       // 'YYYY-MM-DDTHH:mm' เวลาไทย ≥ borrowedAt
  place: string;       // 0–250
  purpose: string;     // 0–350
  note: string;        // 0–1000
  createdBy: Actor;
  createdAt: string;   // ISO — ใช้เรียงใหม่ก่อน
};

type Return = {
  id: string;
  loanId: string;
  qty: number;         // จำนวนเต็มบวก ≤ ยอดค้างของรายการยืม
  returnedAt: string;  // 'YYYY-MM-DDTHH:mm' เวลาไทย ≥ loan.borrowedAt
  condition: string;   // 0–100 ค่าเริ่มต้น 'ปกติ'
  note: string;        // 0–1000
  receivedBy: Actor;
  createdAt: string;   // ISO
};

type AuditEntry = {
  id: string;
  at: string;          // ISO
  userId: string;
  email?: string;
  action: 'create-asset' | 'update-asset' | 'create-borrower' | 'update-borrower'
        | 'create-loan' | 'return';
  details: string;     // ครุภัณฑ์: รหัส · ผู้ยืม: ชื่อ · ยืม: "<รหัส> ×<จำนวน> → <ผู้ยืม>" · คืน: "<รหัส> ×<จำนวน>"
};
```

| Collection | index |
|---|---|
| `equipmentAssets` | `{ id: 1 }` unique · `{ code: 1 }` unique |
| `equipmentBorrowers` | `{ id: 1 }` unique |
| `equipmentLoans` | `{ id: 1 }` unique · `{ createdAt: -1 }` · `{ assetId: 1 }` |
| `equipmentReturns` | `{ id: 1 }` unique · `{ createdAt: -1 }` |
| `equipmentAudit` | `{ at: -1 }` |

- ไม่มี Mongo (dev): เก็บแต่ละชุดใน `data/equipment-<ชุด>.json` ผ่าน `readJsonArray`/`writeJsonArray`
  ซึ่งปฏิเสธตัวเองตอน production ที่ไม่มี `MONGODB_URI` อยู่แล้ว · เพิ่มไฟล์เหล่านี้ใน `.gitignore`
- ความยาวสูงสุดของทุกช่องเท่าแอปเดิม · ข้อความ trim ก่อนเก็บ
- วันเวลาที่ผู้ใช้กรอกเก็บเป็นสตริงเวลาไทยแบบแอปเดิม (เทียบแบบสตริงได้เพราะความยาวคงที่)

## 2. ความถูกต้องของยอด (กันยืมเกิน)

แอปเดิมใช้ `BEGIN IMMEDIATE` ของ SQLite ที่นี่ใช้ตัวนับ `Asset.onLoan` กับการอัปเดตแบบมีเงื่อนไข
ทีละเอกสาร (atomic ใน Mongo) ไม่ต้องพึ่ง transaction และทำงานแบบเดียวกันบน dev fallback

**ยืม** (`createLoan`)
1. ตรวจ schema · `dueAt < borrowedAt` → `due_before_borrow`
2. ผู้ยืมไม่มี → `not_found`
3. `findOneAndUpdate({ id: assetId, $expr: { $lte: [{ $add: ['$onLoan', qty] }, '$quantity'] } }, { $inc: { onLoan: qty } })`
   - ไม่ได้เอกสาร: ถ้าครุภัณฑ์ไม่มีอยู่ → `not_found` · มีอยู่ → `not_enough_available`
4. insert `Loan` — ล้ม = `$inc: { onLoan: -qty }` คืนค่า (catch แล้ว warn) แล้วโยนต่อ
5. เขียน audit `create-loan`

**รับคืน** (`createReturn`)
1. ตรวจ schema · หา loan ไม่มี → `not_found` · `returnedAt < loan.borrowedAt` → `return_before_borrow`
2. `findOneAndUpdate({ id: loanId, $expr: { $lte: [{ $add: ['$returned', qty] }, '$qty'] } }, { $inc: { returned: qty } })`
   ไม่ได้เอกสาร → `return_exceeds_outstanding`
3. insert `Return` — ล้ม = ย้อน `$inc: { returned: -qty }` ที่รายการยืมแล้วโยนต่อ (ผู้ใช้กดซ้ำได้ ไม่นับยอดซ้ำ)
4. `$inc: { onLoan: -qty }` ที่ครุภัณฑ์ (filter `onLoan >= qty` ไม่ติดลบ) · เขียน audit `return`
   - ขั้น 4 ล้ม = log error พร้อม loanId แต่ไม่โยน (การคืนบันทึกแล้วจริง · onLoan สูงกว่าจริง = ทิศปลอดภัย ยืมได้น้อยลง ไม่ใช่ยืมเกิน)

**แก้ครุภัณฑ์** (`updateAsset`)
- `findOneAndUpdate({ id, onLoan: { $lte: quantityใหม่ } }, { $set: {...} })`
  ไม่ได้เอกสาร: ไม่มีอยู่ → `not_found` · มีอยู่ → `qty_below_on_loan`
- ไม่แตะ `onLoan` · `code` ซ้ำ (duplicate key 11000) → `duplicate_code`

**ยอดที่แสดง**: `available = quantity − onLoan` · `outstanding = qty − returned`

dev fallback (ไฟล์ JSON) ทำขั้นเดียวกันแบบอ่าน–ตรวจ–เขียนในฟังก์ชันเดียว ไม่มี lock
(ใช้คนเดียวบนเครื่อง dev เหมือน `file-library-store.ts`)

## 3. สิทธิ์

- เพิ่ม `'equipment'` **ต่อท้าย** `FEATURES` ใน `src/lib/user-access.ts`
  - `FEATURE_HOME.equipment = '/admin/equipment'`
  - `FEATURE_LABELS` เพิ่ม `{ key: 'equipment', label: 'ยืม–คืนครุภัณฑ์' }`
  - ไม่เพิ่มเข้า `DEFAULT_FEATURES`
- ทุก route ใช้ `requireFeature(req, res, 'equipment')` ยกเว้น `audit` ใช้ `requireManager`
  → `api-guard-coverage.test.ts` ผ่านโดยไม่แก้ allowlist
- ทุกหน้าใช้ `getServerSideProps = getFeatureSsrProps('equipment')`
- หน้าเว็บรู้ว่าเป็นผู้จัดการ (เพื่อแสดง audit) จาก `/api/admin/me` ที่มีอยู่แล้ว — การซ่อนเป็นแค่ UX
- ผู้ทำรายการ (`Actor`) มาจาก identity ที่ guard คืน (`userId`, `email`)

## 4. API

ทุก route อยู่ใต้ `/api/admin/equipment/` · ตอบ JSON · method อื่น = 405 ·
ห่อ try/catch → `console.error` + 500 `server_error` เหมือน route สารบรรณ

| Route | Guard | หน้าที่ |
|---|---|---|
| `GET summary` | equipment | `{ assets, total, available, borrowed, overdue, recent }` — `recent` = รายการค้างคืนล่าสุด 12 รายการ |
| `GET assets` | equipment | ครุภัณฑ์ทั้งหมดเรียงตาม `code` พร้อม `available` |
| `POST assets` | equipment | เพิ่ม → 201 |
| `PUT assets/[id]` | equipment | แก้ไข (ข้อ 2) |
| `GET borrowers` | equipment | ผู้ยืมทั้งหมด เรียงชื่อ |
| `POST borrowers` · `PUT borrowers/[id]` | equipment | เพิ่ม → 201 / แก้ไข |
| `GET loans` | equipment | รายการยืมใหม่ก่อน พร้อม `assetCode, assetName, borrowerName, department, outstanding, overdue` |
| `POST loans` | equipment | ทำรายการยืม → 201 |
| `GET returns` | equipment | ประวัติคืนใหม่ก่อน พร้อม `assetCode, assetName, borrowerName` |
| `POST returns` | equipment | บันทึกรับคืน → 201 |
| `GET export?type=assets\|borrowers\|loans\|returns` | equipment | CSV (ข้อ 4.1) |
| `GET audit` | manager | 200 รายการล่าสุด |

**เกินกำหนด** = `outstanding > 0 && dueAt < nowBangkok()` — คำนวณฝั่งเซิร์ฟเวอร์ด้วย pure function
`isOverdue(loan, now)` ไม่พึ่งนาฬิกาเครื่องผู้ใช้ · `nowBangkok()` คืน `'YYYY-MM-DDTHH:mm'` ของ Asia/Bangkok

**error code** (status → code)

| status | code | เมื่อ |
|---|---|---|
| 400 | `invalid_input` | schema ไม่ผ่าน (แนบ `field` ชื่อช่องแรกที่ผิด) |
| 400 | `due_before_borrow` | กำหนดคืนก่อนวันยืม |
| 400 | `not_enough_available` | ยืมเกินยอดคงเหลือ |
| 400 | `qty_below_on_loan` | จำนวนใหม่ต่ำกว่ายอดยืมค้าง |
| 400 | `return_exceeds_outstanding` | คืนเกินยอดค้าง |
| 400 | `return_before_borrow` | วันคืนก่อนวันยืม |
| 400 | `invalid_export_type` | `type` ไม่อยู่ใน 4 ชุด |
| 404 | `not_found` | ไม่พบครุภัณฑ์ / ผู้ยืม / รายการยืม |
| 409 | `duplicate_code` | รหัสครุภัณฑ์ซ้ำ |
| 500 | `server_error` | อื่น ๆ |

### 4.1 CSV

- นำหน้าด้วย BOM (`﻿`) ให้ Excel อ่านภาษาไทยถูก · แยกบรรทัด `\r\n` · ทุกช่องครอบ `"` และ `"` → `""` · ไม่มีแถว = BOM + หัวคอลัมน์
- ค่าที่ขึ้นต้นด้วย `= + @ - \t \r` เติม `'` นำหน้า (กัน CSV injection เหมือนแอปเดิม)
- หัวคอลัมน์ภาษาไทย ไม่ส่ง `onLoan`/`id` ภายใน ยกเว้น id รายการยืมใน loans/returns เพื่อโยงกัน
- `Content-Disposition: attachment; filename="equipment-<type>-<YYYY-MM-DD>.csv"` · `Cache-Control: no-store`

## 5. หน้าจอ

**sidebar** (`AdminLayout.tsx`) เพิ่มหลัง "คลังไฟล์":
`{ href: '/admin/equipment', label: 'ยืม–คืนครุภัณฑ์', icon: 'inventory_2', exact: false, feature: 'equipment' }`
— ต้องเพิ่ม `'inventory_2'` ใน `ICON_NAMES` ของ `src/lib/icons.ts` ก่อน (ไม่งั้นแสดงเป็นข้อความ)

**`EquipmentShell`** (`src/components/equipment/EquipmentShell.tsx`) `AdminLayout` + แถบแท็บใต้หัวหน้า ไฮไลต์ตาม route
เลื่อนแนวนอนได้บนมือถือ: ภาพรวม · ครุภัณฑ์ · ผู้ยืม · ยืม · รับคืน · รายงาน

| Route | เนื้อหา |
|---|---|
| `/admin/equipment` | **ภาพรวม** การ์ด 5 ช่อง (รายการครุภัณฑ์ · จำนวนทั้งหมด · คงเหลือ · กำลังยืม · เกินกำหนด) + ตารางค้างคืน (ครุภัณฑ์ · ผู้ยืม · จำนวนค้าง · ครบกำหนด · สถานะ ป้ายแดง "เกินกำหนด") |
| `/admin/equipment/assets` | **ครุภัณฑ์** ช่องค้นหา (กรองฝั่ง client จาก รหัส/ชื่อ/ประเภท/ที่เก็บ) · ตาราง รหัส · ชื่อ · จำนวน · พร้อมให้ยืม · ที่เก็บ · แก้ไข · ปุ่ม "เพิ่มครุภัณฑ์" เปิดกล่องฟอร์ม ปุ่ม "แก้ไข" เปิดกล่องเดียวกันพร้อมค่าเดิม |
| `/admin/equipment/borrowers` | **ผู้ยืม** แบบเดียวกัน: ชื่อ · หน่วยงาน · โทรศัพท์ · แก้ไข |
| `/admin/equipment/loans` | **ยืม** ฟอร์มทำรายการยืม + ประวัติการยืม (ครุภัณฑ์ · ผู้ยืม · ยืม · ค้างคืน · วันยืม · ครบกำหนด · สถานที่) |
| `/admin/equipment/returns` | **รับคืน** ฟอร์มรับคืน + ประวัติรับคืน (ครุภัณฑ์ · ผู้ยืม · จำนวนคืน · วันที่คืน · สภาพ · ผู้รับคืน) |
| `/admin/equipment/reports` | **รายงาน** ปุ่มดาวน์โหลด CSV 4 ชุด · ตารางรายการเกินกำหนด · audit log 200 รายการ (เฉพาะผู้จัดการ) |

**ฟอร์มยืม**
- ครุภัณฑ์: dropdown เฉพาะ `available > 0` แสดง "รหัส — ชื่อ (คงเหลือ N หน่วย)" · ไม่มีเลย = ข้อความ "ไม่มีครุภัณฑ์ที่พร้อมให้ยืม"
- ผู้ยืม: dropdown "ชื่อ — หน่วยงาน" + ลิงก์ "เพิ่มผู้ยืมใหม่" ไปแท็บผู้ยืม
- จำนวน (`min=1`, `max=available` ของที่เลือก) · วันเวลายืม (ค่าเริ่ม = ตอนนี้) · กำหนดคืน (ค่าเริ่ม = ตอนนี้) ·
  สถานที่นำไปใช้ · วัตถุประสงค์ · หมายเหตุ
- สำเร็จ = ล้างฟอร์ม revalidate `loans`, `assets`, `summary`

**ฟอร์มรับคืน**
- รายการ: dropdown เฉพาะ `outstanding > 0` แสดง "ครุภัณฑ์ / ผู้ยืม (ค้าง N, ครบกำหนด …)"
- จำนวนคืน (ค่าเริ่ม = ยอดค้าง, `max` = ยอดค้าง) · วันเวลาคืน (ค่าเริ่ม = ตอนนี้) · สภาพ (ค่าเริ่ม 'ปกติ') · หมายเหตุ
- สำเร็จ = ล้างฟอร์ม revalidate `returns`, `loans`, `assets`, `summary`

**ร่วมทุกหน้า**
- SWR ผ่าน `adminFetcher` · client API อยู่ใน `src/lib/equipment-api.ts`
- แสดงวันเวลาแบบไทย "7 พ.ย. 2569 14:30" · ช่องกรอกใช้ `datetime-local`
- ปุ่มบันทึก disabled ระหว่างส่ง · ข้อความสำเร็จ/ผิดพลาดตาม pattern หน้า admin เดิม
- กำลังโหลด / โหลดล้ม: ข้อความในตารางพร้อมปุ่มลองใหม่ · ว่าง: "ยังไม่มีข้อมูล"
- ตาราง responsive ซ่อนคอลัมน์รองบนจอเล็ก

**ข้อความ error**

| code | ข้อความ |
|---|---|
| `invalid_input` | "กรุณากรอกข้อมูลให้ถูกต้อง" |
| `due_before_borrow` | "กำหนดคืนต้องไม่ก่อนวันยืม" |
| `not_enough_available` | "จำนวนคงเหลือไม่เพียงพอ" |
| `qty_below_on_loan` | "จำนวนใหม่ต่ำกว่าจำนวนที่ยืมค้าง" |
| `return_exceeds_outstanding` | "จำนวนคืนเกินยอดค้าง" |
| `return_before_borrow` | "วันที่คืนต้องไม่ก่อนวันยืม" |
| `not_found` | "ไม่พบข้อมูล อาจถูกแก้ไขไปแล้ว ลองรีเฟรช" |
| `duplicate_code` | "รหัสครุภัณฑ์ซ้ำในระบบ" |
| `feature_denied` | "คุณไม่มีสิทธิ์ใช้ระบบยืม–คืนครุภัณฑ์" |
| อื่น ๆ | "เกิดข้อผิดพลาด ลองใหม่อีกครั้ง" |

## 6. โครงไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `src/types/equipment.ts` | type ข้อ 1 + รูปแบบที่ API คืน (`AssetView`, `LoanView`, `ReturnView`, `EquipmentSummary`) |
| `src/lib/equipment.ts` | pure (client-safe): `isOverdue`, `nowBangkok`, `available`, `toCsv`, `csvRows`, `joinLoans`, `joinReturns`, `formatThaiDateTime`, `errorMessage` |
| `src/lib/equipment-schema.ts` | zod schema ของ asset / borrower / loan / return |
| `src/lib/equipment.test.ts` · `src/lib/equipment-schema.test.ts` | เทสต์ของข้างบน |
| `src/lib/equipment-store.ts` | SERVER ONLY: CRUD + `createLoan` / `createReturn` / `updateAsset` ตามข้อ 2 + audit (Mongo + dev fallback) |
| `src/lib/equipment-http.ts` | SERVER ONLY: แปลง error ของ store/zod เป็น response |
| `src/lib/equipment-api.ts` | client API + SWR keys |
| `src/pages/api/admin/equipment/*.ts` · `assets/[id].ts` · `borrowers/[id].ts` | route ข้อ 4 |
| `src/components/equipment/EquipmentShell.tsx` | `AdminLayout` + แถบแท็บ |
| `src/components/equipment/*` | ฟอร์ม/กล่องที่ใช้ร่วม (เช่น `AssetDialog`, `BorrowerDialog`) |
| `src/pages/admin/equipment/{index,assets,borrowers,loans,returns,reports}.tsx` | หน้าจอข้อ 5 |
| แก้ `user-access.ts`, `user-access.test.ts`, `AdminLayout.tsx`, `icons.ts`, `.gitignore` | ข้อ 3 และ 5 |

## 7. การทดสอบ

- `equipment-schema.test.ts`: ช่องบังคับว่าง/ช่องว่างล้วน · เกินความยาว · จำนวน 0 / ติดลบ / ทศนิยม / สตริงที่ไม่ใช่ตัวเลข ·
  วันเวลาผิดรูป (`2026-11-07 14:30`, `2026-13-01T00:00`) · ค่าเริ่ม `unit`/`condition`
- `equipment.test.ts`:
  - `isOverdue`: ก่อนกำหนด · เลยกำหนด · พอดีนาที (ไม่เกิน) · คืนครบแล้วไม่เกินแม้เลยกำหนด
  - `nowBangkok`: เวลา UTC 17:30 = วันถัดไป 00:30 เวลาไทย
  - `toCsv`: มี BOM · `"` ถูก escape · ค่าขึ้นต้น `= + @ -` ถูกเติม `'` · ไม่มีแถว = BOM + หัวคอลัมน์
  - `joinLoans` / `joinReturns`: เติมชื่อครุภัณฑ์/ผู้ยืม · `outstanding` · `overdue`
- การตัดสินของ store แยกเป็นฟังก์ชันบริสุทธิ์ใน `equipment.ts` แล้วเทสต์ตรงนั้น (vitest ของ repo ครอบเฉพาะ logic ไม่มี DB):
  - `canReserve`: ยืมพอดียอด ผ่าน · เกินหนึ่งชิ้น ไม่ผ่าน · ยืมสองครั้งรวมกันเกินยอด ครั้งที่สองไม่ผ่าน
  - `canReturn`: คืนบางส่วนแล้วคืนเกินยอดค้าง ไม่ผ่าน
  - `reserveThenInsert`: จองไม่ได้ = null ไม่ insert · insert ล้ม = release แล้วโยน error เดิม
  - store ที่ต่อ Mongo/ไฟล์ ทดสอบมือด้วย `npm run dev`
- `user-access.test.ts`: `equipment` อยู่ท้าย `FEATURES` · ไม่อยู่ใน default · ผู้จัดการได้
- `api-guard-coverage.test.ts` ผ่านโดยไม่แก้ allowlist
- `npm test`, `npm run lint`, `npm run build` ผ่าน
- ทดสอบมือด้วย `npm run dev`: เพิ่ม/แก้ครุภัณฑ์และผู้ยืม · ยืมจนคงเหลือ 0 แล้วไม่อยู่ใน dropdown ·
  คืนบางส่วนสองครั้ง · รายการเกินกำหนดขึ้นป้ายแดง · ดาวน์โหลด CSV เปิดใน Excel ภาษาไทยไม่เพี้ยน ·
  สมาชิกที่ไม่มีสิทธิ์ `equipment` เข้า `/admin/equipment` ไม่ได้และไม่เห็นเมนู · audit เห็นเฉพาะผู้จัดการ

## นอกขอบเขต

การลบรายการ (ครุภัณฑ์/ผู้ยืม/รายการยืม — เหมือนแอปเดิม) · อัปโหลดรูป · แผนที่ GPS · QR code ·
แจ้งเตือนเกินกำหนดทาง LINE · ซิงก์ Looker Studio อัตโนมัติ · ย้ายข้อมูลจาก SQLite ·
แบ่งหน้าตาราง (ข้อมูลระดับหน่วยงานยังเล็ก โหลดทั้งหมดได้)
