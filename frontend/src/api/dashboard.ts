import { apiClient } from './client'
import type { DashboardResponse } from '@/types/api'

export const dashboardApi = {
  async getMetrics(): Promise<DashboardResponse> {
    const { data } = await apiClient.get<DashboardResponse>('/dashboard/')
    return data
  },
}
