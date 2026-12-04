import * as store from '../lib/store.js'
import { bad, notFound, forbidden, HttpError } from '../lib/http.js'
import {
  requireOwner,
  requireTenantWritable,
  audit,
  hashPassword,
  validateUsername,
  validatePassword,
  findUserByUsername,
} from '../lib/auth.js'
import { PERM_KEYS } from '../../shared/calc.js'
import { genCode, daysFromNow, clampInt } from '../lib/util.js'

const memberView = (user) => ({
  id: user.id,
  username: user.username,
  displayName: user.displayName || user.username,
  email: user.email || '',
  role: user.role,
  perms: user.perms || {},
  viewAllProjects: !!user.viewAllProjects,
  projectIds: Array.isArray(user.projectIds) ? user.projectIds : [],
  status: user.status,
  lastLoginAt: user.lastLoginAt || null,
  createdAt: user.createdAt,
})

const sanitizePerms = (perms) => {
  const out = {}
  for (const p of PERM_KEYS) {
    const value = perms?.[p.key]
    out[p.key] = value === 'rw' || value === 'ro' ? value : 'none'
  }
  return out
}

export function registerTeamRoutes(router) {
  router.get('/api/team/members', (ctx) => {
    requireOwner(ctx)
    const members = store.list('users', { tenantId: ctx.tenant.id }).map(memberView)
    return {
      items: members,
      seats: ctx.tenant.seats || 1,
      used: members.length,
      projectQuota: ctx.tenant.projectQuota || 0,
      projects: store.count('projects', { tenantId: ctx.tenant.id }),
    }
  })

  router.post('/api/team/members', (ctx) => {
    requireOwner(ctx)
    requireTenantWritable(ctx)
    const tenant = ctx.tenant
    const members = store.count('users', { tenantId: tenant.id })
    if (members >= (tenant.seats || 1)) {
      throw new HttpError(403, 'SEAT_LIMIT', `成员席位已满（${tenant.seats} 席），请使用兑换码或联系管理员扩容`)
    }
    const username = validateUsername(ctx.body.username)
    const password = validatePassword(ctx.body.password)
    if (findUserByUsername(username)) throw bad('该账号已被占用')
    const perms = sanitizePerms(ctx.body.perms)
    if (!ctx.body.perms) perms.quote = 'ro'
    const projectIds = Array.isArray(ctx.body.projectIds)
      ? ctx.body.projectIds.filter((id) => store.get('projects', id)?.tenantId === tenant.id)
      : []
    const user = store.put('users', {
      tenantId: tenant.id,
      username,
      displayName: String(ctx.body.displayName || username).trim() || username,
      email: String(ctx.body.email || '').trim(),
      passwordHash: hashPassword(password),
      role: 'member',
      perms,
      viewAllProjects: !!ctx.body.viewAllProjects,
      projectIds,
      status: 'active',
    })
    audit(ctx, 'member.create', username, `开通成员账号 ${username}`)
    return memberView(user)
  })

  router.patch('/api/team/members/:id', (ctx) => {
    requireOwner(ctx)
    requireTenantWritable(ctx)
    const user = store.get('users', ctx.params.id)
    if (!user || user.tenantId !== ctx.tenant.id) throw notFound('成员不存在')
    if (user.role === 'owner') throw forbidden('主账号请在个人中心维护')
    const patch = { ...user }
    if (ctx.body.displayName !== undefined) {
      const name = String(ctx.body.displayName).trim()
      if (!name) throw bad('姓名不能为空')
      patch.displayName = name
    }
    if (ctx.body.perms !== undefined) patch.perms = sanitizePerms(ctx.body.perms)
    if (ctx.body.viewAllProjects !== undefined) patch.viewAllProjects = !!ctx.body.viewAllProjects
    if (ctx.body.projectIds !== undefined) {
      patch.projectIds = Array.isArray(ctx.body.projectIds)
        ? ctx.body.projectIds.filter((id) => store.get('projects', id)?.tenantId === ctx.tenant.id)
        : []
    }
    if (ctx.body.status !== undefined) {
      patch.status = ctx.body.status === 'active' ? 'active' : 'disabled'
      if (patch.status === 'disabled') {
        for (const s of store.list('sessions', { userId: user.id })) store.remove('sessions', s.id)
      }
    }
    if (ctx.body.password) patch.passwordHash = hashPassword(validatePassword(ctx.body.password))
    const updated = store.put('users', patch)
    audit(ctx, 'member.update', user.username, `更新成员 ${user.username}`)
    return memberView(updated)
  })

  router.delete('/api/team/members/:id', (ctx) => {
    requireOwner(ctx)
    requireTenantWritable(ctx)
    const user = store.get('users', ctx.params.id)
    if (!user || user.tenantId !== ctx.tenant.id) throw notFound('成员不存在')
    if (user.role === 'owner') throw forbidden('不能删除主账号')
    for (const s of store.list('sessions', { userId: user.id })) store.remove('sessions', s.id)
    store.remove('users', user.id)
    audit(ctx, 'member.delete', user.username, `删除成员 ${user.username}`)
    return { ok: true }
  })

  router.get('/api/team/invites', (ctx) => {
    requireOwner(ctx)
    const items = store
      .list('codes', { tenantId: ctx.tenant.id, kind: 'invite' })
      .map((c) => ({
        id: c.id,
        code: c.code,
        maxUses: c.maxUses,
        usedCount: c.usedCount || 0,
        expiresAt: c.expiresAt || null,
        status: c.status,
        note: c.note || '',
        createdAt: c.createdAt,
      }))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    return { items }
  })

  router.post('/api/team/invites', (ctx) => {
    requireOwner(ctx)
    requireTenantWritable(ctx)
    const maxUses = clampInt(ctx.body.maxUses, 1, 50, 1)
    const expiresInDays = clampInt(ctx.body.expiresInDays, 1, 365, 7)
    const code = store.put('codes', {
      kind: 'invite',
      code: genCode('INV'),
      tenantId: ctx.tenant.id,
      maxUses,
      usedCount: 0,
      usedBy: [],
      expiresAt: daysFromNow(expiresInDays),
      status: 'active',
      note: String(ctx.body.note || '').trim(),
      createdBy: ctx.user.id,
    })
    audit(ctx, 'invite.create', code.code, `生成邀请码（可用 ${maxUses} 次）`)
    return code
  })

  router.patch('/api/team/invites/:id', (ctx) => {
    requireOwner(ctx)
    const code = store.get('codes', ctx.params.id)
    if (!code || code.tenantId !== ctx.tenant.id || code.kind !== 'invite') throw notFound('邀请码不存在')
    const updated = store.put('codes', { ...code, status: ctx.body.status === 'active' ? 'active' : 'disabled' })
    audit(ctx, 'invite.update', code.code, `邀请码状态改为 ${updated.status}`)
    return updated
  })
}

export { memberView }
