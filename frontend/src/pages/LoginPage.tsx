import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { BookOpen, KeyRound, Loader2, PlusCircle, Send, UserCheck } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'

import { cloudNotifyApi } from '@/api/notifications'
import { Modal } from '@/components/common/Modal'
import { BlurText } from '@/components/reactbits/BlurText'
import { ShinyText } from '@/components/reactbits/ShinyText'
import { SpotlightCard } from '@/components/reactbits/SpotlightCard'
import { useAuth } from '@/features/auth/AuthContext'
import {
  apiKeyAuthSchema,
  loginSchema,
  registerApplicationSchema,
  type ApiKeyAuthFormValues,
  type LoginFormValues,
  type RegisterApplicationFormValues,
} from '@/schemas'
import type { ApplicationRegisterResponse } from '@/types/api'
import { getApiErrorMessage } from '@/utils/format'

export function LoginPage() {
  const { login, connectWithApiKey, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mode, setMode] = useState<'admin' | 'apikey'>('admin')
  const [serverError, setServerError] = useState<string | null>(null)
  const [registerModalOpen, setRegisterModalOpen] = useState(false)
  const [createdApp, setCreatedApp] = useState<ApplicationRegisterResponse | null>(null)

  const fromPath =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/dashboard'

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const apiKeyForm = useForm<ApiKeyAuthFormValues>({
    resolver: zodResolver(apiKeyAuthSchema),
    defaultValues: { api_key: '' },
  })

  const regForm = useForm<RegisterApplicationFormValues>({
    resolver: zodResolver(registerApplicationSchema),
    defaultValues: { name: '', owner: '', description: '', rate_limit_per_minute: 60 },
  })

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />
  }

  const onAdminSubmit = async (values: LoginFormValues) => {
    setServerError(null)
    try {
      await login(values)
      toast.success('Signed in to CloudNotify.')
      navigate(fromPath, { replace: true })
    } catch (error) {
      setServerError(getApiErrorMessage(error, 'Invalid email or password.'))
    }
  }

  const onApiKeySubmit = async (values: ApiKeyAuthFormValues) => {
    setServerError(null)
    try {
      const app = await connectWithApiKey(values.api_key)
      toast.success(`Connected as ${app.name}.`)
      navigate(fromPath, { replace: true })
    } catch (error) {
      setServerError(getApiErrorMessage(error, 'Invalid or inactive API key.'))
    }
  }

  const onRegisterApp = async (values: RegisterApplicationFormValues) => {
    try {
      const res = await cloudNotifyApi.registerApplication(values)
      setCreatedApp(res)
      regForm.reset()
      toast.success('Application registered! Copy your one-time API key.')
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to register application.'))
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-slate-50 via-indigo-50/30 to-slate-100 px-4 py-12">
      <SpotlightCard
        className="w-full max-w-md p-8"
        spotlightColor="rgba(79, 70, 229, 0.08)"
      >
        <div className="mb-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
              <Send className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-slate-900">
                <BlurText>CloudNotify</BlurText>
              </h1>
              <ShinyText className="text-xs">Multi-Tenant Email Delivery</ShinyText>
            </div>
          </div>
          <a
            href="/api/docs/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <BookOpen className="h-3.5 w-3.5" />
            API Docs
          </a>
        </div>

        <h2 className="text-base font-semibold text-slate-900">Developer Console</h2>
        <p className="mt-1 text-xs text-slate-500">
          Sign in with an admin account or inspect metrics using your application API key.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => {
              setMode('admin')
              setServerError(null)
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 transition-colors ${
              mode === 'admin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            Admin Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('apikey')
              setServerError(null)
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 transition-colors ${
              mode === 'apikey' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            App API Key
          </button>
        </div>

        {serverError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700"
          >
            {serverError}
          </div>
        )}

        {mode === 'admin' ? (
          <form onSubmit={loginForm.handleSubmit(onAdminSubmit)} className="mt-5 space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="block text-xs font-medium text-slate-700">
                Email address
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                {...loginForm.register('email')}
                placeholder="admin@cloudnotify.local"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 focus:outline-none"
              />
              {loginForm.formState.errors.email && (
                <p className="mt-1 text-xs text-rose-600">
                  {loginForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-medium text-slate-700">
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                {...loginForm.register('password')}
                placeholder="••••••••••••"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 focus:outline-none"
              />
              {loginForm.formState.errors.password && (
                <p className="mt-1 text-xs text-rose-600">
                  {loginForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loginForm.formState.isSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {loginForm.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {loginForm.formState.isSubmitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        ) : (
          <form onSubmit={apiKeyForm.handleSubmit(onApiKeySubmit)} className="mt-5 space-y-4" noValidate>
            <div>
              <label htmlFor="api_key" className="block text-xs font-medium text-slate-700">
                Application API Key
              </label>
              <input
                id="api_key"
                type="password"
                {...apiKeyForm.register('api_key')}
                placeholder="cn_live_..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 focus:outline-none"
              />
              {apiKeyForm.formState.errors.api_key && (
                <p className="mt-1 text-xs text-rose-600">
                  {apiKeyForm.formState.errors.api_key.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={apiKeyForm.formState.isSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {apiKeyForm.formState.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {apiKeyForm.formState.isSubmitting ? 'Connecting...' : 'Open App Dashboard'}
            </button>
          </form>
        )}

        <div className="mt-5 border-t border-slate-100 pt-4 text-center">
          <button
            type="button"
            onClick={() => {
              setCreatedApp(null)
              setRegisterModalOpen(true)
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700 hover:underline"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Register a new application
          </button>
        </div>
      </SpotlightCard>

      <Modal
        open={registerModalOpen}
        onClose={() => setRegisterModalOpen(false)}
        title={createdApp ? 'Application Registered' : 'Register Application'}
      >
        {createdApp ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              {createdApp.message}
            </div>
            <div>
              <p className="text-xs font-medium text-slate-600">One-Time API Key</p>
              <div className="mt-1 flex items-center gap-2">
                <code className="flex-1 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900">
                  {createdApp.api_key}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(createdApp.api_key)
                    toast.success('API key copied to clipboard.')
                  }}
                  className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  Copy
                </button>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={async () => {
                  const key = createdApp.api_key
                  setRegisterModalOpen(false)
                  await connectWithApiKey(key)
                  navigate('/dashboard', { replace: true })
                }}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                Open Dashboard with Key
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={regForm.handleSubmit(onRegisterApp)} className="space-y-3" noValidate>
            <div>
              <label className="block text-xs font-medium text-slate-700">Application Name</label>
              <input
                {...regForm.register('name')}
                placeholder="OrderService"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              {regForm.formState.errors.name && (
                <p className="mt-1 text-xs text-rose-600">{regForm.formState.errors.name.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Owner / Team Email</label>
              <input
                {...regForm.register('owner')}
                placeholder="platform-team@example.com"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              {regForm.formState.errors.owner && (
                <p className="mt-1 text-xs text-rose-600">{regForm.formState.errors.owner.message}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Description</label>
              <input
                {...regForm.register('description')}
                placeholder="Transactional order and shipping emails"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Rate Limit (requests / min)
              </label>
              <input
                type="number"
                {...regForm.register('rate_limit_per_minute')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRegisterModalOpen(false)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={regForm.formState.isSubmitting}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {regForm.formState.isSubmitting ? 'Registering...' : 'Register'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}
