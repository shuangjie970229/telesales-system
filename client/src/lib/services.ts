import { apiDelete, apiDownload, apiFetch, apiGet, apiPatch, apiPost } from './api'
import { cachedRequest, clearCache, clearCacheByPrefix } from './cache'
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

export const customersApi = {
  list: (q: CustomerQuery) =>
    apiGet<Paginated<ICustomer>>('/api/customers', q as any),
  stats: () => apiGet<CustomerStats>('/api/customers/stats'),
  distinctNames: () => apiGet<DistinctNames>('/api/customers/distinct-names'),
  // 后端通过 Token 自动识别当前用户角色与姓名，无需前端传递 telesalesName / guideName
  nextPending: () => apiGet<ICustomer | null>('/api/customers/next-pending'),
  dailyStats: () => apiGet<DailyStats>('/api/customers/daily-stats'),
  followUpStats: () => apiGet<FollowUpStats>('/api/customers/follow-up-stats'),
  responseTimeStats: () => apiGet<ResponseTimeStats>('/api/customers/response-time-stats'),
  guidePerformance: () => apiGet<GuidePerformanceItem[]>('/api/customers/guide-performance-stats'),
  channelStats: () => apiGet<ChannelStatItem[]>('/api/customers/channel-stats'),
  channelStatsByStore: async (): Promise<StoreChannelStatItem[]> => {
    const data = await apiGet<{ channels: string[]; stores: { storeName: string; total: number; channelCounts: Record<string, number> }[] }>(
      '/api/customers/channel-stats/by-store',
    )
    return (data?.stores || []).map((s) => ({
      storeName: s.storeName,
      channels: Object.entries(s.channelCounts || {}).map(([source, count]) => ({ source, count })),
    }))
  },
  export: () => apiDownload('/api/customers/export', '沟通记录导出.xlsx'),
  import: (customers: { name: string; phone: string; address: string }[]) =>
    apiPost('/api/customers/import', { customers }),
  resetRecords: () => apiPost('/api/customers/reset-records'),
  clearAll: () => apiDelete('/api/customers'),
  callResult: (id: string, payload: { status: string; remark: string }) =>
    apiPatch(`/api/customers/${id}/call-result`, payload),
  assignGuide: (id: string, guideName: string) =>
    apiPatch(`/api/customers/${id}/assign-guide`, { guideName }),
  assignTelesales: (id: string, telesalesName: string) =>
    apiPatch(`/api/customers/${id}/assign-telesales`, { telesalesName }),
  dealStatus: (id: string, payload: { followUpStatus: string; dealAmount?: number; lostReason?: string }) =>
    apiPatch(`/api/customers/${id}/deal-status`, payload),
  remark: (id: string, followUpRemark: string) =>
    apiPatch(`/api/customers/${id}/remark`, { followUpRemark }),
  followUps: (id: string) => apiGet<CustomerFollowUp[]>(`/api/customers/${id}/follow-ups`),
  quotations: (id: string) => apiGet<IQuotation[]>(`/api/customers/${id}/quotations`),
  createFollowUp: (id: string, payload: { content: string; attachments: any[] }) =>
    apiPost(`/api/customers/${id}/follow-ups`, payload),
  batchAssignTelesales: (payload: { ids: string[]; telesalesName: string; batchCount?: number }) =>
    apiPost('/api/customers/batch-assign-telesales', payload),
  batchAssignGuide: (payload: { ids: string[]; guideName: string; batchCount?: number }) =>
    apiPost('/api/customers/batch-assign-guide', payload),
  batchSetSource: (payload: { ids: string[]; source: string }) =>
    apiPost('/api/customers/batch-set-source', payload),
  autoAssign: (ids: string[]) => apiPost<AutoAssignResult>('/api/customers/auto-assign', { ids }),
  averageAssign: (ids: string[]) => apiPost<AutoAssignResult>('/api/customers/average-assign', { ids }),
  performanceAssign: (ids: string[]) =>
    apiPost<AutoAssignResult>('/api/customers/performance-assign', { ids }),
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
  create: (payload: { name: string; phone: string; role: string; storeId?: string; password?: string; active?: boolean }) =>
    apiPost<IAccount>('/api/accounts', payload),
  update: (id: string, payload: Partial<{ name: string; phone: string; role: string; storeId: string | null; active: boolean }>) =>
    apiPatch<IAccount>(`/api/accounts/${id}`, payload),
  remove: (id: string) => apiDelete(`/api/accounts/${id}`),
  quota: () => apiGet<Quota>('/api/accounts/quota'),
  setPassword: (id: string, password: string | null) =>
    apiPatch(`/api/accounts/${id}/password`, { password }),
  listAll: (q?: AccountQuery) => apiGet<Paginated<IAccount>>('/api/accounts', { pageSize: 200, ...(q || {}) } as any),
}

// ============ 门店管理 ============

