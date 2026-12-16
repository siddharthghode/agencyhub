import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Eye, Plus, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'

import { ticketsApi } from '@/api/tickets'
import { DataTable, type Column } from '@/components/common/DataTable'
import { PageHeader } from '@/components/common/PageHeader'
import { Pagination } from '@/components/common/Pagination'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { StatusBadge } from '@/components/common/StatusBadge'
import { FadeContent } from '@/components/reactbits/FadeContent'
import { TicketFormModal } from '@/components/tickets/TicketFormModal'
import { useDebounce } from '@/hooks/useDebounce'
import type { Ticket, TicketCategory, TicketPriority, TicketStatus } from '@/types/api'
import { formatDateTime, getApiErrorMessage } from '@/utils/format'

export function TicketsPage() {
  const [searchParams] = useSearchParams()
  const [search, setSearch] = useState(searchParams.get('search') ?? '')
  const [statusFilter, setStatusFilter] = useState<TicketStatus | ''>('')
  const [priorityFilter, setPriorityFilter] = useState<TicketPriority | ''>('')
  const [categoryFilter, setCategoryFilter] = useState<TicketCategory | ''>('')
  const [ordering, setOrdering] = useState('-created_at')
  const [page, setPage] = useState(1)
  const [createOpen, setCreateOpen] = useState(false)

  const debouncedSearch = useDebounce(search)

  const ticketsQuery = useQuery({
    queryKey: [
      'tickets',
      {
        page,
        search: debouncedSearch,
        status: statusFilter,
        priority: priorityFilter,
        category: categoryFilter,
        ordering,
      },
    ],
    queryFn: () =>
      ticketsApi.list({
        page,
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        category: categoryFilter || undefined,
        ordering,
      }),
  })

  const columns: Column<Ticket>[] = [
    {
      key: 'title',
      header: 'Ticket',
      render: (ticket) => (
        <div>
          <Link
            to={`/tickets/${ticket.id}`}
            className="font-medium text-slate-900 hover:text-indigo-600"
          >
            {ticket.title}
          </Link>
          <p className="text-xs text-slate-500">
            {ticket.related_client_name || ticket.related_server_name || 'General'}
          </p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (ticket) => <span className="text-xs font-medium text-slate-700">{ticket.category}</span>,
    },
    {
      key: 'priority',
      header: 'Priority',
      sortKey: 'priority',
      render: (ticket) => <StatusBadge value={ticket.priority} />,
    },
    {
      key: 'status',
      header: 'Status',
      sortKey: 'status',
      render: (ticket) => <StatusBadge value={ticket.status} />,
    },
    {
      key: 'assigned_to',
      header: 'Assignee',
      render: (ticket) => (
        <span className="text-xs text-slate-600">
          {ticket.assigned_to_detail
            ? `${ticket.assigned_to_detail.first_name} ${ticket.assigned_to_detail.last_name}`
            : 'Unassigned'}
        </span>
      ),
    },
    {
      key: 'created_at',
      header: 'Created',
      sortKey: 'created_at',
      render: (ticket) => (
        <span className="text-xs text-slate-500">{formatDateTime(ticket.created_at)}</span>
      ),
    },
    {
      key: 'actions',
      header: 'View',
      className: 'text-right',
      render: (ticket) => (
        <Link
          to={`/tickets/${ticket.id}`}
          aria-label={`View ticket ${ticket.title}`}
          className="inline-flex rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <Eye className="h-4 w-4" />
        </Link>
      ),
    },
  ]

  const results = ticketsQuery.data?.results ?? []
  const totalCount = ticketsQuery.data?.count ?? 0

  return (
    <FadeContent className="space-y-5">
      <PageHeader
        title="Support Tickets"
        subtitle="Track client incidents, infrastructure alerts, assignments, and resolution history."
        actions={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
            New Ticket
          </button>
        }
      />

      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 lg:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            placeholder="Search tickets..."
            aria-label="Search tickets"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as TicketStatus | '')
              setPage(1)
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="ON_HOLD">On Hold</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value as TicketPriority | '')
              setPage(1)
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">All Priorities</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="CRITICAL">Critical</option>
          </select>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value as TicketCategory | '')
              setPage(1)
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">All Categories</option>
            <option value="WEBSITE">Website</option>
            <option value="SERVER">Server</option>
            <option value="SECURITY">Security</option>
            <option value="NETWORK">Network</option>
            <option value="SOFTWARE">Software</option>
            <option value="HARDWARE">Hardware</option>
            <option value="OTHER">Other</option>
          </select>
        </div>
      </div>

      {ticketsQuery.isLoading ? (
        <LoadingState label="Loading support tickets..." />
      ) : ticketsQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(ticketsQuery.error, 'Failed to load tickets.')}
          onRetry={() => ticketsQuery.refetch()}
        />
      ) : results.length === 0 ? (
        <EmptyState
          title="No tickets found"
          description="No support tickets match your current search or filter criteria."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <DataTable
            columns={columns}
            data={results}
            keyExtractor={(t) => t.id}
            ordering={ordering}
            onSortChange={setOrdering}
          />
          <Pagination page={page} totalCount={totalCount} onPageChange={setPage} />
        </div>
      )}

      <TicketFormModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </FadeContent>
  )
}
