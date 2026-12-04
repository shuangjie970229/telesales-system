import type {
  Quote,
  QuoteItem,
  QuoteSpace,
  QuoteTotals,
  QuoteStructure,
  QuoteRates,
  QuoteTemplate,
  TemplateStyle,
  SiteChecklist,
  SiteStage,
  SiteTask,
  Ledger,
  LedgerRecord,
  LedgerTotals,
  MaterialRow,
} from '@shared/calc'

export type {
  Quote,
  QuoteItem,
  QuoteSpace,
  QuoteTotals,
  QuoteStructure,
  QuoteRates,
  QuoteTemplate,
  TemplateStyle,
  SiteChecklist,
  SiteStage,
  SiteTask,
  Ledger,
  LedgerRecord,
  LedgerTotals,
  MaterialRow,
}

export type Perm = 'rw' | 'ro' | 'none'
export type PermMap = Record<string, Perm>
export type Role = 'platform_admin' | 'owner' | 'member'

export interface User {
  id: string
  username: string
  displayName: string
  email: string
  role: Role
  tenantId: string
  perms: PermMap
  viewAllProjects: boolean
  projectIds: string[]
  lastLoginAt: string | null
}

export interface Tenant {
  id: string
  name: string
  plan: 'personal' | 'team'
  seats: number
  projectQuota: number
  supplierQuota: number
  planExpiresAt: string | null
  status: 'active' | 'suspended'
}

export interface PlanInfo {
  key: 'personal' | 'team'
  name: string
  expired: boolean
  daysLeft: number | null
}

export interface Usage {
  members: number
  projects: number
  suppliers: number
}

export interface Company {
  name: string
  creditCode: string
  address: string
  phone: string
  logo: string
}

export interface Visibility {
  quoteTemplate: boolean
  materialManual: boolean
  accounting: boolean
  siteManage: boolean
  gantt: boolean
  contract: boolean
  survey: boolean
  delivery: boolean
}

export interface PlatformInfo {
  name: string
  notice: string
}

export interface AuthContextData {
  user: User
  tenant: Tenant | null
  plan: PlanInfo | null
  usage: Usage | null
  visibility: Visibility
  company: Company | null
  platform: PlatformInfo
}

export interface Project {
  id: string
  tenantId: string
  code: string
  name: string
  address: string
  size: number
  owner: string
  phone: string
  status: string
  operator: string
  delivery: string
  time: string
  remark: string
  createdAt: string
  updatedAt: string
}

export interface ProjectStats {
  total: number
  已开工: number
  待合作: number
  未施工: number
  已完成: number
  thisMonth: number
}

export interface Member {
  id: string
  username: string
  displayName: string
  email: string
  role: Role
  perms: PermMap
  viewAllProjects: boolean
  projectIds: string[]
  status: 'active' | 'disabled'
  lastLoginAt: string | null
  createdAt: string
  tenantName?: string
}

export interface CodeItem {
  id: string
  code: string
  kind: 'invite' | 'redeem'
  tenantId: string
  tenantName?: string
  plan: string
  seats: number
  durationDays: number
  maxUses: number
  usedCount: number
  reusable: boolean
  expiresAt: string | null
  status: 'active' | 'disabled'
  note: string
  usedBy: Array<{ userId?: string; username?: string; tenantId?: string; tenantName?: string; at: string }>
  createdAt: string
}

export interface BasePriceItem {
  id: string
  cat: string
  name: string
  spec: string
  unit: string
  l: number
  m: number
  factor: number
  price: number
  d: string
}

export interface MainMaterialItem {
  id: string
  cat: string
  name: string
  spec: string
  unit: string
  supply: number
  factor: number
  price: number
  brand: string
  supplierId: string
  remark: string
  env: string
}

export interface AuxMaterialItem {
  id: string
  cat: string
  name: string
  spec: string
  unit: string
  supply: number
  factor: number
  price: number
  brand: string
  supplierId: string
  remark: string
}

export interface SupplierItem {
  id: string
  name: string
  cat: string
  contact: string
  phone: string
  status: string
  scope: string
  address: string
  photo: string
}

export interface ManualSheet {
  id: string
  name: string
  kind: 'main' | 'aux'
  rows: Array<{
    key: string
    materialId: string
    name: string
    spec: string
    unit: string
    brand: string
    qty: number
    supplierName: string
    contact: string
    phone: string
    address: string
    code: string
  }>
}

export interface ManualDoc {
  logo: string
  footer: string
  codeColor: string
  sheets: ManualSheet[]
}

export interface ModuleEnvelope<T> {
  module: string
  projectId: string
  data: T
  version: number
  updatedAt: string | null
}

export interface QuoteEnvelope {
  project: Project
  data: Quote
  version: number
  updatedAt: string | null
  totals: QuoteTotals
  canEdit: boolean
}

export interface QuoteVersionItem {
  id: string
  quoteVersion: number
  note: string
  total: number
  itemCount: number
  username: string
  createdAt: string
}

export interface AnalyticsBucket {
  cat: string
  subtotal: number
  cost: number
  count: number
}

export interface Analytics {
  scope: string
  counts: { projects: number; mainMaterials: number; auxMaterials: number; suppliers: number; baseItems: number }
  totals: { budget: number; cost: number; profit: number; profitRate: number }
  composition: Array<{ key: string; name: string; cost: number }>
  baseByCat: AnalyticsBucket[]
  mainByCat: AnalyticsBucket[]
  projects: Array<{
    id: string
    code: string
    name: string
    status: string
    total: number
    cost: number
    profit: number
    profitRate: number
    itemCount: number
  }>
  itemCount: number
}

export interface AuditItem {
  id: string
  at: string
  username: string
  action: string
  target: string
  summary: string
  tenantName: string
  ip: string
}

export interface FeedbackItem {
  id: string
  tenantId: string
  tenantName?: string
  username: string
  type: string
  content: string
  contact: string
  status: string
  reply: string
  createdAt: string
}

export interface AdminDashboard {
  counts: {
    tenants: number
    tenantsActive: number
    users: number
    members: number
    projects: number
    quotes: number
    codes: number
    codesActive: number
    feedbackPending: number
  }
  plans: { personal: number; team: number }
  expiringSoon: Array<{ id: string; name: string; planExpiresAt: string; daysLeft: number }>
  activity: Array<{ day: string; count: number }>
  recentAudit: Array<{ id: string; at: string; username: string; action: string; target: string; summary: string }>
}
