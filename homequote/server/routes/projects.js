import * as store from '../lib/store.js'
import { bad, notFound, HttpError } from '../lib/http.js'
import { requirePerm, requireTenantWritable, assertProjectAccess, visibleProjects, audit, isOwner } from '../lib/auth.js'
import { PROJECT_STATUS } from '../../shared/calc.js'

const pad = (n, len = 3) => String(n).padStart(len, '0')

function nextCode(tenantId) {
  const existing = store.list('projects', { tenantId }).map((p) => p.code)
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  for (let i = 1; i < 1000; i += 1) {
    const code = `PRJ-${today}-${pad(i)}`
    if (!existing.includes(code)) return code
  }
  return `PRJ-${today}-${Date.now().toString().slice(-4)}`
}

function sanitize(body, tenantId, existing) {
  const name = String(body.name ?? existing?.name ?? '').trim()
  if (!name) throw bad('项目名称不能为空')
  const status = String(body.status ?? existing?.status ?? '未施工')
  if (!PROJECT_STATUS.includes(status)) throw bad('项目状态不合法')
  const size = Number(body.size ?? existing?.size ?? 0)
  if (!Number.isFinite(size) || size < 0) throw bad('面积需为非负数字')
  return {
    code: String(body.code ?? existing?.code ?? '').trim(),
    name,
    address: String(body.address ?? existing?.address ?? '').trim(),
    size,
    owner: String(body.owner ?? existing?.owner ?? '').trim(),
    phone: String(body.phone ?? existing?.phone ?? '').trim(),
    status,
    operator: String(body.operator ?? existing?.operator ?? '').trim(),
    delivery: String(body.delivery ?? existing?.delivery ?? '').trim(),
    time: String(body.time ?? existing?.time ?? new Date().toISOString().slice(0, 10)).trim(),
    remark: String(body.remark ?? existing?.remark ?? '').trim(),
  }
}

export function registerProjectRoutes(router) {
  router.get('/api/projects', (ctx) => {
    requirePerm(ctx, 'site', 'ro')
    const projects = visibleProjects(ctx)
    const month = new Date().toISOString().slice(0, 7)
    const stats = { total: projects.length, 已开工: 0, 待合作: 0, 未施工: 0, 已完成: 0, thisMonth: 0 }
    for (const p of projects) {
      if (stats[p.status] !== undefined) stats[p.status] += 1
      if (String(p.time || '').startsWith(month)) stats.thisMonth += 1
    }
    return { items: projects, stats }
  })

  router.post('/api/projects', (ctx) => {
    requirePerm(ctx, 'site', 'rw')
    requireTenantWritable(ctx)
    const tenant = ctx.tenant
    if (store.count('projects', { tenantId: tenant.id }) >= (tenant.projectQuota || 0)) {
      throw new HttpError(403, 'QUOTA_EXCEEDED', `项目数已达上限（${tenant.projectQuota} 个），请联系管理员提升额度`)
    }
    const data = sanitize(ctx.body, tenant.id, null)
    if (!data.code) data.code = nextCode(tenant.id)
    if (store.list('projects', { tenantId: tenant.id }).some((p) => p.code === data.code)) {
      throw bad('项目编号已存在')
    }
    const project = store.put('projects', { ...data, tenantId: tenant.id, createdBy: ctx.user.id })
    audit(ctx, 'project.create', project.code, `新建项目 ${project.name}`)
    return project
  })

  router.patch('/api/projects/:id', (ctx) => {
    requirePerm(ctx, 'site', 'rw')
    requireTenantWritable(ctx)
    const prev = store.get('projects', ctx.params.id)
    assertProjectAccess(ctx, prev)
    const data = sanitize(ctx.body, prev.tenantId, prev)
    if (store.list('projects', { tenantId: prev.tenantId }).some((p) => p.code === data.code && p.id !== prev.id)) {
      throw bad('项目编号已存在')
    }
    const project = store.put('projects', { ...prev, ...data })
    audit(ctx, 'project.update', project.code, `更新项目 ${project.name}`)
    return project
  })

  router.delete('/api/projects/:id', (ctx) => {
    requirePerm(ctx, 'site', 'rw')
    requireTenantWritable(ctx)
    const project = store.get('projects', ctx.params.id)
    assertProjectAccess(ctx, project)
    if (!isOwner(ctx.user) && project.createdBy !== ctx.user.id) {
      throw new HttpError(403, 'FORBIDDEN', '仅主账号或创建人可删除项目')
    }
    store.remove('projects', project.id)
    for (const doc of store.list('modules', { tenantId: project.tenantId, projectId: project.id })) {
      store.remove('modules', doc.id)
    }
    for (const doc of store.list('quotes', { tenantId: project.tenantId, projectId: project.id })) {
      store.remove('quotes', doc.id)
    }
    for (const doc of store.list('quoteVersions', { tenantId: project.tenantId, projectId: project.id })) {
      store.remove('quoteVersions', doc.id)
    }
    audit(ctx, 'project.delete', project.code, `删除项目 ${project.name}`)
    return { ok: true }
  })

  router.post('/api/projects/batch-copy', (ctx) => {
    requirePerm(ctx, 'site', 'rw')
    requireTenantWritable(ctx)
    const ids = Array.isArray(ctx.body.ids) ? ctx.body.ids : []
    if (!ids.length) throw bad('请选择要复制的项目')
    const tenant = ctx.tenant
    const existing = store.list('projects', { tenantId: tenant.id })
    if (existing.length + ids.length > (tenant.projectQuota || 0)) {
      throw new HttpError(403, 'QUOTA_EXCEEDED', `项目数已达上限（${tenant.projectQuota} 个），无法复制`)
    }
    const created = []
    for (const id of ids) {
      const src = store.get('projects', id)
      if (!src || src.tenantId !== tenant.id) continue
      const code = nextCode(tenant.id)
      const copy = store.put('projects', {
        ...src,
        id: undefined,
        code,
        name: `${src.name}（副本）`,
        status: '未施工',
        createdBy: ctx.user.id,
        createdAt: undefined,
        updatedAt: undefined,
      })
      const quote = store.get('quotes', `${tenant.id}:quote:${src.id}`)
      if (quote) {
        store.put('quotes', {
          id: `${tenant.id}:quote:${copy.id}`,
          tenantId: tenant.id,
          projectId: copy.id,
          data: { ...quote.data, meta: { ...quote.data.meta, quoteNo: '', projectName: copy.name } },
          version: 1,
        })
      }
      for (const doc of store.list('modules', { tenantId: tenant.id, projectId: src.id })) {
        if (doc.module === 'sitechk' || doc.module === 'ledger') continue
        store.put('modules', {
          id: `${tenant.id}:${doc.module}:${copy.id}`,
          tenantId: tenant.id,
          module: doc.module,
          projectId: copy.id,
          data: doc.data,
          version: 1,
        })
      }
      created.push(copy)
    }
    audit(ctx, 'project.copy', ids.join(','), `批量复制 ${created.length} 个项目`)
    return { items: created }
  })
}

export { notFound }
