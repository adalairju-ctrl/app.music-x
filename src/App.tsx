import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppSettings, AppTab, RecognitionPhase, TrackRecord } from './types';
import { loadHistory, loadSettings, saveHistory, saveSettings } from './lib/storage';
import { identifyAudioBlob, pickRecorderMimeType } from './lib/audio';
import { TopBar } from './components/TopBar';
import { BottomNav } from './components/BottomNav';
import { HomeView } from './components/HomeView';
import { ResultView } from './components/ResultView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';

const FREQUENCY_BUCKETS = 30;
const IDLE_LEVELS = new Array<number>(FREQUENCY_BUCKETS).fill(0);

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [phase, setPhase] = useState<RecognitionPhase>('idle');
  const [progress, setProgress] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [audioLevels, setAudioLevels] = useState<number[]>(IDLE_LEVELS);
  const [statusMessage, setStatusMessage] = useState('');
  const [history, setHistory] = useState<TrackRecord[]>(() => loadHistory());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [selectedTrack, setSelectedTrack] = useState<TrackRecord | null>(null);
  const [resultOrigin, setResultOrigin] = useState<AppTab>('home');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelledRef = useRef(false);
  const startedAtRef = useRef(0);
  const autoListenFiredRef = useRef(false);

  const stopAudioPipeline = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevels(IDLE_LEVELS);
  }, []);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      stopAudioPipeline();
    };
  }, [stopAudioPipeline]);

  const addTrackToHistory = useCallback((track: TrackRecord) => {
    setHistory((prev) => {
      const deduped = prev.filter(
        (existing) =>
          !(
            existing.title.toLowerCase() === track.title.toLowerCase() &&
            existing.artist.toLowerCase() === track.artist.toLowerCase() &&
            Math.abs(new Date(existing.identifiedAt).getTime() - new Date(track.identifiedAt).getTime()) < 60_000
          )
      );
      const next = [track, ...deduped].slice(0, 100);
      saveHistory(next);
      return next;
    });
  }, []);

  const analyzeBlob = useCallback(
    async (blob: Blob, fallbackMime = 'audio/webm') => {
      setPhase('analyzing');
      setProgress(1);
      setStatusMessage('');
      try {
        const result = await identifyAudioBlob(blob, fallbackMime);
        if (cancelledRef.current) return;

        if (result.identified && result.track) {
          addTrackToHistory(result.track);
          setSelectedTrack(result.track);
          setResultOrigin('home');
          setPhase('matched');
          setProgress(0);
          setElapsedSeconds(0);
        } else {
          setPhase('no-match');
          setProgress(0);
          setElapsedSeconds(0);
          setStatusMessage(
            result.reason || 'No song match found. Move closer to the audio source and try again.'
          );
        }
      } catch (err) {
        if (cancelledRef.current) return;
        setPhase('error');
        setProgress(0);
        setElapsedSeconds(0);
        setStatusMessage(
          err instanceof Error
            ? err.message
            : 'Unable to analyze this recording right now. Please try again.'
        );
      }
    },
    [addTrackToHistory]
  );

  const startListening = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setPhase('error');
      setStatusMessage(
        'Microphone recording is not supported in this browser. Try uploading an audio file instead.'
      );
      return;
    }

    cancelledRef.current = false;
    setSelectedTrack(null);
    setStatusMessage('');
    setProgress(0);
    setElapsedSeconds(0);
    chunksRef.current = [];

    try {
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      };
      if (settings.selectedDeviceId) {
        audioConstraints.deviceId = { exact: settings.selectedDeviceId };
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      if (cancelledRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;

      // Live Web Audio API frequency visualization
      const AudioContextCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextCtor) {
        const audioCtx = new AudioContextCtor();
        audioCtxRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const sampleLevels = () => {
          analyser.getByteFrequencyData(dataArray);
          const buckets: number[] = [];
          const step = Math.max(1, Math.floor((dataArray.length * 0.75) / FREQUENCY_BUCKETS));
          for (let i = 0; i < FREQUENCY_BUCKETS; i++) {
            const val = dataArray[Math.min(dataArray.length - 1, i * step)] ?? 0;
            buckets.push(Math.min(1, val / 215));
          }
          setAudioLevels(buckets);
          rafRef.current = requestAnimationFrame(sampleLevels);
        };
        rafRef.current = requestAnimationFrame(sampleLevels);
      }

      const mimeType = pickRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        stopAudioPipeline();
        mediaRecorderRef.current = null;

        if (cancelledRef.current) {
          setPhase('idle');
          setProgress(0);
          setElapsedSeconds(0);
          return;
        }

        const recordedType = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: recordedType });
        chunksRef.current = [];
        if (blob.size < 400) {
          setPhase('no-match');
          setProgress(0);
          setElapsedSeconds(0);
          setStatusMessage('Audio clip was too short. Hold closer to the music and try again.');
          return;
        }
        void analyzeBlob(blob, recordedType);
      };

      recorder.start(250);
      setPhase('listening');
      startedAtRef.current = Date.now();
      const maxDurationMs = settings.captureDurationSec * 1000;

      timerRef.current = window.setInterval(() => {
        const elapsedMs = Date.now() - startedAtRef.current;
        const ratio = Math.min(1, elapsedMs / maxDurationMs);
        setProgress(ratio);
        setElapsedSeconds(Math.min(settings.captureDurationSec, elapsedMs / 1000));
        if (elapsedMs >= maxDurationMs) {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
          }
        }
      }, 60);
    } catch (err) {
      stopAudioPipeline();
      setPhase('error');
      setProgress(0);
      setElapsedSeconds(0);
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setStatusMessage(
          'Microphone permission was denied. Allow access in your browser or upload an audio clip.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setStatusMessage('No microphone was found on this device. Upload an audio clip instead.');
      } else {
        setStatusMessage('Could not access the microphone. Check your audio device and try again.');
      }
    }
  }, [analyzeBlob, settings.captureDurationSec, settings.selectedDeviceId, stopAudioPipeline]);

  const stopAndAnalyze = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const cancelListening = useCallback(() => {
    cancelledRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopAudioPipeline();
      setPhase('idle');
      setProgress(0);
      setElapsedSeconds(0);
    }
  }, [stopAudioPipeline]);

  const handleOrbPress = useCallback(() => {
    if (phase === 'listening') {
      stopAndAnalyze();
    } else if (phase !== 'analyzing') {
      void startListening();
    }
  }, [phase, startListening, stopAndAnalyze]);

  const handleUploadFile = useCallback(
    (file: File) => {
      if (file.size > 10 * 1024 * 1024) {
        setPhase('error');
        setStatusMessage('Please select an audio file smaller than 10 MB.');
        return;
      }
      cancelledRef.current = false;
      setSelectedTrack(null);
      void analyzeBlob(file, file.type || 'audio/mpeg');
    },
    [analyzeBlob]
  );

  const handleUpdateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleDeleteHistoryItem = useCallback((id: string) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveHistory(next);
      return next;
    });
  }, []);

  const handleClearHistory = useCallback(() => {
    setHistory([]);
    saveHistory([]);
  }, []);

  const handleSelectSearchResult = useCallback(
    (track: TrackRecord) => {
      const fresh: TrackRecord = { ...track, identifiedAt: new Date().toISOString() };
      addTrackToHistory(fresh);
      setSelectedTrack(fresh);
      setResultOrigin('home');
      setPhase('matched');
    },
    [addTrackToHistory]
  );

  const handleTabSelect = useCallback((tab: AppTab) => {
    setActiveTab(tab);
    if (tab !== 'home') {
      setSelectedTrack(null);
    } else {
      setSelectedTrack(null);
    }
  }, []);

  useEffect(() => {
    if (settings.autoListenOnOpen && !autoListenFiredRef.current && phase === 'idle' && activeTab === 'home') {
      autoListenFiredRef.current = true;
      void startListening();
    }
  }, [settings.autoListenOnOpen, phase, activeTab, startListening]);

  const isViewingResult = selectedTrack !== null;

  return (
    <div
      className={`min-h-screen bg-[#050505] text-white flex flex-col ${
        settings.reducedMotion ? 'reduced-motion' : ''
      }`}
    >
      <TopBar
        onOpenSettings={() => {
          setSelectedTrack(null);
          setActiveTab('settings');
        }}
        onGoHome={() => {
          setSelectedTrack(null);
          setActiveTab('home');
        }}
        showBack={isViewingResult}
        onBack={() => {
          setSelectedTrack(null);
          setActiveTab(resultOrigin);
          if (resultOrigin === 'home') {
            setPhase('idle');
          }
        }}
        title={isViewingResult ? 'Track details' : undefined}
      />

      <main className="flex-1 w-full pb-16">
        {isViewingResult && selectedTrack ? (
          <ResultView
            track={selectedTrack}
            autoplayPreview={settings.autoplayPreview}
            monochromeCovers={settings.monochromeCovers}
            onIdentifyAnother={() => {
              setSelectedTrack(null);
              setActiveTab('home');
              setPhase('idle');
              void startListening();
            }}
          />
        ) : activeTab === 'home' ? (
          <HomeView
            phase={phase}
            progress={progress}
            elapsedSeconds={elapsedSeconds}
            captureDurationSec={settings.captureDurationSec}
            audioLevels={audioLevels}
            statusMessage={statusMessage}
            reducedMotion={settings.reducedMotion}
            monochromeCovers={settings.monochromeCovers}
            onOrbPress={handleOrbPress}
            onCancel={cancelListening}
            onUploadFile={handleUploadFile}
            onSelectSearchResult={handleSelectSearchResult}
          />
        ) : activeTab === 'history' ? (
          <HistoryView
            items={history}
            monochromeCovers={settings.monochromeCovers}
            onSelectTrack={(track) => {
              setSelectedTrack(track);
              setResultOrigin('history');
            }}
            onDeleteTrack={handleDeleteHistoryItem}
            onClearAll={handleClearHistory}
            onStartListening={() => {
              setSelectedTrack(null);
              setActiveTab('home');
              setPhase('idle');
              void startListening();
            }}
          />
        ) : (
          <SettingsView
            settings={settings}
            historyCount={history.length}
            onChange={handleUpdateSettings}
            onClearHistory={handleClearHistory}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelect={handleTabSelect}
        historyCount={history.length}
      />
    </div>
  );
}
