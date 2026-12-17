import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { authApi } from '@/api/auth'
import { dashboardApi } from '@/api/dashboard'
import { DashboardPage } from '@/pages/DashboardPage'
import { tokenStorage } from '@/utils/tokenStorage'

import { renderWithProviders } from './renderWithProviders'

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    tokenStorage.clear()
    vi.spyOn(authApi, 'refresh').mockResolvedValue({ access: 'a', refresh: 'r' })
    vi.spyOn(authApi, 'me').mockResolvedValue({
      id: 'u1',
      email: 'admin@cloudnotify.local',
      first_name: 'Admin',
      last_name: 'User',
      role: 'ADMIN',
      avatar: null,
      is_active: true,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    })
  })

  it('renders KPI metrics, applications, and recent delivery logs', async () => {
    vi.spyOn(dashboardApi, 'getMetrics').mockResolvedValue({
      summary: {
        total_applications: 3,
        active_applications: 3,
        total_events: 42,
        pending_events: 2,
        processing_events: 1,
        successful_emails: 37,
        failed_emails: 2,
        suppressed_emails: 1,
      },
      charts: {
        deliveries_by_status: [
          { label: 'SENT', count: 37 },
          { label: 'FAILED', count: 2 },
        ],
        events_by_type: [{ label: 'ORDER_SHIPPED', count: 28 }],
      },
      applications: [
        {
          id: 1,
          name: 'ShopService',
          owner: 'shop@example.com',
          key_prefix: 'cn_live_abc123',
          is_active: true,
          rate_limit_per_minute: 60,
          events_count: 42,
          sent_count: 37,
          failed_count: 2,
          created_at: '2026-12-16T10:00:00Z',
        },
      ],
      recent_deliveries: [
        {
          id: 10,
          event_id: 101,
          application_name: 'ShopService',
          event_type: 'ORDER_SHIPPED',
          recipient_email: 'customer@example.com',
          subject: 'Your order has shipped',
          status: 'SENT',
          attempt_count: 1,
          provider_message_id: 'ses-msg-999',
          error_code: '',
          sent_at: '2026-12-16T10:01:00Z',
          created_at: '2026-12-16T10:00:00Z',
        },
      ],
    })

    renderWithProviders(<DashboardPage />)

    expect(await screen.findByText('Notification Delivery Overview')).toBeInTheDocument()
    expect(screen.getByText('ShopService')).toBeInTheDocument()
    expect(screen.getByText('customer@example.com')).toBeInTheDocument()
    expect(screen.getByText('ses-msg-999')).toBeInTheDocument()
  })

  it('displays error state when dashboard request fails', async () => {
    vi.spyOn(dashboardApi, 'getMetrics').mockRejectedValue(new Error('Network offline'))

    renderWithProviders(<DashboardPage />)

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument()
  })
})
