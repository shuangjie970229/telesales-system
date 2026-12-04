import * as store from '../lib/store.js'
import { bad, notFound } from '../lib/http.js'
import {
  requirePlatformAdmin,
  audit,
  hashPassword,
  validateUsername,
  validatePassword,
  findUserByUsername,
} from '../lib/auth.js'
import { readSetting, writeSetting, DEFAULT_VISIBILITY } from '../lib/modules.js'
import { genCode, daysFromNow, clampInt } from '../lib/util.js'
import { memberView } from './team.js'

const tenantView = (tenant) => ({
  id: tenant.id,
  name: tenant.name,
  plan: tenant.plan,
  seats: tenant.seats,
  projectQuota: tenant.projectQuota,
  supplierQuota: tenant.supplierQuota,
  planExpiresAt: tenant.planExpiresAt || null,
  status: tenant.status,
  note: tenant.note || '',
  createdAt: tenant.createdAt,
  members: store.count('users', { tenantId: tenant.id }),
  projects: store.count('projects', { tenantId: tenant.id }),
  owner: (() => {
    const owner = store.list('users', { tenantId: tenant.id, role: 'owner' })[0]
    return owner ? { id: owner.id, username: owner.username, displayName: owner.displayName } : null
  })(),
})

const codeView = (code) => ({
  id: code.id,
  code: code.code,
  kind: code.kind,
  tenantId: code.tenantId || '',
  tenantName: code.tenantId ? store.get('tenants', code.tenantId)?.name || '' : '',
  plan: code.plan || '',
  seats: code.seats || 0,
  durationDays: code.durationDays || 0,
  maxUses: code.maxUses || 1,
  usedCount: code.usedCount || 0,
  reusable: !!code.reusable,
  expiresAt: code.expiresAt || null,
  status: code.status,
  note: code.note || '',
  usedBy: code.usedBy || [],
  createdAt: code.createdAt,
})

