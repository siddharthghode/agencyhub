import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'

import type { RefreshResponse } from '@/types/api'
import { tokenStorage } from '@/utils/tokenStorage'

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api'

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
})

let refreshPromise: Promise<string> | null = null
let onSessionExpiredCallback: (() => void) | null = null

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpiredCallback = handler
}

async function performTokenRefresh(): Promise<string> {
  const refresh = tokenStorage.getRefreshToken()
  if (!refresh) {
    throw new Error('No refresh token available.')
  }
  const response = await axios.post<RefreshResponse>(
    `${API_BASE_URL}/auth/refresh/`,
    { refresh },
    { headers: { 'Content-Type': 'application/json' }, timeout: 15000 },
  )
  const { access, refresh: rotatedRefresh } = response.data
  tokenStorage.setTokens(access, rotatedRefresh ?? refresh)
  return access
}

apiClient.interceptors.request.use((config) => {
  const apiKey = tokenStorage.getApiKey()
  if (apiKey && !config.headers['X-API-Key']) {
    config.headers['X-API-Key'] = apiKey
    return config
  }
  const token = tokenStorage.getAccessToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined
    const status = error.response?.status
    const requestUrl = originalRequest?.url || ''

    const isAuthEndpoint =
      requestUrl.includes('/auth/login/') || requestUrl.includes('/auth/refresh/')

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthEndpoint &&
      !tokenStorage.getApiKey()
    ) {
      originalRequest._retry = true
      try {
        if (!refreshPromise) {
          refreshPromise = performTokenRefresh().finally(() => {
            refreshPromise = null
          })
        }
        const newAccessToken = await refreshPromise
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`
        return apiClient(originalRequest)
      } catch (refreshError) {
        tokenStorage.clear()
        onSessionExpiredCallback?.()
        return Promise.reject(refreshError)
      }
    }

    return Promise.reject(error)
  },
)
