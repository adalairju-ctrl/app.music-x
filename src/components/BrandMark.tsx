interface BrandMarkProps {
  compact?: boolean;
}

export function BrandMark({ compact = false }: BrandMarkProps) {
  return (
    <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle cx="12" cy="12" r="10.25" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.25" />
        <line x1="7.5" y1="10.5" x2="7.5" y2="13.5" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="10.5" y1="7.5" x2="10.5" y2="16.5" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="13.5" y1="9" x2="13.5" y2="15" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="16.5" y1="10.75" x2="16.5" y2="13.25" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      {!compact && (
        <span className="font-display text-[14px] font-medium tracking-[0.02em] text-white">
          Searche Music <span className="text-[#858585] font-normal">X</span>
        </span>
      )}
    </div>
  );
}
