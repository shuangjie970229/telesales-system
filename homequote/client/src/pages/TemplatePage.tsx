import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, RotateCcw, Save, Trash2, Upload } from 'lucide-react'
import { api, ApiError, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useProjects } from '@/lib/project'
import { useToast } from '@/lib/toast'
import { pct, today } from '@/lib/format'
import {
  Badge,
  Button,
  Card,
  CardHead,
  Confirm,
  Empty,
  Field,
  IconButton,
  Input,
  Loading,
  Money,
  NumberInput,
  PageHeader,
  SectionTitle,
  TableWrap,
  Tabs,
  Toggle,
} from '@/components/ui'
import type {
  ModuleEnvelope,
  Quote,
  QuoteEnvelope,
  QuoteItem,
  QuoteRates,
  QuoteSpace,
  QuoteTemplate,
  TemplateStyle,
} from '@/types'
import { DEFAULT_STYLE, autoTitle, defaultTemplate, itemSubtotal, quoteTotals } from '@shared/calc'

type Scheme = 'A' | 'B'
type DetailKey = 'showIndex' | 'showSpec' | 'showBrand' | 'showRemark' | 'showUnitPrice'

const SCHEME_TABS: Array<{ value: Scheme; label: string }> = [
  { value: 'A', label: '方案 A' },
  { value: 'B', label: '方案 B' },
]

const DETAIL_TOGGLES: Array<{ key: DetailKey; label: string }> = [
  { key: 'showIndex', label: '序号列' },
  { key: 'showSpec', label: '规格列' },
  { key: 'showBrand', label: '品牌列' },
  { key: 'showRemark', label: '备注列' },
  { key: 'showUnitPrice', label: '单价列' },
]

const HEX = /^#[0-9a-fA-F]{6}$/
const safeHex = (value: string) => (HEX.test(value || '') ? value : '#000000')

const cloneStyle = (s: TemplateStyle): TemplateStyle => ({
  ...s,
  watermark: { ...s.watermark },
  logo: { ...s.logo },
  detail: { ...s.detail },
  totalTable: { ...s.totalTable },
  cover: { ...s.cover },
})

const mergeStyle = (base: TemplateStyle, raw: Partial<TemplateStyle> | undefined): TemplateStyle => ({
  ...base,
  ...(raw || {}),
  watermark: { ...base.watermark, ...(raw?.watermark || {}) },
  logo: { ...base.logo, ...(raw?.logo || {}) },
  detail: { ...base.detail, ...(raw?.detail || {}) },
  totalTable: { ...base.totalTable, ...(raw?.totalTable || {}) },
  cover: { ...base.cover, ...(raw?.cover || {}) },
})

const normalizeTemplate = (raw: QuoteTemplate | undefined): QuoteTemplate => {
  const base = defaultTemplate()
  const src = raw || base
  return {
    active: src.active === 'B' ? 'B' : 'A',
    rates: { ...base.rates, ...(src.rates || {}) },
    notes: Array.isArray(src.notes) ? src.notes.map((n) => String(n ?? '')) : base.notes,
    naming: Array.isArray(src.naming)
      ? src.naming.map((r) => ({
          keywords: Array.isArray(r?.keywords) ? r.keywords.map((k) => String(k ?? '')) : [],
          title: String(r?.title ?? ''),
        }))
      : base.naming,
    styles: {
      A: mergeStyle(base.styles.A, src.styles?.A),
      B: mergeStyle(base.styles.B, src.styles?.B),
    },
  }
}

const parseKeywords = (value: string): string[] => value.split(/[,，]/).map((s) => s.trim())
const cleanKeywords = (list: string[]): string[] => list.map((s) => s.trim()).filter(Boolean)
const ratePercent = (rate: number): number => Math.round((Number(rate) || 0) * 1000) / 10
const toRate = (percent: number): number => Number((Math.max(0, percent) / 100).toFixed(6))

const ACCEPT = ['image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES = 8 * 1024 * 1024

const loadImage = (file: File) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片读取失败'))
    }
    img.src = url
  })

