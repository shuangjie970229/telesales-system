import * as store from '../lib/store.js'
import { bad, notFound, forbidden } from '../lib/http.js'
import { requirePerm, requireTenantWritable, assertProjectAccess, audit, permOf, isPlatformAdmin } from '../lib/auth.js'
import { readQuote, writeQuote } from '../lib/modules.js'
import { quoteTotals } from '../../shared/calc.js'
import { sameValue } from '../lib/util.js'

const withoutQty = (item) => {
  const { qty, ...rest } = item || {}
  return rest
}

/** 只读成员只允许改数量：其余字段与结构必须完全一致 */
export function onlyQtyChanged(prev, next) {
  if (!prev) return false
  const strip = (q) => ({
    meta: q?.meta || {},
    rates: q?.rates || {},
    structure: q?.structure || {},
    arrange: q?.arrange || 'space',
    notes: q?.notes || [],
    template: q?.template || 'A',
  })
  if (!sameValue(strip(prev), strip(next))) return false
  const sa = prev?.spaces || {}
  const sb = next?.spaces || {}
  const ka = Object.keys(sa)
  const kb = Object.keys(sb)
  if (ka.length !== kb.length) return false
  for (let i = 0; i < ka.length; i += 1) {
    if (ka[i] !== kb[i]) return false
    const a = sa[ka[i]] || {}
    const b = sb[kb[i]] || {}
    if (Number(a.area || 0) !== Number(b.area || 0)) return false
    const ia = Array.isArray(a.items) ? a.items : []
    const ib = Array.isArray(b.items) ? b.items : []
    if (ia.length !== ib.length) return false
    for (let j = 0; j < ia.length; j += 1) {
      if (ia[j]?.id !== ib[j]?.id) return false
      if (!sameValue(withoutQty(ia[j]), withoutQty(ib[j]))) return false
    }
  }
  return true
}

export function registerQuoteRoutes(router) {
  router.get('/api/quotes/:projectId', (ctx) => {
    requirePerm(ctx, 'quote', 'ro')
    const project = assertProjectAccess(ctx, store.get('projects', ctx.params.projectId))
    const quote = readQuote(project.tenantId, project.id)
    return { project, ...quote, canEdit: permOf(ctx, 'quote') === 'rw' || isPlatformAdmin(ctx.user) }
  })

  router.put('/api/quotes/:projectId', (ctx) => {
    requirePerm(ctx, 'quote', 'ro')
    const project = assertProjectAccess(ctx, store.get('projects', ctx.params.projectId))
    const level = permOf(ctx, 'quote')
    const writable = level === 'rw' || isPlatformAdmin(ctx.user)
    if (!writable) {
      const current = readQuote(project.tenantId, project.id)
      if (!onlyQtyChanged(current.data, ctx.body.data)) {
        throw forbidden('当前为只读权限，仅可填写数量')
      }
    } else {
      requireTenantWritable(ctx)
    }
    if (!ctx.body.data || typeof ctx.body.data !== 'object') throw bad('缺少报价数据')
    const result = writeQuote(project.tenantId, project.id, ctx.body.data, ctx.body.version)
    audit(ctx, 'quote.save', project.code, `保存报价单，合计 ${result.totals.total}`)
    return { project, ...result, canEdit: writable }
  })

  router.post('/api/quotes/:projectId/versions', (ctx) => {
    requirePerm(ctx, 'quote', 'rw')
    requireTenantWritable(ctx)
    const project = assertProjectAccess(ctx, store.get('projects', ctx.params.projectId))
    const current = readQuote(project.tenantId, project.id)
    const snapshot = store.put('quoteVersions', {
      tenantId: project.tenantId,
      projectId: project.id,
      quoteVersion: current.version,
      data: current.data,
      totals: quoteTotals(current.data),
      note: String(ctx.body.note || '').trim(),
      createdBy: ctx.user.id,
      username: ctx.user.username,
    })
    audit(ctx, 'quote.snapshot', project.code, `生成报价版本快照（合计 ${snapshot.totals.total}）`)
    return snapshot
  })

  router.get('/api/quotes/:projectId/versions', (ctx) => {
    requirePerm(ctx, 'quote', 'ro')
    const project = assertProjectAccess(ctx, store.get('projects', ctx.params.projectId))
    const items = store
      .list('quoteVersions', { tenantId: project.tenantId, projectId: project.id })
      .map((v) => ({
        id: v.id,
        quoteVersion: v.quoteVersion,
        note: v.note,
        total: v.totals?.total ?? 0,
        itemCount: v.totals?.itemCount ?? 0,
        username: v.username,
        createdAt: v.createdAt,
      }))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    return { items }
  })

  router.get('/api/quotes/:projectId/versions/:versionId', (ctx) => {
    requirePerm(ctx, 'quote', 'ro')
    const project = assertProjectAccess(ctx, store.get('projects', ctx.params.projectId))
    const version = store.get('quoteVersions', ctx.params.versionId)
    if (!version || version.projectId !== project.id || version.tenantId !== project.tenantId) {
      throw notFound('版本不存在')
    }
    return version
  })
}
