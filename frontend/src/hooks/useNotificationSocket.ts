import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { API_BASE_URL } from '@/api/client'
import { useAuth } from '@/features/auth/AuthContext'
import { tokenStorage } from '@/utils/tokenStorage'

export type WsConnectionState = 'connecting' | 'connected' | 'disconnected'

export interface DeliveryWsMessage {
  type: 'connection.ready' | 'delivery.update' | 'pong'
  scope?: string
  event_id?: number
  application_id?: number
  application_name?: string
  event_type?: string
  recipient_email?: string
  subject?: string
  status?: string
  attempt_count?: number
  provider_message_id?: string
  error_code?: string
  updated_at?: string
}

function buildWebSocketUrl(token: string | null, apiKey: string | null): string | null {
  if (typeof window === 'undefined' || typeof WebSocket === 'undefined') {
    return null
  }
  const param = apiKey
    ? `api_key=${encodeURIComponent(apiKey)}`
    : token
      ? `token=${encodeURIComponent(token)}`
      : null
  if (!param) return null

  if (API_BASE_URL.startsWith('http://') || API_BASE_URL.startsWith('https://')) {
    const parsed = new URL(API_BASE_URL)
    const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${wsProto}//${parsed.host}/ws/notifications/?${param}`
  }

  const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${wsProto}//${window.location.host}/ws/notifications/?${param}`
}

export function useNotificationSocket(): WsConnectionState {
  const { isAuthenticated, user, apiKeyApp } = useAuth()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<WsConnectionState>('disconnected')

  useEffect(() => {
    if (!isAuthenticated) {
      setStatus('disconnected')
      return
    }

    const token = tokenStorage.getAccessToken()
    const apiKey = tokenStorage.getApiKey()
    const wsUrl = buildWebSocketUrl(token, apiKey)
    if (!wsUrl) {
      return
    }

    let socket: WebSocket | null = null
    let reconnectTimer: number | undefined
    let closedByCleanup = false
    let retryDelay = 2000

    const connect = () => {
      if (closedByCleanup) return
      setStatus('connecting')
      try {
        socket = new WebSocket(wsUrl)
      } catch {
        setStatus('disconnected')
        return
      }

      socket.onopen = () => {
        retryDelay = 2000
        setStatus('connected')
      }

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as DeliveryWsMessage
          if (payload.type === 'delivery.update') {
            queryClient.invalidateQueries({ queryKey: ['dashboard'] })
            queryClient.invalidateQueries({ queryKey: ['notifications'] })
            queryClient.invalidateQueries({ queryKey: ['applications'] })

            if (payload.status === 'SENT') {
              toast.success(
                `Event #${payload.event_id} delivered to ${payload.recipient_email}`,
              )
            } else if (payload.status === 'FAILED' || payload.status === 'SUPPRESSED') {
              toast.error(
                `Event #${payload.event_id} ${payload.status}: ${payload.error_code || 'Delivery error'}`,
              )
            }
          }
        } catch {
          // Ignore malformed frames
        }
      }

      socket.onclose = () => {
        setStatus('disconnected')
        if (!closedByCleanup) {
          reconnectTimer = window.setTimeout(() => {
            retryDelay = Math.min(15000, retryDelay * 2)
            connect()
          }, retryDelay)
        }
      }

      socket.onerror = () => {
        socket?.close()
      }
    }

    connect()

    return () => {
      closedByCleanup = true
      if (reconnectTimer !== undefined) {
        window.clearTimeout(reconnectTimer)
      }
      socket?.close()
    }
  }, [isAuthenticated, user?.id, apiKeyApp?.id, queryClient])

  return status
}
