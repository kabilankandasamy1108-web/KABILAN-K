import React from 'react';
import {
  ArrowRight,
  Bot,
  Compass,
  FileUp,
  Layers,
  Map as MapIcon,
  Play,
  Radar,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AppView, PublicConfig } from '../types/rescue';
import { EthicalAiBanner } from './EthicalAiBanner';

interface LandingViewProps {
  config: PublicConfig;
  onLaunchDemo: () => void;
  onNavigate: (view: AppView) => void;
}

const FLOW_STEPS = [
  { step: '1. Upload', detail: 'UAV video, post/before imagery & GPS CSV' },
  { step: '2. Detect', detail: 'Sampled YOLO-compatible Vision Agent' },
  { step: '3. Locate', detail: 'Georeferenced WGS84 coordinates & facilities' },
  { step: '4. Prioritize', detail: '5-factor explainable Risk Agent scoring' },
  { step: '5. Respond', detail: 'Grounded Gemini plan & human approval' },
];

const FEATURE_CARDS = [
  {
    title: 'Multimodal analysis',
    description:
      'Combines UAV drone video frames, post-flood aerial photos, pre-disaster satellite baselines, and telemetry CSV metadata in a unified workflow.',
    Icon: Layers,
    accent: 'text-sky-300 border-sky-500/40 bg-sky-500/10',
  },
  {
    title: 'Georeferenced detections',
    description:
      'Projects bounding boxes onto real-world latitude/longitude coordinates, links nearest hospitals and shelters, and exports RFC 7946 GeoJSON & CSV.',
    Icon: Compass,
    accent: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
  },
  {
    title: 'Agentic response planning',
    description:
      'Coordinates Vision, Geo, Risk, and Gemini Response Agents to translate verified detections into boat/medical dispatch orders and safe routes.',
    Icon: Bot,
    accent: 'text-orange-300 border-orange-500/40 bg-orange-500/10',
  },
  {
    title: 'Explainable decisions',
    description:
      'Every priority score shows its exact 5-component breakdown, every AI action cites detection evidence IDs, and operators approve before dispatch.',
    Icon: ShieldCheck,
    accent: 'text-amber-300 border-amber-500/40 bg-amber-500/10',
  },
];

const ARCHITECTURE_NODES = [
  { label: 'UAV/Satellite Data', sub: 'Video, Images & Telemetry' },
  { label: 'Vision Agent', sub: '1/10 Frame YOLO / Demo' },
  { label: 'Geo Agent', sub: 'Coords, Roads & Shelters' },
  { label: 'Risk Agent', sub: '5-Factor Priority Score' },
  { label: 'Gemini Response Agent', sub: 'Grounded JSON Plan' },
  { label: 'Emergency Dashboard', sub: 'Operator Verification' },
];

