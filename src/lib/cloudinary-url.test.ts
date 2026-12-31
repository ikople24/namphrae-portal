import { describe, expect, it } from 'vitest';
import { optimizedImageUrl, optimizedVideoUrl } from './cloudinary-url';

const BASE = 'https://res.cloudinary.com/demo';

describe('optimizedVideoUrl', () => {
  it('แทรก transformation หลัง /video/upload/', () => {
    expect(optimizedVideoUrl(`${BASE}/video/upload/v123/folder/a.mp4`)).toBe(
      `${BASE}/video/upload/f_mp4,vc_h264,q_auto:eco,w_1280,c_limit,ac_none/v123/folder/a.mp4`
    );
  });

  it.each([
    ['มี transformation อยู่แล้ว', `${BASE}/video/upload/w_600,q_auto/v123/a.mp4`],
    ['ไม่ใช่ Cloudinary', 'https://example.com/video/upload/v123/a.mp4'],
    ['เป็นรูป', `${BASE}/image/upload/v123/a.jpg`],
    ['ค่าว่าง', ''],
  ])('คืน URL เดิมเมื่อ%s', (_name, url) => {
    expect(optimizedVideoUrl(url)).toBe(url);
  });
});

describe('optimizedImageUrl', () => {
  it('แทรก transformation หลัง /image/upload/', () => {
    expect(optimizedImageUrl(`${BASE}/image/upload/v123/folder/a.jpg`)).toBe(
      `${BASE}/image/upload/f_auto,q_auto,w_1920,c_limit/v123/folder/a.jpg`
    );
  });

  it('คืน URL เดิมเมื่อเป็นวิดีโอ', () => {
    const url = `${BASE}/video/upload/v123/a.mp4`;
    expect(optimizedImageUrl(url)).toBe(url);
  });
});
