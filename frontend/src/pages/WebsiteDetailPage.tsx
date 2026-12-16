import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ExternalLink, Lock, LockOpen } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'

import { websitesApi } from '@/api/websites'
import { PageHeader } from '@/components/common/PageHeader'
import { ErrorState, LoadingState } from '@/components/common/StateViews'
import { StatusBadge } from '@/components/common/StatusBadge'
import { FadeContent } from '@/components/reactbits/FadeContent'
import { WordPressIntegrationPanel } from '@/components/wordpress/WordPressIntegrationPanel'
import { formatDate, formatDateTime, getApiErrorMessage } from '@/utils/format'

export function WebsiteDetailPage() {
  const { id = '' } = useParams()

  const websiteQuery = useQuery({
    queryKey: ['websites', id],
    queryFn: () => websitesApi.get(id),
    enabled: Boolean(id),
  })

  if (websiteQuery.isLoading) {
    return <LoadingState label="Loading website details..." />
  }

  if (websiteQuery.isError || !websiteQuery.data) {
    return (
      <ErrorState
        message={getApiErrorMessage(websiteQuery.error, 'Website not found.')}
        onRetry={() => websiteQuery.refetch()}
      />
    )
  }

  const site = websiteQuery.data

  return (
    <FadeContent className="space-y-6">
      <Link
        to="/websites"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Websites
      </Link>

      <PageHeader
        title={site.name}
        subtitle={`${site.domain} · Managed for ${site.client_name}`}
        actions={<StatusBadge value={site.deployment_status} />}
      />

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Hosting &amp; Stack</h2>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Client</dt>
              <dd className="mt-0.5 font-medium">
                <Link to={`/clients/${site.client}`} className="text-indigo-600 hover:underline">
                  {site.client_name}
                </Link>
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Website Type</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{site.website_type}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">CMS Type</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{site.cms_type}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Hosting Provider</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{site.hosting_provider || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Server IP</dt>
              <dd className="mt-0.5 font-mono text-xs text-slate-900">{site.server_ip || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Repository</dt>
              <dd className="mt-0.5">
                {site.repository_url ? (
                  <a
                    href={site.repository_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                  >
                    Open Repo
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <span className="text-xs text-slate-500">—</span>
                )}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">SSL &amp; Domain Registration</h2>
          <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs text-slate-500">SSL Status</dt>
              <dd className="mt-0.5 inline-flex items-center gap-1.5 font-medium text-slate-900">
                {site.ssl_enabled ? (
                  <>
                    <Lock className="h-3.5 w-3.5 text-emerald-600" />
                    Enabled
                  </>
                ) : (
                  <>
                    <LockOpen className="h-3.5 w-3.5 text-rose-500" />
                    Disabled
                  </>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">SSL Expiry</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {formatDate(site.ssl_expiry_date)}
                {site.ssl_days_remaining !== null && (
                  <span className="ml-1.5 text-xs text-slate-500">
                    ({site.ssl_days_remaining}d)
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Domain Expiry</dt>
              <dd className="mt-0.5 font-medium text-slate-900">
                {formatDate(site.domain_expiry_date)}
                {site.domain_days_remaining !== null && (
                  <span className="ml-1.5 text-xs text-slate-500">
                    ({site.domain_days_remaining}d)
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Last Updated</dt>
              <dd className="mt-0.5 text-xs text-slate-700">{formatDateTime(site.updated_at)}</dd>
            </div>
          </dl>
        </div>
      </div>

      {site.cms_type === 'WORDPRESS' && <WordPressIntegrationPanel website={site} />}
    </FadeContent>
  )
}
