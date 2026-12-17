import { z } from 'zod'

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
})

export type LoginFormValues = z.infer<typeof loginSchema>

export const apiKeyAuthSchema = z.object({
  api_key: z
    .string()
    .trim()
    .min(10, 'Enter a valid CloudNotify API key.'),
})

export type ApiKeyAuthFormValues = z.infer<typeof apiKeyAuthSchema>

export const registerApplicationSchema = z.object({
  name: z.string().trim().min(2, 'Application name must be at least 2 characters.').max(150),
  owner: z.string().trim().min(2, 'Owner name or email is required.').max(255),
  description: z.string().trim().max(500).optional().or(z.literal('')),
  rate_limit_per_minute: z.coerce
    .number()
    .int()
    .min(1, 'Minimum 1 req/min')
    .max(10000, 'Maximum 10000 req/min'),
})

export type RegisterApplicationFormValues = z.infer<typeof registerApplicationSchema>

export const sendTestEventSchema = z.object({
  api_key: z.string().trim().min(10, 'Application API key is required to send events.'),
  event_type: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_.-]{2,100}$/, 'Use 2-100 chars: letters, numbers, _, ., -'),
  recipient_email: z.string().trim().email('Enter a valid recipient email.'),
  subject: z.string().trim().min(1, 'Subject is required.').max(255),
  message: z.string().trim().min(1, 'Message body is required.').max(50000),
})

export type SendTestEventFormValues = z.infer<typeof sendTestEventSchema>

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
