import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Box } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'

import { infrastructureApi } from '@/api/infrastructure'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { StatusBadge } from '@/components/common/StatusBadge'
import { FadeContent } from '@/components/reactbits/FadeContent'
import { formatDateTime, getApiErrorMessage } from '@/utils/format'

export function ServerDetailPage() {
  const { id = '' } = useParams()

  const serverQuery = useQuery({
    queryKey: ['servers', id],
    queryFn: () => infrastructureApi.getServer(id),
    enabled: Boolean(id),
  })

  if (serverQuery.isLoading) {
    return <LoadingState label="Loading server metadata..." />
  }

  if (serverQuery.isError || !serverQuery.data) {
    return (
      <ErrorState
        message={getApiErrorMessage(serverQuery.error, 'Server not found.')}
        onRetry={() => serverQuery.refetch()}
      />
    )
  }

  const server = serverQuery.data

  return (
    <FadeContent className="space-y-6">
      <Link
        to="/infrastructure"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Infrastructure
      </Link>

      <PageHeader
        title={server.name}
        subtitle={`${server.provider} · ${server.region || 'Default region'} · ${server.operating_system}`}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge value={server.environment} />
            <StatusBadge value={server.status} />
          </div>
        }
      />

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Network &amp; Identity</h2>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Public IP</dt>
              <dd className="mt-0.5 font-mono text-xs text-slate-900">{server.public_ip || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Private IP</dt>
              <dd className="mt-0.5 font-mono text-xs text-slate-900">
                {server.private_ip || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Instance Type</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{server.instance_type || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Updated</dt>
              <dd className="mt-0.5 text-xs text-slate-700">{formatDateTime(server.updated_at)}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Allocated Capacity</h2>
          <dl className="mt-4 grid grid-cols-3 gap-4 text-sm">
            <div>
              <dt className="text-xs text-slate-500">vCPU Cores</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">
                {server.cpu_cores}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Memory</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">
                {server.memory_gb} GB
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Storage</dt>
              <dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">
                {server.storage_gb} GB
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Associated Services ({server.services.length})
            </h2>
            <p className="text-xs text-slate-500">
              Registered container and host services running on this server.
            </p>
          </div>
        </div>

        {server.services.length === 0 ? (
          <EmptyState
            title="No services registered"
            description="No container or system services have been registered on this host yet."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-2.5">Service</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Port</th>
                  <th className="px-4 py-2.5">Container</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {server.services.map((svc) => (
                  <tr key={svc.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                        <Box className="h-3.5 w-3.5 text-slate-400" />
                        {svc.name}
                      </div>
                      {svc.description && (
                        <p className="mt-0.5 text-xs text-slate-500">{svc.description}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{svc.service_type}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">{svc.port}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {svc.container_name || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={svc.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </FadeContent>
  )
}
