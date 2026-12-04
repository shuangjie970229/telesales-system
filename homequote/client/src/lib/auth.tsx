import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, ApiError } from './api'
import type { AuthContextData, Perm, Visibility } from '@/types'

interface AuthState extends Partial<AuthContextData> {
  loading: boolean
  needsSetup: boolean
  booted: boolean
}

interface AuthApi extends AuthState {
  refresh: () => Promise<void>
  login: (username: string, password: string) => Promise<AuthContextData>
  register: (payload: { inviteCode: string; username: string; password: string; displayName: string }) => Promise<AuthContextData>
  setup: (payload: { username: string; password: string; displayName: string; platformName: string }) => Promise<AuthContextData>
  logout: () => Promise<void>
  can: (key: string, mode?: Perm) => boolean
  isPlatformAdmin: boolean
  isOwner: boolean
}

const DEFAULT_VISIBILITY: Visibility = {
  quoteTemplate: true,
  materialManual: true,
  accounting: true,
  siteManage: true,
  gantt: true,
  contract: false,
  survey: false,
  delivery: false,
}

const AuthContext = createContext<AuthApi | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ loading: true, needsSetup: false, booted: false })

  const apply = useCallback((data: AuthContextData | null) => {
    setState((prev) => ({
      ...prev,
      loading: false,
      booted: true,
      user: data?.user,
      tenant: data?.tenant ?? null,
      plan: data?.plan ?? null,
      usage: data?.usage ?? null,
      visibility: data?.visibility ?? DEFAULT_VISIBILITY,
      company: data?.company ?? null,
      platform: data?.platform ?? { name: '家装全案报价管理系统', notice: '' },
    }))
  }, [])

  const refresh = useCallback(async () => {
    try {
      const boot = await api.get<{ needsSetup: boolean; platform: { name: string; notice: string } }>('/api/bootstrap')
      setState((prev) => ({ ...prev, needsSetup: boot.needsSetup, platform: boot.platform }))
      if (boot.needsSetup) {
        apply(null)
        return
      }
      const me = await api.get<AuthContextData>('/api/auth/me')
      apply(me)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) apply(null)
      else setState((prev) => ({ ...prev, loading: false, booted: true }))
    }
  }, [apply])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const login = useCallback(
    async (username: string, password: string) => {
      const data = await api.post<AuthContextData>('/api/auth/login', { username, password })
      apply(data)
      return data
    },
    [apply],
  )

  const register = useCallback(
    async (payload: { inviteCode: string; username: string; password: string; displayName: string }) => {
      const data = await api.post<AuthContextData>('/api/auth/register', payload)
      apply(data)
      return data
    },
    [apply],
  )

  const setup = useCallback(
    async (payload: { username: string; password: string; displayName: string; platformName: string }) => {
      const data = await api.post<AuthContextData>('/api/setup', payload)
      setState((prev) => ({ ...prev, needsSetup: false }))
      apply(data)
      return data
    },
    [apply],
  )

  const logout = useCallback(async () => {
    try {
      await api.post('/api/auth/logout')
    } finally {
      apply(null)
    }
  }, [apply])

  const value = useMemo<AuthApi>(() => {
    const user = state.user
    const isPlatformAdmin = user?.role === 'platform_admin'
    const isOwner = user?.role === 'owner'
    return {
      ...state,
      refresh,
      login,
      register,
      setup,
      logout,
      isPlatformAdmin,
      isOwner,
      can: (key: string, mode: Perm = 'ro') => {
        if (!user) return false
        if (user.role === 'owner' || user.role === 'platform_admin') return true
        const level = user.perms?.[key] || 'none'
        if (mode === 'rw') return level === 'rw'
        return level === 'rw' || level === 'ro'
      },
    }
  }, [state, refresh, login, register, setup, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthApi {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth 必须在 AuthProvider 内使用')
  return ctx
}
