import { useEffect, useState } from 'react';
import { optimizedImageUrl, optimizedVideoUrl } from '@/lib/cloudinary-url';
import type { HeroMedia as HeroMediaType } from '@/types/portal';

// Full-bleed hero backdrop (video or image) + darkening overlay. Rendered by
// Hero only when media is configured. The poster is what gets server-rendered;
// the muted/looped video mounts on the client only when the viewer allows motion
// and has not asked to save data, so everyone else never downloads it.
export default function HeroMedia({ hero }: { hero: HeroMediaType }) {
  const [playVideo, setPlayVideo] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const { connection } = navigator as Navigator & {
      connection?: { saveData?: boolean };
    };
    const update = () => setPlayVideo(!mq.matches && !connection?.saveData);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const posterUrl = hero.posterUrl ? optimizedImageUrl(hero.posterUrl) : undefined;

  const overlay = (
    <div
      className="absolute inset-0"
      style={{
        background: `linear-gradient(180deg,
          color-mix(in srgb, var(--color-green-deep) 82%, transparent),
          color-mix(in srgb, var(--color-green-deep) ${Math.round(
            hero.overlayOpacity * 100
          )}%, transparent))`,
      }}
      aria-hidden="true"
    />
  );

  if (hero.mediaType === 'video' && hero.videoUrl && playVideo) {
    return (
      <>
        <video
          className="absolute inset-0 h-full w-full object-cover"
          autoPlay
          muted
          loop
          playsInline
          poster={posterUrl}
        >
          <source src={optimizedVideoUrl(hero.videoUrl)} />
        </video>
        {overlay}
      </>
    );
  }

  if (
    (hero.mediaType === 'image' || hero.mediaType === 'video') &&
    posterUrl
  ) {
    return (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={posterUrl}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
        {overlay}
      </>
    );
  }

  // Video configured but not playing (yet) and no poster: plain deep green.
  if (hero.mediaType === 'video' && hero.videoUrl) {
    return <div className="absolute inset-0 bg-green-deep" aria-hidden="true" />;
  }

  return null;
}
