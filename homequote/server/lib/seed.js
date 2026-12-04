import * as store from './store.js'
import { hashPassword } from './auth.js'
import { writeModule, writeSetting } from './modules.js'
import {
  defaultTemplate,
  defaultSiteChecklist,
  baseQuotePrice,
  materialQuotePrice,
  fullPerms,
  emptyPerms,
  round2,
  num,
} from '../../shared/calc.js'

const SUPPLIERS = [
  { id: 'sup-1', name: '华东瓷砖供应链', cat: '瓷砖', contact: '周经理', phone: '13800000011', status: '合作中', scope: '抛釉砖、仿古砖、岩板', address: '苏州市相城区建材市场 A 区 12 号', photo: '' },
  { id: 'sup-2', name: '木语地板工厂店', cat: '地板', contact: '林工', phone: '13800000012', status: '合作中', scope: '实木复合地板、强化地板', address: '嘉兴市南湖区木业园区 8 号', photo: '' },
  { id: 'sup-3', name: '洁具优选仓', cat: '洁具', contact: '王店长', phone: '13800000013', status: '合作中', scope: '马桶、浴室柜、花洒、龙头', address: '杭州市萧山区卫浴城 3 幢', photo: '' },
  { id: 'sup-4', name: '匠心定制家居', cat: '定制', contact: '陈设计', phone: '13800000014', status: '潜在', scope: '橱柜、衣柜、鞋柜', address: '南京市江宁区定制产业园 5 号', photo: '' },
]

const BASE_LIB = [
  ['拆除工程', '墙体拆除', '含垃圾装袋', '㎡', 45, 5, 1.3, '切割拆除，保留承重结构'],
  ['拆除工程', '地面拆除', '原有地砖/地板', '㎡', 28, 2, 1.3, '拆除至结构层'],
  ['水电工程', '强电布线', '含开槽封槽', '㎡', 38, 42, 1.25, '国标阻燃线管，铜芯线'],
  ['水电工程', '弱电布线', '含网络/电视', '㎡', 22, 26, 1.25, '超五类网线'],
  ['水电工程', '给排水改造', '全屋', '项', 900, 1200, 1.25, 'PPR 热熔管道'],
  ['泥瓦工程', '墙砖铺贴', '含倒角', '㎡', 55, 18, 1.3, '水泥砂浆铺贴，瓷砖胶薄贴'],
  ['泥瓦工程', '地砖铺贴', '含找坡', '㎡', 50, 15, 1.3, '干硬性砂浆铺贴'],
  ['防水工程', '卫生间防水', '墙面 1.8m', '㎡', 32, 28, 1.3, '两遍防水，闭水试验 48 小时'],
  ['木工工程', '吊顶基层', '轻钢龙骨', '㎡', 60, 45, 1.3, '轻钢龙骨 + 石膏板'],
  ['木工工程', '背景墙基层', '木工板打底', '㎡', 70, 40, 1.3, '欧松板基层'],
  ['油漆工程', '墙面腻子', '两遍找平', '㎡', 18, 12, 1.3, '耐水腻子'],
  ['油漆工程', '乳胶漆', '一底两面', '㎡', 16, 14, 1.3, '环保乳胶漆'],
  ['地坪工程', '地面找平', '水泥砂浆', '㎡', 22, 16, 1.3, '2cm 内找平'],
  ['安装工程', '开关插座安装', '含面板', '个', 12, 3, 1.3, '联排面板安装'],
  ['安装工程', '灯具安装', '含打孔', '盏', 45, 0, 1.3, '普通灯具安装'],
  ['其他工程', '垃圾清运', '外运', '项', 600, 200, 1.3, '物业指定堆放点外运'],
]

