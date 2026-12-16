import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { clientsApi } from '@/api/clients'
import { infrastructureApi } from '@/api/infrastructure'
import { ticketsApi } from '@/api/tickets'
import { Modal } from '@/components/common/Modal'
import { ticketCreateSchema, type TicketCreateFormValues } from '@/schemas'
import { getApiErrorMessage } from '@/utils/format'

interface TicketFormModalProps {
  open: boolean
  onClose: () => void
}

export function TicketFormModal({ open, onClose }: TicketFormModalProps) {
  const queryClient = useQueryClient()

  const clientsQuery = useQuery({
    queryKey: ['clients', 'ticket-options'],
    queryFn: () => clientsApi.list({ page_size: 100 }),
    enabled: open,
  })

  const serversQuery = useQuery({
    queryKey: ['servers', 'ticket-options'],
    queryFn: () => infrastructureApi.listServers({ page_size: 100 }),
    enabled: open,
  })

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TicketCreateFormValues>({
    resolver: zodResolver(ticketCreateSchema),
    defaultValues: {
      title: '',
      description: '',
      category: 'WEBSITE',
      priority: 'MEDIUM',
      related_client: '',
      related_server: '',
    },
  })

  const mutation = useMutation({
    mutationFn: (values: TicketCreateFormValues) =>
      ticketsApi.create({
        title: values.title,
        description: values.description,
        category: values.category,
        priority: values.priority,
        related_client: values.related_client || null,
        related_server: values.related_server || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success('Support ticket created.')
      reset()
      onClose()
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to create ticket.')),
  })

  const clients = clientsQuery.data?.results ?? []
  const servers = serversQuery.data?.results ?? []

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New Support Ticket"
      description="Log an IT, website, security, or server support request."
    >
      <form
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        className="space-y-4"
        noValidate
      >
        <div>
          <label htmlFor="ticket_title" className="block text-xs font-medium text-slate-700">
            Title *
          </label>
          <input
            id="ticket_title"
            {...register('title')}
            placeholder="Short summary of the issue"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          {errors.title && <p className="mt-1 text-xs text-rose-600">{errors.title.message}</p>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ticket_category" className="block text-xs font-medium text-slate-700">
              Category
            </label>
            <select
              id="ticket_category"
              {...register('category')}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="WEBSITE">Website</option>
              <option value="SERVER">Server</option>
              <option value="NETWORK">Network</option>
              <option value="SECURITY">Security</option>
              <option value="SOFTWARE">Software</option>
              <option value="HARDWARE">Hardware</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <div>
            <label htmlFor="ticket_priority" className="block text-xs font-medium text-slate-700">
              Priority
            </label>
            <select
              id="ticket_priority"
              {...register('priority')}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="CRITICAL">Critical</option>
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="related_client" className="block text-xs font-medium text-slate-700">
              Related Client (Optional)
            </label>
            <select
              id="related_client"
              {...register('related_client')}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="">None</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="related_server" className="block text-xs font-medium text-slate-700">
              Related Server (Optional)
            </label>
            <select
              id="related_server"
              {...register('related_server')}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="">None</option>
              {servers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="ticket_description" className="block text-xs font-medium text-slate-700">
            Description *
          </label>
          <textarea
            id="ticket_description"
            rows={4}
            {...register('description')}
            placeholder="Describe observed behavior, steps to reproduce, and impact..."
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          {errors.description && (
            <p className="mt-1 text-xs text-rose-600">{errors.description.message}</p>
          )}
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
            {mutation.isPending ? 'Submitting...' : 'Create Ticket'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
