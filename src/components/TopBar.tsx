import { ArrowLeft, Settings } from 'lucide-react';
import { BrandMark } from './BrandMark';

interface TopBarProps {
  onOpenSettings: () => void;
  onGoHome: () => void;
  showBack?: boolean;
  onBack?: () => void;
  title?: string;
}

export function TopBar({
  onOpenSettings,
  onGoHome,
  showBack = false,
  onBack,
  title,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 w-full bg-[#050505]/90 backdrop-blur-md">
      <div className="mx-auto max-w-4xl h-14 px-4 sm:px-6 flex items-center justify-between gap-4">
        {showBack && onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="inline-flex items-center gap-2 min-h-[44px] pr-3 text-sm text-[#858585] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:text-white"
          >
            <ArrowLeft size={18} strokeWidth={1.5} aria-hidden="true" />
            <span>Back</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center min-h-[44px] cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40 rounded-lg"
            aria-label="Searche Music X home"
          >
            <BrandMark />
          </button>
        )}

        {title ? (
          <span className="text-sm font-medium text-white truncate max-w-[45vw]">{title}</span>
        ) : null}

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] -mr-2 rounded-full text-[#858585] hover:text-white hover:bg-[#111111] transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40"
        >
          <Settings size={19} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
