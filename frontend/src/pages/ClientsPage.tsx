import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, Eye, Pencil, Plus, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'

import { clientsApi } from '@/api/clients'
import { ClientFormModal } from '@/components/clients/ClientFormModal'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { DataTable, type Column } from '@/components/common/DataTable'
import { PageHeader } from '@/components/common/PageHeader'
import { Pagination } from '@/components/common/Pagination'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { StatusBadge } from '@/components/common/StatusBadge'
import { FadeContent } from '@/components/reactbits/FadeContent'
import { useAuth } from '@/features/auth/AuthContext'
import { useDebounce } from '@/hooks/useDebounce'
import type { Client, ClientStatus } from '@/types/api'
import { formatDate, getApiErrorMessage } from '@/utils/format'

export function ClientsPage() {
  const { hasRole } = useAuth()
  const canEdit = hasRole('ADMIN', 'MANAGER')
  const queryClient = useQueryClient()
  const [searchParams] = useSearchParams()

  const [search, setSearch] = useState(searchParams.get('search') ?? '')
  const [statusFilter, setStatusFilter] = useState<ClientStatus | ''>('')
  const [ordering, setOrdering] = useState('company_name')
  const [page, setPage] = useState(1)

  const [formOpen, setFormOpen] = useState(false)
  const [editingClient, setEditingClient] = useState<Client | null>(null)
  const [archivingClient, setArchivingClient] = useState<Client | null>(null)

  const debouncedSearch = useDebounce(search)

  const clientsQuery = useQuery({
    queryKey: ['clients', { page, search: debouncedSearch, status: statusFilter, ordering }],
    queryFn: () =>
      clientsApi.list({
        page,
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        ordering,
      }),
  })

  const archiveMutation = useMutation({
    mutationFn: (id: string) => clientsApi.archive(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] })
      toast.success('Client archived.')
      setArchivingClient(null)
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to archive client.')),
  })

  const columns: Column<Client>[] = [
    {
      key: 'company',
      header: 'Company',
      sortKey: 'company_name',
      render: (client) => (
        <div>
          <Link
            to={`/clients/${client.id}`}
            className="font-medium text-slate-900 hover:text-indigo-600"
          >
            {client.company_name}
          </Link>
          <p className="text-xs text-slate-500">{client.industry || 'General'}</p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      render: (client) => (
        <div>
          <p className="text-xs font-medium text-slate-800">{client.contact_person}</p>
          <p className="text-xs text-slate-500">{client.email}</p>
        </div>
      ),
    },
    {
      key: 'websites',
      header: 'Websites',
      render: (client) => (
        <span className="text-xs font-medium tabular-nums text-slate-700">
          {client.websites_count}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortKey: 'status',
      render: (client) => <StatusBadge value={client.status} />,
    },
    {
      key: 'created_at',
      header: 'Created',
      sortKey: 'created_at',
      render: (client) => <span className="text-xs text-slate-500">{formatDate(client.created_at)}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (client) => (
        <div className="flex items-center justify-end gap-1">
          <Link
            to={`/clients/${client.id}`}
            aria-label={`View ${client.company_name}`}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <Eye className="h-4 w-4" />
          </Link>
          {canEdit && (
            <>
              <button
                type="button"
                aria-label={`Edit ${client.company_name}`}
                onClick={() => {
                  setEditingClient(client)
                  setFormOpen(true)
                }}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <Pencil className="h-4 w-4" />
              </button>
              {client.status !== 'ARCHIVED' && (
                <button
                  type="button"
                  aria-label={`Archive ${client.company_name}`}
                  onClick={() => setArchivingClient(client)}
                  className="rounded-md p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                >
                  <Archive className="h-4 w-4" />
                </button>
              )}
            </>
          )}
        </div>
      ),
    },
  ]

  const results = clientsQuery.data?.results ?? []
  const totalCount = clientsQuery.data?.count ?? 0

  return (
    <FadeContent className="space-y-5">
      <PageHeader
        title="Clients"
        subtitle="Manage client organizations, contacts, and account statuses."
        actions={
          canEdit && (
            <button
              type="button"
              onClick={() => {
                setEditingClient(null)
                setFormOpen(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              New Client
            </button>
          )
        }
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
            placeholder="Search company or contact..."
            aria-label="Search clients"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="client-status-filter" className="text-xs font-medium text-slate-500">
            Status
          </label>
          <select
            id="client-status-filter"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as ClientStatus | '')
              setPage(1)
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </div>
      </div>

      {clientsQuery.isLoading ? (
        <LoadingState label="Loading clients..." />
      ) : clientsQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(clientsQuery.error, 'Failed to load clients.')}
          onRetry={() => clientsQuery.refetch()}
        />
      ) : results.length === 0 ? (
        <EmptyState
          title="No clients found"
          description="No client records match your current search or filter criteria."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <DataTable
            columns={columns}
            data={results}
            keyExtractor={(c) => c.id}
            ordering={ordering}
            onSortChange={setOrdering}
          />
          <Pagination page={page} totalCount={totalCount} onPageChange={setPage} />
        </div>
      )}

      <ClientFormModal
        open={formOpen}
        client={editingClient}
        onClose={() => setFormOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(archivingClient)}
        title="Archive Client"
        message={`Archive "${archivingClient?.company_name}"? Archived clients remain in historical records and preserve associated websites.`}
        confirmLabel="Archive Client"
        isLoading={archiveMutation.isPending}
        onCancel={() => setArchivingClient(null)}
        onConfirm={() => archivingClient && archiveMutation.mutate(archivingClient.id)}
      />
    </FadeContent>
  )
}
