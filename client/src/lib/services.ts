import { apiDelete, apiDownload, apiFetch, apiGet, apiPatch, apiPost } from './api'
import { cachedRequest, clearCache, clearCacheByPrefix, prefetch } from './cache'
import type {
  AutoAssignResult,
  ChannelStatItem,
  CustomerFollowUp,
  CustomerStats,
  DailyStats,
  DistinctNames,
  FollowUpStats,
  GuidePerformanceItem,
  IAchievement,
  IAccount,
  ICustomer,
  IDistrictAssignment,
  ILead,
  ILeadChannel,
  IProduct,
  IProductCategory,
  IQuotation,
  IQuotationTemplate,
  IStore,
  IStoreDetailStats,
  IStoreStats,
  IStoreWithStats,
  ITemplatePermission,
  Paginated,
  Quota,
  ResponseTimeStats,
  StoreChannelStatItem,
} from './types'

// 缓存时间配置
const CACHE = {
  SHORT: 30 * 1000,      // 30秒 - 统计数据
  MEDIUM: 2 * 60 * 1000, // 2分钟 - 列表数据
  LONG: 10 * 60 * 1000,  // 10分钟 - 基础数据（门店、分类、产品）
  STALE: 30 * 60 * 1000, // 30分钟 - stale数据可用时间
}

// ============ 文件上传 ============

export interface UploadResult {
  url: string
  fileName: string
  originalName: string
  size: number
}

/** 上传单个文件（图片等），返回可访问的 URL */
export async function uploadFile(file: File): Promise<UploadResult> {
  const form = new FormData()
  form.append('file', file)
  return apiFetch<UploadResult>('/api/upload', { method: 'POST', body: form })
}

// ============ 客户管理 ============

export interface CustomerQuery {
  page?: number
  pageSize?: number
  status?: string[]
  followUpStatus?: string
  keyword?: string
  guideName?: string
  telesalesName?: string
  callTimeFrom?: string
  callTimeTo?: string
  addressSearch?: string
}

// 生成客户列表缓存key
function customerListKey(q: CustomerQuery) {
  return `customers:list:${JSON.stringify(q)}`
}

