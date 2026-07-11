import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { apiDelete, apiGet, apiPost, clearToken, getToken, setToken, startHeartbeat, stopHeartbeat } from './api'
import { prefetchCommonData } from './services'

export type AccountRole = 'telesales' | 'guide' | 'admin' | 'traffic'

export interface IUserAccount {
  id: string
  name: string
  phone: string
  role: AccountRole
  platformUserId?: string | null
  active: boolean
  storeId?: string | null
  storeName?: string | null
  password?: string | null
  createdAt?: string
  updatedAt?: string
}

export interface NavItem {
  label: string
  path: string
  icon: string // lucide icon name
  roles: AccountRole[]
  group?: string // 分组，用于下拉菜单
  mobileOnly?: boolean // 仅在移动端显示（不出现在桌面端导航中）
  mobileTab?: boolean // 在移动端作为底部 Tab 显示
}

export const ALL_NAV_ITEMS: NavItem[] = [
  // ===== 移动端专用项（不显示在桌面端导航） =====
  { label: '首页', path: '/home', icon: 'Home', roles: ['guide', 'telesales', 'admin', 'traffic'], mobileOnly: true, mobileTab: true },

  // ===== 桌面端主导航 =====
  { label: '报价台', path: '/quotations', icon: 'FileText', roles: ['guide', 'admin'], mobileTab: true },
  { label: '外呼工作台', path: '/calling', icon: 'Phone', roles: ['telesales', 'admin'], mobileTab: true },
  { label: '导购工作台', path: '/guide', icon: 'ClipboardList', roles: ['guide', 'admin'], mobileTab: true },
  { label: '客户列表', path: '/customers', icon: 'Users', roles: ['admin'], mobileTab: true },

  // ===== 管理中心分组（桌面端下拉 / 移动端半屏菜单） =====
  { label: '门店管理', path: '/stores', icon: 'Building2', roles: ['admin'], group: 'manage' },
  { label: '产品管理', path: '/products', icon: 'Package', roles: ['admin'], group: 'manage' },
  { label: '分配规则', path: '/district-rules', icon: 'MapPinned', roles: ['admin'], group: 'manage' },
  { label: '线索管理', path: '/leads', icon: 'Inbox', roles: ['traffic', 'admin'], group: 'manage', mobileTab: true },
  { label: '账号管理', path: '/users', icon: 'UserCheck', roles: ['admin'], group: 'manage' },
  { label: '数据管理', path: '/manage', icon: 'Settings', roles: ['admin'], group: 'manage' },

  // ===== 移动端专用项（不显示在桌面端导航） =====
  { label: '我的', path: '/profile', icon: 'User', roles: ['guide', 'telesales', 'admin', 'traffic'], mobileOnly: true, mobileTab: true },
]

export const ROLE_PERMISSIONS: Record<AccountRole, {
  canAssign: boolean
  canImport: boolean
  canExport: boolean
  canReset: boolean
  canManageAccounts: boolean
  canManageStores: boolean
}> = {
  telesales: { canAssign: false, canImport: false, canExport: false, canReset: false, canManageAccounts: false, canManageStores: false },
  guide: { canAssign: false, canImport: false, canExport: true, canReset: false, canManageAccounts: false, canManageStores: false },
  admin: { canAssign: true, canImport: true, canExport: true, canReset: true, canManageAccounts: true, canManageStores: true },
  traffic: { canAssign: false, canImport: false, canExport: false, canReset: false, canManageAccounts: false, canManageStores: false },
}

export const ROLE_DEFAULT_PAGE: Record<AccountRole, string> = {
  telesales: '/home',
  guide: '/home',
  admin: '/home',
  traffic: '/home',
}

export const ROLE_LABELS: Record<AccountRole, string> = {
  telesales: '电销人员',
  guide: '导购员',
  admin: '管理员',
  traffic: '流量人员',
}

interface SessionPayload {
  role: AccountRole
  isDeveloper: boolean
  account: IUserAccount
  platformUserId?: string | null
}

