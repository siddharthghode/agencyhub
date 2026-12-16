import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Eye, Lock, LockOpen, Pencil, Plus, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'

import { websitesApi } from '@/api/websites'
import { DataTable, type Column } from '@/components/common/DataTable'
import { PageHeader } from '@/components/common/PageHeader'
import { Pagination } from '@/components/common/Pagination'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { StatusBadge } from '@/components/common/StatusBadge'
import { FadeContent } from '@/components/reactbits/FadeContent'
import { WebsiteFormModal } from '@/components/websites/WebsiteFormModal'
import { useAuth } from '@/features/auth/AuthContext'
import { useDebounce } from '@/hooks/useDebounce'
import type { CMSType, DeploymentStatus, Website } from '@/types/api'
import { formatDate, getApiErrorMessage } from '@/utils/format'

function ExpiryCell({ date, daysRemaining }: { date: string | null; daysRemaining: number | null }) {
  if (!date) return <span className="text-xs text-slate-400">—</span>
  const isExpired = daysRemaining !== null && daysRemaining < 0
  const isSoon = daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= 30

  return (
    <div className="space-y-0.5">
      <p className="text-xs tabular-nums text-slate-700">{formatDate(date)}</p>
      {(isExpired || isSoon) && (
        <span
          className={`inline-flex items-center gap-1 text-[11px] font-medium ${
            isExpired ? 'text-rose-600' : 'text-amber-600'
          }`}
        >
          <AlertTriangle className="h-3 w-3" />
          {isExpired ? 'Expired' : `${daysRemaining}d left`}
        </span>
      )}
    </div>
  )
}

export function WebsitesPage() {
  const { hasRole } = useAuth()
  const canEdit = hasRole('ADMIN', 'MANAGER', 'DEVELOPER')
  const [searchParams] = useSearchParams()

  const [search, setSearch] = useState(searchParams.get('search') ?? '')
  const [cmsFilter, setCmsFilter] = useState<CMSType | ''>('')
  const [statusFilter, setStatusFilter] = useState<DeploymentStatus | ''>('')
  const [ordering, setOrdering] = useState('name')
  const [page, setPage] = useState(1)

  const [formOpen, setFormOpen] = useState(false)
  const [editingWebsite, setEditingWebsite] = useState<Website | null>(null)

  const debouncedSearch = useDebounce(search)

  const websitesQuery = useQuery({
    queryKey: [
      'websites',
      { page, search: debouncedSearch, cms_type: cmsFilter, deployment_status: statusFilter, ordering },
    ],
    queryFn: () =>
      websitesApi.list({
        page,
        search: debouncedSearch || undefined,
        cms_type: cmsFilter || undefined,
        deployment_status: statusFilter || undefined,
        ordering,
      }),
  })

  const columns: Column<Website>[] = [
    {
      key: 'name',
      header: 'Website',
      sortKey: 'name',
      render: (site) => (
        <div>
          <Link
            to={`/websites/${site.id}`}
            className="font-medium text-slate-900 hover:text-indigo-600"
          >
            {site.name}
          </Link>
          <p className="font-mono text-xs text-slate-500">{site.domain}</p>
        </div>
      ),
    },
    {
      key: 'client',
      header: 'Client',
      render: (site) => (
        <Link
          to={`/clients/${site.client}`}
          className="text-xs font-medium text-slate-700 hover:text-indigo-600"
        >
          {site.client_name}
        </Link>
      ),
    },
    {
      key: 'stack',
      header: 'CMS / Hosting',
      render: (site) => (
        <div>
          <p className="text-xs font-medium text-slate-800">{site.cms_type}</p>
          <p className="text-xs text-slate-500">{site.hosting_provider || '—'}</p>
        </div>
      ),
    },
    {
      key: 'ssl',
      header: 'SSL',
      sortKey: 'ssl_expiry_date',
      render: (site) => (
        <div className="flex items-start gap-1.5">
          {site.ssl_enabled ? (
            <Lock className="mt-0.5 h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <LockOpen className="mt-0.5 h-3.5 w-3.5 text-rose-500" />
          )}
          {site.ssl_enabled ? (
            <ExpiryCell date={site.ssl_expiry_date} daysRemaining={site.ssl_days_remaining} />
          ) : (
            <span className="text-xs text-rose-600">Disabled</span>
          )}
        </div>
      ),
    },
    {
      key: 'domain_expiry',
      header: 'Domain Expiry',
      sortKey: 'domain_expiry_date',
      render: (site) => (
        <ExpiryCell date={site.domain_expiry_date} daysRemaining={site.domain_days_remaining} />
      ),
    },
    {
      key: 'status',
      header: 'Deployment',
      render: (site) => <StatusBadge value={site.deployment_status} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (site) => (
        <div className="flex items-center justify-end gap-1">
          <Link
            to={`/websites/${site.id}`}
            aria-label={`View ${site.name}`}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <Eye className="h-4 w-4" />
          </Link>
          {canEdit && (
            <button
              type="button"
              aria-label={`Edit ${site.name}`}
              onClick={() => {
                setEditingWebsite(site)
                setFormOpen(true)
              }}
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ]

  const results = websitesQuery.data?.results ?? []
  const totalCount = websitesQuery.data?.count ?? 0

  return (
    <FadeContent className="space-y-5">
      <PageHeader
        title="Websites"
        subtitle="Inventory of client web properties, CMS stacks, and SSL/domain renewal dates."
        actions={
          canEdit && (
            <button
              type="button"
              onClick={() => {
                setEditingWebsite(null)
                setFormOpen(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-4 w-4" />
              New Website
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
            placeholder="Search domain, site, client..."
            aria-label="Search websites"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by CMS"
            value={cmsFilter}
            onChange={(e) => {
              setCmsFilter(e.target.value as CMSType | '')
              setPage(1)
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All CMS Types</option>
            <option value="WORDPRESS">WordPress</option>
            <option value="SHOPIFY">Shopify</option>
            <option value="REACT">React</option>
            <option value="CUSTOM">Custom</option>
          </select>

          <select
            aria-label="Filter by deployment status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as DeploymentStatus | '')
              setPage(1)
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="MAINTENANCE">Maintenance</option>
            <option value="DEPLOYING">Deploying</option>
            <option value="INACTIVE">Inactive</option>
            <option value="FAILED">Failed</option>
          </select>
        </div>
      </div>

      {websitesQuery.isLoading ? (
        <LoadingState label="Loading websites..." />
      ) : websitesQuery.isError ? (
        <ErrorState
          message={getApiErrorMessage(websitesQuery.error, 'Failed to load websites.')}
          onRetry={() => websitesQuery.refetch()}
        />
      ) : results.length === 0 ? (
        <EmptyState
          title="No websites found"
          description="No websites match your current search or filter settings."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <DataTable
            columns={columns}
            data={results}
            keyExtractor={(w) => w.id}
            ordering={ordering}
            onSortChange={setOrdering}
          />
          <Pagination page={page} totalCount={totalCount} onPageChange={setPage} />
        </div>
      )}

      <WebsiteFormModal
        open={formOpen}
        website={editingWebsite}
        onClose={() => setFormOpen(false)}
      />
    </FadeContent>
  )
}
