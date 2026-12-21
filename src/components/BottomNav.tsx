import { Clock, Home, Settings } from 'lucide-react';
import type { AppTab } from '../types';

interface BottomNavProps {
  activeTab: AppTab;
  onSelect: (tab: AppTab) => void;
  historyCount: number;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function BottomNav({ activeTab, onSelect, historyCount }: BottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-40 bg-[#050505]/92 backdrop-blur-md border-t border-[#202020] pb-safe"
    >
      <div className="mx-auto max-w-4xl grid grid-cols-3 h-16">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] cursor-pointer transition-colors duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40 ${
                isActive ? 'text-white' : 'text-[#858585] hover:text-white/80'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 w-8 h-[1.5px] bg-white rounded-full"
                />
              )}
              <Icon size={20} strokeWidth={isActive ? 1.8 : 1.4} aria-hidden="true" />
              <span className="text-[11px] font-medium tracking-[0.01em] whitespace-nowrap shrink-0">
                {label}
                {id === 'history' && historyCount > 0 ? (
                  <span className="sr-only"> ({historyCount} saved)</span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
