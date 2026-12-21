import { useEffect, useState } from 'react';
import type { AppSettings } from '../types';

interface SettingsViewProps {
  settings: AppSettings;
  historyCount: number;
  onChange: (next: Partial<AppSettings>) => void;
  onClearHistory: () => void;
}

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

function ToggleRow({ label, description, checked, onToggle }: ToggleRowProps) {
  return (
    <div className="px-4 sm:px-5 py-4 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-white">{label}</p>
        <p className="mt-0.5 text-xs text-[#858585] leading-relaxed">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={onToggle}
        className={`relative w-11 h-6 rounded-full border transition-colors duration-200 cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
          checked
            ? 'bg-white border-white'
            : 'bg-[#0A0A0A] border-[#303030]'
        }`}
      >
        <span
          aria-hidden="true"
          className={`block w-4 h-4 rounded-full transition-transform duration-200 ${
            checked
              ? 'bg-[#050505] translate-x-[22px]'
              : 'bg-[#858585] translate-x-[3px]'
          }`}
        />
      </button>
    </div>
  );
}

const DURATION_OPTIONS: Array<6 | 10 | 15> = [6, 10, 15];

export function SettingsView({
  settings,
  historyCount,
  onChange,
  onClearHistory,
}: SettingsViewProps) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((list) => {
        setDevices(list.filter((d) => d.kind === 'audioinput'));
      })
      .catch(() => {
        setDevices([]);
      });
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-3 pb-24 animate-amoled-fade-up">
      <div className="pb-5 border-b border-[#202020]">
        <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-white">
          Settings
        </h1>
        <p className="mt-1 text-xs text-[#858585]">
          Audio capture, display preferences, and local library
        </p>
      </div>

      <div className="mt-7 flex flex-col gap-7">
        {/* Audio Recognition */}
        <section>
          <h2 className="text-xs font-medium text-[#858585] mb-3 px-1">Audio recognition</h2>
          <div className="rounded-2xl bg-[#111111] border border-[#202020] divide-y divide-[#202020]">
            <div className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-white">Listen duration</p>
                <p className="mt-0.5 text-xs text-[#858585]">
                  Length of the audio clip sampled during recognition
                </p>
              </div>
              <div className="inline-flex items-center p-1 rounded-xl bg-[#0A0A0A] border border-[#202020] self-start sm:self-auto">
                {DURATION_OPTIONS.map((sec) => {
                  const active = settings.captureDurationSec === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => onChange({ captureDurationSec: sec })}
                      className={`min-w-[48px] h-8 px-3 rounded-lg font-mono-tabular text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white text-[#050505]'
                          : 'text-[#858585] hover:text-white'
                      }`}
                    >
                      {sec}s
                    </button>
                  );
                })}
              </div>
            </div>

            {devices.length > 0 && (
              <div className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-white">Input microphone</p>
                  <p className="mt-0.5 text-xs text-[#858585]">
                    Choose which microphone captures ambient audio
                  </p>
                </div>
                <select
                  value={settings.selectedDeviceId}
                  onChange={(e) => onChange({ selectedDeviceId: e.target.value })}
                  aria-label="Input microphone"
                  className="h-10 max-w-full sm:max-w-[240px] px-3 rounded-xl bg-[#0A0A0A] border border-[#202020] text-xs text-white focus:outline-none focus:border-white/40 cursor-pointer"
                >
                  <option value="">System default</option>
                  {devices.map((device, index) => (
                    <option key={device.deviceId || index} value={device.deviceId}>
                      {device.label || `Microphone ${index + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <ToggleRow
              label="Auto-listen on open"
              description="Start capturing audio automatically when opening the home screen"
              checked={settings.autoListenOnOpen}
              onToggle={() => onChange({ autoListenOnOpen: !settings.autoListenOnOpen })}
            />
          </div>
        </section>

        {/* Playback & Display */}
        <section>
          <h2 className="text-xs font-medium text-[#858585] mb-3 px-1">Playback and display</h2>
          <div className="rounded-2xl bg-[#111111] border border-[#202020] divide-y divide-[#202020]">
            <ToggleRow
              label="Autoplay preview"
              description="Play the 30-second song preview immediately after a match"
              checked={settings.autoplayPreview}
              onToggle={() => onChange({ autoplayPreview: !settings.autoplayPreview })}
            />
            <ToggleRow
              label="Monochrome album covers"
              description="Display album artwork in grayscale to match the dark AMOLED theme"
              checked={settings.monochromeCovers}
              onToggle={() => onChange({ monochromeCovers: !settings.monochromeCovers })}
            />
            <ToggleRow
              label="Reduce motion"
              description="Minimize pulsing rings, spinning arcs, and frequency bar motion"
              checked={settings.reducedMotion}
              onToggle={() => onChange({ reducedMotion: !settings.reducedMotion })}
            />
          </div>
        </section>

        {/* Local Data */}
        <section>
          <h2 className="text-xs font-medium text-[#858585] mb-3 px-1">Library</h2>
          <div className="rounded-2xl bg-[#111111] border border-[#202020] divide-y divide-[#202020]">
            <div className="px-4 sm:px-5 py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">Saved identifications</p>
                <p className="mt-0.5 text-xs text-[#858585]">Stored locally on this device</p>
              </div>
              <span className="font-mono-tabular text-sm text-white">{historyCount}</span>
            </div>

            <div className="px-4 sm:px-5 py-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-white">Clear history</p>
                <p className="mt-0.5 text-xs text-[#858585]">
                  Permanently remove all saved songs from this browser
                </p>
              </div>
              {confirmClear ? (
                <div className="flex items-center gap-2 shrink-0">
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
                      onClearHistory();
                      setConfirmClear(false);
                    }}
                    className="min-h-[36px] px-3 rounded-full bg-white text-[#050505] text-xs font-medium hover:bg-white/90 transition-colors cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={historyCount === 0}
                  onClick={() => setConfirmClear(true)}
                  className="min-h-[36px] px-4 rounded-full border border-[#262626] bg-[#0A0A0A] text-xs font-medium text-white hover:border-white/40 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Quiet About footer section */}
        <section>
          <div className="rounded-2xl bg-[#0A0A0A] border border-[#202020] px-4 sm:px-5 py-4 flex flex-col gap-1">
            <p className="font-display text-sm font-medium text-white">Searche Music X</p>
            <p className="text-xs text-[#858585] leading-relaxed">
              Audio clips are sampled strictly while listening and are not retained after matching.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
