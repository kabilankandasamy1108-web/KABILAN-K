import React, { useState } from 'react';
import {
  Activity,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileUp,
  Layers,
  Menu,
  Radar,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import { AppView, Mission, PublicConfig } from '../types/rescue';

interface CommandHeaderProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  mission: Mission;
  config: PublicConfig;
  backendConnected: boolean;
  publicView: boolean;
  onTogglePublicView: () => void;
}

const NAV_ITEMS: { id: AppView; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { id: 'landing', label: 'Overview', Icon: Radar },
  { id: 'dashboard', label: 'Mission Dashboard', Icon: Activity },
  { id: 'upload', label: 'Data Input', Icon: FileUp },
  { id: 'comparison', label: 'Before / After', Icon: Layers },
  { id: 'evidence', label: 'Evaluation Evidence', Icon: ClipboardCheck },
];

export const CommandHeader: React.FC<CommandHeaderProps> = ({
  activeView,
  onNavigate,
  mission,
  config,
  backendConnected,
  publicView,
  onTogglePublicView,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-command-border bg-[#060c18]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="flex items-center gap-2.5 rounded-lg text-left focus-visible:outline-sky-400"
            aria-label="RescueLens AI Home"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-400/50 bg-sky-500/15 text-sky-300">
              <Radar className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-sm font-bold tracking-wide text-white sm:text-base">
                RescueLens AI
              </span>
              <span className="block text-[11px] text-slate-400">
                Flood Assessment Command
              </span>
            </span>
          </button>

          <div className="hidden items-center gap-1.5 xl:flex">
            <span className="rounded border border-amber-500/50 bg-amber-950/60 px-2 py-0.5 text-[11px] font-medium text-amber-200">
              {mission.inference_mode === 'demo_inference' ? 'Demo inference' : 'YOLO Model'}
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-sky-500/40 bg-sky-950/60 px-2 py-0.5 text-[11px] font-medium text-sky-200">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {config.gemini_configured ? 'Gemini Live' : 'Mock Rescue Plan'}
            </span>
            <span
              className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                backendConnected
                  ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
                  : 'border-slate-600 bg-slate-800 text-slate-300'
              }`}
            >
              {backendConnected ? 'API Connected' : 'Local Demo Fallback'}
            </span>
          </div>
        </div>

        <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onNavigate(id)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/60'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePublicView}
            aria-pressed={publicView}
            aria-label={
              publicView
                ? 'Disable public privacy mode (currently blurring faces and redacting exports)'
                : 'Enable public privacy mode (blur faces and redact exports)'
            }
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
              publicView
                ? 'border-emerald-500/60 bg-emerald-950/70 text-emerald-200'
                : 'border-command-border bg-command-panel text-slate-300 hover:text-white'
            }`}
          >
            {publicView ? (
              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {publicView ? 'Public View: Redacted' : 'Operator View'}
            </span>
          </button>

          <button
            type="button"
            className="inline-flex items-center justify-center rounded-md border border-command-border bg-command-panel p-2 text-slate-200 lg:hidden"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-command-border bg-command-panel px-4 py-3 lg:hidden"
        >
          <div className="mb-2 flex flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1 rounded border border-amber-500/50 bg-amber-950/60 px-2 py-0.5 text-[11px] text-amber-200">
              <Shield className="h-3 w-3" aria-hidden="true" />
              {mission.inference_mode === 'demo_inference' ? 'Demo inference' : 'YOLO Model'}
            </span>
            <span className="rounded border border-sky-500/40 bg-sky-950/60 px-2 py-0.5 text-[11px] text-sky-200">
              {config.gemini_configured ? 'Gemini Live' : 'Mock Rescue Plan'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = activeView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onNavigate(id);
                    setMobileMenuOpen(false);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-2 rounded-md px-3 py-2 text-left text-xs font-medium ${
                    active
                      ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/60'
                      : 'bg-command-elevated text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
};
