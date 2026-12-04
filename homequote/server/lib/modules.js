import * as store from './store.js'
import { conflict } from './http.js'
import { defaultTemplate, defaultSiteChecklist, emptyQuote, quoteTotals } from '../../shared/calc.js'

export const MODULES = {
  base: { scope: 'both', perm: 'system', label: '基价' },
  main: { scope: 'tenant', perm: 'system', label: '主材' },
  aux: { scope: 'tenant', perm: 'system', label: '辅材' },
  supplier: { scope: 'tenant', perm: 'system', label: '供应商' },
  qstyle: { scope: 'tenant', perm: 'template', label: '报价模板' },
  manual: { scope: 'project', perm: 'template', label: '物料手册' },
  sitechk: { scope: 'project', perm: 'sitemanage', label: '工地清单' },
  ledger: { scope: 'project', perm: 'sitemanage', label: '工地记账' },
}

export const MODULE_KEYS = Object.keys(MODULES)

export const moduleDocId = (tenantId, module, projectId) => `${tenantId}:${module}:${projectId || '_'}`

export function defaultModuleData(module, project) {
  switch (module) {
    case 'qstyle':
      return defaultTemplate()
    case 'sitechk':
      return defaultSiteChecklist(project?.time)
    case 'ledger':
      return { contract: 0, incomes: [], expenses: [] }
    case 'manual':
      return { logo: '', footer: '', codeColor: '#8C6A43', sheets: [] }
    default:
      return []
  }
}

export function readModule(tenantId, module, projectId) {
  const doc = store.get('modules', moduleDocId(tenantId, module, projectId))
  if (doc) return { data: doc.data, version: doc.version || 1, updatedAt: doc.updatedAt || null }
  const project = projectId ? store.get('projects', projectId) : null
  return { data: defaultModuleData(module, project), version: 0, updatedAt: null }
}

export function writeModule(tenantId, module, projectId, data, version) {
  const id = moduleDocId(tenantId, module, projectId)
  const prev = store.get('modules', id)
  const current = prev?.version || 0
  if (typeof version === 'number' && version !== current) {
    throw conflict('数据已被他人更新，请刷新后重试', { version: current })
  }
  const doc = store.put('modules', {
    id,
    tenantId,
    module,
    projectId: projectId || '',
    data,
    version: current + 1,
  })
  return { data: doc.data, version: doc.version, updatedAt: doc.updatedAt }
}

const quoteId = (tenantId, projectId) => `${tenantId}:quote:${projectId}`

export function readQuote(tenantId, projectId) {
  const doc = store.get('quotes', quoteId(tenantId, projectId))
  const project = store.get('projects', projectId)
  const data = doc?.data || emptyQuote(project)
  return {
    data,
    version: doc?.version || 0,
    updatedAt: doc?.updatedAt || null,
    totals: quoteTotals(data),
  }
}

export function writeQuote(tenantId, projectId, data, version) {
  const id = quoteId(tenantId, projectId)
  const prev = store.get('quotes', id)
  const current = prev?.version || 0
  if (typeof version === 'number' && version !== current) {
    throw conflict('报价单已被他人更新，请刷新后重试', { version: current })
  }
  const doc = store.put('quotes', { id, tenantId, projectId, data, version: current + 1 })
  return { data: doc.data, version: doc.version, updatedAt: doc.updatedAt, totals: quoteTotals(doc.data) }
}

export function settingId(scope, key) {
  return `${scope || 'platform'}:${key}`
}

export const DEFAULT_VISIBILITY = {
  quoteTemplate: true,
  materialManual: true,
  accounting: true,
  siteManage: true,
  gantt: true,
  contract: false,
  survey: false,
  delivery: false,
}

export function readSetting(scope, key, fallback) {
  const doc = store.get('settings', settingId(scope, key))
  return doc ? doc.value : fallback
}

export function writeSetting(scope, key, value) {
  const doc = store.put('settings', { id: settingId(scope, key), scope: scope || 'platform', key, value })
  return doc.value
}

export function visibilityFor(tenantId) {
  const platform = { ...DEFAULT_VISIBILITY, ...(readSetting('', 'moduleVisibility', {}) || {}) }
  const tenant = readSetting(tenantId, 'moduleVisibility', null)
  return tenant ? { ...platform, ...tenant } : platform
}
