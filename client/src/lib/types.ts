import type { AccountRole } from './auth'

export interface ICustomer {
  id: string
  name: string
  phone: string
  address: string
  status: CustomerStatus
  remark: string
  callTime?: string | null
  assignedTo?: string | null
  assignedAt?: string | null
  followUpRemark: string
  telesalesName?: string | null
  telesalesAssignedAt?: string | null
  followUpStatus: FollowUpStatus
  dealAmount?: number | null
  lostReason?: string | null
  source?: string | null
  leadProviderName?: string | null
  quotationCount?: number
  createdAt: string
  updatedAt: string
}

export type CustomerStatus =
  | 'pending'
  | 'connected_interested'
  | 'connected_not_interested'
  | 'no_answer'
  | 'invalid_number'
  | 'rejected'

export type FollowUpStatus = 'pending' | 'following' | 'seeded' | 'deal' | 'lost'

export const CUSTOMER_STATUS_LABELS: Record<CustomerStatus, string> = {
  pending: '未沟通',
  connected_interested: '已接通-有意向',
  connected_not_interested: '已接通-无意向',
  no_answer: '未接通',
  invalid_number: '空号/停机',
  rejected: '拒接',
}

export const FOLLOWUP_STATUS_LABELS: Record<FollowUpStatus, string> = {
  pending: '待跟进',
  following: '跟进中',
  seeded: '已种草',
  deal: '已成交',
  lost: '已流失',
}

export interface CustomerFollowUp {
  id: string
  customerId: string
  content: string
  attachments: { bucket_id?: string; file_path?: string; url?: string; name?: string }[]
  guideName?: string | null
  createdAt: string
  updatedAt?: string
}

export interface IStore {
  id: string
  name: string
  address: string
  phone?: string | null
  manager?: string | null
  openingDate?: string | null
  staffCount: number
  maxDiscount?: number
  createdAt?: string
  updatedAt?: string
}

export interface IStoreStats {
  totalStores: number
  totalEmployees: number
  totalCustomers: number
  totalDealAmount: number
}

export interface IStoreDetailStats {
  storeId: string
  storeName: string
  employeeCount: number
  telesalesCount: number
  guideCount: number
  customerCount: number
  dealCount: number
  dealRate: number
  totalDealAmount: number
  avgResponseMinutes: number
}

export interface IStoreWithStats extends IStore {
  customerCount?: number
  totalDealAmount?: number
}

export interface ILead {
  id: string
  name: string
  phone: string
  address?: string | null
  channelId?: string | null
  channelName?: string | null
  providerName: string
  providerAccountId?: string | null
  status: 'pending' | 'assigned'
  assignedTo?: string | null
  assignedAt?: string | null
  convertedCustomerId?: string | null
  // 转化为客户后的客户跟进状态（成交/流失/跟进中）
  customerFollowUpStatus?: FollowUpStatus | null
  dealAmount?: number | null
  lostReason?: string | null
  createdAt: string
  updatedAt: string
}

export interface ILeadChannel {
  id: string
  name: string
  createdAt?: string
  updatedAt?: string
}

export interface IDistrictAssignment {
  id: string
  district: string
  storeId: string
  storeName?: string
  createdAt?: string
  updatedAt?: string
}

export interface IAccount extends IUserAccount {}

export interface IUserAccount {
  id: string
  name: string
  phone: string
  role: AccountRole
  platformUserId?: string | null
  active: boolean
  storeId?: string | null
  storeName?: string | null
  password?: string | null
  profileImage?: string | null
  title?: string | null
  bio?: string | null
  totalQuotations?: number
  totalDeals?: number
  totalDealAmount?: number
  points?: number
  createdAt?: string
  updatedAt?: string
}

export interface CustomerStats {
  total: number
  pending: number
  connected: number
  interested: number
  assignedGuide: number
  assignedTelesales: number
}

export interface DailyStats {
  todayCalls: number
  todayInterested: number
  todayNotInterested: number
  todayNoAnswer: number
  todayInvalid: number
  todayRejected: number
}

export interface FollowUpStats {
  pending: number
  following: number
  seeded: number
  deal: number
  lost: number
}

