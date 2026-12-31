// แทรก transformation ลงใน URL ของ Cloudinary เพื่อไม่ส่งไฟล์ต้นฉบับให้ผู้ชม
// (วิดีโอ hero ต้นฉบับ ~20 MB เคยใช้ bandwidth ไปกว่า 80% ของโควตาทั้งบัญชี)
//
// แปลงเฉพาะ URL ที่มีเลขเวอร์ชัน (v123…) ต่อจาก /upload/ ทันที ซึ่งเป็นรูปแบบที่
// ระบบอัปโหลดคืนมา — URL ที่ใส่ transformation มาเองหรือมาจากที่อื่นคงเดิม
const VIDEO_TRANSFORM = 'f_mp4,vc_h264,q_auto:eco,w_1280,c_limit,ac_none';
const IMAGE_TRANSFORM = 'f_auto,q_auto,w_1920,c_limit';

function withTransform(url: string, kind: 'image' | 'video', transform: string) {
  const pattern = new RegExp(
    `^(https://res\\.cloudinary\\.com/[^/]+/${kind}/upload/)(v\\d+/.+)$`
  );
  return url.replace(pattern, `$1${transform}/$2`);
}

/** วิดีโอพื้นหลังแบบไม่มีเสียง กว้างไม่เกิน 1280px */
export function optimizedVideoUrl(url: string): string {
  return withTransform(url, 'video', VIDEO_TRANSFORM);
}

/** รูปเต็มความกว้างจอ ไม่เกิน 1920px */
export function optimizedImageUrl(url: string): string {
  return withTransform(url, 'image', IMAGE_TRANSFORM);
}