export const customersApi = {
  // 列表数据缓存2分钟，SWR策略：先返回缓存再后台更新
  list: (q: CustomerQuery) => {
    const key = customerListKey(q)
    return cachedRequest<Paginated<ICustomer>>(key, () =>
      apiGet<Paginated<ICustomer>>('/api/customers', q as any),
      { ttl: CACHE.MEDIUM, staleTtl: CACHE.STALE }
    )
  },
  // 统计数据缓存30秒
  stats: () => cachedRequest<CustomerStats>('customers:stats', () =>
    apiGet<CustomerStats>('/api/customers/stats'),
    { ttl: CACHE.SHORT, staleTtl: CACHE.STALE }
  ),
  // 筛选选项缓存10分钟
  distinctNames: () => cachedRequest<DistinctNames>('customers:distinct-names', () =>
    apiGet<DistinctNames>('/api/customers/distinct-names'),
    { ttl: CACHE.LONG, staleTtl: CACHE.STALE }
  ),
  nextPending: () => apiGet<ICustomer | null>('/api/customers/next-pending'),
  dailyStats: () => cachedRequest<DailyStats>('customers:daily-stats', () =>
    apiGet<DailyStats>('/api/customers/daily-stats'),
    { ttl: CACHE.SHORT, staleTtl: CACHE.STALE }
  ),
  followUpStats: () => cachedRequest<FollowUpStats>('customers:follow-up-stats', () =>
    apiGet<FollowUpStats>('/api/customers/follow-up-stats'),
    { ttl: CACHE.SHORT, staleTtl: CACHE.STALE }
  ),
  responseTimeStats: () => cachedRequest<ResponseTimeStats>('customers:response-time-stats', () =>
    apiGet<ResponseTimeStats>('/api/customers/response-time-stats'),
    { ttl: CACHE.MEDIUM, staleTtl: CACHE.STALE }
  ),
  guidePerformance: () => cachedRequest<GuidePerformanceItem[]>('customers:guide-performance', () =>
    apiGet<GuidePerformanceItem[]>('/api/customers/guide-performance-stats'),
    { ttl: CACHE.MEDIUM, staleTtl: CACHE.STALE }
  ),
  channelStats: () => cachedRequest<ChannelStatItem[]>('customers:channel-stats', () =>
    apiGet<ChannelStatItem[]>('/api/customers/channel-stats'),
    { ttl: CACHE.MEDIUM, staleTtl: CACHE.STALE }
  ),
  channelStatsByStore: async (): Promise<StoreChannelStatItem[]> => {
    const data = await cachedRequest('customers:channel-stats-by-store', () =>
      apiGet<{ channels: string[]; stores: { storeName: string; total: number; channelCounts: Record<string, number> }[] }>(
        '/api/customers/channel-stats/by-store',
      ),
      { ttl: CACHE.MEDIUM, staleTtl: CACHE.STALE }
    )
    return (data?.stores || []).map((s) => ({
      storeName: s.storeName,
      channels: Object.entries(s.channelCounts || {}).map(([source, count]) => ({ source, count })),
    }))
  },
  export: () => apiDownload('/api/customers/export', '沟通记录导出.xlsx'),
  import: (customers: { name: string; phone: string; address: string }[]) => {
    clearCacheByPrefix('customers:')
    return apiPost('/api/customers/import', { customers })
  },
  resetRecords: () => {
    clearCacheByPrefix('customers:')
    return apiPost('/api/customers/reset-records')
  },
  clearAll: () => {
    clearCacheByPrefix('customers:')
    return apiDelete('/api/customers')
  },
  callResult: (id: string, payload: { status: string; remark: string }) => {
    clearCacheByPrefix('customers:')
    return apiPatch(`/api/customers/${id}/call-result`, payload)
  },
  assignGuide: (id: string, guideName: string) => {
    clearCacheByPrefix('customers:')
    return apiPatch(`/api/customers/${id}/assign-guide`, { guideName })
  },
  assignTelesales: (id: string, telesalesName: string) => {
    clearCacheByPrefix('customers:')
    return apiPatch(`/api/customers/${id}/assign-telesales`, { telesalesName })
  },
  dealStatus: (id: string, payload: { followUpStatus: string; dealAmount?: number; lostReason?: string }) => {
    clearCacheByPrefix('customers:')
    return apiPatch(`/api/customers/${id}/deal-status`, payload)
  },
  remark: (id: string, followUpRemark: string) => {
    clearCacheByPrefix('customers:')
    return apiPatch(`/api/customers/${id}/remark`, { followUpRemark })
  },
  followUps: (id: string) => cachedRequest(`customers:follow-ups:${id}`, () =>
    apiGet<CustomerFollowUp[]>(`/api/customers/${id}/follow-ups`),
    { ttl: CACHE.SHORT }
  ),
  quotations: (id: string) => cachedRequest(`customers:quotations:${id}`, () =>
    apiGet<IQuotation[]>(`/api/customers/${id}/quotations`),
    { ttl: CACHE.MEDIUM }
  ),
  createFollowUp: (id: string, payload: { content: string; attachments: any[] }) => {
    clearCache(`customers:follow-ups:${id}`)
    clearCacheByPrefix('customers:list')
    clearCacheByPrefix('customers:stats')
    return apiPost(`/api/customers/${id}/follow-ups`, payload)
  },
  batchAssignTelesales: (payload: { ids: string[]; telesalesName: string; batchCount?: number }) => {
    clearCacheByPrefix('customers:')
    return apiPost('/api/customers/batch-assign-telesales', payload)
  },
  batchAssignGuide: (payload: { ids: string[]; guideName: string; batchCount?: number }) => {
    clearCacheByPrefix('customers:')
    return apiPost('/api/customers/batch-assign-guide', payload)
  },
  batchSetSource: (payload: { ids: string[]; source: string }) => {
    clearCacheByPrefix('customers:')
    return apiPost('/api/customers/batch-set-source', payload)
  },
  autoAssign: (ids: string[]) => {
    clearCacheByPrefix('customers:')
    return apiPost<AutoAssignResult>('/api/customers/auto-assign', { ids })
  },
  averageAssign: (ids: string[]) => {
    clearCacheByPrefix('customers:')
    return apiPost<AutoAssignResult>('/api/customers/average-assign', { ids })
  },
  performanceAssign: (ids: string[]) => {
    clearCacheByPrefix('customers:')
    return apiPost<AutoAssignResult>('/api/customers/performance-assign', { ids })
  },
}

// ============ 账号管理 ============

export interface AccountQuery {
  page?: number
  pageSize?: number
  keyword?: string
}

