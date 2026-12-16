import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import { authApi, type LoginPayload } from '@/api/auth'
import { setSessionExpiredHandler } from '@/api/client'
import type { User, UserRole } from '@/types/api'
import { tokenStorage } from '@/utils/tokenStorage'

interface AuthContextValue {
  user: User | null
  isAuthenticated: boolean
  isInitializing: boolean
  login: (payload: LoginPayload) => Promise<User>
  logout: () => Promise<void>
  refreshUser: () => Promise<User | null>
  hasRole: (...roles: UserRole[]) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

// Single-flight promise prevents React StrictMode double-mount from rotating the refresh token twice.
let bootstrapPromise: Promise<User | null> | null = null

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [isInitializing, setIsInitializing] = useState(true)

  const clearSession = useCallback(
    (notify = false) => {
      tokenStorage.clear()
      setUser(null)
      queryClient.clear()
      if (notify) {
        toast.error('Your session expired. Please sign in again.')
      }
    },
    [queryClient],
  )

  useEffect(() => {
    setSessionExpiredHandler(() => clearSession(true))
    return () => setSessionExpiredHandler(null)
  }, [clearSession])

  useEffect(() => {
    let active = true

    async function bootstrapSession() {
      const existingRefresh = tokenStorage.getRefreshToken()
      if (!existingRefresh) {
        if (active) setIsInitializing(false)
        return
      }
      if (!bootstrapPromise) {
        bootstrapPromise = (async () => {
          const refreshed = await authApi.refresh(existingRefresh)
          tokenStorage.setTokens(refreshed.access, refreshed.refresh ?? existingRefresh)
          return authApi.me()
        })().finally(() => {
          bootstrapPromise = null
        })
      }

      try {
        const currentUser = await bootstrapPromise
        if (active) setUser(currentUser)
      } catch {
        tokenStorage.clear()
        if (active) setUser(null)
      } finally {
        if (active) setIsInitializing(false)
      }
    }

    bootstrapSession()
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (payload: LoginPayload) => {
    const response = await authApi.login(payload)
    tokenStorage.setTokens(response.access, response.refresh)
    setUser(response.user)
    return response.user
  }, [])

  const logout = useCallback(async () => {
    const refresh = tokenStorage.getRefreshToken()
    try {
      if (refresh) {
        await authApi.logout(refresh)
      }
    } catch {
      // Clear client session even if refresh token already expired server-side.
    } finally {
      clearSession(false)
    }
  }, [clearSession])

  const refreshUser = useCallback(async () => {
    const currentUser = await authApi.me()
    setUser(currentUser)
    return currentUser
  }, [])

  const hasRole = useCallback(
    (...roles: UserRole[]) => (user ? roles.includes(user.role) : false),
    [user],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isInitializing,
      login,
      logout,
      refreshUser,
      hasRole,
    }),
    [user, isInitializing, login, logout, refreshUser, hasRole],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return ctx
}
