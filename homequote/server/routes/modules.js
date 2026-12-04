import * as store from '../lib/store.js'
import { bad, notFound, HttpError } from '../lib/http.js'
import { requirePerm, requireTenantWritable, assertProjectAccess, audit, isPlatformAdmin } from '../lib/auth.js'
import { MODULES, readModule, writeModule, readSetting, writeSetting } from '../lib/modules.js'

function resolveTarget(ctx, module, projectId) {
  const def = MODULES[module]
  if (!def) throw notFound('未知数据模块')
  const pid = projectId || ''
  if (def.scope === 'project' && !pid) throw bad('缺少 projectId')
  if (def.scope === 'tenant' && pid) throw bad('该模块为租户级，不接受 projectId')
  if (pid) assertProjectAccess(ctx, store.get('projects', pid))
  return { def, projectId: def.scope === 'tenant' ? '' : pid }
}

const systemDefault = (module) => readSetting('', `sysdefaults:${module}`, module === 'supplier' ? [] : [])

export function registerModuleRoutes(router) {
  router.get('/api/modules/:module', (ctx) => {
    const module = ctx.params.module
    const { def, projectId } = resolveTarget(ctx, module, ctx.query.get('projectId'))
    requirePerm(ctx, def.perm, 'ro')
    if (!ctx.tenant && !isPlatformAdmin(ctx.user)) throw bad('缺少租户上下文')
    const tenantId = ctx.tenant?.id || ''
    const result = readModule(tenantId, module, projectId)
    return { module, projectId, ...result }
  })

  router.put('/api/modules/:module', (ctx) => {
    const module = ctx.params.module
    const { def, projectId } = resolveTarget(ctx, module, ctx.query.get('projectId'))
    requirePerm(ctx, def.perm, 'rw')
    requireTenantWritable(ctx)
    const data = ctx.body.data
    if (data === undefined) throw bad('缺少 data')
    if (module === 'supplier') {
      const count = Array.isArray(data) ? data.length : 0
      const quota = ctx.tenant.supplierQuota || 0
      if (count > quota) {
        throw new HttpError(403, 'QUOTA_EXCEEDED', `供应商数量已达上限（${quota} 家），请联系管理员提升额度`)
      }
    }
    const result = writeModule(ctx.tenant.id, module, projectId, data, ctx.body.version)
    const size = Array.isArray(data) ? data.length : Object.keys(data || {}).length
    audit(ctx, `module.save.${module}`, projectId || 'tenant', `保存${def.label}（${size} 项）`)
    return { module, projectId, ...result }
  })

  router.get('/api/modules/:module/default', (ctx) => {
    const module = ctx.params.module
    const def = MODULES[module]
    if (!def) throw notFound('未知数据模块')
    requirePerm(ctx, def.perm, 'ro')
    if (module === 'base') {
      return { module, ...readModule(ctx.tenant.id, 'base', '') }
    }
    const snapshot = readSetting(ctx.tenant.id, `defaults:${module}`, null)
    return { module, data: snapshot ?? systemDefault(module), version: 0, updatedAt: null, fromSystem: snapshot === null }
  })

  router.put('/api/modules/:module/default', (ctx) => {
    const module = ctx.params.module
    const def = MODULES[module]
    if (!def) throw notFound('未知数据模块')
    requirePerm(ctx, def.perm, 'rw')
    requireTenantWritable(ctx)
    const data = ctx.body.data
    if (data === undefined) throw bad('缺少 data')
    if (module === 'base') {
      const result = writeModule(ctx.tenant.id, 'base', '', data, ctx.body.version)
      audit(ctx, 'module.default.base', 'tenant', '保存基价默认库')
      return { module, ...result }
    }
    writeSetting(ctx.tenant.id, `defaults:${module}`, data)
    audit(ctx, `module.default.${module}`, 'tenant', `保存${def.label}默认库`)
    return { module, data, version: 1, updatedAt: new Date().toISOString() }
  })
}
