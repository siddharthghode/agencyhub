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
        total_applications: 0,
        active_applications: 0,
        total_events: 0,
        pending_events: 0,
        processing_events: 0,
        successful_emails: 0,
        failed_emails: 0,
        suppressed_emails: 0,
      },
      charts: {
        deliveries_by_status: [],
        events_by_type: [],
      },
      applications: [],
      recent_deliveries: [],
    }),
  },
}))

const mockAdminUser: User = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'admin@cloudnotify.local',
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
    renderWithProviders(<AppRoutes />, { initialEntries: ['/applications'] })
    expect(await screen.findByText(/developer console/i)).toBeInTheDocument()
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

    await user.type(screen.getByLabelText(/email address/i), 'admin@cloudnotify.local')
    await user.type(screen.getByLabelText(/password/i), 'StrongPass123!')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByText('Notification Delivery Overview')).toBeInTheDocument()
    expect(tokenStorage.getAccessToken()).toBe('access-jwt-123')
    expect(tokenStorage.getRefreshToken()).toBe('refresh-jwt-456')
    expect(window.sessionStorage.getItem('cloudnotify_refresh_token')).toBe('refresh-jwt-456')
    expect(window.localStorage?.getItem?.('cloudnotify_refresh_token') ?? null).toBeNull()
  })

  it('restores session on mount using refresh token and clears on failure', async () => {
    tokenStorage.setRefreshToken('stale-refresh-token')
    vi.spyOn(authApi, 'refresh').mockRejectedValue(new Error('Token expired'))

    renderWithProviders(<AppRoutes />, { initialEntries: ['/dashboard'] })

    expect(await screen.findByText(/developer console/i)).toBeInTheDocument()
    await waitFor(() => {
      expect(tokenStorage.getRefreshToken()).toBeNull()
      expect(tokenStorage.getAccessToken()).toBeNull()
    })
  })
})
