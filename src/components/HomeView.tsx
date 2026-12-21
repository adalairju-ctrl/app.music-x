import { useRef, useState } from 'react';
import { Search, Upload, X } from 'lucide-react';
import type { RecognitionPhase, TrackRecord } from '../types';
import { formatClock } from '../lib/format';
import { searchTracksCatalog } from '../lib/audio';
import { RecognitionOrb } from './RecognitionOrb';
import { AlbumArtwork } from './AlbumArtwork';

interface HomeViewProps {
  phase: RecognitionPhase;
  progress: number;
  elapsedSeconds: number;
  captureDurationSec: number;
  audioLevels: number[];
  statusMessage: string;
  reducedMotion: boolean;
  monochromeCovers: boolean;
  onOrbPress: () => void;
  onCancel: () => void;
  onUploadFile: (file: File) => void;
  onSelectSearchResult: (track: TrackRecord) => void;
}

export function HomeView({
  phase,
  progress,
  elapsedSeconds,
  captureDurationSec,
  audioLevels,
  statusMessage,
  reducedMotion,
  monochromeCovers,
  onOrbPress,
  onCancel,
  onUploadFile,
  onSelectSearchResult,
}: HomeViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<TrackRecord[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const searchRequestRef = useRef(0);

  const isListening = phase === 'listening';
  const isAnalyzing = phase === 'analyzing';
  const isProblem = phase === 'no-match' || phase === 'error';

  const headline = isListening
    ? 'Listening...'
    : isAnalyzing
    ? 'Analyzing audio...'
    : 'Identify your music';

  const subtext = isListening
    ? 'Keep your device close to the music source'
    : isAnalyzing
    ? 'Matching acoustic signature and metadata'
    : 'Discover any song around you';

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    e.target.value = '';
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;
    const requestId = ++searchRequestRef.current;
    setSearching(true);
    setSearchError('');
    try {
      setSearchResults([]);
      const tracks = await searchTracksCatalog(trimmed);
      if (requestId !== searchRequestRef.current) return;
      setSearchResults(tracks);
      if (tracks.length === 0) {
        setSearchError('No matching tracks found.');
      }
    } catch (err) {
      if (requestId !== searchRequestRef.current) return;
      setSearchError(err instanceof Error ? err.message : 'Unable to search right now.');
    } finally {
      if (requestId === searchRequestRef.current) setSearching(false);
    }
  };

  // Horizontal precision frequency line array (28 minimal bars)
  const spectrumBars = audioLevels.length >= 28 ? audioLevels.slice(0, 28) : Array.from({ length: 28 }, (_, i) => audioLevels[i % Math.max(1, audioLevels.length)] ?? 0);

  return (
    <div className="flex flex-col items-center justify-center min-h-[calc(100svh-7.5rem)] px-4 sm:px-6 pt-4 pb-10 animate-amoled-fade-up">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg,.flac,.aac"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Upload audio clip to identify"
      />

      {/* Centered typography header */}
      <div className="text-center max-w-md mb-6 sm:mb-8">
        <h1 className="font-display text-[clamp(1.85rem,4.5vw,2.4rem)] font-medium tracking-[-0.025em] text-white leading-tight [text-wrap:balance]">
          {headline}
        </h1>
        <p className="mt-2.5 text-[14px] sm:text-[15px] text-[#858585] leading-relaxed">
          {subtext}
        </p>
      </div>

      {/* Main circular orb anchor */}
      <div className="flex items-center justify-center my-1 sm:my-2">
        <RecognitionOrb
          phase={phase}
          progress={progress}
          audioLevels={audioLevels}
          onPress={onOrbPress}
          reducedMotion={reducedMotion}
        />
      </div>

      {/* Minimalist frequency line readout */}
      <div className="mt-5 sm:mt-6 w-full max-w-[260px] flex flex-col items-center gap-3">
        <div
          className="w-full h-7 flex items-center justify-between gap-[3px]"
          aria-hidden="true"
        >
          {spectrumBars.map((level, i) => {
            const centerWeight = 1 - Math.abs(i - 13.5) / 15;
            const heightScale = isListening
              ? Math.max(0.14, level * (0.6 + centerWeight * 0.5))
              : isAnalyzing
              ? 0.25 + (i % 3 === 0 ? 0.4 : 0.12)
              : 0.12 + centerWeight * 0.1;
            return (
              <span
                key={i}
                className="w-[1.5px] h-full rounded-full bg-white origin-center transition-transform duration-100 ease-out"
                style={{
                  transform: `scaleY(${heightScale})`,
                  opacity: isListening ? 0.35 + level * 0.65 : isAnalyzing ? 0.5 : 0.18,
                  animation:
                    isAnalyzing && !reducedMotion
                      ? `amoled-bar-analyze 1.2s ease-in-out ${(i * 0.04).toFixed(2)}s infinite`
                      : undefined,
                }}
              />
            );
          })}
        </div>

        <div className="h-5 flex items-center justify-center">
          {isListening ? (
            <span className="font-mono-tabular text-xs text-[#858585] tracking-wider">
              {formatClock(elapsedSeconds)} / {formatClock(captureDurationSec)}
            </span>
          ) : isAnalyzing ? (
            <span className="text-xs text-[#858585] tracking-wide">
              Processing audio sample
            </span>
          ) : (
            <span className="text-xs text-[#858585]/80">
              Tap circle to start
            </span>
          )}
        </div>
      </div>

      {/* Contextual actions */}
      <div className="mt-7 w-full max-w-md flex flex-col items-center gap-4">
        {isListening ? (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] px-5 rounded-full border border-[#202020] bg-[#0A0A0A] text-sm text-[#858585] hover:text-white hover:border-[#3A3A3A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onOrbPress}
              className="min-h-[44px] px-5 rounded-full bg-white text-[#050505] text-sm font-medium hover:bg-white/90 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Analyze now
            </button>
          </div>
        ) : !isAnalyzing ? (
          <div className="flex items-center justify-center gap-5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 min-h-[44px] px-2 text-xs font-medium text-[#858585] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>Upload audio</span>
            </button>
            <span aria-hidden="true" className="w-px h-3 bg-[#202020]" />
            <button
              type="button"
              onClick={() => {
                setShowSearch((prev) => !prev);
                setSearchError('');
              }}
              className="inline-flex items-center gap-2 min-h-[44px] px-2 text-xs font-medium text-[#858585] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Search size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>Search track</span>
            </button>
          </div>
        ) : null}

        {/* Inline no-match or error message */}
        {isProblem && statusMessage && (
          <div
            role="status"
            className="w-full rounded-2xl bg-[#111111] border border-[#202020] p-4 flex flex-col gap-3 animate-amoled-fade-up"
          >
            <p className="text-sm text-white/90 leading-relaxed">{statusMessage}</p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onOrbPress}
                className="min-h-[40px] px-4 rounded-full bg-white text-[#050505] text-xs font-semibold hover:bg-white/90 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={() => setShowSearch(true)}
                className="min-h-[40px] px-4 rounded-full border border-[#262626] bg-[#0A0A0A] text-xs font-medium text-white hover:border-white/40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Search manually
              </button>
            </div>
          </div>
        )}

        {/* Expandable manual track search panel */}
        {showSearch && !isListening && !isAnalyzing && (
          <div className="w-full rounded-2xl bg-[#111111] border border-[#202020] p-4 flex flex-col gap-3 animate-amoled-fade-up">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#858585]">Lookup by title, artist, or lyrics</span>
              <button
                type="button"
                onClick={() => {
                  searchRequestRef.current += 1;
                  setSearching(false);
                  setShowSearch(false);
                  setSearchResults([]);
                  setSearchError('');
                }}
                aria-label="Close search"
                className="min-w-[32px] min-h-[32px] -mr-1.5 flex items-center justify-center rounded-full text-[#858585] hover:text-white transition-colors cursor-pointer"
              >
                <X size={15} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSearch} className="flex items-center gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Type song title or artist..."
                autoFocus
                className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-[#0A0A0A] border border-[#202020] text-sm text-white placeholder:text-[#858585]/70 focus:outline-none focus:border-white/40 transition-colors"
              />
              <button
                type="submit"
                disabled={searching || searchQuery.trim().length < 2}
                className="h-11 px-4 rounded-xl bg-white text-[#050505] text-xs font-semibold hover:bg-white/90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity cursor-pointer whitespace-nowrap shrink-0"
              >
                {searching ? 'Finding' : 'Find'}
              </button>

            </form>

            {searching && (
              <p role="status" className="text-xs text-[#858585]">Searching the catalog…</p>
            )}

            {searchError && (
              <p className="text-xs text-[#858585]">{searchError}</p>
            )}

            {searchResults.length > 0 && (
              <ul className="divide-y divide-[#202020] border-t border-[#202020] pt-1 max-h-64 overflow-y-auto">
                {searchResults.map((track) => (
                  <li key={track.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSearch(false);
                        setSearchResults([]);
                        setSearchQuery('');
                        onSelectSearchResult(track);
                      }}
                      className="w-full py-2.5 px-1 flex items-center gap-3 text-left hover:bg-white/[0.03] transition-colors cursor-pointer rounded-lg"
                    >
                      <AlbumArtwork
                        src={track.coverUrl}
                        alt={`${track.title} cover`}
                        sizeClass="w-10 h-10"
                        roundedClass="rounded-lg"
                        monochrome={monochromeCovers}
                        iconSize={16}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-white truncate">{track.title}</p>
                        <p className="text-xs text-[#858585] truncate">
                          {track.artist} · {track.releaseYear}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
