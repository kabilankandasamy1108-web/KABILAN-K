import React, { useState } from 'react';
import { AlertTriangle, Columns, Layers, SlidersHorizontal } from 'lucide-react';
import { BeforeAfterComparison } from '../types/rescue';

interface MultiTemporalComparisonProps {
  comparison: BeforeAfterComparison;
}

const BeforeSceneSvg: React.FC = () => (
  <svg
    viewBox="0 0 800 420"
    className="h-full w-full"
    role="img"
    aria-label="Baseline dry-season aerial imagery before flood event"
  >
    <rect width="800" height="420" fill="#1e3528" />
    {/* Normal river channel */}
    <path d="M0 300 Q220 265 440 295 T800 280 L800 345 Q520 355 320 330 T0 340 Z" fill="#164e63" />
    {/* Dry road network */}
    <path d="M20 250 L780 220" stroke="#475569" strokeWidth="22" />
    <path d="M20 250 L780 220" stroke="#94a3b8" strokeWidth="2" strokeDasharray="10 8" />
    <path d="M350 20 L390 400" stroke="#475569" strokeWidth="18" />
    {/* Intact buildings */}
    <rect x="120" y="120" width="130" height="75" rx="4" fill="#334155" stroke="#64748b" />
    <rect x="330" y="75" width="160" height="90" rx="4" fill="#3b4c63" stroke="#94a3b8" />
    <rect x="545" y="100" width="165" height="95" rx="4" fill="#334155" stroke="#64748b" />
    <rect x="130" y="270" width="140" height="65" rx="4" fill="#2d3c4f" stroke="#64748b" />
    <text x="20" y="34" fill="#a7f3d0" fontSize="14" fontFamily="monospace" fontWeight="700">
      BEFORE: BASELINE DRY CAPTURE
    </text>
  </svg>
);

const AfterSceneSvg: React.FC<{ showHighlights: boolean; comparison: BeforeAfterComparison }> = ({
  showHighlights,
  comparison,
}) => (
  <svg
    viewBox="0 0 800 420"
    className="h-full w-full"
    role="img"
    aria-label="Post-flood aerial imagery with highlighted newly affected and damaged regions"
  >
    <rect width="800" height="420" fill="#182737" />
    {/* Expanded flood inundation plume */}
    <path
      d="M0 165 Q190 120 400 185 T800 155 L800 420 L0 420 Z"
      fill="#0e486d"
      opacity="0.92"
    />
    {/* Submerged roadways */}
    <path d="M20 250 L780 220" stroke="#1e3a5f" strokeWidth="22" opacity="0.7" />
    <path d="M350 20 L390 400" stroke="#334155" strokeWidth="18" opacity="0.65" />
    {/* Damaged / inundated structures */}
    <rect x="120" y="120" width="130" height="75" rx="4" fill="#253447" stroke="#f97316" strokeWidth="2" />
    <rect x="330" y="75" width="160" height="90" rx="4" fill="#29384a" stroke="#ef4444" strokeWidth="2.5" />
    <line x1="340" y1="85" x2="420" y2="150" stroke="#ef4444" strokeWidth="3" />
    <rect x="545" y="100" width="165" height="95" rx="4" fill="#28384d" stroke="#eab308" strokeWidth="2" />

    {showHighlights &&
      comparison.regions.map((reg) => {
        const [xPct, yPct, wPct, hPct] = reg.bbox_percent;
        const x = (xPct / 100) * 800;
        const y = (yPct / 100) * 420;
        const w = (wPct / 100) * 800;
        const h = (hPct / 100) * 420;
        const stroke =
          reg.damage_type === 'new_inundation'
            ? '#ef4444'
            : reg.damage_type === 'structural_roof_damage'
              ? '#f97316'
              : '#eab308';
        return (
          <g key={reg.id}>
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              fill={stroke}
              fillOpacity="0.22"
              stroke={stroke}
              strokeWidth="2.5"
              strokeDasharray="6 4"
            />
            <rect x={x} y={Math.max(0, y - 20)} width={Math.min(310, w + 40)} height="18" fill="#060c18" opacity="0.9" />
            <text x={x + 5} y={Math.max(13, y - 6)} fill="#f8fafc" fontSize="11" fontFamily="monospace">
              {reg.label}
            </text>
          </g>
        );
      })}

    <text x="20" y="34" fill="#fca5a5" fontSize="14" fontFamily="monospace" fontWeight="700">
      AFTER: POST-FLOOD CAPTURE (CHANGE OVERLAY)
    </text>
  </svg>
);

