import * as store from '../lib/store.js'
import { bad, notFound, forbidden } from '../lib/http.js'
import {
  requireAuth,
  requirePerm,
  requireOwner,
  requireTenantWritable,
  visibleProjects,
  audit,
  isPlatformAdmin,
} from '../lib/auth.js'
import { readModule, readQuote, readSetting, writeSetting, visibilityFor, DEFAULT_VISIBILITY } from '../lib/modules.js'
import { round2, num, itemSubtotal, itemCost } from '../../shared/calc.js'

const eachItem = (quote, fn) => {
  for (const [spaceName, sp] of Object.entries(quote?.spaces || {})) {
    for (const it of sp?.items || []) fn(it, spaceName)
  }
}

const addTo = (map, key, sub, cost) => {
  const bucket = map.get(key) || { cat: key, subtotal: 0, cost: 0, count: 0 }
  bucket.subtotal = round2(bucket.subtotal + sub)
  bucket.cost = round2(bucket.cost + cost)
  bucket.count += 1
  map.set(key, bucket)
}

export function registerMiscRoutes(router) {
  router.get('/api/analytics', (ctx) => {
    requirePerm(ctx, 'analytics', 'ro')
    const tenantId = ctx.tenant.id
    const projectId = ctx.query.get('projectId') || ''
    const all = visibleProjects(ctx)
    const projects = projectId ? all.filter((p) => p.id === projectId) : all
    const main = readModule(tenantId, 'main', '').data || []
    const aux = readModule(tenantId, 'aux', '').data || []
    const suppliers = readModule(tenantId, 'supplier', '').data || []
    const baseDefault = readModule(tenantId, 'base', '').data || []

    let budget = 0
    let cost = 0
    let profit = 0
    let itemCount = 0
    const comp = { base: 0, main: 0, aux: 0, custom: 0 }
    const baseCat = new Map()
    const mainCat = new Map()
    const rows = []

    for (const project of projects) {
      const quote = readQuote(tenantId, project.id)
      const t = quote.totals
      budget = round2(budget + t.total)
      cost = round2(cost + t.cost)
      profit = round2(profit + t.profit)
      itemCount += t.itemCount
      for (const key of Object.keys(comp)) comp[key] = round2(comp[key] + (t.types[key]?.cost || 0))
      eachItem(quote.data, (it) => {
        const sub = itemSubtotal(it)
        const c = itemCost(it)
        if (it?.type === 'base') addTo(baseCat, String(it.cat || '未分类'), sub, c)
        if (it?.type === 'main') addTo(mainCat, String(it.cat || '未分类'), sub, c)
      })
      rows.push({
        id: project.id,
        code: project.code,
        name: project.name,
        status: project.status,
        total: t.total,
        cost: t.cost,
        profit: t.profit,
        profitRate: t.profitRate,
        itemCount: t.itemCount,
      })
    }

    return {
      scope: projectId || 'all',
      counts: {
        projects: all.length,
        mainMaterials: main.length,
        auxMaterials: aux.length,
        suppliers: suppliers.length,
        baseItems: baseDefault.length,
      },
      totals: { budget, cost, profit, profitRate: budget > 0 ? round2(profit / budget) : 0 },
      composition: [
        { key: 'base', name: '基础工程', cost: comp.base },
        { key: 'main', name: '主材', cost: comp.main },
        { key: 'aux', name: '辅材', cost: comp.aux },
        { key: 'custom', name: '自定义', cost: comp.custom },
      ],
      baseByCat: [...baseCat.values()].sort((a, b) => b.cost - a.cost),
      mainByCat: [...mainCat.values()].sort((a, b) => b.cost - a.cost),
      projects: rows.sort((a, b) => b.total - a.total),
      itemCount,
    }
  })

  router.get('/api/settings', (ctx) => {
    requireAuth(ctx)
    if (!ctx.tenant) return { company: null, moduleVisibility: visibilityFor(''), platform: readSetting('', 'platform', {}) }
    return {
      company: readSetting(ctx.tenant.id, 'company', { name: '', creditCode: '', address: '', phone: '', logo: '' }),
      moduleVisibility: visibilityFor(ctx.tenant.id),
      defaults: DEFAULT_VISIBILITY,
    }
  })

  router.put('/api/settings/:key', (ctx) => {
    requireOwner(ctx)
    requireTenantWritable(ctx)
    const key = ctx.params.key
    if (!['company', 'moduleVisibility'].includes(key)) throw bad('不支持的配置项')
    const value = ctx.body.value
    if (key === 'moduleVisibility') {
      const next = {}
      for (const k of Object.keys(DEFAULT_VISIBILITY)) next[k] = !!(value && value[k])
      writeSetting(ctx.tenant.id, key, next)
    } else {
      writeSetting(ctx.tenant.id, key, {
        name: String(value?.name || '').trim(),
        creditCode: String(value?.creditCode || '').trim(),
        address: String(value?.address || '').trim(),
        phone: String(value?.phone || '').trim(),
        logo: String(value?.logo || ''),
      })
    }
    audit(ctx, `settings.${key}`, 'tenant', `更新配置 ${key}`)
    return { key, value: readSetting(ctx.tenant.id, key, null) }
  })

  router.post('/api/feedback', (ctx) => {
    requireAuth(ctx)
    const content = String(ctx.body.content || '').trim()
    if (!content) throw bad('请填写反馈内容')
    const type = ['功能建议', '问题反馈', '体验吐槽'].includes(ctx.body.type) ? ctx.body.type : '问题反馈'
    const item = store.put('feedback', {
      tenantId: ctx.tenant?.id || '',
      userId: ctx.user.id,
      username: ctx.user.username,
      type,
      content: content.slice(0, 2000),
      contact: String(ctx.body.contact || '').trim().slice(0, 120),
      status: '待处理',
      reply: '',
    })
    return item
  })

  router.get('/api/feedback', (ctx) => {
    requireAuth(ctx)
    const items = store
      .list('feedback', ctx.tenant ? { tenantId: ctx.tenant.id } : { userId: ctx.user.id })
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 50)
    return { items }
  })

  router.get('/api/export', (ctx) => {
    requireOwner(ctx)
    const tenantId = ctx.tenant.id
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      tenant: { name: ctx.tenant.name },
      projects: store.list('projects', { tenantId }),
      modules: store.list('modules', { tenantId }).map(({ id, ...rest }) => rest),
      quotes: store.list('quotes', { tenantId }).map(({ id, ...rest }) => rest),
      quoteVersions: store.list('quoteVersions', { tenantId }).map(({ id, ...rest }) => rest),
      settings: store.list('settings', { scope: tenantId }).map(({ id, ...rest }) => rest),
    }
  })

  router.post('/api/import', (ctx) => {
    requireOwner(ctx)
    requireTenantWritable(ctx)
    const data = ctx.body.data
    if (!data || typeof data !== 'object' || !Array.isArray(data.projects)) throw bad('导入文件格式不正确')
    const tenantId = ctx.tenant.id
    const idMap = new Map()

    for (const project of data.projects) {
      const next = store.put('projects', {
        ...project,
        id: undefined,
        tenantId,
        id0: project.id,
        createdAt: undefined,
        updatedAt: undefined,
      })
      idMap.set(project.id, next.id)
    }
    for (const doc of data.modules || []) {
      const projectId = doc.projectId ? idMap.get(doc.projectId) : ''
      if (doc.projectId && !projectId) continue
      store.put('modules', {
        tenantId,
        module: doc.module,
        projectId: projectId || '',
        data: doc.data,
        version: doc.version || 1,
        id: `${tenantId}:${doc.module}:${projectId || '_'}`,
      })
    }
    for (const doc of data.quotes || []) {
      const projectId = idMap.get(doc.projectId)
      if (!projectId) continue
      store.put('quotes', {
        id: `${tenantId}:quote:${projectId}`,
        tenantId,
        projectId,
        data: doc.data,
        version: doc.version || 1,
      })
    }
    for (const doc of data.settings || []) {
      if (!['company', 'moduleVisibility'].includes(doc.key)) continue
      writeSetting(tenantId, doc.key, doc.value)
    }
    audit(ctx, 'data.import', 'tenant', `导入数据：${data.projects.length} 个项目`)
    return { ok: true, projects: data.projects.length }
  })
}

export { eachItem, notFound, forbidden, isPlatformAdmin, num }
