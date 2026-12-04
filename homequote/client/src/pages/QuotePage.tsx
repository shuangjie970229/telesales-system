import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import * as XLSX from 'xlsx'
import { Download, History, Home, Pencil, Plus, Printer, Save, Search, Trash2, Upload } from 'lucide-react'
import { ApiError, api, errorMessage, qs } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useProjects } from '@/lib/project'
import { useToast } from '@/lib/toast'
import { fmtDateTime, pct, today, toNumber, uid } from '@/lib/format'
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
  Modal,
  Money,
  NumberInput,
  PageHeader,
  SectionTitle,
  Select,
  TableWrap,
  Tabs,
  Textarea,
} from '@/components/ui'
import type {
  AuxMaterialItem,
  BasePriceItem,
  MainMaterialItem,
  ModuleEnvelope,
  Quote,
  QuoteEnvelope,
  QuoteItem,
  QuoteRates,
  QuoteSpace,
  QuoteStructure,
  QuoteTotals,
  QuoteVersionItem,
} from '@/types'
import type { RoomConfig } from '@shared/calc'
import {
  DEFAULT_RATES,
  DEFAULT_ROOMS,
  applyStructure,
  isFloorItem,
  itemCost,
  itemSubtotal,
  num,
  quoteTotals,
  round2,
  structureSpaces,
} from '@shared/calc'

const TYPE_LABEL: Record<QuoteItem['type'], string> = {
  base: '基础工程',
  main: '主材',
  aux: '辅材',
  custom: '自定义',
}

const RATE_FIELDS: Array<{ key: keyof QuoteRates; label: string; hint: string }> = [
  { key: 'design', label: '设计费率', hint: '按直接费比例计取' },
  { key: 'mgmt', label: '管理费率', hint: '按直接费比例计取' },
  { key: 'tax', label: '税率', hint: '按税前合计计取' },
  { key: 'discount', label: '折扣', hint: '按直接费比例扣减' },
]

const HEADER_SPACE = ['空间', '房间', 'space']
const HEADER_NAME = ['项目名称', '名称', '项目', 'name']
const HEADER_QTY = ['数量', '工程量', 'qty']

const normHeader = (value: unknown): string => String(value ?? '').trim().toLowerCase().replace(/\s+/g, '')

const pickHeader = (headers: string[], keys: string[]): string | undefined => {
  for (const key of keys) {
    const hit = headers.find((h) => normHeader(h) === key)
    if (hit) return hit
  }
  return undefined
}

const percentValue = (rate: unknown): number => Number((num(rate) * 100).toFixed(2))

type LibKey = 'base' | 'main' | 'aux'
type PickerTab = LibKey | 'custom'

interface LibRow {
  id: string
  cat: string
  name: string
  spec: string
  unit: string
  price: number
  brand?: string
}

interface ImportRow {
  space: string
  name: string
  qty: number
}

interface ImportPreview {
  fileName: string
  headers: string[]
  matched: { space?: string; name?: string; qty?: string }
  ignored: string[]
  rows: ImportRow[]
  invalid: number
}

interface VersionDetail {
  id: string
  quoteVersion?: number
  data: Quote
  totals: QuoteTotals
  note: string
  username: string
  createdAt: string
}

function SumRow({
  label,
  value,
  hint,
  strong,
}: {
  label: ReactNode
  value: ReactNode
  hint?: ReactNode
  strong?: boolean
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className={strong ? 'text-ink font-medium' : 'text-ink2'}>
        {label}
        {hint && <span className="text-[11px] text-ink3 ml-1.5 num">{hint}</span>}
      </span>
      <Money value={value} className={strong ? 'text-ink font-semibold' : 'text-ink'} />
    </div>
  )
}

function ItemRow({
  item,
  index,
  editable,
  onPatch,
  onRemove,
}: {
  item: QuoteItem
  index: number
  editable: boolean
  onPatch: (patch: Partial<QuoteItem>) => void
  onRemove: () => void
}) {
  const pending = item.type === 'custom' && !num(item.price)
  return (
    <tr>
      <td className="num text-ink3 w-10">{index + 1}</td>
      <td className="min-w-[190px]">
        <Input
          small
          value={item.name ?? ''}
          disabled={!editable}
          placeholder="项目名称"
          onChange={(e) => onPatch({ name: e.target.value })}
        />
        <div className="flex flex-wrap items-center gap-1.5 mt-1">
          <span className="text-[11px] text-ink3">{item.cat || '未分类'}</span>
          {pending && <Badge tone="warn">待补价</Badge>}
        </div>
      </td>
      <td className="min-w-[130px]">
        <Input small value={item.spec ?? ''} disabled={!editable} onChange={(e) => onPatch({ spec: e.target.value })} />
      </td>
      <td className="w-20">
        <Input small value={item.unit ?? ''} disabled={!editable} onChange={(e) => onPatch({ unit: e.target.value })} />
      </td>
      <td className="w-24">
        <NumberInput
          small
          value={item.qty}
          min={0}
          onChange={(v) => onPatch(editable ? { qty: v, qtyTouched: true, autoArea: false } : { qty: v })}
        />
      </td>
      <td className="w-28">
        <NumberInput small value={item.price} min={0} disabled={!editable} onChange={(v) => onPatch({ price: v })} />
      </td>
      <td className="w-24">
        <Money value={itemCost(item)} className="text-ink2" />
      </td>
      <td className="w-28">
        <Money value={itemSubtotal(item)} />
      </td>
      <td className="min-w-[150px]">
        <Input small value={item.d ?? ''} disabled={!editable} onChange={(e) => onPatch({ d: e.target.value })} />
      </td>
      <td className="w-20">
        <span className="chip">{TYPE_LABEL[item.type] || '自定义'}</span>
      </td>
      <td className="w-10">
        {editable && (
          <IconButton title="删除条目" onClick={onRemove}>
            <Trash2 className="w-3.5 h-3.5" />
          </IconButton>
        )}
      </td>
    </tr>
  )
}

