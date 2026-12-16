import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { authApi } from '@/api/auth'
import { AppRoutes } from '@/App'
import type { User } from '@/types/api'
import { tokenStorage } from '@/utils/tokenStorage'

import { renderWithProviders } from './renderWithProviders'

vi.mock('@/api/dashboard', () => ({
  dashboardApi: {
    getMetrics: vi.fn().mockResolvedValue({
      summary: {
        total_clients: 0,
        total_websites: 0,
        active_websites: 0,
        total_servers: 0,
        running_servers: 0,
        open_tickets: 0,
        critical_tickets: 0,
        successful_backups: 0,
        failed_backups: 0,
      },
      charts: {
        tickets_by_status: [],
        tickets_by_priority: [],
        websites_by_status: [],
        websites_by_cms: [],
        servers_by_status: [],
        backups_by_status: [],
      },
    }),
  },
}))

vi.mock('@/api/websites', () => ({
  websitesApi: { list: vi.fn().mockResolvedValue({ count: 0, next: null, previous: null, results: [] }) },
}))
vi.mock('@/api/tickets', () => ({
  ticketsApi: { list: vi.fn().mockResolvedValue({ count: 0, next: null, previous: null, results: [] }) },
}))
vi.mock('@/api/backups', () => ({
  backupsApi: { list: vi.fn().mockResolvedValue({ count: 0, next: null, previous: null, results: [] }) },
}))
vi.mock('@/api/infrastructure', () => ({
  infrastructureApi: {
    listServers: vi.fn().mockResolvedValue({ count: 0, next: null, previous: null, results: [] }),
  },
}))

const mockAdminUser: User = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'admin@agencyhub.local',
  first_name: 'Ada',
  last_name: 'Lovelace',
  role: 'ADMIN',
  avatar: null,
  is_active: true,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
}

describe('Authentication & Protected Routes', () => {
  beforeEach(() => {
    tokenStorage.clear()
    vi.clearAllMocks()
  })

  it('redirects unauthenticated users from protected routes to /login', async () => {
    renderWithProviders(<AppRoutes />, { initialEntries: ['/clients'] })
    expect(await screen.findByText(/sign in to your account/i)).toBeInTheDocument()
  })

  it('validates login form inputs before submitting', async () => {
    const user = userEvent.setup()
    const loginSpy = vi.spyOn(authApi, 'login')

    renderWithProviders(<AppRoutes />, { initialEntries: ['/login'] })
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByText(/enter a valid email address/i)).toBeInTheDocument()
    expect(screen.getByText(/password is required/i)).toBeInTheDocument()
    expect(loginSpy).not.toHaveBeenCalled()
  })

  it('logs in user, stores tokens safely, and navigates to /dashboard', async () => {
    const user = userEvent.setup()
    vi.spyOn(authApi, 'login').mockResolvedValue({
      access: 'access-jwt-123',
      refresh: 'refresh-jwt-456',
      user: mockAdminUser,
    })

    renderWithProviders(<AppRoutes />, { initialEntries: ['/login'] })

    await user.type(screen.getByLabelText(/email address/i), 'admin@agencyhub.local')
    await user.type(screen.getByLabelText(/password/i), 'StrongPass123!')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByText('Platform Overview')).toBeInTheDocument()
    expect(tokenStorage.getAccessToken()).toBe('access-jwt-123')
    expect(tokenStorage.getRefreshToken()).toBe('refresh-jwt-456')
    expect(window.sessionStorage.getItem('agencyhub_refresh_token')).toBe('refresh-jwt-456')
    expect(window.localStorage?.getItem?.('agencyhub_refresh_token') ?? null).toBeNull()
  })

  it('restores session on mount using refresh token and clears on failure', async () => {
    tokenStorage.setRefreshToken('stale-refresh-token')
    vi.spyOn(authApi, 'refresh').mockRejectedValue(new Error('Token expired'))

    renderWithProviders(<AppRoutes />, { initialEntries: ['/dashboard'] })

    expect(await screen.findByText(/sign in to your account/i)).toBeInTheDocument()
    await waitFor(() => {
      expect(tokenStorage.getRefreshToken()).toBeNull()
      expect(tokenStorage.getAccessToken()).toBeNull()
    })
  })
})
