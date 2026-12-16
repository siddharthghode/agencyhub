import { apiClient } from './client'
import type {
  PaginatedResponse,
  ResourceStatus,
  Server,
  ServerEnvironment,
  Service,
} from '@/types/api'

export interface ServerListParams {
  page?: number
  page_size?: number
  search?: string
  environment?: ServerEnvironment | ''
  status?: ResourceStatus | ''
  provider?: string
  ordering?: string
}

export interface ServiceListParams {
  page?: number
  page_size?: number
  server?: string
  status?: ResourceStatus | ''
}

export const infrastructureApi = {
  async listServers(params?: ServerListParams): Promise<PaginatedResponse<Server>> {
    const { data } = await apiClient.get<PaginatedResponse<Server>>('/servers/', { params })
    return data
  },

  async getServer(id: string): Promise<Server> {
    const { data } = await apiClient.get<Server>(`/servers/${id}/`)
    return data
  },

  async listServices(params?: ServiceListParams): Promise<PaginatedResponse<Service>> {
    const { data } = await apiClient.get<PaginatedResponse<Service>>('/services/', { params })
    return data
  },
}
