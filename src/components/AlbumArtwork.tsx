import { useEffect, useState } from 'react';
import { Disc3 } from 'lucide-react';

interface AlbumArtworkProps {
  src?: string;
  alt: string;
  sizeClass?: string;
  roundedClass?: string;
  monochrome?: boolean;
  iconSize?: number;
}

export function AlbumArtwork({
  src,
  alt,
  sizeClass = 'w-12 h-12',
  roundedClass = 'rounded-xl',
  monochrome = false,
  iconSize = 20,
}: AlbumArtworkProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const showFallback = !src || failed;

  return (
    <div
      className={`relative overflow-hidden bg-[#111111] border border-[#202020] shrink-0 flex items-center justify-center ${sizeClass} ${roundedClass}`}
    >
      {showFallback ? (
        <div className="w-full h-full flex items-center justify-center bg-[#0A0A0A]">
          <Disc3 size={iconSize} strokeWidth={1.25} className="text-[#858585]" aria-hidden="true" />
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className={`w-full h-full object-cover transition-transform duration-300 ${
            monochrome ? 'grayscale contrast-110' : ''
          }`}
        />
      )}
    </div>
  );
}
