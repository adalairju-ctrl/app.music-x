import { useMemo } from 'react';
import type { RecognitionPhase } from '../types';

interface RecognitionOrbProps {
  phase: RecognitionPhase;
  progress: number;
  audioLevels: number[];
  onPress: () => void;
  reducedMotion?: boolean;
}

const SIZE = 320;
const CENTER = SIZE / 2;
const OUTER_RING_RADIUS = 134;
const PROGRESS_RADIUS = 120;
const CIRCUMFERENCE = 2 * Math.PI * PROGRESS_RADIUS;
const TICK_COUNT = 60;

export function RecognitionOrb({
  phase,
  progress,
  audioLevels,
  onPress,
  reducedMotion = false,
}: RecognitionOrbProps) {
  const isListening = phase === 'listening';
  const isAnalyzing = phase === 'analyzing';
  const isActive = isListening || isAnalyzing;

  const clampedProgress = Math.max(0, Math.min(1, progress));
  const strokeDashoffset = isListening
    ? CIRCUMFERENCE * (1 - clampedProgress)
    : isAnalyzing
    ? CIRCUMFERENCE * 0.72
    : CIRCUMFERENCE * 0.999;

  // Radial precision tick geometry
  const ticks = useMemo(() => {
    return Array.from({ length: TICK_COUNT }, (_, i) => {
      const angleDeg = (i / TICK_COUNT) * 360 - 90;
      const angleRad = (angleDeg * Math.PI) / 180;
      const isMajor = i % 5 === 0;
      const levelIndex = i % Math.max(1, audioLevels.length);
      const level = audioLevels[levelIndex] ?? 0;

      const innerR = OUTER_RING_RADIUS + 4;
      const baseLen = isMajor ? 8 : 4;
      const dynamicLen = isListening ? level * 14 : isAnalyzing ? 3 : 0;
      const outerR = innerR + baseLen + dynamicLen;

      return {
        index: i,
        x1: CENTER + innerR * Math.cos(angleRad),
        y1: CENTER + innerR * Math.sin(angleRad),
        x2: CENTER + outerR * Math.cos(angleRad),
        y2: CENTER + outerR * Math.sin(angleRad),
        isMajor,
        level,
      };
    });
  }, [audioLevels, isListening, isAnalyzing]);

  // Inside button waveform bars (7 symmetric bars)
  const waveMultipliers = [0.42, 0.7, 0.95, 1.0, 0.88, 0.64, 0.38];
  const insideBarLevels = waveMultipliers.map((mult, idx) => {
    if (isListening) {
      const sample = audioLevels[idx * 3] ?? audioLevels[idx] ?? 0.2;
      return Math.max(0.24, Math.min(1, 0.22 + sample * mult * 0.95));
    }
    if (isAnalyzing) {
      return 0.45 + (idx % 2 === 0 ? 0.3 : 0.1);
    }
    return mult * 0.78;
  });

  const averageEnergy = isListening
    ? Math.min(1, audioLevels.reduce((acc, v) => acc + v, 0) / Math.max(1, audioLevels.length))
    : 0;

  return (
    <div className="relative flex items-center justify-center w-[290px] h-[290px] sm:w-[320px] sm:h-[320px] select-none">
      {/* Subtle monochrome white ambient glow layers */}
      <div
        aria-hidden="true"
        className={`absolute rounded-full pointer-events-none transition-opacity duration-500 ${
          isActive
            ? reducedMotion
              ? 'opacity-20'
              : 'animate-amoled-halo'
            : 'opacity-[0.06]'
        }`}
        style={{
          width: 268,
          height: 268,
          background:
            'radial-gradient(circle, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.06) 44%, rgba(5,5,5,0) 74%)',
          transform: isListening ? `scale(${1 + averageEnergy * 0.16})` : undefined,
        }}
      />

      {isListening && !reducedMotion && (
        <div
          aria-hidden="true"
          className="absolute rounded-full border border-white/20 animate-amoled-pulse pointer-events-none"
          style={{ width: 244, height: 244 }}
        />
      )}

      {/* Concentric precision ring & radial frequency ticks */}
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
        aria-hidden="true"
      >
        {/* Subtle outer hairline */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={OUTER_RING_RADIUS + 2}
          fill="none"
          stroke="#202020"
          strokeWidth="1"
          strokeOpacity="0.85"
        />

        {/* Radial frequency ticks */}
        <g>
          {ticks.map((t) => (
            <line
              key={t.index}
              x1={t.x1}
              y1={t.y1}
              x2={t.x2}
              y2={t.y2}
              stroke="#FFFFFF"
              strokeWidth={t.isMajor ? 1.3 : 1}
              strokeLinecap="round"
              strokeOpacity={
                isListening
                  ? Math.min(0.95, (t.isMajor ? 0.35 : 0.16) + t.level * 0.72)
                  : isAnalyzing
                  ? t.isMajor
                    ? 0.42
                    : 0.16
                  : t.isMajor
                  ? 0.24
                  : 0.1
              }
              className="transition-[stroke-opacity] duration-75"
            />
          ))}
        </g>

        {/* Inner dashed calibration circle */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={PROGRESS_RADIUS - 14}
          fill="none"
          stroke="#202020"
          strokeWidth="1"
          strokeDasharray="2 7"
          style={{ transformOrigin: `${CENTER}px ${CENTER}px` }}
          className={isActive && !reducedMotion ? 'animate-amoled-spin-reverse' : ''}
        />

        {/* Progress base ring */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={PROGRESS_RADIUS}
          fill="none"
          stroke="#202020"
          strokeWidth="2"
        />

        {/* Subtle luminous white arc */}
        <g
          style={{ transformOrigin: `${CENTER}px ${CENTER}px` }}
          className={isAnalyzing && !reducedMotion ? 'animate-amoled-spin-fast' : ''}
        >
          <circle
            cx={CENTER}
            cy={CENTER}
            r={PROGRESS_RADIUS}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth={isActive ? 2.5 : 1.75}
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={isActive ? strokeDashoffset : 0}
            strokeOpacity={isActive ? 0.96 : 0.22}
            transform={`rotate(-90 ${CENTER} ${CENTER})`}
            className="transition-[stroke-dashoffset,stroke-opacity] duration-150 ease-out"
          />
        </g>

        {/* Subtle ambient slow-drifting highlight arc when idle */}
        {!isActive && (
          <g
            style={{ transformOrigin: `${CENTER}px ${CENTER}px` }}
            className={!reducedMotion ? 'animate-amoled-spin-slow' : ''}
          >
            <circle
              cx={CENTER}
              cy={CENTER}
              r={PROGRESS_RADIUS}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray={`${CIRCUMFERENCE * 0.16} ${CIRCUMFERENCE * 0.84}`}
              strokeOpacity="0.65"
            />
          </g>
        )}
      </svg>

      {/* Main interactive circular button */}
      <button
        type="button"
        onClick={onPress}
        aria-label={
          isListening
            ? 'Stop listening and analyze audio'
            : isAnalyzing
            ? 'Analyzing audio'
            : 'Identify music'
        }
        aria-busy={isAnalyzing}
        className={`relative z-10 w-[166px] h-[166px] sm:w-[178px] sm:h-[178px] rounded-full flex flex-col items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-[#050505] transition-transform duration-200 active:scale-[0.96] ${
          isActive
            ? 'bg-[#111111] border border-white/40 shadow-[0_0_48px_rgba(255,255,255,0.1)]'
            : 'bg-[#0C0C0C] border border-[#262626] hover:border-white/45 hover:bg-[#111111] shadow-[0_0_32px_rgba(255,255,255,0.04)]'
        }`}
      >
        {/* Minimalist inner glass hairline */}
        <span
          aria-hidden="true"
          className="absolute inset-2.5 rounded-full border border-white/[0.06] pointer-events-none"
        />

        {/* Minimalist sound wave icon inside the button */}
        <div
          className="flex items-center justify-center gap-[5px] h-14"
          aria-hidden="true"
        >
          {insideBarLevels.map((level, idx) => (
            <span
              key={idx}
              className="w-[2.5px] rounded-full bg-white origin-center transition-transform duration-100 ease-out"
              style={{
                height: 46,
                transform: `scaleY(${level})`,
                opacity: isActive ? 0.96 : 0.88,
                animation:
                  isAnalyzing && !reducedMotion
                    ? `amoled-bar-analyze 1.05s cubic-bezier(0.16, 1, 0.3, 1) ${idx * 0.08}s infinite`
                    : !isActive && !reducedMotion
                    ? `amoled-bar-idle 2.8s cubic-bezier(0.16, 1, 0.3, 1) ${idx * 0.14}s infinite`
                    : undefined,
              }}
            />
          ))}
        </div>
      </button>
    </div>
  );
}
