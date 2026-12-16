import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Cpu, Eye, HardDrive, Search, Server as ServerIcon } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'

import { infrastructureApi } from '@/api/infrastructure'
import { DataTable, type Column } from '@/components/common/DataTable'
import { PageHeader } from '@/components/common/PageHeader'
import { Pagination } from '@/components/common/Pagination'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { StatusBadge } from '@/components/common/StatusBadge'
import { FadeContent } from '@/components/reactbits/FadeContent'
import { useDebounce } from '@/hooks/useDebounce'
import type { ResourceStatus, Server, ServerEnvironment } from '@/types/api'
import { getApiErrorMessage } from '@/utils/format'

export function InfrastructurePage() {
  const [searchParams] = useSearchParams()
  const [search, setSearch] = useState(searchParams.get('search') ?? '')
  const [envFilter, setEnvFilter] = useState<ServerEnvironment | ''>('')
  const [statusFilter, setStatusFilter] = useState<ResourceStatus | ''>('')
  const [ordering, setOrdering] = useState('name')
  const [page, setPage] = useState(1)

  const debouncedSearch = useDebounce(search)

  const serversQuery = useQuery({
    queryKey: [
      'servers',
      { page, search: debouncedSearch, environment: envFilter, status: statusFilter, ordering },
    ],
    queryFn: () =>
      infrastructureApi.listServers({
        page,
        search: debouncedSearch || undefined,
        environment: envFilter || undefined,
        status: statusFilter || undefined,
        ordering,
      }),
  })

  const columns: Column<Server>[] = [
    {
      key: 'name',
      header: 'Server',
      sortKey: 'name',
      render: (srv) => (
        <div>
          <Link
            to={`/infrastructure/${srv.id}`}
            className="inline-flex items-center gap-1.5 font-medium text-slate-900 hover:text-indigo-600"
          >
            <ServerIcon className="h-3.5 w-3.5 text-slate-400" />
            {srv.name}
          </Link>
          <p className="text-xs text-slate-500">{srv.operating_system}</p>
        </div>
      ),
    },
    {
      key: 'provider',
      header: 'Provider / Region',
      render: (srv) => (
        <div>
          <p className="text-xs font-medium text-slate-800">{srv.provider}</p>
          <p className="text-xs text-slate-500">
            {srv.region || '—'} · {srv.instance_type || '—'}
          </p>
        </div>
      ),
    },
    {
      key: 'ips',
      header: 'IP Addresses',
      render: (srv) => (
        <div className="font-mono text-xs">
          <p className="text-slate-800">Pub: {srv.public_ip || '—'}</p>
          <p className="text-slate-500">Priv: {srv.private_ip || '—'}</p>
        </div>
      ),
    },
    {
      key: 'resources',
      header: 'Compute',
      render: (srv) => (
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1">
            <Cpu className="h-3.5 w-3.5 text-slate-400" />
            {srv.cpu_cores}C / {srv.memory_gb}G
          </span>
          <span className="inline-flex items-center gap-1">
            <HardDrive className="h-3.5 w-3.5 text-slate-400" />
            {srv.storage_gb}G
          </span>
        </div>
      ),
    },
    {
      key: 'environment',
      header: 'Environment',
      sortKey: 'environment',
      render: (srv) => <StatusBadge value={srv.environment} />,
    },
    {
      key: 'services',
      header: 'Services',
      render: (srv) => (
        <span className="text-xs font-medium tabular-nums text-slate-700">
          {srv.services_count}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortKey: 'status',
      render: (srv) => <StatusBadge value={srv.status} />,
    },
    {
      key: 'actions',
      header: 'Details',
      className: 'text-right',
      render: (srv) => (
        <Link
          to={`/infrastructure/${srv.id}`}
          aria-label={`View ${srv.name}`}
          className="inline-flex rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <Eye className="h-4 w-4" />
        </Link>
      ),
    },
  ]

  const results = serversQuery.data?.results ?? []
  const totalCount = serversQuery.data?.count ?? 0

  return (
    <FadeContent className="space-y-5">
      <PageHeader
        title="Infrastructure"
        subtitle="Tracked server inventory, environments, and registered services metadata."
      />

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="Search server name, IP, OS..."
            aria-label="Search servers"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by environment"
            value={envFilter}
            onChange={(e) => {
              setEnvFilter(e.target.value as ServerEnvironment | '')
              setPage(1)
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Environments</option>
            <option value="PRODUCTION">Production</option>
            <option value="STAGING">Staging</option>
            <option value="DEVELOPMENT">Development</option>
          </select>

          <select
            aria-label="Filter by server status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as ResourceStatus | '')
              setPage(1)
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="RUNNING">Running</option>
            <option value="DEGRADED">Degraded</option>
            <option value="STOPPED">Stopped</option>
            <option value="UNKNOWN">Unknown</option>
          </select>
        </div>
      </div>

      {serversQuery.isLoading ? (
        <LoadingState label="Loading infrastructure inventory..." />
      ) : serversQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(serversQuery.error, 'Failed to load servers.')}
          onRetry={() => serversQuery.refetch()}
        />
      ) : results.length === 0 ? (
        <EmptyState
          title="No servers found"
          description="No registered servers match your current search or filter settings."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <DataTable
            columns={columns}
            data={results}
            keyExtractor={(s) => s.id}
            ordering={ordering}
            onSortChange={setOrdering}
          />
          <Pagination page={page} totalCount={totalCount} onPageChange={setPage} />
        </div>
      )}
    </FadeContent>
  )
}
