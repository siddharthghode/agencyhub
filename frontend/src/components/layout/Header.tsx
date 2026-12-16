import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Bell,
  ChevronRight,
  LogOut,
  Menu,
  Search,
  Settings,
  User as UserIcon,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { dashboardApi } from '@/api/dashboard'
import { useAuth } from '@/features/auth/AuthContext'

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Overview',
  '/clients': 'Clients',
  '/websites': 'Websites',
  '/infrastructure': 'Infrastructure',
  '/tickets': 'Support Tickets',
  '/backups': 'Backups',
  '/settings': 'Settings',
}

function getBreadcrumbMeta(pathname: string): { title: string; trail: string[] } {
  const base = `/${pathname.split('/')[1] || 'dashboard'}`
  const baseTitle = ROUTE_TITLES[base] || 'AgencyHub'
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length > 1) {
    return { title: `${baseTitle} Details`, trail: ['AgencyHub', baseTitle, 'Details'] }
  }
  return { title: baseTitle, trail: ['AgencyHub', baseTitle] }
}

interface HeaderProps {
  onOpenMobileMenu: () => void
}

export function Header({ onOpenMobileMenu }: HeaderProps) {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [searchTerm, setSearchTerm] = useState('')
  const [profileOpen, setProfileOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)

  const { data: dashboard } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => dashboardApi.getMetrics(),
    staleTime: 60_000,
    enabled: Boolean(user),
  })

  const { title, trail } = getBreadcrumbMeta(location.pathname)
  const initials = user
    ? `${user.first_name?.[0] ?? ''}${user.last_name?.[0] ?? ''}`.toUpperCase() || 'AH'
    : 'AH'

  const alerts: string[] = []
  if (dashboard?.summary.critical_tickets) {
    alerts.push(`${dashboard.summary.critical_tickets} critical support ticket(s) require attention.`)
  }
  if (dashboard?.summary.failed_backups) {
    alerts.push(`${dashboard.summary.failed_backups} backup record(s) reported FAILED status.`)
  }

  const handleSearch = (event: FormEvent) => {
    event.preventDefault()
    const query = searchTerm.trim()
    if (!query) return
    const target = location.pathname.startsWith('/clients')
      ? '/clients'
      : location.pathname.startsWith('/websites')
        ? '/websites'
        : location.pathname.startsWith('/infrastructure')
          ? '/infrastructure'
          : '/tickets'
    navigate(`${target}?search=${encodeURIComponent(query)}`)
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
          <p className="truncate text-sm font-semibold text-slate-900">{title}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <form onSubmit={handleSearch} className="relative hidden md:block">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Quick search..."
            aria-label="Quick search"
            className="w-52 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none lg:w-64"
          />
        </form>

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
              <p className="text-xs font-semibold text-slate-900">Operational Alerts</p>
              <div className="mt-2 space-y-2">
                {alerts.length === 0 ? (
                  <p className="text-xs text-slate-500">No active critical alerts.</p>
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
            aria-label="User profile menu"
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white py-1 pr-2.5 pl-1.5 hover:bg-slate-50"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">
              {initials}
            </div>
            <span className="hidden text-xs font-medium text-slate-700 sm:inline">
              {user?.first_name} {user?.last_name}
            </span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg">
              <div className="border-b border-slate-100 px-3 py-2">
                <p className="truncate text-xs font-semibold text-slate-900">{user?.email}</p>
                <p className="text-[11px] text-slate-500">Role: {user?.role}</p>
              </div>
              <Link
                to="/settings"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
              >
                <UserIcon className="h-3.5 w-3.5" />
                Profile &amp; Settings
              </Link>
              <Link
                to="/settings"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
              >
                <Settings className="h-3.5 w-3.5" />
                Change Password
              </Link>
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