const MAIN_LIB = [
  ['瓷砖', '抛釉砖 800×800', '800×800mm', '㎡', 98, 1.35, '东鹏', 'sup-1', '优等品'],
  ['瓷砖', '厨卫墙砖 300×600', '300×600mm', '㎡', 52, 1.35, '东鹏', 'sup-1', '优等品'],
  ['地板', '实木复合地板', '15mm', '㎡', 168, 1.3, '圣象', 'sup-2', 'E0 级'],
  ['洁具', '连体马桶', '虹吸式', '套', 680, 1.35, '箭牌', 'sup-3', '含安装'],
  ['洁具', '浴室柜', '800mm 实木', '套', 1250, 1.35, '箭牌', 'sup-3', '含台盆龙头'],
  ['洁具', '淋浴花洒', '恒温', '套', 420, 1.35, '箭牌', 'sup-3', '含安装'],
  ['橱柜', '整体橱柜', '石英石台面', '延米', 1180, 1.3, '匠心', 'sup-4', 'E0 级板材'],
  ['衣柜', '定制衣柜', '到顶', '㎡', 620, 1.3, '匠心', 'sup-4', '含五金'],
  ['门窗', '实木复合门', '含门套', '樘', 780, 1.3, 'TATA', 'sup-4', '含锁具合页'],
  ['门窗', '断桥铝窗', '双层中空', '㎡', 520, 1.3, '皇派', 'sup-4', '含纱窗'],
  ['吊顶', '集成吊顶', '含电器', '㎡', 135, 1.35, '奥普', 'sup-3', '铝扣板'],
  ['灯具', '客厅主灯', '现代简约', '盏', 460, 1.35, '雷士', 'sup-3', 'LED'],
  ['五金', '合页五金包', '门用', '套', 85, 1.35, '顶固', 'sup-3', '静音'],
  ['家电', '烟机灶具', '侧吸', '套', 1680, 1.25, '方太', 'sup-3', '含安装'],
]

const AUX_LIB = [
  ['水电辅材', '阻燃线管', 'PVC 20', 'm', 3.2, 1.4, '联塑', 'sup-1'],
  ['水电辅材', 'BV2.5 铜芯线', '100m/卷', 'm', 2.6, 1.4, '远东', 'sup-1'],
  ['泥瓦辅材', '水泥 32.5', '50kg', 't', 420, 1.25, '海螺', 'sup-1'],
  ['泥瓦辅材', '瓷砖胶', '20kg', '袋', 28, 1.35, '德高', 'sup-1'],
  ['木工辅材', '轻钢龙骨', '50 型', 'm', 8.5, 1.4, '可耐福', 'sup-4'],
  ['木工辅材', '石膏板', '1200×2400', '张', 32, 1.4, '可耐福', 'sup-4'],
  ['油漆辅材', '腻子粉', '20kg', '袋', 22, 1.4, '美巢', 'sup-2'],
  ['油漆辅材', '底漆', '18L', '桶', 165, 1.35, '立邦', 'sup-2'],
  ['防水辅材', '防水涂料', '18kg', '桶', 180, 1.35, '东方雨虹', 'sup-1'],
  ['安装辅材', '玻璃胶', '中性', '支', 12, 1.5, '道康宁', 'sup-3'],
]

const PLAN = {
  公共区域: [['base', '墙体拆除', 12], ['base', '地面拆除', 90], ['base', '给排水改造', 1], ['base', '垃圾清运', 1]],
  客厅: [['base', '地面找平', 'area'], ['base', '强电布线', 'area'], ['base', '弱电布线', 'area'], ['base', '墙面腻子', 'wall'], ['base', '乳胶漆', 'wall'], ['base', '吊顶基层', 'area'], ['base', '灯具安装', 1], ['main', '抛釉砖 800×800', 'area'], ['main', '客厅主灯', 1], ['aux', '腻子粉', 'bags']],
  餐厅: [['base', '地面找平', 'area'], ['base', '强电布线', 'area'], ['base', '墙面腻子', 'wall'], ['base', '乳胶漆', 'wall'], ['main', '抛釉砖 800×800', 'area']],
  走廊: [['base', '地面找平', 'area'], ['base', '强电布线', 'area'], ['base', '乳胶漆', 'wall'], ['main', '抛釉砖 800×800', 'area']],
  玄关: [['base', '地面找平', 'area'], ['base', '强电布线', 'area'], ['base', '乳胶漆', 'wall'], ['main', '抛釉砖 800×800', 'area']],
  厨房: [['base', '地面找平', 'area'], ['base', '强电布线', 'area'], ['base', '墙砖铺贴', 'wall'], ['base', '地砖铺贴', 'area'], ['main', '抛釉砖 800×800', 'area'], ['main', '整体橱柜', 4], ['main', '烟机灶具', 1], ['main', '集成吊顶', 'area']],
  主卧: [['base', '地面找平', 'area'], ['base', '强电布线', 'area'], ['base', '弱电布线', 'area'], ['base', '墙面腻子', 'wall'], ['base', '乳胶漆', 'wall'], ['main', '实木复合地板', 'area'], ['main', '实木复合门', 1]],
  次卧1: [['base', '地面找平', 'area'], ['base', '强电布线', 'area'], ['base', '墙面腻子', 'wall'], ['base', '乳胶漆', 'wall'], ['main', '实木复合地板', 'area'], ['main', '实木复合门', 1]],
  次卧2: [['base', '地面找平', 'area'], ['base', '强电布线', 'area'], ['base', '墙面腻子', 'wall'], ['base', '乳胶漆', 'wall'], ['main', '实木复合地板', 'area'], ['main', '实木复合门', 1]],
  书房: [['base', '地面找平', 'area'], ['base', '强电布线', 'area'], ['base', '弱电布线', 'area'], ['base', '乳胶漆', 'wall'], ['main', '实木复合地板', 'area'], ['main', '实木复合门', 1]],
  阳台: [['base', '地面找平', 'area'], ['base', '地砖铺贴', 'area'], ['main', '抛釉砖 800×800', 'area']],
  主卫: [['base', '卫生间防水', 'area'], ['base', '墙砖铺贴', 'wall'], ['base', '地砖铺贴', 'area'], ['main', '连体马桶', 1], ['main', '浴室柜', 1], ['main', '淋浴花洒', 1], ['main', '集成吊顶', 'area']],
  次卫: [['base', '卫生间防水', 'area'], ['base', '墙砖铺贴', 'wall'], ['base', '地砖铺贴', 'area'], ['main', '连体马桶', 1], ['main', '浴室柜', 1], ['main', '淋浴花洒', 1]],
}

