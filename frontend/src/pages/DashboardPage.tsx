import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  AppWindow,
  CheckCircle2,
  MailWarning,
  Send,
  XCircle,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { dashboardApi } from '@/api/dashboard'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { StatusBadge } from '@/components/common/StatusBadge'
import { KpiCard } from '@/components/dashboard/KpiCard'
import { BlurText } from '@/components/reactbits/BlurText'
import { FadeContent } from '@/components/reactbits/FadeContent'
import { SpotlightCard } from '@/components/reactbits/SpotlightCard'
import { formatDateTime, getApiErrorMessage } from '@/utils/format'

const DELIVERY_STATUS_COLORS: Record<string, string> = {
  SENT: '#059669',
  PENDING: '#d97706',
  PROCESSING: '#4f46e5',
  FAILED: '#e11d48',
  SUPPRESSED: '#ea580c',
}

export function DashboardPage() {
  const dashboardQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => dashboardApi.getMetrics(),
  })

  if (dashboardQuery.isLoading) {
    return <LoadingState label="Loading CloudNotify delivery overview..." />
  }

  if (dashboardQuery.isError || !dashboardQuery.data) {
    return (
      <ErrorState
        message={getApiErrorMessage(dashboardQuery.error, 'Failed to fetch dashboard metrics.')}
        onRetry={() => dashboardQuery.refetch()}
      />
    )
  }

  const { summary, charts, applications, recent_deliveries } = dashboardQuery.data

  return (
    <FadeContent className="space-y-6">
      <PageHeader
        title={<BlurText>Notification Delivery Overview</BlurText>}
        subtitle="Multi-tenant application registrations, queued notification events, and Amazon SES delivery health."
        actions={
          <Link
            to="/applications"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Send className="h-3.5 w-3.5" />
            Manage Applications
          </Link>
        }
      />

      <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Registered Applications"
          value={summary.total_applications}
          helper={`${summary.active_applications} active`}
          icon={AppWindow}
        />
        <KpiCard
          label="Total Events"
          value={summary.total_events}
          helper={`${summary.pending_events} pending · ${summary.processing_events} processing`}
          icon={Activity}
          tone="neutral"
        />
        <KpiCard
          label="Successful Emails"
          value={summary.successful_emails}
          helper="Accepted by Amazon SES"
          icon={CheckCircle2}
          tone="success"
        />
        <KpiCard
          label="Failed Emails"
          value={summary.failed_emails}
          helper={`${summary.suppressed_emails} suppressed addresses`}
          icon={summary.failed_emails > 0 ? XCircle : MailWarning}
          tone={summary.failed_emails > 0 ? 'danger' : 'warning'}
        />
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <SpotlightCard className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Delivery Status Breakdown</h2>
              <p className="text-xs text-slate-500">Email outcomes across Amazon SES workers</p>
            </div>
            <Link to="/deliveries" className="text-xs font-medium text-indigo-600 hover:underline">
              View delivery logs
            </Link>
          </div>
          {charts.deliveries_by_status.length === 0 ? (
            <EmptyState
              title="No deliveries yet"
              description="Queue a notification event to view SES delivery breakdowns."
            />
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={charts.deliveries_by_status}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {charts.deliveries_by_status.map((entry) => (
                      <Cell
                        key={entry.label}
                        fill={DELIVERY_STATUS_COLORS[entry.label] ?? '#475569'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SpotlightCard>

        <SpotlightCard className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Top Event Types</h2>
              <p className="text-xs text-slate-500">Most frequent notification event triggers</p>
            </div>
            <a
              href="/api/docs/"
              target="_blank"
              rel="noreferrer"
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              Swagger API Docs
            </a>
          </div>
          {charts.events_by_type.length === 0 ? (
            <EmptyState
              title="No events recorded"
              description="POST /api/events/ payloads will appear here by event_type."
            />
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={charts.events_by_type}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </SpotlightCard>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <SpotlightCard className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Registered Applications</h2>
            <Link to="/applications" className="text-xs font-medium text-indigo-600 hover:underline">
              All applications
            </Link>
          </div>
          {applications.length === 0 ? (
            <p className="text-xs text-slate-500">No applications registered yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="pb-2 font-medium">Application</th>
                    <th className="pb-2 font-medium">Key Prefix</th>
                    <th className="pb-2 font-medium">Status</th>
                    <th className="pb-2 text-right font-medium">Events</th>
                    <th className="pb-2 text-right font-medium">Sent</th>
                    <th className="pb-2 text-right font-medium">Failed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {applications.map((app) => (
                    <tr key={app.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 pr-2">
                        <p className="font-medium text-slate-900">{app.name}</p>
                        <p className="text-[11px] text-slate-500">{app.owner}</p>
                      </td>
                      <td className="py-2.5 pr-2 font-mono text-[11px] text-slate-600">
                        {app.key_prefix}…
                      </td>
                      <td className="py-2.5 pr-2">
                        <StatusBadge value={app.is_active ? 'ACTIVE' : 'INACTIVE'} />
                      </td>
                      <td className="py-2.5 text-right tabular-nums text-slate-700">
                        {app.events_count}
                      </td>
                      <td className="py-2.5 text-right tabular-nums text-emerald-700">
                        {app.sent_count}
                      </td>
                      <td className="py-2.5 text-right tabular-nums text-rose-600">
                        {app.failed_count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SpotlightCard>

        <SpotlightCard className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Delivery Logs</h2>
            <Link to="/deliveries" className="text-xs font-medium text-indigo-600 hover:underline">
              View all logs
            </Link>
          </div>
          {recent_deliveries.length === 0 ? (
            <p className="text-xs text-slate-500">No delivery records recorded yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recent_deliveries.slice(0, 8).map((item) => (
                <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-900">
                        {item.recipient_email}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {item.application_name} · {item.event_type} · {item.subject}
                      </p>
                    </div>
                    <StatusBadge value={item.status} />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="truncate font-mono">
                      {item.provider_message_id || item.error_code || `Attempts: ${item.attempt_count}`}
                    </span>
                    <span>{formatDateTime(item.sent_at ?? item.created_at)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SpotlightCard>
      </section>
    </FadeContent>
  )
}
