import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, EyeOff, Film, Pause, Play } from 'lucide-react';
import { Detection, ProcessingStrategy, SampledFrame } from '../types/rescue';
import { getSeverityFromScore } from './SeverityBadge';

interface AnnotatedFramePreviewProps {
  frames: SampledFrame[];
  detections: Detection[];
  selectedDetectionId: string | null;
  onSelectDetection: (id: string) => void;
  publicView: boolean;
  reducedMotion: boolean;
  strategy: ProcessingStrategy;
}

const BOX_STROKE: Record<string, string> = {
  critical: '#ef4444',
  high: '#f97316',
  warning: '#eab308',
  safe: '#22c55e',
};

export const AnnotatedFramePreview: React.FC<AnnotatedFramePreviewProps> = ({
  frames,
  detections,
  selectedDetectionId,
  onSelectDetection,
  publicView,
  reducedMotion,
  strategy,
}) => {
  const [framePos, setFramePos] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const safeFrames = frames.length > 0 ? frames : [];
  const activeFrame = safeFrames[Math.min(framePos, Math.max(0, safeFrames.length - 1))];

  useEffect(() => {
    if (!isPlaying || reducedMotion || safeFrames.length <= 1) return;
    const timer = window.setInterval(() => {
      setFramePos((prev) => (prev + 1) % safeFrames.length);
    }, 2200);
    return () => window.clearInterval(timer);
  }, [isPlaying, reducedMotion, safeFrames.length]);

  if (!activeFrame) {
    return (
      <div className="rounded-xl border border-command-border bg-command-panel p-4 text-xs text-slate-400">
        No sampled frames available for this mission.
      </div>
    );
  }

  const frameDetections = detections.filter(
    (d) => activeFrame.detection_ids.includes(d.id) || d.frame_index === activeFrame.frame_index,
  );
  const visibleDetections = frameDetections.length > 0 ? frameDetections : detections.slice(0, 2);

  return (
    <section
      aria-label="Annotated UAV video and image frame timeline preview"
      className="rounded-xl border border-command-border bg-command-panel p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <Film className="h-4 w-4 text-sky-300" aria-hidden="true" />
          <h2 className="text-sm font-bold text-white">
            Annotated UAV Video / Frame Analytics
          </h2>
          <span className="rounded border border-sky-500/40 bg-sky-950/60 px-2 py-0.5 font-mono text-[11px] text-sky-200">
            Sampled 1/{strategy.frame_sample_stride} frames
          </span>
        </div>

        <div className="flex items-center gap-2">
          {publicView && (
            <span className="inline-flex items-center gap-1 rounded border border-emerald-500/50 bg-emerald-950/60 px-2 py-0.5 text-[11px] text-emerald-200">
              <EyeOff className="h-3 w-3" aria-hidden="true" />
              Person Regions Privacy-Blurred
            </span>
          )}
          <span className="font-mono text-xs text-slate-300">
            Frame {activeFrame.frame_index} &bull; {activeFrame.timestamp}
          </span>
        </div>
      </div>

      {/* Annotated Aerial Telemetry SVG Frame (800x450 logical coordinate system) */}
      <div className="relative overflow-hidden rounded-lg border border-command-border bg-[#071120]">
        <svg
          viewBox="0 0 800 450"
          className="h-56 w-full object-cover sm:h-72"
          role="img"
          aria-label={`Annotated aerial UAV frame ${activeFrame.frame_index}: ${activeFrame.caption}`}
        >
          <defs>
            <linearGradient id="floodWaterGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0e3a5c" />
              <stop offset="55%" stopColor="#124e73" />
              <stop offset="100%" stopColor="#0a2740" />
            </linearGradient>
            <filter id="privacyBlur">
              <feGaussianBlur stdDeviation="8" />
            </filter>
          </defs>

          {/* Synthetic aerial terrain + floodwater backdrop */}
          <rect width="800" height="450" fill="#182737" />
          <path
            d="M0 190 Q180 140 370 200 T800 175 L800 450 L0 450 Z"
            fill="url(#floodWaterGrad)"
            opacity="0.9"
          />
          {/* Roadway & Canal Causeway */}
          <path d="M20 355 L780 285" stroke="#334155" strokeWidth="26" />
          <path d="M20 355 L780 285" stroke="#475569" strokeWidth="2" strokeDasharray="10 8" />
          {/* Rooftops & Industrial Structures */}
          <rect x="95" y="75" width="145" height="90" rx="4" fill="#2c3e55" stroke="#475569" />
          <rect x="315" y="65" width="210" height="145" rx="4" fill="#334155" stroke="#64748b" />
          <rect x="565" y="90" width="175" height="125" rx="4" fill="#28384d" stroke="#475569" />

          {/* Telemetry HUD Grid */}
          <g stroke="#38bdf8" strokeOpacity="0.14" strokeWidth="1">
            <line x1="200" y1="0" x2="200" y2="450" />
            <line x1="400" y1="0" x2="400" y2="450" />
            <line x1="600" y1="0" x2="600" y2="450" />
            <line x1="0" y1="150" x2="800" y2="150" />
            <line x1="0" y1="300" x2="800" y2="300" />
          </g>

          {/* Detection Bounding Boxes */}
          {visibleDetections.map((det) => {
            const [x1, y1, x2, y2] = det.bounding_box;
            const w = Math.max(24, x2 - x1);
            const h = Math.max(24, y2 - y1);
            const sev = getSeverityFromScore(det.priority_score);
            const stroke = BOX_STROKE[sev] ?? '#38bdf8';
            const isSelected = det.id === selectedDetectionId;
            const shouldBlur = publicView && det.privacy_sensitive;

            return (
              <g
                key={det.id}
                onClick={() => onSelectDetection(det.id)}
                style={{ cursor: 'pointer' }}
              >
                {shouldBlur && (
                  <rect
                    x={x1 + 4}
                    y={y1 + 4}
                    width={Math.max(16, w - 8)}
                    height={Math.max(16, h - 8)}
                    fill="#94a3b8"
                    opacity="0.7"
                    filter="url(#privacyBlur)"
                  />
                )}
                <rect
                  x={x1}
                  y={y1}
                  width={w}
                  height={h}
                  fill={stroke}
                  fillOpacity={isSelected ? 0.18 : 0.08}
                  stroke={isSelected ? '#ffffff' : stroke}
                  strokeWidth={isSelected ? 3.5 : 2.5}
                />
                <rect x={x1} y={Math.max(0, y1 - 22)} width={Math.min(260, w + 80)} height={20} fill="#060c18" opacity="0.9" />
                <text
                  x={x1 + 5}
                  y={Math.max(14, y1 - 7)}
                  fill="#f8fafc"
                  fontSize="11"
                  fontFamily="monospace"
                  fontWeight="700"
                >
                  {`${det.object_class.toUpperCase()} ${Math.round(det.confidence * 100)}% P:${det.priority_score}`}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Caption & Timeline Scrubber Controls */}
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-200">{activeFrame.caption}</p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFramePos((p) => (p - 1 + safeFrames.length) % safeFrames.length)}
            aria-label="Previous sampled frame"
            className="rounded border border-command-border bg-command-elevated p-1.5 text-slate-200 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            disabled={reducedMotion}
            aria-label={
              reducedMotion
                ? 'Playback disabled when reduced motion is active'
                : isPlaying
                  ? 'Pause timeline playback'
                  : 'Play sampled frames'
            }
            className="inline-flex items-center gap-1 rounded border border-command-border bg-command-elevated px-2.5 py-1.5 text-xs font-medium text-slate-100 disabled:opacity-50"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <input
            type="range"
            min={0}
            max={Math.max(0, safeFrames.length - 1)}
            value={framePos}
            onChange={(e) => {
              setIsPlaying(false);
              setFramePos(Number(e.target.value));
            }}
            aria-label="Sampled UAV frame timeline slider"
            className="w-28 accent-sky-400 sm:w-36"
          />

          <button
            type="button"
            onClick={() => setFramePos((p) => (p + 1) % safeFrames.length)}
            aria-label="Next sampled frame"
            className="rounded border border-command-border bg-command-elevated p-1.5 text-slate-200 hover:text-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
};

export default AnnotatedFramePreview;
