import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { authApi } from '@/api/auth'
import { wordpressApi } from '@/api/wordpress'
import { WordPressIntegrationPanel } from '@/components/wordpress/WordPressIntegrationPanel'
import type { UserRole, Website, WordPressPost, WordPressSite } from '@/types/api'
import { tokenStorage } from '@/utils/tokenStorage'

import { renderWithProviders } from './renderWithProviders'

const sampleWebsite: Website = {
  id: 'w-wp-1',
  client: 'c1',
  client_name: 'Northstar',
  name: 'Northstar Blog',
  domain: 'blog.northstar.test',
  website_type: 'BLOG',
  cms_type: 'WORDPRESS',
  hosting_provider: 'AWS',
  server_ip: '203.0.113.10',
  deployment_status: 'ACTIVE',
  ssl_enabled: true,
  ssl_expiry_date: '2027-02-01',
  ssl_days_remaining: 45,
  domain_expiry_date: '2027-08-01',
  domain_days_remaining: 220,
  repository_url: '',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
}

const sampleConnectedSite: WordPressSite = {
  id: 'wp-site-1',
  website: 'w-wp-1',
  website_domain: 'blog.northstar.test',
  website_name: 'Northstar Blog',
  site_url: 'https://blog.northstar.test',
  username: 'agency_bot',
  has_credentials: true,
  connection_status: 'CONNECTED',
  site_title: 'Northstar Editorial',
  site_description: 'Agency blog',
  wordpress_version: '6.7',
  last_verified_at: '2026-12-16T10:00:00Z',
  last_error: '',
  created_at: '2026-12-16T09:00:00Z',
  updated_at: '2026-12-16T10:00:00Z',
}

const samplePost: WordPressPost = {
  id: 101,
  title: 'Q4 Brand Strategy',
  slug: 'q4-brand-strategy',
  status: 'draft',
  link: 'https://blog.northstar.test/?p=101',
  excerpt: '<p>Strategy highlights</p>',
  content: '<p>Full content</p>',
  categories: [2],
  author: 1,
  date: '2026-12-16T09:30:00Z',
  modified: '2026-12-16T09:35:00Z',
}

function mockUserRole(role: UserRole) {
  tokenStorage.setTokens('access', 'refresh')
  vi.spyOn(authApi, 'refresh').mockResolvedValue({ access: 'access', refresh: 'refresh' })
  vi.spyOn(authApi, 'me').mockResolvedValue({
    id: 'u-1',
    email: `${role.toLowerCase()}@agencyhub.local`,
    first_name: role,
    last_name: 'User',
    role,
    avatar: null,
    is_active: true,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  })
}

