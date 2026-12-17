import {
  AppWindow,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  MailCheck,
  Send,
  Settings,
  X,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'

import { useAuth } from '@/features/auth/AuthContext'

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/applications', label: 'Applications', icon: AppWindow },
  { to: '/deliveries', label: 'Delivery Logs', icon: MailCheck },
  { to: '/settings', label: 'Settings', icon: Settings },
]

interface SidebarProps {
  collapsed: boolean
  mobileOpen: boolean
  onToggleCollapse: () => void
  onCloseMobile: () => void
}

export function Sidebar({
  collapsed,
  mobileOpen,
  onToggleCollapse,
  onCloseMobile,
}: SidebarProps) {
  const { user, apiKeyApp } = useAuth()
  const initials = user
    ? `${user.first_name?.[0] ?? ''}${user.last_name?.[0] ?? ''}`.toUpperCase() || 'CN'
    : apiKeyApp
      ? apiKeyApp.name.slice(0, 2).toUpperCase()
      : 'CN'

  const content = (
    <div className="flex h-full flex-col border-r border-slate-200 bg-white">
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
            <Send className="h-4 w-4" />
          </div>
          {!collapsed && (
            <div className="truncate">
              <span className="text-sm font-semibold tracking-tight text-slate-900">
                CloudNotify
              </span>
              <p className="text-[11px] leading-tight text-slate-500">SES Delivery Console</p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:inline-flex"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onCloseMobile}
            title={collapsed ? label : undefined}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">{label}</span>}
          </NavLink>
        ))}

        <a
          href="/api/docs/"
          target="_blank"
          rel="noreferrer"
          title={collapsed ? 'API Docs (Swagger)' : undefined}
          className="group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <BookOpen className="h-4 w-4 shrink-0" />
          {!collapsed && <span className="truncate">Swagger API Docs</span>}
        </a>
      </nav>

      {(user || apiKeyApp) && (
        <div className="border-t border-slate-200 p-3">
          <div className="flex items-center gap-2.5 rounded-lg bg-slate-50 p-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">
              {initials}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {user ? `${user.first_name} ${user.last_name}` : apiKeyApp?.name}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {user ? user.role : `API Key (${apiKeyApp?.key_prefix}...)`}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )

  return (
    <>
      <aside
        className={`hidden shrink-0 transition-all duration-200 lg:block ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{content}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 h-full w-64">{content}</aside>
        </div>
      )}
    </>
  )
}
