import { useEffect, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'

import { authApi } from '@/api/auth'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { FadeContent } from '@/components/reactbits/FadeContent'
import { useAuth } from '@/features/auth/AuthContext'
import {
  changePasswordSchema,
  profileSchema,
  type ChangePasswordFormValues,
  type ProfileFormValues,
} from '@/schemas'
import { formatDateTime, getApiErrorMessage } from '@/utils/format'

const PREF_COMPACT_KEY = 'agencyhub_pref_compact_tables'

export function SettingsPage() {
  const { user, refreshUser } = useAuth()
  const [compactTables, setCompactTables] = useState(() => {
    try {
      return window.localStorage.getItem(PREF_COMPACT_KEY) === 'true'
    } catch {
      return false
    }
  })

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      first_name: user?.first_name ?? '',
      last_name: user?.last_name ?? '',
    },
  })

  useEffect(() => {
    if (user) {
      profileForm.reset({
        first_name: user.first_name,
        last_name: user.last_name,
      })
    }
  }, [user, profileForm])

  const passwordForm = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      old_password: '',
      new_password: '',
      confirm_password: '',
    },
  })

  const profileMutation = useMutation({
    mutationFn: (values: ProfileFormValues) => authApi.updateProfile(values),
    onSuccess: async () => {
      await refreshUser()
      toast.success('Profile updated.')
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to update profile.')),
  })

  const passwordMutation = useMutation({
    mutationFn: (values: ChangePasswordFormValues) => authApi.changePassword(values),
    onSuccess: () => {
      passwordForm.reset()
      toast.success('Password changed successfully.')
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to change password.')),
  })

  const toggleCompactTables = (next: boolean) => {
    setCompactTables(next)
    try {
      window.localStorage.setItem(PREF_COMPACT_KEY, String(next))
      toast.success('Display preference saved.')
    } catch {
      // Ignore storage error
    }
  }

  return (
    <FadeContent className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Manage your profile, account security, and interface preferences."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">User Profile</h2>
          <form
            onSubmit={profileForm.handleSubmit((v) => profileMutation.mutate(v))}
            className="mt-4 space-y-4"
            noValidate
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="first_name" className="block text-xs font-medium text-slate-700">
                  First Name
                </label>
                <input
                  id="first_name"
                  {...profileForm.register('first_name')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
                {profileForm.formState.errors.first_name && (
                  <p className="mt-1 text-xs text-rose-600">
                    {profileForm.formState.errors.first_name.message}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="last_name" className="block text-xs font-medium text-slate-700">
                  Last Name
                </label>
                <input
                  id="last_name"
                  {...profileForm.register('last_name')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
                {profileForm.formState.errors.last_name && (
                  <p className="mt-1 text-xs text-rose-600">
                    {profileForm.formState.errors.last_name.message}
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={profileMutation.isPending}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {profileMutation.isPending ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>

          {user && (
            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 text-xs">
              <div>
                <dt className="text-slate-500">Email</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{user.email}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Assigned Role</dt>
                <dd className="mt-0.5 font-medium text-slate-900">{user.role}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Account Status</dt>
                <dd className="mt-0.5">
                  <StatusBadge value={user.is_active ? 'ACTIVE' : 'INACTIVE'} />
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Member Since</dt>
                <dd className="mt-0.5 text-slate-700">{formatDateTime(user.created_at)}</dd>
              </div>
            </dl>
          )}
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Change Password</h2>
            <form
              onSubmit={passwordForm.handleSubmit((v) => passwordMutation.mutate(v))}
              className="mt-4 space-y-4"
              noValidate
            >
              <div>
                <label htmlFor="old_password" className="block text-xs font-medium text-slate-700">
                  Current Password
                </label>
                <input
                  id="old_password"
                  type="password"
                  {...passwordForm.register('old_password')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
                {passwordForm.formState.errors.old_password && (
                  <p className="mt-1 text-xs text-rose-600">
                    {passwordForm.formState.errors.old_password.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="new_password" className="block text-xs font-medium text-slate-700">
                  New Password
                </label>
                <input
                  id="new_password"
                  type="password"
                  {...passwordForm.register('new_password')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
                {passwordForm.formState.errors.new_password && (
                  <p className="mt-1 text-xs text-rose-600">
                    {passwordForm.formState.errors.new_password.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="confirm_password"
                  className="block text-xs font-medium text-slate-700"
                >
                  Confirm New Password
                </label>
                <input
                  id="confirm_password"
                  type="password"
                  {...passwordForm.register('confirm_password')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
                {passwordForm.formState.errors.confirm_password && (
                  <p className="mt-1 text-xs text-rose-600">
                    {passwordForm.formState.errors.confirm_password.message}
                  </p>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={passwordMutation.isPending}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {passwordMutation.isPending ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">Application Preferences</h2>
            <label className="mt-3 flex cursor-pointer items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-800">Compact table spacing</p>
                <p className="text-xs text-slate-500">
                  Stores display density preference in this browser.
                </p>
              </div>
              <input
                type="checkbox"
                checked={compactTables}
                onChange={(e) => toggleCompactTables(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
            </label>
          </div>
        </div>
      </div>
    </FadeContent>
  )
}
