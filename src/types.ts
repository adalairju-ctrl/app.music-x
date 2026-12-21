export type AppTab = 'home' | 'history' | 'settings';

export type RecognitionPhase = 'idle' | 'listening' | 'analyzing' | 'matched' | 'no-match' | 'error';

export interface TrackRecord {
  id: string;
  title: string;
  artist: string;
  album: string;
  releaseYear: string;
  genre?: string;
  durationMs?: number;
  coverUrl?: string;
  previewUrl?: string;
  spotifyUrl: string;
  youtubeUrl: string;
  appleMusicUrl?: string;
  lyricsSnippet?: string;
  confidence?: number;
  identifiedAt: string;
  source: 'audio' | 'search';
}

export interface AppSettings {
  captureDurationSec: 6 | 10 | 15;
  autoplayPreview: boolean;
  monochromeCovers: boolean;
  autoListenOnOpen: boolean;
  reducedMotion: boolean;
  selectedDeviceId: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  captureDurationSec: 10,
  autoplayPreview: false,
  monochromeCovers: false,
  autoListenOnOpen: false,
  reducedMotion: false,
  selectedDeviceId: '',
};