export const accountsApi = {
  list: (q: AccountQuery) => apiGet<Paginated<IAccount>>('/api/accounts', q as any),
  detail: (id: string) => apiGet<IAccount>(`/api/accounts/${id}`),
  create: (payload: { name: string; phone: string; role: string; storeId?: string; password?: string; active?: boolean }) => {
    clearCacheByPrefix('accounts:')
    return apiPost<IAccount>('/api/accounts', payload)
  },
  update: (id: string, payload: Partial<{ name: string; phone: string; role: string; storeId: string | null; active: boolean }>) => {
    clearCacheByPrefix('accounts:')
    return apiPatch<IAccount>(`/api/accounts/${id}`, payload)
  },
  remove: (id: string) => {
    clearCacheByPrefix('accounts:')
    return apiDelete(`/api/accounts/${id}`)
  },
  quota: () => cachedRequest<Quota>('accounts:quota', () =>
    apiGet<Quota>('/api/accounts/quota'),
    { ttl: CACHE.LONG }
  ),
  setPassword: (id: string, password: string | null) =>
    apiPatch(`/api/accounts/${id}/password`, { password }),
  // 用于下拉选择的账号列表，缓存10分钟
  listAll: (q?: AccountQuery) => cachedRequest('accounts:list-all', () =>
    apiGet<Paginated<IAccount>>('/api/accounts', { pageSize: 200, ...(q || {}) } as any),
    { ttl: CACHE.LONG, staleTtl: CACHE.STALE }
  ),
}

// ============ 门店管理 ============

export const storesApi = {
  list: (q: { page?: number; pageSize?: number; keyword?: string }) => {
    if (q && (q.page || q.pageSize || q.keyword)) {
      return apiGet<Paginated<IStoreWithStats>>('/api/stores', q as any)
    }
    return cachedRequest('stores:list', () =>
      apiGet<Paginated<IStoreWithStats>>('/api/stores', q as any),
      { ttl: CACHE.LONG, staleTtl: CACHE.STALE }
    )
  },
  // 所有门店（用于下拉选择），缓存10分钟
  all: () => cachedRequest('stores:all', () =>
    apiGet<IStore[]>('/api/stores/all'),
    { ttl: CACHE.LONG, staleTtl: CACHE.STALE }
  ),
  stats: () => cachedRequest('stores:stats', () =>
    apiGet<IStoreStats>('/api/stores/stats'),
    { ttl: CACHE.MEDIUM }
  ),
  detail: (id: string) => apiGet<IStore>(`/api/stores/${id}`),
  detailStats: (id: string) => cachedRequest(`stores:detail-stats:${id}`, () =>
    apiGet<IStoreDetailStats>(`/api/stores/${id}/stats`),
    { ttl: CACHE.MEDIUM }
  ),
  create: (payload: Partial<IStore>) => {
    clearCache('stores:list')
    clearCache('stores:all')
    return apiPost<IStore>('/api/stores', payload)
  },
  update: (id: string, payload: Partial<IStore>) => {
    clearCache('stores:list')
    clearCache('stores:all')
    return apiPatch<IStore>(`/api/stores/${id}`, payload)
  },
  remove: (id: string) => {
    clearCache('stores:list')
    clearCache('stores:all')
    return apiDelete(`/api/stores/${id}`)
  },
}

// ============ 分配规则 ============

export const districtApi = {
  list: () => cachedRequest('district-assignments:list', () =>
    apiGet<IDistrictAssignment[]>('/api/district-assignments'),
    { ttl: CACHE.LONG, staleTtl: CACHE.STALE }
  ),
  create: (payload: { district: string; storeId: string }) => {
    clearCache('district-assignments:list')
    return apiPost<IDistrictAssignment>('/api/district-assignments', payload)
  },
  remove: (id: string) => {
    clearCache('district-assignments:list')
    return apiDelete(`/api/district-assignments/${id}`)
  },
}

// ============ 线索管理 ============

export interface LeadQuery {
  page?: number
  pageSize?: number
  channelId?: string
  status?: string
  keyword?: string
  providerName?: string
  assignedTo?: string
  dateFrom?: string
  dateTo?: string
  dealStatus?: string
}

function leadListKey(q: LeadQuery) {
  return `leads:list:${JSON.stringify(q)}`
}

