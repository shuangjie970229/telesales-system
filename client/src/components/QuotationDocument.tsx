import * as React from 'react'
import { FileText, MapPin, Store, User } from 'lucide-react'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import type { IQuotation, IQuotationItem } from '@/lib/types'
import { QUOTATION_STATUS_LABELS } from '@/lib/types'

// 人民币大写转换
function convertToRMB(num: number): string {
  if (num === 0) return '零元整'
  const fractions = ['角', '分']
  const digits = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖']
  const units = [
    ['元', '万', '亿'],
    ['', '拾', '佰', '仟'],
  ]
  const head = num < 0 ? '欠' : ''
  num = Math.abs(num)
  let s = ''
  for (let i = 0; i < fractions.length; i++) {
    s += (digits[Math.floor(num * 10 * Math.pow(10, i)) % 10] + fractions[i]).replace(/零./, '')
  }
  s = s || '整'
  num = Math.floor(num)
  for (let i = 0; i < units[0].length && num > 0; i++) {
    let p = ''
    for (let j = 0; j < units[1].length && num > 0; j++) {
      p = digits[num % 10] + units[1][j] + p
      num = Math.floor(num / 10)
    }
    s = p.replace(/(零.)*零$/, '').replace(/^$/, '零') + units[0][i] + s
  }
  return head + s.replace(/(零.)*零元/, '元').replace(/(零.)+/g, '零').replace(/^整$/, '零元整')
}

export type TemplateStyle = 'minimal' | 'business' | 'premium' | 'warm_white' | 'classic_brown' | 'black_gold'

export const TEMPLATE_OPTIONS: { value: TemplateStyle; label: string; desc: string; tier: string; color: string }[] = [
  { value: 'minimal', label: '极简风', desc: '简洁留白，突出产品', tier: 'basic', color: '#f8fafc' },
  { value: 'business', label: '商务风', desc: '经典稳重，信息完整', tier: 'basic', color: '#009999' },
  { value: 'premium', label: '高端风', desc: '深色质感，尊贵体验', tier: 'basic', color: '#1a1a2e' },
  { value: 'warm_white', label: '暖白轻奢', desc: '奶油色调，优雅留白', tier: 'vip', color: '#fdf6ec' },
  { value: 'classic_brown', label: '经典棕调', desc: '深棕渐变，复古质感', tier: 'vip', color: '#5d4037' },
  { value: 'black_gold', label: '黑金VIP', desc: '纯黑金线，极致奢华', tier: 'black_gold', color: '#0d0d0d' },
]

interface QuotationDocumentProps {
  data: IQuotation
  storeInfo?: { name: string; address: string; phone?: string | null } | null
  template?: TemplateStyle
  innerRef?: React.Ref<HTMLDivElement>
  /** 前端可用于过滤可选模板的列表 */
  availableTemplates?: string[]
}

