const TONE_MAP: Record<string, string> = {
  ACTIVE: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  SENT: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  CONNECTED: 'border-emerald-200 bg-emerald-50 text-emerald-700',

  PROCESSING: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  PENDING: 'border-amber-200 bg-amber-50 text-amber-700',
  SUPPRESSED: 'border-orange-200 bg-orange-50 text-orange-700',

  FAILED: 'border-rose-200 bg-rose-50 text-rose-700',
  INACTIVE: 'border-slate-200 bg-slate-100 text-slate-600',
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
