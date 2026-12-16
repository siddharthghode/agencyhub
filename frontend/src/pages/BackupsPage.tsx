import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { DatabaseBackup, Info, Search } from 'lucide-react'

import { backupsApi } from '@/api/backups'
import { DataTable, type Column } from '@/components/common/DataTable'
import { PageHeader } from '@/components/common/PageHeader'
import { Pagination } from '@/components/common/Pagination'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { StatusBadge } from '@/components/common/StatusBadge'
import { FadeContent } from '@/components/reactbits/FadeContent'
import { useDebounce } from '@/hooks/useDebounce'
import type { Backup, BackupStatus, BackupType } from '@/types/api'
import { formatBytes, formatDateTime, getApiErrorMessage } from '@/utils/format'

export function BackupsPage() {
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<BackupType | ''>('')
  const [statusFilter, setStatusFilter] = useState<BackupStatus | ''>('')
  const [ordering, setOrdering] = useState('-created_at')
  const [page, setPage] = useState(1)

  const debouncedSearch = useDebounce(search)

  const backupsQuery = useQuery({
    queryKey: [
      'backups',
      { page, search: debouncedSearch, backup_type: typeFilter, status: statusFilter, ordering },
    ],
    queryFn: () =>
      backupsApi.list({
        page,
        search: debouncedSearch || undefined,
        backup_type: typeFilter || undefined,
        status: statusFilter || undefined,
        ordering,
      }),
  })

  const columns: Column<Backup>[] = [
    {
      key: 'name',
      header: 'Backup Record',
      render: (b) => (
        <div>
          <p className="inline-flex items-center gap-1.5 font-medium text-slate-900">
            <DatabaseBackup className="h-3.5 w-3.5 text-slate-400" />
            {b.name}
          </p>
          <p className="max-w-xs truncate font-mono text-xs text-slate-500">{b.storage_location}</p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type / Provider',
      render: (b) => (
        <div>
          <p className="text-xs font-medium text-slate-800">{b.backup_type}</p>
          <p className="text-xs text-slate-500">{b.storage_provider}</p>
        </div>
      ),
    },
    {
      key: 'target',
      header: 'Website / Server',
      render: (b) => (
        <span className="text-xs text-slate-700">
          {b.related_website_domain || b.related_server_name || '—'}
        </span>
      ),
    },
    {
      key: 'size',
      header: 'File Size',
      sortKey: 'file_size',
      render: (b) => (
        <span className="text-xs tabular-nums text-slate-700">{formatBytes(b.file_size)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortKey: 'status',
      render: (b) => <StatusBadge value={b.status} />,
    },
    {
      key: 'created_at',
      header: 'Created',
      sortKey: 'created_at',
      render: (b) => <span className="text-xs text-slate-500">{formatDateTime(b.created_at)}</span>,
    },
    {
      key: 'completed_at',
      header: 'Completed',
      sortKey: 'completed_at',
      render: (b) => (
        <span className="text-xs text-slate-500">{formatDateTime(b.completed_at)}</span>
      ),
    },
  ]

  const results = backupsQuery.data?.results ?? []
  const totalCount = backupsQuery.data?.count ?? 0

  return (
    <FadeContent className="space-y-5">
      <PageHeader
        title="Backups"
        subtitle="Audit log of database, website, and server backup metadata records."
      />

      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        <p>
          Displaying backup metadata records tracked by the API. Automated S3 backup execution and
          restore workflows are scheduled for a later infrastructure phase.
        </p>
      </div>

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
            placeholder="Search backup name or path..."
            aria-label="Search backups"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by backup type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as BackupType | '')
              setPage(1)
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">All Types</option>
            <option value="DATABASE">Database</option>
            <option value="WEBSITE">Website</option>
            <option value="FILES">Files</option>
            <option value="FULL">Full</option>
          </select>

          <select
            aria-label="Filter by backup status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as BackupStatus | '')
              setPage(1)
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="COMPLETED">Completed</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="PENDING">Pending</option>
            <option value="FAILED">Failed</option>
          </select>
        </div>
      </div>

      {backupsQuery.isLoading ? (
        <LoadingState label="Loading backup records..." />
      ) : backupsQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(backupsQuery.error, 'Failed to load backup metadata.')}
          onRetry={() => backupsQuery.refetch()}
        />
      ) : results.length === 0 ? (
        <EmptyState
          title="No backup records found"
          description="No backup metadata entries match your current filter selection."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <DataTable
            columns={columns}
            data={results}
            keyExtractor={(b) => b.id}
            ordering={ordering}
            onSortChange={setOrdering}
          />
          <Pagination page={page} totalCount={totalCount} onPageChange={setPage} />
        </div>
      )}
    </FadeContent>
  )
}