const ROOMS = [
  ['living', '客厅', 1, 32],
  ['dining', '餐厅', 1, 14],
  ['hall', '走廊', 1, 6],
  ['entry', '玄关', 1, 4],
  ['kitchen', '厨房', 1, 9],
  ['master', '主卧', 1, 18],
  ['bedroom2', '次卧', 2, 25],
  ['kids', '儿童房', 0, 0],
  ['study', '书房', 1, 10],
  ['balcony', '阳台', 1, 8],
  ['bath1', '主卫', 1, 6],
  ['bath2', '次卫', 1, 5],
  ['yard', '庭院', 0, 0],
  ['terrace', '露台', 0, 0],
  ['custom:public', '公共区域', 1, 0],
]

function buildLibraries() {
  const base = BASE_LIB.map(([cat, name, spec, unit, l, m, factor, d], i) => ({
    id: `base-${i + 1}`,
    cat,
    name,
    spec,
    unit,
    l,
    m,
    factor,
    price: baseQuotePrice(l, m, factor),
    d,
  }))
  const main = MAIN_LIB.map(([cat, name, spec, unit, supply, factor, brand, supplierId, remark], i) => ({
    id: `main-${i + 1}`,
    cat,
    name,
    spec,
    unit,
    supply,
    factor,
    price: materialQuotePrice(supply, factor),
    brand,
    supplierId,
    remark,
    env: 'E0',
  }))
  const aux = AUX_LIB.map(([cat, name, spec, unit, supply, factor, brand, supplierId], i) => ({
    id: `aux-${i + 1}`,
    cat,
    name,
    spec,
    unit,
    supply,
    factor,
    price: materialQuotePrice(supply, factor),
    brand,
    supplierId,
    remark: '',
  }))
  return { base, main, aux }
}

function buildQuote(project, libs, { full = true } = {}) {
  const structure = {
    rooms: ROOMS.map(([key, name, count, area]) => ({ key, name, count, area })),
  }
  const spaces = {}
  const index = {
    base: new Map(libs.base.map((b) => [b.name, b])),
    main: new Map(libs.main.map((b) => [b.name, b])),
    aux: new Map(libs.aux.map((b) => [b.name, b])),
  }
  let seq = 1
  for (const [spaceName, rows] of Object.entries(PLAN)) {
    const area = num(ROOMS.find((r) => r[1] === spaceName || `${r[1]}1` === spaceName)?.[3]) || 0
    const items = []
    for (const [type, name, qtySpec] of rows) {
      const lib = index[type].get(name)
      if (!lib) continue
      let qty = 0
      if (typeof qtySpec === 'number') qty = qtySpec
      else if (qtySpec === 'area') qty = area
      else if (qtySpec === 'wall') qty = round2(area * 2.6)
      else if (qtySpec === 'bags') qty = Math.max(1, Math.ceil(area / 12))
      if (!full && seq % 3 === 0) {
        seq += 1
        continue
      }
      items.push({
        id: `it-${project.id}-${seq}`,
        type,
        cat: lib.cat,
        name: lib.name,
        spec: lib.spec || '',
        unit: lib.unit || '',
        qty,
        price: lib.price,
        l: type === 'base' ? lib.l : 0,
        m: type === 'base' ? lib.m : lib.supply,
        d: lib.d || '',
        brand: lib.brand || '',
        refId: lib.id,
        supplierId: lib.supplierId || '',
      })
      seq += 1
    }
    spaces[spaceName] = { area, items }
  }
  return {
    meta: {
      quoteNo: `QT-${project.code.slice(-3)}-01`,
      quoteDate: '2026-10-14',
      title: '全案报价单',
      buildArea: project.size,
      projectName: project.name,
      address: project.address,
      owner: project.owner,
      designer: '林设计',
      remark: '含基础工程、主材与安装，不含软装与家电。',
    },
    rates: { design: 0.05, mgmt: 0.08, tax: 0.03, discount: 0 },
    structure,
    spaces,
    arrange: 'space',
    notes: [
      '本报价按实际工程量结算，增减项以现场签证为准。',
      '主材品牌与型号如遇停产或缺货，双方协商同档次替换。',
      '报价有效期 30 天，逾期需重新核算。',
    ],
    template: 'A',
  }
}

