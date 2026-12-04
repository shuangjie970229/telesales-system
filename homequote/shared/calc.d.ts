export interface QuoteItem {
  id: string
  type: 'base' | 'main' | 'aux' | 'custom'
  cat: string
  name: string
  spec?: string
  unit?: string
  qty: number
  price: number
  l: number
  m: number
  d?: string
  brand?: string
  refId?: string
  supplierId?: string
  floor?: boolean
  autoArea?: boolean
  qtyTouched?: boolean
}

export interface QuoteSpace {
  area: number
  items: QuoteItem[]
}

export interface RoomConfig {
  key: string
  name: string
  count: number
  area: number
}

export interface QuoteStructure {
  rooms: RoomConfig[]
}

export interface QuoteRates {
  design: number
  mgmt: number
  tax: number
  discount: number
}

export interface QuoteMeta {
  quoteNo: string
  quoteDate: string
  title: string
  buildArea: number
  projectName: string
  address: string
  owner: string
  designer: string
  remark: string
}

export interface Quote {
  meta: QuoteMeta
  rates: QuoteRates
  structure: QuoteStructure
  spaces: Record<string, QuoteSpace>
  arrange: 'space' | 'craft'
  notes: string[]
  template: 'A' | 'B'
}

export interface Bucket {
  subtotal: number
  cost: number
  profit: number
  count: number
}

export interface QuoteTotals {
  spaces: Array<{ name: string; area: number; count: number; subtotal: number; cost: number; profit: number }>
  cats: Array<Bucket & { cat: string }>
  types: Record<'base' | 'main' | 'aux' | 'custom', Bucket>
  subtotal: number
  cost: number
  profit: number
  profitRate: number
  designFee: number
  mgmtFee: number
  discount: number
  taxable: number
  tax: number
  total: number
  itemCount: number
  rates: QuoteRates
}

export interface SiteTask {
  id: string
  name: string
  start: string
  days: number
  done: boolean
  record: string
  issues: Array<{ id: string; title: string; status: string; note?: string; createdAt?: string; resolvedAt?: string }>
  photos: string[]
  order: number
}

export interface SiteStage {
  key: string
  name: string
  optional?: boolean
  order: number
  tasks: SiteTask[]
}

export interface SiteChecklist {
  startDate: string
  status: string
  excludeDesign: boolean
  stages: SiteStage[]
  logs: Array<{ id: string; at: string; text: string }>
}

export interface LedgerRecord {
  id: string
  amount: number
  payee?: string
  stage?: string
  cat?: string
  account?: string
  date: string
  note?: string
  photos?: string[]
}

export interface Ledger {
  contract: number
  incomes: LedgerRecord[]
  expenses: LedgerRecord[]
}

export interface LedgerTotals {
  contract: number
  received: number
  spent: number
  pending: number
  gross: number
  grossRate: number
  progress: number
  incomeCount: number
  expenseCount: number
}

export interface TemplateStyle {
  color: string
  catBg: string
  catText: string
  title: string
  coverLabel: string
  coverSub: string
  footer: string
  watermark: { text: string; size: number; y: number; color: string }
  logo: { dataUrl: string; scale: number; x: number; y: number }
  detail: { showIndex: boolean; showSpec: boolean; showBrand: boolean; showRemark: boolean; showUnitPrice: boolean }
  totalTable: { show: boolean; title: string }
  cover: { show: boolean }
}

export interface QuoteTemplate {
  active: 'A' | 'B'
  rates: QuoteRates
  notes: string[]
  naming: Array<{ keywords: string[]; title: string }>
  styles: Record<'A' | 'B', TemplateStyle>
}

export interface MaterialRow {
  key: string
  type: 'main' | 'aux'
  refId: string
  name: string
  spec: string
  unit: string
  brand: string
  qty: number
  spaces: string[]
  supplierId: string
}

export const round2: (n: unknown) => number
export const num: (v: unknown, d?: number) => number
export const baseQuotePrice: (labor: unknown, material: unknown, factor: unknown) => number
export const materialQuotePrice: (supply: unknown, factor: unknown) => number
export const profitOf: (price: unknown, supply: unknown) => number
export const itemSubtotal: (item: Partial<QuoteItem> | undefined) => number
export const itemCost: (item: Partial<QuoteItem> | undefined) => number
export const itemProfit: (item: Partial<QuoteItem> | undefined) => number
export const ITEM_TYPES: Array<{ key: QuoteItem['type']; name: string }>
export const DEFAULT_RATES: QuoteRates
export const PROJECT_STATUS: string[]
export const DEFAULT_ROOMS: Array<{ key: string; name: string }>
export const BASE_CATS: string[]
export const MAIN_CATS: string[]
export const AUX_CATS: string[]
export const EXPENSE_CATS: string[]
export const ACCOUNTS: string[]
export const ISSUE_STATUS: string[]
export const STAGES: Array<{ key: string; name: string; optional?: boolean }>
export const isFloorItem: (item: Partial<QuoteItem> | undefined) => boolean
export const defaultStructure: () => QuoteStructure
export const structureSpaces: (structure: QuoteStructure | undefined) => Array<{ name: string; area: number }>
export const applyStructure: (quote: Quote, structure: QuoteStructure) => Quote
export const quoteTotals: (quote: Partial<Quote> | undefined) => QuoteTotals
export const defaultSiteChecklist: (startDate?: string) => SiteChecklist
export const addDays: (date: string, days: number) => string
export const diffDays: (from: string, to: string) => number
export const stageDone: (stage: Partial<SiteStage> | undefined) => boolean
export const siteProgress: (site: Partial<SiteChecklist> | undefined) => {
  total: number
  done: number
  rate: number
  totalTasks: number
  doneTasks: number
  taskRate: number
}
export const ganttRows: (site: Partial<SiteChecklist> | undefined) => Array<{
  stageKey: string
  stageName: string
  taskId: string
  name: string
  start: string
  days: number
  end: string
  done: boolean
}>
export const ganttRange: (
  rows: Array<{ start: string; end: string }>,
  site: Partial<SiteChecklist> | undefined,
) => { start: string; end: string; days: number }
export const ledgerTotals: (ledger: Partial<Ledger> | undefined) => LedgerTotals
export const aggregateMaterials: (quote: Partial<Quote> | undefined) => MaterialRow[]
export const autoTitle: (catTitle: string, rules: Array<{ keywords: string[]; title: string }>, fallback: string) => string
export const DEFAULT_NAMING: Array<{ keywords: string[]; title: string }>
export const DEFAULT_STYLE: TemplateStyle
export const defaultTemplate: () => QuoteTemplate
export const emptyQuote: (project?: { name?: string; address?: string; area?: string; owner?: string; size?: number }) => Quote
export const PERM_KEYS: Array<{ key: string; name: string }>
export const fullPerms: () => Record<string, 'rw' | 'ro' | 'none'>
export const emptyPerms: () => Record<string, 'rw' | 'ro' | 'none'>
