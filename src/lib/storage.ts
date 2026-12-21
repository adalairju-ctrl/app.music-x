import { DEFAULT_SETTINGS, type AppSettings, type TrackRecord } from '../types';

const HISTORY_KEY = 'searche_music_x_history_v1';
const SETTINGS_KEY = 'searche_music_x_settings_v1';
const MAX_HISTORY_ITEMS = 100;

export function loadHistory(): TrackRecord[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is TrackRecord =>
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.artist === 'string'
    );
  } catch {
    return [];
  }
}

export function saveHistory(items: TrackRecord[]): void {
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS)));
  } catch {
    // Ignore storage quota failures silently.
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const validDuration =
      parsed.captureDurationSec === 6 || parsed.captureDurationSec === 10 || parsed.captureDurationSec === 15
        ? parsed.captureDurationSec
        : DEFAULT_SETTINGS.captureDurationSec;
    return {
      captureDurationSec: validDuration,
      autoplayPreview: Boolean(parsed.autoplayPreview),
      monochromeCovers: Boolean(parsed.monochromeCovers),
      autoListenOnOpen: Boolean(parsed.autoListenOnOpen),
      reducedMotion: Boolean(parsed.reducedMotion),
      selectedDeviceId: typeof parsed.selectedDeviceId === 'string' ? parsed.selectedDeviceId : '',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota failures silently.
  }
}