function buildSite() {
  const site = defaultSiteChecklist('2026-10-15')
  const doneStages = ['design', 'dismantle', 'water']
  for (const stage of site.stages) {
    if (doneStages.includes(stage.key)) stage.tasks.forEach((t) => { t.done = true })
    if (stage.key === 'masonry') {
      stage.tasks[0].done = true
      stage.tasks[0].record = '卫生间两遍防水已完成，闭水试验通过。'
      stage.tasks[0].issues = [
        { id: 'iss-1', title: '主卫门槛石与防水收口需复核', status: '处理中', note: '已通知泥工班组返工', createdAt: '2026-11-02' },
      ]
    }
  }
  site.logs = [
    { id: 'log-1', at: '2026-10-15', text: '开工交底完成，物业手续办理完毕。' },
    { id: 'log-2', at: '2026-10-28', text: '水电验收通过，进入泥瓦阶段。' },
    { id: 'log-3', at: '2026-11-02', text: '主卫防水收口问题已反馈，正在处理。' },
  ]
  return site
}

function buildLedger() {
  return {
    contract: 386000,
    incomes: [
      { id: 'in-1', amount: 115800, payee: '周先生', stage: '开工首期款', account: '微信', date: '2026-10-16', note: '首期 30%', photos: [] },
      { id: 'in-2', amount: 115800, payee: '周先生', stage: '水电进度款', account: '对公', date: '2026-11-20', note: '进度款 30%', photos: [] },
    ],
    expenses: [
      { id: 'ex-1', amount: 42000, payee: '泥瓦班组', stage: '泥瓦工程', cat: '人工费', account: '微信', date: '2026-11-05', note: '泥瓦人工结算', photos: [] },
      { id: 'ex-2', amount: 68000, payee: '华东瓷砖供应链', stage: '泥瓦工程', cat: '材料费', account: '对公', date: '2026-11-08', note: '瓷砖与辅材首批', photos: [] },
      { id: 'ex-3', amount: 5200, payee: '设备租赁', stage: '拆除工程', cat: '设备费', account: '支付宝', date: '2026-10-20', note: '切割机与运输车', photos: [] },
      { id: 'ex-4', amount: 12000, payee: '项目部', stage: '全周期', cat: '管理费', account: '现金', date: '2026-11-25', note: '现场管理与监理', photos: [] },
    ],
  }
}

