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

export type ClientStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED'

export interface Client {
  id: string
  company_name: string
  contact_person: string
  email: string
  phone: string
  address: string
  industry: string
  status: ClientStatus
  notes: string
  websites_count: number
  created_at: string
  updated_at: string
}

export type WebsiteType = 'CORPORATE' | 'ECOMMERCE' | 'BLOG' | 'PORTFOLIO' | 'LANDING_PAGE'
export type CMSType = 'WORDPRESS' | 'SHOPIFY' | 'REACT' | 'CUSTOM'
export type DeploymentStatus = 'ACTIVE' | 'MAINTENANCE' | 'INACTIVE' | 'DEPLOYING' | 'FAILED'

export interface Website {
  id: string
  client: string
  client_name: string
  name: string
  domain: string
  website_type: WebsiteType
  cms_type: CMSType
  hosting_provider: string
  server_ip: string | null
  deployment_status: DeploymentStatus
  ssl_enabled: boolean
  ssl_expiry_date: string | null
  ssl_days_remaining: number | null
  domain_expiry_date: string | null
  domain_days_remaining: number | null
  repository_url: string
  created_at: string
  updated_at: string
}

export type ServerEnvironment = 'DEVELOPMENT' | 'STAGING' | 'PRODUCTION'
export type ResourceStatus = 'RUNNING' | 'STOPPED' | 'DEGRADED' | 'UNKNOWN'
export type ServiceType = 'WEB' | 'API' | 'DATABASE' | 'CMS' | 'MONITORING' | 'CACHE' | 'OTHER'

export interface Service {
  id: string
  server: string
  server_name: string
  name: string
  service_type: ServiceType
  port: number
  status: ResourceStatus
  container_name: string
  description: string
  created_at: string
  updated_at: string
}

export interface Server {
  id: string
  name: string
  provider: string
  environment: ServerEnvironment
  public_ip: string | null
  private_ip: string | null
  operating_system: string
  instance_type: string
  region: string
  status: ResourceStatus
  cpu_cores: number
  memory_gb: string
  storage_gb: number
  services_count: number
  services: Service[]
  created_at: string
  updated_at: string
}

export type TicketCategory =
  | 'HARDWARE'
  | 'SOFTWARE'
  | 'NETWORK'
  | 'WEBSITE'
  | 'SERVER'
  | 'SECURITY'
  | 'OTHER'

export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'ON_HOLD' | 'RESOLVED' | 'CLOSED'

export interface Ticket {
  id: string
  title: string
  description: string
  category: TicketCategory
  priority: TicketPriority
  status: TicketStatus
  created_by: UserSummary
  assigned_to: string | null
  assigned_to_detail: UserSummary | null
  related_client: string | null
  related_client_name: string | null
  related_server: string | null
  related_server_name: string | null
  created_at: string
  updated_at: string
  resolved_at: string | null
}

export interface TicketHistory {
  id: string
  ticket: string
  changed_by: UserSummary
  field_name: string
  old_value: string
  new_value: string
  note: string
  created_at: string
}

export type BackupType = 'DATABASE' | 'WEBSITE' | 'FILES' | 'FULL'
export type StorageProvider = 'AWS_S3' | 'LOCAL' | 'GCS' | 'AZURE_BLOB' | 'OTHER'
export type BackupStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED'

export interface Backup {
  id: string
  name: string
  backup_type: BackupType
  storage_provider: StorageProvider
  storage_location: string
  file_size: number | null
  status: BackupStatus
  related_website: string | null
  related_website_domain: string | null
  related_server: string | null
  related_server_name: string | null
  started_at: string | null
  completed_at: string | null
  created_at: string
}

export interface ChartBucket {
  label: string
  count: number
}

export interface DashboardSummary {
  total_clients: number
  total_websites: number
  active_websites: number
  total_servers: number
  running_servers: number
  open_tickets: number
  critical_tickets: number
  successful_backups: number
  failed_backups: number
}

export interface DashboardResponse {
  summary: DashboardSummary
  charts: {
    tickets_by_status: ChartBucket[]
    tickets_by_priority: ChartBucket[]
    websites_by_status: ChartBucket[]
    websites_by_cms: ChartBucket[]
    servers_by_status: ChartBucket[]
    backups_by_status: ChartBucket[]
  }
}

export type WordPressConnectionStatus = 'PENDING' | 'CONNECTED' | 'ERROR' | 'DISCONNECTED'

export interface WordPressSite {
  id: string
  website: string
  website_domain: string
  website_name: string
  site_url: string
  username: string
  has_credentials: boolean
  connection_status: WordPressConnectionStatus
  site_title: string
  site_description: string
  wordpress_version: string
  last_verified_at: string | null
  last_error: string
  created_at: string
  updated_at: string
}

export type WordPressPostStatus = 'draft' | 'publish' | 'pending' | 'private'

export interface WordPressPost {
  id: number
  title: string
  slug: string
  status: string
  link: string
  excerpt: string
  content: string
  categories: number[]
  author: number | null
  date: string | null
  modified: string | null
}

export interface WordPressPage {
  id: number
  title: string
  slug: string
  status: string
  link: string
  modified: string | null
}

export interface WordPressCategory {
  id: number
  name: string
  slug: string
  count: number
}

export interface WordPressPostListResponse {
  count: number
  total_pages: number
  page: number
  per_page: number
  results: WordPressPost[]
}
