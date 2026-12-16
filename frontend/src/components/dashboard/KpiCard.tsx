import type { LucideIcon } from 'lucide-react'

import { CountUp } from '@/components/reactbits/CountUp'
import { SpotlightCard } from '@/components/reactbits/SpotlightCard'

interface KpiCardProps {
  label: string
  value: number
  helper?: string
  icon: LucideIcon
  tone?: 'neutral' | 'success' | 'warning' | 'danger'
}

const ICON_TONE = {
  neutral: 'bg-slate-100 text-slate-700',
  success: 'bg-emerald-50 text-emerald-700',
  warning: 'bg-amber-50 text-amber-700',
  danger: 'bg-rose-50 text-rose-700',
}

export function KpiCard({
  label,
  value,
  helper,
  icon: Icon,
  tone = 'neutral',
}: KpiCardProps) {
  return (
    <SpotlightCard className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
            <CountUp to={value} />
          </p>
          {helper && <p className="mt-1 text-xs text-slate-500">{helper}</p>}
        </div>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${ICON_TONE[tone]}`}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </SpotlightCard>
  )
}
