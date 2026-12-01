import { FALLBACK_DEMO_MISSION } from '../data/fallbackDemoMission';
import {
  EvaluationStatusResponse,
  GeminiRescuePlan,
  Mission,
  PublicConfig,
  ResourceAllocationRequest,
  ResourceAllocationResponse,
  VerificationStatus,
} from '../types/rescue';
import { computeResourceAllocation } from '../utils/riskFallback';

export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';

export const DEFAULT_PUBLIC_CONFIG: PublicConfig = {
  app_name: 'RescueLens AI',
  demo_mode: true,
  gemini_configured: false,
  google_maps_configured: Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY),
  storage_provider: 'local_json',
  max_upload_mb: 50,
  frame_sample_stride: 10,
  inference_mode: 'demo_inference',
};

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, init);
  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (body && typeof body.detail === 'string') {
        detail = body.detail;
      }
    } catch {
      // ignore non-json error bodies
    }
    throw new Error(detail);
  }
  return (await response.json()) as T;
}

export async function loadInitialMissionAndConfig(): Promise<{
  mission: Mission;
  config: PublicConfig;
  backendConnected: boolean;
}> {
  try {
    const [mission, config] = await Promise.all([
      fetchJson<Mission>('/api/missions/demo'),
      fetchJson<PublicConfig>('/api/config/public'),
    ]);
    return { mission, config, backendConnected: true };
  } catch {
    return {
      mission: FALLBACK_DEMO_MISSION,
      config: DEFAULT_PUBLIC_CONFIG,
      backendConnected: false,
    };
  }
}

export async function updateDetectionVerification(
  mission: Mission,
  detectionId: string,
  verificationStatus: VerificationStatus,
  reviewerNote: string,
  backendConnected: boolean,
): Promise<Mission> {
  if (backendConnected) {
    return fetchJson<Mission>(
      `/api/missions/${encodeURIComponent(mission.id)}/detections/${encodeURIComponent(detectionId)}/verify`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verification_status: verificationStatus,
          reviewer_note: reviewerNote,
        }),
      },
    );
  }

  return {
    ...mission,
    detections: mission.detections.map((d) =>
      d.id === detectionId
        ? {
            ...d,
            verification_status: verificationStatus,
            notes: reviewerNote ? `${d.notes} [Operator: ${reviewerNote}]` : d.notes,
          }
        : d,
    ),
  };
}

export async function approveOrRegeneratePlan(
  mission: Mission,
  approvePlan: boolean,
  backendConnected: boolean,
): Promise<GeminiRescuePlan> {
  if (backendConnected) {
    return fetchJson<GeminiRescuePlan>(
      `/api/missions/${encodeURIComponent(mission.id)}/agents/plan?approve_plan=${approvePlan}`,
      { method: 'POST' },
    );
  }

  return {
    ...mission.rescue_plan,
    approved_by_operator: approvePlan ? true : mission.rescue_plan.approved_by_operator,
    approved_at: approvePlan ? new Date().toISOString() : mission.rescue_plan.approved_at,
  };
}

export async function runResourceAllocation(
  mission: Mission,
  payload: ResourceAllocationRequest,
  backendConnected: boolean,
): Promise<ResourceAllocationResponse> {
  if (backendConnected) {
    return fetchJson<ResourceAllocationResponse>('/api/resources/allocate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }
  return computeResourceAllocation(mission, payload);
}

export async function uploadMissionFiles(
  missionName: string,
  mediaFile: File,
  beforeImage: File | null,
  telemetryCsv: File | null,
): Promise<{ mission: Mission; warnings: string[] }> {
  const form = new FormData();
  form.append('mission_name', missionName);
  form.append('media_file', mediaFile);
  if (beforeImage) {
    form.append('before_image', beforeImage);
  }
  if (telemetryCsv) {
    form.append('telemetry_csv', telemetryCsv);
  }

  return fetchJson<{ mission: Mission; warnings: string[] }>('/api/missions/upload', {
    method: 'POST',
    body: form,
  });
}

export async function fetchEvaluationStatus(): Promise<EvaluationStatusResponse | null> {
  try {
    return await fetchJson<EvaluationStatusResponse>('/api/evaluation/status');
  } catch {
    return null;
  }
}
