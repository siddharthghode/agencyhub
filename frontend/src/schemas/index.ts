import { z } from 'zod'

const DOMAIN_REGEX = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
})

export type LoginFormValues = z.infer<typeof loginSchema>

export const profileSchema = z.object({
  first_name: z.string().trim().min(1, 'First name is required.').max(150),
  last_name: z.string().trim().min(1, 'Last name is required.').max(150),
})

export type ProfileFormValues = z.infer<typeof profileSchema>

export const changePasswordSchema = z
  .object({
    old_password: z.string().min(1, 'Current password is required.'),
    new_password: z.string().min(10, 'New password must be at least 10 characters.'),
    confirm_password: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.new_password === data.confirm_password, {
    message: 'New passwords do not match.',
    path: ['confirm_password'],
  })

export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>

export const clientSchema = z.object({
  company_name: z.string().trim().min(2, 'Company name must be at least 2 characters.').max(255),
  contact_person: z.string().trim().min(2, 'Contact person is required.').max(255),
  email: z.string().trim().email('Enter a valid email address.'),
  phone: z.string().trim().max(32).optional().or(z.literal('')),
  address: z.string().trim().optional().or(z.literal('')),
  industry: z.string().trim().max(120).optional().or(z.literal('')),
  status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']),
  notes: z.string().trim().optional().or(z.literal('')),
})

export type ClientFormValues = z.infer<typeof clientSchema>

export const websiteSchema = z
  .object({
    client: z.string().uuid('Select a client.'),
    name: z.string().trim().min(2, 'Website name is required.').max(255),
    domain: z
      .string()
      .trim()
      .refine((val) => !val.includes('://') && !val.includes('/') && !val.includes(' '), {
        message: 'Enter a bare domain without protocol or path (e.g. example.com).',
      })
      .refine((val) => DOMAIN_REGEX.test(val.replace(/\.$/, '')), {
        message: 'Enter a valid fully qualified domain name.',
      }),
    website_type: z.enum(['CORPORATE', 'ECOMMERCE', 'BLOG', 'PORTFOLIO', 'LANDING_PAGE']),
    cms_type: z.enum(['WORDPRESS', 'SHOPIFY', 'REACT', 'CUSTOM']),
    hosting_provider: z.string().trim().max(120).optional().or(z.literal('')),
    server_ip: z.string().trim().optional().or(z.literal('')),
    deployment_status: z.enum(['ACTIVE', 'MAINTENANCE', 'INACTIVE', 'DEPLOYING', 'FAILED']),
    ssl_enabled: z.boolean(),
    ssl_expiry_date: z.string().optional().or(z.literal('')),
    domain_expiry_date: z.string().optional().or(z.literal('')),
    repository_url: z
      .string()
      .trim()
      .url('Enter a valid URL (including https://).')
      .optional()
      .or(z.literal('')),
  })
  .refine((data) => data.ssl_enabled || !data.ssl_expiry_date, {
    message: 'Clear SSL expiry date when SSL is disabled.',
    path: ['ssl_expiry_date'],
  })

export type WebsiteFormValues = z.infer<typeof websiteSchema>

export const ticketCreateSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(255),
  description: z.string().trim().min(5, 'Description must be at least 5 characters.'),
  category: z.enum(['HARDWARE', 'SOFTWARE', 'NETWORK', 'WEBSITE', 'SERVER', 'SECURITY', 'OTHER']),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  related_client: z.string().optional().or(z.literal('')),
  related_server: z.string().optional().or(z.literal('')),
})

export type TicketCreateFormValues = z.infer<typeof ticketCreateSchema>

export const wordPressConnectSchema = z.object({
  site_url: z
    .string()
    .trim()
    .url('Enter a valid WordPress site URL (e.g. https://example.com).'),
  username: z.string().trim().min(1, 'WordPress username is required.').max(150),
  application_password: z
    .string()
    .trim()
    .min(8, 'Enter the WordPress Application Password.'),
})

export type WordPressConnectFormValues = z.infer<typeof wordPressConnectSchema>

export const wordPressPostSchema = z.object({
  title: z.string().trim().min(1, 'Post title is required.').max(500),
  content: z.string().optional().or(z.literal('')),
  excerpt: z.string().optional().or(z.literal('')),
  status: z.enum(['draft', 'publish', 'pending', 'private']),
  categories: z.array(z.number()),
})

export type WordPressPostFormValues = z.infer<typeof wordPressPostSchema>
