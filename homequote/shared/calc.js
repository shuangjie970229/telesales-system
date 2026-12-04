// 共享计算引擎：服务端与前端共用同一套公式，金额统一 round(2)。
// 约定：l = 人工费单价，m = 材料/供货单价，price = 对外报价单价，qty = 数量。

export const round2 = (n) => {
  const v = Number(n)
  if (!Number.isFinite(v)) return 0
  return Math.round((v + Number.EPSILON) * 100) / 100
}

export const num = (v, d = 0) => {
  const n = typeof v === 'number' ? v : parseFloat(v)
  return Number.isFinite(n) ? n : d
}

/** 基价：对外报价 =（人工费 + 材料费）× 报价系数 */
export const baseQuotePrice = (labor, material, factor) =>
  round2((num(labor) + num(material)) * num(factor, 1))

/** 主材 / 辅材：对外报价 = 供货价 × 报价系数 */
export const materialQuotePrice = (supply, factor) => round2(num(supply) * num(factor, 1))

/** 利润 = 对外报价 − 供货价 */
export const profitOf = (price, supply) => round2(num(price) - num(supply))

export const itemSubtotal = (item) => round2(num(item?.qty) * num(item?.price))
export const itemCost = (item) => round2(num(item?.qty) * (num(item?.l) + num(item?.m)))
export const itemProfit = (item) => round2(itemSubtotal(item) - itemCost(item))

export const ITEM_TYPES = [
  { key: 'base', name: '基础工程' },
  { key: 'main', name: '主材' },
  { key: 'aux', name: '辅材' },
  { key: 'custom', name: '自定义' },
]

export const DEFAULT_RATES = { design: 0.05, mgmt: 0.08, tax: 0.03, discount: 0 }

export const PROJECT_STATUS = ['已开工', '待合作', '未施工', '已完成']

export const DEFAULT_ROOMS = [
  { key: 'living', name: '客厅' },
  { key: 'dining', name: '餐厅' },
  { key: 'hall', name: '走廊' },
  { key: 'entry', name: '玄关' },
  { key: 'kitchen', name: '厨房' },
  { key: 'master', name: '主卧' },
  { key: 'bedroom2', name: '次卧' },
  { key: 'kids', name: '儿童房' },
  { key: 'study', name: '书房' },
  { key: 'balcony', name: '阳台' },
  { key: 'bath1', name: '主卫' },
  { key: 'bath2', name: '次卫' },
  { key: 'yard', name: '庭院' },
  { key: 'terrace', name: '露台' },
]

export const BASE_CATS = [
  '拆除工程',
  '水电工程',
  '泥瓦工程',
  '木工工程',
  '油漆工程',
  '防水工程',
  '安装工程',
  '地坪工程',
  '吊顶工程',
  '其他工程',
]

export const MAIN_CATS = ['瓷砖', '地板', '洁具', '橱柜', '衣柜', '门窗', '吊顶', '灯具', '五金', '家电', '其他主材']
export const AUX_CATS = ['水电辅材', '泥瓦辅材', '木工辅材', '油漆辅材', '防水辅材', '安装辅材', '其他辅材']

export const EXPENSE_CATS = ['人工费', '材料费', '设备费', '外协费', '管理费', '运输费', '其他支出']
export const ACCOUNTS = ['微信', '支付宝', '对公', '现金']
export const ISSUE_STATUS = ['已反馈', '处理中', '待验收', '已完成']

/** 13 个施工阶段（等权计算整体进度） */
export const STAGES = [
  { key: 'design', name: '设计阶段', optional: true },
  { key: 'dismantle', name: '拆改工程' },
  { key: 'water', name: '水电工程' },
  { key: 'masonry', name: '泥瓦工程' },
  { key: 'wood', name: '木工工程' },
  { key: 'paint', name: '油漆工程' },
  { key: 'install', name: '安装工程' },
  { key: 'floor', name: '地面工程' },
  { key: 'ceiling', name: '吊顶工程' },
  { key: 'cabinet', name: '定制柜体' },
  { key: 'door', name: '门窗工程' },
  { key: 'soft', name: '软装进场' },
  { key: 'accept', name: '竣工验收' },
]

const FLOOR_KEYWORDS = ['地坪', '地面', '找平', '地砖', '地板', '铺贴']

export const isFloorItem = (item) => {
  if (!item) return false
  if (item.floor === true) return true
  const text = `${item.cat || ''} ${item.name || ''}`
  return FLOOR_KEYWORDS.some((k) => text.includes(k))
}

export const defaultStructure = () => ({
  rooms: DEFAULT_ROOMS.map((r) => ({ key: r.key, name: r.name, count: 0, area: 0 })),
})

