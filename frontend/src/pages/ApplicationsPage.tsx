import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Send } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { cloudNotifyApi } from '@/api/notifications'
import { DataTable, type Column } from '@/components/common/DataTable'
import { Modal } from '@/components/common/Modal'
import { PageHeader } from '@/components/common/PageHeader'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { StatusBadge } from '@/components/common/StatusBadge'
import { BlurText } from '@/components/reactbits/BlurText'
import { FadeContent } from '@/components/reactbits/FadeContent'
import {
  registerApplicationSchema,
  sendTestEventSchema,
  type RegisterApplicationFormValues,
  type SendTestEventFormValues,
} from '@/schemas'
import type { Application, ApplicationRegisterResponse } from '@/types/api'
import { formatDateTime, getApiErrorMessage } from '@/utils/format'
import { tokenStorage } from '@/utils/tokenStorage'

export function ApplicationsPage() {
  const queryClient = useQueryClient()
  const [registerOpen, setRegisterOpen] = useState(false)
  const [sendOpen, setSendOpen] = useState(false)
  const [createdApp, setCreatedApp] = useState<ApplicationRegisterResponse | null>(null)

  const appsQuery = useQuery({
    queryKey: ['applications'],
    queryFn: () => cloudNotifyApi.listApplications({ page_size: 50 }),
  })

  const regForm = useForm<RegisterApplicationFormValues>({
    resolver: zodResolver(registerApplicationSchema),
    defaultValues: { name: '', owner: '', description: '', rate_limit_per_minute: 60 },
  })

  const eventForm = useForm<SendTestEventFormValues>({
    resolver: zodResolver(sendTestEventSchema),
    defaultValues: {
      api_key: tokenStorage.getApiKey() ?? '',
      event_type: 'TEST_NOTIFICATION',
      recipient_email: '',
      subject: 'CloudNotify Test Notification',
      message: 'Hello from CloudNotify via Amazon SES.',
    },
  })

  const registerMutation = useMutation({
    mutationFn: (values: RegisterApplicationFormValues) =>
      cloudNotifyApi.registerApplication(values),
    onSuccess: (res) => {
      setCreatedApp(res)
      regForm.reset()
      queryClient.invalidateQueries({ queryKey: ['applications'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success('Application registered. Save the API key now.')
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to register application.')),
  })

  const sendEventMutation = useMutation({
    mutationFn: (values: SendTestEventFormValues) =>
      cloudNotifyApi.sendEvent(values.api_key, {
        event_type: values.event_type,
        recipient_email: values.recipient_email,
        subject: values.subject,
        message: values.message,
      }),
    onSuccess: (res) => {
      setSendOpen(false)
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      toast.success(`Event #${res.event_id} queued (${res.status}).`)
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to queue notification event.')),
  })

  const columns: Column<Application>[] = [
    {
      key: 'name',
      header: 'Application',
      render: (app) => (
        <div>
          <p className="font-medium text-slate-900">{app.name}</p>
          <p className="text-xs text-slate-500">{app.description || '—'}</p>
        </div>
      ),
    },
    { key: 'owner', header: 'Owner', render: (app) => app.owner },
    {
      key: 'key_prefix',
      header: 'Key Prefix',
      render: (app) => <code className="text-xs text-slate-600">{app.key_prefix}…</code>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (app) => <StatusBadge value={app.is_active ? 'ACTIVE' : 'INACTIVE'} />,
    },
    { key: 'events', header: 'Events', render: (app) => app.events_count },
    { key: 'sent', header: 'Sent', render: (app) => app.sent_count },
    { key: 'failed', header: 'Failed', render: (app) => app.failed_count },
    {
      key: 'created_at',
      header: 'Created',
      render: (app) => formatDateTime(app.created_at),
    },
  ]

  if (appsQuery.isError) {
    return (
      <ErrorState
        message={getApiErrorMessage(appsQuery.error, 'Failed to load registered applications.')}
        onRetry={() => appsQuery.refetch()}
      />
    )
  }

  return (
    <FadeContent className="space-y-6">
      <PageHeader
        title={<BlurText>Registered Applications</BlurText>}
        subtitle="Manage tenant applications. Full API keys are shown only once at creation."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSendOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Send className="h-3.5 w-3.5" />
              Send Test Event
            </button>
            <button
              type="button"
              onClick={() => {
                setCreatedApp(null)
                setRegisterOpen(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Register Application
            </button>
          </div>
        }
      />

      {appsQuery.isLoading ? (
        <LoadingState label="Loading registered applications..." />
      ) : (appsQuery.data?.results ?? []).length === 0 ? (
        <EmptyState
          title="No registered applications"
          description="Register an application to generate a hashed API key."
        />
      ) : (
        <DataTable
          columns={columns}
          data={appsQuery.data?.results ?? []}
          keyExtractor={(app) => String(app.id)}
        />
      )}

      <Modal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title={createdApp ? 'One-Time API Key Issued' : 'Register New Application'}
      >
        {createdApp ? (
          <div className="space-y-4">
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              {createdApp.message}
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs">
                {createdApp.api_key}
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(createdApp.api_key)
                  toast.success('Copied API key.')
                }}
                className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white"
              >
                Copy
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={regForm.handleSubmit((v) => registerMutation.mutate(v))}
            className="space-y-3"
            noValidate
          >
            <div>
              <label className="block text-xs font-medium text-slate-700">Name</label>
              <input
                {...regForm.register('name')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {regForm.formState.errors.name && (
                <p className="mt-1 text-xs text-rose-600">{regForm.formState.errors.name.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Owner</label>
              <input
                {...regForm.register('owner')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {regForm.formState.errors.owner && (
                <p className="mt-1 text-xs text-rose-600">{regForm.formState.errors.owner.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Description</label>
              <input
                {...regForm.register('description')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Rate Limit (/min)</label>
              <input
                type="number"
                {...regForm.register('rate_limit_per_minute')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRegisterOpen(false)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={registerMutation.isPending}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white disabled:opacity-60"
              >
                {registerMutation.isPending ? 'Creating...' : 'Create Application'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={sendOpen} onClose={() => setSendOpen(false)} title="Send Test Notification Event">
        <form
          onSubmit={eventForm.handleSubmit((v) => sendEventMutation.mutate(v))}
          className="space-y-3"
          noValidate
        >
          <div>
            <label className="block text-xs font-medium text-slate-700">Application API Key</label>
            <input
              type="password"
              {...eventForm.register('api_key')}
              placeholder="cn_live_..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
            />
            {eventForm.formState.errors.api_key && (
              <p className="mt-1 text-xs text-rose-600">
                {eventForm.formState.errors.api_key.message}
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Event Type</label>
            <input
              {...eventForm.register('event_type')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Recipient Email</label>
            <input
              type="email"
              {...eventForm.register('recipient_email')}
              placeholder="verified-recipient@example.com"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {eventForm.formState.errors.recipient_email && (
              <p className="mt-1 text-xs text-rose-600">
                {eventForm.formState.errors.recipient_email.message}
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Subject</label>
            <input
              {...eventForm.register('subject')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Message</label>
            <textarea
              rows={3}
              {...eventForm.register('message')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSendOpen(false)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sendEventMutation.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white disabled:opacity-60"
            >
              {sendEventMutation.isPending ? 'Queuing...' : 'Queue Notification'}
            </button>
          </div>
        </form>
      </Modal>
    </FadeContent>
  )
}