export const storesApi = {
  list: (q: { page?: number; pageSize?: number; keyword?: string }) => {
    // 带分页或搜索参数的请求需要实时数据，不缓存
    if (q && (q.page || q.pageSize || q.keyword)) {
      return apiGet<Paginated<IStoreWithStats>>('/api/stores', q as any)
    }
    // 不带参数的请求（用于下拉选择等），缓存 5 分钟
    return cachedRequest('stores:list', () =>
      apiGet<Paginated<IStoreWithStats>>('/api/stores', q as any),
      5 * 60 * 1000,
    )
  },
  all: () => apiGet<IStore[]>('/api/stores/all'),
  stats: () => apiGet<IStoreStats>('/api/stores/stats'),
  detail: (id: string) => apiGet<IStore>(`/api/stores/${id}`),
  detailStats: (id: string) => apiGet<IStoreDetailStats>(`/api/stores/${id}/stats`),
  create: (payload: Partial<IStore>) => {
    clearCache('stores:list')
    return apiPost<IStore>('/api/stores', payload)
  },
  update: (id: string, payload: Partial<IStore>) => {
    clearCache('stores:list')
    return apiPatch<IStore>(`/api/stores/${id}`, payload)
  },
  remove: (id: string) => {
    clearCache('stores:list')
    return apiDelete(`/api/stores/${id}`)
  },
}

// ============ 分配规则 ============

export const districtApi = {
  list: () => cachedRequest('district-assignments:list', () =>
    apiGet<IDistrictAssignment[]>('/api/district-assignments'),
    5 * 60 * 1000,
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

export const leadsApi = {
  list: (q: LeadQuery) => apiGet<Paginated<ILead>>('/api/leads', q as any),
  distinct: () => apiGet<{ providers: string[]; guides: string[] }>('/api/leads/distinct'),
  create: (payload: { name: string; phone: string; address?: string; channelId?: string; channelName?: string }) =>
    apiPost<ILead>('/api/leads', payload),
  update: (id: string, payload: Partial<ILead>) => apiPatch<ILead>(`/api/leads/${id}`, payload),
  remove: (id: string) => apiDelete(`/api/leads/${id}`),
  convert: (id: string, guideName: string) => apiPost(`/api/leads/${id}/convert`, { guideName }),
  followUps: (id: string) => apiGet<{ followUps: CustomerFollowUp[]; customer: any }>(`/api/leads/${id}/follow-ups`),
}

export const leadChannelsApi = {
  list: () => cachedRequest('lead-channels:list', () =>
    apiGet<ILeadChannel[]>('/api/lead-channels'),
    5 * 60 * 1000,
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

export const productsApi = {
  list: (q: { page?: number; pageSize?: number; category?: string; keyword?: string; active?: boolean }) =>
    apiGet<Paginated<IProduct>>('/api/products', q as any),
  detail: (id: string) => apiGet<IProduct>(`/api/products/${id}`),
  categories: () => apiGet<string[]>('/api/products/categories/list'),
  create: (payload: Partial<IProduct>) => apiPost<IProduct>('/api/products', payload),
  update: (id: string, payload: Partial<IProduct>) => apiPatch<IProduct>(`/api/products/${id}`, payload),
  remove: (id: string) => apiDelete(`/api/products/${id}`),
}

// ============ 产品分类 ============

export const productCategoriesApi = {
  list: () => cachedRequest('product-categories:list', () =>
    apiGet<IProductCategory[]>('/api/product-categories'),
    5 * 60 * 1000,
  ),
  create: (payload: Partial<IProductCategory>) => {
    clearCache('product-categories:list')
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

export const quotationsApi = {
  list: (q: { page?: number; pageSize?: number; status?: string; keyword?: string }) =>
    apiGet<Paginated<IQuotation>>('/api/quotations', q as any),
  detail: (id: string) => apiGet<IQuotation>(`/api/quotations/${id}`),
  create: (payload: any) => apiPost<IQuotation>('/api/quotations', payload),
  update: (id: string, payload: any) => apiPatch<IQuotation>(`/api/quotations/${id}`, payload),
  remove: (id: string) => apiDelete(`/api/quotations/${id}`),
  updateStatus: (id: string, status: string) => apiPost(`/api/quotations/${id}/status`, { status }),
  confirmDeal: (id: string) => apiPost(`/api/quotations/${id}/confirm-deal`, {}),
  copy: (id: string) => apiPost<IQuotation>(`/api/quotations/${id}/copy`, {}),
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
    5 * 60 * 1000,
  ),
  available: () => apiGet<IQuotationTemplate[]>('/api/templates/available'),
  permissions: () => apiGet<ITemplatePermission[]>('/api/templates/permissions'),
  grant: (data: { templateCode: string; targetType: 'user' | 'store'; targetId: string; targetName: string }) =>
    apiPost<ITemplatePermission>('/api/templates/permissions', data),
  revoke: (id: string) => apiDelete(`/api/templates/permissions/${id}`),
}

// ============ 成就系统 ============

export const achievementsApi = {
  list: () => apiGet<IAchievement[]>('/api/achievements'),
  stats: () => apiGet<any>('/api/achievements/stats'),
  check: () => apiPost<any>('/api/achievements/check', {}),
}