export function registerAdminRoutes(router) {
  router.get('/api/admin/dashboard', (ctx) => {
    requirePlatformAdmin(ctx)
    const tenants = store.list('tenants')
    const users = store.list('users')
    const codes = store.list('codes')
    const auditLogs = store.list('audit')
    const now = Date.now()
    const plans = { personal: 0, team: 0 }
    const expiringSoon = []
    for (const t of tenants) {
      if (plans[t.plan] !== undefined) plans[t.plan] += 1
      if (t.planExpiresAt) {
        const days = Math.ceil((new Date(t.planExpiresAt).getTime() - now) / 86400000)
        if (days <= 7) expiringSoon.push({ id: t.id, name: t.name, planExpiresAt: t.planExpiresAt, daysLeft: days })
      }
    }
    const days = []
    for (let i = 13; i >= 0; i -= 1) {
      const day = new Date(now - i * 86400000).toISOString().slice(0, 10)
      const count = auditLogs.filter((a) => String(a.at || '').startsWith(day)).length
      days.push({ day, count })
    }
    return {
      counts: {
        tenants: tenants.length,
        tenantsActive: tenants.filter((t) => t.status === 'active').length,
        users: users.length,
        members: users.filter((u) => u.role === 'member').length,
        projects: store.count('projects'),
        quotes: store.count('quotes'),
        codes: codes.length,
        codesActive: codes.filter((c) => c.status === 'active').length,
        feedbackPending: store.list('feedback', { status: '待处理' }).length,
      },
      plans,
      expiringSoon: expiringSoon.sort((a, b) => a.daysLeft - b.daysLeft),
      activity: days,
      recentAudit: auditLogs
        .slice()
        .sort((a, b) => String(b.at).localeCompare(String(a.at)))
        .slice(0, 12),
    }
  })

  router.get('/api/admin/tenants', (ctx) => {
    requirePlatformAdmin(ctx)
    return { items: store.list('tenants').map(tenantView) }
  })

  router.post('/api/admin/tenants', (ctx) => {
    requirePlatformAdmin(ctx)
    const name = String(ctx.body.name || '').trim()
    if (!name) throw bad('请填写租户名称')
    const plan = ctx.body.plan === 'team' ? 'team' : 'personal'
    const seats = clampInt(ctx.body.seats, 1, 500, plan === 'team' ? 3 : 1)
    const projectQuota = clampInt(ctx.body.projectQuota, 1, 100000, plan === 'team' ? 500 : 100)
    const supplierQuota = clampInt(ctx.body.supplierQuota, 1, 100000, plan === 'team' ? 500 : 100)
    const durationDays = clampInt(ctx.body.durationDays, 1, 3650, 365)
    const ownerUsername = validateUsername(ctx.body.ownerUsername)
    const ownerPassword = validatePassword(ctx.body.ownerPassword)
    if (findUserByUsername(ownerUsername)) throw bad('该主账号名称已被占用')

    const tenant = store.put('tenants', {
      name,
      plan,
      seats,
      projectQuota,
      supplierQuota,
      planExpiresAt: daysFromNow(durationDays),
      status: 'active',
      note: String(ctx.body.note || '').trim(),
    })
    const owner = store.put('users', {
      tenantId: tenant.id,
      username: ownerUsername,
      displayName: String(ctx.body.ownerName || ownerUsername).trim() || ownerUsername,
      passwordHash: hashPassword(ownerPassword),
      role: 'owner',
      perms: {},
      viewAllProjects: true,
      projectIds: [],
      status: 'active',
    })
    audit(ctx, 'tenant.create', tenant.name, `开通租户 ${tenant.name}，主账号 ${owner.username}`)
    return { tenant: tenantView(tenant), owner: memberView(owner) }
  })

  router.patch('/api/admin/tenants/:id', (ctx) => {
    requirePlatformAdmin(ctx)
    const tenant = store.get('tenants', ctx.params.id)
    if (!tenant) throw notFound('租户不存在')
    const patch = { ...tenant }
    if (ctx.body.name !== undefined) {
      const name = String(ctx.body.name).trim()
      if (!name) throw bad('租户名称不能为空')
      patch.name = name
    }
    if (ctx.body.plan !== undefined) patch.plan = ctx.body.plan === 'team' ? 'team' : 'personal'
    if (ctx.body.seats !== undefined) patch.seats = clampInt(ctx.body.seats, 1, 500, tenant.seats)
    if (ctx.body.projectQuota !== undefined) patch.projectQuota = clampInt(ctx.body.projectQuota, 1, 100000, tenant.projectQuota)
    if (ctx.body.supplierQuota !== undefined) patch.supplierQuota = clampInt(ctx.body.supplierQuota, 1, 100000, tenant.supplierQuota)
    if (ctx.body.status !== undefined) patch.status = ctx.body.status === 'active' ? 'active' : 'suspended'
    if (ctx.body.note !== undefined) patch.note = String(ctx.body.note).trim()
    if (ctx.body.extendDays) {
      const base = tenant.planExpiresAt && new Date(tenant.planExpiresAt).getTime() > Date.now()
        ? new Date(tenant.planExpiresAt).getTime()
        : Date.now()
      patch.planExpiresAt = new Date(base + clampInt(ctx.body.extendDays, 1, 3650, 365) * 86400000).toISOString()
    }
    const updated = store.put('tenants', patch)
    if (patch.status === 'suspended') {
      for (const user of store.list('users', { tenantId: tenant.id })) {
        for (const s of store.list('sessions', { userId: user.id })) store.remove('sessions', s.id)
      }
    }
    audit(ctx, 'tenant.update', tenant.name, `更新租户 ${tenant.name}`)
    return tenantView(updated)
  })

  router.get('/api/admin/users', (ctx) => {
    requirePlatformAdmin(ctx)
    const tenantId = ctx.query.get('tenantId') || ''
    const q = String(ctx.query.get('q') || '').trim().toLowerCase()
    let items = store.list('users')
    if (tenantId) items = items.filter((u) => u.tenantId === tenantId)
    if (q) {
      items = items.filter(
        (u) =>
          String(u.username || '').toLowerCase().includes(q) ||
          String(u.displayName || '').toLowerCase().includes(q),
      )
    }
    return {
      items: items.map((u) => ({
        ...memberView(u),
        tenantName: u.tenantId ? store.get('tenants', u.tenantId)?.name || '' : '平台',
      })),
    }
  })

  router.patch('/api/admin/users/:id', (ctx) => {
    requirePlatformAdmin(ctx)
    const user = store.get('users', ctx.params.id)
    if (!user) throw notFound('账号不存在')
    const patch = { ...user }
    if (ctx.body.displayName !== undefined) {
      const name = String(ctx.body.displayName).trim()
      if (!name) throw bad('姓名不能为空')
      patch.displayName = name
    }
    if (ctx.body.status !== undefined) {
      patch.status = ctx.body.status === 'active' ? 'active' : 'disabled'
      if (patch.status === 'disabled') {
        for (const s of store.list('sessions', { userId: user.id })) store.remove('sessions', s.id)
      }
    }
    if (ctx.body.password) patch.passwordHash = hashPassword(validatePassword(ctx.body.password))
    const updated = store.put('users', patch)
    audit(ctx, 'user.update', user.username, `管理员更新账号 ${user.username}`)
    return memberView(updated)
  })

  router.get('/api/admin/codes', (ctx) => {
    requirePlatformAdmin(ctx)
    const kind = ctx.query.get('kind') || ''
    let items = store.list('codes')
    if (kind) items = items.filter((c) => c.kind === kind)
    return {
      items: items
        .map(codeView)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))),
    }
  })

  router.post('/api/admin/codes', (ctx) => {
    requirePlatformAdmin(ctx)
    const kind = ctx.body.kind === 'invite' ? 'invite' : 'redeem'
    const count = clampInt(ctx.body.count, 1, 100, 1)
    const durationDays = clampInt(ctx.body.durationDays, 1, 3650, kind === 'invite' ? 7 : 365)
    const reusable = !!ctx.body.reusable
    const maxUses = reusable ? clampInt(ctx.body.maxUses, 2, 1000, 10) : 1
    const tenantId = kind === 'invite' ? String(ctx.body.tenantId || '') : ''
    if (kind === 'invite' && !store.get('tenants', tenantId)) throw bad('请选择邀请码所属租户')
    const plan = ctx.body.plan === 'team' ? 'team' : 'personal'
    const seats = clampInt(ctx.body.seats, 1, 500, plan === 'team' ? 3 : 1)

    const created = []
    for (let i = 0; i < count; i += 1) {
      created.push(
        store.put('codes', {
          kind,
          code: genCode(kind === 'invite' ? 'INV' : 'RDM'),
          tenantId,
          plan: kind === 'redeem' ? plan : '',
          seats: kind === 'redeem' ? seats : 0,
          durationDays,
          maxUses,
          usedCount: 0,
          usedBy: [],
          reusable,
          expiresAt: daysFromNow(durationDays),
          status: 'active',
          note: String(ctx.body.note || '').trim(),
          createdBy: ctx.user.id,
        }),
      )
    }
    audit(ctx, `code.create.${kind}`, `${count} 个`, `生成 ${count} 个${kind === 'invite' ? '邀请码' : '兑换码'}`)
    return { items: created.map(codeView) }
  })

  router.patch('/api/admin/codes/:id', (ctx) => {
    requirePlatformAdmin(ctx)
    const code = store.get('codes', ctx.params.id)
    if (!code) throw notFound('码不存在')
    const updated = store.put('codes', { ...code, status: ctx.body.status === 'active' ? 'active' : 'disabled' })
    audit(ctx, 'code.update', code.code, `码状态改为 ${updated.status}`)
    return codeView(updated)
  })

  router.get('/api/admin/audit', (ctx) => {
    requirePlatformAdmin(ctx)
    const limit = clampInt(ctx.query.get('limit'), 1, 200, 60)
    const items = store
      .list('audit')
      .slice()
      .sort((a, b) => String(b.at).localeCompare(String(a.at)))
      .slice(0, limit)
      .map((a) => ({
        id: a.id,
        at: a.at,
        username: a.username,
        action: a.action,
        target: a.target,
        summary: a.summary,
        tenantName: a.tenantId ? store.get('tenants', a.tenantId)?.name || '' : '平台',
        ip: a.ip,
      }))
    return { items }
  })

  router.get('/api/admin/feedback', (ctx) => {
    requirePlatformAdmin(ctx)
    const items = store
      .list('feedback')
      .slice()
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map((f) => ({ ...f, tenantName: f.tenantId ? store.get('tenants', f.tenantId)?.name || '' : '平台' }))
    return { items }
  })

  router.patch('/api/admin/feedback/:id', (ctx) => {
    requirePlatformAdmin(ctx)
    const item = store.get('feedback', ctx.params.id)
    if (!item) throw notFound('反馈不存在')
    const updated = store.put('feedback', {
      ...item,
      status: ctx.body.status === '已处理' ? '已处理' : '待处理',
      reply: String(ctx.body.reply || item.reply || '').trim(),
    })
    audit(ctx, 'feedback.update', item.id, `反馈状态改为 ${updated.status}`)
    return updated
  })

  router.get('/api/admin/settings', (ctx) => {
    requirePlatformAdmin(ctx)
    return {
      platform: readSetting('', 'platform', { name: '家装全案报价管理系统', notice: '' }),
      moduleVisibility: { ...DEFAULT_VISIBILITY, ...(readSetting('', 'moduleVisibility', {}) || {}) },
      defaults: DEFAULT_VISIBILITY,
    }
  })

  router.put('/api/admin/settings', (ctx) => {
    requirePlatformAdmin(ctx)
    if (ctx.body.platform) {
      writeSetting('', 'platform', {
        name: String(ctx.body.platform.name || '家装全案报价管理系统').trim() || '家装全案报价管理系统',
        notice: String(ctx.body.platform.notice || '').trim(),
      })
    }
    if (ctx.body.moduleVisibility) {
      const next = {}
      for (const key of Object.keys(DEFAULT_VISIBILITY)) next[key] = !!ctx.body.moduleVisibility[key]
      writeSetting('', 'moduleVisibility', next)
    }
    audit(ctx, 'platform.settings', 'platform', '更新平台配置')
    return {
      platform: readSetting('', 'platform', {}),
      moduleVisibility: { ...DEFAULT_VISIBILITY, ...(readSetting('', 'moduleVisibility', {}) || {}) },
    }
  })
}
