import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { SeverityLevel, VerificationStatus } from '../types/rescue';

export function getSeverityFromScore(score: number): SeverityLevel {
  if (score >= 80) return 'critical';
  if (score >= 65) return 'high';
  if (score >= 45) return 'warning';
  return 'safe';
}

const SEVERITY_META: Record<
  SeverityLevel,
  { label: string; classes: string; Icon: React.FC<{ className?: string }> }
> = {
  critical: {
    label: 'CRITICAL',
    classes: 'bg-red-950/80 text-red-200 border-red-500/70',
    Icon: AlertOctagon,
  },
  high: {
    label: 'HIGH PRIORITY',
    classes: 'bg-orange-950/80 text-orange-200 border-orange-500/70',
    Icon: ShieldAlert,
  },
  warning: {
    label: 'WARNING',
    classes: 'bg-yellow-950/80 text-yellow-200 border-yellow-500/70',
    Icon: AlertTriangle,
  },
  safe: {
    label: 'LOW / SAFE',
    classes: 'bg-emerald-950/80 text-emerald-200 border-emerald-500/70',
    Icon: ShieldCheck,
  },
};

export const SeverityBadge: React.FC<{ level: SeverityLevel; score?: number }> = ({ level, score }) => {
  const meta = SEVERITY_META[level];
  const Icon = meta.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide ${meta.classes}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
      {typeof score === 'number' && <span className="font-mono">({score})</span>}
    </span>
  );
};

const VERIFICATION_META: Record<
  VerificationStatus,
  { label: string; classes: string; Icon: React.FC<{ className?: string }> }
> = {
  verified: {
    label: 'VERIFIED',
    classes: 'bg-sky-950/80 text-sky-200 border-sky-500/60',
    Icon: CheckCircle2,
  },
  unverified: {
    label: 'UNVERIFIED',
    classes: 'bg-slate-800 text-slate-200 border-slate-600',
    Icon: Clock,
  },
  needs_review: {
    label: 'NEEDS REVIEW',
    classes: 'bg-amber-950/80 text-amber-200 border-amber-500/60',
    Icon: HelpCircle,
  },
  rejected: {
    label: 'REJECTED',
    classes: 'bg-rose-950/80 text-rose-200 border-rose-500/60',
    Icon: XCircle,
  },
};

export const VerificationBadge: React.FC<{ status: VerificationStatus }> = ({ status }) => {
  const meta = VERIFICATION_META[status];
  const Icon = meta.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${meta.classes}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
};
