import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  AlertOctagon,
  CheckCircle2,
  DatabaseBackup,
  Globe,
  LifeBuoy,
  Server as ServerIcon,
  Users,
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

import { backupsApi } from '@/api/backups'
import { dashboardApi } from '@/api/dashboard'
import { infrastructureApi } from '@/api/infrastructure'
import { ticketsApi } from '@/api/tickets'
import { websitesApi } from '@/api/websites'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { StatusBadge } from '@/components/common/StatusBadge'
import { KpiCard } from '@/components/dashboard/KpiCard'
import { FadeContent } from '@/components/reactbits/FadeContent'
import { formatBytes, formatDateTime, getApiErrorMessage } from '@/utils/format'

const PRIORITY_COLORS: Record<string, string> = {
  LOW: '#64748b',
  MEDIUM: '#d97706',
  HIGH: '#ea580c',
  CRITICAL: '#e11d48',
}

const WEBSITE_STATUS_COLORS: Record<string, string> = {
  ACTIVE: '#059669',
  MAINTENANCE: '#d97706',
  DEPLOYING: '#4f46e5',
  INACTIVE: '#64748b',
  FAILED: '#e11d48',
}

export function DashboardPage() {
  const dashboardQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => dashboardApi.getMetrics(),
  })

  const websitesQuery = useQuery({
    queryKey: ['websites', 'dashboard-status'],
    queryFn: () => websitesApi.list({ page_size: 100 }),
  })

  const ticketsQuery = useQuery({
    queryKey: ['tickets', 'dashboard-recent'],
    queryFn: () => ticketsApi.list({ page_size: 5, ordering: '-created_at' }),
  })

  const backupsQuery = useQuery({
    queryKey: ['backups', 'dashboard-recent'],
    queryFn: () => backupsApi.list({ page_size: 5, ordering: '-created_at' }),
  })

  const serversQuery = useQuery({
    queryKey: ['servers', 'dashboard-overview'],
    queryFn: () => infrastructureApi.listServers({ page_size: 5 }),
  })

  const websiteStatusData = useMemo(() => {
    const items = websitesQuery.data?.results ?? []
    const counts = new Map<string, number>()
    for (const site of items) {
      counts.set(site.deployment_status, (counts.get(site.deployment_status) ?? 0) + 1)
    }
    return Array.from(counts.entries()).map(([label, count]) => ({ label, count }))
  }, [websitesQuery.data])

  if (dashboardQuery.isLoading) {
    return <LoadingState label="Loading platform overview..." />
  }

  if (dashboardQuery.isError || !dashboardQuery.data) {
    return (
      <ErrorState
        message={getApiErrorMessage(dashboardQuery.error, 'Failed to fetch dashboard metrics.')}
        onRetry={() => dashboardQuery.refetch()}
      />
    )
  }

  const { summary, charts } = dashboardQuery.data
  const recentTickets = ticketsQuery.data?.results ?? []
  const recentBackups = backupsQuery.data?.results ?? []
  const servers = serversQuery.data?.results ?? []

  return (
    <FadeContent className="space-y-6">
      <PageHeader
        title="Platform Overview"
        subtitle="Operational metrics across agency clients, websites, servers, tickets, and backups."
      />

      <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <KpiCard label="Total Clients" value={summary.total_clients} icon={Users} />
        <KpiCard
          label="Websites"
          value={summary.total_websites}
          helper={`${summary.active_websites} active deployments`}
          icon={Globe}
          tone="success"
        />
        <KpiCard
          label="Servers"
          value={summary.total_servers}
          helper={`${summary.running_servers} running`}
          icon={ServerIcon}
          tone="success"
        />
        <KpiCard
          label="Open Tickets"
          value={summary.open_tickets}
          helper={`${summary.critical_tickets} critical unresolved`}
          icon={summary.critical_tickets > 0 ? AlertOctagon : LifeBuoy}
          tone={summary.critical_tickets > 0 ? 'danger' : 'warning'}
        />
        <KpiCard
          label="Successful Backups"
          value={summary.successful_backups}
          helper={`${summary.failed_backups} failed`}
          icon={summary.failed_backups > 0 ? XCircle : CheckCircle2}
          tone={summary.failed_backups > 0 ? 'warning' : 'success'}
        />
      </section>

      <section className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
          <p className="text-xs text-slate-500">Active Websites</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
            {summary.active_websites}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
          <p className="text-xs text-slate-500">Running Servers</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">
            {summary.running_servers}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
          <p className="text-xs text-slate-500">Critical Tickets</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-rose-600">
            {summary.critical_tickets}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
          <p className="text-xs text-slate-500">Failed Backups</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-rose-600">
            {summary.failed_backups}
          </p>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Website Status Distribution</h2>
              <p className="text-xs text-slate-500">Deployment state across managed websites</p>
            </div>
            <Link to="/websites" className="text-xs font-medium text-indigo-600 hover:underline">
              View websites
            </Link>
          </div>
          {websitesQuery.isLoading ? (
            <LoadingState label="Loading website breakdown..." />
          ) : websiteStatusData.length === 0 ? (
            <EmptyState
              title="No websites yet"
              description="Add client websites to track deployment statuses."
            />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={websiteStatusData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {websiteStatusData.map((entry) => (
                      <Cell
                        key={entry.label}
                        fill={WEBSITE_STATUS_COLORS[entry.label] ?? '#475569'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Ticket Priority Distribution</h2>
              <p className="text-xs text-slate-500">Support workload grouped by severity</p>
            </div>
            <Link to="/tickets" className="text-xs font-medium text-indigo-600 hover:underline">
              View tickets
            </Link>
          </div>
          {charts.tickets_by_priority.length === 0 ? (
            <EmptyState
              title="No support tickets"
              description="Ticket priority metrics appear once tickets are logged."
            />
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={charts.tickets_by_priority}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {charts.tickets_by_priority.map((entry) => (
                      <Cell
                        key={entry.label}
                        fill={PRIORITY_COLORS[entry.label] ?? '#475569'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Support Tickets</h2>
            <Link to="/tickets" className="text-xs font-medium text-indigo-600 hover:underline">
              All tickets
            </Link>
          </div>
          {ticketsQuery.isLoading ? (
            <p className="text-xs text-slate-500">Loading tickets...</p>
          ) : recentTickets.length === 0 ? (
            <p className="text-xs text-slate-500">No support tickets recorded yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentTickets.map((ticket) => (
                <li key={ticket.id} className="py-2.5 first:pt-0 last:pb-0">
                  <Link
                    to={`/tickets/${ticket.id}`}
                    className="block rounded-md transition-colors hover:bg-slate-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-medium text-slate-900">{ticket.title}</p>
                      <StatusBadge value={ticket.priority} />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span>{ticket.category}</span>
                      <StatusBadge value={ticket.status} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Backup Activity</h2>
            <Link to="/backups" className="text-xs font-medium text-indigo-600 hover:underline">
              All backups
            </Link>
          </div>
          {backupsQuery.isLoading ? (
            <p className="text-xs text-slate-500">Loading backups...</p>
          ) : recentBackups.length === 0 ? (
            <p className="text-xs text-slate-500">No backup records found.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentBackups.map((backup) => (
                <li key={backup.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 truncate text-xs font-medium text-slate-900">
                      <DatabaseBackup className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{backup.name}</span>
                    </span>
                    <StatusBadge value={backup.status} />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {backup.backup_type} · {formatBytes(backup.file_size)}
                    </span>
                    <span>{formatDateTime(backup.created_at)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Infrastructure Overview</h2>
            <Link
              to="/infrastructure"
              className="text-xs font-medium text-indigo-600 hover:underline"
            >
              All servers
            </Link>
          </div>
          {serversQuery.isLoading ? (
            <p className="text-xs text-slate-500">Loading servers...</p>
          ) : servers.length === 0 ? (
            <p className="text-xs text-slate-500">No servers registered yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {servers.map((server) => (
                <li key={server.id} className="py-2.5 first:pt-0 last:pb-0">
                  <Link
                    to={`/infrastructure/${server.id}`}
                    className="block rounded-md transition-colors hover:bg-slate-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-medium text-slate-900">{server.name}</p>
                      <StatusBadge value={server.status} />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        {server.provider} · {server.region || '—'}
                      </span>
                      <span>
                        {server.cpu_cores} vCPU · {server.memory_gb} GB
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </FadeContent>
  )
}