function ReadonlyTable({ rows, showSpace }: { rows: Array<{ item: QuoteItem; space?: string }>; showSpace?: boolean }) {
  return (
    <TableWrap>
      <table className="table">
        <thead>
          <tr>
            <th className="w-10">序号</th>
            {showSpace && <th>空间</th>}
            <th>名称</th>
            <th>规格</th>
            <th>单位</th>
            <th>数量</th>
            <th>单价</th>
            <th>成本</th>
            <th>小计</th>
            <th>说明</th>
            <th>类型</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={showSpace ? 11 : 10} className="text-center text-ink3 py-6">
                暂无条目
              </td>
            </tr>
          )}
          {rows.map(({ item, space }, idx) => (
            <tr key={`${space || ''}-${item.id}-${idx}`}>
              <td className="num text-ink3">{idx + 1}</td>
              {showSpace && <td className="text-ink2 whitespace-nowrap">{space}</td>}
              <td>
                <div>{item.name || '—'}</div>
                <div className="text-[11px] text-ink3">{item.cat || '未分类'}</div>
              </td>
              <td className="text-ink2">{item.spec || '—'}</td>
              <td className="text-ink2">{item.unit || '—'}</td>
              <td className="num">{num(item.qty)}</td>
              <td>
                <Money value={item.price} />
              </td>
              <td>
                <Money value={itemCost(item)} className="text-ink2" />
              </td>
              <td>
                <Money value={itemSubtotal(item)} />
              </td>
              <td className="text-ink2">{item.d || '—'}</td>
              <td>
                <span className="chip">{TYPE_LABEL[item.type] || '自定义'}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  )
}

function SpaceCard({
  name,
  space,
  subtotal,
  editable,
  onRename,
  onDelete,
  onAdd,
  onPatchItem,
  onRemoveItem,
}: {
  name: string
  space: QuoteSpace
  subtotal: number
  editable: boolean
  onRename: () => void
  onDelete: () => void
  onAdd: () => void
  onPatchItem: (itemId: string, patch: Partial<QuoteItem>) => void
  onRemoveItem: (itemId: string) => void
}) {
  const items = space.items || []
  return (
    <Card className="mb-4">
      <CardHead
        title={
          <span className="flex flex-wrap items-baseline gap-2">
            <span>{name}</span>
            <span className="text-[12px] text-ink3 num">{num(space.area)}㎡</span>
            <span className="text-[12px] text-ink3 num">{items.length} 条</span>
          </span>
        }
        actions={
          <>
            <Money value={subtotal} className="text-ink font-medium" />
            {editable && (
              <>
                <IconButton title="重命名空间" onClick={onRename}>
                  <Pencil className="w-3.5 h-3.5" />
                </IconButton>
                <IconButton title="删除空间" onClick={onDelete}>
                  <Trash2 className="w-3.5 h-3.5" />
                </IconButton>
                <Button size="sm" onClick={onAdd}>
                  <Plus className="w-3.5 h-3.5" />
                  添加条目
                </Button>
              </>
            )}
          </>
        }
      />
      <div className="p-3">
        <TableWrap>
          <table className="table">
            <thead>
              <tr>
                <th className="w-10">序号</th>
                <th>名称</th>
                <th>规格</th>
                <th>单位</th>
                <th>数量</th>
                <th>单价</th>
                <th>成本</th>
                <th>小计</th>
                <th>说明</th>
                <th>类型</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && (
                <tr>
                  <td colSpan={11} className="text-center text-ink3 py-6">
                    该空间暂无条目
                    {editable ? '，点击右上角「添加条目」从价格库带入。' : '。'}
                  </td>
                </tr>
              )}
              {items.map((item, idx) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  index={idx}
                  editable={editable}
                  onPatch={(patch) => onPatchItem(item.id, patch)}
                  onRemove={() => onRemoveItem(item.id)}
                />
              ))}
            </tbody>
          </table>
        </TableWrap>
      </div>
    </Card>
  )
}

