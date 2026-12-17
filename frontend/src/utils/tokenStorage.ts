/**
 * Token storage strategy:
 * - Access tokens and optional API keys are kept exclusively in JS memory (never localStorage)
 *   to minimize XSS exposure.
 * - Refresh tokens are kept in sessionStorage (tab-scoped, cleared when tab closes).
 */
const REFRESH_TOKEN_KEY = 'cloudnotify_refresh_token'

let inMemoryAccessToken: string | null = null
let inMemoryApiKey: string | null = null

export const tokenStorage = {
  getAccessToken(): string | null {
    return inMemoryAccessToken
  },

  setAccessToken(token: string | null): void {
    inMemoryAccessToken = token
  },

  getApiKey(): string | null {
    return inMemoryApiKey
  },

  setApiKey(key: string | null): void {
    inMemoryApiKey = key
  },

  getRefreshToken(): string | null {
    try {
      return window.sessionStorage.getItem(REFRESH_TOKEN_KEY)
    } catch {
      return null
    }
  },

  setRefreshToken(token: string | null): void {
    try {
      if (token) {
        window.sessionStorage.setItem(REFRESH_TOKEN_KEY, token)
      } else {
        window.sessionStorage.removeItem(REFRESH_TOKEN_KEY)
      }
    } catch {
      // Ignore storage access failures in restricted browser contexts.
    }
  },

  setTokens(access: string, refresh?: string | null): void {
    inMemoryAccessToken = access
    if (refresh !== undefined) {
      this.setRefreshToken(refresh)
    }
  },

  clear(): void {
    inMemoryAccessToken = null
    inMemoryApiKey = null
    this.setRefreshToken(null)
  },
}