/** 房屋结构 → 空间列表（数量 0 表示不含；数量 >1 时拆成多个空间并均分面积） */
export const structureSpaces = (structure) => {
  const rooms = Array.isArray(structure?.rooms) ? structure.rooms : []
  const out = []
  for (const room of rooms) {
    const count = Math.max(0, Math.floor(num(room?.count)))
    if (!count) continue
    const total = num(room?.area)
    const per = count > 0 ? round2(total / count) : 0
    const name = String(room?.name || '未命名空间').trim() || '未命名空间'
    if (count === 1) out.push({ name, area: per })
    else for (let i = 1; i <= count; i += 1) out.push({ name: `${name}${i}`, area: per })
  }
  return out
}

/**
 * 把房屋结构应用到报价单：生成 / 移除空间报价栏，保留已有条目；
 * 地坪类项目在数量为空时自动带入空间面积。
 */
export const applyStructure = (quote, structure) => {
  const next = { ...quote, structure: structure || defaultStructure() }
  const wanted = structureSpaces(next.structure)
  const oldSpaces = quote?.spaces && typeof quote.spaces === 'object' ? quote.spaces : {}
  const spaces = {}
  for (const sp of wanted) {
    const prev = oldSpaces[sp.name]
    const items = Array.isArray(prev?.items) ? prev.items.map((it) => ({ ...it })) : []
    for (const it of items) {
      if (isFloorItem(it) && it.autoArea !== false && !num(it.qty) && sp.area > 0) {
        it.qty = sp.area
        it.qtyTouched = false
      }
    }
    spaces[sp.name] = { area: sp.area, items }
  }
  next.spaces = spaces
  return next
}

const emptyBucket = () => ({ subtotal: 0, cost: 0, profit: 0, count: 0 })

/** 报价汇总：条目 = qty × price；设计费 / 管理费 / 折扣 / 税金按费率计算 */
export const quoteTotals = (quote) => {
  const spacesObj = quote?.spaces && typeof quote.spaces === 'object' ? quote.spaces : {}
  const rates = { ...DEFAULT_RATES, ...(quote?.rates || {}) }
  const spaces = []
  const catMap = new Map()
  const types = { base: emptyBucket(), main: emptyBucket(), aux: emptyBucket(), custom: emptyBucket() }
  let subtotal = 0
  let cost = 0
  let itemCount = 0

  for (const [name, sp] of Object.entries(spacesObj)) {
    const items = Array.isArray(sp?.items) ? sp.items : []
    let sSub = 0
    let sCost = 0
    for (const it of items) {
      const sub = itemSubtotal(it)
      const c = itemCost(it)
      sSub = round2(sSub + sub)
      sCost = round2(sCost + c)
      itemCount += 1
      const cat = String(it?.cat || '未分类')
      const bucket = catMap.get(cat) || emptyBucket()
      bucket.subtotal = round2(bucket.subtotal + sub)
      bucket.cost = round2(bucket.cost + c)
      bucket.profit = round2(bucket.subtotal - bucket.cost)
      bucket.count += 1
      catMap.set(cat, bucket)
      const t = types[it?.type] ? it.type : 'custom'
      types[t].subtotal = round2(types[t].subtotal + sub)
      types[t].cost = round2(types[t].cost + c)
      types[t].profit = round2(types[t].subtotal - types[t].cost)
      types[t].count += 1
    }
    subtotal = round2(subtotal + sSub)
    cost = round2(cost + sCost)
    spaces.push({
      name,
      area: num(sp?.area),
      count: items.length,
      subtotal: sSub,
      cost: sCost,
      profit: round2(sSub - sCost),
    })
  }

  const designFee = round2(subtotal * num(rates.design))
  const mgmtFee = round2(subtotal * num(rates.mgmt))
  const discount = round2(-subtotal * num(rates.discount))
  const taxable = round2(subtotal + designFee + mgmtFee + discount)
  const tax = round2(taxable * num(rates.tax))
  const total = round2(taxable + tax)
  const profit = round2(subtotal - cost)

  return {
    spaces,
    cats: [...catMap.entries()].map(([cat, v]) => ({ cat, ...v })).sort((a, b) => b.subtotal - a.subtotal),
    types,
    subtotal,
    cost,
    profit,
    profitRate: subtotal > 0 ? round2(profit / subtotal) : 0,
    designFee,
    mgmtFee,
    discount,
    taxable,
    tax,
    total,
    itemCount,
    rates: {
      design: num(rates.design),
      mgmt: num(rates.mgmt),
      tax: num(rates.tax),
      discount: num(rates.discount),
    },
  }
}