function PickerModal({
  open,
  spaceName,
  area,
  projectId,
  onClose,
  onAdd,
}: {
  open: boolean
  spaceName: string
  area: number
  projectId: string
  onClose: () => void
  onAdd: (items: QuoteItem[]) => void
}) {
  const [tab, setTab] = useState<PickerTab>('base')
  const [libs, setLibs] = useState<{
    base: BasePriceItem[]
    main: MainMaterialItem[]
    aux: AuxMaterialItem[]
    errors: Partial<Record<LibKey, string>>
  }>({ base: [], main: [], aux: [], errors: {} })
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [cat, setCat] = useState('')
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  const [drafts, setDrafts] = useState<QuoteItem[]>([])
  const [draft, setDraft] = useState({ name: '', cat: '自定义', spec: '', unit: '', qty: 1, price: 0, d: '' })
  const [draftError, setDraftError] = useState('')

  useEffect(() => {
    if (!open) return
    let alive = true
    setLoading(true)
    setPicked({})
    setDrafts([])
    setSearch('')
    setCat('')
    setTab('base')
    setDraftError('')
    const load = async <T,>(path: string) => api.get<ModuleEnvelope<T[]>>(path).then((res) => res.data || [])
    void (async () => {
      const errors: Partial<Record<LibKey, string>> = {}
      const [base, main, aux] = await Promise.all([
        load<BasePriceItem>(`/api/modules/base${qs({ projectId })}`).catch((err) => {
          errors.base = errorMessage(err)
          return [] as BasePriceItem[]
        }),
        load<MainMaterialItem>('/api/modules/main').catch((err) => {
          errors.main = errorMessage(err)
          return [] as MainMaterialItem[]
        }),
        load<AuxMaterialItem>('/api/modules/aux').catch((err) => {
          errors.aux = errorMessage(err)
          return [] as AuxMaterialItem[]
        }),
      ])
      if (!alive) return
      setLibs({ base, main, aux, errors })
      setLoading(false)
    })()
    return () => {
      alive = false
    }
  }, [open, projectId])

  const source = (key: PickerTab): LibRow[] =>
    key === 'base' ? libs.base : key === 'main' ? libs.main : key === 'aux' ? libs.aux : []

  const rows = useMemo(() => {
    const src = tab === 'custom' ? [] : source(tab)
    const kw = search.trim().toLowerCase()
    return src.filter((it) => {
      if (cat && it.cat !== cat) return false
      if (!kw) return true
      return `${it.name} ${it.spec || ''} ${it.cat || ''} ${it.brand || ''}`.toLowerCase().includes(kw)
    })
  }, [tab, libs, search, cat])

  const catOptions = useMemo(() => {
    const src = tab === 'custom' ? [] : source(tab)
    const cats = [...new Set(src.map((it) => it.cat).filter(Boolean))]
    return [{ value: '', label: '全部分类' }, ...cats.map((c) => ({ value: c, label: c }))]
  }, [tab, libs])

  const toItem = (kind: LibKey, row: LibRow): QuoteItem => {
    const floor = isFloorItem({ cat: row.cat, name: row.name })
    const qty = floor && area > 0 ? area : 1
    if (kind === 'base') {
      const b = row as BasePriceItem
      return {
        id: uid('it'),
        type: 'base',
        cat: b.cat || '',
        name: b.name || '',
        spec: b.spec || '',
        unit: b.unit || '',
        qty,
        price: num(b.price),
        l: num(b.l),
        m: num(b.m),
        d: b.d || '',
        refId: b.id,
      }
    }
    const mat = row as MainMaterialItem | AuxMaterialItem
    return {
      id: uid('it'),
      type: kind === 'main' ? 'main' : 'aux',
      cat: mat.cat || '',
      name: mat.name || '',
      spec: mat.spec || '',
      unit: mat.unit || '',
      qty,
      price: num(mat.price),
      l: 0,
      m: num(mat.supply),
      d: mat.remark || '',
      brand: mat.brand || '',
      refId: mat.id,
      supplierId: mat.supplierId || '',
    }
  }

  const pickedCount = Object.values(picked).filter(Boolean).length + drafts.length

  const addDraft = () => {
    if (!draft.name.trim()) {
      setDraftError('请填写项目名称')
      return
    }
    setDraftError('')
    setDrafts((prev) => [
      ...prev,
      {
        id: uid('it'),
        type: 'custom',
        cat: draft.cat.trim() || '自定义',
        name: draft.name.trim(),
        spec: draft.spec.trim(),
        unit: draft.unit.trim(),
        qty: num(draft.qty),
        price: num(draft.price),
        l: 0,
        m: 0,
        d: draft.d.trim(),
      },
    ])
    setDraft({ name: '', cat: draft.cat, spec: '', unit: '', qty: 1, price: 0, d: '' })
  }

  const confirm = () => {
    const items: QuoteItem[] = []
    for (const kind of ['base', 'main', 'aux'] as const) {
      for (const row of source(kind)) {
        if (picked[`${kind}:${row.id}`]) items.push(toItem(kind, row))
      }
    }
    items.push(...drafts)
    if (!items.length) return
    onAdd(items)
  }

  const libError = tab === 'custom' ? '' : libs.errors[tab] || ''

  return (
    <Modal
      open={open}
      title={`添加条目 · ${spaceName}`}
      onClose={onClose}
      width="max-w-4xl"
      footer={
        <>
          <span className="text-[12px] text-ink3 mr-auto">
            已选 {pickedCount} 项；数量默认 1，地坪类条目数量带入空间面积 {num(area)}㎡
          </span>
          <Button onClick={onClose}>取消</Button>
          <Button variant="primary" disabled={!pickedCount} onClick={confirm}>
            加入报价
          </Button>
        </>
      }
    >
      <Tabs
        value={tab}
        onChange={(v) => {
          setTab(v)
          setCat('')
          setSearch('')
        }}
        items={[
          { value: 'base', label: '基价库', count: libs.base.length },
          { value: 'main', label: '主材库', count: libs.main.length },
          { value: 'aux', label: '辅材库', count: libs.aux.length },
          { value: 'custom', label: '自定义条目', count: drafts.length },
        ]}
      />

      {tab === 'custom' ? (
        <div className="mt-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="项目名称" required error={draftError || undefined}>
              <Input
                small
                value={draft.name}
                onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                placeholder="如：现场制作鞋柜"
              />
            </Field>
            <Field label="分类" hint="用于按工艺分组">
              <Input small value={draft.cat} onChange={(e) => setDraft((p) => ({ ...p, cat: e.target.value }))} />
            </Field>
            <Field label="规格">
              <Input small value={draft.spec} onChange={(e) => setDraft((p) => ({ ...p, spec: e.target.value }))} />
            </Field>
            <Field label="单位">
              <Input small value={draft.unit} onChange={(e) => setDraft((p) => ({ ...p, unit: e.target.value }))} />
            </Field>
            <Field label="数量">
              <NumberInput small value={draft.qty} min={0} onChange={(v) => setDraft((p) => ({ ...p, qty: v }))} />
            </Field>
            <Field label="单价">
              <NumberInput small value={draft.price} min={0} onChange={(v) => setDraft((p) => ({ ...p, price: v }))} />
            </Field>
            <Field label="说明" className="sm:col-span-2">
              <Input small value={draft.d} onChange={(e) => setDraft((p) => ({ ...p, d: e.target.value }))} />
            </Field>
          </div>
          <div className="mt-3 flex justify-end">
            <Button size="sm" onClick={addDraft}>
              <Plus className="w-3.5 h-3.5" />
              加入待添加列表
            </Button>
          </div>

          {drafts.length > 0 && (
            <div className="mt-4">
              <SectionTitle>待添加（{drafts.length}）</SectionTitle>
              <TableWrap>
                <table className="table">
                  <thead>
                    <tr>
                      <th>名称</th>
                      <th>分类</th>
                      <th>规格</th>
                      <th>单位</th>
                      <th>数量</th>
                      <th>单价</th>
                      <th className="w-10" />
                    </tr>
                  </thead>
                  <tbody>
                    {drafts.map((it) => (
                      <tr key={it.id}>
                        <td>{it.name}</td>
                        <td className="text-ink2">{it.cat}</td>
                        <td className="text-ink2">{it.spec || '—'}</td>
                        <td className="text-ink2">{it.unit || '—'}</td>
                        <td className="num">{num(it.qty)}</td>
                        <td>
                          <Money value={it.price} />
                        </td>
                        <td>
                          <IconButton title="移除" onClick={() => setDrafts((prev) => prev.filter((d) => d.id !== it.id))}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </IconButton>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-ink3 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                small
                className="pl-8"
                value={search}
                placeholder="搜索名称 / 规格 / 品牌"
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select small className="w-44" value={cat} onChange={(e) => setCat(e.target.value)} options={catOptions} />
          </div>

          {loading ? (
            <Loading text="正在读取价格库" />
          ) : libError ? (
            <div className="border border-dashed border-line2 bg-surface2 px-4 py-8 text-center text-[12px] text-ink3">
              价格库不可用：{libError}
              <div className="mt-1">可切换到「自定义条目」手动录入，或联系主账号开通「报价系统」栏目权限。</div>
            </div>
          ) : rows.length === 0 ? (
            <div className="border border-dashed border-line2 bg-surface2 px-4 py-8 text-center text-[12px] text-ink3">
              没有符合条件的条目
            </div>
          ) : (
            <TableWrap>
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-10" />
                    <th>名称</th>
                    <th>分类</th>
                    <th>规格</th>
                    <th>单位</th>
                    <th className="text-right">对外报价</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const key = `${tab}:${row.id}`
                    return (
                      <tr key={key}>
                        <td>
                          <input
                            type="checkbox"
                            className="w-4 h-4 accent-accent"
                            checked={!!picked[key]}
                            onChange={(e) => setPicked((prev) => ({ ...prev, [key]: e.target.checked }))}
                          />
                        </td>
                        <td>
                          {row.name}
                          {row.brand && <span className="text-[11px] text-ink3 ml-1.5">{row.brand}</span>}
                        </td>
                        <td className="text-ink2">{row.cat || '—'}</td>
                        <td className="text-ink2">{row.spec || '—'}</td>
                        <td className="text-ink2">{row.unit || '—'}</td>
                        <td className="text-right">
                          <Money value={row.price} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </TableWrap>
          )}
        </div>
      )}
    </Modal>
  )
}

function StructureModal({
  open,
  quote,
  onClose,
  onApply,
}: {
  open: boolean
  quote: Quote
  onClose: () => void
  onApply: (structure: QuoteStructure) => void
}) {
  const toast = useToast()
  const [rooms, setRooms] = useState<RoomConfig[]>([])

  useEffect(() => {
    if (!open) return
    const defaults: RoomConfig[] = DEFAULT_ROOMS.map((r) => ({ key: r.key, name: r.name, count: 0, area: 0 }))
    const byKey = new Map(defaults.map((r) => [r.key, r]))
    const extras: RoomConfig[] = []
    for (const r of quote.structure?.rooms || []) {
      const key = String(r.key || '')
      const hit = byKey.get(key)
      const count = Math.max(0, Math.floor(num(r.count)))
      if (hit) {
        hit.name = String(r.name || hit.name)
        hit.count = count
        hit.area = num(r.area)
      } else {
        extras.push({ key: key || `custom:${r.name}`, name: String(r.name || ''), count, area: num(r.area) })
      }
    }
    const covered = new Set(structureSpaces({ rooms: [...defaults, ...extras] }).map((s) => s.name))
    for (const [name, sp] of Object.entries(quote.spaces || {})) {
      if (covered.has(name)) continue
      extras.push({ key: `custom:${name}`, name, count: 1, area: num(sp?.area) })
    }
    setRooms([...defaults, ...extras])
  }, [open, quote])

  const update = (idx: number, patch: Partial<RoomConfig>) =>
    setRooms((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)))

  const totalArea = rooms.reduce((s, r) => s + (Math.floor(num(r.count)) > 0 ? num(r.area) : 0), 0)

  const submit = () => {
    const active = rooms.filter((r) => Math.floor(num(r.count)) > 0)
    if (active.some((r) => !r.name.trim())) {
      toast.err('请填写自定义空间名称')
      return
    }
    const names = active.map((r) => r.name.trim())
    const dup = names.find((n, i) => names.indexOf(n) !== i)
    if (dup) {
      toast.err(`空间名称重复：${dup}`)
      return
    }
    onApply({
      rooms: rooms.map((r) => ({
        ...r,
        name: r.name.trim() || '未命名空间',
        count: Math.max(0, Math.floor(num(r.count))),
        area: num(r.area),
      })),
    })
  }

  return (
    <Modal
      open={open}
      title="房屋结构设置"
      onClose={onClose}
      width="max-w-2xl"
      footer={
        <>
          <span className="text-[12px] text-ink3 mr-auto num">已包含空间合计 {round2(totalArea)}㎡</span>
          <Button onClick={onClose}>取消</Button>
          <Button variant="primary" onClick={submit}>
            应用结构
          </Button>
        </>
      }
    >
      <div className="text-[12px] text-ink3 mb-3 leading-relaxed">
        数量填 0 表示不包含该空间；数量大于 1 时会拆成「次卧1 / 次卧2」并均分面积。应用后已有条目会保留到同名空间。
      </div>
      <TableWrap>
        <table className="table">
          <thead>
            <tr>
              <th>空间名称</th>
              <th className="w-28">数量（间）</th>
              <th className="w-32">面积（㎡）</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {rooms.map((room, idx) => {
              const custom = !DEFAULT_ROOMS.some((d) => d.key === room.key)
              return (
                <tr key={room.key}>
                  <td>
                    <Input
                      small
                      value={room.name}
                      placeholder="空间名称"
                      onChange={(e) => update(idx, { name: e.target.value })}
                    />
                  </td>
                  <td>
                    <NumberInput
                      small
                      step="1"
                      min={0}
                      value={room.count}
                      onChange={(v) => update(idx, { count: Math.max(0, Math.floor(v)) })}
                    />
                  </td>
                  <td>
                    <NumberInput small min={0} value={room.area} onChange={(v) => update(idx, { area: v })} />
                  </td>
                  <td>
                    {custom && (
                      <IconButton title="移除该空间" onClick={() => setRooms((prev) => prev.filter((_, i) => i !== idx))}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </IconButton>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </TableWrap>
      <div className="mt-3">
        <Button
          size="sm"
          onClick={() =>
            setRooms((prev) => [...prev, { key: `custom:${uid('room')}`, name: '', count: 1, area: 0 }])
          }
        >
          <Plus className="w-3.5 h-3.5" />
          新增自定义空间
        </Button>
      </div>
    </Modal>
  )
}

function VersionsModal({
  open,
  projectId,
  canEdit,
  onClose,
  onCreated,
}: {
  open: boolean
  projectId: string
  canEdit: boolean
  onClose: () => void
  onCreated: () => void
}) {
  const toast = useToast()
  const [items, setItems] = useState<QuoteVersionItem[]>([])
  const [loading, setLoading] = useState(false)
  const [note, setNote] = useState('')
  const [creating, setCreating] = useState(false)
  const [detail, setDetail] = useState<VersionDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const loadList = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get<{ items: QuoteVersionItem[] }>(`/api/quotes/${projectId}/versions`)
      setItems(res.items || [])
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [projectId, toast])

  useEffect(() => {
    if (!open) return
    setDetail(null)
    setNote('')
    void loadList()
  }, [open, loadList])

  const create = async () => {
    setCreating(true)
    try {
      await api.post(`/api/quotes/${projectId}/versions`, { note: note.trim() })
      toast.ok('已生成版本快照')
      setNote('')
      await loadList()
      onCreated()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setCreating(false)
    }
  }

  const openDetail = async (id: string) => {
    setDetailLoading(true)
    try {
      const res = await api.get<VersionDetail>(`/api/quotes/${projectId}/versions/${id}`)
      setDetail(res)
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setDetailLoading(false)
    }
  }

  return (
    <Modal
      open={open}
      title={detail ? '版本详情（只读）' : '版本快照'}
      onClose={onClose}
      width="max-w-4xl"
      footer={
        detail ? (
          <Button onClick={() => setDetail(null)}>返回列表</Button>
        ) : (
          <Button onClick={onClose}>关闭</Button>
        )
      }
    >
      {detail ? (
        detailLoading ? (
          <Loading text="正在读取版本" />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink3">
              {typeof detail.quoteVersion === 'number' && <Badge tone="accent">v{detail.quoteVersion}</Badge>}
              <span>{fmtDateTime(detail.createdAt)}</span>
              <span>{detail.username}</span>
              {detail.note && <span className="text-ink2">备注：{detail.note}</span>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="px-3 py-2.5">
                <div className="text-[12px] text-ink3">总计</div>
                <Money value={detail.totals?.total} className="text-[16px] font-semibold" />
              </Card>
              <Card className="px-3 py-2.5">
                <div className="text-[12px] text-ink3">直接费</div>
                <Money value={detail.totals?.subtotal} className="text-[16px] font-semibold" />
              </Card>
              <Card className="px-3 py-2.5">
                <div className="text-[12px] text-ink3">成本</div>
                <Money value={detail.totals?.cost} className="text-[16px] font-semibold" />
              </Card>
              <Card className="px-3 py-2.5">
                <div className="text-[12px] text-ink3">利润率</div>
                <div className="num text-[16px] font-semibold text-ink">{pct(detail.totals?.profitRate)}</div>
              </Card>
            </div>
            {Object.entries(detail.data?.spaces || {}).map(([name, sp]) => (
              <div key={name}>
                <SectionTitle right={<Money value={round2((sp.items || []).reduce((s, it) => s + itemSubtotal(it), 0))} />}>
                  {name}
                  <span className="text-[12px] text-ink3 num">{num(sp.area)}㎡</span>
                </SectionTitle>
                <ReadonlyTable rows={(sp.items || []).map((item) => ({ item, space: name }))} />
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="space-y-4">
          {canEdit && (
            <div className="flex flex-wrap items-end gap-2">
              <Field label="快照备注" className="flex-1 min-w-[200px]">
                <Input
                  small
                  value={note}
                  placeholder="如：与业主确认后的第二版"
                  onChange={(e) => setNote(e.target.value)}
                />
              </Field>
              <Button variant="primary" size="sm" loading={creating} onClick={create}>
                生成快照
              </Button>
            </div>
          )}
          {loading ? (
            <Loading text="正在读取版本列表" />
          ) : items.length === 0 ? (
            <div className="border border-dashed border-line2 bg-surface2 px-4 py-8 text-center text-[12px] text-ink3">
              还没有版本快照
            </div>
          ) : (
            <TableWrap>
              <table className="table">
                <thead>
                  <tr>
                    <th>生成时间</th>
                    <th>操作人</th>
                    <th>备注</th>
                    <th>条目数</th>
                    <th>合计</th>
                    <th className="w-20" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((v) => (
                    <tr key={v.id}>
                      <td className="num whitespace-nowrap">{fmtDateTime(v.createdAt)}</td>
                      <td className="text-ink2">{v.username}</td>
                      <td className="text-ink2">{v.note || '—'}</td>
                      <td className="num">{v.itemCount}</td>
                      <td>
                        <Money value={v.total} />
                      </td>
                      <td>
                        <Button size="sm" onClick={() => void openDetail(v.id)}>
                          查看
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </div>
      )}
    </Modal>
  )
}

export default function QuotePage() {
  const { can } = useAuth()
  const { currentId } = useProjects()
  const toast = useToast()
  const navigate = useNavigate()

  const [quote, setQuote] = useState<Quote | null>(null)
  const [version, setVersion] = useState(0)
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)
  const [canEdit, setCanEdit] = useState(false)
  const [serverTotals, setServerTotals] = useState<QuoteTotals | null>(null)
  const [dirty, setDirty] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  const [structureOpen, setStructureOpen] = useState(false)
  const [pickerSpace, setPickerSpace] = useState<string | null>(null)
  const [versionsOpen, setVersionsOpen] = useState(false)
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null)
  const [renameTarget, setRenameTarget] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    if (!currentId) return
    setLoading(true)
    try {
      const res = await api.get<QuoteEnvelope>(`/api/quotes/${currentId}`)
      setQuote(res.data)
      setVersion(res.version)
      setUpdatedAt(res.updatedAt)
      setCanEdit(res.canEdit)
      setServerTotals(res.totals)
      setDirty(false)
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [currentId, toast])

  useEffect(() => {
    void load()
  }, [load])

  const editable = canEdit && can('quote', 'rw')

  const patch = useCallback((updater: (q: Quote) => Quote) => {
    setQuote((prev) => (prev ? updater(prev) : prev))
    setDirty(true)
  }, [])

  const localTotals = useMemo(() => quoteTotals(quote || undefined), [quote])
  const totals = dirty || !serverTotals ? localTotals : serverTotals

  const spaceNames = useMemo(() => Object.keys(quote?.spaces || {}), [quote])

  const craftGroups = useMemo(() => {
    const map = new Map<string, Array<{ item: QuoteItem; space: string }>>()
    for (const [spaceName, sp] of Object.entries(quote?.spaces || {})) {
      for (const it of sp?.items || []) {
        const cat = it.cat || '未分类'
        const list = map.get(cat) || []
        list.push({ item: it, space: spaceName })
        map.set(cat, list)
      }
    }
    return [...map.entries()].map(([cat, rows]) => ({
      cat,
      rows,
      subtotal: round2(rows.reduce((s, r) => s + itemSubtotal(r.item), 0)),
    }))
  }, [quote])

  const updateSpaceItems = (spaceName: string, fn: (items: QuoteItem[]) => QuoteItem[]) =>
    patch((q) => {
      const sp = q.spaces?.[spaceName]
      if (!sp) return q
      return { ...q, spaces: { ...q.spaces, [spaceName]: { ...sp, items: fn(sp.items || []) } } }
    })

  const patchItem = (spaceName: string, itemId: string, p: Partial<QuoteItem>) =>
    updateSpaceItems(spaceName, (items) => items.map((it) => (it.id === itemId ? { ...it, ...p } : it)))

  const removeItem = (spaceName: string, itemId: string) =>
    updateSpaceItems(spaceName, (items) => items.filter((it) => it.id !== itemId))

  const addItems = (spaceName: string, items: QuoteItem[]) => {
    updateSpaceItems(spaceName, (cur) => [...cur, ...items])
    setPickerSpace(null)
    toast.ok(`已添加 ${items.length} 条到「${spaceName}」`)
  }

  const patchMeta = (p: Partial<Quote['meta']>) => patch((q) => ({ ...q, meta: { ...q.meta, ...p } }))

  const patchRate = (key: keyof QuoteRates, percent: number) =>
    patch((q) => ({ ...q, rates: { ...q.rates, [key]: Number.isFinite(percent) ? percent / 100 : 0 } }))

  const applyRename = () => {
    if (!renameTarget) return
    const from = renameTarget
    const to = renameValue.trim()
    if (!to) {
      toast.err('请输入空间名称')
      return
    }
    if (to === from) {
      setRenameTarget(null)
      return
    }
    if (quote?.spaces?.[to]) {
      toast.err('已存在同名空间')
      return
    }
    patch((q) => {
      const spaces: Record<string, QuoteSpace> = {}
      for (const [key, value] of Object.entries(q.spaces || {})) spaces[key === from ? to : key] = value
      const rooms = (q.structure?.rooms || []).map((r) =>
        r.name === from && Math.floor(num(r.count)) === 1 ? { ...r, name: to } : r,
      )
      return { ...q, spaces, structure: { ...(q.structure || { rooms: [] }), rooms } }
    })
    setRenameTarget(null)
    toast.ok('空间已重命名')
  }

  const applyDeleteSpace = () => {
    if (!deleteTarget) return
    const target = deleteTarget
    patch((q) => {
      const spaces = { ...(q.spaces || {}) }
      delete spaces[target]
      const rooms = (q.structure?.rooms || []).map((r) =>
        r.name === target && Math.floor(num(r.count)) === 1 ? { ...r, count: 0 } : r,
      )
      return { ...q, spaces, structure: { ...(q.structure || { rooms: [] }), rooms } }
    })
    setDeleteTarget(null)
    toast.ok('空间已删除')
  }

  const applyStructureChange = (structure: QuoteStructure) => {
    if (!quote) return
    const next = applyStructure(quote, structure)
    patch(() => next)
    setStructureOpen(false)
    toast.ok('房屋结构已更新')
    toast.push('地坪类项目数量已按面积带入，可再手动修改')
  }

  const save = async () => {
    if (!quote || !currentId) return
    setSaving(true)
    try {
      const res = await api.put<QuoteEnvelope>(`/api/quotes/${currentId}`, { data: quote, version })
      setQuote(res.data)
      setVersion(res.version)
      setUpdatedAt(res.updatedAt)
      setCanEdit(res.canEdit)
      setServerTotals(res.totals)
      setDirty(false)
      toast.ok('报价单已保存')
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

  const onFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const buf = await file.arrayBuffer()
      const wb = XLSX.read(buf, { type: 'array' })
      const sheet = wb.Sheets[wb.SheetNames[0]]
      if (!sheet) {
        toast.err('未找到工作表')
        return
      }
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' })
      if (!json.length) {
        toast.err('未识别到数据行，请确认第一行为表头')
        return
      }
      const headers = Object.keys(json[0])
      const matched = {
        space: pickHeader(headers, HEADER_SPACE),
        name: pickHeader(headers, HEADER_NAME),
        qty: pickHeader(headers, HEADER_QTY),
      }
      if (!matched.space || !matched.name) {
        toast.err('未识别到「空间」或「项目名称」表头，请检查第一行')
        return
      }
      const used = new Set([matched.space, matched.name, matched.qty].filter(Boolean) as string[])
      const rows: ImportRow[] = []
      let invalid = 0
      for (const row of json) {
        const space = String(row[matched.space] ?? '').trim()
        const name = String(row[matched.name] ?? '').trim()
        if (!space || !name) {
          invalid += 1
          continue
        }
        const qty = matched.qty ? Math.max(0, toNumber(row[matched.qty], 1)) : 1
        rows.push({ space, name, qty })
      }
      if (!rows.length) {
        toast.err('没有可导入的有效行')
        return
      }
      setImportPreview({
        fileName: file.name,
        headers,
        matched,
        ignored: headers.filter((h) => !used.has(h)),
        rows,
        invalid,
      })
    } catch (err) {
      toast.err(`解析失败：${errorMessage(err)}`)
    }
  }

  const applyImport = () => {
    const preview = importPreview
    if (!preview || !quote) return
    const spaces: Record<string, QuoteSpace> = {}
    for (const [key, value] of Object.entries(quote.spaces || {})) {
      spaces[key] = { area: num(value?.area), items: (value?.items || []).map((it) => ({ ...it })) }
    }
    const known = new Map<string, QuoteItem>()
    for (const sp of Object.values(spaces)) {
      for (const it of sp.items) if (it.name && !known.has(it.name)) known.set(it.name, it)
    }
    let added = 0
    let merged = 0
    let pending = 0
    for (const row of preview.rows) {
      if (!spaces[row.space]) spaces[row.space] = { area: 0, items: [] }
      const list = spaces[row.space].items
      const same = list.find((it) => it.name === row.name)
      if (same) {
        same.qty = round2(num(same.qty) + row.qty)
        merged += 1
        continue
      }
      const ref = known.get(row.name)
      const item: QuoteItem = ref
        ? { ...ref, id: uid('it'), qty: row.qty, qtyTouched: true }
        : {
            id: uid('it'),
            type: 'custom',
            cat: '自定义',
            name: row.name,
            spec: '',
            unit: '',
            qty: row.qty,
            price: 0,
            l: 0,
            m: 0,
            d: '待补价',
          }
      if (!ref) {
        pending += 1
        known.set(row.name, item)
      }
      list.push(item)
      added += 1
    }
    patch(() => ({ ...quote, spaces }))
    setImportPreview(null)
    toast.ok(
      `已导入 ${preview.rows.length} 行：新增 ${added} 条，累加 ${merged} 条` +
        (pending ? `，其中 ${pending} 条待补价` : ''),
    )
  }

  const exportExcel = () => {
    if (!quote) return
    const aoa: Array<Array<string | number>> = []
    const mergeRows: number[] = []
    const push = (row: Array<string | number>, merge = false) => {
      if (merge) mergeRows.push(aoa.length)
      aoa.push(row)
    }

    push([quote.meta.title || '全案报价单'], true)
    push(['报价编号', quote.meta.quoteNo || '', '报价日期', quote.meta.quoteDate || ''])
    push(['项目名称', quote.meta.projectName || '', '业主', quote.meta.owner || ''])
    push(['建筑面积（㎡）', num(quote.meta.buildArea), '设计师', quote.meta.designer || ''])
    push([])
    push(['序号', '空间', '项目名称', '规格', '品牌', '单位', '数量', '单价（元）', '小计（元）', '说明'])

    type ExportRow = { no: number; space: string; item: QuoteItem }
    const sections: Array<{ title: string; rows: ExportRow[]; subtotal: number }> = []
    if (quote.arrange === 'craft') {
      const map = new Map<string, ExportRow[]>()
      for (const [spaceName, sp] of Object.entries(quote.spaces || {})) {
        for (const it of sp?.items || []) {
          const cat = it.cat || '未分类'
          const list = map.get(cat) || []
          list.push({ no: list.length + 1, space: spaceName, item: it })
          map.set(cat, list)
        }
      }
      for (const [cat, rows] of map.entries()) {
        sections.push({
          title: cat,
          rows,
          subtotal: round2(rows.reduce((s, r) => s + itemSubtotal(r.item), 0)),
        })
      }
    } else {
      for (const [name, sp] of Object.entries(quote.spaces || {})) {
        const items = sp?.items || []
        sections.push({
          title: `${name}（${num(sp?.area)}㎡）`,
          rows: items.map((it, i) => ({ no: i + 1, space: name, item: it })),
          subtotal: round2(items.reduce((s, it) => s + itemSubtotal(it), 0)),
        })
      }
    }

    sections.forEach((section, idx) => {
      push([`${idx + 1}. ${section.title}`, '', '', '', '', '', '', '', '', ''], true)
      for (const row of section.rows) {
        push([
          row.no,
          row.space,
          row.item.name || '',
          row.item.spec || '',
          row.item.brand || '',
          row.item.unit || '',
          num(row.item.qty),
          num(row.item.price),
          itemSubtotal(row.item),
          row.item.d || '',
        ])
      }
      push(['小计', '', '', '', '', '', '', '', section.subtotal, ''])
    })

    push([])
    push(['报价汇总'], true)
    const summary: Array<[string, number]> = [
      ['直接费合计', totals.subtotal],
      [`设计费（${pct(totals.rates.design)}）`, totals.designFee],
      [`管理费（${pct(totals.rates.mgmt)}）`, totals.mgmtFee],
      [`折扣（${pct(totals.rates.discount)}）`, totals.discount],
      [`税金（${pct(totals.rates.tax)}）`, totals.tax],
      ['总计', totals.total],
    ]
    for (const [label, value] of summary) push([label, '', '', '', '', '', '', '', value, ''])

    push([])
    push(['注意事项'], true)
    ;(quote.notes || []).forEach((note, idx) => push([`${idx + 1}. ${note}`]))

    const ws = XLSX.utils.aoa_to_sheet(aoa)
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1')
    for (let r = range.s.r; r <= range.e.r; r += 1) {
      for (const c of [7, 8]) {
        const addr = XLSX.utils.encode_cell({ r, c })
        const cell = ws[addr]
        if (cell && typeof cell.v === 'number') cell.z = '0.00'
      }
    }
    ws['!merges'] = mergeRows.map((r) => ({ s: { r, c: 0 }, e: { r, c: 9 } }))
    ws['!cols'] = [
      { wch: 6 },
      { wch: 12 },
      { wch: 26 },
      { wch: 16 },
      { wch: 10 },
      { wch: 6 },
      { wch: 8 },
      { wch: 11 },
      { wch: 12 },
      { wch: 30 },
    ]

    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, '报价单')
    const safeTitle = (quote.meta.title || '报价单').replace(/[\\/:*?"<>|]/g, '')
    const suffix = (quote.meta.quoteNo || today()).replace(/[\\/:*?"<>|]/g, '')
    XLSX.writeFile(wb, `${safeTitle}-${suffix}.xlsx`)
    toast.ok('已导出 Excel')
  }

  if (!currentId) {
    return (
      <div>
        <PageHeader eyebrow="QUOTE" title="客户报价" desc="按空间或工艺组织明细，费率与税额实时重算。" />
        <Empty
          title="尚未选择项目"
          desc="报价单挂在具体项目下，先去工程项目里新建一个项目，再回来编制报价。"
          action={
            <Button variant="primary" onClick={() => navigate('/projects')}>
              去新建项目
            </Button>
          }
        />
      </div>
    )
  }

  if (loading && !quote) return <Loading text="正在加载报价单" />

  if (!quote) {
    return (
      <div>
        <PageHeader eyebrow="QUOTE" title="客户报价" desc="按空间或工艺组织明细，费率与税额实时重算。" />
        <Empty
          title="报价单读取失败"
          desc="可能是网络波动或当前账号没有该项目的访问权限。"
          action={<Button onClick={() => void load()}>重新加载</Button>}
        />
      </div>
    )
  }

  const meta = quote.meta || ({} as Quote['meta'])
  const rates = quote.rates || ({} as QuoteRates)
  const pickerArea = pickerSpace ? num(quote.spaces?.[pickerSpace]?.area) : 0

  return (
    <div>
      <PageHeader
        eyebrow="QUOTE"
        title="客户报价"
        desc="按空间或工艺组织明细，费率与税额实时重算；保存后可在打印预览中输出报价单。"
        actions={
          <>
            {dirty ? <Badge tone="warn">未保存</Badge> : <Badge tone="neutral">已保存 · v{version}</Badge>}
            {updatedAt && <span className="text-[12px] text-ink3 num">{fmtDateTime(updatedAt)}</span>}
            <Button variant="primary" loading={saving} disabled={!dirty} onClick={() => void save()}>
              <Save className="w-3.5 h-3.5" />
              保存
            </Button>
            <Button onClick={() => navigate('/quote/preview')}>
              <Printer className="w-3.5 h-3.5" />
              打印预览
            </Button>
          </>
        }
      />

      <Card className="mb-4 no-print">
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <Button size="sm" disabled={!editable} onClick={() => setStructureOpen(true)}>
            <Home className="w-3.5 h-3.5" />
            房屋结构
          </Button>

          <span className="h-5 w-px bg-line mx-1" />

          <span className="text-[12px] text-ink3">模板方案</span>
          <div className="flex items-center gap-1">
            {(['A', 'B'] as const).map((t) => (
              <Button
                key={t}
                size="sm"
                variant={quote.template === t ? 'primary' : 'ghost'}
                disabled={!editable}
                onClick={() => patch((q) => ({ ...q, template: t }))}
              >
                方案 {t}
              </Button>
            ))}
          </div>

          <span className="h-5 w-px bg-line mx-1" />

          <span className="text-[12px] text-ink3">排列方式</span>
          <div className="flex items-center gap-1">
            {(
              [
                ['space', '按空间'],
                ['craft', '按工艺'],
              ] as const
            ).map(([value, label]) => (
              <Button
                key={value}
                size="sm"
                variant={quote.arrange === value ? 'primary' : 'ghost'}
                disabled={!editable}
                onClick={() => patch((q) => ({ ...q, arrange: value }))}
              >
                {label}
              </Button>
            ))}
          </div>

          <span className="h-5 w-px bg-line mx-1" />

          <Button size="sm" disabled={!editable} onClick={() => fileRef.current?.click()}>
            <Upload className="w-3.5 h-3.5" />
            Excel 导入
          </Button>
          <Button size="sm" onClick={exportExcel}>
            <Download className="w-3.5 h-3.5" />
            Excel 导出
          </Button>
          <Button size="sm" onClick={() => setVersionsOpen(true)}>
            <History className="w-3.5 h-3.5" />
            生成版本快照
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => void onFileChange(e)}
          />
        </div>
      </Card>

      {!editable && (
        <div className="mb-4 border border-line2 bg-wash px-4 py-2.5 text-[13px] text-ink2 no-print">
          当前为只读权限，仅可填写数量。其余内容由主账号维护，如需编辑请联系主账号开通「客户报价」写入权限。
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
        <div className="min-w-0">
          <Card className="mb-4">
            <CardHead title="报价信息" desc="封面、总价表与 Excel 导出会引用以下字段。" />
            <div className="p-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Field label="报价编号">
                <Input
                  small
                  value={meta.quoteNo ?? ''}
                  disabled={!editable}
                  onChange={(e) => patchMeta({ quoteNo: e.target.value })}
                />
              </Field>
              <Field label="报价日期">
                <Input
                  small
                  type="date"
                  value={meta.quoteDate ?? ''}
                  disabled={!editable}
                  onChange={(e) => patchMeta({ quoteDate: e.target.value })}
                />
              </Field>
              <Field label="标题">
                <Input
                  small
                  value={meta.title ?? ''}
                  disabled={!editable}
                  onChange={(e) => patchMeta({ title: e.target.value })}
                />
              </Field>
              <Field label="建筑面积（㎡）">
                <NumberInput
                  small
                  min={0}
                  value={num(meta.buildArea)}
                  disabled={!editable}
                  onChange={(v) => patchMeta({ buildArea: v })}
                />
              </Field>
              <Field label="项目名称">
                <Input
                  small
                  value={meta.projectName ?? ''}
                  disabled={!editable}
                  onChange={(e) => patchMeta({ projectName: e.target.value })}
                />
              </Field>
              <Field label="地址">
                <Input
                  small
                  value={meta.address ?? ''}
                  disabled={!editable}
                  onChange={(e) => patchMeta({ address: e.target.value })}
                />
              </Field>
              <Field label="业主">
                <Input
                  small
                  value={meta.owner ?? ''}
                  disabled={!editable}
                  onChange={(e) => patchMeta({ owner: e.target.value })}
                />
              </Field>
              <Field label="设计师">
                <Input
                  small
                  value={meta.designer ?? ''}
                  disabled={!editable}
                  onChange={(e) => patchMeta({ designer: e.target.value })}
                />
              </Field>
              <Field label="备注" className="sm:col-span-2 xl:col-span-4">
                <Textarea
                  rows={2}
                  value={meta.remark ?? ''}
                  disabled={!editable}
                  onChange={(e) => patchMeta({ remark: e.target.value })}
                />
              </Field>
            </div>
          </Card>

          <Card className="mb-4">
            <CardHead
              title="费率设置"
              desc="界面按百分比填写，保存为小数；费率改动会实时重算右侧汇总。"
              actions={
                <Button size="sm" disabled={!editable} onClick={() => patch((q) => ({ ...q, rates: { ...DEFAULT_RATES } }))}>
                  恢复默认费率
                </Button>
              }
            />
            <div className="p-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {RATE_FIELDS.map((field) => (
                <Field key={field.key} label={field.label} hint={field.hint}>
                  <div className="flex items-center gap-2">
                    <NumberInput
                      small
                      step="0.1"
                      min={0}
                      max={100}
                      value={percentValue(rates[field.key])}
                      disabled={!editable}
                      onChange={(v) => patchRate(field.key, v)}
                    />
                    <span className="text-[12px] text-ink3 shrink-0">%</span>
                  </div>
                </Field>
              ))}
            </div>
          </Card>

          <SectionTitle
            right={
              <span className="text-[12px] text-ink3 num">
                {totals.itemCount} 条明细 · 共 {spaceNames.length} 个空间
              </span>
            }
          >
            报价明细
          </SectionTitle>

          {quote.arrange === 'craft' ? (
            <>
              <div className="mb-3 text-[12px] text-ink3">
                按工艺分类为只读视图，用于核对各工种金额；切换到「按空间」可编辑明细。
              </div>
              {craftGroups.length === 0 ? (
                <Empty title="暂无报价条目" desc="切换到「按空间」后，在空间内添加条目。" />
              ) : (
                craftGroups.map((group) => (
                  <Card key={group.cat} className="mb-4">
                    <CardHead
                      title={
                        <span className="flex flex-wrap items-baseline gap-2">
                          <span>{group.cat}</span>
                          <span className="text-[12px] text-ink3 num">{group.rows.length} 条</span>
                        </span>
                      }
                      actions={<Money value={group.subtotal} className="text-ink font-medium" />}
                    />
                    <div className="p-3">
                      <ReadonlyTable rows={group.rows} showSpace />
                    </div>
                  </Card>
                ))
              )}
            </>
          ) : spaceNames.length === 0 ? (
            <Empty
              title="还没有空间"
              desc="先在「房屋结构」里勾选需要报价的房间并填写面积，再逐个空间添加条目。"
              action={
                <Button variant="primary" disabled={!editable} onClick={() => setStructureOpen(true)}>
                  设置房屋结构
                </Button>
              }
            />
          ) : (
            spaceNames.map((name) => (
              <SpaceCard
                key={name}
                name={name}
                space={quote.spaces[name]}
                subtotal={totals.spaces.find((s) => s.name === name)?.subtotal ?? 0}
                editable={editable}
                onRename={() => {
                  setRenameTarget(name)
                  setRenameValue(name)
                }}
                onDelete={() => setDeleteTarget(name)}
                onAdd={() => setPickerSpace(name)}
                onPatchItem={(itemId, p) => patchItem(name, itemId, p)}
                onRemoveItem={(itemId) => removeItem(name, itemId)}
              />
            ))
          )}
        </div>

        <div className="space-y-4 lg:sticky lg:top-4">
          <Card>
            <CardHead title="报价汇总" desc={`共 ${totals.itemCount} 条明细`} />
            <div className="p-4 space-y-2 text-[13px]">
              <SumRow label="直接费" value={totals.subtotal} />
              <SumRow label="设计费" value={totals.designFee} hint={pct(totals.rates.design)} />
              <SumRow label="管理费" value={totals.mgmtFee} hint={pct(totals.rates.mgmt)} />
              <SumRow label="折扣" value={totals.discount} hint={pct(totals.rates.discount)} />
              <SumRow label="税金" value={totals.tax} hint={pct(totals.rates.tax)} />
              <div className="border-t border-line my-2" />
              <SumRow label="总计" value={totals.total} strong />
              <div className="border-t border-line my-2" />
              <SumRow label="成本" value={totals.cost} />
              <SumRow label="利润" value={totals.profit} />
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-ink2">利润率</span>
                <span className="num text-ink">{pct(totals.profitRate)}</span>
              </div>
            </div>
          </Card>

          <Card>
            <CardHead title="各空间小计" desc={`${totals.spaces.length} 个空间`} />
            {totals.spaces.length === 0 ? (
              <div className="px-4 py-8 text-center text-[12px] text-ink3">暂无空间</div>
            ) : (
              <TableWrap>
                <table className="table">
                  <thead>
                    <tr>
                      <th>空间</th>
                      <th>面积</th>
                      <th className="text-right">小计</th>
                    </tr>
                  </thead>
                  <tbody>
                    {totals.spaces.map((sp) => (
                      <tr key={sp.name}>
                        <td>{sp.name}</td>
                        <td className="num text-ink2">{num(sp.area)}㎡</td>
                        <td className="text-right">
                          <Money value={sp.subtotal} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableWrap>
            )}
          </Card>
        </div>
      </div>

      {structureOpen && (
        <StructureModal
          open={structureOpen}
          quote={quote}
          onClose={() => setStructureOpen(false)}
          onApply={applyStructureChange}
        />
      )}

      {pickerSpace && (
        <PickerModal
          open={!!pickerSpace}
          spaceName={pickerSpace}
          area={pickerArea}
          projectId={currentId}
          onClose={() => setPickerSpace(null)}
          onAdd={(items) => addItems(pickerSpace, items)}
        />
      )}

      {versionsOpen && (
        <VersionsModal
          open={versionsOpen}
          projectId={currentId}
          canEdit={editable}
          onClose={() => setVersionsOpen(false)}
          onCreated={() => undefined}
        />
      )}

      <Modal
        open={!!importPreview}
        title="Excel 导入预览"
        onClose={() => setImportPreview(null)}
        width="max-w-2xl"
        footer={
          <>
            <Button onClick={() => setImportPreview(null)}>取消</Button>
            <Button variant="primary" onClick={applyImport}>
              确认导入
            </Button>
          </>
        }
      >
        {importPreview && (
          <div className="space-y-3 text-[13px]">
            <div className="text-ink2">
              文件：<span className="text-ink">{importPreview.fileName}</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <Card className="px-3 py-2.5">
                <div className="text-[12px] text-ink3">识别到的行数</div>
                <div className="num text-[18px] font-semibold text-ink">{importPreview.rows.length}</div>
              </Card>
              <Card className="px-3 py-2.5">
                <div className="text-[12px] text-ink3">将被忽略的列</div>
                <div className="num text-[18px] font-semibold text-ink">{importPreview.ignored.length}</div>
              </Card>
              <Card className="px-3 py-2.5">
                <div className="text-[12px] text-ink3">缺少空间或名称的行</div>
                <div className="num text-[18px] font-semibold text-ink">{importPreview.invalid}</div>
              </Card>
            </div>
            <div className="text-[12px] text-ink2 leading-relaxed">
              识别列：空间 =「{importPreview.matched.space}」，项目名称 =「{importPreview.matched.name}」，数量 =「
              {importPreview.matched.qty || '未找到，按 1 处理'}」。
              {importPreview.ignored.length > 0 && (
                <div className="mt-1 text-ink3">将被忽略的列：{importPreview.ignored.join('、')}</div>
              )}
            </div>
            <div className="text-[12px] text-ink3 leading-relaxed">
              已有空间会合并，同名条目累加数量；报价单中未出现过的项目名称会创建为自定义条目（单价 0，标记「待补价」）。
            </div>
            <TableWrap>
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-10">序号</th>
                    <th>空间</th>
                    <th>项目名称</th>
                    <th className="w-24">数量</th>
                  </tr>
                </thead>
                <tbody>
                  {importPreview.rows.slice(0, 20).map((row, idx) => (
                    <tr key={`${row.space}-${row.name}-${idx}`}>
                      <td className="num text-ink3">{idx + 1}</td>
                      <td>{row.space}</td>
                      <td>{row.name}</td>
                      <td className="num">{num(row.qty)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
            {importPreview.rows.length > 20 && (
              <div className="text-[12px] text-ink3">仅预览前 20 行，确认后导入全部 {importPreview.rows.length} 行。</div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={!!renameTarget}
        title="重命名空间"
        onClose={() => setRenameTarget(null)}
        width="max-w-md"
        footer={
          <>
            <Button onClick={() => setRenameTarget(null)}>取消</Button>
            <Button variant="primary" onClick={applyRename}>
              保存
            </Button>
          </>
        }
      >
        <Field label="空间名称" required>
          <Input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} placeholder="如：主卧" />
        </Field>
      </Modal>

      <Confirm
        open={!!deleteTarget}
        title="删除空间"
        message={`确定删除「${deleteTarget ?? ''}」及其全部条目？删除后可在「房屋结构」中重新添加该空间。`}
        confirmText="删除"
        danger
        onConfirm={applyDeleteSpace}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
