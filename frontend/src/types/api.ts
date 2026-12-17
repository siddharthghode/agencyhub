export type UserRole = 'ADMIN' | 'MANAGER' | 'DEVELOPER' | 'SUPPORT'

export interface UserSummary {
  id: string
  email: string
  first_name: string
  last_name: string
  role: UserRole
}

export interface User extends UserSummary {
  avatar: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface LoginResponse {
  access: string
  refresh: string
  user: User
}

export interface RefreshResponse {
  access: string
  refresh?: string
}

export interface PaginatedResponse<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export interface ApiErrorEnvelope {
  error?: {
    code?: string
    message?: string
    details?: Record<string, string | string[]>
  }
  detail?: string
}

export type EventStatus = 'PENDING' | 'PROCESSING' | 'SENT' | 'FAILED'
export type NotificationStatus = 'PENDING' | 'PROCESSING' | 'SENT' | 'FAILED' | 'SUPPRESSED'

export interface Application {
  id: number
  name: string
  description?: string
  owner: string
  key_prefix: string
  is_active: boolean
  rate_limit_per_minute: number
  events_count: number
  sent_count: number
  failed_count: number
  created_at: string
  updated_at?: string
}

export interface ApplicationRegisterPayload {
  name: string
  description?: string
  owner: string
  rate_limit_per_minute: number
}

export interface ApplicationRegisterResponse {
  id: number
  name: string
  description: string
  owner: string
  key_prefix: string
  api_key: string
  is_active: boolean
  rate_limit_per_minute: number
  created_at: string
  message: string
}

export interface NotificationDelivery {
  id: number
  event: number
  application: number
  application_name: string
  event_type: string
  subject: string
  recipient_email: string
  provider: string
  provider_message_id: string
  status: NotificationStatus
  attempt_count: number
  max_retries: number
  error_code: string
  error_message: string
  sent_at: string | null
  created_at: string
  updated_at: string
}

export interface RecentDeliveryLog {
  id: number
  event_id: number
  application_name: string
  event_type: string
  recipient_email: string
  subject: string
  status: NotificationStatus
  attempt_count: number
  provider_message_id: string
  error_code: string
  sent_at: string | null
  created_at: string
}

export interface SendEventPayload {
  event_type: string
  recipient_email: string
  subject: string
  message: string
  idempotency_key?: string
}

export interface SendEventResponse {
  event_id: number
  status: EventStatus
  message: string
}

export interface ChartBucket {
  label: string
  count: number
}

export interface DashboardSummary {
  total_applications: number
  active_applications: number
  total_events: number
  pending_events: number
  processing_events: number
  successful_emails: number
  failed_emails: number
  suppressed_emails: number
}

export interface DashboardResponse {
  summary: DashboardSummary
  charts: {
    deliveries_by_status: ChartBucket[]
    events_by_type: ChartBucket[]
  }
  applications: Application[]
  recent_deliveries: RecentDeliveryLog[]
}
