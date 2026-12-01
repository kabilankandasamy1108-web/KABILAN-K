import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Building2,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Filter,
  List,
  Map as MapIcon,
  ShieldCheck,
  Sparkles,
  Users,
  Waves,
} from 'lucide-react';
import {
  AppView,
  Detection,
  Mission,
  ObjectClass,
  PublicConfig,
  ResourceAllocationResponse,
  SeverityLevel,
  VerificationStatus,
} from '../types/rescue';
import { API_BASE_URL } from '../services/api';
import { downloadCsv, downloadGeoJson, openPrintableReport } from '../utils/exportHelpers';
import { computeResourceAllocation } from '../utils/riskFallback';
import { EthicalAiBanner } from './EthicalAiBanner';
import { SeverityBadge, VerificationBadge, getSeverityFromScore } from './SeverityBadge';

const LazyMissionMap = lazy(() => import('./MissionMap'));
const LazyAnnotatedFramePreview = lazy(() => import('./AnnotatedFramePreview'));

interface MissionDashboardProps {
  mission: Mission;
  config: PublicConfig;
  backendConnected: boolean;
  publicView: boolean;
  onTogglePublicView: () => void;
  reducedMotion: boolean;
  onToggleReducedMotion: () => void;
  onVerifyDetection: (
    detectionId: string,
    status: VerificationStatus,
    note: string,
  ) => Promise<void>;
  onApprovePlan: () => Promise<void>;
  onAllocateResources: (payload: {
    rescue_boats: number;
    ambulances: number;
    medical_teams: number;
    responders: number;
    operator_approved: boolean;
  }) => Promise<ResourceAllocationResponse>;
  onNavigate: (view: AppView) => void;
}

