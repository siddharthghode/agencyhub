import { apiClient } from './client'
import type {
  LoginResponse,
  PaginatedResponse,
  RefreshResponse,
  User,
  UserSummary,
} from '@/types/api'

export interface LoginPayload {
  email: string
  password: string
}

export interface ChangePasswordPayload {
  old_password: string
  new_password: string
  confirm_password: string
}

export const authApi = {
  async login(payload: LoginPayload): Promise<LoginResponse> {
    const { data } = await apiClient.post<LoginResponse>('/auth/login/', payload)
    return data
  },

  async refresh(refresh: string): Promise<RefreshResponse> {
    const { data } = await apiClient.post<RefreshResponse>('/auth/refresh/', { refresh })
    return data
  },

  async logout(refresh: string): Promise<void> {
    await apiClient.post('/auth/logout/', { refresh })
  },

  async me(): Promise<User> {
    const { data } = await apiClient.get<User>('/auth/me/')
    return data
  },

  async updateProfile(payload: { first_name: string; last_name: string }): Promise<User> {
    const { data } = await apiClient.patch<User>('/auth/me/', payload)
    return data
  },

  async changePassword(payload: ChangePasswordPayload): Promise<{ detail: string }> {
    const { data } = await apiClient.post<{ detail: string }>('/auth/change-password/', payload)
    return data
  },

  async listUsers(params?: {
    is_active?: boolean
    role?: string
    page_size?: number
  }): Promise<PaginatedResponse<User>> {
    const { data } = await apiClient.get<PaginatedResponse<User>>('/auth/users/', { params })
    return data
  },

  async listStaff(params?: {
    role?: string
    search?: string
    page_size?: number
  }): Promise<PaginatedResponse<UserSummary>> {
    const { data } = await apiClient.get<PaginatedResponse<UserSummary>>('/auth/staff/', { params })
    return data
  },
}