// ============ 极简风模板 ============
function MinimalTemplate({ data, storeInfo }: { data: IQuotation; storeInfo?: any }) {
  const items = data.items || []
  const SERIF = "'Georgia', 'Cambria', 'Times New Roman', serif"
  const SANS = '-apple-system, "Segoe UI", "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif'
  return (
    <div style={{ width: '794px', minHeight: '1123px', background: '#ffffff', padding: '72px 64px', boxSizing: 'border-box', fontFamily: SANS, color: '#1a1a1a' }}>
      {/* 头部 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingBottom: '22px', borderBottom: '1px solid #1a1a1a' }}>
        <div>
          <p style={{ fontSize: '12px', fontWeight: 700, color: '#009999', fontFamily: 'Arial, "Helvetica Neue", sans-serif', margin: '0 0 16px 0', letterSpacing: '0.2em', lineHeight: 1 }}>SIEMENS</p>
          <h1 style={{ fontSize: '34px', fontWeight: 400, color: '#1a1a1a', fontFamily: SERIF, margin: 0, lineHeight: 1.1, letterSpacing: '-0.01em' }}>
            {storeInfo?.name || '产品报价单'}
          </h1>
        </div>
        <div style={{ textAlign: 'right' }}>
          <p style={{ fontSize: '10px', color: '#b0b0b0', letterSpacing: '0.32em', textTransform: 'uppercase', margin: 0, fontWeight: 500 }}>Quotation</p>
          <p style={{ fontSize: '13px', fontWeight: 500, color: '#1a1a1a', marginTop: '8px', fontFamily: 'monospace', letterSpacing: '0.04em' }}>{data.quotationNo}</p>
        </div>
      </div>

      {/* 客户信息 */}
      <div style={{ display: 'flex', gap: '48px', marginTop: '32px', paddingBottom: '28px' }}>
        <div style={{ flex: 1 }}>
          <p style={{ fontSize: '10px', color: '#b0b0b0', margin: '0 0 10px 0', textTransform: 'uppercase', letterSpacing: '0.18em', fontWeight: 500 }}>客户</p>
          <p style={{ fontSize: '16px', fontWeight: 500, color: '#1a1a1a', margin: 0 }}>{data.customerName || '-'}</p>
          {data.customerPhone && (
            <p style={{ fontSize: '13px', color: '#6b6b6b', marginTop: '6px', fontFamily: 'monospace' }}>{data.customerPhone}</p>
          )}
          {data.customerAddress && (
            <p style={{ fontSize: '12px', color: '#8c8c8c', marginTop: '6px', lineHeight: 1.6 }}>{data.customerAddress}</p>
          )}
        </div>
        <div style={{ flex: 1 }}>
          <p style={{ fontSize: '10px', color: '#b0b0b0', margin: '0 0 10px 0', textTransform: 'uppercase', letterSpacing: '0.18em', fontWeight: 500 }}>报价信息</p>
          <div style={{ display: 'flex', marginBottom: '6px' }}>
            <span style={{ fontSize: '13px', color: '#8c8c8c', width: '56px', flexShrink: 0 }}>日期</span>
            <span style={{ fontSize: '13px', color: '#1a1a1a' }}>{formatDate(data.createdAt)}</span>
          </div>
          <div style={{ display: 'flex', marginBottom: '6px' }}>
            <span style={{ fontSize: '13px', color: '#8c8c8c', width: '56px', flexShrink: 0 }}>有效期</span>
            <span style={{ fontSize: '13px', color: '#1a1a1a' }}>{data.validDays || 7} 天</span>
          </div>
          <div style={{ display: 'flex' }}>
            <span style={{ fontSize: '13px', color: '#8c8c8c', width: '56px', flexShrink: 0 }}>导购</span>
            <span style={{ fontSize: '13px', color: '#1a1a1a' }}>{data.guideName || '-'}</span>
          </div>
        </div>
      </div>

      {/* 产品明细 */}
      <div style={{ marginTop: '12px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <colgroup>
            <col style={{ width: '36px' }} />
            <col style={{ width: 'auto' }} />
            <col style={{ width: '52px' }} />
            <col style={{ width: '92px' }} />
            <col style={{ width: '92px' }} />
            <col style={{ width: '104px' }} />
          </colgroup>
          <thead>
            <tr style={{ borderBottom: '1px solid #1a1a1a' }}>
              <th style={{ padding: '0 4px 12px 4px', fontSize: '10px', color: '#b0b0b0', fontWeight: 500, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '0.1em' }}>#</th>
              <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: '#b0b0b0', fontWeight: 500, textAlign: 'left', textTransform: 'uppercase', letterSpacing: '0.1em' }}>产品</th>
              <th style={{ padding: '0 4px 12px 4px', fontSize: '10px', color: '#b0b0b0', fontWeight: 500, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '0.1em' }}>数量</th>
              <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: '#b0b0b0', fontWeight: 500, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.1em' }}>零售价</th>
              <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: '#b0b0b0', fontWeight: 500, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.1em' }}>成交价</th>
              <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: '#b0b0b0', fontWeight: 500, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.1em' }}>小计</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => (
              <tr key={item.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                <td style={{ padding: '16px 4px', fontSize: '12px', color: '#c4c4c4', textAlign: 'center', verticalAlign: 'middle', fontFamily: SERIF }}>{idx + 1}</td>
                <td style={{ padding: '16px 8px', verticalAlign: 'middle' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    {item.productImage && (
                      <img src={item.productImage} alt={item.productModel} crossOrigin="anonymous" style={{ width: '40px', height: '40px', borderRadius: '2px', objectFit: 'cover', flexShrink: 0 }} />
                    )}
                    <div>
                      <p style={{ fontSize: '14px', fontWeight: 500, color: '#1a1a1a', margin: 0, lineHeight: 1.3 }}>{item.productModel}</p>
                      {item.productName && item.productName !== item.productModel && (
                        <p style={{ fontSize: '11px', color: '#b0b0b0', margin: '3px 0 0 0' }}>{item.productName}</p>
                      )}
                    </div>
                  </div>
                </td>
                <td style={{ padding: '16px 4px', fontSize: '14px', color: '#1a1a1a', textAlign: 'center', fontFamily: 'monospace', verticalAlign: 'middle' }}>{item.quantity}</td>
                <td style={{ padding: '16px 8px', fontSize: '12px', color: '#8c8c8c', textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.listPrice)}</td>
                <td style={{ padding: '16px 8px', fontSize: '14px', color: '#1a1a1a', textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.dealPrice)}</td>
                <td style={{ padding: '16px 8px', fontSize: '14px', fontWeight: 600, color: '#1a1a1a', textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.subtotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 价格汇总 */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '32px' }}>
        <div style={{ width: '320px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #f0f0f0' }}>
            <span style={{ color: '#8c8c8c' }}>零售价合计</span>
            <span style={{ fontFamily: 'monospace', color: '#8c8c8c' }}>{formatCurrency(data.totalListPrice)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #f0f0f0' }}>
            <span style={{ color: '#1a1a1a' }}>成交价合计</span>
            <span style={{ fontFamily: 'monospace', color: '#1a1a1a', fontWeight: 500 }}>{formatCurrency(data.totalDealPrice)}</span>
          </div>
          {data.discount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #f0f0f0' }}>
              <span style={{ color: '#8c8c8c' }}>优惠</span>
              <span style={{ fontFamily: 'monospace', color: '#9c9c9c' }}>-{formatCurrency(data.discount)}</span>
            </div>
          )}
          {data.subsidyAmount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #f0f0f0' }}>
              <span style={{ color: '#8c8c8c' }}>国补{data.subsidyRate > 0 ? `(${data.subsidyRate}%)` : ''}</span>
              <span style={{ fontFamily: 'monospace', color: '#9c9c9c' }}>-{formatCurrency(data.subsidyAmount)}</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '16px 0 2px 0' }}>
            <span style={{ fontSize: '12px', fontWeight: 500, color: '#1a1a1a', textTransform: 'uppercase', letterSpacing: '0.18em' }}>合计</span>
            <span style={{ fontSize: '28px', fontWeight: 400, color: '#1a1a1a', fontFamily: SERIF }}>{formatCurrency(data.finalPrice)}</span>
          </div>
          <p style={{ fontSize: '11px', color: '#b0b0b0', textAlign: 'right', margin: '4px 0 0 0' }}>{convertToRMB(data.finalPrice)}</p>
        </div>
      </div>

      {/* 备注 */}
      {data.remark && (
        <div style={{ marginTop: '32px', paddingTop: '20px', borderTop: '1px solid #f0f0f0' }}>
          <p style={{ fontSize: '10px', color: '#b0b0b0', margin: '0 0 8px 0', textTransform: 'uppercase', letterSpacing: '0.18em' }}>备注</p>
          <p style={{ fontSize: '13px', color: '#6b6b6b', margin: 0, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{data.remark}</p>
        </div>
      )}

      {/* 签字区 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '56px', paddingTop: '24px', borderTop: '1px solid #ececec' }}>
        <div>
          <p style={{ fontSize: '10px', color: '#b0b0b0', margin: '0 0 6px 0', textTransform: 'uppercase', letterSpacing: '0.18em' }}>导购</p>
          <p style={{ fontSize: '14px', fontWeight: 500, color: '#1a1a1a', margin: 0 }}>{data.guideName || '-'}</p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <p style={{ fontSize: '10px', color: '#b0b0b0', margin: '0 0 6px 0', textTransform: 'uppercase', letterSpacing: '0.18em' }}>客户签字</p>
          <div style={{ width: '140px', borderBottom: '1px solid #1a1a1a', height: '22px' }} />
        </div>
      </div>

      <p style={{ textAlign: 'center', fontSize: '10px', color: '#d0d0d0', marginTop: '40px', letterSpacing: '0.2em' }}>
        本报价单由系统自动生成 · 最终解释权归{storeInfo?.name || '门店'}所有
      </p>
    </div>
  )
}

// ============ 商务风模板 ============
function BusinessTemplate({ data, storeInfo }: { data: IQuotation; storeInfo?: any }) {
  const items = data.items || []
  const SERIF = "'Georgia', 'Cambria', 'Times New Roman', serif"
  const SANS = '-apple-system, "Segoe UI", "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif'
  return (
    <div style={{ width: '794px', minHeight: '1123px', background: '#ffffff', fontFamily: SANS, color: '#1a2744' }}>
      <div style={{ padding: '56px 56px 0 56px' }}>
        {/* 头部 */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingBottom: '20px', borderBottom: '2px solid #1a2744' }}>
          <div>
            <p style={{ fontSize: '13px', fontWeight: 700, color: '#009999', fontFamily: 'Arial, "Helvetica Neue", sans-serif', margin: '0 0 12px 0', letterSpacing: '0.18em', lineHeight: 1 }}>SIEMENS</p>
            <h1 style={{ fontSize: '28px', fontWeight: 600, color: '#1a2744', fontFamily: SERIF, margin: 0, lineHeight: 1.2 }}>{storeInfo?.name || '产品报价单'}</h1>
            {storeInfo?.address && <p style={{ fontSize: '12px', color: '#7a8599', margin: '8px 0 0 0' }}>{storeInfo.address}</p>}
            {storeInfo?.phone && <p style={{ fontSize: '12px', color: '#7a8599', margin: '3px 0 0 0' }}>{storeInfo.phone}</p>}
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontSize: '10px', color: '#9aa3b5', letterSpacing: '0.28em', textTransform: 'uppercase', margin: 0, fontWeight: 500 }}>Quotation</p>
            <p style={{ fontSize: '15px', fontWeight: 600, color: '#1a2744', marginTop: '8px', fontFamily: 'monospace' }}>{data.quotationNo}</p>
            <p style={{ fontSize: '12px', color: '#7a8599', marginTop: '6px' }}>{formatDate(data.createdAt)}</p>
          </div>
        </div>
      </div>

      <div style={{ padding: '32px 56px' }}>
        {/* 信息区 */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '40px', paddingBottom: '28px', borderBottom: '1px solid #ececec' }}>
          <div>
            <p style={{ fontSize: '10px', fontWeight: 600, color: '#1a2744', margin: '0 0 14px 0', textTransform: 'uppercase', letterSpacing: '0.18em' }}>客户信息</p>
            <div style={{ display: 'flex', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: '#9aa3b5', width: '56px', flexShrink: 0 }}>姓名</span>
              <span style={{ fontSize: '14px', fontWeight: 500, color: '#1a2744' }}>{data.customerName || '-'}</span>
            </div>
            <div style={{ display: 'flex', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: '#9aa3b5', width: '56px', flexShrink: 0 }}>电话</span>
              <span style={{ fontSize: '14px', fontWeight: 500, color: '#1a2744', fontFamily: 'monospace' }}>{data.customerPhone || '-'}</span>
            </div>
            {data.customerAddress && (
              <div style={{ display: 'flex' }}>
                <span style={{ fontSize: '12px', color: '#9aa3b5', width: '56px', flexShrink: 0 }}>地址</span>
                <span style={{ fontSize: '13px', color: '#5a6478', flex: 1, lineHeight: 1.5 }}>{data.customerAddress}</span>
              </div>
            )}
          </div>
          <div>
            <p style={{ fontSize: '10px', fontWeight: 600, color: '#1a2744', margin: '0 0 14px 0', textTransform: 'uppercase', letterSpacing: '0.18em' }}>报价信息</p>
            <div style={{ display: 'flex', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: '#9aa3b5', width: '56px', flexShrink: 0 }}>日期</span>
              <span style={{ fontSize: '14px', fontWeight: 500, color: '#1a2744' }}>{formatDate(data.createdAt)}</span>
            </div>
            <div style={{ display: 'flex', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: '#9aa3b5', width: '56px', flexShrink: 0 }}>有效期</span>
              <span style={{ fontSize: '14px', fontWeight: 500, color: '#1a2744' }}>{data.validDays || 7} 天</span>
            </div>
            <div style={{ display: 'flex' }}>
              <span style={{ fontSize: '12px', color: '#9aa3b5', width: '56px', flexShrink: 0 }}>导购</span>
              <span style={{ fontSize: '14px', fontWeight: 500, color: '#1a2744' }}>{data.guideName || '-'}</span>
            </div>
          </div>
        </div>

        {/* 产品明细 */}
        <div style={{ marginTop: '28px' }}>
          <p style={{ fontSize: '10px', fontWeight: 600, color: '#1a2744', margin: '0 0 16px 0', textTransform: 'uppercase', letterSpacing: '0.18em' }}>产品明细 / Items</p>
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: '36px' }} />
              <col style={{ width: 'auto' }} />
              <col style={{ width: '80px' }} />
              <col style={{ width: '50px' }} />
              <col style={{ width: '90px' }} />
              <col style={{ width: '90px' }} />
              <col style={{ width: '100px' }} />
            </colgroup>
            <thead>
              <tr style={{ borderBottom: '1px solid #1a2744' }}>
                <th style={{ padding: '0 4px 10px 4px', fontSize: '10px', color: '#7a8599', fontWeight: 600, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '0.08em' }}>#</th>
                <th style={{ padding: '0 8px 10px 8px', fontSize: '10px', color: '#7a8599', fontWeight: 600, textAlign: 'left', textTransform: 'uppercase', letterSpacing: '0.08em' }}>产品</th>
                <th style={{ padding: '0 8px 10px 8px', fontSize: '10px', color: '#7a8599', fontWeight: 600, textAlign: 'left', textTransform: 'uppercase', letterSpacing: '0.08em' }}>分类</th>
                <th style={{ padding: '0 4px 10px 4px', fontSize: '10px', color: '#7a8599', fontWeight: 600, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '0.08em' }}>数量</th>
                <th style={{ padding: '0 8px 10px 8px', fontSize: '10px', color: '#7a8599', fontWeight: 600, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.08em' }}>零售价</th>
                <th style={{ padding: '0 8px 10px 8px', fontSize: '10px', color: '#7a8599', fontWeight: 600, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.08em' }}>成交价</th>
                <th style={{ padding: '0 8px 10px 8px', fontSize: '10px', color: '#7a8599', fontWeight: 600, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.08em' }}>小计</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={item.id} style={{ background: idx % 2 === 0 ? 'transparent' : '#fafafa', borderBottom: '1px solid #f0f0f0' }}>
                  <td style={{ padding: '14px 4px', fontSize: '12px', color: '#b8c0cc', textAlign: 'center', verticalAlign: 'middle' }}>{idx + 1}</td>
                  <td style={{ padding: '14px 8px', verticalAlign: 'middle' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      {item.productImage && (
                        <img src={item.productImage} alt={item.productModel} crossOrigin="anonymous" style={{ width: '40px', height: '40px', borderRadius: '4px', objectFit: 'cover', flexShrink: 0 }} />
                      )}
                      <div>
                        <p style={{ fontSize: '14px', fontWeight: 600, color: '#1a2744', margin: 0, lineHeight: 1.3 }}>{item.productModel}</p>
                        {item.productName && item.productName !== item.productModel && (
                          <p style={{ fontSize: '11px', color: '#9aa3b5', margin: '2px 0 0 0' }}>{item.productName}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: '14px 8px', fontSize: '12px', color: '#7a8599', verticalAlign: 'middle' }}>{item.category || '-'}</td>
                  <td style={{ padding: '14px 4px', fontSize: '14px', color: '#1a2744', textAlign: 'center', fontFamily: 'monospace', verticalAlign: 'middle' }}>{item.quantity}</td>
                  <td style={{ padding: '14px 8px', fontSize: '12px', color: '#7a8599', textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.listPrice)}</td>
                  <td style={{ padding: '14px 8px', fontSize: '14px', fontWeight: 600, color: '#1a2744', textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.dealPrice)}</td>
                  <td style={{ padding: '14px 8px', fontSize: '14px', fontWeight: 700, color: '#1a2744', textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.subtotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 汇总区 */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: '32px', gap: '32px' }}>
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: '10px', fontWeight: 600, color: '#1a2744', margin: '0 0 8px 0', textTransform: 'uppercase', letterSpacing: '0.18em' }}>金额大写</p>
            <p style={{ fontSize: '14px', fontWeight: 500, color: '#5a6478', margin: 0, lineHeight: 1.6 }}>{convertToRMB(data.finalPrice)}</p>
          </div>
          <div style={{ width: '300px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #f0f0f0' }}>
              <span style={{ color: '#7a8599' }}>零售价合计</span>
              <span style={{ fontFamily: 'monospace', color: '#7a8599' }}>{formatCurrency(data.totalListPrice)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #f0f0f0' }}>
              <span style={{ color: '#1a2744' }}>成交价合计</span>
              <span style={{ fontFamily: 'monospace', color: '#1a2744', fontWeight: 600 }}>{formatCurrency(data.totalDealPrice)}</span>
            </div>
            {data.discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #f0f0f0' }}>
                <span style={{ color: '#7a8599' }}>优惠</span>
                <span style={{ fontFamily: 'monospace', color: '#9aa3b5' }}>-{formatCurrency(data.discount)}</span>
              </div>
            )}
            {data.subsidyAmount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #f0f0f0' }}>
                <span style={{ color: '#7a8599' }}>国补{data.subsidyRate > 0 ? `(${data.subsidyRate}%)` : ''}</span>
                <span style={{ fontFamily: 'monospace', color: '#9aa3b5' }}>-{formatCurrency(data.subsidyAmount)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '14px 0 2px 0', borderTop: '2px solid #1a2744', marginTop: '4px' }}>
              <span style={{ fontSize: '13px', fontWeight: 600, color: '#1a2744', textTransform: 'uppercase', letterSpacing: '0.12em' }}>最终成交价</span>
              <span style={{ fontSize: '24px', fontWeight: 700, color: '#1a2744', fontFamily: SERIF }}>{formatCurrency(data.finalPrice)}</span>
            </div>
          </div>
        </div>

        {/* 备注 */}
        {data.remark && (
          <div style={{ marginTop: '28px', paddingTop: '20px', borderTop: '1px solid #f0f0f0' }}>
            <p style={{ fontSize: '10px', color: '#9aa3b5', margin: '0 0 8px 0', textTransform: 'uppercase', letterSpacing: '0.18em' }}>备注说明</p>
            <p style={{ fontSize: '13px', color: '#5a6478', margin: 0, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{data.remark}</p>
          </div>
        )}

        {/* 签字区 */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '56px', paddingTop: '24px', borderTop: '1px solid #ececec' }}>
          <div>
            <p style={{ fontSize: '11px', color: '#9aa3b5', margin: '0 0 8px 0' }}>客户签字确认</p>
            <div style={{ width: '160px', borderBottom: '1px solid #1a2744', height: '26px' }} />
            <p style={{ fontSize: '11px', color: '#b8c0cc', margin: '6px 0 0 0' }}>日期：______年___月___日</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontSize: '11px', color: '#9aa3b5', margin: '0 0 8px 0' }}>导购 / 门店</p>
            <p style={{ fontSize: '15px', fontWeight: 600, color: '#1a2744', margin: 0 }}>{data.guideName || '-'}</p>
            <p style={{ fontSize: '12px', color: '#7a8599', margin: '4px 0 0 0' }}>{storeInfo?.name || ''}</p>
            <p style={{ fontSize: '11px', color: '#9aa3b5', margin: '4px 0 0 0' }}>{formatDate(data.createdAt)}</p>
          </div>
        </div>

        <p style={{ textAlign: 'center', fontSize: '11px', color: '#b8c0cc', marginTop: '36px', letterSpacing: '0.12em' }}>
          本报价单由系统自动生成 · 最终解释权归{storeInfo?.name || '门店'}所有
        </p>
      </div>
    </div>
  )
}

// ============ 高端风模板 ============
function PremiumTemplate({ data, storeInfo }: { data: IQuotation; storeInfo?: any }) {
  const items = data.items || []
  const SERIF = "'Georgia', 'Cambria', 'Times New Roman', serif"
  const SANS = '-apple-system, "Segoe UI", "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif'
  const GOLD = '#B8956A'
  return (
    <div style={{ width: '794px', minHeight: '1123px', background: '#ffffff', fontFamily: SANS, color: '#1a1a1a' }}>
      {/* 深色头部 */}
      <div style={{ background: 'linear-gradient(135deg, #1a1a1a 0%, #2a2a2a 100%)', padding: '48px 56px 40px 56px', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div>
            <p style={{ fontSize: '13px', fontWeight: 700, color: GOLD, fontFamily: 'Arial, "Helvetica Neue", sans-serif', margin: '0 0 16px 0', letterSpacing: '0.22em', lineHeight: 1 }}>SIEMENS</p>
            <h1 style={{ fontSize: '28px', fontWeight: 400, color: '#ffffff', fontFamily: SERIF, margin: 0, lineHeight: 1.2, letterSpacing: '0.01em' }}>{storeInfo?.name || '产品报价单'}</h1>
            <p style={{ fontSize: '10px', color: 'rgba(255,255,255,0.45)', margin: '10px 0 0 0', letterSpacing: '0.32em', textTransform: 'uppercase' }}>Premium Quotation</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontSize: '10px', color: 'rgba(255,255,255,0.45)', letterSpacing: '0.22em', textTransform: 'uppercase', margin: 0, fontWeight: 500 }}>报价单号</p>
            <p style={{ fontSize: '15px', fontWeight: 600, color: GOLD, fontFamily: 'monospace', margin: '8px 0 0 0', letterSpacing: '0.04em' }}>{data.quotationNo}</p>
            <p style={{ fontSize: '12px', color: 'rgba(255,255,255,0.55)', margin: '8px 0 0 0' }}>{formatDate(data.createdAt)}</p>
          </div>
        </div>
        <div style={{ marginTop: '16px' }}>
          {storeInfo?.address && <p style={{ fontSize: '12px', color: 'rgba(255,255,255,0.5)', margin: 0 }}>{storeInfo.address}</p>}
          {storeInfo?.phone && <p style={{ fontSize: '12px', color: 'rgba(255,255,255,0.5)', margin: '3px 0 0 0' }}>{storeInfo.phone}</p>}
        </div>
      </div>

      <div style={{ padding: '40px 56px' }}>
        {/* 客户信息 */}
        <div style={{ display: 'flex', gap: '48px', paddingBottom: '28px', borderBottom: '1px solid #f0f0f0' }}>
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: '10px', fontWeight: 600, color: GOLD, margin: '0 0 12px 0', letterSpacing: '0.22em', textTransform: 'uppercase' }}>客户</p>
            <p style={{ fontSize: '16px', fontWeight: 500, color: '#1a1a1a', margin: 0 }}>{data.customerName || '-'}</p>
            {data.customerPhone && (
              <p style={{ fontSize: '13px', color: '#6b6b6b', marginTop: '6px', fontFamily: 'monospace' }}>{data.customerPhone}</p>
            )}
            {data.customerAddress && (
              <p style={{ fontSize: '12px', color: '#8c8c8c', marginTop: '6px', lineHeight: 1.6 }}>{data.customerAddress}</p>
            )}
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: '10px', fontWeight: 600, color: GOLD, margin: '0 0 12px 0', letterSpacing: '0.22em', textTransform: 'uppercase' }}>报价信息</p>
            <div style={{ display: 'flex', marginBottom: '6px' }}>
              <span style={{ fontSize: '13px', color: '#8c8c8c', width: '56px', flexShrink: 0 }}>日期</span>
              <span style={{ fontSize: '13px', color: '#1a1a1a' }}>{formatDate(data.createdAt)}</span>
            </div>
            <div style={{ display: 'flex', marginBottom: '6px' }}>
              <span style={{ fontSize: '13px', color: '#8c8c8c', width: '56px', flexShrink: 0 }}>有效期</span>
              <span style={{ fontSize: '13px', color: '#1a1a1a' }}>{data.validDays || 7} 天</span>
            </div>
            <div style={{ display: 'flex' }}>
              <span style={{ fontSize: '13px', color: '#8c8c8c', width: '56px', flexShrink: 0 }}>导购</span>
              <span style={{ fontSize: '13px', color: '#1a1a1a' }}>{data.guideName || '-'}</span>
            </div>
          </div>
        </div>

        {/* 产品明细 */}
        <div style={{ marginTop: '28px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: '36px' }} />
              <col style={{ width: 'auto' }} />
              <col style={{ width: '52px' }} />
              <col style={{ width: '92px' }} />
              <col style={{ width: '92px' }} />
              <col style={{ width: '104px' }} />
            </colgroup>
            <thead>
              <tr style={{ borderBottom: '1px solid #1a1a1a' }}>
                <th style={{ padding: '0 4px 12px 4px', fontSize: '10px', color: '#8c8c8c', fontWeight: 600, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '0.12em' }}>#</th>
                <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: '#8c8c8c', fontWeight: 600, textAlign: 'left', textTransform: 'uppercase', letterSpacing: '0.12em' }}>产品</th>
                <th style={{ padding: '0 4px 12px 4px', fontSize: '10px', color: '#8c8c8c', fontWeight: 600, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '0.12em' }}>数量</th>
                <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: '#8c8c8c', fontWeight: 600, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.12em' }}>零售价</th>
                <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: '#8c8c8c', fontWeight: 600, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.12em' }}>成交价</th>
                <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: GOLD, fontWeight: 600, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.12em' }}>小计</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={item.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                  <td style={{ padding: '16px 4px', fontSize: '12px', color: '#c4c4c4', textAlign: 'center', verticalAlign: 'middle', fontFamily: SERIF }}>{idx + 1}</td>
                  <td style={{ padding: '16px 8px', verticalAlign: 'middle' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      {item.productImage && (
                        <img src={item.productImage} alt={item.productModel} crossOrigin="anonymous" style={{ width: '44px', height: '44px', borderRadius: '4px', objectFit: 'cover', flexShrink: 0 }} />
                      )}
                      <div>
                        <p style={{ fontSize: '14px', fontWeight: 600, color: '#1a1a1a', margin: 0, lineHeight: 1.3 }}>{item.productModel}</p>
                        {item.productName && item.productName !== item.productModel && (
                          <p style={{ fontSize: '11px', color: '#9c9c9c', margin: '2px 0 0 0' }}>{item.productName}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: '16px 4px', fontSize: '14px', color: '#1a1a1a', textAlign: 'center', fontFamily: 'monospace', verticalAlign: 'middle' }}>{item.quantity}</td>
                  <td style={{ padding: '16px 8px', fontSize: '12px', color: '#8c8c8c', textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.listPrice)}</td>
                  <td style={{ padding: '16px 8px', fontSize: '14px', fontWeight: 600, color: '#1a1a1a', textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.dealPrice)}</td>
                  <td style={{ padding: '16px 8px', fontSize: '14px', fontWeight: 700, color: '#1a1a1a', textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.subtotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 汇总 */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '32px' }}>
          <div style={{ width: '340px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #f0f0f0' }}>
              <span style={{ color: '#8c8c8c' }}>零售价合计</span>
              <span style={{ fontFamily: 'monospace', color: '#8c8c8c' }}>{formatCurrency(data.totalListPrice)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #f0f0f0' }}>
              <span style={{ color: '#1a1a1a' }}>成交价合计</span>
              <span style={{ fontFamily: 'monospace', color: '#1a1a1a', fontWeight: 500 }}>{formatCurrency(data.totalDealPrice)}</span>
            </div>
            {data.discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #f0f0f0' }}>
                <span style={{ color: '#8c8c8c' }}>优惠</span>
                <span style={{ fontFamily: 'monospace', color: '#9c9c9c' }}>-{formatCurrency(data.discount)}</span>
              </div>
            )}
            {data.subsidyAmount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #f0f0f0' }}>
                <span style={{ color: '#8c8c8c' }}>国补{data.subsidyRate > 0 ? `(${data.subsidyRate}%)` : ''}</span>
                <span style={{ fontFamily: 'monospace', color: '#9c9c9c' }}>-{formatCurrency(data.subsidyAmount)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '18px 0 4px 0' }}>
              <span style={{ fontSize: '12px', fontWeight: 500, color: '#1a1a1a', textTransform: 'uppercase', letterSpacing: '0.18em' }}>最终成交价</span>
              <span style={{ fontSize: '28px', fontWeight: 400, color: GOLD, fontFamily: SERIF }}>{formatCurrency(data.finalPrice)}</span>
            </div>
            <p style={{ fontSize: '11px', color: '#9c9c9c', textAlign: 'right', margin: '4px 0 0 0' }}>{convertToRMB(data.finalPrice)}</p>
          </div>
        </div>

        {/* 备注 */}
        {data.remark && (
          <div style={{ marginTop: '28px', paddingTop: '20px', borderTop: '1px solid #f0f0f0' }}>
            <p style={{ fontSize: '10px', color: GOLD, margin: '0 0 8px 0', textTransform: 'uppercase', letterSpacing: '0.22em', fontWeight: 600 }}>备注</p>
            <p style={{ fontSize: '13px', color: '#6b6b6b', margin: 0, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{data.remark}</p>
          </div>
        )}

        {/* 签字 */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '48px', paddingTop: '24px', borderTop: '1px solid #f0f0f0' }}>
          <div>
            <p style={{ fontSize: '11px', color: '#9c9c9c', margin: '0 0 10px 0' }}>客户签字</p>
            <div style={{ width: '140px', borderBottom: '1px solid #1a1a1a', height: '26px' }} />
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontSize: '11px', color: '#9c9c9c', margin: '0 0 10px 0' }}>导购签字</p>
            <p style={{ fontSize: '15px', fontWeight: 600, color: '#1a1a1a', margin: 0 }}>{data.guideName || '-'}</p>
            <p style={{ fontSize: '11px', color: '#9c9c9c', margin: '4px 0 0 0' }}>{formatDate(data.createdAt)}</p>
          </div>
        </div>

        <p style={{ textAlign: 'center', fontSize: '10px', color: '#c4c4c4', marginTop: '36px', letterSpacing: '0.2em' }}>
          本报价单由系统自动生成 · 最终解释权归{storeInfo?.name || '门店'}所有
        </p>
      </div>
    </div>
  )
}