export const LandingView: React.FC<LandingViewProps> = ({
  config,
  onLaunchDemo,
  onNavigate,
}) => {
  return (
    <div className="mx-auto max-w-[1440px] space-y-8 px-4 py-8 sm:px-6">
      {/* Hero Section */}
      <section
        aria-labelledby="hero-heading"
        className="relative overflow-hidden rounded-2xl border border-command-border bg-gradient-to-br from-[#0d1930] via-[#091224] to-[#060c18] p-6 shadow-2xl sm:p-10"
      >
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-5 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/50 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-200">
                <Radar className="h-3.5 w-3.5" aria-hidden="true" />
                Flood Disaster Assessment Command Center
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-950/60 px-3 py-1 text-xs font-medium text-amber-200">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Google Gemini AI ({config.gemini_configured ? 'Connected' : 'Mock Demo Ready'})
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-950/50 px-3 py-1 text-xs font-medium text-emerald-200">
                <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                {config.google_maps_configured
                  ? 'Google Maps API Active'
                  : 'Google Maps + OSM/Leaflet Fallback'}
              </span>
            </div>

            <h1
              id="hero-heading"
              className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl"
            >
              Turn aerial intelligence into life-saving action.
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              RescueLens AI ingests UAV drone video, satellite baselines, and flight telemetry to
              detect stranded individuals, submerged vehicles, damaged structures, and blocked roads,
              pinpoint them on a live operational map, and generate explainable emergency-response
              plans with Google Gemini AI under human-in-the-loop control.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onLaunchDemo}
                className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-5 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/20 transition-colors hover:bg-sky-400"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>Launch Demo Mission</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="inline-flex items-center gap-2 rounded-lg border border-command-border bg-command-elevated px-4 py-3 text-sm font-semibold text-slate-100 transition-colors hover:border-sky-400/60 hover:text-white"
              >
                <FileUp className="h-4 w-4" aria-hidden="true" />
                <span>Upload UAV Media</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('evidence')}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-3 text-sm font-medium text-sky-300 hover:bg-slate-800/60 hover:text-sky-200"
              >
                <span>View Evaluation Evidence</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Live Telemetry Snapshot Card */}
          <div className="rounded-xl border border-command-border bg-[#070e1d] p-5 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-command-border pb-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                  Preloaded Demo Scenario
                </p>
                <p className="text-sm font-bold text-white">Sector 4 Delta Flood Basin</p>
              </div>
              <span className="rounded border border-red-500/60 bg-red-950/70 px-2 py-0.5 text-xs font-bold text-red-200">
                CRITICAL RISK
              </span>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-command-border bg-command-panel p-3">
                <dt className="text-slate-400">People Detected</dt>
                <dd className="mt-1 font-mono text-2xl font-bold text-red-300">8</dd>
                <dd className="text-[11px] text-slate-400">3 priority clusters</dd>
              </div>
              <div className="rounded-lg border border-command-border bg-command-panel p-3">
                <dt className="text-slate-400">Flooded Extent</dt>
                <dd className="mt-1 font-mono text-2xl font-bold text-sky-300">3.64 km²</dd>
                <dd className="text-[11px] text-slate-400">2 blocked road corridors</dd>
              </div>
              <div className="rounded-lg border border-command-border bg-command-panel p-3">
                <dt className="text-slate-400">Inference Mode</dt>
                <dd className="mt-1 font-semibold text-amber-200">Demo inference</dd>
                <dd className="text-[11px] text-slate-400">Works with 0 API keys</dd>
              </div>
              <div className="rounded-lg border border-command-border bg-command-panel p-3">
                <dt className="text-slate-400">Positional Error (Demo)</dt>
                <dd className="mt-1 font-mono text-lg font-bold text-emerald-300">±3.8 m</dd>
                <dd className="text-[11px] text-slate-400">Requires field validation</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* End-to-end 5-step operational flow */}
      <section aria-labelledby="flow-heading" className="space-y-3">
        <h2 id="flow-heading" className="text-sm font-semibold uppercase tracking-wider text-slate-300">
          Operational Flow: Upload → Detect → Locate → Prioritize → Respond
        </h2>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {FLOW_STEPS.map((item) => (
            <li
              key={item.step}
              className="rounded-xl border border-command-border bg-command-panel p-4"
            >
              <p className="font-mono text-sm font-bold text-sky-300">{item.step}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">{item.detail}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Feature Cards */}
      <section aria-labelledby="features-heading" className="space-y-3">
        <h2 id="features-heading" className="text-sm font-semibold uppercase tracking-wider text-slate-300">
          Core Capabilities
        </h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {FEATURE_CARDS.map(({ title, description, Icon, accent }) => (
            <article
              key={title}
              className="rounded-xl border border-command-border bg-command-panel p-5"
            >
              <div className={`inline-flex rounded-lg border p-2.5 ${accent}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-3 text-base font-bold text-white">{title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{description}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Visible Multi-Agent Architecture Section */}
      <section
        aria-labelledby="arch-heading"
        className="rounded-xl border border-command-border bg-command-panel p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="arch-heading" className="text-base font-bold text-white">
              Agentic AI Architecture Pipeline
            </h2>
            <p className="text-xs text-slate-400">
              Four modular backend agents turn raw aerial frames into verified, grounded dispatch plans.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded border border-sky-500/40 bg-sky-950/50 px-2.5 py-1 text-sky-200">
              Google Gemini AI Integration
            </span>
            <span className="rounded border border-emerald-500/40 bg-emerald-950/50 px-2.5 py-1 text-emerald-200">
              Google Maps / OSM Dual Engine
            </span>
          </div>
        </div>

        <div className="mt-5 flex flex-col items-stretch gap-2 lg:flex-row lg:items-center">
          {ARCHITECTURE_NODES.map((node, index) => (
            <React.Fragment key={node.label}>
              <div className="flex-1 rounded-lg border border-command-border bg-command-elevated px-3 py-3 text-center">
                <p className="text-xs font-bold text-white">{node.label}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">{node.sub}</p>
              </div>
              {index < ARCHITECTURE_NODES.length - 1 && (
                <div className="flex items-center justify-center text-sky-400" aria-hidden="true">
                  <ArrowRight className="h-4 w-4 rotate-90 lg:rotate-0" />
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      </section>

      <EthicalAiBanner />
    </div>
  );
};
