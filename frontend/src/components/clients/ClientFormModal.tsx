import { useEffect } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { clientsApi } from '@/api/clients'
import { Modal } from '@/components/common/Modal'
import { clientSchema, type ClientFormValues } from '@/schemas'
import type { Client } from '@/types/api'
import { getApiErrorMessage } from '@/utils/format'

interface ClientFormModalProps {
  open: boolean
  client: Client | null
  onClose: () => void
}

export function ClientFormModal({ open, client, onClose }: ClientFormModalProps) {
  const queryClient = useQueryClient()
  const isEdit = Boolean(client)

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ClientFormValues>({
    resolver: zodResolver(clientSchema),
    defaultValues: {
      company_name: '',
      contact_person: '',
      email: '',
      phone: '',
      address: '',
      industry: '',
      status: 'ACTIVE',
      notes: '',
    },
  })

  useEffect(() => {
    if (client) {
      reset({
        company_name: client.company_name,
        contact_person: client.contact_person,
        email: client.email,
        phone: client.phone ?? '',
        address: client.address ?? '',
        industry: client.industry ?? '',
        status: client.status,
        notes: client.notes ?? '',
      })
    } else {
      reset({
        company_name: '',
        contact_person: '',
        email: '',
        phone: '',
        address: '',
        industry: '',
        status: 'ACTIVE',
        notes: '',
      })
    }
  }, [client, open, reset])

  const mutation = useMutation({
    mutationFn: (values: ClientFormValues) => {
      const payload = {
        ...values,
        phone: values.phone || '',
        address: values.address || '',
        industry: values.industry || '',
        notes: values.notes || '',
      }
      return isEdit && client
        ? clientsApi.update(client.id, payload)
        : clientsApi.create(payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success(isEdit ? 'Client updated.' : 'Client created.')
      onClose()
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to save client.'))
    },
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit Client' : 'New Client'}
      description="Manage agency client company and primary contact details."
    >
      <form
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        className="space-y-4"
        noValidate
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="company_name" className="block text-xs font-medium text-slate-700">
              Company Name *
            </label>
            <input
              id="company_name"
              {...register('company_name')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            {errors.company_name && (
              <p className="mt-1 text-xs text-rose-600">{errors.company_name.message}</p>
            )}
          </div>
          <div>
            <label htmlFor="contact_person" className="block text-xs font-medium text-slate-700">
              Contact Person *
            </label>
            <input
              id="contact_person"
              {...register('contact_person')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            {errors.contact_person && (
              <p className="mt-1 text-xs text-rose-600">{errors.contact_person.message}</p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="client_email" className="block text-xs font-medium text-slate-700">
              Email *
            </label>
            <input
              id="client_email"
              type="email"
              {...register('email')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
            )}
          </div>
          <div>
            <label htmlFor="phone" className="block text-xs font-medium text-slate-700">
              Phone
            </label>
            <input
              id="phone"
              {...register('phone')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="industry" className="block text-xs font-medium text-slate-700">
              Industry
            </label>
            <input
              id="industry"
              {...register('industry')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="client_status" className="block text-xs font-medium text-slate-700">
              Status
            </label>
            <select
              id="client_status"
              {...register('status')}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="address" className="block text-xs font-medium text-slate-700">
            Address
          </label>
          <input
            id="address"
            {...register('address')}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="notes" className="block text-xs font-medium text-slate-700">
            Notes
          </label>
          <textarea
            id="notes"
            rows={3}
            {...register('notes')}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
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
            {mutation.isPending ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Client'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