/** 按契约压缩：长边 ≤ 1200px，JPEG 质量 0.8（PNG / WEBP 保留透明），尽量控制在 200KB 内 */
const compressImage = async (file: File): Promise<string> => {
  const img = await loadImage(file)
  const alpha = file.type === 'image/png' || file.type === 'image/webp'
  const type = alpha ? 'image/png' : 'image/jpeg'
  const steps: Array<[number, number]> = [
    [1200, 0.8],
    [1000, 0.7],
    [800, 0.6],
    [600, 0.5],
  ]
  let out = ''
  for (const [edge, quality] of steps) {
    const k = Math.min(1, edge / Math.max(img.width, img.height))
    const w = Math.max(1, Math.round(img.width * k))
    const h = Math.max(1, Math.round(img.height * k))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('当前浏览器不支持图片处理')
    if (!alpha) {
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, w, h)
    }
    ctx.drawImage(img, 0, 0, w, h)
    out = canvas.toDataURL(type, quality)
    if (out.length <= 200 * 1024 * 1.37) break
  }
  return out
}

const SAMPLE_GROUPS: Array<{ title: string; items: QuoteItem[] }> = [
  {
    title: '水电工程',
    items: [
      {
        id: 'p1',
        type: 'base',
        cat: '水电工程',
        name: '强弱电布线改造',
        spec: '国标铜芯线',
        unit: '㎡',
        qty: 28,
        price: 96,
        l: 42,
        m: 38,
        brand: '',
        d: '含开槽与封槽',
      },
      {
        id: 'p2',
        type: 'base',
        cat: '水电工程',
        name: '给排水管道改造',
        spec: 'PPR 抗菌管',
        unit: 'm',
        qty: 36,
        price: 58,
        l: 25,
        m: 22,
        brand: '',
        d: '含试压',
      },
    ],
  },
  {
    title: '主材工程',
    items: [
      {
        id: 'p3',
        type: 'main',
        cat: '主材工程',
        name: '实木复合地板',
        spec: '1210×195×15',
        unit: '㎡',
        qty: 16,
        price: 268,
        l: 0,
        m: 180,
        brand: '示例品牌',
        d: '含踢脚线',
      },
      {
        id: 'p4',
        type: 'aux',
        cat: '主材工程',
        name: '净味乳胶漆',
        spec: '5L / 桶',
        unit: '桶',
        qty: 2,
        price: 320,
        l: 0,
        m: 210,
        brand: '示例品牌',
        d: '',
      },
    ],
  },
]

const SAMPLE_SPACES: Record<string, QuoteSpace> = {
  客厅: { area: 28, items: SAMPLE_GROUPS[0].items },
  主卧: { area: 16, items: SAMPLE_GROUPS[1].items },
}

const PAGE_W = 794
const PAGE_H = 1123
const SCALE = 0.6

