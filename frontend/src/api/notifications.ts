import { apiClient } from './client'
import type {
  Application,
  ApplicationRegisterPayload,
  ApplicationRegisterResponse,
  NotificationDelivery,
  PaginatedResponse,
  SendEventPayload,
  SendEventResponse,
} from '@/types/api'

export const cloudNotifyApi = {
  async registerApplication(
    payload: ApplicationRegisterPayload,
  ): Promise<ApplicationRegisterResponse> {
    const { data } = await apiClient.post<ApplicationRegisterResponse>(
      '/applications/register/',
      payload,
    )
    return data
  },

  async listApplications(params?: {
    search?: string
    is_active?: boolean
    page?: number
    page_size?: number
  }): Promise<PaginatedResponse<Application>> {
    const { data } = await apiClient.get<PaginatedResponse<Application>>('/applications/', {
      params,
    })
    return data
  },

  async listNotifications(params?: {
    status?: string
    search?: string
    page?: number
    page_size?: number
  }): Promise<PaginatedResponse<NotificationDelivery>> {
    const { data } = await apiClient.get<PaginatedResponse<NotificationDelivery>>(
      '/notifications/',
      { params },
    )
    return data
  },

  async sendEvent(apiKey: string, payload: SendEventPayload): Promise<SendEventResponse> {
    const { data } = await apiClient.post<SendEventResponse>('/events/', payload, {
      headers: { 'X-API-Key': apiKey },
    })
    return data
  },
}
