import React from 'react';
import { Cpu, ShieldAlert } from 'lucide-react';
import { ProcessingStrategy } from '../types/rescue';

export const EthicalAiBanner: React.FC = () => (
  <aside
    aria-label="Ethical AI and human oversight notice"
    className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-xs text-amber-100"
  >
    <div className="flex items-start gap-2.5">
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
      <div>
        <p className="font-semibold text-amber-200">Ethical AI &amp; Human Oversight Policy</p>
        <p className="mt-0.5 text-amber-100/90">
          AI-assisted recommendations are evidence-based estimates. A trained human operator must
          approve critical actions. Demo mission uses synthetic non-PII data only.
        </p>
      </div>
    </div>
  </aside>
);

export const ProcessingStrategyCard: React.FC<{ strategy: ProcessingStrategy }> = ({ strategy }) => (
  <section
    aria-label="Processing strategy and efficiency summary"
    className="rounded-lg border border-command-border bg-command-panel p-4 text-xs text-slate-300"
  >
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2 font-semibold text-sky-300">
        <Cpu className="h-4 w-4" aria-hidden="true" />
        <span>Processing Strategy (Cost &amp; Latency Guardrails)</span>
      </div>
      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-200">
        Cache: {strategy.cache_hit ? 'HIT' : 'COLD'} ({strategy.cache_key})
      </span>
    </div>
    <p className="mt-2 leading-relaxed text-slate-300">{strategy.explanation}</p>
    <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
      <div className="rounded bg-command-elevated px-2.5 py-1.5">
        <dt className="text-[11px] text-slate-400">Sampling Stride</dt>
        <dd className="font-mono text-sm font-semibold text-slate-100">
          1 / {strategy.frame_sample_stride} frames
        </dd>
      </div>
      <div className="rounded bg-command-elevated px-2.5 py-1.5">
        <dt className="text-[11px] text-slate-400">Frames Analyzed</dt>
        <dd className="font-mono text-sm font-semibold text-slate-100">
          {strategy.sampled_frames_analyzed} / {strategy.total_video_frames}
        </dd>
      </div>
      <div className="rounded bg-command-elevated px-2.5 py-1.5">
        <dt className="text-[11px] text-slate-400">Gemini Calls</dt>
        <dd className="font-mono text-sm font-semibold text-emerald-300">
          {strategy.gemini_calls_per_mission} / mission
        </dd>
      </div>
      <div className="rounded bg-command-elevated px-2.5 py-1.5">
        <dt className="text-[11px] text-slate-400">Lazy Modules</dt>
        <dd className="font-mono text-sm font-semibold text-sky-300">Map + Video</dd>
      </div>
    </dl>
  </section>
);
