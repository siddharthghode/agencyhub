import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { authApi } from '@/api/auth'
import { clientsApi } from '@/api/clients'
import { infrastructureApi } from '@/api/infrastructure'
import { ticketsApi } from '@/api/tickets'
import { ClientsPage } from '@/pages/ClientsPage'
import { TicketDetailPage } from '@/pages/TicketDetailPage'
import { TicketsPage } from '@/pages/TicketsPage'
import type { Client, Ticket } from '@/types/api'
import { tokenStorage } from '@/utils/tokenStorage'

import { renderWithProviders } from './renderWithProviders'

const managerUser = {
  id: '22222222-2222-2222-2222-222222222222',
  email: 'manager@agencyhub.local',
  first_name: 'Maya',
  last_name: 'Manager',
  role: 'MANAGER' as const,
  avatar: null,
  is_active: true,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
}

const sampleClient: Client = {
  id: 'c1',
  company_name: 'Apex Branding',
  contact_person: 'John Doe',
  email: 'john@apex.test',
  phone: '+1-555-1234',
  address: '100 Main St',
  industry: 'E-Commerce',
  status: 'ACTIVE',
  notes: '',
  websites_count: 3,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
}

const sampleTicket: Ticket = {
  id: 't1',
  title: 'WordPress login timeout',
  description: 'Admin panel timing out under load.',
  category: 'WEBSITE',
  priority: 'HIGH',
  status: 'OPEN',
  created_by: {
    id: managerUser.id,
    email: managerUser.email,
    first_name: managerUser.first_name,
    last_name: managerUser.last_name,
    role: 'MANAGER',
  },
  assigned_to: null,
  assigned_to_detail: null,
  related_client: 'c1',
  related_client_name: 'Apex Branding',
  related_server: null,
  related_server_name: null,
  created_at: '2026-12-16T09:00:00Z',
  updated_at: '2026-12-16T09:00:00Z',
  resolved_at: null,
}

describe('Client & Ticket Interactions', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    tokenStorage.setTokens('access', 'refresh')
    vi.spyOn(authApi, 'refresh').mockResolvedValue({ access: 'access', refresh: 'refresh' })
    vi.spyOn(authApi, 'me').mockResolvedValue(managerUser)
  })

  it('validates client creation form and archives client with confirmation', async () => {
    const user = userEvent.setup()
    vi.spyOn(clientsApi, 'list').mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [sampleClient],
    })
    const archiveSpy = vi
      .spyOn(clientsApi, 'archive')
      .mockResolvedValue({ ...sampleClient, status: 'ARCHIVED' })

    renderWithProviders(<ClientsPage />)

    expect(await screen.findByText('Apex Branding')).toBeInTheDocument()

    // Form validation check
    await user.click(screen.getByRole('button', { name: /new client/i }))
    await user.click(screen.getByRole('button', { name: /create client/i }))
    expect(
      await screen.findByText(/company name must be at least 2 characters/i),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /cancel/i }))

    // Archive confirmation flow
    await user.click(screen.getByRole('button', { name: /archive apex branding/i }))
    expect(screen.getByText(/archive "apex branding"\?/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^archive client$/i }))

    await waitFor(() => {
      expect(archiveSpy).toHaveBeenCalledWith('c1')
    })
  })

  it('creates a ticket and updates ticket status on detail view', async () => {
    const user = userEvent.setup()
    vi.spyOn(ticketsApi, 'list').mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [sampleTicket],
    })
    vi.spyOn(clientsApi, 'list').mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [sampleClient],
    })
    vi.spyOn(infrastructureApi, 'listServers').mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    })
    const createSpy = vi.spyOn(ticketsApi, 'create').mockResolvedValue(sampleTicket)
    vi.spyOn(ticketsApi, 'get').mockResolvedValue(sampleTicket)
    vi.spyOn(ticketsApi, 'history').mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    })
    const statusSpy = vi
      .spyOn(ticketsApi, 'updateStatus')
      .mockResolvedValue({ ...sampleTicket, status: 'RESOLVED' })
    const assignSpy = vi
      .spyOn(ticketsApi, 'assign')
      .mockResolvedValue({ ...sampleTicket, assigned_to: '33333333-3333-3333-3333-333333333333' })
    vi.spyOn(authApi, 'listStaff').mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [
        {
          id: '33333333-3333-3333-3333-333333333333',
          email: 'dev@agencyhub.local',
          first_name: 'Sam',
          last_name: 'Engineer',
          role: 'DEVELOPER',
        },
      ],
    })

    renderWithProviders(
      <Routes>
        <Route path="/tickets" element={<TicketsPage />} />
        <Route path="/tickets/:id" element={<TicketDetailPage />} />
      </Routes>,
      { initialEntries: ['/tickets'] },
    )

    expect(await screen.findByText('WordPress login timeout')).toBeInTheDocument()

    // Open New Ticket modal and submit
    await user.click(screen.getByRole('button', { name: /new ticket/i }))
    await user.type(screen.getByLabelText(/title/i), 'Database slow query')
    await user.type(screen.getByLabelText(/description/i), 'Query exceeds 2s on reports.')
    await user.click(screen.getByRole('button', { name: /create ticket/i }))

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1)
    })

    // Navigate to ticket detail and update status + assign via Manager staff dropdown
    await user.click(screen.getByText('WordPress login timeout'))
    expect(await screen.findByText('Admin panel timing out under load.')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText(/^status$/i), 'RESOLVED')
    await user.click(screen.getByRole('button', { name: /^update$/i }))

    await waitFor(() => {
      expect(statusSpy).toHaveBeenCalledWith('t1', 'RESOLVED', '')
    })

    const assignSelect = await screen.findByLabelText(/assign to/i)
    await user.selectOptions(assignSelect, '33333333-3333-3333-3333-333333333333')
    await user.click(screen.getByRole('button', { name: /^assign$/i }))

    await waitFor(() => {
      expect(assignSpy).toHaveBeenCalledWith('t1', '33333333-3333-3333-3333-333333333333', '')
    })
  })
})