const SESSION_KEY = 'telesales_session'

function loadSession(): SessionPayload | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    return JSON.parse(raw) as SessionPayload
  } catch {
    return null
  }
}

function saveSession(payload: SessionPayload | null) {
  if (payload) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(payload))
  } else {
    sessionStorage.removeItem(SESSION_KEY)
  }
}

export function canAccess(role: AccountRole | null, route: string): boolean {
  if (!role) return false
  if (role === 'admin') return true
  // 首页和个人中心对所有已登录角色开放
  if (route === '/home' || route === '/profile') return true
  return ALL_NAV_ITEMS.some(
    (item) => item.roles.includes(role) && (route === item.path || route.startsWith(item.path + '/')),
  )
}

interface VerifyLoginResult {
  success: boolean
  message?: string
  role?: AccountRole
  account?: IUserAccount
  token?: string
}

interface AuthContextValue {
  role: AccountRole | null
  isDeveloper: boolean
  account: IUserAccount | null
  platformUserId: string | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (name: string, phone: string, password?: string) => Promise<VerifyLoginResult>
  logout: () => Promise<void>
  refreshSession: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<AccountRole | null>(null)
  const [isDeveloper, setIsDeveloper] = useState(false)
  const [account, setAccount] = useState<IUserAccount | null>(null)
  const [platformUserId, setPlatformUserId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const applySession = useCallback((payload: SessionPayload | null) => {
    if (payload) {
      setRole(payload.role)
      setIsDeveloper(!!payload.isDeveloper)
      setAccount(payload.account || null)
      setPlatformUserId(payload.platformUserId || null)
      saveSession(payload)
    } else {
      setRole(null)
      setIsDeveloper(false)
      setAccount(null)
      setPlatformUserId(null)
      saveSession(null)
    }
  }, [])

  const refreshSession = useCallback(async () => {
    const token = getToken()
    if (!token) {
      applySession(null)
      setIsLoading(false)
      return
    }
    try {
      const data = await apiGet<SessionPayload>('/api/accounts/session/current', undefined, {
        silentError: true,
        autoRedirectOn401: false,
      })
      applySession(data)
    } catch {
      applySession(null)
      clearToken()
    } finally {
      setIsLoading(false)
    }
  }, [applySession])

  useEffect(() => {
    const cached = loadSession()
    if (cached) {
      applySession(cached)
    }
    refreshSession()
  }, [applySession, refreshSession])

  // 登录成功后启动心跳检测，登出时停止
  // 登录成功后预加载常用数据
  useEffect(() => {
    if (role && account) {
      startHeartbeat()
      // 静默预加载门店、分类、渠道等基础数据
      setTimeout(() => prefetchCommonData(), 500)
    } else {
      stopHeartbeat()
    }
    return () => stopHeartbeat()
  }, [role, account])

  const login = useCallback(
    async (name: string, phone: string, password?: string): Promise<VerifyLoginResult> => {
      const data = await apiPost<VerifyLoginResult>('/api/accounts/verify-login', {
        name,
        phone,
        password,
      })
      if (data.success && data.token) {
        setToken(data.token)
        const payload: SessionPayload = {
          role: data.role!,
          isDeveloper: false,
          account: data.account!,
          platformUserId: data.account?.platformUserId || null,
        }
        applySession(payload)
      }
      return data
    },
    [applySession],
  )

  const logout = useCallback(async () => {
    try {
      await apiPost('/api/accounts/session/logout')
    } catch {
      /* ignore */
    }
    applySession(null)
    clearToken()
  }, [applySession])

  const value = useMemo<AuthContextValue>(
    () => ({
      role,
      isDeveloper,
      account,
      platformUserId,
      isAuthenticated: !!role && !!account,
      isLoading,
      login,
      logout,
      refreshSession,
    }),
    [role, isDeveloper, account, platformUserId, isLoading, login, logout, refreshSession],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

// 兼容旧 API 命名
export { apiDelete }
