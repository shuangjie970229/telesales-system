import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useProjects } from '@/lib/project'
import { useToast } from '@/lib/toast'
import { fmtDate, money, pct } from '@/lib/format'
import { Button, Empty, Loading, PageHeader } from '@/components/ui'
import { PrintSheet, PrintToolbar, usePrint } from '@/components/Print'
import type { ModuleEnvelope, Quote, QuoteEnvelope, QuoteItem, QuoteTemplate, QuoteTotals, TemplateStyle } from '@/types'
import { DEFAULT_STYLE, autoTitle, defaultTemplate, itemSubtotal, num, quoteTotals, round2 } from '@shared/calc'

const SCALES = [1, 0.9, 0.8]

interface DetailRow {
  item: QuoteItem
  space: string
}

interface DetailSection {
  title: string
  area: number
  rows: DetailRow[]
  subtotal: number
}

function SheetPage({
  style,
  first,
  children,
}: {
  style: TemplateStyle
  first?: boolean
  children: ReactNode
}) {
  const wm = style.watermark
  return (
    <section className="relative" style={first ? undefined : { breakBefore: 'page' }}>
      {wm.text && (
        <div
          aria-hidden
          className="pointer-events-none select-none absolute inset-x-0 text-center"
          style={{ top: `${num(wm.y)}%`, fontSize: num(wm.size, 120), color: wm.color, lineHeight: 1 }}
        >
          {wm.text}
        </div>
      )}
      <div className="relative">{children}</div>
    </section>
  )
}

