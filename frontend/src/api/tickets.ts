import { apiClient } from './client'
import type {
  PaginatedResponse,
  Ticket,
  TicketCategory,
  TicketHistory,
  TicketPriority,
  TicketStatus,
} from '@/types/api'

export interface TicketListParams {
  page?: number
  page_size?: number
  search?: string
  category?: TicketCategory | ''
  priority?: TicketPriority | ''
  status?: TicketStatus | ''
  ordering?: string
}

export interface TicketCreatePayload {
  title: string
  description: string
  category: TicketCategory
  priority: TicketPriority
  related_client?: string | null
  related_server?: string | null
}

export const ticketsApi = {
  async list(params?: TicketListParams): Promise<PaginatedResponse<Ticket>> {
    const { data } = await apiClient.get<PaginatedResponse<Ticket>>('/tickets/', { params })
    return data
  },

  async get(id: string): Promise<Ticket> {
    const { data } = await apiClient.get<Ticket>(`/tickets/${id}/`)
    return data
  },

  async create(payload: TicketCreatePayload): Promise<Ticket> {
    const { data } = await apiClient.post<Ticket>('/tickets/', payload)
    return data
  },

  async assign(id: string, assigned_to: string | null, note = ''): Promise<Ticket> {
    const { data } = await apiClient.post<Ticket>(`/tickets/${id}/assign/`, {
      assigned_to,
      note,
    })
    return data
  },

  async updateStatus(id: string, status: TicketStatus, note = ''): Promise<Ticket> {
    const { data } = await apiClient.post<Ticket>(`/tickets/${id}/update-status/`, {
      status,
      note,
    })
    return data
  },

  async updatePriority(id: string, priority: TicketPriority, note = ''): Promise<Ticket> {
    const { data } = await apiClient.post<Ticket>(`/tickets/${id}/update-priority/`, {
      priority,
      note,
    })
    return data
  },

  async history(id: string): Promise<PaginatedResponse<TicketHistory>> {
    const { data } = await apiClient.get<PaginatedResponse<TicketHistory>>(
      `/tickets/${id}/history/`,
    )
    return data
  },
}
