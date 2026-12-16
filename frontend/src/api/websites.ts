import { apiClient } from './client'
import type {
  CMSType,
  DeploymentStatus,
  PaginatedResponse,
  Website,
  WebsiteType,
} from '@/types/api'

export interface WebsiteListParams {
  page?: number
  page_size?: number
  search?: string
  client?: string
  website_type?: WebsiteType | ''
  cms_type?: CMSType | ''
  deployment_status?: DeploymentStatus | ''
  ssl_enabled?: boolean | ''
  ordering?: string
}

export interface WebsiteWritePayload {
  client: string
  name: string
  domain: string
  website_type: WebsiteType
  cms_type: CMSType
  hosting_provider?: string
  server_ip?: string | null
  deployment_status: DeploymentStatus
  ssl_enabled: boolean
  ssl_expiry_date?: string | null
  domain_expiry_date?: string | null
  repository_url?: string
}

export const websitesApi = {
  async list(params?: WebsiteListParams): Promise<PaginatedResponse<Website>> {
    const { data } = await apiClient.get<PaginatedResponse<Website>>('/websites/', { params })
    return data
  },

  async get(id: string): Promise<Website> {
    const { data } = await apiClient.get<Website>(`/websites/${id}/`)
    return data
  },

  async create(payload: WebsiteWritePayload): Promise<Website> {
    const { data } = await apiClient.post<Website>('/websites/', payload)
    return data
  },

  async update(id: string, payload: Partial<WebsiteWritePayload>): Promise<Website> {
    const { data } = await apiClient.patch<Website>(`/websites/${id}/`, payload)
    return data
  },
}