// ============ 暖白轻奢模板 ============
function WarmWhiteTemplate({ data, storeInfo }: { data: IQuotation; storeInfo?: any }) {
  const items = data.items || []
  const SERIF = "'Georgia', 'Cambria', 'Times New Roman', serif"
  const SANS = '-apple-system, "Segoe UI", "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif'
  const GOLD = '#C4A96A'
  const BROWN = '#3D2B1F'
  const MUTED = '#8B7355'
  return (
    <div style={{ width: '794px', minHeight: '1123px', background: '#FAF8F5', padding: '72px 60px', boxSizing: 'border-box', fontFamily: SANS, color: BROWN }}>
      {/* 头部 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingBottom: '24px', borderBottom: '1px solid #E8E0D5' }}>
        <div>
          <p style={{ fontSize: '13px', fontWeight: 700, color: '#009999', fontFamily: 'Arial, "Helvetica Neue", sans-serif', margin: '0 0 16px 0', letterSpacing: '0.2em', lineHeight: 1 }}>SIEMENS</p>
          <h1 style={{ fontSize: '30px', fontWeight: 400, color: BROWN, fontFamily: SERIF, margin: 0, lineHeight: 1.2, letterSpacing: '0.01em' }}>
            {storeInfo?.name || '产品报价单'}
          </h1>
          {storeInfo?.phone && (
            <p style={{ fontSize: '13px', color: MUTED, marginTop: '8px' }}>{storeInfo.phone}</p>
          )}
        </div>
        <div style={{ textAlign: 'right' }}>
          <p style={{ fontSize: '10px', color: GOLD, letterSpacing: '0.32em', textTransform: 'uppercase', margin: 0, fontWeight: 600 }}>Quotation</p>
          <p style={{ fontSize: '14px', fontWeight: 600, color: BROWN, marginTop: '10px', fontFamily: 'monospace', letterSpacing: '0.04em' }}>{data.quotationNo}</p>
          <p style={{ fontSize: '12px', color: MUTED, marginTop: '6px' }}>{formatDate(data.createdAt)}</p>
        </div>
      </div>

      {/* 客户信息 */}
      <div style={{ display: 'flex', gap: '56px', marginTop: '36px', paddingBottom: '28px' }}>
        <div style={{ flex: 1 }}>
          <p style={{ fontSize: '10px', color: GOLD, margin: '0 0 12px 0', textTransform: 'uppercase', letterSpacing: '0.24em', fontWeight: 600 }}>客户 / Customer</p>
          <p style={{ fontSize: '17px', fontWeight: 500, color: BROWN, margin: 0, fontFamily: SERIF }}>{data.customerName || '-'}</p>
          {data.customerPhone && (
            <p style={{ fontSize: '13px', color: MUTED, marginTop: '6px', fontFamily: 'monospace' }}>{data.customerPhone}</p>
          )}
          {data.customerAddress && (
            <p style={{ fontSize: '12px', color: MUTED, marginTop: '6px', lineHeight: 1.6 }}>{data.customerAddress}</p>
          )}
        </div>
        <div style={{ flex: 1 }}>
          <p style={{ fontSize: '10px', color: GOLD, margin: '0 0 12px 0', textTransform: 'uppercase', letterSpacing: '0.24em', fontWeight: 600 }}>报价信息 / Details</p>
          <div style={{ display: 'flex', marginBottom: '6px' }}>
            <span style={{ fontSize: '13px', color: MUTED, width: '56px', flexShrink: 0 }}>日期</span>
            <span style={{ fontSize: '13px', color: BROWN }}>{formatDate(data.createdAt)}</span>
          </div>
          <div style={{ display: 'flex', marginBottom: '6px' }}>
            <span style={{ fontSize: '13px', color: MUTED, width: '56px', flexShrink: 0 }}>有效期</span>
            <span style={{ fontSize: '13px', color: BROWN }}>{data.validDays || 7} 天</span>
          </div>
          <div style={{ display: 'flex' }}>
            <span style={{ fontSize: '13px', color: MUTED, width: '56px', flexShrink: 0 }}>导购</span>
            <span style={{ fontSize: '13px', color: BROWN }}>{data.guideName || '-'}</span>
          </div>
        </div>
      </div>

      {/* 产品明细 */}
      <div style={{ marginTop: '8px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <colgroup>
            <col style={{ width: '40px' }} />
            <col style={{ width: 'auto' }} />
            <col style={{ width: '52px' }} />
            <col style={{ width: '92px' }} />
            <col style={{ width: '92px' }} />
            <col style={{ width: '104px' }} />
          </colgroup>
          <thead>
            <tr style={{ borderBottom: '1px solid #D8CDB8' }}>
              <th style={{ padding: '0 4px 12px 4px', fontSize: '10px', color: MUTED, fontWeight: 600, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '0.12em' }}>#</th>
              <th style={{ padding: '0 10px 12px 10px', fontSize: '10px', color: MUTED, fontWeight: 600, textAlign: 'left', textTransform: 'uppercase', letterSpacing: '0.12em' }}>产品</th>
              <th style={{ padding: '0 4px 12px 4px', fontSize: '10px', color: MUTED, fontWeight: 600, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '0.12em' }}>数量</th>
              <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: MUTED, fontWeight: 600, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.12em' }}>零售价</th>
              <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: MUTED, fontWeight: 600, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.12em' }}>成交价</th>
              <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: GOLD, fontWeight: 600, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.12em' }}>小计</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => (
              <tr key={item.id} style={{ borderBottom: '1px solid #E8E0D5' }}>
                <td style={{ padding: '18px 4px', fontSize: '13px', color: GOLD, textAlign: 'center', verticalAlign: 'middle', fontFamily: SERIF }}>{idx + 1}</td>
                <td style={{ padding: '18px 10px', verticalAlign: 'middle' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    {item.productImage && (
                      <img src={item.productImage} alt={item.productModel} crossOrigin="anonymous" style={{ width: '44px', height: '44px', borderRadius: '4px', objectFit: 'cover', flexShrink: 0 }} />
                    )}
                    <div>
                      <p style={{ fontSize: '14px', fontWeight: 600, color: BROWN, margin: 0, lineHeight: 1.4 }}>{item.productModel}</p>
                      {item.productName && item.productName !== item.productModel && (
                        <p style={{ fontSize: '11px', color: MUTED, margin: '3px 0 0 0' }}>{item.productName}</p>
                      )}
                    </div>
                  </div>
                </td>
                <td style={{ padding: '18px 4px', fontSize: '14px', color: BROWN, textAlign: 'center', fontFamily: 'monospace', verticalAlign: 'middle' }}>{item.quantity}</td>
                <td style={{ padding: '18px 8px', fontSize: '12px', color: MUTED, textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.listPrice)}</td>
                <td style={{ padding: '18px 8px', fontSize: '14px', fontWeight: 600, color: BROWN, textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.dealPrice)}</td>
                <td style={{ padding: '18px 8px', fontSize: '14px', fontWeight: 700, color: BROWN, textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.subtotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 价格汇总 */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '36px' }}>
        <div style={{ width: '340px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #E8E0D5' }}>
            <span style={{ color: MUTED }}>零售价合计</span>
            <span style={{ fontFamily: 'monospace', color: MUTED }}>{formatCurrency(data.totalListPrice)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #E8E0D5' }}>
            <span style={{ color: BROWN }}>成交价合计</span>
            <span style={{ fontFamily: 'monospace', color: BROWN, fontWeight: 600 }}>{formatCurrency(data.totalDealPrice)}</span>
          </div>
          {data.discount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #E8E0D5' }}>
              <span style={{ color: MUTED }}>优惠</span>
              <span style={{ fontFamily: 'monospace', color: '#A67857' }}>-{formatCurrency(data.discount)}</span>
            </div>
          )}
          {data.subsidyAmount > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #E8E0D5' }}>
              <span style={{ color: MUTED }}>国补{data.subsidyRate > 0 ? `(${data.subsidyRate}%)` : ''}</span>
              <span style={{ fontFamily: 'monospace', color: '#A67857' }}>-{formatCurrency(data.subsidyAmount)}</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '18px 0 4px 0' }}>
            <span style={{ fontSize: '13px', fontWeight: 600, color: BROWN, textTransform: 'uppercase', letterSpacing: '0.18em' }}>到手价</span>
            <span style={{ fontSize: '30px', fontWeight: 400, color: GOLD, fontFamily: SERIF }}>{formatCurrency(data.finalPrice)}</span>
          </div>
          <p style={{ fontSize: '11px', color: MUTED, textAlign: 'right', margin: '4px 0 0 0' }}>{convertToRMB(data.finalPrice)}</p>
        </div>
      </div>

      {/* 备注 */}
      {data.remark && (
        <div style={{ marginTop: '32px', paddingTop: '20px', borderTop: '1px solid #E8E0D5' }}>
          <p style={{ fontSize: '10px', color: GOLD, fontWeight: 600, margin: '0 0 8px 0', letterSpacing: '0.24em', textTransform: 'uppercase' }}>备注 / Remark</p>
          <p style={{ fontSize: '13px', color: '#5C4033', margin: 0, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{data.remark}</p>
        </div>
      )}

      {/* 签字区 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '56px', paddingTop: '24px', borderTop: '1px solid #E8E0D5' }}>
        <div>
          <p style={{ fontSize: '10px', color: MUTED, margin: '0 0 6px 0', letterSpacing: '0.18em', textTransform: 'uppercase' }}>导购</p>
          <p style={{ fontSize: '15px', fontWeight: 600, color: BROWN, margin: 0 }}>{data.guideName || '-'}</p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <p style={{ fontSize: '10px', color: MUTED, margin: '0 0 6px 0', letterSpacing: '0.18em', textTransform: 'uppercase' }}>客户签字</p>
          <div style={{ width: '160px', borderBottom: '1px solid #C4A96A', height: '26px' }} />
          <p style={{ fontSize: '11px', color: MUTED, margin: '8px 0 0 0' }}>日期：______年___月___日</p>
        </div>
      </div>

      <p style={{ textAlign: 'center', fontSize: '10px', color: GOLD, marginTop: '40px', letterSpacing: '0.2em' }}>
        本报价单由系统自动生成 · 最终解释权归{storeInfo?.name || '门店'}所有
      </p>
    </div>
  )
}

// ============ 经典棕调模板 ============
function ClassicBrownTemplate({ data, storeInfo }: { data: IQuotation; storeInfo?: any }) {
  const items = data.items || []
  const SERIF = "'Georgia', 'Cambria', 'Times New Roman', serif"
  const SANS = '-apple-system, "Segoe UI", "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif'
  const BROWN = '#4A3728'
  const GOLD = '#C4A96A'
  const MUTED = '#8B7355'
  return (
    <div style={{ width: '794px', minHeight: '1123px', background: '#ffffff', fontFamily: SANS, color: BROWN }}>
      <div style={{ padding: '56px 56px 0 56px' }}>
        {/* 头部 - 白底棕字，金色细线点缀 */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingBottom: '20px', borderBottom: '2px solid #4A3728' }}>
          <div>
            <p style={{ fontSize: '13px', fontWeight: 700, color: '#009999', fontFamily: 'Arial, "Helvetica Neue", sans-serif', margin: '0 0 14px 0', letterSpacing: '0.2em', lineHeight: 1 }}>SIEMENS</p>
            <h1 style={{ fontSize: '28px', fontWeight: 400, color: BROWN, fontFamily: SERIF, margin: 0, lineHeight: 1.2 }}>{storeInfo?.name || '产品报价单'}</h1>
            {storeInfo?.address && <p style={{ fontSize: '12px', color: MUTED, margin: '8px 0 0 0' }}>{storeInfo.address}</p>}
            {storeInfo?.phone && <p style={{ fontSize: '12px', color: MUTED, margin: '3px 0 0 0' }}>{storeInfo.phone}</p>}
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontSize: '10px', color: GOLD, letterSpacing: '0.28em', textTransform: 'uppercase', margin: 0, fontWeight: 600 }}>Quotation</p>
            <p style={{ fontSize: '15px', fontWeight: 600, color: BROWN, marginTop: '8px', fontFamily: 'monospace' }}>{data.quotationNo}</p>
            <p style={{ fontSize: '12px', color: MUTED, marginTop: '6px' }}>{formatDate(data.createdAt)}</p>
          </div>
        </div>
        <div style={{ height: '1px', background: GOLD, marginTop: '-1px', width: '120px' }} />
      </div>

      <div style={{ padding: '32px 56px' }}>
        {/* 信息区 */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '40px', paddingBottom: '28px', borderBottom: '1px solid #ECE3D6' }}>
          <div>
            <p style={{ fontSize: '10px', fontWeight: 600, color: GOLD, margin: '0 0 14px 0', textTransform: 'uppercase', letterSpacing: '0.22em' }}>客户信息</p>
            <div style={{ display: 'flex', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: MUTED, width: '56px', flexShrink: 0 }}>姓名</span>
              <span style={{ fontSize: '14px', fontWeight: 600, color: BROWN }}>{data.customerName || '-'}</span>
            </div>
            <div style={{ display: 'flex', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: MUTED, width: '56px', flexShrink: 0 }}>电话</span>
              <span style={{ fontSize: '14px', fontWeight: 500, color: BROWN, fontFamily: 'monospace' }}>{data.customerPhone || '-'}</span>
            </div>
            {data.customerAddress && (
              <div style={{ display: 'flex' }}>
                <span style={{ fontSize: '12px', color: MUTED, width: '56px', flexShrink: 0 }}>地址</span>
                <span style={{ fontSize: '13px', color: '#5C4033', flex: 1, lineHeight: 1.5 }}>{data.customerAddress}</span>
              </div>
            )}
          </div>
          <div>
            <p style={{ fontSize: '10px', fontWeight: 600, color: GOLD, margin: '0 0 14px 0', textTransform: 'uppercase', letterSpacing: '0.22em' }}>报价信息</p>
            <div style={{ display: 'flex', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: MUTED, width: '56px', flexShrink: 0 }}>日期</span>
              <span style={{ fontSize: '14px', fontWeight: 500, color: BROWN }}>{formatDate(data.createdAt)}</span>
            </div>
            <div style={{ display: 'flex', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', color: MUTED, width: '56px', flexShrink: 0 }}>有效期</span>
              <span style={{ fontSize: '14px', fontWeight: 500, color: BROWN }}>{data.validDays || 7} 天</span>
            </div>
            <div style={{ display: 'flex' }}>
              <span style={{ fontSize: '12px', color: MUTED, width: '56px', flexShrink: 0 }}>导购</span>
              <span style={{ fontSize: '14px', fontWeight: 500, color: BROWN }}>{data.guideName || '-'}</span>
            </div>
          </div>
        </div>

        {/* 产品明细 */}
        <div style={{ marginTop: '28px' }}>
          <p style={{ fontSize: '10px', fontWeight: 600, color: GOLD, margin: '0 0 16px 0', textTransform: 'uppercase', letterSpacing: '0.22em' }}>产品明细 / Items</p>
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: '36px' }} />
              <col style={{ width: 'auto' }} />
              <col style={{ width: '50px' }} />
              <col style={{ width: '90px' }} />
              <col style={{ width: '90px' }} />
              <col style={{ width: '100px' }} />
            </colgroup>
            <thead>
              <tr style={{ borderBottom: '1px solid #4A3728' }}>
                <th style={{ padding: '0 4px 12px 4px', fontSize: '10px', color: MUTED, fontWeight: 600, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '0.1em' }}>#</th>
                <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: MUTED, fontWeight: 600, textAlign: 'left', textTransform: 'uppercase', letterSpacing: '0.1em' }}>产品</th>
                <th style={{ padding: '0 4px 12px 4px', fontSize: '10px', color: MUTED, fontWeight: 600, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '0.1em' }}>数量</th>
                <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: MUTED, fontWeight: 600, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.1em' }}>零售价</th>
                <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: MUTED, fontWeight: 600, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.1em' }}>成交价</th>
                <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: GOLD, fontWeight: 600, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.1em' }}>小计</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={item.id} style={{ borderBottom: '1px solid #ECE3D6' }}>
                  <td style={{ padding: '16px 4px', fontSize: '13px', color: GOLD, textAlign: 'center', verticalAlign: 'middle', fontFamily: SERIF }}>{idx + 1}</td>
                  <td style={{ padding: '16px 8px', verticalAlign: 'middle' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      {item.productImage && (
                        <img src={item.productImage} alt={item.productModel} crossOrigin="anonymous" style={{ width: '42px', height: '42px', borderRadius: '4px', objectFit: 'cover', flexShrink: 0 }} />
                      )}
                      <div>
                        <p style={{ fontSize: '14px', fontWeight: 600, color: BROWN, margin: 0, lineHeight: 1.3 }}>{item.productModel}</p>
                        {item.productName && item.productName !== item.productModel && (
                          <p style={{ fontSize: '11px', color: MUTED, margin: '2px 0 0 0' }}>{item.productName}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: '16px 4px', fontSize: '14px', color: BROWN, textAlign: 'center', fontFamily: 'monospace', verticalAlign: 'middle' }}>{item.quantity}</td>
                  <td style={{ padding: '16px 8px', fontSize: '12px', color: MUTED, textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.listPrice)}</td>
                  <td style={{ padding: '16px 8px', fontSize: '14px', fontWeight: 600, color: BROWN, textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.dealPrice)}</td>
                  <td style={{ padding: '16px 8px', fontSize: '14px', fontWeight: 700, color: BROWN, textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.subtotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 汇总区 */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: '32px', gap: '32px' }}>
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: '10px', fontWeight: 600, color: GOLD, margin: '0 0 10px 0', textTransform: 'uppercase', letterSpacing: '0.22em' }}>金额大写</p>
            <p style={{ fontSize: '14px', fontWeight: 500, color: '#5C4033', margin: 0, lineHeight: 1.6 }}>{convertToRMB(data.finalPrice)}</p>
          </div>
          <div style={{ width: '300px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #ECE3D6' }}>
              <span style={{ color: MUTED }}>零售价合计</span>
              <span style={{ fontFamily: 'monospace', color: MUTED }}>{formatCurrency(data.totalListPrice)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #ECE3D6' }}>
              <span style={{ color: BROWN }}>成交价合计</span>
              <span style={{ fontFamily: 'monospace', color: BROWN, fontWeight: 600 }}>{formatCurrency(data.totalDealPrice)}</span>
            </div>
            {data.discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #ECE3D6' }}>
                <span style={{ color: MUTED }}>优惠</span>
                <span style={{ fontFamily: 'monospace', color: '#A67857' }}>-{formatCurrency(data.discount)}</span>
              </div>
            )}
            {data.subsidyAmount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #ECE3D6' }}>
                <span style={{ color: MUTED }}>国补{data.subsidyRate > 0 ? `(${data.subsidyRate}%)` : ''}</span>
                <span style={{ fontFamily: 'monospace', color: '#A67857' }}>-{formatCurrency(data.subsidyAmount)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '16px 0 2px 0', borderTop: '1px solid #4A3728', marginTop: '4px' }}>
              <span style={{ fontSize: '13px', fontWeight: 600, color: BROWN, textTransform: 'uppercase', letterSpacing: '0.18em' }}>到手价</span>
              <span style={{ fontSize: '26px', fontWeight: 400, color: GOLD, fontFamily: SERIF }}>{formatCurrency(data.finalPrice)}</span>
            </div>
          </div>
        </div>

        {/* 备注 */}
        {data.remark && (
          <div style={{ marginTop: '28px', paddingTop: '20px', borderTop: '1px solid #ECE3D6' }}>
            <p style={{ fontSize: '10px', color: GOLD, fontWeight: 600, margin: '0 0 8px 0', textTransform: 'uppercase', letterSpacing: '0.22em' }}>备注说明</p>
            <p style={{ fontSize: '13px', color: '#5C4033', margin: 0, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{data.remark}</p>
          </div>
        )}

        {/* 签字区 */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '48px', paddingTop: '24px', borderTop: '1px solid #ECE3D6' }}>
          <div>
            <p style={{ fontSize: '11px', color: MUTED, margin: '0 0 8px 0' }}>客户签字确认</p>
            <div style={{ width: '160px', borderBottom: '1px solid #4A3728', height: '26px' }} />
            <p style={{ fontSize: '11px', color: MUTED, margin: '6px 0 0 0' }}>日期：______年___月___日</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontSize: '11px', color: MUTED, margin: '0 0 8px 0' }}>导购 / 门店</p>
            <p style={{ fontSize: '15px', fontWeight: 600, color: BROWN, margin: 0 }}>{data.guideName || '-'}</p>
            <p style={{ fontSize: '12px', color: '#5C4033', margin: '4px 0 0 0' }}>{storeInfo?.name || ''}</p>
            <p style={{ fontSize: '11px', color: MUTED, margin: '4px 0 0 0' }}>{formatDate(data.createdAt)}</p>
          </div>
        </div>

        <p style={{ textAlign: 'center', fontSize: '10px', color: GOLD, marginTop: '36px', letterSpacing: '0.2em' }}>
          本报价单由系统自动生成 · 最终解释权归{storeInfo?.name || '门店'}所有
        </p>
      </div>
    </div>
  )
}