export function seed() {
  const libs = buildLibraries()
  const tenant = store.put('tenants', {
    name: '示例装饰设计（演示）',
    plan: 'team',
    seats: 5,
    projectQuota: 50,
    supplierQuota: 100,
    planExpiresAt: new Date(Date.now() + 365 * 86400000).toISOString(),
    status: 'active',
    note: '演示租户，可随时停用',
  })

  const owner = store.put('users', {
    tenantId: tenant.id,
    username: 'demo',
    displayName: '演示主账号',
    email: 'demo@example.com',
    passwordHash: hashPassword('demo123456'),
    role: 'owner',
    perms: fullPerms(),
    viewAllProjects: true,
    projectIds: [],
    status: 'active',
  })

  const memberPerms = emptyPerms()
  memberPerms.quote = 'ro'
  memberPerms.sitemanage = 'ro'
  memberPerms.site = 'ro'
  store.put('users', {
    tenantId: tenant.id,
    username: 'demo2',
    displayName: '演示成员（只读）',
    passwordHash: hashPassword('demo123456'),
    role: 'member',
    perms: memberPerms,
    viewAllProjects: true,
    projectIds: [],
    status: 'active',
  })

  writeModule(tenant.id, 'base', '', libs.base)
  writeModule(tenant.id, 'main', '', libs.main)
  writeModule(tenant.id, 'aux', '', libs.aux)
  writeModule(tenant.id, 'supplier', '', SUPPLIERS)
  writeModule(tenant.id, 'qstyle', '', defaultTemplate())
  writeSetting('', 'sysdefaults:base', libs.base)
  writeSetting('', 'sysdefaults:main', libs.main)
  writeSetting('', 'sysdefaults:aux', libs.aux)
  writeSetting('', 'sysdefaults:supplier', SUPPLIERS)

  const projects = [
    { code: 'PRJ-20261012-001', name: '万科城市花园 128㎡ 全案', address: '苏州市工业园区星湖街 128 号', size: 128, owner: '周先生', phone: '13900000001', status: '已开工', operator: '演示主账号', delivery: '2027-01-20', time: '2026-10-12' },
    { code: 'PRJ-20261103-002', name: '保利香槟国际 89㎡ 精装', address: '苏州市高新区塔园路 66 号', size: 89, owner: '李女士', phone: '13900000002', status: '待合作', operator: '演示主账号', delivery: '2027-03-30', time: '2026-11-03' },
    { code: 'PRJ-20261128-003', name: '仁恒公园世纪 156㎡ 毛坯', address: '苏州市姑苏区干将西路 288 号', size: 156, owner: '王先生', phone: '13900000003', status: '未施工', operator: '演示主账号', delivery: '2027-06-15', time: '2026-11-28' },
  ].map((p) => store.put('projects', { ...p, tenantId: tenant.id, createdBy: owner.id, remark: '' }))

  const [p1, p2] = projects
  writeModule(tenant.id, 'base', p1.id, libs.base.map((b) => ({ ...b })))
  writeModule(tenant.id, 'base', p2.id, libs.base.slice(0, 10).map((b) => ({ ...b })))

  const q1 = buildQuote(p1, libs, { full: true })
  store.put('quotes', { id: `${tenant.id}:quote:${p1.id}`, tenantId: tenant.id, projectId: p1.id, data: q1, version: 1 })
  const q2 = buildQuote(p2, libs, { full: false })
  q2.meta.quoteNo = 'QT-002-01'
  q2.meta.buildArea = p2.size
  q2.meta.projectName = p2.name
  q2.meta.address = p2.address
  q2.meta.owner = p2.owner
  store.put('quotes', { id: `${tenant.id}:quote:${p2.id}`, tenantId: tenant.id, projectId: p2.id, data: q2, version: 1 })

  writeModule(tenant.id, 'sitechk', p1.id, buildSite())
  writeModule(tenant.id, 'ledger', p1.id, buildLedger())

  writeSetting(tenant.id, 'company', {
    name: '示例装饰设计有限公司',
    creditCode: '91320500MA1DEMO000',
    address: '苏州市工业园区创意产业园 6 幢',
    phone: '0512-80000000',
    logo: '',
  })

  store.put('codes', {
    kind: 'invite',
    code: 'INV-DEMO-0001',
    tenantId: tenant.id,
    maxUses: 5,
    usedCount: 0,
    usedBy: [],
    expiresAt: new Date(Date.now() + 30 * 86400000).toISOString(),
    status: 'active',
    note: '演示邀请码',
    createdBy: owner.id,
  })
  store.put('codes', {
    kind: 'redeem',
    code: 'RDM-DEMO-0001',
    tenantId: '',
    plan: 'team',
    seats: 5,
    durationDays: 365,
    maxUses: 1,
    usedCount: 0,
    usedBy: [],
    reusable: false,
    expiresAt: new Date(Date.now() + 365 * 86400000).toISOString(),
    status: 'active',
    note: '演示兑换码（团队版 5 席 12 个月）',
    createdBy: owner.id,
  })

  store.put('audit', {
    tenantId: tenant.id,
    userId: owner.id,
    username: owner.username,
    action: 'seed',
    target: tenant.name,
    summary: '初始化演示数据',
    ip: '',
    at: new Date().toISOString(),
  })
  store.flush()
  console.log('[seed] 演示数据已写入')
}

export function seedIfEmpty() {
  if (store.list('users').length || store.list('tenants').length) return false
  seed()
  return true
}
