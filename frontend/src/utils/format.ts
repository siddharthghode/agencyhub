import axios from 'axios'

import type { ApiErrorEnvelope } from '@/types/api'

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(parsed)
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed)
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return '—'
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** exponent
  return `${value >= 10 || exponent === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exponent]}`
}

export function getApiErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (!axios.isAxiosError(error)) {
    return error instanceof Error ? error.message : fallback
  }
  const data = error.response?.data as ApiErrorEnvelope | undefined
  if (!data) return error.message || fallback

  if (data.error) {
    const details = data.error.details
    if (details && typeof details === 'object') {
      const firstEntry = Object.entries(details)[0]
      if (firstEntry) {
        const [field, msg] = firstEntry
        const text = Array.isArray(msg) ? msg[0] : String(msg)
        return field === 'non_field_errors' ? text : `${field}: ${text}`
      }
    }
    if (data.error.message) return data.error.message
  }

  if (data.detail) return data.detail
  return fallback
}