// ============ 黑金VIP模板 ============
function BlackGoldTemplate({ data, storeInfo }: { data: IQuotation; storeInfo?: any }) {
  const items = data.items || []
  const SERIF = "'Georgia', 'Cambria', 'Times New Roman', serif"
  const SANS = '-apple-system, "Segoe UI", "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif'
  const BLACK = '#0A0A0A'
  const GOLD = '#C5A572'
  return (
    <div style={{ width: '794px', minHeight: '1123px', background: '#ffffff', fontFamily: SANS, color: BLACK }}>
      {/* 细黑头带 + 金字 */}
      <div style={{ background: BLACK, padding: '14px 56px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <p style={{ fontSize: '10px', color: GOLD, letterSpacing: '0.4em', textTransform: 'uppercase', margin: 0, fontWeight: 600 }}>VIP Quotation</p>
        <p style={{ fontSize: '10px', color: 'rgba(197,165,114,0.7)', letterSpacing: '0.3em', textTransform: 'uppercase', margin: 0 }}>{data.quotationNo}</p>
      </div>

      <div style={{ padding: '48px 56px 0 56px' }}>
        {/* 头部 */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingBottom: '22px', borderBottom: '1px solid #0A0A0A' }}>
          <div>
            <p style={{ fontSize: '13px', fontWeight: 700, color: '#009999', fontFamily: 'Arial, "Helvetica Neue", sans-serif', margin: '0 0 16px 0', letterSpacing: '0.22em', lineHeight: 1 }}>SIEMENS</p>
            <h1 style={{ fontSize: '30px', fontWeight: 400, color: BLACK, fontFamily: SERIF, margin: 0, lineHeight: 1.2 }}>{storeInfo?.name || '产品报价单'}</h1>
            {storeInfo?.address && <p style={{ fontSize: '12px', color: '#6b6b6b', margin: '8px 0 0 0' }}>{storeInfo.address}</p>}
            {storeInfo?.phone && <p style={{ fontSize: '12px', color: '#6b6b6b', margin: '3px 0 0 0' }}>{storeInfo.phone}</p>}
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontSize: '10px', color: GOLD, letterSpacing: '0.28em', textTransform: 'uppercase', margin: 0, fontWeight: 600 }}>报价日期</p>
            <p style={{ fontSize: '14px', fontWeight: 500, color: BLACK, marginTop: '8px' }}>{formatDate(data.createdAt)}</p>
            <p style={{ fontSize: '12px', color: '#8c8c8c', marginTop: '6px' }}>有效期 {data.validDays || 7} 天</p>
          </div>
        </div>
      </div>

      <div style={{ padding: '32px 56px' }}>
        {/* 客户信息 */}
        <div style={{ display: 'flex', gap: '48px', paddingBottom: '28px', borderBottom: '1px solid #f0f0f0' }}>
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: '10px', color: GOLD, margin: '0 0 12px 0', textTransform: 'uppercase', letterSpacing: '0.24em', fontWeight: 600 }}>客户 / Customer</p>
            <p style={{ fontSize: '16px', fontWeight: 500, color: BLACK, margin: 0, fontFamily: SERIF }}>{data.customerName || '-'}</p>
            {data.customerPhone && (
              <p style={{ fontSize: '13px', color: '#6b6b6b', marginTop: '6px', fontFamily: 'monospace' }}>{data.customerPhone}</p>
            )}
            {data.customerAddress && (
              <p style={{ fontSize: '12px', color: '#8c8c8c', marginTop: '6px', lineHeight: 1.6 }}>{data.customerAddress}</p>
            )}
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: '10px', color: GOLD, margin: '0 0 12px 0', textTransform: 'uppercase', letterSpacing: '0.24em', fontWeight: 600 }}>导购 / Consultant</p>
            <p style={{ fontSize: '16px', fontWeight: 500, color: BLACK, margin: 0, fontFamily: SERIF }}>{data.guideName || '-'}</p>
          </div>
        </div>

        {/* 产品明细 */}
        <div style={{ marginTop: '28px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: '40px' }} />
              <col style={{ width: 'auto' }} />
              <col style={{ width: '52px' }} />
              <col style={{ width: '92px' }} />
              <col style={{ width: '92px' }} />
              <col style={{ width: '104px' }} />
            </colgroup>
            <thead>
              <tr style={{ borderBottom: '1px solid #0A0A0A' }}>
                <th style={{ padding: '0 4px 12px 4px', fontSize: '10px', color: GOLD, fontWeight: 600, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '0.14em' }}>#</th>
                <th style={{ padding: '0 10px 12px 10px', fontSize: '10px', color: GOLD, fontWeight: 600, textAlign: 'left', textTransform: 'uppercase', letterSpacing: '0.14em' }}>产品</th>
                <th style={{ padding: '0 4px 12px 4px', fontSize: '10px', color: GOLD, fontWeight: 600, textAlign: 'center', textTransform: 'uppercase', letterSpacing: '0.14em' }}>数量</th>
                <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: GOLD, fontWeight: 600, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.14em' }}>零售价</th>
                <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: GOLD, fontWeight: 600, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.14em' }}>成交价</th>
                <th style={{ padding: '0 8px 12px 8px', fontSize: '10px', color: GOLD, fontWeight: 600, textAlign: 'right', textTransform: 'uppercase', letterSpacing: '0.14em' }}>小计</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={item.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                  <td style={{ padding: '16px 4px', fontSize: '13px', color: GOLD, textAlign: 'center', verticalAlign: 'middle', fontFamily: SERIF }}>{idx + 1}</td>
                  <td style={{ padding: '16px 10px', verticalAlign: 'middle' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                      {item.productImage && (
                        <img src={item.productImage} alt={item.productModel} crossOrigin="anonymous" style={{ width: '44px', height: '44px', borderRadius: '2px', objectFit: 'cover', flexShrink: 0 }} />
                      )}
                      <div>
                        <p style={{ fontSize: '14px', fontWeight: 600, color: BLACK, margin: 0, lineHeight: 1.3, letterSpacing: '0.02em' }}>{item.productModel}</p>
                        {item.productName && item.productName !== item.productModel && (
                          <p style={{ fontSize: '11px', color: '#9c9c9c', margin: '2px 0 0 0' }}>{item.productName}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: '16px 4px', fontSize: '14px', color: BLACK, textAlign: 'center', fontFamily: 'monospace', verticalAlign: 'middle' }}>{item.quantity}</td>
                  <td style={{ padding: '16px 8px', fontSize: '12px', color: '#8c8c8c', textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.listPrice)}</td>
                  <td style={{ padding: '16px 8px', fontSize: '14px', fontWeight: 600, color: BLACK, textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.dealPrice)}</td>
                  <td style={{ padding: '16px 8px', fontSize: '14px', fontWeight: 700, color: BLACK, textAlign: 'right', fontFamily: 'monospace', verticalAlign: 'middle' }}>{formatCurrency(item.subtotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 价格汇总 */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '36px' }}>
          <div style={{ width: '340px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #f0f0f0' }}>
              <span style={{ color: '#8c8c8c' }}>零售价合计</span>
              <span style={{ fontFamily: 'monospace', color: '#8c8c8c' }}>{formatCurrency(data.totalListPrice)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #f0f0f0' }}>
              <span style={{ color: BLACK }}>成交价合计</span>
              <span style={{ fontFamily: 'monospace', color: BLACK, fontWeight: 500 }}>{formatCurrency(data.totalDealPrice)}</span>
            </div>
            {data.discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #f0f0f0' }}>
                <span style={{ color: '#8c8c8c' }}>优惠</span>
                <span style={{ fontFamily: 'monospace', color: '#9c9c9c' }}>-{formatCurrency(data.discount)}</span>
              </div>
            )}
            {data.subsidyAmount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: '13px', borderBottom: '1px solid #f0f0f0' }}>
                <span style={{ color: '#8c8c8c' }}>国补{data.subsidyRate > 0 ? `(${data.subsidyRate}%)` : ''}</span>
                <span style={{ fontFamily: 'monospace', color: '#9c9c9c' }}>-{formatCurrency(data.subsidyAmount)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '18px 0 4px 0' }}>
              <span style={{ fontSize: '13px', fontWeight: 600, color: BLACK, textTransform: 'uppercase', letterSpacing: '0.18em' }}>到手价</span>
              <span style={{ fontSize: '30px', fontWeight: 400, color: GOLD, fontFamily: SERIF }}>{formatCurrency(data.finalPrice)}</span>
            </div>
            <p style={{ fontSize: '11px', color: '#9c9c9c', textAlign: 'right', margin: '4px 0 0 0' }}>{convertToRMB(data.finalPrice)}</p>
          </div>
        </div>

        {/* 备注 */}
        {data.remark && (
          <div style={{ marginTop: '32px', paddingTop: '20px', borderTop: '1px solid #f0f0f0' }}>
            <p style={{ fontSize: '10px', color: GOLD, fontWeight: 600, margin: '0 0 8px 0', letterSpacing: '0.24em', textTransform: 'uppercase' }}>备注 / Remark</p>
            <p style={{ fontSize: '13px', color: '#5a5a5a', margin: 0, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{data.remark}</p>
          </div>
        )}

        {/* 签字区 */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '56px', paddingTop: '24px', borderTop: '1px solid #f0f0f0' }}>
          <div>
            <p style={{ fontSize: '10px', color: GOLD, margin: '0 0 8px 0', letterSpacing: '0.22em', textTransform: 'uppercase' }}>导购</p>
            <p style={{ fontSize: '15px', fontWeight: 600, color: BLACK, margin: 0 }}>{data.guideName || '-'}</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontSize: '10px', color: GOLD, margin: '0 0 8px 0', letterSpacing: '0.22em', textTransform: 'uppercase' }}>客户签字</p>
            <div style={{ width: '160px', borderBottom: '1px solid #0A0A0A', height: '26px' }} />
            <p style={{ fontSize: '11px', color: '#9c9c9c', margin: '8px 0 0 0' }}>日期：______年___月___日</p>
          </div>
        </div>
      </div>

      {/* 黑色页脚带 */}
      <div style={{ background: BLACK, padding: '14px 56px', marginTop: '8px' }}>
        <p style={{ textAlign: 'center', fontSize: '10px', color: GOLD, margin: 0, letterSpacing: '0.28em' }}>
          本报价单由系统自动生成 · 最终解释权归{storeInfo?.name || '门店'}所有
        </p>
      </div>
    </div>
  )
}

