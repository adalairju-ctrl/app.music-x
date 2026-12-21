import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ExternalLink,
  Pause,
  Play,
  RotateCcw,
  Share2,
} from 'lucide-react';
import type { TrackRecord } from '../types';
import { formatClock, formatDuration, formatFullTimestamp } from '../lib/format';
import { AlbumArtwork } from './AlbumArtwork';

interface ResultViewProps {
  track: TrackRecord;
  autoplayPreview: boolean;
  monochromeCovers: boolean;
  onIdentifyAnother: () => void;
}

export function ResultView({
  track,
  autoplayPreview,
  monochromeCovers,
  onIdentifyAnother,
}: ResultViewProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [shareState, setShareState] = useState<'idle' | 'copied'>('idle');
  const [audioError, setAudioError] = useState(false);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setAudioError(false);

    if (!track.previewUrl) return;
    const audio = new Audio(track.previewUrl);
    audioRef.current = audio;

    const onLoaded = () => setDuration(audio.duration || 30);
    const onTime = () => setCurrentTime(audio.currentTime);
    const onEnd = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    const onErr = () => {
      setIsPlaying(false);
      setAudioError(true);
    };

    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnd);
    audio.addEventListener('error', onErr);

    if (autoplayPreview) {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('ended', onEnd);
      audio.removeEventListener('error', onErr);
      audioRef.current = null;
    };
  }, [track.id, track.previewUrl, autoplayPreview]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || audioError) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setAudioError(true));
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio || duration <= 0) return;
    const nextTime = Number(e.target.value);
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const handleShare = async () => {
    const shareText = `${track.title} — ${track.artist} (${track.releaseYear})`;
    const shareUrl = track.spotifyUrl;

    if (navigator.share) {
      try {
        await navigator.share({
          title: track.title,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or share unsupported; fall back to clipboard copy.
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
      setShareState('copied');
      setTimeout(() => setShareState('idle'), 2000);
    } catch {
      // Clipboard unavailable.
    }
  };

  const progressRatio = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-3 pb-24 animate-amoled-fade-up">
      <div className="grid grid-cols-1 md:grid-cols-[minmax(0,300px)_1fr] gap-6 md:gap-8 items-start">
        {/* Album artwork card */}
        <div className="rounded-3xl bg-[#111111] border border-[#202020] p-3">
          <AlbumArtwork
            src={track.coverUrl}
            alt={`${track.title} by ${track.artist} album artwork`}
            sizeClass="w-full aspect-square"
            roundedClass="rounded-[18px]"
            monochrome={monochromeCovers}
            iconSize={56}
          />
        </div>

        {/* Right column: metadata & controls */}
        <div className="flex flex-col gap-5">
          {/* Primary title block */}
          <div>
            <p className="text-xs text-[#858585] mb-2">
              {track.source === 'audio' ? 'Matched track' : 'Catalog track'}
              <span aria-hidden="true"> · </span>
              <span>{formatFullTimestamp(track.identifiedAt)}</span>
            </p>
            <h1 className="font-display text-[clamp(1.75rem,3.6vw,2.5rem)] font-medium tracking-[-0.025em] text-white leading-tight [text-wrap:balance]">
              {track.title}
            </h1>
            <p className="mt-1.5 text-lg text-[#858585] font-normal">{track.artist}</p>
          </div>

          {/* Minimalist metadata card */}
          <div className="rounded-2xl bg-[#111111] border border-[#202020] divide-y divide-[#202020]">
            <div className="px-4 py-3.5 flex items-center justify-between gap-4">
              <span className="text-xs text-[#858585] shrink-0">Album</span>
              <span className="text-sm text-white text-right truncate">{track.album}</span>
            </div>
            <div className="px-4 py-3.5 flex items-center justify-between gap-4">
              <span className="text-xs text-[#858585] shrink-0">Release year</span>
              <span className="font-mono-tabular text-sm text-white">{track.releaseYear}</span>
            </div>
            {track.genre && (
              <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                <span className="text-xs text-[#858585] shrink-0">Genre</span>
                <span className="text-sm text-white text-right truncate">{track.genre}</span>
              </div>
            )}
            {track.durationMs && (
              <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                <span className="text-xs text-[#858585] shrink-0">Duration</span>
                <span className="font-mono-tabular text-sm text-white">
                  {formatDuration(track.durationMs)}
                </span>
              </div>
            )}
          </div>

          {/* Recognized lyrics snippet card if available */}
          {track.lyricsSnippet && (
            <div className="rounded-2xl bg-[#111111] border border-[#202020] px-4 py-3.5">
              <p className="text-xs text-[#858585] mb-1.5">Heard phrase</p>
              <p className="text-sm text-white/90 leading-relaxed italic">
                “{track.lyricsSnippet}”
              </p>
            </div>
          )}

          {/* Monochrome audio preview bar */}
          <div className="rounded-2xl bg-[#111111] border border-[#202020] p-4 flex flex-col gap-3">
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={togglePlay}
                disabled={!track.previewUrl || audioError}
                aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
                className="w-11 h-11 rounded-full bg-white text-[#050505] flex items-center justify-center shrink-0 hover:bg-white/90 disabled:bg-[#202020] disabled:text-[#858585] disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {isPlaying ? (
                  <Pause size={17} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Play size={17} strokeWidth={2} className="translate-x-[1px]" aria-hidden="true" />
                )}
              </button>

              <div className="flex-1 min-w-0 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white font-medium">
                    {!track.previewUrl || audioError ? 'Preview unavailable' : 'Preview'}
                  </span>
                  <span className="font-mono-tabular text-[#858585]">
                    {formatClock(currentTime)} / {formatClock(duration || 30)}
                  </span>
                </div>

                <div className="relative h-1.5 w-full rounded-full bg-[#202020] overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 bg-white rounded-full transition-[width] duration-100"
                    style={{ width: `${progressRatio}%` }}
                  />
                  {track.previewUrl && !audioError && (
                    <input
                      type="range"
                      min={0}
                      max={duration || 30}
                      step={0.1}
                      value={currentTime}
                      onChange={handleSeek}
                      aria-label="Seek preview"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Primary actions */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <a
              href={track.spotifyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[46px] px-4 rounded-xl bg-white text-[#050505] text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-white/90 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Spotify</span>
              <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
            </a>

            <a
              href={track.youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[46px] px-4 rounded-xl bg-[#111111] border border-[#202020] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:border-white/40 transition-colors whitespace-nowrap shrink-0"
            >
              <span>YouTube</span>
              <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
            </a>

            <button
              type="button"
              onClick={handleShare}
              className="min-h-[46px] px-4 rounded-xl bg-[#111111] border border-[#202020] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:border-white/40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {shareState === 'copied' ? (
                <>
                  <Check size={14} strokeWidth={1.8} aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Share2 size={14} strokeWidth={1.6} aria-hidden="true" />
                  <span>Share</span>
                </>
              )}
            </button>
          </div>

          {/* Return CTA */}
          <div className="pt-1">
            <button
              type="button"
              onClick={onIdentifyAnother}
              className="inline-flex items-center gap-2 min-h-[44px] text-xs font-medium text-[#858585] hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw size={14} strokeWidth={1.5} aria-hidden="true" />
              <span>Identify another song</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
