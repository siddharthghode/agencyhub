import { apiClient } from './client'
import type { Client, ClientStatus, PaginatedResponse } from '@/types/api'

export interface ClientListParams {
  page?: number
  page_size?: number
  search?: string
  status?: ClientStatus | ''
  industry?: string
  ordering?: string
}

export type ClientWritePayload = Omit<Client, 'id' | 'websites_count' | 'created_at' | 'updated_at'>

export const clientsApi = {
  async list(params?: ClientListParams): Promise<PaginatedResponse<Client>> {
    const { data } = await apiClient.get<PaginatedResponse<Client>>('/clients/', { params })
    return data
  },

  async get(id: string): Promise<Client> {
    const { data } = await apiClient.get<Client>(`/clients/${id}/`)
    return data
  },

  async create(payload: ClientWritePayload): Promise<Client> {
    const { data } = await apiClient.post<Client>('/clients/', payload)
    return data
  },

  async update(id: string, payload: Partial<ClientWritePayload>): Promise<Client> {
    const { data } = await apiClient.patch<Client>(`/clients/${id}/`, payload)
    return data
  },

  async archive(id: string): Promise<Client> {
    const { data } = await apiClient.post<Client>(`/clients/${id}/archive/`)
    return data
  },
}
