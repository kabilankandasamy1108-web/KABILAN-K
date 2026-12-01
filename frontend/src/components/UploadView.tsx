import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, FileSpreadsheet, FileUp, Image, Video } from 'lucide-react';
import { Mission, PublicConfig } from '../types/rescue';
import { uploadMissionFiles } from '../services/api';
import { sanitizeText, validateClientUploadFile } from '../utils/sanitize';
import { FALLBACK_DEMO_MISSION } from '../data/fallbackDemoMission';

interface UploadViewProps {
  config: PublicConfig;
  backendConnected: boolean;
  onMissionLoaded: (mission: Mission) => void;
}

export const UploadView: React.FC<UploadViewProps> = ({
  config,
  backendConnected,
  onMissionLoaded,
}) => {
  const [missionName, setMissionName] = useState('Sector 7 UAV Flood Recon');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [beforeFile, setBeforeFile] = useState<File | null>(null);
  const [telemetryFile, setTelemetryFile] = useState<File | null>(null);

  const [validationError, setValidationError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const handleMediaChange = (file: File | null) => {
    setValidationError(null);
    if (!file) {
      setMediaFile(null);
      return;
    }
    const err = validateClientUploadFile(file, { maxMb: config.max_upload_mb });
    if (err) {
      setValidationError(err);
      setMediaFile(null);
      return;
    }
    setMediaFile(file);
  };

  const handleBeforeChange = (file: File | null) => {
    setValidationError(null);
    if (!file) {
      setBeforeFile(null);
      return;
    }
    const err = validateClientUploadFile(file, {
      maxMb: config.max_upload_mb,
      imageOnly: true,
    });
    if (err) {
      setValidationError(`Before-disaster image error: ${err}`);
      setBeforeFile(null);
      return;
    }
    setBeforeFile(file);
  };

  const handleTelemetryChange = (file: File | null) => {
    setValidationError(null);
    if (!file) {
      setTelemetryFile(null);
      return;
    }
    const err = validateClientUploadFile(file, { maxMb: 2, csvOnly: true });
    if (err) {
      setValidationError(`Telemetry CSV error: ${err}`);
      setTelemetryFile(null);
      return;
    }
    setTelemetryFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    setWarnings([]);

    if (!mediaFile) {
      setValidationError('Please select a supported UAV video (.mp4/.mov/.webm) or image (.jpg/.png/.webp).');
      return;
    }

    const mediaErr = validateClientUploadFile(mediaFile, { maxMb: config.max_upload_mb });
    if (mediaErr) {
      setValidationError(mediaErr);
      return;
    }

    if (beforeFile) {
      const beforeErr = validateClientUploadFile(beforeFile, {
        maxMb: config.max_upload_mb,
        imageOnly: true,
      });
      if (beforeErr) {
        setValidationError(beforeErr);
        return;
      }
    }

    if (telemetryFile) {
      const csvErr = validateClientUploadFile(telemetryFile, { maxMb: 2, csvOnly: true });
      if (csvErr) {
        setValidationError(csvErr);
        return;
      }
    }

    setSubmitting(true);
    try {
      const cleanName = sanitizeText(missionName, 120) || 'Uploaded UAV Flood Survey';
      if (backendConnected) {
        const res = await uploadMissionFiles(cleanName, mediaFile, beforeFile, telemetryFile);
        setWarnings(res.warnings);
        onMissionLoaded(res.mission);
      } else {
        // Offline frontend-only deterministic demo fallback
        const localWarnings: string[] = [];
        if (!telemetryFile) {
          localWarnings.push(
            'No telemetry CSV uploaded; using fallback sector coordinates requiring operator review.',
          );
        }
        setWarnings(localWarnings);
        const simulated: Mission = {
          ...FALLBACK_DEMO_MISSION,
          id: `mission_local_${Date.now().toString(36)}`,
          name: cleanName,
          region: `Uploaded Media (${mediaFile.name}) — Local Demo Mode`,
          created_at: new Date().toISOString(),
        };
        onMissionLoaded(simulated);
      }
    } catch (err) {
      setValidationError(
        err instanceof Error ? err.message : 'Upload validation failed. Check file types and sizes.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold text-white">UAV &amp; Satellite Data Input</h1>
        <p className="text-sm text-slate-300">
          Upload drone video or post-disaster aerial imagery with optional baseline imagery and
          flight telemetry CSV. Unsupported file types and oversized payloads are strictly rejected.
        </p>
      </header>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        noValidate
        className="space-y-5 rounded-xl border border-command-border bg-command-panel p-6"
      >
        <div>
          <label htmlFor="mission-name-input" className="block text-xs font-semibold text-slate-200">
            Mission Name
          </label>
          <input
            id="mission-name-input"
            type="text"
            value={missionName}
            onChange={(e) => setMissionName(e.target.value)}
            maxLength={120}
            className="mt-1.5 w-full rounded-lg border border-command-border bg-command-elevated px-3 py-2 text-sm text-white"
          />
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {/* Required UAV Media */}
          <div className="rounded-lg border border-command-border bg-command-elevated p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-sky-300">
              <Video className="h-4 w-4" aria-hidden="true" />
              <span>1. UAV Video or Image *</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Allowed: .mp4, .mov, .webm, .jpg, .png, .webp (max {config.max_upload_mb} MB)
            </p>
            <label className="mt-3 block">
              <span className="sr-only">Select UAV video or post-disaster image</span>
              <input
                type="file"
                aria-label="UAV video or image file"
                accept=".mp4,.mov,.webm,.jpg,.jpeg,.png,.webp"
                onChange={(e) => handleMediaChange(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-sky-600 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-sky-500"
              />
            </label>
            {mediaFile && (
              <p className="mt-2 flex items-center gap-1 text-[11px] text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {mediaFile.name}
              </p>
            )}
          </div>

          {/* Optional Before-Disaster Image */}
          <div className="rounded-lg border border-command-border bg-command-elevated p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
              <Image className="h-4 w-4" aria-hidden="true" />
              <span>2. Before-Disaster Image</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Optional baseline (.jpg, .png, .webp) for multi-temporal damage delta
            </p>
            <label className="mt-3 block">
              <span className="sr-only">Select optional before-disaster image</span>
              <input
                type="file"
                aria-label="Optional before-disaster image"
                accept=".jpg,.jpeg,.png,.webp"
                onChange={(e) => handleBeforeChange(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-slate-700 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-slate-600"
              />
            </label>
            {beforeFile && (
              <p className="mt-2 flex items-center gap-1 text-[11px] text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {beforeFile.name}
              </p>
            )}
          </div>

          {/* Optional Drone Telemetry CSV */}
          <div className="rounded-lg border border-command-border bg-command-elevated p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              <span>3. Drone Telemetry CSV</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Optional .csv (`latitude, longitude, altitude_m, yaw_deg, pitch_deg, timestamp`)
            </p>
            <label className="mt-3 block">
              <span className="sr-only">Select optional drone telemetry CSV</span>
              <input
                type="file"
                aria-label="Optional drone telemetry CSV"
                accept=".csv"
                onChange={(e) => handleTelemetryChange(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-slate-700 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-slate-600"
              />
            </label>
            {telemetryFile && (
              <p className="mt-2 flex items-center gap-1 text-[11px] text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {telemetryFile.name}
              </p>
            )}
          </div>
        </div>

        {validationError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-500/70 bg-red-950/60 p-3 text-xs text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        )}

        {warnings.length > 0 && (
          <div
            role="status"
            className="rounded-lg border border-amber-500/60 bg-amber-950/50 p-3 text-xs text-amber-200"
          >
            <p className="font-semibold">Metadata Warnings:</p>
            <ul className="mt-1 list-disc pl-4">
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-command-border pt-4">
          <p className="text-xs text-slate-400">
            Security: Filenames, extensions, MIME types, and file sizes are validated before
            processing. Missing GPS metadata falls back safely for operator review.
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-60"
          >
            <FileUp className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'Analyzing Media…' : 'Analyze & Load in Dashboard'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
