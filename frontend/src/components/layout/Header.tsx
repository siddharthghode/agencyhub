import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Bell, ChevronRight, LogOut, Menu, Settings } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { dashboardApi } from '@/api/dashboard'
import { ShinyText } from '@/components/reactbits/ShinyText'
import { useAuth } from '@/features/auth/AuthContext'
import type { WsConnectionState } from '@/hooks/useNotificationSocket'

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Overview',
  '/applications': 'Applications',
  '/deliveries': 'Delivery Logs',
  '/settings': 'Settings',
}

function getBreadcrumbMeta(pathname: string): { title: string; trail: string[] } {
  const base = `/${pathname.split('/')[1] || 'dashboard'}`
  const baseTitle = ROUTE_TITLES[base] || 'CloudNotify'
  return { title: baseTitle, trail: ['CloudNotify', baseTitle] }
}

interface HeaderProps {
  onOpenMobileMenu: () => void
  wsStatus?: WsConnectionState
}

export function Header({ onOpenMobileMenu, wsStatus = 'disconnected' }: HeaderProps) {
  const { user, apiKeyApp, isAuthenticated, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [profileOpen, setProfileOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)

  const { data: dashboard } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => dashboardApi.getMetrics(),
    staleTime: 60_000,
    enabled: isAuthenticated,
  })

  const { title, trail } = getBreadcrumbMeta(location.pathname)
  const initials = user
    ? `${user.first_name?.[0] ?? ''}${user.last_name?.[0] ?? ''}`.toUpperCase() || 'CN'
    : apiKeyApp
      ? apiKeyApp.name.slice(0, 2).toUpperCase()
      : 'CN'

  const alerts: string[] = []
  if (dashboard?.summary.failed_emails) {
    alerts.push(`${dashboard.summary.failed_emails} email delivery record(s) reported FAILED status.`)
  }
  if (dashboard?.summary.pending_events) {
    alerts.push(`${dashboard.summary.pending_events} notification event(s) queued in Redis/Celery.`)
  }

  const handleLogout = async () => {
    setProfileOpen(false)
    await logout()
    navigate('/login')
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-slate-500">
            {trail.map((item, idx) => (
              <span key={item} className="inline-flex items-center gap-1 truncate">
                {idx > 0 && <ChevronRight className="h-3 w-3 shrink-0 text-slate-400" />}
                <span className={idx === trail.length - 1 ? 'font-medium text-slate-700' : ''}>
                  {item}
                </span>
              </span>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
            <ShinyText className="hidden text-[11px] sm:inline-flex">Amazon SES</ShinyText>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <span
          title={`WebSocket status: ${wsStatus}`}
          className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium sm:inline-flex ${
            wsStatus === 'connected'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : wsStatus === 'connecting'
                ? 'border-amber-200 bg-amber-50 text-amber-700'
                : 'border-slate-200 bg-slate-50 text-slate-500'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              wsStatus === 'connected'
                ? 'animate-pulse bg-emerald-500'
                : wsStatus === 'connecting'
                  ? 'bg-amber-500'
                  : 'bg-slate-400'
            }`}
          />
          {wsStatus === 'connected' ? 'Live WS' : wsStatus === 'connecting' ? 'WS Connecting' : 'WS Offline'}
        </span>

        <div className="relative">
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => {
              setNotificationsOpen((prev) => !prev)
              setProfileOpen(false)
            }}
            className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <Bell className="h-4 w-4" />
            {alerts.length > 0 && (
              <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500" />
            )}
          </button>

          {notificationsOpen && (
            <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
              <p className="text-xs font-semibold text-slate-900">Delivery Queue Alerts</p>
              <div className="mt-2 space-y-2">
                {alerts.length === 0 ? (
                  <p className="text-xs text-slate-500">All queued deliveries are healthy.</p>
                ) : (
                  alerts.map((msg) => (
                    <div
                      key={msg}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-900"
                    >
                      {msg}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev)
              setNotificationsOpen(false)
            }}
            aria-label="Account menu"
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white py-1 pr-2.5 pl-1.5 hover:bg-slate-50"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">
              {initials}
            </div>
            <span className="hidden text-xs font-medium text-slate-700 sm:inline">
              {user ? `${user.first_name} ${user.last_name}` : apiKeyApp?.name}
            </span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg">
              <div className="border-b border-slate-100 px-3 py-2">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {user ? user.email : apiKeyApp?.owner}
                </p>
                <p className="text-[11px] text-slate-500">
                  {user ? `Role: ${user.role}` : `App Key: ${apiKeyApp?.key_prefix}...`}
                </p>
              </div>
              {user && (
                <Link
                  to="/settings"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
                >
                  <Settings className="h-3.5 w-3.5" />
                  Profile &amp; Settings
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-2 border-t border-slate-100 px-3 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
