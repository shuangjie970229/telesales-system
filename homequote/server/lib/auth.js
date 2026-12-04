import crypto from 'node:crypto'
import * as store from './store.js'
import { HttpError, unauthorized, forbidden, bad } from './http.js'
import { fullPerms } from '../../shared/calc.js'

export const SESSION_COOKIE = 'hq_session'
const SESSION_TTL_SEC = 7 * 24 * 3600

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex')

export const hashPassword = (password) => {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex')
  return `${salt}:${hash}`
}

export const verifyPassword = (password, stored) => {
  if (!stored || !stored.includes(':')) return false
  const [salt, hash] = stored.split(':')
  const next = crypto.scryptSync(String(password), salt, 64)
  const prev = Buffer.from(hash, 'hex')
  if (next.length !== prev.length) return false
  return crypto.timingSafeEqual(next, prev)
}

export const normalizeUsername = (username) => String(username || '').trim().toLowerCase()

export const validateUsername = (username) => {
  const value = String(username || '').trim()
  if (value.length < 3 || value.length > 32) throw bad('账号需为 3–32 个字符')
  if (!/^[A-Za-z0-9_.\-@]+$/.test(value)) throw bad('账号仅支持字母、数字、下划线、点、减号与 @')
  return value
}

export const validatePassword = (password) => {
  const value = String(password || '')
  if (value.length < 6) throw bad('密码至少 6 位')
  if (value.length > 64) throw bad('密码过长')
  return value
}

export function findUserByUsername(username) {
  const lower = normalizeUsername(username)
  return store.list('users').find((u) => normalizeUsername(u.username) === lower) || null
}

export function createSession(userId, ip, ua) {
  const token = crypto.randomBytes(32).toString('hex')
  store.put('sessions', {
    id: sha256(token),
    userId,
    ip: ip || '',
    ua: String(ua || '').slice(0, 200),
    expiresAt: Date.now() + SESSION_TTL_SEC * 1000,
  })
  return token
}

export function destroySession(token) {
  if (!token) return
  store.remove('sessions', sha256(token))
}

export function pruneSessions() {
  const now = Date.now()
  for (const s of store.list('sessions')) {
    if (!s.expiresAt || s.expiresAt < now) store.remove('sessions', s.id)
  }
}

export function resolveSession(token) {
  if (!token) return null
  const session = store.get('sessions', sha256(token))
  if (!session) return null
  if (!session.expiresAt || session.expiresAt < Date.now()) {
    store.remove('sessions', session.id)
    return null
  }
  const user = store.get('users', session.userId)
  if (!user || user.status !== 'active') return null
  const tenant = user.tenantId ? store.get('tenants', user.tenantId) : null
  return { session, user, tenant }
}

export const isPlatformAdmin = (user) => user?.role === 'platform_admin'
export const isOwner = (user) => user?.role === 'owner'

export const permsOf = (user) => {
  if (!user) return {}
  if (user.role === 'owner' || user.role === 'platform_admin') return { ...fullPerms(), team: 'rw' }
  return { ...(user.perms || {}) }
}

export const permOf = (ctx, key) => {
  const perms = permsOf(ctx.user)
  return perms[key] || 'none'
}

export function requireAuth(ctx) {
  if (!ctx.user) throw unauthorized()
  return ctx.user
}

export function requirePlatformAdmin(ctx) {
  requireAuth(ctx)
  if (!isPlatformAdmin(ctx.user)) throw forbidden('仅平台管理员可访问')
  return ctx.user
}

export function requireOwner(ctx) {
  requireAuth(ctx)
  if (!ctx.tenant) throw forbidden('当前账号未归属租户')
  if (!isOwner(ctx.user)) throw forbidden('仅主账号可操作')
  return ctx.user
}

export function requirePerm(ctx, key, mode = 'rw') {
  requireAuth(ctx)
  if (!ctx.tenant) throw forbidden('当前账号未归属租户')
  const level = permOf(ctx, key)
  if (level === 'none') throw forbidden('没有该栏目的访问权限')
  if (mode === 'rw' && level !== 'rw') throw forbidden('当前为只读权限，无法保存')
  return level
}

export function requireTenantWritable(ctx) {
  requireAuth(ctx)
  if (isPlatformAdmin(ctx.user)) return true
  const tenant = ctx.tenant
  if (!tenant) throw forbidden('当前账号未归属租户')
  if (tenant.status !== 'active') throw new HttpError(403, 'TENANT_SUSPENDED', '租户已被停用，请联系管理员')
  if (tenant.planExpiresAt && new Date(tenant.planExpiresAt).getTime() < Date.now()) {
    throw new HttpError(403, 'PLAN_EXPIRED', '套餐已到期，可使用兑换码续期')
  }
  return true
}

export function assertProjectAccess(ctx, project) {
  if (!project) throw new HttpError(404, 'NOT_FOUND', '项目不存在')
  if (isPlatformAdmin(ctx.user)) return project
  if (!ctx.tenant || project.tenantId !== ctx.tenant.id) throw new HttpError(404, 'NOT_FOUND', '项目不存在')
  if (isOwner(ctx.user) || ctx.user.viewAllProjects) return project
  const assigned = Array.isArray(ctx.user.projectIds) ? ctx.user.projectIds : []
  if (!assigned.includes(project.id)) throw forbidden('未分配该项目')
  return project
}

export function visibleProjects(ctx) {
  const all = ctx.tenant ? store.list('projects', { tenantId: ctx.tenant.id }) : []
  if (isOwner(ctx.user) || ctx.user?.viewAllProjects) return all
  const assigned = Array.isArray(ctx.user?.projectIds) ? ctx.user.projectIds : []
  return all.filter((p) => assigned.includes(p.id))
}

export function audit(ctx, action, target, summary) {
  store.put('audit', {
    tenantId: ctx.tenant?.id || '',
    userId: ctx.user?.id || '',
    username: ctx.user?.username || '',
    action,
    target: target || '',
    summary: summary || '',
    ip: ctx.ip || '',
    at: new Date().toISOString(),
  })
}

// 登录失败限流：同一账号 5 次失败锁定 15 分钟
const attempts = new Map()
const LOCK_MS = 15 * 60 * 1000
const MAX_FAILS = 5

export function checkLoginLock(key) {
  const entry = attempts.get(key)
  if (!entry) return
  if (entry.lockedUntil && entry.lockedUntil > Date.now()) {
    const minutes = Math.ceil((entry.lockedUntil - Date.now()) / 60000)
    throw new HttpError(429, 'TOO_MANY_ATTEMPTS', `密码错误次数过多，请 ${minutes} 分钟后再试`)
  }
}

export function recordLoginFail(key) {
  const entry = attempts.get(key) || { fails: 0, lockedUntil: 0 }
  entry.fails += 1
  if (entry.fails >= MAX_FAILS) {
    entry.lockedUntil = Date.now() + LOCK_MS
    entry.fails = 0
  }
  attempts.set(key, entry)
}

export function clearLoginFail(key) {
  attempts.delete(key)
}