/** 默认工地清单：13 阶段，每阶段预置任务模板 */
export const defaultSiteChecklist = (startDate) => {
  const start = startDate || new Date().toISOString().slice(0, 10)
  const templates = {
    design: ['量房与方案确认', '施工图交付'],
    dismantle: ['保护工程', '拆除作业', '垃圾清运'],
    water: ['强弱电布线', '给排水改造', '水电验收'],
    masonry: ['防水施工', '墙地砖铺贴', '泥瓦验收'],
    wood: ['吊顶基层', '背景墙基层', '木工验收'],
    paint: ['腻子找平', '乳胶漆涂刷', '油漆验收'],
    install: ['开关插座安装', '洁具灯具安装'],
    floor: ['地面找平', '地板铺装'],
    ceiling: ['吊顶面板', '吊顶验收'],
    cabinet: ['定制柜进场', '柜体安装', '柜体验收'],
    door: ['门套安装', '门窗扇安装'],
    soft: ['软装进场', '保洁开荒'],
    accept: ['自检整改', '竣工验收'],
  }
  let offset = 0
  const stages = STAGES.map((st, idx) => {
    const tasks = (templates[st.key] || []).map((name, i) => ({
      id: `${st.key}-${i + 1}`,
      name,
      start: addDays(start, offset),
      days: 2,
      done: false,
      record: '',
      issues: [],
      photos: [],
      order: i,
    }))
    offset += tasks.length * 2
    return { key: st.key, name: st.name, optional: !!st.optional, order: idx, tasks }
  })
  return { startDate: start, status: '已开工', excludeDesign: false, stages, logs: [] }
}

