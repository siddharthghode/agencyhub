import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { clientsApi } from '@/api/clients'
import { websitesApi } from '@/api/websites'
import { Modal } from '@/components/common/Modal'
import { websiteSchema, type WebsiteFormValues } from '@/schemas'
import type { Website } from '@/types/api'
import { getApiErrorMessage } from '@/utils/format'

interface WebsiteFormModalProps {
  open: boolean
  website: Website | null
  onClose: () => void
}

export function WebsiteFormModal({ open, website, onClose }: WebsiteFormModalProps) {
  const queryClient = useQueryClient()
  const isEdit = Boolean(website)

  const clientsQuery = useQuery({
    queryKey: ['clients', 'select-options'],
    queryFn: () => clientsApi.list({ page_size: 100 }),
    enabled: open,
  })

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<WebsiteFormValues>({
    resolver: zodResolver(websiteSchema),
    defaultValues: {
      client: '',
      name: '',
      domain: '',
      website_type: 'CORPORATE',
      cms_type: 'WORDPRESS',
      hosting_provider: '',
      server_ip: '',
      deployment_status: 'ACTIVE',
      ssl_enabled: true,
      ssl_expiry_date: '',
      domain_expiry_date: '',
      repository_url: '',
    },
  })

  const sslEnabled = watch('ssl_enabled')

  useEffect(() => {
    if (website) {
      reset({
        client: website.client,
        name: website.name,
        domain: website.domain,
        website_type: website.website_type,
        cms_type: website.cms_type,
        hosting_provider: website.hosting_provider ?? '',
        server_ip: website.server_ip ?? '',
        deployment_status: website.deployment_status,
        ssl_enabled: website.ssl_enabled,
        ssl_expiry_date: website.ssl_expiry_date ?? '',
        domain_expiry_date: website.domain_expiry_date ?? '',
        repository_url: website.repository_url ?? '',
      })
    } else {
      reset({
        client: '',
        name: '',
        domain: '',
        website_type: 'CORPORATE',
        cms_type: 'WORDPRESS',
        hosting_provider: '',
        server_ip: '',
        deployment_status: 'ACTIVE',
        ssl_enabled: true,
        ssl_expiry_date: '',
        domain_expiry_date: '',
        repository_url: '',
      })
    }
  }, [website, open, reset])

  const mutation = useMutation({
    mutationFn: (values: WebsiteFormValues) => {
      const payload = {
        ...values,
        hosting_provider: values.hosting_provider || '',
        server_ip: values.server_ip || null,
        ssl_expiry_date: values.ssl_enabled && values.ssl_expiry_date ? values.ssl_expiry_date : null,
        domain_expiry_date: values.domain_expiry_date || null,
        repository_url: values.repository_url || '',
      }
      return isEdit && website
        ? websitesApi.update(website.id, payload)
        : websitesApi.create(payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['websites'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success(isEdit ? 'Website updated.' : 'Website created.')
      onClose()
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to save website.')),
  })

  const clients = clientsQuery.data?.results ?? []

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit Website' : 'New Website'}
      description="Register website metadata, CMS stack, hosting, and certificate/domain dates."
      maxWidthClass="max-w-2xl"
    >
      <form
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        className="space-y-4"
        noValidate
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="website_client" className="block text-xs font-medium text-slate-700">
              Client *
            </label>
            <select
              id="website_client"
              {...register('client')}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Select client...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company_name}
                </option>
              ))}
            </select>
            {errors.client && (
              <p className="mt-1 text-xs text-rose-600">{errors.client.message}</p>
            )}
          </div>
          <div>
            <label htmlFor="website_name" className="block text-xs font-medium text-slate-700">
              Website Name *
            </label>
            <input
              id="website_name"
              {...register('name')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            {errors.name && <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p>}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="website_domain" className="block text-xs font-medium text-slate-700">
              Domain *
            </label>
            <input
              id="website_domain"
              placeholder="example.com"
              {...register('domain')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            {errors.domain && (
              <p className="mt-1 text-xs text-rose-600">{errors.domain.message}</p>
            )}
          </div>
          <div>
            <label htmlFor="hosting_provider" className="block text-xs font-medium text-slate-700">
              Hosting Provider
            </label>
            <input
              id="hosting_provider"
              placeholder="AWS EC2"
              {...register('hosting_provider')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="website_type" className="block text-xs font-medium text-slate-700">
              Type
            </label>
            <select
              id="website_type"
              {...register('website_type')}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="CORPORATE">Corporate</option>
              <option value="ECOMMERCE">E-Commerce</option>
              <option value="BLOG">Blog</option>
              <option value="PORTFOLIO">Portfolio</option>
              <option value="LANDING_PAGE">Landing Page</option>
            </select>
          </div>
          <div>
            <label htmlFor="cms_type" className="block text-xs font-medium text-slate-700">
              CMS
            </label>
            <select
              id="cms_type"
              {...register('cms_type')}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="WORDPRESS">WordPress</option>
              <option value="SHOPIFY">Shopify</option>
              <option value="REACT">React</option>
              <option value="CUSTOM">Custom</option>
            </select>
          </div>
          <div>
            <label htmlFor="deployment_status" className="block text-xs font-medium text-slate-700">
              Deployment Status
            </label>
            <select
              id="deployment_status"
              {...register('deployment_status')}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="ACTIVE">Active</option>
              <option value="MAINTENANCE">Maintenance</option>
              <option value="DEPLOYING">Deploying</option>
              <option value="INACTIVE">Inactive</option>
              <option value="FAILED">Failed</option>
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="server_ip" className="block text-xs font-medium text-slate-700">
              Server IP
            </label>
            <input
              id="server_ip"
              placeholder="203.0.113.10"
              {...register('server_ip')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="repository_url" className="block text-xs font-medium text-slate-700">
              Repository URL
            </label>
            <input
              id="repository_url"
              placeholder="https://github.com/org/site"
              {...register('repository_url')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            {errors.repository_url && (
              <p className="mt-1 text-xs text-rose-600">{errors.repository_url.message}</p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex items-center gap-2 pt-5">
            <input
              id="ssl_enabled"
              type="checkbox"
              {...register('ssl_enabled')}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            <label htmlFor="ssl_enabled" className="text-xs font-medium text-slate-700">
              SSL Enabled
            </label>
          </div>
          <div>
            <label htmlFor="ssl_expiry_date" className="block text-xs font-medium text-slate-700">
              SSL Expiry Date
            </label>
            <input
              id="ssl_expiry_date"
              type="date"
              disabled={!sslEnabled}
              {...register('ssl_expiry_date')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100 focus:border-indigo-500 focus:outline-none"
            />
            {errors.ssl_expiry_date && (
              <p className="mt-1 text-xs text-rose-600">{errors.ssl_expiry_date.message}</p>
            )}
          </div>
          <div>
            <label htmlFor="domain_expiry_date" className="block text-xs font-medium text-slate-700">
              Domain Expiry Date
            </label>
            <input
              id="domain_expiry_date"
              type="date"
              {...register('domain_expiry_date')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {mutation.isPending ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Website'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