export interface ResponseTimeStats {
  telesalesAvgMinutes: number
  guideAvgMinutes: number
  telesalesByPerson: { name: string; avgMinutes: number; count: number }[]
  guideByPerson: { name: string; avgMinutes: number; count: number }[]
}

export interface GuidePerformanceItem {
  guideName: string
  customerCount: number
  avgResponseMinutes: number
  dealCount: number
  dealRate: number
  totalDealAmount: number
  avgDealAmount: number
}

export interface ChannelStatItem {
  source: string
  count: number
  percentage: number
}

export interface StoreChannelStatItem {
  storeName: string
  channels: { source: string; count: number }[]
}

export interface DistinctNames {
  guideNames: string[]
  telesalesNames: string[]
  sources?: string[]
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface Quota {
  current: number
  limit: number
}

export interface AutoAssignResult {
  assigned: { guideName: string; storeName: string; count: number }[]
  unrecognized: { id: string; name: string; address: string }[]
  filtered: number
  totalProcessed: number
}

// 产品
export interface IProduct {
  id: string
  model: string
  category: string
  brand: string
  spec: string
  description: string
  listPrice: number
  guidePrice: number
  costPrice?: number
  mainImage?: string | null
  images: string[]
  installImages: string[]
  customFields: Record<string, any>
  subsidyEligible: boolean
  active: boolean
  sortOrder: number
  createdAt: string
  updatedAt: string
}

// 报价单明细
export interface IQuotationItem {
  id: string
  quotationId: string
  productId?: string | null
  productModel: string
  productName: string
  category?: string | null
  productImage?: string | null
  installImages?: string[]
  listPrice: number
  guidePrice: number
  dealPrice: number
  quantity: number
  subtotal: number
  remark?: string
  sortOrder: number
  createdAt: string
}

// 报价单
export interface IQuotation {
  id: string
  quotationNo: string
  customerId?: string | null
  customerName?: string | null
  customerPhone?: string | null
  customerAddress?: string | null
  guideName: string
  storeId?: string | null
  status: 'draft' | 'sent' | 'viewed' | 'deal' | 'expired'
  totalListPrice: number
  totalDealPrice: number
  discount: number
  remark?: string
  subsidyRate: number
  subsidyAmount: number
  finalPrice: number
  validDays: number
  shareToken?: string | null
  viewedCount: number
  lastViewedAt?: string | null
  priceLevel?: 'normal' | 'warning' | 'critical'
  approvalStatus?: 'none' | 'pending' | 'approved' | 'rejected'
  approvedBy?: string | null
  approvedAt?: string | null
  approvalRemark?: string | null
  items?: IQuotationItem[]
  storeInfo?: { name: string; address: string; phone?: string | null } | null
  guideInfo?: { name: string; phone?: string | null } | null
  createdAt: string
  updatedAt: string
}

export const QUOTATION_STATUS_LABELS: Record<IQuotation['status'], string> = {
  draft: '草稿',
  sent: '已发送',
  viewed: '已查看',
  deal: '已成交',
  expired: '已失效',
}

export const PRODUCT_CATEGORIES = ['冰箱', '洗衣机', '洗碗机', '烟灶', '热水器', '其他']

export interface IProductCategory {
  id: string
  name: string
  icon: string
  sortOrder: number
  customFields: { key: string; label: string; type: 'text' | 'number' | 'select'; options?: string[] }[]
  createdAt: string
  updatedAt: string
}

// 报价单模板
export interface IQuotationTemplate {
  id: string
  code: string
  name: string
  description?: string
  tier: 'basic' | 'vip' | 'black_gold'
  isPremium: boolean
  sortOrder: number
  active: boolean
  createdAt: string
  updatedAt: string
}

// 模板权限分配
export interface ITemplatePermission {
  id: string
  templateCode: string
  targetType: 'user' | 'store'
  targetId: string
  targetName?: string | null
  grantedBy?: string | null
  templateName?: string | null
  createdAt: string
}

// 用户成就
export interface IAchievement {
  code: string
  name: string
  type: 'milestone' | 'streak' | 'special'
  icon: string
  tier: 'bronze' | 'silver' | 'gold' | 'platinum'
  target: number
  description: string
  progress: number
  unlocked: boolean
  unlockedAt?: string | null
}
