import { useMemo, useState } from 'react';
import { ChevronRight, Search, Trash2, X } from 'lucide-react';
import type { TrackRecord } from '../types';
import { formatIdentifiedDate } from '../lib/format';
import { AlbumArtwork } from './AlbumArtwork';

interface HistoryViewProps {
  items: TrackRecord[];
  monochromeCovers: boolean;
  onSelectTrack: (track: TrackRecord) => void;
  onDeleteTrack: (id: string) => void;
  onClearAll: () => void;
  onStartListening: () => void;
}

export function HistoryView({
  items,
  monochromeCovers,
  onSelectTrack,
  onDeleteTrack,
  onClearAll,
  onStartListening,
}: HistoryViewProps) {
  const [filter, setFilter] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.artist.toLowerCase().includes(q) ||
        item.album.toLowerCase().includes(q)
    );
  }, [items, filter]);

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-3 pb-24 animate-amoled-fade-up">
      {/* Header row */}
      <div className="flex items-end justify-between gap-4 pb-5 border-b border-[#202020]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-white">
            History
          </h1>
          <p className="mt-1 text-xs text-[#858585] font-mono-tabular">
            {items.length} {items.length === 1 ? 'track' : 'tracks'}
          </p>
        </div>

        {items.length > 0 && !confirmClear && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="min-h-[40px] px-3 text-xs text-[#858585] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Clear all
          </button>
        )}

        {confirmClear && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="min-h-[36px] px-3 rounded-full border border-[#202020] text-xs text-[#858585] hover:text-white transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onClearAll();
                setConfirmClear(false);
              }}
              className="min-h-[36px] px-3 rounded-full bg-white text-[#050505] text-xs font-medium hover:bg-white/90 transition-colors cursor-pointer"
            >
              Confirm
            </button>
          </div>
        )}
      </div>

      {/* Empty state */}
      {items.length === 0 ? (
        <div className="py-24 flex flex-col items-center justify-center text-center">
          <svg
            width="84"
            height="84"
            viewBox="0 0 84 84"
            fill="none"
            aria-hidden="true"
            className="mb-6"
          >
            <circle cx="42" cy="42" r="39" stroke="#202020" strokeWidth="1" />
            <circle cx="42" cy="42" r="29" stroke="#202020" strokeWidth="1" strokeDasharray="3 5" />
            <circle cx="42" cy="42" r="18" stroke="#3A3A3A" strokeWidth="1.25" />
            <line x1="36" y1="39" x2="36" y2="45" stroke="#858585" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="42" y1="34" x2="42" y2="50" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="48" y1="38" x2="48" y2="46" stroke="#858585" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <p className="font-display text-lg font-medium text-white">No songs identified yet</p>
          <p className="mt-1.5 text-sm text-[#858585] max-w-xs">
            Tracks you discover will appear here with artwork, dates, and quick playback links.
          </p>
          <button
            type="button"
            onClick={onStartListening}
            className="mt-7 min-h-[44px] px-6 rounded-full bg-white text-[#050505] text-sm font-medium hover:bg-white/90 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Identify a song
          </button>
        </div>
      ) : (
        <>
          {/* Filter input */}
          <div className="relative mt-5 mb-3">
            <Search
              size={15}
              strokeWidth={1.5}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#858585] pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter history..."
              aria-label="Filter history"
              className="w-full h-11 pl-10 pr-10 rounded-xl bg-[#0A0A0A] border border-[#202020] text-sm text-white placeholder:text-[#858585]/70 focus:outline-none focus:border-white/35 transition-colors"
            />
            {filter && (
              <button
                type="button"
                onClick={() => setFilter('')}
                aria-label="Clear filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center text-[#858585] hover:text-white cursor-pointer"
              >
                <X size={15} strokeWidth={1.5} aria-hidden="true" />
              </button>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm text-[#858585]">No tracks match “{filter}”.</p>
            </div>
          ) : (
            <ul className="divide-y divide-[#202020]">
              {filtered.map((item) => (
                <li key={item.id} className="group flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectTrack(item)}
                    className="flex-1 min-w-0 py-3.5 flex items-center gap-3.5 text-left cursor-pointer hover:opacity-100 focus:outline-none focus-visible:bg-[#0A0A0A] rounded-lg transition-colors"
                  >
                    <AlbumArtwork
                      src={item.coverUrl}
                      alt={`${item.title} album cover`}
                      sizeClass="w-12 h-12"
                      roundedClass="rounded-lg"
                      monochrome={monochromeCovers}
                      iconSize={18}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-medium text-white truncate group-hover:text-white">
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[#858585] truncate">
                        {item.artist}
                      </p>
                    </div>
                    <div className="hidden sm:flex items-center gap-3 shrink-0 pr-1">
                      <span className="font-mono-tabular text-xs text-[#858585]">
                        {formatIdentifiedDate(item.identifiedAt)}
                      </span>
                      <ChevronRight
                        size={15}
                        strokeWidth={1.5}
                        className="text-[#858585]/60 group-hover:text-white transition-colors"
                        aria-hidden="true"
                      />
                    </div>
                    <span className="sm:hidden font-mono-tabular text-[11px] text-[#858585] shrink-0">
                      {formatIdentifiedDate(item.identifiedAt)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteTrack(item.id)}
                    aria-label={`Remove ${item.title} from history`}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-[#858585]/60 hover:text-white hover:bg-[#111111] transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 size={15} strokeWidth={1.4} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
