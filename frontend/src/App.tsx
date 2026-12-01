import { useCallback, useEffect, useState } from 'react';
import { CommandHeader } from './components/CommandHeader';
import { EvaluationEvidenceView } from './components/EvaluationEvidenceView';
import { LandingView } from './components/LandingView';
import { MissionDashboard } from './components/MissionDashboard';
import { MultiTemporalComparison } from './components/MultiTemporalComparison';
import { UploadView } from './components/UploadView';
import { FALLBACK_DEMO_MISSION } from './data/fallbackDemoMission';
import {
  DEFAULT_PUBLIC_CONFIG,
  approveOrRegeneratePlan,
  loadInitialMissionAndConfig,
  runResourceAllocation,
  updateDetectionVerification,
} from './services/api';
import { AppView, Mission, PublicConfig, VerificationStatus } from './types/rescue';

const VIEW_TO_PATH: Record<AppView, string> = {
  landing: '/',
  dashboard: '/dashboard',
  upload: '/upload',
  comparison: '/comparison',
  evidence: '/evaluation-evidence',
};

function pathToView(pathname: string): AppView {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/evaluation-evidence') return 'evidence';
  if (normalized === '/dashboard') return 'dashboard';
  if (normalized === '/upload') return 'upload';
  if (normalized === '/comparison') return 'comparison';
  return 'landing';
}

export function App() {
  const [activeView, setActiveView] = useState<AppView>(() =>
    typeof window !== 'undefined' ? pathToView(window.location.pathname) : 'landing',
  );
  const [mission, setMission] = useState<Mission>(FALLBACK_DEMO_MISSION);
  const [config, setConfig] = useState<PublicConfig>(DEFAULT_PUBLIC_CONFIG);
  const [backendConnected, setBackendConnected] = useState(false);
  const [publicView, setPublicView] = useState(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  const navigateTo = useCallback((view: AppView) => {
    setActiveView(view);
    if (typeof window !== 'undefined') {
      const targetPath = VIEW_TO_PATH[view];
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ view }, '', targetPath);
      }
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setActiveView(pathToView(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    let mounted = true;
    void loadInitialMissionAndConfig().then((res) => {
      if (!mounted) return;
      setMission(res.mission);
      setConfig(res.config);
      setBackendConnected(res.backendConnected);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleLaunchDemo = () => {
    navigateTo('dashboard');
  };

  const handleVerifyDetection = async (
    detectionId: string,
    status: VerificationStatus,
    note: string,
  ) => {
    const updated = await updateDetectionVerification(
      mission,
      detectionId,
      status,
      note,
      backendConnected,
    );
    setMission(updated);
  };

  const handleApprovePlan = async () => {
    const updatedPlan = await approveOrRegeneratePlan(mission, true, backendConnected);
    setMission((prev) => ({ ...prev, rescue_plan: updatedPlan }));
  };

  const handleAllocateResources = async (payload: {
    rescue_boats: number;
    ambulances: number;
    medical_teams: number;
    responders: number;
    operator_approved: boolean;
  }) => {
    return runResourceAllocation(
      mission,
      {
        mission_id: mission.id,
        ...payload,
      },
      backendConnected,
    );
  };

  return (
    <div
      className={`min-h-screen bg-[#060c18] text-slate-100 ${
        reducedMotion ? 'reduced-motion-forced' : ''
      }`}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-sky-500 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-slate-950"
      >
        Skip to main content
      </a>

      <CommandHeader
        activeView={activeView}
        onNavigate={navigateTo}
        mission={mission}
        config={config}
        backendConnected={backendConnected}
        publicView={publicView}
        onTogglePublicView={() => setPublicView((v) => !v)}
      />

      <main id="main-content" tabIndex={-1} className="pb-12 outline-none">
        {activeView === 'landing' && (
          <LandingView
            config={config}
            onLaunchDemo={handleLaunchDemo}
            onNavigate={navigateTo}
          />
        )}

        {activeView === 'dashboard' && (
          <MissionDashboard
            mission={mission}
            config={config}
            backendConnected={backendConnected}
            publicView={publicView}
            onTogglePublicView={() => setPublicView((v) => !v)}
            reducedMotion={reducedMotion}
            onToggleReducedMotion={() => setReducedMotion((v) => !v)}
            onVerifyDetection={handleVerifyDetection}
            onApprovePlan={handleApprovePlan}
            onAllocateResources={handleAllocateResources}
            onNavigate={navigateTo}
          />
        )}

        {activeView === 'upload' && (
          <UploadView
            config={config}
            backendConnected={backendConnected}
            onMissionLoaded={(newMission) => {
              setMission(newMission);
              navigateTo('dashboard');
            }}
          />
        )}

        {activeView === 'comparison' && (
          <MultiTemporalComparison comparison={mission.comparison} />
        )}

        {activeView === 'evidence' && (
          <EvaluationEvidenceView
            mission={mission}
            config={config}
            backendConnected={backendConnected}
            onNavigate={navigateTo}
          />
        )}
      </main>
    </div>
  );
}

export default App;
