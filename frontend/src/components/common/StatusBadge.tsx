const TONE_MAP: Record<string, string> = {
  // Positive / Active
  ACTIVE: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  RUNNING: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  COMPLETED: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  RESOLVED: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  LOW: 'border-slate-200 bg-slate-100 text-slate-700',

  // Warning / In Progress
  IN_PROGRESS: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  DEPLOYING: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  OPEN: 'border-blue-200 bg-blue-50 text-blue-700',
  PENDING: 'border-amber-200 bg-amber-50 text-amber-700',
  MAINTENANCE: 'border-amber-200 bg-amber-50 text-amber-700',
  ON_HOLD: 'border-amber-200 bg-amber-50 text-amber-700',
  DEGRADED: 'border-amber-200 bg-amber-50 text-amber-700',
  MEDIUM: 'border-amber-200 bg-amber-50 text-amber-700',
  HIGH: 'border-orange-200 bg-orange-50 text-orange-700',

  // Negative / Critical
  FAILED: 'border-rose-200 bg-rose-50 text-rose-700',
  CRITICAL: 'border-rose-200 bg-rose-50 text-rose-700',
  STOPPED: 'border-rose-200 bg-rose-50 text-rose-700',

  // Neutral / Archived
  INACTIVE: 'border-slate-200 bg-slate-100 text-slate-600',
  ARCHIVED: 'border-slate-200 bg-slate-100 text-slate-600',
  CLOSED: 'border-slate-200 bg-slate-100 text-slate-600',
  UNKNOWN: 'border-slate-200 bg-slate-100 text-slate-600',

  // Environments
  PRODUCTION: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  STAGING: 'border-amber-200 bg-amber-50 text-amber-700',
  DEVELOPMENT: 'border-slate-200 bg-slate-100 text-slate-700',
}

interface StatusBadgeProps {
  value: string
  className?: string
}

export function StatusBadge({ value, className = '' }: StatusBadgeProps) {
  const tone = TONE_MAP[value] ?? 'border-slate-200 bg-slate-100 text-slate-700'
  const label = value.replaceAll('_', ' ')
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium tracking-tight ${tone} ${className}`}
    >
      {label}
    </span>
  )
}