// ============ 主组件 ============
export function QuotationDocument({ data, storeInfo, template = 'minimal', innerRef }: QuotationDocumentProps) {
  const commonStyle: React.CSSProperties = {
    width: '794px',
    margin: '0 auto',
    background: '#fff',
  }

  return (
    <div ref={innerRef} style={commonStyle}>
      {template === 'minimal' && <MinimalTemplate data={data} storeInfo={storeInfo} />}
      {template === 'business' && <BusinessTemplate data={data} storeInfo={storeInfo} />}
      {template === 'premium' && <PremiumTemplate data={data} storeInfo={storeInfo} />}
      {template === 'warm_white' && <WarmWhiteTemplate data={data} storeInfo={storeInfo} />}
      {template === 'classic_brown' && <ClassicBrownTemplate data={data} storeInfo={storeInfo} />}
      {template === 'black_gold' && <BlackGoldTemplate data={data} storeInfo={storeInfo} />}

      {/* 安装示意图 */}
      {data.items?.some((it) => it.installImages && it.installImages.length > 0) && (
        <div style={{ padding: '40px 56px', borderTop: '2px solid #eee' }}>
          <p style={{ fontSize: '14px', fontWeight: 700, color: '#333', marginBottom: '20px' }}>产品安装示意图</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {data.items
              .filter((it) => it.installImages && it.installImages.length > 0)
              .map((item) => (
                <div key={item.id}>
                  <p style={{ fontSize: '14px', fontWeight: 600, color: '#333', marginBottom: '12px' }}>
                    {item.productModel}
                    {item.productName && item.productName !== item.productModel && (
                      <span style={{ fontSize: '12px', color: '#999', fontWeight: 400, marginLeft: '8px' }}>{item.productName}</span>
                    )}
                  </p>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                    {item.installImages!.map((img, idx) => (
                      <div key={idx} style={{ border: '1px solid #eee', borderRadius: '8px', overflow: 'hidden', background: '#fff' }}>
                        <img src={img} alt={`${item.productModel} 安装图 ${idx + 1}`} crossOrigin="anonymous" style={{ width: '100%', height: 'auto', display: 'block' }} />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ============ 图片预加载工具 ============
export async function preloadImages(container: HTMLElement): Promise<void> {
  const images = container.querySelectorAll('img')
  const promises: Promise<void>[] = []
  images.forEach((img) => {
    if (img.complete && img.naturalWidth > 0) return
    promises.push(
      new Promise<void>((resolve) => {
        img.onload = () => resolve()
        img.onerror = () => resolve()
        // 超时保护
        setTimeout(() => resolve(), 3000)
      }),
    )
  })
  await Promise.all(promises)
}