function DetailTable({ style, rows, showSpace }: { style: TemplateStyle; rows: DetailRow[]; showSpace?: boolean }) {
  const d = style.detail
  const colCount =
    4 + (d.showIndex ? 1 : 0) + (d.showSpec ? 1 : 0) + (d.showBrand ? 1 : 0) + (d.showUnitPrice ? 1 : 0) + (d.showRemark ? 1 : 0)
  return (
    <table className="table">
      <thead>
        <tr>
          {d.showIndex && <th className="w-10">序号</th>}
          <th>名称</th>
          {d.showSpec && <th>规格</th>}
          {d.showBrand && <th>品牌</th>}
          <th className="w-14">单位</th>
          <th className="w-16">数量</th>
          {d.showUnitPrice && <th className="w-20">单价</th>}
          <th className="w-24">小计</th>
          {d.showRemark && <th>说明</th>}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 && (
          <tr>
            <td colSpan={colCount} className="text-center text-ink3 py-4">
              暂无条目
            </td>
          </tr>
        )}
        {rows.map(({ item, space }, idx) => (
          <tr key={`${space}-${item.id}-${idx}`}>
            {d.showIndex && <td className="num text-ink3">{idx + 1}</td>}
            <td>
              {item.name || '—'}
              {showSpace && <span className="text-[11px] text-ink3 ml-1.5">（{space}）</span>}
              <div className="text-[11px] text-ink3">{item.cat || '未分类'}</div>
            </td>
            {d.showSpec && <td className="text-ink2">{item.spec || '—'}</td>}
            {d.showBrand && <td className="text-ink2">{item.brand || '—'}</td>}
            <td className="text-ink2">{item.unit || '—'}</td>
            <td className="num">{num(item.qty)}</td>
            {d.showUnitPrice && <td className="money text-right">{money(item.price)}</td>}
            <td className="money text-right">{money(itemSubtotal(item))}</td>
            {d.showRemark && <td className="text-ink2">{item.d || '—'}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function QuotePreviewPage() {
  const [params] = useSearchParams()
  const { currentId } = useProjects()
  const projectId = params.get('projectId') || currentId
  const navigate = useNavigate()
  const toast = useToast()
  const print = usePrint()

  const [quote, setQuote] = useState<Quote | null>(null)
  const [totals, setTotals] = useState<QuoteTotals | null>(null)
  const [template, setTemplate] = useState<QuoteTemplate>(() => defaultTemplate())
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [scale, setScale] = useState(1)

  const load = useCallback(async () => {
    if (!projectId) return
    setLoading(true)
    setFailed(false)
    try {
      const [res, tpl] = await Promise.all([
        api.get<QuoteEnvelope>(`/api/quotes/${projectId}`),
        api.get<ModuleEnvelope<QuoteTemplate>>('/api/modules/qstyle').catch(() => null),
      ])
      setQuote(res.data)
      setTotals(res.totals || quoteTotals(res.data))
      if (tpl?.data) setTemplate(tpl.data)
    } catch (err) {
      setFailed(true)
      toast.err(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [projectId, toast])

  useEffect(() => {
    void load()
  }, [load])

  const style = useMemo<TemplateStyle>(() => {
    const raw = template?.styles?.[quote?.template || 'A'] || DEFAULT_STYLE
    return {
      ...DEFAULT_STYLE,
      ...raw,
      watermark: { ...DEFAULT_STYLE.watermark, ...(raw.watermark || {}) },
      logo: { ...DEFAULT_STYLE.logo, ...(raw.logo || {}) },
      detail: { ...DEFAULT_STYLE.detail, ...(raw.detail || {}) },
      totalTable: { ...DEFAULT_STYLE.totalTable, ...(raw.totalTable || {}) },
      cover: { ...DEFAULT_STYLE.cover, ...(raw.cover || {}) },
    }
  }, [template, quote?.template])

  const sections = useMemo<DetailSection[]>(() => {
    if (!quote) return []
    if (quote.arrange === 'craft') {
      const map = new Map<string, DetailRow[]>()
      for (const [spaceName, sp] of Object.entries(quote.spaces || {})) {
        for (const it of sp?.items || []) {
          const cat = it.cat || '未分类'
          const list = map.get(cat) || []
          list.push({ item: it, space: spaceName })
          map.set(cat, list)
        }
      }
      return [...map.entries()].map(([cat, rows]) => ({
        title: cat,
        area: 0,
        rows,
        subtotal: round2(rows.reduce((s, r) => s + itemSubtotal(r.item), 0)),
      }))
    }
    return Object.entries(quote.spaces || {}).map(([name, sp]) => {
      const rows = (sp?.items || []).map((item) => ({ item, space: name }))
      return {
        title: name,
        area: num(sp?.area),
        rows,
        subtotal: round2(rows.reduce((s, r) => s + itemSubtotal(r.item), 0)),
      }
    })
  }, [quote])

  const naming = template?.naming || []

  if (!projectId) {
    return (
      <div>
        <PageHeader eyebrow="QUOTE PREVIEW" title="报价单打印预览" desc="A4 竖版输出，可直接打印或另存为 PDF。" />
        <Empty
          title="尚未选择项目"
          desc="先在工程项目里选择或新建一个项目，再回来预览报价单。"
          action={
            <Button variant="primary" onClick={() => navigate('/projects')}>
              去新建项目
            </Button>
          }
        />
      </div>
    )
  }

  if (loading && !quote) return <Loading text="正在生成预览" />

  if (!quote || !totals) {
    return (
      <div>
        <PageHeader eyebrow="QUOTE PREVIEW" title="报价单打印预览" desc="A4 竖版输出，可直接打印或另存为 PDF。" />
        <Empty
          title={failed ? '报价单读取失败' : '暂无报价单'}
          desc="可能是网络波动，或当前账号没有该项目的访问权限。"
          action={<Button onClick={() => void load()}>重新加载</Button>}
        />
      </div>
    )
  }

  const meta = quote.meta || ({} as Quote['meta'])
  const notes = quote.notes || []
  const coverRows: Array<[string, string]> = [
    ['项目名称', meta.projectName || '—'],
    ['业主', meta.owner || '—'],
    ['报价编号', meta.quoteNo || '—'],
    ['报价日期', fmtDate(meta.quoteDate)],
    ['建筑面积', `${num(meta.buildArea)}㎡`],
    ['设计师', meta.designer || '—'],
  ]

  return (
    <div>
      <style>{'@media print { .hq-sheet-zoom { zoom: 1 !important; } }'}</style>
      <PageHeader
        eyebrow="QUOTE PREVIEW"
        title="报价单打印预览"
        desc="A4 竖版输出；打印或导出 PDF 时会自动按 100% 排版。"
        actions={
          <PrintToolbar
            onPrint={() => print()}
            extra={
              <>
                <Button size="sm" onClick={() => navigate('/quote')}>
                  <ArrowLeft className="w-3.5 h-3.5" />
                  返回编辑
                </Button>
                <div className="flex items-center gap-1">
                  {SCALES.map((s) => (
                    <Button
                      key={s}
                      size="sm"
                      variant={scale === s ? 'primary' : 'ghost'}
                      onClick={() => setScale(s)}
                    >
                      {Math.round(s * 100)}%
                    </Button>
                  ))}
                </div>
              </>
            }
          />
        }
      />

      <div className="overflow-x-auto pb-10">
        <div className="hq-sheet-zoom" style={{ zoom: scale }}>
          <PrintSheet>
            {style.cover.show && (
              <>
                <SheetPage style={style} first>
                  <div className="min-h-[240mm] flex flex-col">
                    {style.logo.dataUrl && (
                      <img
                        src={style.logo.dataUrl}
                        alt=""
                        className="object-contain"
                        style={{
                          height: `${40 * num(style.logo.scale, 1)}px`,
                          transform: `translate(${num(style.logo.x)}px, ${num(style.logo.y)}px)`,
                        }}
                      />
                    )}
                    <div className="mt-20">
                      <div className="text-[12px] tracking-[0.3em] uppercase" style={{ color: style.color }}>
                        {style.coverLabel}
                      </div>
                      <h1 className="text-[34px] leading-tight font-semibold text-ink mt-3">{style.title}</h1>
                      {style.coverSub && <div className="text-[13px] text-ink2 mt-2">{style.coverSub}</div>}
                      <div className="mt-6 h-px w-16" style={{ background: style.color }} />
                    </div>
                    <dl className="mt-auto grid grid-cols-2 gap-x-10 gap-y-3 pt-6 border-t border-line text-[13px]">
                      {coverRows.map(([label, value]) => (
                        <div key={label} className="flex items-baseline justify-between gap-4">
                          <dt className="text-ink3 shrink-0">{label}</dt>
                          <dd className="text-ink text-right">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </SheetPage>
                <div className="no-print border-t border-dashed border-line2 my-8" />
              </>
            )}

            <SheetPage style={style} first={!style.cover.show}>
              {sections.length === 0 ? (
                <div className="py-16 text-center text-[13px] text-ink3">该报价单暂无明细</div>
              ) : (
                sections.map((section, idx) => (
                  <div key={section.title} className={idx === 0 ? '' : 'mt-7'}>
                    <div
                      className="flex items-center justify-between gap-4 px-3 py-2"
                      style={{ background: style.catBg, color: style.catText }}
                    >
                      <span className="text-[14px] font-medium">
                        {section.title}
                        {section.area > 0 && <span className="text-[12px] num ml-2">{section.area}㎡</span>}
                      </span>
                      <span className="text-[12px]">
                        {autoTitle(section.title, naming, `${section.title}报价清单`)}
                      </span>
                    </div>
                    <DetailTable style={style} rows={section.rows} showSpace={quote.arrange === 'craft'} />
                    <div className="flex items-baseline justify-end gap-3 px-3 py-2 text-[12px] text-ink2 border border-t-0 border-line">
                      <span>小计</span>
                      <span className="money text-ink">{money(section.subtotal)}</span>
                    </div>
                  </div>
                ))
              )}
            </SheetPage>

            <div className="no-print border-t border-dashed border-line2 my-8" />

            <SheetPage style={style}>
              {style.totalTable.show && (
                <div className="avoid-break">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="inline-block w-1 h-3.5" style={{ background: style.color }} />
                    <h2 className="text-[14px] font-medium text-ink">{style.totalTable.title}</h2>
                  </div>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>项目</th>
                        <th className="w-24">面积</th>
                        <th className="w-32 text-right">金额（元）</th>
                      </tr>
                    </thead>
                    <tbody>
                      {totals.spaces.map((sp) => (
                        <tr key={sp.name}>
                          <td>{sp.name}</td>
                          <td className="num text-ink2">{num(sp.area)}㎡</td>
                          <td className="money text-right">{money(sp.subtotal)}</td>
                        </tr>
                      ))}
                      <tr>
                        <td className="font-medium text-ink">直接费合计</td>
                        <td />
                        <td className="money text-right font-medium">{money(totals.subtotal)}</td>
                      </tr>
                      <tr>
                        <td>
                          设计费<span className="text-[11px] text-ink3 num ml-1.5">{pct(totals.rates.design)}</span>
                        </td>
                        <td />
                        <td className="money text-right">{money(totals.designFee)}</td>
                      </tr>
                      <tr>
                        <td>
                          管理费<span className="text-[11px] text-ink3 num ml-1.5">{pct(totals.rates.mgmt)}</span>
                        </td>
                        <td />
                        <td className="money text-right">{money(totals.mgmtFee)}</td>
                      </tr>
                      <tr>
                        <td>
                          折扣<span className="text-[11px] text-ink3 num ml-1.5">{pct(totals.rates.discount)}</span>
                        </td>
                        <td />
                        <td className="money text-right">{money(totals.discount)}</td>
                      </tr>
                      <tr>
                        <td>
                          税金<span className="text-[11px] text-ink3 num ml-1.5">{pct(totals.rates.tax)}</span>
                        </td>
                        <td />
                        <td className="money text-right">{money(totals.tax)}</td>
                      </tr>
                      <tr>
                        <td className="font-semibold text-ink">总计</td>
                        <td />
                        <td className="money text-right font-semibold" style={{ color: style.color }}>
                          {money(totals.total)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {notes.length > 0 && (
                <div className="mt-8 avoid-break">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="inline-block w-1 h-3.5" style={{ background: style.color }} />
                    <h2 className="text-[14px] font-medium text-ink">报价说明</h2>
                  </div>
                  <ol className="space-y-1.5 text-[12px] text-ink2 leading-relaxed">
                    {notes.map((note, idx) => (
                      <li key={`${idx}-${note}`} className="flex gap-2">
                        <span className="num text-ink3 shrink-0">{idx + 1}.</span>
                        <span>{note}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {style.footer && (
                <div className="mt-10 pt-3 border-t border-line text-[11px] text-ink3 text-center">{style.footer}</div>
              )}
            </SheetPage>
          </PrintSheet>
        </div>
      </div>
    </div>
  )
}
