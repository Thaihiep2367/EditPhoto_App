import React, { useEffect, useRef, useState } from 'react';
import { Adjustments } from '../../types/editor';
import { generateFilterThumbnail, getCachedThumb } from '../../utils/thumbnailGenerator';

interface LiveFilterThumbProps {
  imageSrc: string | null;
  itemId: string;
  accent: string;
  presetAdjustments?: Partial<Adjustments>;
  lutUrl?: string;
  lutSize?: number;
  icon: React.ReactNode;
}

export const LiveFilterThumb: React.FC<LiveFilterThumbProps> = ({
  imageSrc,
  itemId,
  accent,
  presetAdjustments,
  lutUrl,
  lutSize,
  icon,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const cacheKey = `${itemId}::${lutUrl ?? ''}`;
  const [thumbUrl, setThumbUrl] = useState<string | null>(() => getCachedThumb(cacheKey));
  const [isVisible, setIsVisible] = useState(false);

  // Theo dõi khi ô cuộn vào vùng nhìn thấy mới bắt đầu render GPU
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsVisible(true);
          obs.disconnect();
        }
      },
      { rootMargin: '120px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Sinh thumbnail khi có ảnh nguồn và ô đã lọt vào tầm nhìn
  useEffect(() => {
    if (!imageSrc || !isVisible) return;
    let cancelled = false;

    generateFilterThumbnail({
      imageSrc,
      itemId,
      presetAdjustments,
      lutUrl,
      lutSize,
    }).then((url) => {
      if (!cancelled && url) {
        setThumbUrl(url);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [imageSrc, isVisible, itemId, presetAdjustments, lutUrl, lutSize]);

  return (
    <div
      ref={containerRef}
      className={`relative h-16 w-full rounded-lg overflow-hidden mb-2 bg-gradient-to-br ${accent} flex items-center justify-center`}
    >
      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt=""
          loading="lazy"
          className="w-full h-full object-cover transition-opacity duration-200"
        />
      ) : (
        icon
      )}
    </div>
  );
};
