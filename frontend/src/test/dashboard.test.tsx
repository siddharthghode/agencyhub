import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { authApi } from '@/api/auth'
import { backupsApi } from '@/api/backups'
import { dashboardApi } from '@/api/dashboard'
import { infrastructureApi } from '@/api/infrastructure'
import { ticketsApi } from '@/api/tickets'
import { websitesApi } from '@/api/websites'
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
      email: 'admin@agencyhub.local',
      first_name: 'Admin',
      last_name: 'User',
      role: 'ADMIN',
      avatar: null,
      is_active: true,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    })
  })

  it('renders KPI metrics, charts, and recent activity from backend APIs', async () => {
    vi.spyOn(dashboardApi, 'getMetrics').mockResolvedValue({
      summary: {
        total_clients: 14,
        total_websites: 29,
        active_websites: 24,
        total_servers: 5,
        running_servers: 4,
        open_tickets: 6,
        critical_tickets: 2,
        successful_backups: 38,
        failed_backups: 1,
      },
      charts: {
        tickets_by_status: [{ label: 'OPEN', count: 6 }],
        tickets_by_priority: [
          { label: 'CRITICAL', count: 2 },
          { label: 'HIGH', count: 4 },
        ],
        websites_by_cms: [{ label: 'WORDPRESS', count: 20 }],
        servers_by_status: [{ label: 'RUNNING', count: 4 }],
        backups_by_status: [{ label: 'COMPLETED', count: 38 }],
      },
    })

    vi.spyOn(websitesApi, 'list').mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          id: 'w1',
          client: 'c1',
          client_name: 'Northstar',
          name: 'Northstar Main',
          domain: 'northstar.test',
          website_type: 'CORPORATE',
          cms_type: 'WORDPRESS',
          hosting_provider: 'AWS',
          server_ip: '203.0.113.10',
          deployment_status: 'ACTIVE',
          ssl_enabled: true,
          ssl_expiry_date: '2027-01-20',
          ssl_days_remaining: 35,
          domain_expiry_date: '2027-06-01',
          domain_days_remaining: 167,
          repository_url: '',
          created_at: '2026-12-01T00:00:00Z',
          updated_at: '2026-12-01T00:00:00Z',
        },
      ],
    })

    vi.spyOn(ticketsApi, 'list').mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          id: 't1',
          title: 'SSL renewal check needed',
          description: 'Renew cert',
          category: 'SECURITY',
          priority: 'CRITICAL',
          status: 'OPEN',
          created_by: {
            id: 'u1',
            email: 'admin@agencyhub.local',
            first_name: 'Admin',
            last_name: 'User',
            role: 'ADMIN',
          },
          assigned_to: null,
          assigned_to_detail: null,
          related_client: null,
          related_client_name: null,
          related_server: null,
          related_server_name: null,
          created_at: '2026-12-16T10:00:00Z',
          updated_at: '2026-12-16T10:00:00Z',
          resolved_at: null,
        },
      ],
    })

    vi.spyOn(backupsApi, 'list').mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          id: 'b1',
          name: 'prod-pg-nightly',
          backup_type: 'DATABASE',
          storage_provider: 'AWS_S3',
          storage_location: 's3://agencyhub-backups/pg.dump',
          file_size: 2097152,
          status: 'COMPLETED',
          related_website: null,
          related_website_domain: null,
          related_server: null,
          related_server_name: null,
          started_at: '2026-12-16T02:00:00Z',
          completed_at: '2026-12-16T02:02:00Z',
          created_at: '2026-12-16T02:00:00Z',
        },
      ],
    })

    vi.spyOn(infrastructureApi, 'listServers').mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          id: 's1',
          name: 'ec2-prod-01',
          provider: 'AWS',
          environment: 'PRODUCTION',
          public_ip: '198.51.100.1',
          private_ip: '10.0.0.1',
          operating_system: 'Ubuntu 24.04 LTS',
          instance_type: 't3.small',
          region: 'us-east-1',
          status: 'RUNNING',
          cpu_cores: 2,
          memory_gb: '2.00',
          storage_gb: 30,
          services_count: 4,
          services: [],
          created_at: '2026-12-01T00:00:00Z',
          updated_at: '2026-12-01T00:00:00Z',
        },
      ],
    })

    renderWithProviders(<DashboardPage />)

    expect(await screen.findByText('Platform Overview')).toBeInTheDocument()
    expect(screen.getByText('14')).toBeInTheDocument()
    expect(screen.getByText('29')).toBeInTheDocument()
    expect(screen.getByText('SSL renewal check needed')).toBeInTheDocument()
    expect(screen.getByText('prod-pg-nightly')).toBeInTheDocument()
    expect(screen.getByText('ec2-prod-01')).toBeInTheDocument()
  })

  it('displays error state when dashboard request fails', async () => {
    vi.spyOn(dashboardApi, 'getMetrics').mockRejectedValue(new Error('Network offline'))
    vi.spyOn(websitesApi, 'list').mockResolvedValue({ count: 0, next: null, previous: null, results: [] })
    vi.spyOn(ticketsApi, 'list').mockResolvedValue({ count: 0, next: null, previous: null, results: [] })
    vi.spyOn(backupsApi, 'list').mockResolvedValue({ count: 0, next: null, previous: null, results: [] })
    vi.spyOn(infrastructureApi, 'listServers').mockResolvedValue({ count: 0, next: null, previous: null, results: [] })

    renderWithProviders(<DashboardPage />)

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument()
  })
})
