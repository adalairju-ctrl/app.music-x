import type { TrackRecord } from '../types';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export function pickRecorderMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read audio data.'));
    reader.readAsDataURL(blob);
  });
}

export interface IdentifyResponse {
  identified: boolean;
  track?: TrackRecord;
  reason?: string;
  error?: string;
}

export async function identifyAudioBlob(blob: Blob, fallbackMime = 'audio/webm'): Promise<IdentifyResponse> {
  const audioBase64 = await blobToBase64(blob);
  const mimeType = (blob.type || fallbackMime).split(';')[0] || 'audio/webm';

  const res = await fetch(`${API_BASE_URL}/api/identify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audioBase64, mimeType }),
  });

  const data = (await res.json().catch(() => ({}))) as IdentifyResponse;
  if (!res.ok) {
    throw new Error(data.error || 'Recognition failed. Please try again.');
  }
  return data;
}

export async function searchTracksCatalog(query: string): Promise<TrackRecord[]> {
  const res = await fetch(`${API_BASE_URL}/api/search?q=${encodeURIComponent(query.trim())}`);
  const data = (await res.json().catch(() => ({}))) as { tracks?: TrackRecord[]; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Search failed.');
  }
  return Array.isArray(data.tracks) ? data.tracks : [];
}