describe('WordPressIntegrationPanel', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    tokenStorage.clear()
  })

  it('connects a WordPress site, verifies it, and clears application password input', async () => {
    const user = userEvent.setup()
    mockUserRole('MANAGER')

    vi.spyOn(wordpressApi, 'listSites').mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    })
    const connectSpy = vi.spyOn(wordpressApi, 'connectSite').mockResolvedValue({
      ...sampleConnectedSite,
      connection_status: 'PENDING',
    })
    const verifySpy = vi.spyOn(wordpressApi, 'verifySite').mockResolvedValue(sampleConnectedSite)

    renderWithProviders(<WordPressIntegrationPanel website={sampleWebsite} />)

    expect(await screen.findByLabelText(/wordpress site url/i)).toBeInTheDocument()

    await user.type(screen.getByLabelText(/wordpress username/i), 'agency_bot')
    const pwInput = screen.getByLabelText(/application password/i) as HTMLInputElement
    await user.type(pwInput, 'abcd efgh ijkl mnop')
    await user.click(screen.getByRole('button', { name: /connect wordpress/i }))

    await waitFor(() => {
      expect(connectSpy).toHaveBeenCalledWith({
        website: 'w-wp-1',
        site_url: 'https://blog.northstar.test',
        username: 'agency_bot',
        application_password: 'abcd efgh ijkl mnop',
      })
      expect(verifySpy).toHaveBeenCalledWith('wp-site-1')
    })

    expect(pwInput.value).toBe('')
    expect(window.sessionStorage.getItem('application_password')).toBeNull()
  })

  it('lists posts, creates a post, and edits/publishes a post for MANAGER', async () => {
    const user = userEvent.setup()
    mockUserRole('MANAGER')

    vi.spyOn(wordpressApi, 'listSites').mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [sampleConnectedSite],
    })
    vi.spyOn(wordpressApi, 'listCategories').mockResolvedValue({
      results: [{ id: 2, name: 'Marketing', slug: 'marketing', count: 4 }],
    })
    vi.spyOn(wordpressApi, 'listPosts').mockResolvedValue({
      count: 1,
      total_pages: 1,
      page: 1,
      per_page: 10,
      results: [samplePost],
    })
    const createPostSpy = vi.spyOn(wordpressApi, 'createPost').mockResolvedValue({
      ...samplePost,
      id: 102,
      title: 'New Launch Post',
    })
    const updatePostSpy = vi.spyOn(wordpressApi, 'updatePost').mockResolvedValue({
      ...samplePost,
      status: 'publish',
    })

    renderWithProviders(<WordPressIntegrationPanel website={sampleWebsite} />)

    expect(await screen.findByText('Q4 Brand Strategy')).toBeInTheDocument()
    expect(screen.getByText('CONNECTED')).toBeInTheDocument()

    // Create post
    await user.click(screen.getByRole('button', { name: /new post/i }))
    await user.type(screen.getByLabelText(/title \*/i), 'New Launch Post')
    await user.click(screen.getByRole('button', { name: /create post/i }))

    await waitFor(() => {
      expect(createPostSpy).toHaveBeenCalledTimes(1)
    })

    // Edit & publish existing post
    await user.click(screen.getByRole('button', { name: /^edit$/i }))
    await user.selectOptions(screen.getByLabelText(/^status$/i), 'publish')
    await user.click(screen.getByRole('button', { name: /update post/i }))

    await waitFor(() => {
      expect(updatePostSpy).toHaveBeenCalledWith(
        'wp-site-1',
        101,
        expect.objectContaining({ status: 'publish' }),
      )
    })
  })

  it('renders error alert when post loading fails', async () => {
    mockUserRole('ADMIN')
    vi.spyOn(wordpressApi, 'listSites').mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [sampleConnectedSite],
    })
    vi.spyOn(wordpressApi, 'listCategories').mockResolvedValue({ results: [] })
    vi.spyOn(wordpressApi, 'listPosts').mockRejectedValue(new Error('WordPress timeout'))

    renderWithProviders(<WordPressIntegrationPanel website={sampleWebsite} />)

    expect(await screen.findByRole('alert')).toHaveTextContent(/wordpress timeout/i)
  })

  it('enforces read-only UI for DEVELOPER and restricted notice for SUPPORT', async () => {
    mockUserRole('DEVELOPER')
    vi.spyOn(wordpressApi, 'listSites').mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [sampleConnectedSite],
    })
    vi.spyOn(wordpressApi, 'listCategories').mockResolvedValue({ results: [] })
    vi.spyOn(wordpressApi, 'listPosts').mockResolvedValue({
      count: 1,
      total_pages: 1,
      page: 1,
      per_page: 10,
      results: [samplePost],
    })

    const { unmount } = renderWithProviders(<WordPressIntegrationPanel website={sampleWebsite} />)
    expect(await screen.findByText('Q4 Brand Strategy')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /new post/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /disconnect/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /verify connection/i })).not.toBeInTheDocument()
    unmount()

    vi.restoreAllMocks()
    mockUserRole('SUPPORT')
    const listSitesSpy = vi.spyOn(wordpressApi, 'listSites')
    renderWithProviders(<WordPressIntegrationPanel website={sampleWebsite} />)
    expect(
      await screen.findByText(/restricted to administrators, managers, and read-only developers/i),
    ).toBeInTheDocument()
    expect(listSitesSpy).not.toHaveBeenCalled()
  })
})
