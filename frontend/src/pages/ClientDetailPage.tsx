import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Globe, Mail, MapPin, Phone, User } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'

import { clientsApi } from '@/api/clients'
import { websitesApi } from '@/api/websites'
import { PageHeader } from '@/components/common/PageHeader'
import { ErrorState, LoadingState } from '@/components/common/StateViews'
import { StatusBadge } from '@/components/common/StatusBadge'
import { FadeContent } from '@/components/reactbits/FadeContent'
import { formatDate, getApiErrorMessage } from '@/utils/format'

export function ClientDetailPage() {
  const { id = '' } = useParams()

  const clientQuery = useQuery({
    queryKey: ['clients', id],
    queryFn: () => clientsApi.get(id),
    enabled: Boolean(id),
  })

  const websitesQuery = useQuery({
    queryKey: ['websites', { client: id }],
    queryFn: () => websitesApi.list({ client: id, page_size: 50 }),
    enabled: Boolean(id),
  })

  if (clientQuery.isLoading) {
    return <LoadingState label="Loading client profile..." />
  }

  if (clientQuery.isError || !clientQuery.data) {
    return (
      <ErrorState
        message={getApiErrorMessage(clientQuery.error, 'Client not found.')}
        onRetry={() => clientQuery.refetch()}
      />
    )
  }

  const client = clientQuery.data
  const websites = websitesQuery.data?.results ?? []

  return (
    <FadeContent className="space-y-6">
      <div className="flex items-center gap-2">
        <Link
          to="/clients"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Clients
        </Link>
      </div>

      <PageHeader
        title={client.company_name}
        subtitle={`Industry: ${client.industry || 'General'} · Added ${formatDate(client.created_at)}`}
        actions={<StatusBadge value={client.status} />}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-1">
          <h2 className="text-sm font-semibold text-slate-900">Contact Information</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-start gap-2.5">
              <User className="mt-0.5 h-4 w-4 text-slate-400" />
              <div>
                <dt className="text-xs text-slate-500">Contact Person</dt>
                <dd className="font-medium text-slate-900">{client.contact_person}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Mail className="mt-0.5 h-4 w-4 text-slate-400" />
              <div>
                <dt className="text-xs text-slate-500">Email</dt>
                <dd className="font-medium text-slate-900">{client.email}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Phone className="mt-0.5 h-4 w-4 text-slate-400" />
              <div>
                <dt className="text-xs text-slate-500">Phone</dt>
                <dd className="font-medium text-slate-900">{client.phone || '—'}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 text-slate-400" />
              <div>
                <dt className="text-xs text-slate-500">Address</dt>
                <dd className="font-medium text-slate-900">{client.address || '—'}</dd>
              </div>
            </div>
          </dl>
          {client.notes && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="text-xs font-medium text-slate-500">Notes</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">{client.notes}</p>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Associated Websites ({websites.length})
            </h2>
            <Link to="/websites" className="text-xs font-medium text-indigo-600 hover:underline">
              Manage websites
            </Link>
          </div>
          {websitesQuery.isLoading ? (
            <p className="text-xs text-slate-500">Loading websites...</p>
          ) : websites.length === 0 ? (
            <p className="text-xs text-slate-500">No websites associated with this client yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {websites.map((site) => (
                <li key={site.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <Link
                      to={`/websites/${site.id}`}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-900 hover:text-indigo-600"
                    >
                      <Globe className="h-3.5 w-3.5 text-slate-400" />
                      {site.name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {site.domain} · {site.cms_type}
                    </p>
                  </div>
                  <StatusBadge value={site.deployment_status} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </FadeContent>
  )
}
