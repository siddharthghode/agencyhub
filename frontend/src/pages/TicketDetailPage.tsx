import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Clock } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'

import { authApi } from '@/api/auth'
import { ticketsApi } from '@/api/tickets'
import { PageHeader } from '@/components/common/PageHeader'
import { ErrorState, LoadingState } from '@/components/common/StateViews'
import { StatusBadge } from '@/components/common/StatusBadge'
import { FadeContent } from '@/components/reactbits/FadeContent'
import { useAuth } from '@/features/auth/AuthContext'
import type { TicketPriority, TicketStatus } from '@/types/api'
import { formatDateTime, getApiErrorMessage } from '@/utils/format'

export function TicketDetailPage() {
  const { id = '' } = useParams()
  const { user, hasRole } = useAuth()
  const queryClient = useQueryClient()

  const isManagerOrAdmin = hasRole('ADMIN', 'MANAGER')
  const isAdmin = hasRole('ADMIN')

  const ticketQuery = useQuery({
    queryKey: ['tickets', id],
    queryFn: () => ticketsApi.get(id),
    enabled: Boolean(id),
  })

  const historyQuery = useQuery({
    queryKey: ['tickets', id, 'history'],
    queryFn: () => ticketsApi.history(id),
    enabled: Boolean(id),
  })

  // Only ADMIN has backend access to /api/v1/auth/users/ in Phase 2.
  const usersQuery = useQuery({
    queryKey: ['auth', 'users', 'active'],
    queryFn: () => authApi.listUsers({ is_active: true, page_size: 100 }),
    enabled: isAdmin,
  })

  const [nextStatus, setNextStatus] = useState<TicketStatus>('OPEN')
  const [nextPriority, setNextPriority] = useState<TicketPriority>('MEDIUM')
  const [assigneeId, setAssigneeId] = useState<string>('')
  const [actionNote, setActionNote] = useState('')

  useEffect(() => {
    if (ticketQuery.data) {
      setNextStatus(ticketQuery.data.status)
      setNextPriority(ticketQuery.data.priority)
      setAssigneeId(ticketQuery.data.assigned_to ?? '')
    }
  }, [ticketQuery.data])

  const invalidateTicket = () => {
    queryClient.invalidateQueries({ queryKey: ['tickets', id] })
    queryClient.invalidateQueries({ queryKey: ['tickets', id, 'history'] })
    queryClient.invalidateQueries({ queryKey: ['tickets'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  }

  const statusMutation = useMutation({
    mutationFn: () => ticketsApi.updateStatus(id, nextStatus, actionNote),
    onSuccess: () => {
      invalidateTicket()
      setActionNote('')
      toast.success('Ticket status updated.')
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Unable to update status.')),
  })

  const priorityMutation = useMutation({
    mutationFn: () => ticketsApi.updatePriority(id, nextPriority, actionNote),
    onSuccess: () => {
      invalidateTicket()
      setActionNote('')
      toast.success('Ticket priority updated.')
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Unable to update priority.')),
  })

  const assignMutation = useMutation({
    mutationFn: () => ticketsApi.assign(id, assigneeId || null, actionNote),
    onSuccess: () => {
      invalidateTicket()
      setActionNote('')
      toast.success('Ticket assignment updated.')
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Unable to assign ticket.')),
  })

  if (ticketQuery.isLoading) {
    return <LoadingState label="Loading ticket..." />
  }

  if (ticketQuery.isError || !ticketQuery.data) {
    return (
      <ErrorState
        message={getApiErrorMessage(ticketQuery.error, 'Ticket not found.')}
        onRetry={() => ticketQuery.refetch()}
      />
    )
  }

  const ticket = ticketQuery.data
  const canUpdateStatus =
    isManagerOrAdmin ||
    ticket.created_by.id === user?.id ||
    ticket.assigned_to === user?.id
  const historyEntries = historyQuery.data?.results ?? []
  const staffUsers = usersQuery.data?.results ?? []

  return (
    <FadeContent className="space-y-6">
      <Link
        to="/tickets"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Support Tickets
      </Link>

      <PageHeader
        title={ticket.title}
        subtitle={`Opened ${formatDateTime(ticket.created_at)} by ${ticket.created_by.first_name} ${ticket.created_by.last_name}`}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge value={ticket.priority} />
            <StatusBadge value={ticket.status} />
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Description</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
              {ticket.description}
            </p>
            <dl className="mt-5 grid gap-4 border-t border-slate-100 pt-4 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-slate-500">Category</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{ticket.category}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Related Client</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {ticket.related_client && ticket.related_client_name ? (
                    <Link
                      to={`/clients/${ticket.related_client}`}
                      className="text-indigo-600 hover:underline"
                    >
                      {ticket.related_client_name}
                    </Link>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Related Server</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {ticket.related_server && ticket.related_server_name ? (
                    <Link
                      to={`/infrastructure/${ticket.related_server}`}
                      className="text-indigo-600 hover:underline"
                    >
                      {ticket.related_server_name}
                    </Link>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-4 text-sm font-semibold text-slate-900">Ticket History</h2>
            {historyQuery.isLoading ? (
              <p className="text-xs text-slate-500">Loading history...</p>
            ) : historyEntries.length === 0 ? (
              <p className="text-xs text-slate-500">No changes recorded yet.</p>
            ) : (
              <ol className="space-y-3">
                {historyEntries.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-start gap-3 rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs"
                  >
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <div className="min-w-0 flex-1">
                      <p className="text-slate-800">
                        <span className="font-semibold">
                          {entry.changed_by.first_name} {entry.changed_by.last_name}
                        </span>{' '}
                        updated <span className="font-medium">{entry.field_name}</span>
                        {entry.old_value ? ` from "${entry.old_value}"` : ''} to{' '}
                        <span className="font-medium">&ldquo;{entry.new_value}&rdquo;</span>
                      </p>
                      {entry.note && <p className="mt-1 text-slate-600">{entry.note}</p>}
                      <p className="mt-1 text-[11px] text-slate-400">
                        {formatDateTime(entry.created_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Ticket Controls</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Current assignee:{' '}
              <span className="font-medium text-slate-800">
                {ticket.assigned_to_detail
                  ? `${ticket.assigned_to_detail.first_name} ${ticket.assigned_to_detail.last_name}`
                  : 'Unassigned'}
              </span>
            </p>
            {ticket.resolved_at && (
              <p className="mt-1 text-xs text-emerald-700">
                Resolved: {formatDateTime(ticket.resolved_at)}
              </p>
            )}

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="action_note" className="block text-xs font-medium text-slate-700">
                  Audit Note (Optional)
                </label>
                <input
                  id="action_note"
                  value={actionNote}
                  onChange={(e) => setActionNote(e.target.value)}
                  placeholder="Reason for update..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {canUpdateStatus ? (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <label htmlFor="ticket_status_select" className="block text-xs font-medium text-slate-700">
                    Status
                  </label>
                  <div className="flex gap-2">
                    <select
                      id="ticket_status_select"
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as TicketStatus)}
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="OPEN">Open</option>
                      <option value="IN_PROGRESS">In Progress</option>
                      <option value="ON_HOLD">On Hold</option>
                      <option value="RESOLVED">Resolved</option>
                      <option value="CLOSED">Closed</option>
                    </select>
                    <button
                      type="button"
                      disabled={statusMutation.isPending}
                      onClick={() => statusMutation.mutate()}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      Update
                    </button>
                  </div>
                </div>
              ) : (
                <p className="border-t border-slate-100 pt-3 text-xs text-slate-500">
                  Only the creator, assigned engineer, managers, or admins can modify this ticket.
                </p>
              )}

              {isManagerOrAdmin && (
                <>
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <label
                      htmlFor="ticket_priority_select"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Priority
                    </label>
                    <div className="flex gap-2">
                      <select
                        id="ticket_priority_select"
                        value={nextPriority}
                        onChange={(e) => setNextPriority(e.target.value as TicketPriority)}
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="LOW">Low</option>
                        <option value="MEDIUM">Medium</option>
                        <option value="HIGH">High</option>
                        <option value="CRITICAL">Critical</option>
                      </select>
                      <button
                        type="button"
                        disabled={priorityMutation.isPending}
                        onClick={() => priorityMutation.mutate()}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                      >
                        Save
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <label
                      htmlFor="ticket_assign_select"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Assign To
                    </label>
                    {isAdmin ? (
                      <div className="flex gap-2">
                        <select
                          id="ticket_assign_select"
                          value={assigneeId}
                          onChange={(e) => setAssigneeId(e.target.value)}
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="">Unassigned</option>
                          {staffUsers.map((staff) => (
                            <option key={staff.id} value={staff.id}>
                              {staff.first_name} {staff.last_name} ({staff.role})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={assignMutation.isPending}
                          onClick={() => assignMutation.mutate()}
                          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                        >
                          Assign
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex gap-2">
                          <input
                            id="ticket_assign_select"
                            value={assigneeId}
                            onChange={(e) => setAssigneeId(e.target.value)}
                            placeholder="Staff user UUID (or blank)"
                            className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
                          />
                          <button
                            type="button"
                            disabled={assignMutation.isPending}
                            onClick={() => assignMutation.mutate()}
                            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                          >
                            Assign
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => user && setAssigneeId(user.id)}
                          className="text-[11px] font-medium text-indigo-600 hover:underline"
                        >
                          Fill my user ID
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </FadeContent>
  )
}
