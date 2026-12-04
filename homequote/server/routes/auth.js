import * as store from '../lib/store.js'
import { bad, unauthorized, forbidden, notFound, setCookie, HttpError } from '../lib/http.js'
import {
  SESSION_COOKIE,
  hashPassword,
  verifyPassword,
  findUserByUsername,
  validateUsername,
  validatePassword,
  createSession,
  destroySession,
  resolveSession,
  isPlatformAdmin,
  isOwner,
  permsOf,
  requireAuth,
  requireOwner,
  audit,
  checkLoginLock,
  recordLoginFail,
  clearLoginFail,
} from '../lib/auth.js'
import { readSetting, writeSetting, visibilityFor, readModule } from '../lib/modules.js'
import { emptyPerms } from '../../shared/calc.js'

const SESSION_MAX_AGE = 7 * 24 * 3600

const publicUser = (user) => ({
  id: user.id,
  username: user.username,
  displayName: user.displayName || user.username,
  email: user.email || '',
  role: user.role,
  tenantId: user.tenantId || '',
  perms: permsOf(user),
  viewAllProjects: !!user.viewAllProjects,
  projectIds: Array.isArray(user.projectIds) ? user.projectIds : [],
  lastLoginAt: user.lastLoginAt || null,
})

const publicTenant = (tenant) =>
  tenant
    ? {
        id: tenant.id,
        name: tenant.name,
        plan: tenant.plan,
        seats: tenant.seats,
        projectQuota: tenant.projectQuota,
        supplierQuota: tenant.supplierQuota,
        planExpiresAt: tenant.planExpiresAt || null,
        status: tenant.status,
      }
    : null

const planInfo = (tenant) => {
  if (!tenant) return null
  const expires = tenant.planExpiresAt ? new Date(tenant.planExpiresAt).getTime() : 0
  const daysLeft = expires ? Math.ceil((expires - Date.now()) / 86400000) : null
  return {
    key: tenant.plan,
    name: tenant.plan === 'team' ? '团队版' : '个人版',
    expired: !!expires && expires < Date.now(),
    daysLeft,
  }
}

function usage(tenant) {
  if (!tenant) return null
  const members = store.count('users', { tenantId: tenant.id })
  const projects = store.count('projects', { tenantId: tenant.id })
  const suppliers = (readModule(tenant.id, 'supplier', '').data || []).length
  return { members, projects, suppliers }
}

function contextPayload(user, tenant) {
  return {
    user: publicUser(user),
    tenant: publicTenant(tenant),
    plan: planInfo(tenant),
    usage: usage(tenant),
    visibility: visibilityFor(tenant?.id || ''),
    company: tenant ? readSetting(tenant.id, 'company', { name: '', creditCode: '', address: '', phone: '', logo: '' }) : null,
    platform: readSetting('', 'platform', { name: '家装全案报价管理系统', notice: '' }),
  }
}

function issueSession(ctx, user) {
  const token = createSession(user.id, ctx.ip, ctx.req.headers['user-agent'])
  setCookie(ctx.res, SESSION_COOKIE, token, { maxAge: SESSION_MAX_AGE })
  return token
}