export const MultiTemporalComparison: React.FC<MultiTemporalComparisonProps> = ({ comparison }) => {
  const [mode, setMode] = useState<'slider' | 'side_by_side'>('slider');
  const [sliderPercent, setSliderPercent] = useState(52);
  const [showHighlights, setShowHighlights] = useState(true);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">
            Multi-Temporal Before / After Damage Comparison
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Baseline ({comparison.before_timestamp}) vs. Post-Flood ({comparison.after_timestamp})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('slider')}
            aria-pressed={mode === 'slider'}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold ${
              mode === 'slider'
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-command-border bg-command-panel text-slate-300'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Draggable Slider</span>
          </button>

          <button
            type="button"
            onClick={() => setMode('side_by_side')}
            aria-pressed={mode === 'side_by_side'}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold ${
              mode === 'side_by_side'
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-command-border bg-command-panel text-slate-300'
            }`}
          >
            <Columns className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Side-by-Side</span>
          </button>

          <button
            type="button"
            onClick={() => setShowHighlights((v) => !v)}
            aria-pressed={showHighlights}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold ${
              showHighlights
                ? 'border-amber-400/60 bg-amber-950/60 text-amber-200'
                : 'border-command-border bg-command-panel text-slate-300'
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showHighlights ? 'Damage Overlays: ON' : 'Damage Overlays: OFF'}</span>
          </button>
        </div>
      </header>

      {/* Summary Metrics */}
      <section aria-label="Change detection summary" className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-command-border bg-command-panel p-4">
          <p className="text-xs text-slate-400">Estimated Changed / Flooded Area</p>
          <p className="mt-1 font-mono text-2xl font-bold text-sky-300">
            {comparison.changed_area_sq_km} sq km
          </p>
        </div>
        <div className="rounded-xl border border-command-border bg-command-panel p-4">
          <p className="text-xs text-slate-400">Damaged Buildings (Estimate)</p>
          <p className="mt-1 font-mono text-2xl font-bold text-orange-300">
            {comparison.damaged_buildings_estimate}
          </p>
        </div>
        <div className="rounded-xl border border-command-border bg-command-panel p-4">
          <p className="text-xs text-slate-400">Impacted Road Segments</p>
          <p className="mt-1 font-mono text-2xl font-bold text-red-300">
            {comparison.impacted_road_segments}
          </p>
        </div>
      </section>

      {/* Comparison Canvas */}
      {mode === 'slider' ? (
        <section
          aria-label="Interactive before and after comparison slider"
          className="space-y-3 rounded-xl border border-command-border bg-command-panel p-4"
        >
          <div className="relative aspect-[16/9] max-h-[460px] w-full overflow-hidden rounded-lg border border-command-border bg-[#071120]">
            <div className="absolute inset-0">
              <AfterSceneSvg showHighlights={showHighlights} comparison={comparison} />
            </div>
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - sliderPercent}% 0 0)` }}
            >
              <BeforeSceneSvg />
            </div>
            <div
              aria-hidden="true"
              className="absolute inset-y-0 w-0.5 bg-sky-400 shadow-[0_0_10px_#38bdf8]"
              style={{ left: `${sliderPercent}%` }}
            />
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="before-after-range" className="text-xs font-medium text-slate-200">
              Compare Split ({sliderPercent}% Before / {100 - sliderPercent}% After):
            </label>
            <input
              id="before-after-range"
              type="range"
              min={0}
              max={100}
              value={sliderPercent}
              onChange={(e) => setSliderPercent(Number(e.target.value))}
              className="flex-1 accent-sky-400"
            />
          </div>
        </section>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="overflow-hidden rounded-xl border border-command-border bg-command-panel p-3">
            <BeforeSceneSvg />
          </div>
          <div className="overflow-hidden rounded-xl border border-command-border bg-command-panel p-3">
            <AfterSceneSvg showHighlights={showHighlights} comparison={comparison} />
          </div>
        </div>
      )}

      {/* Highlighted Damage Regions List */}
      <section aria-label="Detected change regions" className="rounded-xl border border-command-border bg-command-panel p-4">
        <h2 className="text-sm font-bold text-white">
          Newly Affected / Possible Flood Damage Regions
        </h2>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {comparison.regions.map((r) => (
            <article key={r.id} className="rounded-lg border border-command-border bg-command-elevated p-3 text-xs">
              <p className="font-bold text-white">{r.label}</p>
              <p className="mt-1 font-mono text-[11px] text-sky-300">
                Type: {r.damage_type.replace(/_/g, ' ')} | Conf: {Math.round(r.confidence * 100)}%
              </p>
              <p className="mt-1 text-slate-300">Estimated footprint: {r.area_hectares} hectares</p>
            </article>
          ))}
        </div>
      </section>

      <aside
        role="note"
        className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-950/30 p-4 text-xs text-amber-100"
      >
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
        <p>{comparison.disclaimer}</p>
      </aside>
    </div>
  );
};
