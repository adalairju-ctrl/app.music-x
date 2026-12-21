import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/ogg',
  'audio/aac',
  'audio/flac',
]);

const GEMINI_MIME_ALIASES: Record<string, string> = {
  'audio/m4a': 'audio/mp4',
  'audio/x-m4a': 'audio/mp4',
  'audio/mp3': 'audio/mpeg',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
};

interface IdentificationPayload {
  identified: boolean;
  title?: string;
  artist?: string;
  album?: string;
  releaseYear?: string;
  genre?: string;
  confidence?: number;
  lyricsSnippet?: string;
  reason?: string;
}

interface ItunesResult {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  releaseDate?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  downloadUrl?: string;
  license?: string;
  licenseUrl?: string;
  attribution?: string;
  sourceUrl?: string;
  trackViewUrl?: string;
  primaryGenreName?: string;
  trackTimeMillis?: number;
}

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
  downloadUrl?: string;
  license?: string;
  licenseUrl?: string;
  attribution?: string;
  sourceUrl?: string;
  spotifyUrl: string;
  youtubeUrl: string;
  appleMusicUrl?: string;
  lyricsSnippet?: string;
  confidence?: number;
  identifiedAt: string;
  source: 'audio' | 'search' | 'openverse';
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function normalizeAudioMimeType(rawMime: string): string | null {
  const base = rawMime.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!ALLOWED_AUDIO_MIME_TYPES.has(base)) return null;
  return GEMINI_MIME_ALIASES[base] ?? base;
}

function buildStreamingLinks(title: string, artist: string) {
  const query = encodeURIComponent(`${title} ${artist}`.trim());
  return {
    spotifyUrl: `https://open.spotify.com/search/${query}`,
    youtubeUrl: `https://www.youtube.com/results?search_query=${query}`,
  };
}

function upgradeArtworkUrl(url?: string): string | undefined {
  if (!url || !url.startsWith('https://')) return undefined;
  return url.replace(/\/\d+x\d+bb\.(jpg|png)$/i, '/600x600bb.$1');
}

function extractYear(releaseDate?: string, fallback?: string): string {
  if (releaseDate && /^\d{4}/.test(releaseDate)) {
    return releaseDate.slice(0, 4);
  }
  if (fallback && /\d{4}/.test(fallback)) {
    const match = fallback.match(/\d{4}/);
    return match ? match[0] : fallback;
  }
  return 'Unknown';
}

async function fetchItunesMatches(term: string, limit = 5): Promise<ItunesResult[]> {
  const cleanTerm = term.trim().slice(0, 140);
  if (!cleanTerm) return [];
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(cleanTerm)}&entity=song&limit=${limit}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: ItunesResult[] };
    return Array.isArray(data.results) ? data.results : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

function mapItunesToTrack(
  item: ItunesResult,
  source: 'audio' | 'search',
  extras?: { confidence?: number; lyricsSnippet?: string }
): TrackRecord {
  const title = item.trackName?.trim() || 'Unknown Track';
  const artist = item.artistName?.trim() || 'Unknown Artist';
  const album = item.collectionName?.trim() || 'Single';
  const links = buildStreamingLinks(title, artist);
  return {
    id: `${item.trackId ?? `${title}-${artist}`}-${Date.now()}`,
    title,
    artist,
    album,
    releaseYear: extractYear(item.releaseDate),
    genre: item.primaryGenreName,
    durationMs: item.trackTimeMillis,
    coverUrl: upgradeArtworkUrl(item.artworkUrl100),
    previewUrl: item.previewUrl?.startsWith('https://') ? item.previewUrl : undefined,
    spotifyUrl: links.spotifyUrl,
    youtubeUrl: links.youtubeUrl,
    appleMusicUrl: item.trackViewUrl?.startsWith('https://') ? item.trackViewUrl : undefined,
    lyricsSnippet: extras?.lyricsSnippet,
    confidence: extras?.confidence,
    identifiedAt: new Date().toISOString(),
    source,
  };
}

function formatGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'Audio recognition service is unavailable right now. Please check the API key configuration.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Recognition quota reached. Please try again in a moment.',
    };
  }
  return {
    status: 502,
    message: 'Unable to analyze this audio clip right now. Please try recording again.',
  };
}

async function createServer() {
  const app = express();
  const allowedOrigins = (process.env.APP_ALLOWED_ORIGINS || 'https://localhost,http://localhost').split(',').map((origin) => origin.trim()).filter(Boolean);
  app.use(cors({ origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS'));
  } }));
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/search', async (req: Request, res: Response) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (query.length < 2 || query.length > 140) {
      res.status(400).json({ error: 'Please enter a valid song title or artist.' });
      return;
    }
    const items = await fetchItunesMatches(query, 8);
    const appleTracks = items.map((item) => mapItunesToTrack(item, 'search'));
    const openverseUrl = new URL('https://api.openverse.org/v1/audio/');
    openverseUrl.searchParams.set('q', query);
    openverseUrl.searchParams.set('category', 'music');
    openverseUrl.searchParams.set('license_type', 'commercial');
    openverseUrl.searchParams.set('filter_dead', 'true');
    openverseUrl.searchParams.set('mature', 'false');
    openverseUrl.searchParams.set('page_size', '20');
    let openTracks: TrackRecord[] = [];
    try {
      const response = await fetch(openverseUrl, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(9000) });
      if (response.ok) {
        const data = await response.json() as { results?: Array<{ id?: string; title?: string; creator?: string; url?: string; license?: string; license_url?: string; attribution?: string; foreign_landing_url?: string; thumbnail?: string; duration?: number; genres?: string[] }> };
        openTracks = (data.results ?? []).filter((item) => item.url?.startsWith('https://')).map((item) => ({
          id: `openverse-${item.id ?? item.title ?? Math.random()}`, title: item.title?.trim() || 'Faixa sem título', artist: item.creator?.trim() || 'Artista não informado',
          album: 'Openverse', releaseYear: '—', genre: item.genres?.[0], durationMs: item.duration, coverUrl: item.thumbnail,
          previewUrl: item.url, downloadUrl: item.url, license: item.license, licenseUrl: item.license_url,
          attribution: item.attribution, sourceUrl: item.foreign_landing_url, ...buildStreamingLinks(item.title ?? '', item.creator ?? ''),
          identifiedAt: new Date().toISOString(), source: 'openverse',
        }));
      }
    } catch { /* preserve Apple Music results if Openverse is unavailable */ }
    res.json({ tracks: [...openTracks, ...appleTracks] });
  });

  app.post('/api/identify', async (req: Request, res: Response) => {
    const body = req.body as { audioBase64?: unknown; mimeType?: unknown };
    if (typeof body.audioBase64 !== 'string' || typeof body.mimeType !== 'string') {
      res.status(400).json({ error: 'Invalid audio payload.' });
      return;
    }

    const cleanBase64 = body.audioBase64.replace(/^data:audio\/[^;]+;base64,/, '').trim();
    const mimeType = normalizeAudioMimeType(body.mimeType);

    if (!mimeType) {
      res.status(400).json({ error: 'Unsupported audio format.' });
      return;
    }

    if (cleanBase64.length < 256) {
      res.status(400).json({ error: 'Audio clip is too short. Please record a few seconds of music.' });
      return;
    }

    if (cleanBase64.length > 14_000_000) {
      res.status(413).json({ error: 'Audio file is too large. Please keep clips under 10 MB.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Recognition service is not configured yet. You can still search manually below.',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are an expert music identification system. Listen carefully to the provided audio clip—lyrics, vocal timbre, melody, chord progression, instrumentation, tempo, and production. Identify the exact song if you genuinely recognize it. If the clip is silence, ambient noise, plain speech without music, or you are not confident about the song, set identified to false rather than guessing. Return strictly valid JSON matching the schema.',
        input: [
          {
            type: 'audio',
            mime_type: mimeType,
            data: cleanBase64,
          },
          {
            type: 'text',
            text: 'Identify the song playing in this audio clip. Include exact title, primary artist, album, 4-digit release year, genre, confidence from 0 to 100, and a short recognizable lyric line if vocals are clearly audible (omit if instrumental).',
          },
        ],
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              identified: { type: 'boolean', description: 'True only if the song is genuinely recognized.' },
              title: { type: 'string', description: 'Exact track title.' },
              artist: { type: 'string', description: 'Primary performing artist.' },
              album: { type: 'string', description: 'Album or single name.' },
              releaseYear: { type: 'string', description: '4-digit release year.' },
              genre: { type: 'string', description: 'Primary music genre.' },
              confidence: { type: 'integer', description: 'Confidence score between 0 and 100.' },
              lyricsSnippet: { type: 'string', description: 'Short phrase of heard lyrics, if any.' },
              reason: { type: 'string', description: 'Brief explanation when not identified.' },
            },
            required: ['identified'],
          },
        },
      });

      const rawText = interaction.output_text?.trim() ?? '';
      let parsed: IdentificationPayload | null = null;
      try {
        parsed = JSON.parse(rawText) as IdentificationPayload;
      } catch {
        const match = rawText.match(/\{[\s\S]*\}/);
        if (match) {
          parsed = JSON.parse(match[0]) as IdentificationPayload;
        }
      }

      if (!parsed || !parsed.identified || !parsed.title?.trim() || !parsed.artist?.trim()) {
        res.json({
          identified: false,
          reason:
            parsed?.reason?.trim() ||
            'No clear music match was detected. Move closer to the audio source and try again.',
        });
        return;
      }

      const detectedTitle = parsed.title.trim();
      const detectedArtist = parsed.artist.trim();
      const matches = await fetchItunesMatches(`${detectedTitle} ${detectedArtist}`, 3);

      let track: TrackRecord;
      if (matches.length > 0) {
        const bestMatch =
          matches.find(
            (m) =>
              m.trackName?.toLowerCase().includes(detectedTitle.toLowerCase()) ||
              detectedTitle.toLowerCase().includes(m.trackName?.toLowerCase() ?? '___')
          ) ?? matches[0];
        track = mapItunesToTrack(bestMatch, 'audio', {
          confidence:
            typeof parsed.confidence === 'number'
              ? Math.max(0, Math.min(100, Math.round(parsed.confidence)))
              : undefined,
          lyricsSnippet: parsed.lyricsSnippet?.trim() || undefined,
        });
      } else {
        const links = buildStreamingLinks(detectedTitle, detectedArtist);
        track = {
          id: `${detectedTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
          title: detectedTitle,
          artist: detectedArtist,
          album: parsed.album?.trim() || 'Single',
          releaseYear: extractYear(undefined, parsed.releaseYear),
          genre: parsed.genre?.trim() || undefined,
          spotifyUrl: links.spotifyUrl,
          youtubeUrl: links.youtubeUrl,
          lyricsSnippet: parsed.lyricsSnippet?.trim() || undefined,
          confidence:
            typeof parsed.confidence === 'number'
              ? Math.max(0, Math.min(100, Math.round(parsed.confidence)))
              : undefined,
          identifiedAt: new Date().toISOString(),
          source: 'audio',
        };
      }

      res.json({ identified: true, track });
    } catch (error) {
      const formatted = formatGeminiError(error);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname);
    const indexHtmlPath = fs.existsSync(path.join(distPath, 'index.html'))
      ? path.join(distPath, 'index.html')
      : path.resolve(__dirname, '../dist/index.html');
    const staticRoot = path.dirname(indexHtmlPath);

    app.use(express.static(staticRoot));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(indexHtmlPath);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Searche Music X server running on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