export const addDays = (date, days) => {
  const d = new Date(`${String(date).slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return String(date)
  d.setUTCDate(d.getUTCDate() + Math.round(num(days)))
  return d.toISOString().slice(0, 10)
}

export const diffDays = (from, to) => {
  const a = new Date(`${String(from).slice(0, 10)}T00:00:00Z`).getTime()
  const b = new Date(`${String(to).slice(0, 10)}T00:00:00Z`).getTime()
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0
  return Math.round((b - a) / 86400000)
}

export const stageDone = (stage) => {
  const tasks = Array.isArray(stage?.tasks) ? stage.tasks : []
  return tasks.length > 0 && tasks.every((t) => !!t?.done)
}

/** 整体进度 = 已完成阶段数 / 参与计算的阶段数（13 阶段等权，设计阶段可不计入） */
export const siteProgress = (site) => {
  const stages = Array.isArray(site?.stages) ? site.stages : []
  const counted = stages.filter((s) => !(site?.excludeDesign && s.key === 'design'))
  const done = counted.filter(stageDone).length
  const totalTasks = counted.reduce((n, s) => n + (s.tasks?.length || 0), 0)
  const doneTasks = counted.reduce((n, s) => n + (s.tasks || []).filter((t) => t.done).length, 0)
  return {
    total: counted.length,
    done,
    rate: counted.length ? round2(done / counted.length) : 0,
    totalTasks,
    doneTasks,
    taskRate: totalTasks ? round2(doneTasks / totalTasks) : 0,
  }
}

/** 甘特：展开为带起止日期的任务行 */
export const ganttRows = (site) => {
  const rows = []
  for (const stage of site?.stages || []) {
    for (const task of stage.tasks || []) {
      const start = String(task.start || site?.startDate || '').slice(0, 10)
      const days = Math.max(1, Math.round(num(task.days, 1)))
      rows.push({
        stageKey: stage.key,
        stageName: stage.name,
        taskId: task.id,
        name: task.name,
        start,
        days,
        end: addDays(start, days - 1),
        done: !!task.done,
      })
    }
  }
  return rows
}

export const ganttRange = (rows, site) => {
  const dates = rows.map((r) => r.start).filter(Boolean)
  const start = dates.length ? dates.reduce((a, b) => (a < b ? a : b)) : site?.startDate || new Date().toISOString().slice(0, 10)
  const ends = rows.map((r) => r.end).filter(Boolean)
  const end = ends.length ? ends.reduce((a, b) => (a > b ? a : b)) : addDays(start, 30)
  return { start, end, days: Math.max(1, diffDays(start, end) + 1) }
}

/** 工地记账口径：毛利 = 总工程款 − 总支出；回款进度 = 已收 / 总工程款 */
export const ledgerTotals = (ledger) => {
  const contract = num(ledger?.contract)
  const incomes = Array.isArray(ledger?.incomes) ? ledger.incomes : []
  const expenses = Array.isArray(ledger?.expenses) ? ledger.expenses : []
  const received = round2(incomes.reduce((s, r) => s + num(r?.amount), 0))
  const spent = round2(expenses.reduce((s, r) => s + num(r?.amount), 0))
  const pending = round2(contract - received)
  const gross = round2(contract - spent)
  return {
    contract,
    received,
    spent,
    pending,
    gross,
    grossRate: contract > 0 ? round2(gross / contract) : 0,
    progress: contract > 0 ? round2(received / contract) : 0,
    incomeCount: incomes.length,
    expenseCount: expenses.length,
  }
}

/** 汇总报价中已用的主材 / 辅材，生成物料手册行（供应商信息由调用方回填） */
export const aggregateMaterials = (quote) => {
  const map = new Map()
  const spacesObj = quote?.spaces && typeof quote.spaces === 'object' ? quote.spaces : {}
  for (const [spaceName, sp] of Object.entries(spacesObj)) {
    for (const it of sp?.items || []) {
      if (it?.type !== 'main' && it?.type !== 'aux') continue
      const key = `${it.type}:${it.refId || it.name}`
      const prev = map.get(key)
      if (prev) {
        prev.qty = round2(prev.qty + num(it.qty))
        prev.spaces = [...new Set([...prev.spaces, spaceName])]
      } else {
        map.set(key, {
          key,
          type: it.type,
          refId: it.refId || '',
          name: it.name || '',
          spec: it.spec || '',
          unit: it.unit || '',
          brand: it.brand || '',
          qty: round2(num(it.qty)),
          spaces: [spaceName],
          supplierId: it.supplierId || '',
        })
      }
    }
  }
  return [...map.values()]
}

/** 模板自动命名：按分类标题栏关键词命中后改写标题 */
export const autoTitle = (catTitle, rules, fallback) => {
  const text = String(catTitle || '')
  for (const rule of rules || []) {
    const hit = (rule?.keywords || []).some((k) => k && text.includes(k))
    if (hit) return rule.title || fallback
  }
  return fallback
}

export const DEFAULT_NAMING = [
  { keywords: ['拆除'], title: '拆改工程报价清单' },
  { keywords: ['水电'], title: '水电工程报价清单' },
  { keywords: ['泥瓦', '瓷砖'], title: '泥瓦工程报价清单' },
  { keywords: ['木工', '吊顶'], title: '木工工程报价清单' },
  { keywords: ['油漆', '腻子'], title: '油漆工程报价清单' },
  { keywords: ['主材'], title: '主材报价清单' },
]

export const DEFAULT_STYLE = {
  color: '#8C6A43',
  catBg: '#F0E9DE',
  catText: '#1F1B16',
  title: '全案报价单',
  coverLabel: '工程报价',
  coverSub: '',
  footer: '本报价单为预算参考，最终以双方签订合同为准。',
  watermark: { text: '', size: 120, y: 40, color: '#EFE9DF' },
  logo: { dataUrl: '', scale: 1, x: 0, y: 0 },
  detail: { showIndex: true, showSpec: true, showBrand: true, showRemark: true, showUnitPrice: true },
  totalTable: { show: true, title: '报价汇总' },
  cover: { show: true },
}

export const defaultTemplate = () => ({
  active: 'A',
  rates: { ...DEFAULT_RATES },
  notes: [
    '本报价按实际工程量结算，增减项以现场签证为准。',
    '主材品牌与型号如遇停产或缺货，双方协商同档次替换。',
    '报价有效期 30 天，逾期需重新核算。',
  ],
  naming: DEFAULT_NAMING.map((r) => ({ ...r, keywords: [...r.keywords] })),
  styles: { A: { ...DEFAULT_STYLE }, B: { ...DEFAULT_STYLE, color: '#1E2A33', catBg: '#E8ECEF', title: '全案报价单（方案二）' } },
})

export const emptyQuote = (project) => ({
  meta: {
    quoteNo: '',
    quoteDate: new Date().toISOString().slice(0, 10),
    title: '全案报价单',
    buildArea: num(project?.size),
    projectName: project?.name || '',
    address: project?.address || project?.area || '',
    owner: project?.owner || '',
    designer: '',
    remark: '',
  },
  rates: { ...DEFAULT_RATES },
  structure: defaultStructure(),
  spaces: {},
  arrange: 'space',
  notes: [],
  template: 'A',
})

export const PERM_KEYS = [
  { key: 'site', name: '工程项目' },
  { key: 'quote', name: '客户报价' },
  { key: 'system', name: '报价系统（价格库）' },
  { key: 'template', name: '模板管理' },
  { key: 'sitemanage', name: '工地管理' },
  { key: 'analytics', name: '数据看板' },
]

export const fullPerms = () =>
  PERM_KEYS.reduce((acc, p) => {
    acc[p.key] = 'rw'
    return acc
  }, {})

export const emptyPerms = () =>
  PERM_KEYS.reduce((acc, p) => {
    acc[p.key] = 'none'
    return acc
  }, {})