export const leadsApi = {
  list: (q: LeadQuery) => cachedRequest(leadListKey(q), () =>
    apiGet<Paginated<ILead>>('/api/leads', q as any),
    { ttl: CACHE.MEDIUM, staleTtl: CACHE.STALE }
  ),
  distinct: () => cachedRequest('leads:distinct', () =>
    apiGet<{ providers: string[]; guides: string[] }>('/api/leads/distinct'),
    { ttl: CACHE.LONG }
  ),
  create: (payload: { name: string; phone: string; address?: string; channelId?: string; channelName?: string }) => {
    clearCacheByPrefix('leads:')
    return apiPost<ILead>('/api/leads', payload)
  },
  update: (id: string, payload: Partial<ILead>) => {
    clearCacheByPrefix('leads:')
    return apiPatch<ILead>(`/api/leads/${id}`, payload)
  },
  remove: (id: string) => {
    clearCacheByPrefix('leads:')
    return apiDelete(`/api/leads/${id}`)
  },
  convert: (id: string, guideName: string) => {
    clearCacheByPrefix('leads:')
    clearCacheByPrefix('customers:')
    return apiPost(`/api/leads/${id}/convert`, { guideName })
  },
  followUps: (id: string) => apiGet<{ followUps: CustomerFollowUp[]; customer: any }>(`/api/leads/${id}/follow-ups`),
}

export const leadChannelsApi = {
  list: () => cachedRequest('lead-channels:list', () =>
    apiGet<ILeadChannel[]>('/api/lead-channels'),
    { ttl: CACHE.LONG, staleTtl: CACHE.STALE }
  ),
  create: (payload: { name: string }) => {
    clearCache('lead-channels:list')
    return apiPost<ILeadChannel>('/api/lead-channels', payload)
  },
  update: (id: string, payload: { name: string }) => {
    clearCache('lead-channels:list')
    return apiPatch<ILeadChannel>(`/api/lead-channels/${id}`, payload)
  },
  remove: (id: string) => {
    clearCache('lead-channels:list')
    return apiDelete(`/api/lead-channels/${id}`)
  },
}

// ============ 产品管理 ============

function productListKey(q: { page?: number; pageSize?: number; category?: string; keyword?: string; active?: boolean }) {
  return `products:list:${JSON.stringify(q)}`
}

export const productsApi = {
  list: (q: { page?: number; pageSize?: number; category?: string; keyword?: string; active?: boolean }) =>
    cachedRequest(productListKey(q), () =>
      apiGet<Paginated<IProduct>>('/api/products', q as any),
      { ttl: CACHE.LONG, staleTtl: CACHE.STALE }
    ),
  detail: (id: string) => cachedRequest(`products:detail:${id}`, () =>
    apiGet<IProduct>(`/api/products/${id}`),
    { ttl: CACHE.LONG }
  ),
  // 产品分类列表缓存10分钟
  categories: () => cachedRequest('products:categories', () =>
    apiGet<string[]>('/api/products/categories/list'),
    { ttl: CACHE.LONG, staleTtl: CACHE.STALE }
  ),
  create: (payload: Partial<IProduct>) => {
    clearCacheByPrefix('products:')
    return apiPost<IProduct>('/api/products', payload)
  },
  update: (id: string, payload: Partial<IProduct>) => {
    clearCacheByPrefix('products:')
    clearCache(`products:detail:${id}`)
    return apiPatch<IProduct>(`/api/products/${id}`, payload)
  },
  remove: (id: string) => {
    clearCacheByPrefix('products:')
    return apiDelete(`/api/products/${id}`)
  },
}

// ============ 产品分类 ============

export const productCategoriesApi = {
  list: () => cachedRequest('product-categories:list', () =>
    apiGet<IProductCategory[]>('/api/product-categories'),
    { ttl: CACHE.LONG, staleTtl: CACHE.STALE }
  ),
  create: (payload: Partial<IProductCategory>) => {
    clearCache('product-categories:list')
    clearCache('products:categories')
    return apiPost<IProductCategory>('/api/product-categories', payload)
  },
  update: (id: string, payload: Partial<IProductCategory>) => {
    clearCache('product-categories:list')
    return apiPatch<IProductCategory>(`/api/product-categories/${id}`, payload)
  },
  remove: (id: string) => {
    clearCache('product-categories:list')
    return apiDelete(`/api/product-categories/${id}`)
  },
}

// ============ 报价单 ============

function quotationListKey(q: { page?: number; pageSize?: number; status?: string; keyword?: string }) {
  return `quotations:list:${JSON.stringify(q)}`
}

