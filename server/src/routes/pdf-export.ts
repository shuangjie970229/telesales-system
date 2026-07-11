/**
 * 报价单 PDF 导出模块
 *
 * 使用 pdfmake 生成 A4 竖向报价单 PDF，支持中文字符显示。
 *
 * 字体加载策略：
 *   1. 优先使用系统安装的中文字体（Noto Sans CJK SC OTF/TTC、文泉驿等）
 *   2. 若无中文字体，回退到 pdfmake 内置 Roboto 字体（不支持中文，中文显示为方框）
 *
 * pdfmake 版本说明：
 *   0.3.x 导出单例实例（非构造函数），API 与 0.2.x 不同：
 *   - setFonts()        注册字体
 *   - createPdf()       创建文档，返回带 getBuffer() 的对象
 *   - setLocalAccessPolicy() / setUrlAccessPolicy()  控制文件/URL 访问
 */

import fs from 'fs'

// ==================== pdfmake 类型声明 ====================
// pdfmake 0.3.x 无内置 TypeScript 类型定义，以下为最小接口声明

interface FontDescriptor {
  normal: string | string[]
  bold: string | string[]
  italics: string | string[]
  bolditalics: string | string[]
}

interface VirtualFileSystem {
  writeFileSync(filename: string, content: Buffer | string): void
  existsSync(filename: string): boolean
  readFileSync(filename: string): Buffer
}

interface PdfDocument {
  getBuffer(): Promise<Buffer>
}

interface PdfMakeInstance {
  setFonts(fonts: Record<string, FontDescriptor>): void
  setLocalAccessPolicy(cb: (path: string) => boolean): void
  setUrlAccessPolicy(cb: (url: string) => boolean): void
  createPdf(docDefinition: any, options?: any): PdfDocument
  virtualfs: VirtualFileSystem
}

// pdfmake 0.3.x 导出单例实例（非构造函数）
const PdfPrinter = require('pdfmake') as PdfMakeInstance

// ==================== 常量 ====================

/** 西门子蓝主色调 */
const SIEMENS_BLUE = '#009999'
/** 次要文字颜色 */
const TEXT_SECONDARY = '#666666'
/** 浅色边框 */
const BORDER_LIGHT = '#d0d0d0'
/** 斑马纹背景色 */
const ZEBRA_BG = '#f5fafa'

// ==================== 字体初始化 ====================

let fontsInitialized = false
let activeFontName = 'NotoSans'

/**
 * 查找系统中可用的中文字体文件路径。
 * 按优先级依次检测，返回第一个存在的字体对（regular + bold）。
 */
