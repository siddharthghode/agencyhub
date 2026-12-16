import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  FolderTree,
  Link2,
  Link2Off,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { wordpressApi } from '@/api/wordpress'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { StatusBadge } from '@/components/common/StatusBadge'
import { WordPressPostModal } from '@/components/wordpress/WordPressPostModal'
import { useAuth } from '@/features/auth/AuthContext'
import { useDebounce } from '@/hooks/useDebounce'
import { wordPressConnectSchema, type WordPressConnectFormValues } from '@/schemas'
import type { Website, WordPressPost } from '@/types/api'
import { formatDateTime, getApiErrorMessage } from '@/utils/format'

function stripHtmlPreview(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

interface WordPressIntegrationPanelProps {
  website: Website
}

export function WordPressIntegrationPanel({ website }: WordPressIntegrationPanelProps) {
  const { hasRole } = useAuth()
  const queryClient = useQueryClient()

  const canManage = hasRole('ADMIN', 'MANAGER')
  const canView = hasRole('ADMIN', 'MANAGER', 'DEVELOPER')

  const [activeTab, setActiveTab] = useState<'posts' | 'pages' | 'categories'>('posts')
  const [postSearch, setPostSearch] = useState('')
  const [postStatusFilter, setPostStatusFilter] = useState('')
  const [postPage, setPostPage] = useState(1)
  const [postModalOpen, setPostModalOpen] = useState(false)
  const [editingPost, setEditingPost] = useState<WordPressPost | null>(null)
  const [disconnectOpen, setDisconnectOpen] = useState(false)

  const debouncedSearch = useDebounce(postSearch)

  const siteQuery = useQuery({
    queryKey: ['wordpress', 'site', website.id],
    queryFn: async () => {
      const res = await wordpressApi.listSites({ website: website.id })
      return res.results[0] ?? null
    },
    enabled: canView,
  })

  const wpSite = siteQuery.data ?? null

  const categoriesQuery = useQuery({
    queryKey: ['wordpress', 'categories', wpSite?.id],
    queryFn: () => wordpressApi.listCategories(wpSite!.id),
    enabled: Boolean(wpSite && wpSite.connection_status === 'CONNECTED' && canView),
  })

  const postsQuery = useQuery({
    queryKey: [
      'wordpress',
      'posts',
      wpSite?.id,
      { page: postPage, search: debouncedSearch, status: postStatusFilter },
    ],
    queryFn: () =>
      wordpressApi.listPosts(wpSite!.id, {
        page: postPage,
        per_page: 10,
        search: debouncedSearch || undefined,
        status: postStatusFilter || undefined,
      }),
    enabled: Boolean(wpSite && wpSite.connection_status === 'CONNECTED' && canView),
  })

  const pagesQuery = useQuery({
    queryKey: ['wordpress', 'pages', wpSite?.id],
    queryFn: () => wordpressApi.listPages(wpSite!.id),
    enabled: Boolean(
      wpSite && wpSite.connection_status === 'CONNECTED' && canView && activeTab === 'pages',
    ),
  })

  const connectForm = useForm<WordPressConnectFormValues>({
    resolver: zodResolver(wordPressConnectSchema),
    defaultValues: {
      site_url: `https://${website.domain}`,
      username: '',
      application_password: '',
    },
  })

  const connectMutation = useMutation({
    mutationFn: async (values: WordPressConnectFormValues) => {
      const created = await wordpressApi.connectSite({
        website: website.id,
        site_url: values.site_url,
        username: values.username,
        application_password: values.application_password,
      })
      try {
        return await wordpressApi.verifySite(created.id)
      } catch {
        // Keep saved connection so user can inspect the verification error & retry.
        return created
      }
    },
    onSuccess: (site) => {
      connectForm.setValue('application_password', '')
      queryClient.invalidateQueries({ queryKey: ['wordpress', 'site', website.id] })
      if (site.connection_status === 'CONNECTED') {
        toast.success('WordPress site connected and verified.')
      } else {
        toast.warning('Connection saved; click Verify Connection to check credentials.')
      }
    },
    onError: (err) => {
      connectForm.setValue('application_password', '')
      toast.error(getApiErrorMessage(err, 'Failed to connect WordPress site.'))
    },
  })

  const verifyMutation = useMutation({
    mutationFn: (siteId: string) => wordpressApi.verifySite(siteId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wordpress', 'site', website.id] })
      toast.success('WordPress connection verified.')
    },
    onError: (err) => {
      queryClient.invalidateQueries({ queryKey: ['wordpress', 'site', website.id] })
      toast.error(getApiErrorMessage(err, 'Verification failed.'))
    },
  })

  const disconnectMutation = useMutation({
    mutationFn: (siteId: string) => wordpressApi.disconnectSite(siteId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wordpress', 'site', website.id] })
      setDisconnectOpen(false)
      toast.success('WordPress integration disconnected.')
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to disconnect site.')),
  })

  if (!canView) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-4 w-4 text-slate-400" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">WordPress Integration</h2>
            <p className="mt-1 text-xs text-slate-500">
              WordPress integration and content controls are restricted to administrators,
              managers, and read-only developers.
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (siteQuery.isLoading) {
    return <LoadingState label="Loading WordPress integration..." />
  }

  if (siteQuery.isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(siteQuery.error, 'Failed to load WordPress integration.')}
        onRetry={() => siteQuery.refetch()}
      />
    )
  }

  const categories = categoriesQuery.data?.results ?? []
  const posts = postsQuery.data?.results ?? []
  const pages = pagesQuery.data?.results ?? []

  return (
    <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">WordPress CMS Integration</h2>
            {wpSite && <StatusBadge value={wpSite.connection_status} />}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {wpSite
              ? `${wpSite.site_title || wpSite.site_url} · Authenticated as ${wpSite.username}`
              : 'Connect via WordPress REST API and Application Password.'}
          </p>
        </div>

        {wpSite && canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={verifyMutation.isPending}
              onClick={() => verifyMutation.mutate(wpSite.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${verifyMutation.isPending ? 'animate-spin' : ''}`}
              />
              Verify Connection
            </button>
            <button
              type="button"
              onClick={() => setDisconnectOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
            >
              <Link2Off className="h-3.5 w-3.5" />
              Disconnect
            </button>
          </div>
        )}
      </div>

      {!wpSite ? (
        canManage ? (
          <form
            onSubmit={connectForm.handleSubmit((v) => connectMutation.mutate(v))}
            className="space-y-4"
            noValidate
          >
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label htmlFor="wp_site_url" className="block text-xs font-medium text-slate-700">
                  WordPress Site URL *
                </label>
                <input
                  id="wp_site_url"
                  placeholder="https://example.com"
                  {...connectForm.register('site_url')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
                {connectForm.formState.errors.site_url && (
                  <p className="mt-1 text-xs text-rose-600">
                    {connectForm.formState.errors.site_url.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="wp_username" className="block text-xs font-medium text-slate-700">
                  WordPress Username *
                </label>
                <input
                  id="wp_username"
                  placeholder="agency-editor"
                  {...connectForm.register('username')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
                {connectForm.formState.errors.username && (
                  <p className="mt-1 text-xs text-rose-600">
                    {connectForm.formState.errors.username.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="wp_app_password" className="block text-xs font-medium text-slate-700">
                  Application Password *
                </label>
                <input
                  id="wp_app_password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="xxxx xxxx xxxx xxxx"
                  {...connectForm.register('application_password')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
                {connectForm.formState.errors.application_password && (
                  <p className="mt-1 text-xs text-rose-600">
                    {connectForm.formState.errors.application_password.message}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <p className="text-xs text-slate-500">
                Credentials are encrypted at rest on the server and never stored in the browser.
              </p>
              <button
                type="submit"
                disabled={connectMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <Link2 className="h-3.5 w-3.5" />
                {connectMutation.isPending ? 'Connecting...' : 'Connect WordPress'}
              </button>
            </div>
          </form>
        ) : (
          <EmptyState
            title="WordPress not connected"
            description="An administrator or manager must connect this website's WordPress REST API first."
          />
        )
      ) : (
        <div className="space-y-5">
          <dl className="grid gap-4 rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-slate-500">REST Endpoint Base</dt>
              <dd className="mt-0.5 truncate font-mono text-slate-900">{wpSite.site_url}/wp-json/wp/v2/</dd>
            </div>
            <div>
              <dt className="text-slate-500">Site Title</dt>
              <dd className="mt-0.5 font-medium text-slate-900">{wpSite.site_title || '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Last Verified</dt>
              <dd className="mt-0.5 inline-flex items-center gap-1 text-slate-700">
                {wpSite.connection_status === 'CONNECTED' && (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                )}
                {formatDateTime(wpSite.last_verified_at)}
              </dd>
            </div>
          </dl>

          {wpSite.last_error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              Last connection error: {wpSite.last_error}
            </div>
          )}

          {wpSite.connection_status === 'CONNECTED' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('posts')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                      activeTab === 'posts'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Posts
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('pages')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                      activeTab === 'pages'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Pages
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('categories')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                      activeTab === 'categories'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Categories ({categories.length})
                  </button>
                </div>

                {activeTab === 'posts' && canManage && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPost(null)
                      setPostModalOpen(true)
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Post
                  </button>
                )}
              </div>

              {activeTab === 'posts' && (
                <div className="space-y-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1 sm:max-w-xs">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        value={postSearch}
                        onChange={(e) => {
                          setPostSearch(e.target.value)
                          setPostPage(1)
                        }}
                        placeholder="Search WordPress posts..."
                        aria-label="Search WordPress posts"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs focus:border-indigo-500 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <select
                      aria-label="Filter WordPress posts by status"
                      value={postStatusFilter}
                      onChange={(e) => {
                        setPostStatusFilter(e.target.value)
                        setPostPage(1)
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                    >
                      <option value="">All Statuses</option>
                      <option value="publish">Published</option>
                      <option value="draft">Draft</option>
                      <option value="pending">Pending</option>
                      <option value="private">Private</option>
                    </select>
                  </div>

                  {postsQuery.isLoading ? (
                    <LoadingState label="Fetching WordPress posts..." />
                  ) : postsQuery.isError ? (
                    <ErrorState
                      message={getApiErrorMessage(postsQuery.error, 'Failed to fetch posts.')}
                      onRetry={() => postsQuery.refetch()}
                    />
                  ) : posts.length === 0 ? (
                    <EmptyState
                      title="No WordPress posts found"
                      description="No posts matched the current filters."
                    />
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {posts.map((post) => (
                        <div
                          key={post.id}
                          className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <p className="truncate text-sm font-medium text-slate-900">
                                {post.title || '(Untitled)'}
                              </p>
                              <StatusBadge
                                value={post.status === 'publish' ? 'ACTIVE' : post.status.toUpperCase()}
                              />
                            </div>
                            {post.excerpt && (
                              <p className="mt-1 line-clamp-1 text-xs text-slate-500">
                                {stripHtmlPreview(post.excerpt)}
                              </p>
                            )}
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              Modified {formatDateTime(post.modified)}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {post.link && (
                              <a
                                href={post.link}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
                              >
                                View
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPost(post)
                                  setPostModalOpen(true)
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {postsQuery.data && postsQuery.data.total_pages > 1 && (
                    <div className="flex items-center justify-end gap-2 text-xs">
                      <button
                        type="button"
                        disabled={postPage <= 1}
                        onClick={() => setPostPage((p) => p - 1)}
                        className="rounded-md border border-slate-200 px-2.5 py-1 disabled:opacity-45"
                      >
                        Previous
                      </button>
                      <span className="text-slate-600">
                        Page {postPage} of {postsQuery.data.total_pages}
                      </span>
                      <button
                        type="button"
                        disabled={postPage >= postsQuery.data.total_pages}
                        onClick={() => setPostPage((p) => p + 1)}
                        className="rounded-md border border-slate-200 px-2.5 py-1 disabled:opacity-45"
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'pages' && (
                <div>
                  {pagesQuery.isLoading ? (
                    <LoadingState label="Fetching WordPress pages..." />
                  ) : pagesQuery.isError ? (
                    <ErrorState
                      message={getApiErrorMessage(pagesQuery.error, 'Failed to fetch pages.')}
                      onRetry={() => pagesQuery.refetch()}
                    />
                  ) : pages.length === 0 ? (
                    <EmptyState title="No pages found" description="No WordPress pages returned." />
                  ) : (
                    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {pages.map((p) => (
                        <li key={p.id} className="flex items-center justify-between p-3 text-xs">
                          <div>
                            <p className="font-medium text-slate-900">{p.title || '(Untitled)'}</p>
                            <p className="text-slate-500">/{p.slug}</p>
                          </div>
                          <StatusBadge value={p.status === 'publish' ? 'ACTIVE' : p.status.toUpperCase()} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {activeTab === 'categories' && (
                <div>
                  {categoriesQuery.isLoading ? (
                    <LoadingState label="Fetching categories..." />
                  ) : categories.length === 0 ? (
                    <EmptyState
                      title="No categories found"
                      description="No WordPress categories returned."
                    />
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {categories.map((cat) => (
                        <span
                          key={cat.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700"
                        >
                          <FolderTree className="h-3.5 w-3.5 text-slate-400" />
                          <span className="font-medium">{cat.name}</span>
                          <span className="text-slate-400">({cat.count})</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <EmptyState
              title="Verification required"
              description="Click Verify Connection to test credentials and unlock WordPress content management."
            />
          )}
        </div>
      )}

      {wpSite && (
        <>
          <WordPressPostModal
            open={postModalOpen}
            siteId={wpSite.id}
            post={editingPost}
            categories={categories}
            onClose={() => setPostModalOpen(false)}
          />
          <ConfirmDialog
            open={disconnectOpen}
            title="Disconnect WordPress Site"
            message="Disconnect this WordPress integration and delete the stored Application Password from AgencyHub?"
            confirmLabel="Disconnect"
            isLoading={disconnectMutation.isPending}
            onCancel={() => setDisconnectOpen(false)}
            onConfirm={() => disconnectMutation.mutate(wpSite.id)}
          />
        </>
      )}
    </div>
  )
}
