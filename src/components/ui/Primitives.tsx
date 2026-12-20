import React from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Circle,
  CircleDot,
  Clock,
} from 'lucide-react';
import type { TopicStatus } from '../../types/study';

export const STATUS_META: Record<
  TopicStatus,
  {
    colorHex: string;
    textClass: string;
    barClass: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  Mastered: {
    colorHex: '#10B981',
    textClass: 'text-emerald-600 dark:text-emerald-400',
    barClass: 'bg-emerald-500',
    shortLabel: 'Mastered',
    icon: CheckCircle2,
  },
  Studied: {
    colorHex: '#3B82F6',
    textClass: 'text-blue-600 dark:text-blue-400',
    barClass: 'bg-blue-500',
    shortLabel: 'Studied',
    icon: BookOpen,
  },
  'Studied partially': {
    colorHex: '#F59E0B',
    textClass: 'text-amber-600 dark:text-amber-400',
    barClass: 'bg-amber-500',
    shortLabel: 'Partial',
    icon: CircleDot,
  },
  'Not revised': {
    colorHex: '#8B5CF6',
    textClass: 'text-violet-600 dark:text-violet-400',
    barClass: 'bg-violet-500',
    shortLabel: 'Not revised',
    icon: Clock,
  },
  'Not started': {
    colorHex: '#64748B',
    textClass: 'text-slate-500 dark:text-slate-400',
    barClass: 'bg-slate-400 dark:bg-slate-600',
    shortLabel: 'Not started',
    icon: Circle,
  },
};

export function Surface({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white dark:border-slate-800/80 dark:bg-[#0F1830] ${className}`}
    >
      {children}
    </div>
  );
}

export function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h2>
        {description && (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function PageHeading({
  title,
  subtitle,
  action,
  sampleNotice = false,
}: {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
  sampleNotice?: boolean;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 border-b border-slate-200 pb-5 dark:border-slate-800/80 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-[28px]">
          {title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {subtitle}
          {sampleNotice && (
            <>
              {' '}
              <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              {' '}
              <span className="text-amber-600 dark:text-amber-400">
                Sample demonstration data
              </span>
            </>
          )}
        </p>
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2.5">{action}</div>}
    </div>
  );
}

export function ProgressBar({
  value,
  colorHex,
  heightClass = 'h-2',
  label,
}: {
  value: number;
  colorHex?: string;
  heightClass?: string;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      className={`w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800 ${heightClass}`}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label ?? `Progress ${clamped}%`}
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ease-out ${
          colorHex ? '' : 'bg-gradient-to-r from-[#3B82F6] to-[#8B5CF6]'
        }`}
        style={{
          width: `${clamped}%`,
          ...(colorHex ? { backgroundColor: colorHex } : {}),
        }}
      />
    </div>
  );
}

export function StatusText({ status }: { status: TopicStatus }) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.textClass}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      {status}
    </span>
  );
}

export function EmptyState({
  icon: Icon = AlertCircle,
  title,
  description,
  action,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-6 py-12 text-center dark:border-slate-700/80 dark:bg-[#0B1224]/60">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg bg-slate-200/70 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-600 dark:text-slate-400">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-12 w-full animate-pulse rounded-lg bg-slate-200/70 dark:bg-slate-800/70"
        />
      ))}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = false,
  confirmDisabled = false,
  cancelDisabled = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  confirmDisabled?: boolean;
  cancelDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-[#0F1830]">
        <h3
          id="confirm-dialog-title"
          className="text-base font-semibold text-slate-900 dark:text-white"
        >
          {title}
        </h3>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{description}</p>
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={cancelDisabled}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={confirmDisabled}
            className={`rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors ${
              destructive
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-[#3B82F6] hover:bg-[#2563EB]'
            } disabled:cursor-not-allowed disabled:opacity-60`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