function TemplatePreview({
  style,
  rates,
  notes,
  naming,
  projectName,
}: {
  style: TemplateStyle
  rates: QuoteRates
  notes: string[]
  naming: Array<{ keywords: string[]; title: string }>
  projectName: string
}) {
  const totals = useMemo(() => quoteTotals({ spaces: SAMPLE_SPACES, rates }), [rates])
  const detail = style.detail

  return (
    <div className="overflow-x-auto">
      <div className="mx-auto" style={{ width: PAGE_W * SCALE, marginBottom: -(PAGE_H * (1 - SCALE)) }}>
        <div
          className="relative bg-white border border-line text-ink"
          style={{
            width: PAGE_W,
            minHeight: PAGE_H,
            transform: `scale(${SCALE})`,
            transformOrigin: 'top left',
            padding: '48px 52px 72px',
          }}
        >
          {style.watermark.text && (
            <div
              className="absolute left-0 right-0 text-center select-none pointer-events-none"
              style={{
                top: `${style.watermark.y}%`,
                fontSize: style.watermark.size,
                color: style.watermark.color,
                lineHeight: 1.1,
              }}
            >
              {style.watermark.text}
            </div>
          )}

          {style.logo.dataUrl && (
            <img
              src={style.logo.dataUrl}
              alt=""
              className="absolute object-contain"
              style={{
                left: 52,
                top: 48,
                height: 44,
                transform: `translate(${style.logo.x}px, ${style.logo.y}px) scale(${style.logo.scale})`,
                transformOrigin: 'left top',
              }}
            />
          )}

          {style.cover.show && (
            <div
              className="relative pb-6 mb-6 border-b"
              style={{ borderColor: style.color, paddingTop: style.logo.dataUrl ? 56 : 0 }}
            >
              <div className="text-[12px] tracking-[0.3em] uppercase" style={{ color: style.color }}>
                {style.coverLabel}
              </div>
              <div className="text-[30px] font-semibold leading-snug mt-2">{style.title}</div>
              {style.coverSub && <div className="text-[13px] text-ink2 mt-1.5">{style.coverSub}</div>}
              <div className="mt-5 grid grid-cols-3 gap-3 text-[12px]">
                <div>
                  <span className="text-ink3">项目名称</span>
                  <div className="text-ink mt-0.5">{projectName}</div>
                </div>
                <div>
                  <span className="text-ink3">报价日期</span>
                  <div className="num mt-0.5">{today()}</div>
                </div>
                <div>
                  <span className="text-ink3">建筑面积</span>
                  <div className="num mt-0.5">120 ㎡</div>
                </div>
              </div>
            </div>
          )}

          {SAMPLE_GROUPS.map((group) => (
            <div key={group.title} className="mb-5">
              <div
                className="flex items-center justify-between gap-3 px-3 py-2"
                style={{ background: style.catBg, color: style.catText }}
              >
                <span className="text-[13px] font-medium">{group.title}</span>
                <span className="text-[12px]">{autoTitle(group.title, naming, style.title)}</span>
              </div>
              <table className="table text-[12px] mt-1">
                <thead>
                  <tr>
                    {detail.showIndex && <th>序号</th>}
                    <th>项目名称</th>
                    {detail.showSpec && <th>规格</th>}
                    {detail.showBrand && <th>品牌</th>}
                    <th>单位</th>
                    <th className="text-right">数量</th>
                    {detail.showUnitPrice && <th className="text-right">单价</th>}
                    <th className="text-right">金额</th>
                    {detail.showRemark && <th>备注</th>}
                  </tr>
                </thead>
                <tbody>
                  {group.items.map((item, index) => (
                    <tr key={item.id}>
                      {detail.showIndex && <td className="num">{index + 1}</td>}
                      <td>{item.name}</td>
                      {detail.showSpec && <td>{item.spec}</td>}
                      {detail.showBrand && <td>{item.brand || '—'}</td>}
                      <td>{item.unit}</td>
                      <td className="num text-right">{item.qty}</td>
                      {detail.showUnitPrice && (
                        <td className="text-right">
                          <Money value={item.price} />
                        </td>
                      )}
                      <td className="text-right">
                        <Money value={itemSubtotal(item)} />
                      </td>
                      {detail.showRemark && <td>{item.d || '—'}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

          {style.totalTable.show && (
            <div className="mb-5 avoid-break">
              <div className="text-[13px] font-medium mb-1.5" style={{ color: style.color }}>
                {style.totalTable.title}
              </div>
              <table className="table text-[12px]">
                <tbody>
                  <tr>
                    <td>工程直接费</td>
                    <td className="text-right">
                      <Money value={totals.subtotal} />
                    </td>
                  </tr>
                  <tr>
                    <td>设计费（{pct(totals.rates.design)}）</td>
                    <td className="text-right">
                      <Money value={totals.designFee} />
                    </td>
                  </tr>
                  <tr>
                    <td>管理费（{pct(totals.rates.mgmt)}）</td>
                    <td className="text-right">
                      <Money value={totals.mgmtFee} />
                    </td>
                  </tr>
                  <tr>
                    <td>折扣（{pct(totals.rates.discount)}）</td>
                    <td className="text-right">
                      <Money value={totals.discount} />
                    </td>
                  </tr>
                  <tr>
                    <td>税金（{pct(totals.rates.tax)}）</td>
                    <td className="text-right">
                      <Money value={totals.tax} />
                    </td>
                  </tr>
                  <tr>
                    <td className="font-medium" style={{ color: style.color }}>
                      合计
                    </td>
                    <td className="text-right font-medium" style={{ color: style.color }}>
                      <Money value={totals.total} />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {notes.length > 0 && (
            <div className="mb-6">
              <div className="text-[13px] font-medium mb-1.5" style={{ color: style.color }}>
                报价说明
              </div>
              <ol className="list-decimal list-inside space-y-1 text-[12px] text-ink2">
                {notes.map((note, index) => (
                  <li key={index}>{note}</li>
                ))}
              </ol>
            </div>
          )}

          <div className="absolute left-[52px] right-[52px] bottom-[36px] pt-2 border-t border-line text-center text-[11px] text-ink3">
            {style.footer}
          </div>
        </div>
      </div>
    </div>
  )
}

function ColorField({
  label,
  hint,
  value,
  onChange,
  disabled,
}: {
  label: string
  hint?: string
  value: string
  onChange: (next: string) => void
  disabled?: boolean
}) {
  return (
    <Field label={label} hint={hint}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={safeHex(value)}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-12 shrink-0 border border-line2 bg-surface p-1 cursor-pointer disabled:cursor-not-allowed"
          style={{ borderRadius: 2 }}
        />
        <Input value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} placeholder="#8C6A43" />
      </div>
    </Field>
  )
}

export default function TemplatePage() {
  const { can } = useAuth()
  const { current } = useProjects()
  const toast = useToast()
  const editable = can('template', 'rw')
  const canQuote = can('quote', 'rw')

  const [tpl, setTpl] = useState<QuoteTemplate | null>(null)
  const [version, setVersion] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [applying, setApplying] = useState(false)
  const [scheme, setScheme] = useState<Scheme>('A')
  const [resetOpen, setResetOpen] = useState(false)
  const [noteDraft, setNoteDraft] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const res = await api.get<ModuleEnvelope<QuoteTemplate>>('/api/modules/qstyle')
      const next = normalizeTemplate(res.data)
      setTpl(next)
      setVersion(res.version)
      setScheme(next.active)
    } catch (err) {
      setLoadError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const save = async () => {
    if (!tpl || !editable) return
    const payload: QuoteTemplate = {
      ...tpl,
      naming: tpl.naming.map((r) => ({ ...r, keywords: cleanKeywords(r.keywords) })),
    }
    setSaving(true)
    try {
      const res = await api.put<ModuleEnvelope<QuoteTemplate>>('/api/modules/qstyle', { data: payload, version })
      const next = normalizeTemplate(res.data)
      setTpl(next)
      setVersion(res.version)
      toast.ok('报价模板已保存')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CONFLICT') {
        toast.err('数据已被他人更新，已重新拉取最新数据')
        await load()
      } else {
        toast.err(errorMessage(err))
      }
    } finally {
      setSaving(false)
    }
  }

  const patchStyle = (patch: (s: TemplateStyle) => TemplateStyle) => {
    setTpl((prev) => {
      if (!prev) return prev
      const next = patch(prev.styles[scheme])
      return { ...prev, styles: scheme === 'A' ? { ...prev.styles, A: next } : { ...prev.styles, B: next } }
    })
  }

  const setWatermark = (patch: Partial<TemplateStyle['watermark']>) =>
    patchStyle((s) => ({ ...s, watermark: { ...s.watermark, ...patch } }))
  const setLogo = (patch: Partial<TemplateStyle['logo']>) => patchStyle((s) => ({ ...s, logo: { ...s.logo, ...patch } }))
  const setDetailKey = (key: DetailKey, value: boolean) =>
    patchStyle((s) => {
      const detail = { ...s.detail }
      detail[key] = value
      return { ...s, detail }
    })

  const setRate = (key: keyof QuoteRates, percent: number) => {
    setTpl((prev) => {
      if (!prev) return prev
      const rates = { ...prev.rates }
      rates[key] = toRate(percent)
      return { ...prev, rates }
    })
  }

  const setNote = (index: number, value: string) =>
    setTpl((prev) => (prev ? { ...prev, notes: prev.notes.map((n, i) => (i === index ? value : n)) } : prev))

  const addNote = () => {
    const value = noteDraft.trim()
    if (!value) {
      toast.err('请先填写说明内容')
      return
    }
    setTpl((prev) => (prev ? { ...prev, notes: [...prev.notes, value] } : prev))
    setNoteDraft('')
  }

  const removeNote = (index: number) =>
    setTpl((prev) => (prev ? { ...prev, notes: prev.notes.filter((_, i) => i !== index) } : prev))

  const moveNote = (index: number, dir: -1 | 1) =>
    setTpl((prev) => {
      if (!prev) return prev
      const target = index + dir
      if (target < 0 || target >= prev.notes.length) return prev
      const notes = [...prev.notes]
      const [moved] = notes.splice(index, 1)
      notes.splice(target, 0, moved)
      return { ...prev, notes }
    })

  const setNaming = (index: number, patch: { keywords?: string[]; title?: string }) =>
    setTpl((prev) =>
      prev ? { ...prev, naming: prev.naming.map((r, i) => (i === index ? { ...r, ...patch } : r)) } : prev,
    )

  const addNaming = () =>
    setTpl((prev) => (prev ? { ...prev, naming: [...prev.naming, { keywords: [], title: '' }] } : prev))

  const removeNaming = (index: number) =>
    setTpl((prev) => (prev ? { ...prev, naming: prev.naming.filter((_, i) => i !== index) } : prev))

  const onPickLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!ACCEPT.includes(file.type)) {
      toast.err('仅支持 JPG / PNG / WEBP 图片')
      return
    }
    if (file.size > MAX_BYTES) {
      toast.err('图片大小不能超过 8MB')
      return
    }
    try {
      const dataUrl = await compressImage(file)
      setLogo({ dataUrl })
      toast.ok('LOGO 已载入，保存后生效')
    } catch (err) {
      toast.err(errorMessage(err))
    }
  }

  const applyRates = async () => {
    if (!tpl || !current) return
    setApplying(true)
    try {
      const res = await api.get<QuoteEnvelope>(`/api/quotes/${current.id}`)
      const next: Quote = { ...res.data, rates: { ...tpl.rates } }
      await api.put<QuoteEnvelope>(`/api/quotes/${current.id}`, { data: next, version: res.version })
      toast.ok(`已把费率应用到「${current.name}」的报价单`)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CONFLICT') toast.err('报价单已被他人更新，请重新应用')
      else toast.err(errorMessage(err))
    } finally {
      setApplying(false)
    }
  }

  const sectionActions = (onReset: () => void) =>
    editable ? (
      <>
        <Button size="sm" onClick={onReset}>
          重置
        </Button>
        <Button size="sm" variant="primary" loading={saving} onClick={() => void save()}>
          保存
        </Button>
      </>
    ) : null

  if (loading) return <Loading text="正在加载报价模板" />

  if (!tpl || loadError) {
    return (
      <Empty
        title="报价模板加载失败"
        desc={loadError || '请稍后重试'}
        action={<Button onClick={() => void load()}>重新加载</Button>}
      />
    )
  }

  const style = tpl.styles[scheme]

  return (
    <div>
      <PageHeader
        eyebrow="QUOTE TEMPLATE"
        title="报价模板"
        desc="配置两套报价单样式、默认费率、报价说明与标题自动命名规则，右侧预览随配置即时更新。"
        actions={
          <>
            <Button onClick={() => setResetOpen(true)} disabled={!editable}>
              <RotateCcw className="w-3.5 h-3.5" />
              恢复默认样式
            </Button>
            <Button variant="primary" loading={saving} disabled={!editable} onClick={() => void save()}>
              <Save className="w-3.5 h-3.5" />
              保存
            </Button>
          </>
        }
      />

      {!editable && (
        <div className="mb-4 border border-line2 bg-surface2 px-3.5 py-2.5 text-[13px] text-ink2">
          当前为只读权限，可查看模板与预览；如需编辑，请联系主账号在「团队管理」中开通模板管理的写入权限。
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-6 space-y-4 min-w-0">
          <Card>
            <CardHead title="模板方案" desc="两套样式可分别编辑，报价单按「当前方案」出图。" />
            <div className="p-4">
              <Tabs items={SCHEME_TABS} value={scheme} onChange={setScheme} />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[13px] text-ink2">
                  当前方案：<span className="text-ink font-medium">方案 {tpl.active}</span>
                  {tpl.active === scheme && <Badge tone="accent">正在编辑</Badge>}
                </div>
                <Button
                  size="sm"
                  variant="accent"
                  disabled={!editable || tpl.active === scheme}
                  onClick={() => setTpl((prev) => (prev ? { ...prev, active: scheme } : prev))}
                >
                  设为当前方案
                </Button>
              </div>
            </div>
          </Card>

          <SectionTitle>样式配置</SectionTitle>

          <Card>
            <CardHead
              title="颜色"
              desc="强调色用于标题与合计，分类标题栏用于每个分类的抬头。"
              actions={sectionActions(() =>
                patchStyle((s) => ({
                  ...s,
                  color: DEFAULT_STYLE.color,
                  catBg: DEFAULT_STYLE.catBg,
                  catText: DEFAULT_STYLE.catText,
                })),
              )}
            />
            <div className="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <ColorField
                label="全局强调色"
                value={style.color}
                disabled={!editable}
                onChange={(v) => patchStyle((s) => ({ ...s, color: v }))}
              />
              <ColorField
                label="分类栏背景"
                value={style.catBg}
                disabled={!editable}
                onChange={(v) => patchStyle((s) => ({ ...s, catBg: v }))}
              />
              <ColorField
                label="分类栏文字"
                value={style.catText}
                disabled={!editable}
                onChange={(v) => patchStyle((s) => ({ ...s, catText: v }))}
              />
            </div>
          </Card>

          <Card>
            <CardHead
              title="标题与页脚文案"
              actions={sectionActions(() =>
                patchStyle((s) => ({
                  ...s,
                  title: DEFAULT_STYLE.title,
                  coverLabel: DEFAULT_STYLE.coverLabel,
                  coverSub: DEFAULT_STYLE.coverSub,
                  footer: DEFAULT_STYLE.footer,
                })),
              )}
            />
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="报价单标题">
                <Input
                  value={style.title}
                  disabled={!editable}
                  onChange={(e) => patchStyle((s) => ({ ...s, title: e.target.value }))}
                />
              </Field>
              <Field label="封面标签">
                <Input
                  value={style.coverLabel}
                  disabled={!editable}
                  onChange={(e) => patchStyle((s) => ({ ...s, coverLabel: e.target.value }))}
                />
              </Field>
              <Field label="封面副标题" hint="留空则不显示">
                <Input
                  value={style.coverSub}
                  disabled={!editable}
                  onChange={(e) => patchStyle((s) => ({ ...s, coverSub: e.target.value }))}
                />
              </Field>
              <Field label="页脚">
                <Input
                  value={style.footer}
                  disabled={!editable}
                  onChange={(e) => patchStyle((s) => ({ ...s, footer: e.target.value }))}
                />
              </Field>
            </div>
          </Card>

          <Card>
            <CardHead
              title="封面与总价表"
              actions={sectionActions(() =>
                patchStyle((s) => ({
                  ...s,
                  cover: { ...DEFAULT_STYLE.cover },
                  totalTable: { ...DEFAULT_STYLE.totalTable },
                })),
              )}
            />
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13px] text-ink">显示封面</div>
                  <div className="text-[12px] text-ink3">关闭后报价单直接从分类明细开始</div>
                </div>
                <Toggle
                  checked={style.cover.show}
                  disabled={!editable}
                  onChange={(v) => patchStyle((s) => ({ ...s, cover: { ...s.cover, show: v } }))}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13px] text-ink">显示总价表</div>
                  <div className="text-[12px] text-ink3">汇总直接费、设计费、管理费、折扣与税金</div>
                </div>
                <Toggle
                  checked={style.totalTable.show}
                  disabled={!editable}
                  onChange={(v) => patchStyle((s) => ({ ...s, totalTable: { ...s.totalTable, show: v } }))}
                />
              </div>
              <Field label="总价表标题">
                <Input
                  value={style.totalTable.title}
                  disabled={!editable || !style.totalTable.show}
                  onChange={(e) =>
                    patchStyle((s) => ({ ...s, totalTable: { ...s.totalTable, title: e.target.value } }))
                  }
                />
              </Field>
            </div>
          </Card>

          <Card>
            <CardHead
              title="明细列显隐"
              desc="控制报价明细表中哪些列参与打印。"
              actions={sectionActions(() => patchStyle((s) => ({ ...s, detail: { ...DEFAULT_STYLE.detail } })))}
            />
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {DETAIL_TOGGLES.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-3 border border-line px-3 py-2"
                  style={{ borderRadius: 2 }}
                >
                  <span className="text-[13px] text-ink">{item.label}</span>
                  <Toggle
                    checked={style.detail[item.key]}
                    disabled={!editable}
                    onChange={(v) => setDetailKey(item.key, v)}
                  />
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHead
              title="水印"
              desc="文字留空则不显示水印。"
              actions={sectionActions(() => patchStyle((s) => ({ ...s, watermark: { ...DEFAULT_STYLE.watermark } })))}
            />
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="水印文字" className="sm:col-span-2">
                <Input
                  value={style.watermark.text}
                  disabled={!editable}
                  placeholder="例如：内部核算"
                  onChange={(e) => setWatermark({ text: e.target.value })}
                />
              </Field>
              <Field label="字号（px）">
                <NumberInput
                  value={style.watermark.size}
                  step="1"
                  min={12}
                  max={400}
                  disabled={!editable}
                  onChange={(v) => setWatermark({ size: v })}
                />
              </Field>
              <Field label="上下位置（%）" hint="0 贴近页顶，100 贴近页底">
                <NumberInput
                  value={style.watermark.y}
                  step="1"
                  min={0}
                  max={100}
                  disabled={!editable}
                  onChange={(v) => setWatermark({ y: v })}
                />
              </Field>
              <ColorField
                label="水印颜色"
                value={style.watermark.color}
                disabled={!editable}
                onChange={(v) => setWatermark({ color: v })}
              />
            </div>
          </Card>

          <Card>
            <CardHead
              title="LOGO"
              desc="支持 JPG / PNG / WEBP，单张不超过 8MB，上传后自动压缩。"
              actions={sectionActions(() => patchStyle((s) => ({ ...s, logo: { ...DEFAULT_STYLE.logo } })))}
            />
            <div className="p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="h-16 w-32 border border-line bg-surface2 flex items-center justify-center overflow-hidden">
                  {style.logo.dataUrl ? (
                    <img src={style.logo.dataUrl} alt="LOGO" className="max-h-full max-w-full object-contain" />
                  ) : (
                    <span className="text-[12px] text-ink3">未上传</span>
                  )}
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void onPickLogo(e)}
                />
                <div className="flex items-center gap-2">
                  <Button size="sm" disabled={!editable} onClick={() => fileRef.current?.click()}>
                    <Upload className="w-3.5 h-3.5" />
                    上传图片
                  </Button>
                  <Button
                    size="sm"
                    disabled={!editable || !style.logo.dataUrl}
                    onClick={() => setLogo({ dataUrl: '', scale: 1, x: 0, y: 0 })}
                  >
                    重置
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Field label="缩放" hint="1 为原始大小">
                  <NumberInput
                    value={style.logo.scale}
                    step="0.05"
                    min={0.2}
                    max={3}
                    disabled={!editable}
                    onChange={(v) => setLogo({ scale: v })}
                  />
                </Field>
                <Field label="左右偏移（px）">
                  <NumberInput
                    value={style.logo.x}
                    step="1"
                    disabled={!editable}
                    onChange={(v) => setLogo({ x: v })}
                  />
                </Field>
                <Field label="上下偏移（px）">
                  <NumberInput
                    value={style.logo.y}
                    step="1"
                    disabled={!editable}
                    onChange={(v) => setLogo({ y: v })}
                  />
                </Field>
              </div>
            </div>
          </Card>

          <SectionTitle>费率与说明</SectionTitle>

          <Card>
            <CardHead title="费率默认值" desc="新建报价单默认采用这组费率；界面按百分比展示，保存为小数。" />
            <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Field label="设计费率（%）">
                <NumberInput
                  value={ratePercent(tpl.rates.design)}
                  step="0.1"
                  min={0}
                  max={100}
                  disabled={!editable}
                  onChange={(v) => setRate('design', v)}
                />
              </Field>
              <Field label="管理费率（%）">
                <NumberInput
                  value={ratePercent(tpl.rates.mgmt)}
                  step="0.1"
                  min={0}
                  max={100}
                  disabled={!editable}
                  onChange={(v) => setRate('mgmt', v)}
                />
              </Field>
              <Field label="税率（%）">
                <NumberInput
                  value={ratePercent(tpl.rates.tax)}
                  step="0.1"
                  min={0}
                  max={100}
                  disabled={!editable}
                  onChange={(v) => setRate('tax', v)}
                />
              </Field>
              <Field label="折扣（%）">
                <NumberInput
                  value={ratePercent(tpl.rates.discount)}
                  step="0.1"
                  min={0}
                  max={100}
                  disabled={!editable}
                  onChange={(v) => setRate('discount', v)}
                />
              </Field>
            </div>
            <div className="px-4 pb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="text-[12px] text-ink3">
                {current ? `当前项目：${current.name}` : '尚未选择项目，无法应用'}
                {!canQuote && ' · 需要客户报价的写入权限'}
              </div>
              <Button
                size="sm"
                variant="accent"
                loading={applying}
                disabled={!editable || !current || !canQuote}
                onClick={() => void applyRates()}
              >
                应用到当前项目报价
              </Button>
            </div>
          </Card>

          <Card>
            <CardHead title="报价说明" desc="按顺序打印在报价单末尾。" />
            <div className="p-4 space-y-2">
              {tpl.notes.length === 0 && <div className="text-[12px] text-ink3">暂无说明，可在下方添加第一条。</div>}
              {tpl.notes.map((note, index) => (
                <div key={index} className="flex items-start gap-2">
                  <span className="num text-[12px] text-ink3 w-5 pt-2 shrink-0">{index + 1}</span>
                  <Input value={note} disabled={!editable} onChange={(e) => setNote(index, e.target.value)} />
                  <IconButton title="上移" disabled={!editable || index === 0} onClick={() => moveNote(index, -1)}>
                    <ArrowUp className="w-3.5 h-3.5" />
                  </IconButton>
                  <IconButton
                    title="下移"
                    disabled={!editable || index === tpl.notes.length - 1}
                    onClick={() => moveNote(index, 1)}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </IconButton>
                  <IconButton title="删除" disabled={!editable} onClick={() => removeNote(index)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </IconButton>
                </div>
              ))}
              <div className="flex items-center gap-2 pt-1">
                <Input
                  value={noteDraft}
                  disabled={!editable}
                  placeholder="新增一条说明"
                  onChange={(e) => setNoteDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addNote()
                    }
                  }}
                />
                <Button size="sm" disabled={!editable} onClick={addNote}>
                  <Plus className="w-3.5 h-3.5" />
                  添加
                </Button>
              </div>
            </div>
          </Card>

          <SectionTitle>标题自动命名</SectionTitle>

          <Card>
            <CardHead
              title="命名规则"
              desc="按分类标题栏文字命中关键词后改写右上角标题；自上而下命中第一条规则即生效。"
            />
            <div className="p-4">
              <TableWrap>
                <table className="table">
                  <thead>
                    <tr>
                      <th className="w-[45%]">关键词（逗号分隔）</th>
                      <th>改写后的标题</th>
                      <th className="w-12" />
                    </tr>
                  </thead>
                  <tbody>
                    {tpl.naming.length === 0 && (
                      <tr>
                        <td colSpan={3} className="text-[12px] text-ink3">
                          暂无规则，分类栏右上角将直接使用报价单标题。
                        </td>
                      </tr>
                    )}
                    {tpl.naming.map((rule, index) => (
                      <tr key={index}>
                        <td>
                          <Input
                            small
                            value={rule.keywords.join(', ')}
                            disabled={!editable}
                            placeholder="例如：水电, 给排水"
                            onChange={(e) => setNaming(index, { keywords: parseKeywords(e.target.value) })}
                          />
                        </td>
                        <td>
                          <Input
                            small
                            value={rule.title}
                            disabled={!editable}
                            placeholder="例如：水电工程报价清单"
                            onChange={(e) => setNaming(index, { title: e.target.value })}
                          />
                        </td>
                        <td>
                          <IconButton title="删除规则" disabled={!editable} onClick={() => removeNaming(index)}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </IconButton>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
              <div className="mt-3">
                <Button size="sm" disabled={!editable} onClick={addNaming}>
                  <Plus className="w-3.5 h-3.5" />
                  新增规则
                </Button>
              </div>
            </div>
          </Card>
        </div>

        <div className="xl:col-span-6 xl:sticky xl:top-4 min-w-0 no-print">
          <Card>
            <CardHead title="实时预览" desc={`方案 ${scheme} · A4 缩略样例，随配置即时变化`} />
            <div className="p-4 bg-paper">
              <TemplatePreview
                style={style}
                rates={tpl.rates}
                notes={tpl.notes}
                naming={tpl.naming}
                projectName={current?.name || '示例项目'}
              />
            </div>
          </Card>
        </div>
      </div>

      <Confirm
        open={resetOpen}
        title="恢复默认样式"
        message={`将把方案 ${scheme} 的全部样式恢复为系统默认值，未保存的修改会丢失。`}
        confirmText="恢复默认"
        danger
        onCancel={() => setResetOpen(false)}
        onConfirm={() => {
          patchStyle(() => cloneStyle(DEFAULT_STYLE))
          setResetOpen(false)
          toast.push(`方案 ${scheme} 已恢复默认样式，保存后生效`)
        }}
      />
    </div>
  )
}