export function registerAuthRoutes(router) {
  router.get('/api/bootstrap', (ctx) => {
    const admins = store.list('users', { role: 'platform_admin' })
    return {
      needsSetup: admins.length === 0,
      platform: readSetting('', 'platform', { name: '家装全案报价管理系统', notice: '' }),
    }
  })

  router.post('/api/setup', (ctx) => {
    if (store.list('users', { role: 'platform_admin' }).length > 0) {
      throw forbidden('平台管理员已存在，请直接登录')
    }
    const username = validateUsername(ctx.body.username)
    const password = validatePassword(ctx.body.password)
    const displayName = String(ctx.body.displayName || '平台管理员').trim() || '平台管理员'
    if (findUserByUsername(username)) throw bad('该账号已被占用')
    const user = store.put('users', {
      tenantId: '',
      username,
      displayName,
      passwordHash: hashPassword(password),
      role: 'platform_admin',
      perms: {},
      status: 'active',
    })
    writeSetting('', 'platform', {
      name: String(ctx.body.platformName || '家装全案报价管理系统').trim() || '家装全案报价管理系统',
      notice: '',
    })
    ctx.user = user
    issueSession(ctx, user)
    audit(ctx, 'setup', 'platform', '初始化平台管理员')
    return contextPayload(user, null)
  })

  router.post('/api/auth/login', (ctx) => {
    const username = String(ctx.body.username || '').trim()
    const password = String(ctx.body.password || '')
    if (!username || !password) throw bad('请输入账号和密码')
    const lockKey = username.toLowerCase()
    checkLoginLock(lockKey)
    const user = findUserByUsername(username)
    if (!user || !verifyPassword(password, user.passwordHash)) {
      recordLoginFail(lockKey)
      throw unauthorized('账号或密码不正确')
    }
    if (user.status !== 'active') throw forbidden('账号已被停用，请联系管理员')
    const tenant = user.tenantId ? store.get('tenants', user.tenantId) : null
    if (tenant && tenant.status !== 'active') throw forbidden('所属租户已被停用，请联系管理员')
    clearLoginFail(lockKey)
    store.put('users', { ...user, lastLoginAt: new Date().toISOString() })
    ctx.user = user
    ctx.tenant = tenant
    issueSession(ctx, user)
    audit(ctx, 'login', user.username, '登录成功')
    return contextPayload(user, tenant)
  })

  router.post('/api/auth/register', (ctx) => {
    const codeValue = String(ctx.body.inviteCode || '').trim().toUpperCase()
    if (!codeValue) throw bad('请输入邀请码')
    const code = store.list('codes', { code: codeValue })[0]
    if (!code || code.kind !== 'invite') throw notFound('邀请码无效')
    if (code.status !== 'active') throw forbidden('邀请码已停用')
    if (code.expiresAt && new Date(code.expiresAt).getTime() < Date.now()) throw forbidden('邀请码已过期')
    if ((code.usedCount || 0) >= (code.maxUses || 1)) throw forbidden('邀请码已被使用完')
    const tenant = store.get('tenants', code.tenantId)
    if (!tenant || tenant.status !== 'active') throw forbidden('该租户不可加入')
    if (store.count('users', { tenantId: tenant.id }) >= (tenant.seats || 1)) {
      throw new HttpError(403, 'SEAT_LIMIT', '成员席位已满，请联系主账号扩容')
    }
    const username = validateUsername(ctx.body.username)
    const password = validatePassword(ctx.body.password)
    if (findUserByUsername(username)) throw bad('该账号已被占用')
    const perms = emptyPerms()
    perms.quote = 'ro'
    const user = store.put('users', {
      tenantId: tenant.id,
      username,
      displayName: String(ctx.body.displayName || username).trim() || username,
      passwordHash: hashPassword(password),
      role: 'member',
      perms,
      viewAllProjects: false,
      projectIds: [],
      status: 'active',
    })
    store.put('codes', {
      ...code,
      usedCount: (code.usedCount || 0) + 1,
      usedBy: [...(code.usedBy || []), { userId: user.id, username, at: new Date().toISOString() }],
    })
    ctx.user = user
    ctx.tenant = tenant
    issueSession(ctx, user)
    audit(ctx, 'register', code.code, `凭邀请码加入租户 ${tenant.name}`)
    return contextPayload(user, tenant)
  })

  router.get('/api/auth/me', (ctx) => {
    requireAuth(ctx)
    return contextPayload(ctx.user, ctx.tenant)
  })

  router.post('/api/auth/logout', (ctx) => {
    if (ctx.token) destroySession(ctx.token)
    setCookie(ctx.res, SESSION_COOKIE, '', { maxAge: 0 })
    return { ok: true }
  })

  router.post('/api/auth/password', (ctx) => {
    requireAuth(ctx)
    const oldPassword = String(ctx.body.oldPassword || '')
    const newPassword = validatePassword(ctx.body.newPassword)
    if (!verifyPassword(oldPassword, ctx.user.passwordHash)) throw bad('原密码不正确')
    store.put('users', { ...ctx.user, passwordHash: hashPassword(newPassword) })
    audit(ctx, 'password', ctx.user.username, '修改密码')
    return { ok: true }
  })

  router.post('/api/auth/profile', (ctx) => {
    requireAuth(ctx)
    const displayName = String(ctx.body.displayName ?? ctx.user.displayName ?? '').trim()
    const email = String(ctx.body.email ?? ctx.user.email ?? '').trim()
    if (!displayName) throw bad('姓名不能为空')
    store.put('users', { ...ctx.user, displayName, email })
    if (ctx.body.company && isOwner(ctx.user) && ctx.tenant) {
      const company = ctx.body.company
      writeSetting(ctx.tenant.id, 'company', {
        name: String(company.name || '').trim(),
        creditCode: String(company.creditCode || '').trim(),
        address: String(company.address || '').trim(),
        phone: String(company.phone || '').trim(),
        logo: String(company.logo || ''),
      })
    }
    audit(ctx, 'profile', ctx.user.username, '更新个人资料')
    return contextPayload(store.get('users', ctx.user.id), ctx.tenant)
  })

  router.post('/api/auth/redeem', (ctx) => {
    requireOwner(ctx)
    if (!ctx.tenant) throw forbidden('当前账号未归属租户')
    const value = String(ctx.body.code || '').trim().toUpperCase()
    if (!value) throw bad('请输入兑换码')
    const code = store.list('codes', { code: value })[0]
    if (!code || code.kind !== 'redeem') throw notFound('兑换码无效')
    if (code.status !== 'active') throw forbidden('兑换码已停用')
    if (code.expiresAt && new Date(code.expiresAt).getTime() < Date.now()) throw forbidden('兑换码已过期')
    if ((code.usedCount || 0) >= (code.maxUses || 1)) throw forbidden('兑换码已被使用完')
    const usedBy = Array.isArray(code.usedBy) ? code.usedBy : []
    if (usedBy.some((u) => u.tenantId === ctx.tenant.id)) throw forbidden('该兑换码已在本租户使用过')

    const tenant = ctx.tenant
    const now = Date.now()
    const base = tenant.planExpiresAt && new Date(tenant.planExpiresAt).getTime() > now
      ? new Date(tenant.planExpiresAt).getTime()
      : now
    const nextExpires = new Date(base + (code.durationDays || 365) * 86400000).toISOString()
    const nextPlan = code.plan === 'team' || tenant.plan === 'team' ? 'team' : 'personal'
    const nextSeats = Math.max(tenant.seats || 1, code.seats || 1)
    const updated = store.put('tenants', {
      ...tenant,
      plan: nextPlan,
      seats: nextSeats,
      planExpiresAt: nextExpires,
      status: 'active',
    })
    store.put('codes', {
      ...code,
      usedCount: (code.usedCount || 0) + 1,
      usedBy: [...usedBy, { tenantId: tenant.id, tenantName: tenant.name, at: new Date().toISOString() }],
    })
    ctx.tenant = updated
    audit(ctx, 'redeem', code.code, `兑换套餐：${nextPlan === 'team' ? '团队版' : '个人版'}，席位 ${nextSeats}`)
    return contextPayload(ctx.user, updated)
  })
}

export { contextPayload, publicUser, publicTenant, planInfo, usage, isPlatformAdmin }