export const MissionDashboard: React.FC<MissionDashboardProps> = ({
  mission,
  config,
  backendConnected,
  publicView,
  onTogglePublicView,
  reducedMotion,
  onToggleReducedMotion,
  onVerifyDetection,
  onApprovePlan,
  onAllocateResources,
  onNavigate,
}) => {
  const [objectFilter, setObjectFilter] = useState<'all' | ObjectClass>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | SeverityLevel>('all');
  const [verificationFilter, setVerificationFilter] = useState<'all' | VerificationStatus>('all');
  const [timeFilter, setTimeFilter] = useState<'all' | 'early' | 'late'>('all');
  const [minConfidence, setMinConfidence] = useState<number>(0);

  const [selectedDetectionId, setSelectedDetectionId] = useState<string | null>(
    mission.detections[0]?.id ?? null,
  );
  const [accessibleListMode, setAccessibleListMode] = useState(false);
  const [reviewNote, setReviewNote] = useState('');

  // Resource allocator inputs
  const [boats, setBoats] = useState(3);
  const [ambulances, setAmbulances] = useState(2);
  const [medicalTeams, setMedicalTeams] = useState(3);
  const [responders, setResponders] = useState(10);
  const [allocationResult, setAllocationResult] = useState<ResourceAllocationResponse>(() =>
    computeResourceAllocation(mission, {
      mission_id: mission.id,
      rescue_boats: 3,
      ambulances: 2,
      medical_teams: 3,
      responders: 10,
      operator_approved: false,
    }),
  );

  const filteredDetections = useMemo(() => {
    const sorted = [...mission.detections].sort((a, b) => b.priority_score - a.priority_score);
    return sorted.filter((det) => {
      if (objectFilter !== 'all' && det.object_class !== objectFilter) return false;
      const sev = getSeverityFromScore(det.priority_score);
      if (priorityFilter !== 'all' && sev !== priorityFilter) return false;
      if (verificationFilter !== 'all' && det.verification_status !== verificationFilter) {
        return false;
      }
      if (det.confidence * 100 < minConfidence) return false;
      if (timeFilter === 'early' && det.frame_index > 20) return false;
      if (timeFilter === 'late' && det.frame_index <= 20) return false;
      return true;
    });
  }, [mission.detections, objectFilter, priorityFilter, verificationFilter, minConfidence, timeFilter]);

  const selectedDetection: Detection | null =
    filteredDetections.find((d) => d.id === selectedDetectionId) ??
    filteredDetections[0] ??
    null;

  const handleComputeAllocation = async (approved: boolean) => {
    const res = await onAllocateResources({
      rescue_boats: boats,
      ambulances,
      medical_teams: medicalTeams,
      responders,
      operator_approved: approved,
    });
    setAllocationResult(res);
  };

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-5">
      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT SIDEBAR: Mission navigation, active mission, system status, accessibility & exports */}
        <aside
          aria-label="Mission controls, system status, and export tools"
          className="space-y-4 lg:col-span-3 xl:col-span-2"
        >
          <section className="rounded-xl border border-command-border bg-command-panel p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
              Active Mission
            </p>
            <h1 className="mt-1 text-sm font-bold text-white">{mission.name}</h1>
            <p className="mt-0.5 text-xs text-slate-400">{mission.region}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <span className="rounded border border-amber-500/50 bg-amber-950/60 px-2 py-0.5 text-[11px] font-medium text-amber-200">
                {mission.inference_mode === 'demo_inference' ? 'Demo inference' : 'YOLO Model'}
              </span>
              <span className="rounded border border-sky-500/40 bg-sky-950/60 px-2 py-0.5 text-[11px] text-sky-200">
                {config.gemini_configured ? 'Gemini Live' : 'Mock Plan'}
              </span>
            </div>
          </section>

          <section className="rounded-xl border border-command-border bg-command-panel p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Mission Navigation
            </h2>
            <div className="mt-2.5 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => onNavigate('upload')}
                className="rounded-md border border-command-border bg-command-elevated px-3 py-2 text-left text-xs font-medium text-slate-100 hover:border-sky-400/60"
              >
                + Upload New UAV Media
              </button>
              <button
                type="button"
                onClick={() => onNavigate('comparison')}
                className="rounded-md border border-command-border bg-command-elevated px-3 py-2 text-left text-xs font-medium text-slate-100 hover:border-sky-400/60"
              >
                Before / After Comparison
              </button>
              <button
                type="button"
                onClick={() => onNavigate('evidence')}
                className="inline-flex items-center gap-2 rounded-md border border-command-border bg-command-elevated px-3 py-2 text-left text-xs font-medium text-slate-100 hover:border-sky-400/60"
              >
                <ClipboardCheck className="h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden="true" />
                <span>Evaluation Evidence</span>
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-command-border bg-command-panel p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Accessibility &amp; Privacy
            </h2>
            <div className="mt-2.5 space-y-2">
              <button
                type="button"
                onClick={() => setAccessibleListMode((v) => !v)}
                aria-pressed={accessibleListMode}
                className="flex w-full items-center justify-between rounded-md border border-command-border bg-command-elevated px-3 py-2 text-xs text-slate-100 hover:border-sky-400/60"
              >
                <span>Accessible List Mode</span>
                <span className="font-mono text-sky-300">
                  {accessibleListMode ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={onTogglePublicView}
                aria-pressed={publicView}
                className="flex w-full items-center justify-between rounded-md border border-command-border bg-command-elevated px-3 py-2 text-xs text-slate-100 hover:border-sky-400/60"
              >
                <span>Public Blur / Redact</span>
                <span className="font-mono text-emerald-300">
                  {publicView ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleReducedMotion}
                aria-pressed={reducedMotion}
                className="flex w-full items-center justify-between rounded-md border border-command-border bg-command-elevated px-3 py-2 text-xs text-slate-100 hover:border-sky-400/60"
              >
                <span>Reduced Motion</span>
                <span className="font-mono text-amber-300">
                  {reducedMotion ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-command-border bg-command-panel p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Geospatial &amp; Report Exports
            </h2>
            <div className="mt-2.5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => downloadGeoJson(mission, publicView)}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-sky-500/40 bg-sky-950/50 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-900/60"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download GeoJSON</span>
              </button>
              <button
                type="button"
                onClick={() => downloadCsv(mission, publicView)}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-command-border bg-command-elevated px-3 py-2 text-xs font-semibold text-slate-100 hover:border-sky-400/60"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download CSV</span>
              </button>
              <button
                type="button"
                onClick={() => openPrintableReport(mission, publicView, API_BASE_URL, backendConnected)}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-command-border bg-command-elevated px-3 py-2 text-xs font-semibold text-slate-100 hover:border-sky-400/60"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Printable Incident Report</span>
              </button>
            </div>
          </section>
        </aside>

        {/* CENTER + RIGHT MAIN WORKSPACE */}
        <div className="space-y-5 lg:col-span-9 xl:col-span-10">
          {/* 5 Summary Cards */}
          <section aria-label="Mission summary metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            <div className="rounded-xl border border-red-500/40 bg-command-panel p-3.5">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>People Detected</span>
                <Users className="h-4 w-4 text-red-400" aria-hidden="true" />
              </div>
              <p className="mt-1 font-mono text-2xl font-bold text-white">
                {mission.summary.people_detected}
              </p>
              <p className="text-[11px] text-red-300">Life-safety priority</p>
            </div>

            <div className="rounded-xl border border-orange-500/40 bg-command-panel p-3.5">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Vehicles Detected</span>
                <Car className="h-4 w-4 text-orange-400" aria-hidden="true" />
              </div>
              <p className="mt-1 font-mono text-2xl font-bold text-white">
                {mission.summary.vehicles_detected}
              </p>
              <p className="text-[11px] text-orange-300">Roadway obstructions</p>
            </div>

            <div className="rounded-xl border border-yellow-500/40 bg-command-panel p-3.5">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Damaged Buildings</span>
                <Building2 className="h-4 w-4 text-yellow-400" aria-hidden="true" />
              </div>
              <p className="mt-1 font-mono text-2xl font-bold text-white">
                {mission.summary.damaged_buildings}
              </p>
              <p className="text-[11px] text-yellow-300">Structural inspections</p>
            </div>

            <div className="rounded-xl border border-sky-500/40 bg-command-panel p-3.5">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Flooded Area</span>
                <Waves className="h-4 w-4 text-sky-400" aria-hidden="true" />
              </div>
              <p className="mt-1 font-mono text-2xl font-bold text-white">
                {mission.summary.flooded_area_sq_km} km²
              </p>
              <p className="text-[11px] text-sky-300">3 active flood zones</p>
            </div>

            <div className="col-span-2 rounded-xl border border-red-500/60 bg-red-950/30 p-3.5 sm:col-span-1">
              <div className="flex items-center justify-between text-xs text-red-200">
                <span>Critical Alerts</span>
                <AlertTriangle className="h-4 w-4 text-red-400" aria-hidden="true" />
              </div>
              <p className="mt-1 font-mono text-2xl font-bold text-red-200">
                {mission.summary.critical_alerts}
              </p>
              <p className="text-[11px] text-red-300">Score &ge; 80 / 100</p>
            </div>
          </section>

          {/* Filters Bar */}
          <section
            aria-label="Detection filters"
            className="rounded-xl border border-command-border bg-command-panel p-3.5"
          >
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-sky-300">
                <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                Filters
              </span>

              <label className="flex items-center gap-1.5 text-slate-300">
                <span>Object:</span>
                <select
                  aria-label="Filter by object type"
                  value={objectFilter}
                  onChange={(e) => setObjectFilter(e.target.value as 'all' | ObjectClass)}
                  className="rounded border border-command-border bg-command-elevated px-2 py-1 text-slate-100"
                >
                  <option value="all">All Classes</option>
                  <option value="person">Person</option>
                  <option value="vehicle">Vehicle</option>
                  <option value="building">Building</option>
                  <option value="road_blockage">Road Blockage</option>
                  <option value="flood_zone">Flood Zone</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-slate-300">
                <span>Priority:</span>
                <select
                  aria-label="Filter by priority level"
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value as 'all' | SeverityLevel)}
                  className="rounded border border-command-border bg-command-elevated px-2 py-1 text-slate-100"
                >
                  <option value="all">All Priorities</option>
                  <option value="critical">Critical (&ge;80)</option>
                  <option value="high">High (65-79)</option>
                  <option value="warning">Warning (45-64)</option>
                  <option value="safe">Low / Safe (&lt;45)</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-slate-300">
                <span>Verification:</span>
                <select
                  aria-label="Filter by verification state"
                  value={verificationFilter}
                  onChange={(e) =>
                    setVerificationFilter(e.target.value as 'all' | VerificationStatus)
                  }
                  className="rounded border border-command-border bg-command-elevated px-2 py-1 text-slate-100"
                >
                  <option value="all">All States</option>
                  <option value="unverified">Unverified</option>
                  <option value="verified">Verified</option>
                  <option value="needs_review">Needs Review</option>
                  <option value="rejected">Rejected</option>
                </select>
              </label>

              <label className="flex items-center gap-1.5 text-slate-300">
                <span>Time:</span>
                <select
                  aria-label="Filter by time range"
                  value={timeFilter}
                  onChange={(e) => setTimeFilter(e.target.value as 'all' | 'early' | 'late')}
                  className="rounded border border-command-border bg-command-elevated px-2 py-1 text-slate-100"
                >
                  <option value="all">Full Mission Window</option>
                  <option value="early">10:32:00 – 10:32:20Z</option>
                  <option value="late">10:32:30 – 10:32:50Z</option>
                </select>
              </label>

              <label className="flex items-center gap-2 text-slate-300">
                <span>Min Conf ({minConfidence}%):</span>
                <input
                  type="range"
                  min={0}
                  max={95}
                  step={5}
                  value={minConfidence}
                  onChange={(e) => setMinConfidence(Number(e.target.value))}
                  aria-label="Minimum confidence percentage"
                  className="w-24 accent-sky-400"
                />
              </label>
            </div>
          </section>

          {/* Main Map + Right Priority & Gemini Command Panel */}
          <div className="grid gap-5 xl:grid-cols-12">
            {/* Map / Accessible Incident List Panel */}
            <section
              aria-label="Geospatial disaster view and accessible incident table"
              className="space-y-4 rounded-xl border border-command-border bg-command-panel p-4 xl:col-span-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">
                  Operational Disaster Map ({filteredDetections.length} active detections)
                </h2>
                <div className="inline-flex rounded-lg border border-command-border bg-command-elevated p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setAccessibleListMode(false)}
                    aria-pressed={!accessibleListMode}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${
                      !accessibleListMode ? 'bg-sky-500/25 text-sky-200' : 'text-slate-300'
                    }`}
                  >
                    <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Visual Map</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccessibleListMode(true)}
                    aria-pressed={accessibleListMode}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium ${
                      accessibleListMode ? 'bg-sky-500/25 text-sky-200' : 'text-slate-300'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Accessible List</span>
                  </button>
                </div>
              </div>

              {!accessibleListMode ? (
                <Suspense
                  fallback={
                    <div className="flex h-[360px] items-center justify-center rounded-xl border border-command-border bg-command-bg text-xs text-slate-400">
                      Loading geospatial map module…
                    </div>
                  }
                >
                  <LazyMissionMap
                    center={mission.center}
                    detections={filteredDetections}
                    facilities={mission.facilities}
                    roads={mission.roads}
                    floodZones={mission.flood_zones}
                    selectedDetectionId={selectedDetection?.id ?? null}
                    onSelectDetection={setSelectedDetectionId}
                    reducedMotion={reducedMotion}
                  />
                </Suspense>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-command-border">
                  <table className="w-full text-left text-xs">
                    <caption className="sr-only">
                      Accessible incident table listing all georeferenced detections, coordinates,
                      confidence, priority scores, and verification statuses
                    </caption>
                    <thead className="bg-command-elevated text-slate-300">
                      <tr>
                        <th className="px-3 py-2">ID / Class</th>
                        <th className="px-3 py-2">Priority</th>
                        <th className="px-3 py-2">Conf.</th>
                        <th className="px-3 py-2">Coords &amp; Time</th>
                        <th className="px-3 py-2">Verification</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-command-border">
                      {filteredDetections.map((det) => (
                        <tr
                          key={det.id}
                          className={
                            det.id === selectedDetection?.id
                              ? 'bg-sky-950/40'
                              : 'hover:bg-slate-800/40'
                          }
                        >
                          <td className="px-3 py-2 font-medium text-white">
                            <button
                              type="button"
                              onClick={() => setSelectedDetectionId(det.id)}
                              className="text-left underline decoration-sky-500/60 hover:text-sky-300"
                            >
                              {det.id} ({det.object_class})
                            </button>
                          </td>
                          <td className="px-3 py-2">
                            <SeverityBadge
                              level={getSeverityFromScore(det.priority_score)}
                              score={det.priority_score}
                            />
                          </td>
                          <td className="px-3 py-2 font-mono">
                            {Math.round(det.confidence * 100)}%
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-slate-300">
                            {det.latitude.toFixed(4)}, {det.longitude.toFixed(4)}
                            <br />
                            {det.timestamp}
                          </td>
                          <td className="px-3 py-2">
                            <VerificationBadge status={det.verification_status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Bottom Panel inside Center Column: Annotated Video/Image Preview */}
              <Suspense
                fallback={
                  <div className="rounded-xl border border-command-border bg-command-elevated p-4 text-xs text-slate-400">
                    Loading annotated UAV frame preview…
                  </div>
                }
              >
                <LazyAnnotatedFramePreview
                  frames={mission.sampled_frames}
                  detections={mission.detections}
                  selectedDetectionId={selectedDetection?.id ?? null}
                  onSelectDetection={setSelectedDetectionId}
                  publicView={publicView}
                  reducedMotion={reducedMotion}
                  strategy={mission.processing_strategy}
                />
              </Suspense>
            </section>

            {/* Right Panel: Ordered Priority Alerts + Human Verification + Gemini Plan + Resource Allocator */}
            <div className="space-y-4 xl:col-span-5">
              {/* Ordered Priority Alerts */}
              <section
                aria-label="Ordered priority incidents"
                className="rounded-xl border border-command-border bg-command-panel p-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white">
                    Priority Incident Queue (Sorted)
                  </h2>
                  <span className="text-xs text-slate-400">Highest risk first</span>
                </div>

                <ul className="mt-3 max-h-[260px] space-y-2 overflow-y-auto pr-1" role="list">
                  {filteredDetections.map((det) => {
                    const isSelected = det.id === selectedDetection?.id;
                    const sev = getSeverityFromScore(det.priority_score);
                    return (
                      <li key={det.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedDetectionId(det.id)}
                          aria-pressed={isSelected}
                          className={`w-full rounded-lg border p-3 text-left transition-colors ${
                            isSelected
                              ? 'border-sky-400 bg-sky-950/40'
                              : 'border-command-border bg-command-elevated/70 hover:border-slate-500'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <SeverityBadge level={sev} score={det.priority_score} />
                              <span className="text-xs font-bold uppercase text-white">
                                {det.object_class.replace('_', ' ')}
                              </span>
                            </div>
                            <VerificationBadge status={det.verification_status} />
                          </div>
                          <p className="mt-1.5 text-xs text-slate-200">
                            {publicView && det.privacy_sensitive
                              ? '[Location details redacted in Public Privacy View]'
                              : det.notes}
                          </p>
                          <p className="mt-1 font-mono text-[11px] text-slate-400">
                            {det.id} &bull; Conf {Math.round(det.confidence * 100)}% &bull;{' '}
                            {det.latitude.toFixed(4)}, {det.longitude.toFixed(4)} &bull;{' '}
                            {det.timestamp}
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {/* Explainable Priority Breakdown & Human Verification Controls */}
                {selectedDetection && (
                  <div className="mt-3 rounded-lg border border-command-border bg-[#070e1d] p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-sky-300">
                        Priority Score Breakdown ({selectedDetection.id})
                      </span>
                      <span className="font-mono text-slate-300">
                        Nearest Hospital: {selectedDetection.nearest_hospital_name || 'Central Emergency'}
                      </span>
                    </div>

                    {selectedDetection.priority_breakdown && (
                      <div className="mt-2 space-y-1.5">
                        <p className="font-mono text-[11px] text-slate-200">
                          {selectedDetection.priority_breakdown.formula_summary}
                        </p>
                        <div className="grid grid-cols-5 gap-1.5 text-center text-[10px]">
                          <div className="rounded bg-command-panel p-1.5">
                            <span className="block text-slate-400">People</span>
                            <span className="font-mono font-bold text-red-300">
                              {selectedDetection.priority_breakdown.people_impact}/40
                            </span>
                          </div>
                          <div className="rounded bg-command-panel p-1.5">
                            <span className="block text-slate-400">Flood/Dmg</span>
                            <span className="font-mono font-bold text-orange-300">
                              {selectedDetection.priority_breakdown.flood_damage_severity}/25
                            </span>
                          </div>
                          <div className="rounded bg-command-panel p-1.5">
                            <span className="block text-slate-400">Road Risk</span>
                            <span className="font-mono font-bold text-yellow-300">
                              {selectedDetection.priority_breakdown.accessibility_risk}/15
                            </span>
                          </div>
                          <div className="rounded bg-command-panel p-1.5">
                            <span className="block text-slate-400">Conf.</span>
                            <span className="font-mono font-bold text-sky-300">
                              {selectedDetection.priority_breakdown.confidence_factor}/10
                            </span>
                          </div>
                          <div className="rounded bg-command-panel p-1.5">
                            <span className="block text-slate-400">Facility</span>
                            <span className="font-mono font-bold text-emerald-300">
                              {selectedDetection.priority_breakdown.facility_distance_risk}/10
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-command-border pt-2.5">
                      <input
                        type="text"
                        value={reviewNote}
                        onChange={(e) => setReviewNote(e.target.value)}
                        placeholder="Optional operator note..."
                        aria-label="Operator verification note"
                        className="min-w-[140px] flex-1 rounded border border-command-border bg-command-panel px-2.5 py-1 text-xs text-white placeholder:text-slate-500"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          void onVerifyDetection(selectedDetection.id, 'verified', reviewNote);
                          setReviewNote('');
                        }}
                        className="rounded bg-sky-600 px-2.5 py-1 font-semibold text-white hover:bg-sky-500"
                      >
                        Verify
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void onVerifyDetection(selectedDetection.id, 'needs_review', reviewNote);
                          setReviewNote('');
                        }}
                        className="rounded bg-amber-600 px-2.5 py-1 font-semibold text-white hover:bg-amber-500"
                      >
                        Needs Review
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void onVerifyDetection(selectedDetection.id, 'rejected', reviewNote);
                          setReviewNote('');
                        }}
                        className="rounded bg-rose-700 px-2.5 py-1 font-semibold text-white hover:bg-rose-600"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Gemini Response Agent Plan */}
              <section
                aria-label="Gemini Response Agent rescue plan"
                className="rounded-xl border border-command-border bg-command-panel p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-sky-300" aria-hidden="true" />
                    <h2 className="text-sm font-bold text-white">Gemini Response Agent Plan</h2>
                  </div>
                  <span className="rounded border border-sky-500/40 bg-sky-950/60 px-2 py-0.5 font-mono text-[11px] text-sky-200">
                    {mission.rescue_plan.plan_source === 'gemini_api'
                      ? `Gemini (${mission.rescue_plan.model_name})`
                      : 'Mock Rescue Plan (Demo)'}
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <SeverityBadge level={mission.rescue_plan.risk_level} />
                  <span className="text-slate-300">
                    Route: <strong className="text-white">{mission.rescue_plan.recommended_route}</strong>
                  </span>
                </div>

                <ol className="mt-3 space-y-2">
                  {mission.rescue_plan.priority_actions.map((act) => (
                    <li
                      key={`${act.priority}-${act.action}`}
                      className="rounded-lg border border-command-border bg-command-elevated/70 p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white">
                          P{act.priority}: {act.action}
                        </span>
                        <span className="font-mono text-[11px] text-sky-300">
                          Evidence: {act.evidence_ids.join(', ')}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-300">{act.reason}</p>
                    </li>
                  ))}
                </ol>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-command-border pt-3">
                  <p className="text-[11px] text-amber-200">
                    {mission.rescue_plan.human_review_notice}
                  </p>
                  <button
                    type="button"
                    onClick={() => void onApprovePlan()}
                    disabled={mission.rescue_plan.approved_by_operator}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold ${
                      mission.rescue_plan.approved_by_operator
                        ? 'border border-emerald-500/60 bg-emerald-950/60 text-emerald-200'
                        : 'bg-emerald-600 text-white hover:bg-emerald-500'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {mission.rescue_plan.approved_by_operator
                        ? 'Plan Approved by Operator'
                        : 'Human Approval Required — Approve Plan'}
                    </span>
                  </button>
                </div>
              </section>

              {/* Resource Allocator */}
              <section
                aria-label="Emergency resource allocator"
                className="rounded-xl border border-command-border bg-command-panel p-4 text-xs"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white">Resource Allocator</h2>
                  <span
                    className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
                      allocationResult.plan_finalized
                        ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-200'
                        : 'border-amber-500/50 bg-amber-950/60 text-amber-200'
                    }`}
                  >
                    {allocationResult.status_label}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <label className="space-y-1 text-slate-300">
                    <span className="block text-[11px]">Rescue Boats</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={boats}
                      onChange={(e) => setBoats(Math.max(0, Number(e.target.value)))}
                      className="w-full rounded border border-command-border bg-command-elevated px-2 py-1 font-mono text-white"
                    />
                  </label>
                  <label className="space-y-1 text-slate-300">
                    <span className="block text-[11px]">Ambulances</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={ambulances}
                      onChange={(e) => setAmbulances(Math.max(0, Number(e.target.value)))}
                      className="w-full rounded border border-command-border bg-command-elevated px-2 py-1 font-mono text-white"
                    />
                  </label>
                  <label className="space-y-1 text-slate-300">
                    <span className="block text-[11px]">Medical Teams</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={medicalTeams}
                      onChange={(e) => setMedicalTeams(Math.max(0, Number(e.target.value)))}
                      className="w-full rounded border border-command-border bg-command-elevated px-2 py-1 font-mono text-white"
                    />
                  </label>
                  <label className="space-y-1 text-slate-300">
                    <span className="block text-[11px]">Responders</span>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={responders}
                      onChange={(e) => setResponders(Math.max(0, Number(e.target.value)))}
                      className="w-full rounded border border-command-border bg-command-elevated px-2 py-1 font-mono text-white"
                    />
                  </label>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleComputeAllocation(false)}
                    className="rounded-md bg-sky-600 px-3 py-1.5 font-semibold text-white hover:bg-sky-500"
                  >
                    Generate Allocation Plan
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleComputeAllocation(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/60 bg-emerald-950/60 px-3 py-1.5 font-semibold text-emerald-200 hover:bg-emerald-900/60"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Human Approval Required: Finalize Dispatch</span>
                  </button>
                </div>

                <ul className="mt-3 space-y-2">
                  {allocationResult.allocations.map((alloc) => (
                    <li
                      key={alloc.zone_label}
                      className="rounded-lg border border-command-border bg-[#070e1d] p-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-bold text-white">{alloc.zone_label}</span>
                        <SeverityBadge level={alloc.severity_level} score={alloc.priority_score} />
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-sky-300">
                        Boats: {alloc.assigned_boats} | Ambulances: {alloc.assigned_ambulances} | Med
                        Teams: {alloc.assigned_medical_teams} | Responders: {alloc.assigned_responders}
                      </p>
                      <p className="mt-1 text-slate-300">{alloc.rationale}</p>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>

          {/* Agentic AI Execution Trace & Efficiency */}
          <section
            aria-label="Agentic AI workflow execution trace"
            className="rounded-xl border border-command-border bg-command-panel p-4"
          >
            <div className="flex items-center gap-2 pb-3">
              <Bot className="h-4 w-4 text-sky-300" aria-hidden="true" />
              <h2 className="text-sm font-bold text-white">
                Agentic AI Workflow Trace (4 Logical Agents)
              </h2>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {mission.agent_trace.map((step) => (
                <article
                  key={step.agent_name}
                  className="rounded-lg border border-command-border bg-command-elevated p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-white">{step.agent_name}</h3>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-sky-200">
                      {step.duration_ms}ms
                    </span>
                  </div>
                  <p className="mt-1.5 text-slate-200">{step.summary}</p>
                  <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[11px] text-slate-400">
                    {step.details.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </section>

          <EthicalAiBanner />
        </div>
      </div>
    </div>
  );
};