function findChineseFontPaths(): { regular: string | string[]; bold: string | string[] } | null {
  const candidates: Array<{ regular: string | string[]; bold: string | string[] }> = [
    // 1. Noto Sans CJK SC OTF（简体中文独立 OTF 文件，pdfkit 支持最佳）
    {
      regular: '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Regular.otf',
      bold: '/usr/share/fonts/opentype/noto-cjk-otf/NotoSansCJKsc-Bold.otf',
    },
    // 2. Noto Sans CJK TTC（集合字体，尝试指定简体中文字体名）
    {
      regular: ['/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 'NotoSansSC-Regular'],
      bold: ['/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 'NotoSansSC-Bold'],
    },
    // 3. Noto Sans CJK TTC（不指定字体名，使用集合中第一个字体）
    {
      regular: '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
      bold: '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
    },
    // 4. 文泉驿微米黑（文件较小，适合作为兜底）
    {
      regular: '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc',
      bold: '/usr/share/fonts/truetype/wqy/wqy-microhei.ttc',
    },
    // 5. 文泉驿正黑
    {
      regular: '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',
      bold: '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',
    },
  ]

  for (const candidate of candidates) {
    const regPath = Array.isArray(candidate.regular) ? candidate.regular[0] : candidate.regular
    const boldPath = Array.isArray(candidate.bold) ? candidate.bold[0] : candidate.bold
    if (fs.existsSync(regPath) && fs.existsSync(boldPath)) {
      return candidate
    }
  }
  return null
}

/**
 * 初始化 pdfmake 字体（仅执行一次）。
 * 优先加载系统中文字体；若无中文字体则回退到 pdfmake 内置 Roboto。
 */
function initFonts(): void {
  if (fontsInitialized) return

  const fontPaths = findChineseFontPaths()

  if (fontPaths) {
    // 使用中文字体文件路径（pdfkit 直接从文件系统读取，无需 base64 编码）
    PdfPrinter.setFonts({
      NotoSans: {
        normal: fontPaths.regular,
        bold: fontPaths.bold,
        italics: fontPaths.regular,
        bolditalics: fontPaths.bold,
      },
    })
    activeFontName = 'NotoSans'
  } else {
    // 回退：加载 pdfmake 内置 Roboto 字体（不支持中文，中文将显示为方框）
    try {
      const vfs = require('pdfmake/build/vfs_fonts')
      const virtualFs = PdfPrinter.virtualfs
      if (virtualFs && vfs) {
        for (const [filename, base64data] of Object.entries(vfs)) {
          virtualFs.writeFileSync(filename, Buffer.from(base64data as string, 'base64'))
        }
      }
      PdfPrinter.setFonts({
        Roboto: {
          normal: 'Roboto-Regular.ttf',
          bold: 'Roboto-Medium.ttf',
          italics: 'Roboto-Italic.ttf',
          bolditalics: 'Roboto-MediumItalic.ttf',
        },
      })
      activeFontName = 'Roboto'
    } catch {
      activeFontName = 'Roboto'
    }
  }

  // 设置访问策略（抑制控制台警告并控制安全）
  PdfPrinter.setLocalAccessPolicy(() => true)
  PdfPrinter.setUrlAccessPolicy(() => false)

  fontsInitialized = true
}

// ==================== 工具函数 ====================

/**
 * 金额格式化：¥ 加千分位，保留两位小数
 * @example formatCurrency(12345.6) → "¥12,345.60"
 */
function formatCurrency(n: number): string {
  const num = Number(n) || 0
  return '¥' + num.toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

/**
 * 日期格式化：YYYY-MM-DD
 * @example formatDate('2026-07-11T08:00:00.000Z') → "2026-07-11"
 */
function formatDate(d: string): string {
  if (!d) return ''
  const date = new Date(d)
  if (isNaN(date.getTime())) return ''
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * 人民币金额大写转换
 * 将数字金额转换为中文大写金额
 * @example convertToRMB(12345.67) → "壹万贰仟叁佰肆拾伍元陆角柒分"
 * @example convertToRMB(10000)    → "壹万元整"
 * @example convertToRMB(10001)    → "壹万零壹元整"
 * @example convertToRMB(0)        → "零元整"
 */
function convertToRMB(num: number): string {
  if (isNaN(num)) return ''

  const cnNums = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖']
  // 每个位置对应的单位（从右到左：个、拾、佰、仟、万、拾、佰、仟、亿...）
  const cnUnits = ['', '拾', '佰', '仟', '万', '拾', '佰', '仟', '亿', '拾', '佰', '仟', '万亿']
  const bigUnitPositions = new Set([4, 8, 12]) // 万、亿、万亿 的位置

  const isNegative = num < 0
  const absNum = Math.abs(num)

  // 四舍五入到分
  const cents = Math.round(absNum * 100)
  const intPart = Math.floor(cents / 100)
  const jiao = Math.floor((cents % 100) / 10)
  const fen = cents % 10

  if (intPart === 0 && jiao === 0 && fen === 0) {
    return '零元整'
  }

  let result = ''

  // ---- 转换整数部分 ----
  if (intPart === 0) {
    result = '零'
  } else {
    const intStr = intPart.toString()
    const len = intStr.length
    let lastZero = false // 标记是否有未输出的零

    for (let i = 0; i < len; i++) {
      const digit = parseInt(intStr[i], 10)
      const pos = len - 1 - i // 从右往左的位置（0=个位）

      if (digit === 0) {
        lastZero = true
      } else {
        if (lastZero) {
          result += '零'
          lastZero = false
        }
        result += cnNums[digit] + cnUnits[pos]
      }

      // 在万、亿、万亿位置处理大单位
      if (bigUnitPositions.has(pos)) {
        // 检查当前 4 位组中是否有非零数字
        const groupStart = Math.max(0, i - 3)
        let groupHasNonZero = false
        for (let j = groupStart; j <= i; j++) {
          if (intStr[j] !== '0') {
            groupHasNonZero = true
            break
          }
        }
        if (groupHasNonZero) {
          // 当前位为零但本组有非零位，需要补上大单位（万/亿/万亿）
          if (digit === 0) {
            result += cnUnits[pos]
          }
          lastZero = false
        }
      }
    }
  }

  result += '元'

  // ---- 转换小数部分 ----
  if (jiao === 0 && fen === 0) {
    result += '整'
  } else {
    // 角为零但分非零时，需要补"零"（如 0.05 → 零元零伍分；10005.05 → 壹万零伍元零伍分）
    if (jiao === 0 && fen > 0) {
      result += '零'
    }
    if (jiao > 0) {
      result += cnNums[jiao] + '角'
    }
    if (fen > 0) {
      result += cnNums[fen] + '分'
    }
  }

  return (isNegative ? '负' : '') + result
}

// ==================== PDF 内容构建辅助函数 ====================

/**
 * 构建信息行（标签 + 值），用于客户信息和报价信息区
 */
function infoRow(label: string, value: string): any {
  return {
    columns: [
      { text: label + '：', fontSize: 9, color: TEXT_SECONDARY, width: 65 },
      { text: value, fontSize: 9, color: '#333333' },
    ],
    margin: [0, 2, 0, 2],
  }
}

/**
 * 构建产品明细表格
 * 列：序号 | 产品型号/名称 | 数量 | 零售价 | 成交价 | 小计
 */
function buildProductTable(items: any[]): any {
  const body: any[] = [
    // 表头行
    [
      { text: '序号', bold: true, fontSize: 9, color: '#ffffff', alignment: 'center' },
      { text: '产品型号 / 名称', bold: true, fontSize: 9, color: '#ffffff', alignment: 'center' },
      { text: '数量', bold: true, fontSize: 9, color: '#ffffff', alignment: 'center' },
      { text: '零售价', bold: true, fontSize: 9, color: '#ffffff', alignment: 'center' },
      { text: '成交价', bold: true, fontSize: 9, color: '#ffffff', alignment: 'center' },
      { text: '小计', bold: true, fontSize: 9, color: '#ffffff', alignment: 'center' },
    ],
  ]

  if (!items || items.length === 0) {
    body.push([
      { text: '（暂无产品明细）', colSpan: 6, alignment: 'center', fontSize: 9, color: TEXT_SECONDARY },
      '', '', '', '', '',
    ])
  } else {
    items.forEach((item, idx) => {
      const listPrice = Number(item.listPrice) || 0
      const dealPrice = Number(item.dealPrice) || 0
      const quantity = Number(item.quantity) || 1
      const subtotal = Number(item.subtotal) || (dealPrice * quantity)

      // 组装产品型号/名称（多行显示）
      const modelText = item.productModel || ''
      const nameText = item.productName || ''
      let productText = modelText
      if (nameText) {
        productText = modelText ? modelText + '\n' + nameText : nameText
      }
      if (item.category) {
        productText += (productText ? '\n' : '') + '[' + item.category + ']'
      }

      body.push([
        { text: String(idx + 1), alignment: 'center', fontSize: 9 },
        { text: productText, fontSize: 9 },
        { text: String(quantity), alignment: 'center', fontSize: 9 },
        { text: formatCurrency(listPrice), alignment: 'right', fontSize: 9 },
        { text: formatCurrency(dealPrice), alignment: 'right', fontSize: 9 },
        { text: formatCurrency(subtotal), alignment: 'right', fontSize: 9, bold: true },
      ])
    })
  }

  return {
    table: {
      headerRows: 1,
      widths: [35, '*', 40, 75, 75, 80],
      body,
    },
    layout: {
      // 水平线：表头下方加粗蓝线，数据行间细灰线，顶部和底部无边线
      hLineWidth: (i: number, node: any) => {
        if (i === 0 || i === node.table.body.length) return 0
        if (i === 1) return 1.5
        return 0.5
      },
      hLineColor: (i: number) => (i === 1 ? SIEMENS_BLUE : BORDER_LIGHT),
      vLineWidth: () => 0.5,
      vLineColor: () => BORDER_LIGHT,
      // 表头蓝色背景，数据行斑马纹
      fillColor: (i: number) => {
        if (i === 0) return SIEMENS_BLUE
        return i % 2 === 0 ? ZEBRA_BG : null
      },
      paddingLeft: () => 6,
      paddingRight: () => 6,
      paddingTop: () => 5,
      paddingBottom: () => 5,
    },
  }
}

/**
 * 构建价格汇总区域
 * 包含：零售价合计、优惠、成交价合计、国补、最终成交价
 */
function buildPriceSummary(data: {
  totalListPrice: number
  totalDealPrice: number
  discount: number
  subsidyRate: number
  subsidyAmount: number
  finalPrice: number
}): any {
  const body: any[][] = []

  body.push([
    { text: '零售价合计', alignment: 'right', fontSize: 10, color: TEXT_SECONDARY },
    { text: formatCurrency(data.totalListPrice), alignment: 'right', fontSize: 10 },
  ])

  if (data.discount > 0) {
    body.push([
      { text: '优惠金额', alignment: 'right', fontSize: 10, color: TEXT_SECONDARY },
      { text: '-' + formatCurrency(data.discount), alignment: 'right', fontSize: 10, color: '#dc2626' },
    ])
  }

  body.push([
    { text: '成交价合计', alignment: 'right', fontSize: 10, color: TEXT_SECONDARY },
    { text: formatCurrency(data.totalDealPrice), alignment: 'right', fontSize: 10 },
  ])

  if (data.subsidyAmount > 0) {
    const label = data.subsidyRate > 0
      ? '国补（' + data.subsidyRate + '%）'
      : '国补'
    body.push([
      { text: label, alignment: 'right', fontSize: 10, color: TEXT_SECONDARY },
      { text: '-' + formatCurrency(data.subsidyAmount), alignment: 'right', fontSize: 10, color: '#16a34a' },
    ])
  }

  // 最终成交价（突出显示，上方加蓝色分隔线）
  body.push([
    { text: '最终成交价', alignment: 'right', fontSize: 12, bold: true, color: SIEMENS_BLUE },
    { text: formatCurrency(data.finalPrice), alignment: 'right', fontSize: 14, bold: true, color: SIEMENS_BLUE },
  ])

  return {
    table: {
      widths: ['*', 120],
      body,
    },
    layout: {
      // 仅在最终成交价行上方显示蓝色粗线
      hLineWidth: (i: number, node: any) => {
        if (i === node.table.body.length - 1) return 1.5
        return 0
      },
      hLineColor: () => SIEMENS_BLUE,
      vLineWidth: () => 0,
      paddingLeft: () => 4,
      paddingRight: () => 4,
      paddingTop: () => 3,
      paddingBottom: () => 3,
    },
    margin: [0, 10, 0, 5],
  }
}

// ==================== 主函数 ====================

/**
 * 生成报价单 PDF
 *
 * @param quotation 报价单数据（QuotationData 结构）
 * @param storeInfo 门店信息（StoreInfo 结构）
 * @returns PDF Buffer
 *
 * @example
 * const pdfBuffer = await generateQuotationPDF(quotation, storeInfo)
 * res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="quotation.pdf"' })
 * res.send(pdfBuffer)
 */
export async function generateQuotationPDF(quotation: any, storeInfo: any): Promise<Buffer> {
  // 初始化字体（仅首次调用时执行）
  initFonts()

  // 数据预处理（安全取值，防止 undefined/null 导致异常）
  const q = quotation || {}
  const store = storeInfo || {}
  const items: any[] = q.items || []

  const totalListPrice = Number(q.totalListPrice) || 0
  const totalDealPrice = Number(q.totalDealPrice) || 0
  const discount = Number(q.discount) || 0
  const subsidyRate = Number(q.subsidyRate) || 0
  const subsidyAmount = Number(q.subsidyAmount) || 0
  const finalPrice = Number(q.finalPrice) || totalDealPrice
  const validDays = Number(q.validDays) || 30

  const createdDate = formatDate(q.createdAt)

  // 计算有效期截止日期
  let validUntilDate = ''
  if (q.createdAt) {
    const d = new Date(q.createdAt)
    if (!isNaN(d.getTime())) {
      d.setDate(d.getDate() + validDays)
      validUntilDate = formatDate(d.toISOString())
    }
  }

  // 构建 PDF 文档定义
  const docDefinition: any = {
    pageSize: 'A4',
    pageOrientation: 'portrait',
    pageMargins: [40, 50, 40, 50],
    defaultStyle: {
      font: activeFontName,
      fontSize: 10,
      color: '#333333',
      lineHeight: 1.35,
    },
    content: [
      // ===== 1. 顶部区域：品牌名 + 门店 + 报价单号 + 日期 =====
      {
        table: {
          widths: ['*', '*'],
          body: [[
            {
              stack: [
                { text: 'SIEMENS', fontSize: 24, bold: true, color: SIEMENS_BLUE, characterSpacing: 1 },
                { text: '西门子家电', fontSize: 11, color: TEXT_SECONDARY, margin: [0, 3, 0, 0] },
                { text: store.name || '西门子家电体验店', fontSize: 10, color: TEXT_SECONDARY, margin: [0, 2, 0, 0] },
              ],
            },
            {
              stack: [
                { text: '报价单', fontSize: 20, bold: true, color: SIEMENS_BLUE, alignment: 'right' },
                { text: '编号：' + (q.quotationNo || ''), fontSize: 10, alignment: 'right', margin: [0, 5, 0, 0] },
                { text: '日期：' + createdDate, fontSize: 10, alignment: 'right', margin: [0, 2, 0, 0] },
              ],
            },
          ]],
        },
        layout: 'noBorders',
        margin: [0, 0, 0, 4],
      },
      // 蓝色分隔线
      {
        canvas: [{
          type: 'line',
          x1: 0, y1: 0, x2: 515, y2: 0,
          lineWidth: 2,
          lineColor: SIEMENS_BLUE,
        }],
        margin: [0, 0, 0, 15],
      },

      // ===== 2 & 3. 客户信息 + 报价信息（左右两栏）=====
      {
        table: {
          widths: ['*', '*'],
          body: [[
            // 客户信息
            {
              stack: [
                { text: '客户信息', fontSize: 11, bold: true, color: SIEMENS_BLUE, margin: [0, 0, 0, 6] },
                infoRow('客户姓名', q.customerName || '-'),
                infoRow('联系电话', q.customerPhone || '-'),
                infoRow('客户地址', q.customerAddress || '-'),
              ],
            },
            // 报价信息
            {
              stack: [
                { text: '报价信息', fontSize: 11, bold: true, color: SIEMENS_BLUE, margin: [0, 0, 0, 6] },
                infoRow('报价日期', createdDate || '-'),
                infoRow('有效期至', validUntilDate || '-'),
                infoRow('专属导购', q.guideName || '-'),
                ...(store.phone ? [infoRow('门店电话', store.phone)] : []),
                ...(store.address ? [infoRow('门店地址', store.address)] : []),
              ],
            },
          ]],
        },
        layout: 'noBorders',
        margin: [0, 0, 0, 15],
      },

      // ===== 4. 产品明细表格 =====
      { text: '产品明细', fontSize: 11, bold: true, color: SIEMENS_BLUE, margin: [0, 0, 0, 8] },
      buildProductTable(items),

      // ===== 5. 价格汇总 =====
      buildPriceSummary({ totalListPrice, totalDealPrice, discount, subsidyRate, subsidyAmount, finalPrice }),

      // ===== 6. 金额大写 =====
      {
        text: '金额大写（人民币）：' + convertToRMB(finalPrice),
        fontSize: 10,
        bold: true,
        color: '#333333',
        margin: [0, 5, 0, 15],
      },

      // ===== 7. 备注区 =====
      ...(q.remark ? [
        { text: '备注', fontSize: 11, bold: true, color: SIEMENS_BLUE, margin: [0, 0, 0, 5] },
        {
          text: q.remark,
          fontSize: 9,
          color: TEXT_SECONDARY,
          margin: [0, 0, 0, 15],
        },
      ] : []),

      // ===== 8. 签字区：客户签字 + 导购签字 =====
      {
        table: {
          widths: ['*', '*'],
          body: [[
            {
              stack: [
                { text: '', margin: [0, 15, 0, 0] },
                { text: '客户签字：', fontSize: 10 },
                { text: '日期：      年    月    日', fontSize: 9, color: TEXT_SECONDARY, margin: [0, 8, 0, 0] },
              ],
            },
            {
              stack: [
                { text: '', margin: [0, 15, 0, 0] },
                { text: '导购签字：', fontSize: 10 },
                { text: '日期：      年    月    日', fontSize: 9, color: TEXT_SECONDARY, margin: [0, 8, 0, 0] },
              ],
            },
          ]],
        },
        layout: 'noBorders',
        margin: [0, 10, 0, 0],
      },

      // ===== 9. 底部 =====
      {
        canvas: [{
          type: 'line',
          x1: 0, y1: 0, x2: 515, y2: 0,
          lineWidth: 0.5,
          lineColor: BORDER_LIGHT,
        }],
        margin: [0, 15, 0, 5],
      },
      {
        text: '本报价单由系统自动生成',
        alignment: 'center',
        fontSize: 8,
        color: '#999999',
      },
    ],
  }

  // 创建 PDF 并返回 Buffer
  const doc = PdfPrinter.createPdf(docDefinition)
  return doc.getBuffer()
}