export const quotationsApi = {
  list: (q: { page?: number; pageSize?: number; status?: string; keyword?: string }) =>
    cachedRequest(quotationListKey(q), () =>
      apiGet<Paginated<IQuotation>>('/api/quotations', q as any),
      { ttl: CACHE.SHORT, staleTtl: CACHE.STALE }
    ),
  detail: (id: string) => cachedRequest(`quotations:detail:${id}`, () =>
    apiGet<IQuotation>(`/api/quotations/${id}`),
    { ttl: CACHE.SHORT }
  ),
  create: (payload: any) => {
    clearCacheByPrefix('quotations:')
    clearCacheByPrefix('customers:')
    return apiPost<IQuotation>('/api/quotations', payload)
  },
  update: (id: string, payload: any) => {
    clearCacheByPrefix('quotations:')
    clearCache(`quotations:detail:${id}`)
    clearCacheByPrefix('customers:')
    return apiPatch<IQuotation>(`/api/quotations/${id}`, payload)
  },
  remove: (id: string) => {
    clearCacheByPrefix('quotations:')
    clearCacheByPrefix('customers:')
    return apiDelete(`/api/quotations/${id}`)
  },
  updateStatus: (id: string, status: string) => {
    clearCacheByPrefix('quotations:')
    clearCacheByPrefix('customers:')
    return apiPost(`/api/quotations/${id}/status`, { status })
  },
  confirmDeal: (id: string) => {
    clearCacheByPrefix('quotations:')
    clearCacheByPrefix('customers:')
    return apiPost(`/api/quotations/${id}/confirm-deal`, {})
  },
  copy: (id: string) => {
    clearCacheByPrefix('quotations:')
    return apiPost<IQuotation>(`/api/quotations/${id}/copy`, {})
  },
  export: (id: string, format: 'html' | 'excel' = 'html') =>
    apiDownload(`/api/quotations/${id}/export?format=${format}`, `报价单_${id}.${format === 'excel' ? 'xlsx' : 'html'}`),
  share: (id: string) =>
    apiPost<{ shareToken: string; shareUrl: string }>(`/api/quotations/${id}/share`, {}),
  getShared: (token: string) =>
    apiGet<any>(`/api/quotations/share/${token}`, undefined, { silentError: true }),
}

// ============ 报价单模板 ============

export const templatesApi = {
  list: () => cachedRequest('templates:list', () =>
    apiGet<IQuotationTemplate[]>('/api/templates'),
    { ttl: CACHE.LONG, staleTtl: CACHE.STALE }
  ),
  available: () => cachedRequest('templates:available', () =>
    apiGet<IQuotationTemplate[]>('/api/templates/available'),
    { ttl: CACHE.LONG }
  ),
  permissions: () => cachedRequest('templates:permissions', () =>
    apiGet<ITemplatePermission[]>('/api/templates/permissions'),
    { ttl: CACHE.LONG }
  ),
  grant: (data: { templateCode: string; targetType: 'user' | 'store'; targetId: string; targetName: string }) => {
    clearCache('templates:permissions')
    return apiPost<ITemplatePermission>('/api/templates/permissions', data)
  },
  revoke: (id: string) => {
    clearCache('templates:permissions')
    return apiDelete(`/api/templates/permissions/${id}`)
  },
}

// ============ 成就系统 ============

export const achievementsApi = {
  list: () => cachedRequest('achievements:list', () =>
    apiGet<IAchievement[]>('/api/achievements'),
    { ttl: CACHE.LONG }
  ),
  stats: () => cachedRequest('achievements:stats', () =>
    apiGet<any>('/api/achievements/stats'),
    { ttl: CACHE.MEDIUM }
  ),
  check: () => {
    clearCache('achievements:stats')
    return apiPost<any>('/api/achievements/check', {})
  },
}

// ============ 预加载常用数据（页面加载后静默预取） ============
export function prefetchCommonData() {
  // 预加载基础数据，用户进入对应页面时直接从缓存取
  prefetch('stores:all', () => apiGet<IStore[]>('/api/stores/all'))
  prefetch('product-categories:list', () => apiGet<IProductCategory[]>('/api/product-categories'))
  prefetch('lead-channels:list', () => apiGet<ILeadChannel[]>('/api/lead-channels'))
  prefetch('customers:distinct-names', () => apiGet<DistinctNames>('/api/customers/distinct-names'))
}
