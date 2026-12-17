import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'

import { cloudNotifyApi } from '@/api/notifications'
import { DataTable, type Column } from '@/components/common/DataTable'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { StatusBadge } from '@/components/common/StatusBadge'
import { BlurText } from '@/components/reactbits/BlurText'
import { FadeContent } from '@/components/reactbits/FadeContent'
import type { NotificationDelivery } from '@/types/api'
import { formatDateTime, getApiErrorMessage } from '@/utils/format'

const STATUS_FILTERS = ['', 'SENT', 'PENDING', 'PROCESSING', 'FAILED', 'SUPPRESSED'] as const

export function DeliveriesPage() {
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [search, setSearch] = useState('')

  const deliveriesQuery = useQuery({
    queryKey: ['notifications', statusFilter, search],
    queryFn: () =>
      cloudNotifyApi.listNotifications({
        status: statusFilter || undefined,
        search: search.trim() || undefined,
        page_size: 50,
      }),
  })

  const columns: Column<NotificationDelivery>[] = [
    { key: 'event', header: 'Event #', render: (row) => `#${row.event}` },
    {
      key: 'app',
      header: 'Application / Event',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.application_name}</p>
          <p className="text-xs text-slate-500">{row.event_type}</p>
        </div>
      ),
    },
    {
      key: 'recipient',
      header: 'Recipient & Subject',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.recipient_email}</p>
          <p className="max-w-xs truncate text-xs text-slate-500">{row.subject}</p>
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (row) => <StatusBadge value={row.status} /> },
    {
      key: 'attempts',
      header: 'Attempts',
      render: (row) => `${row.attempt_count}/${row.max_retries + 1}`,
    },
    {
      key: 'provider_id',
      header: 'SES Message ID / Error',
      render: (row) => (
        <span className="font-mono text-xs text-slate-600">
          {row.provider_message_id || row.error_code || '—'}
        </span>
      ),
    },
    {
      key: 'timestamp',
      header: 'Updated',
      render: (row) => formatDateTime(row.sent_at ?? row.updated_at),
    },
  ]

  if (deliveriesQuery.isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(deliveriesQuery.error, 'Failed to load delivery logs.')}
        onRetry={() => deliveriesQuery.refetch()}
      />
    )
  }

  return (
    <FadeContent className="space-y-6">
      <PageHeader
        title={<BlurText>Recent Delivery Logs</BlurText>}
        subtitle="Audit Amazon SES delivery status, retry counts, and error codes."
        actions={
          <button
            type="button"
            onClick={() => deliveriesQuery.refetch()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st || 'ALL'}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === st
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {st || 'ALL'}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search recipient or SES ID..."
          className="w-64 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
        />
      </div>

      {deliveriesQuery.isLoading ? (
        <LoadingState label="Loading delivery logs..." />
      ) : (deliveriesQuery.data?.results ?? []).length === 0 ? (
        <EmptyState
          title="No delivery logs found"
          description="Delivery attempts will appear here once events are processed."
        />
      ) : (
        <DataTable
          columns={columns}
          data={deliveriesQuery.data?.results ?? []}
          keyExtractor={(row) => String(row.id)}
        />
      )}
    </FadeContent>
  )
}
