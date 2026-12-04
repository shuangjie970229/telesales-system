import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Bookmark, Percent, Pencil, Plus, RefreshCw, RotateCcw, Save, Search, Trash2 } from 'lucide-react'
import { api, ApiError, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useToast } from '@/lib/toast'
import { money, num2, pct, toNumber, uid } from '@/lib/format'
import {
  Button,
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
  Stat,
  TableWrap,
  Textarea,
} from '@/components/ui'
import type { MainMaterialItem, ModuleEnvelope, SupplierItem } from '@/types'
import { MAIN_CATS, materialQuotePrice, profitOf, round2 } from '@shared/calc'

interface DefaultEnvelope<T> {
  data: T
  version: number
  fromSystem?: boolean
}

interface MainForm {
  cat: string
  name: string
  spec: string
  unit: string
  brand: string
  env: string
  supply: number
  factor: number
  supplierId: string
  remark: string
}

const emptyForm = (): MainForm => ({
  cat: MAIN_CATS[0] || '',
  name: '',
  spec: '',
  unit: '',
  brand: '',
  env: '',
  supply: 0,
  factor: 1.3,
  supplierId: '',
  remark: '',
})

const formOf = (item: MainMaterialItem): MainForm => ({
  cat: item.cat,
  name: item.name,
  spec: item.spec,
  unit: item.unit,
  brand: item.brand,
  env: item.env,
  supply: item.supply,
  factor: item.factor,
  supplierId: item.supplierId,
  remark: item.remark,
})

const normalize = (raw: unknown): MainMaterialItem[] => {
  if (!Array.isArray(raw)) return []
  return raw.map((row) => {
    const it = (row || {}) as Partial<MainMaterialItem>
    const supply = toNumber(it.supply)
    const factor = toNumber(it.factor, 1)
    return {
      id: it.id ? String(it.id) : uid('main'),
      cat: String(it.cat ?? ''),
      name: String(it.name ?? ''),
      spec: String(it.spec ?? ''),
      unit: String(it.unit ?? ''),
      supply,
      factor,
      price: materialQuotePrice(supply, factor),
      brand: String(it.brand ?? ''),
      supplierId: String(it.supplierId ?? ''),
      remark: String(it.remark ?? ''),
      env: String(it.env ?? ''),
    }
  })
}

const normalizeSuppliers = (raw: unknown): SupplierItem[] => {
  if (!Array.isArray(raw)) return []
  return raw.map((row) => {
    const it = (row || {}) as Partial<SupplierItem>
    return {
      id: it.id ? String(it.id) : uid('sup'),
      name: String(it.name ?? ''),
      cat: String(it.cat ?? ''),
      contact: String(it.contact ?? ''),
      phone: String(it.phone ?? ''),
      status: String(it.status ?? ''),
      scope: String(it.scope ?? ''),
      address: String(it.address ?? ''),
      photo: String(it.photo ?? ''),
    }
  })
}

function ReadonlyValue({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <Field label={label} hint={hint}>
      <div className="field flex items-center bg-paper">{value}</div>
    </Field>
  )
}

export default function MainMaterialPage() {
  const { can } = useAuth()
  const toast = useToast()
  const editable = can('system', 'rw')

  const [items, setItems] = useState<MainMaterialItem[]>([])
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([])
  const [version, setVersion] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)

  const [keyword, setKeyword] = useState('')
  const [catFilter, setCatFilter] = useState('')
  const [supplierFilter, setSupplierFilter] = useState('')
  const [selected, setSelected] = useState<string[]>([])

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<MainMaterialItem | null>(null)
  const [form, setForm] = useState<MainForm>(emptyForm)
  const [errors, setErrors] = useState<{ name?: string; factor?: string }>({})

  const [deleting, setDeleting] = useState<MainMaterialItem | null>(null)
  const [batchOpen, setBatchOpen] = useState(false)
  const [batchFactor, setBatchFactor] = useState(1.3)
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [defaulting, setDefaulting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const [res, sup] = await Promise.all([
        api.get<ModuleEnvelope<MainMaterialItem[]>>('/api/modules/main'),
        api.get<ModuleEnvelope<SupplierItem[]>>('/api/modules/supplier'),
      ])
      setItems(normalize(res.data))
      setVersion(res.version)
      setSuppliers(normalizeSuppliers(sup.data))
      setDirty(false)
      setSelected([])
    } catch (err) {
      setLoadError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const supplierMap = useMemo(() => {
    const map = new Map<string, SupplierItem>()
    for (const s of suppliers) map.set(s.id, s)
    return map
  }, [suppliers])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return items.filter((it) => {
      if (catFilter && it.cat !== catFilter) return false
      if (supplierFilter && it.supplierId !== supplierFilter) return false
      if (!kw) return true
      return [it.name, it.spec, it.brand, it.cat].some((v) => v.toLowerCase().includes(kw))
    })
  }, [items, keyword, catFilter, supplierFilter])

  const catOptions = useMemo(() => {
    const set = new Set<string>(MAIN_CATS)
    for (const it of items) if (it.cat) set.add(it.cat)
    return Array.from(set).map((c) => ({ value: c, label: c }))
  }, [items])

  const filterCats = useMemo(() => {
    const set = new Set<string>()
    for (const it of items) if (it.cat) set.add(it.cat)
    return Array.from(set)
  }, [items])

  const supplierOptionList = useMemo(() => {
    const opts: Array<{ value: string; label: string }> = []
    for (const s of suppliers) opts.push({ value: s.id, label: s.name || '未命名供应商' })
    const known = new Set(suppliers.map((s) => s.id))
    for (const it of items) {
      if (it.supplierId && !known.has(it.supplierId)) {
        known.add(it.supplierId)
        opts.push({ value: it.supplierId, label: '已失效的供应商' })
      }
    }
    return opts
  }, [suppliers, items])

  const supplierOptions = useMemo(
    () => [{ value: '', label: '未关联供应商' }, ...supplierOptionList],
    [supplierOptionList],
  )

  const supplierFilterOptions = useMemo(
    () => [{ value: '', label: '全部供应商' }, ...supplierOptionList],
    [supplierOptionList],
  )

  const stats = useMemo(() => {
    const priceSum = round2(items.reduce((sum, it) => sum + it.price, 0))
    const profitSum = round2(items.reduce((sum, it) => sum + profitOf(it.price, it.supply), 0))
    const covered = new Set(items.map((it) => it.supplierId).filter(Boolean)).size
    return { count: items.length, priceSum, profitSum, rate: priceSum > 0 ? profitSum / priceSum : 0, covered }
  }, [items])

  const allChecked = filtered.length > 0 && filtered.every((it) => selected.includes(it.id))

  const toggleAll = () => {
    if (allChecked) {
      const ids = new Set(filtered.map((it) => it.id))
      setSelected((prev) => prev.filter((id) => !ids.has(id)))
    } else {
      setSelected((prev) => Array.from(new Set([...prev, ...filtered.map((it) => it.id)])))
    }
  }

  const toggleOne = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const batchTargets = useMemo(() => {
    if (selected.length) return items.filter((it) => selected.includes(it.id))
    return filtered
  }, [items, selected, filtered])

  const batchPreview = useMemo(() => {
    const factor = toNumber(batchFactor, 0)
    const priceBefore = round2(batchTargets.reduce((sum, it) => sum + it.price, 0))
    const priceAfter = round2(
      batchTargets.reduce((sum, it) => sum + materialQuotePrice(it.supply, factor), 0),
    )
    const profitBefore = round2(batchTargets.reduce((sum, it) => sum + profitOf(it.price, it.supply), 0))
    const profitAfter = round2(
      batchTargets.reduce((sum, it) => sum + profitOf(materialQuotePrice(it.supply, factor), it.supply), 0),
    )
    return {
      count: batchTargets.length,
      priceBefore,
      priceAfter,
      priceDiff: round2(priceAfter - priceBefore),
      profitBefore,
      profitAfter,
      profitDiff: round2(profitAfter - profitBefore),
    }
  }, [batchTargets, batchFactor])

  const formPrice = materialQuotePrice(form.supply, form.factor)
  const formProfit = profitOf(formPrice, form.supply)
  const linkedSupplier = form.supplierId ? supplierMap.get(form.supplierId) : undefined

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm())
    setErrors({})
    setModalOpen(true)
  }

  const openEdit = (item: MainMaterialItem) => {
    setEditing(item)
    setForm(formOf(item))
    setErrors({})
    setModalOpen(true)
  }

  const submit = () => {
    const next: { name?: string; factor?: string } = {}
    if (!form.name.trim()) next.name = '请填写名称'
    if (!(toNumber(form.factor, 0) > 0)) next.factor = '报价系数需大于 0'
    setErrors(next)
    if (next.name || next.factor) return

    const supply = toNumber(form.supply)
    const factor = toNumber(form.factor, 1)
    const item: MainMaterialItem = {
      id: editing?.id || uid('main'),
      cat: form.cat.trim(),
      name: form.name.trim(),
      spec: form.spec.trim(),
      unit: form.unit.trim(),
      supply,
      factor,
      price: materialQuotePrice(supply, factor),
      brand: form.brand.trim(),
      supplierId: form.supplierId,
      remark: form.remark.trim(),
      env: form.env.trim(),
    }
    setItems((prev) => (editing ? prev.map((it) => (it.id === editing.id ? item : it)) : [...prev, item]))
    setDirty(true)
    setModalOpen(false)
    toast.ok(editing ? '已更新条目，点击保存后生效' : '已添加条目，点击保存后生效')
  }

  const remove = () => {
    if (!deleting) return
    const id = deleting.id
    setItems((prev) => prev.filter((it) => it.id !== id))
    setSelected((prev) => prev.filter((x) => x !== id))
    setDirty(true)
    setDeleting(null)
    toast.ok('已删除条目，点击保存后生效')
  }

  const applyBatch = () => {
    const factor = toNumber(batchFactor, 0)
    if (!(factor > 0)) {
      toast.err('请输入大于 0 的报价系数')
      return
    }
    if (!batchTargets.length) {
      toast.err('没有可改价的条目')
      return
    }
    const ids = new Set(batchTargets.map((it) => it.id))
    setItems((prev) =>
      prev.map((it) =>
        ids.has(it.id) ? { ...it, factor, price: materialQuotePrice(it.supply, factor) } : it,
      ),
    )
    setDirty(true)
    setBatchOpen(false)
    toast.ok(`已按系数 ${num2(factor)} 重算 ${batchTargets.length} 条对外报价，点击保存后生效`)
  }

  const save = async () => {
    if (!editable) return
    setSaving(true)
    try {
      const res = await api.put<ModuleEnvelope<MainMaterialItem[]>>('/api/modules/main', { data: items, version })
      setItems(normalize(res.data))
      setVersion(res.version)
      setDirty(false)
      toast.ok('主材库已保存')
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

  const saveAsDefault = async () => {
    if (!editable) return
    setDefaulting(true)
    try {
      await api.put('/api/modules/main/default', { data: items })
      toast.ok('已把当前列表存为主材默认库')
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setDefaulting(false)
    }
  }

  const restoreDefault = async () => {
    setRestoring(true)
    try {
      const res = await api.get<DefaultEnvelope<MainMaterialItem[]>>('/api/modules/main/default')
      const next = normalize(res.data)
      setRestoreOpen(false)
      if (!next.length) {
        toast.err('默认库为空，暂无可恢复的数据')
        return
      }
      setItems(next)
      setSelected([])
      setDirty(true)
      toast.ok(
        `已载入${res.fromSystem ? '系统默认' : '默认'}主材库（${next.length} 条），点击保存后生效`,
      )
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setRestoring(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="MAIN MATERIAL"
        title="主材管理"
        desc="维护租户级主材库的供货价与报价系数，对外报价与利润由供货价 × 系数自动计算，并可关联供应商。"
        actions={
          <>
            <Button size="sm" onClick={() => void load()} loading={loading}>
              <RefreshCw className="w-3.5 h-3.5" />
              刷新
            </Button>
            <Button size="sm" disabled={!editable || !items.length} onClick={() => setBatchOpen(true)}>
              <Percent className="w-3.5 h-3.5" />
              批量改价
            </Button>
            <Button
              size="sm"
              disabled={!editable || !items.length}
              loading={defaulting}
              onClick={() => void saveAsDefault()}
            >
              <Bookmark className="w-3.5 h-3.5" />
              存为默认
            </Button>
            <Button size="sm" disabled={!editable} onClick={() => setRestoreOpen(true)}>
              <RotateCcw className="w-3.5 h-3.5" />
              恢复默认
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={!editable || !dirty}
              loading={saving}
              onClick={() => void save()}
            >
              <Save className="w-3.5 h-3.5" />
              保存
            </Button>
          </>
        }
      />

      {!editable && (
        <div className="mb-4 border border-line2 bg-surface2 px-3.5 py-2.5 text-[13px] text-ink2">
          当前账号对价格库仅有只读权限，可查看主材与利润构成；如需新增或修改，请联系主账号在「团队管理」中开通写入权限。
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Stat label="条目数" value={stats.count} hint={`对外报价合计 ¥${money(stats.priceSum)}`} />
        <Stat label="平均利润率" value={pct(stats.rate)} hint={`利润合计 ¥${money(stats.profitSum)}`} />
        <Stat label="供应商覆盖数" value={stats.covered} hint={`供应商库共 ${suppliers.length} 家`} />
      </div>

      <div className="mt-5">
        <SectionTitle
          right={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-ink3 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  small
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="搜索名称 / 规格 / 品牌"
                  className="w-56 pl-8"
                  aria-label="搜索主材"
                />
              </div>
              <Select
                small
                className="w-32"
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                options={[{ value: '', label: '全部分类' }, ...filterCats.map((c) => ({ value: c, label: c }))]}
                aria-label="分类筛选"
              />
              <Select
                small
                className="w-40"
                value={supplierFilter}
                onChange={(e) => setSupplierFilter(e.target.value)}
                options={supplierFilterOptions}
                aria-label="供应商筛选"
              />
              <Button size="sm" variant="primary" disabled={!editable} onClick={openCreate}>
                <Plus className="w-3.5 h-3.5" />
                新建条目
              </Button>
            </div>
          }
        >
          主材列表
        </SectionTitle>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink3">
          <span>对外报价 = 供货价 × 报价系数；利润 = 对外报价 − 供货价。</span>
          <span className="num">
            共 {filtered.length} 条 · 对外报价合计 ¥{money(round2(filtered.reduce((sum, it) => sum + it.price, 0)))} · 利润合计 ¥
            {money(round2(filtered.reduce((sum, it) => sum + profitOf(it.price, it.supply), 0)))}
          </span>
        </div>

        {loading && !items.length ? (
          <Loading text="正在加载主材库" />
        ) : loadError ? (
          <Empty
            title="主材库加载失败"
            desc={loadError}
            action={<Button onClick={() => void load()}>重新加载</Button>}
          />
        ) : !items.length ? (
          <Empty
            title="还没有主材条目"
            desc="新建条目，或从默认库恢复一份主材清单后再按需调整。"
            action={
              editable ? (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button variant="primary" onClick={openCreate}>
                    新建条目
                  </Button>
                  <Button onClick={() => setRestoreOpen(true)}>恢复默认</Button>
                </div>
              ) : undefined
            }
          />
        ) : !filtered.length ? (
          <Empty
            title="没有符合条件的条目"
            desc="调整搜索关键词或筛选条件后再试。"
            action={
              <Button
                onClick={() => {
                  setKeyword('')
                  setCatFilter('')
                  setSupplierFilter('')
                }}
              >
                清除筛选
              </Button>
            }
          />
        ) : (
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th className="w-9">
                    <input
                      type="checkbox"
                      checked={allChecked}
                      onChange={toggleAll}
                      aria-label="全选"
                      className="align-middle"
                    />
                  </th>
                  <th>分类</th>
                  <th>名称</th>
                  <th>规格</th>
                  <th>品牌</th>
                  <th>单位</th>
                  <th className="text-right">供货价</th>
                  <th className="text-right">系数</th>
                  <th className="text-right">对外报价</th>
                  <th className="text-right">利润</th>
                  <th>供应商</th>
                  <th>环保</th>
                  <th>备注</th>
                  <th className="w-24">操作</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((it) => (
                  <tr key={it.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selected.includes(it.id)}
                        onChange={() => toggleOne(it.id)}
                        aria-label={`选择 ${it.name}`}
                        className="align-middle"
                      />
                    </td>
                    <td className="whitespace-nowrap text-ink2">{it.cat || '—'}</td>
                    <td className="text-ink font-medium">{it.name}</td>
                    <td className="text-ink2">{it.spec || '—'}</td>
                    <td className="text-ink2">{it.brand || '—'}</td>
                    <td className="whitespace-nowrap text-ink2">{it.unit || '—'}</td>
                    <td className="text-right">
                      <Money value={it.supply} />
                    </td>
                    <td className="text-right num text-ink2">{num2(it.factor)}</td>
                    <td className="text-right font-medium">
                      <Money value={it.price} />
                    </td>
                    <td className="text-right">
                      <Money value={profitOf(it.price, it.supply)} />
                    </td>
                    <td className="text-ink2">{supplierMap.get(it.supplierId)?.name || '—'}</td>
                    <td className="whitespace-nowrap text-ink2">{it.env || '—'}</td>
                    <td className="max-w-[220px] text-ink2">{it.remark || '—'}</td>
                    <td className="whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <IconButton
                          title={editable ? '编辑' : '当前为只读权限'}
                          disabled={!editable}
                          onClick={() => openEdit(it)}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </IconButton>
                        <IconButton
                          title={editable ? '删除' : '当前为只读权限'}
                          disabled={!editable}
                          onClick={() => setDeleting(it)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
      </div>

      <Modal
        open={modalOpen}
        title={editing ? `编辑主材 · ${editing.name}` : '新建主材条目'}
        onClose={() => setModalOpen(false)}
        width="max-w-2xl"
        footer={
          <>
            <Button onClick={() => setModalOpen(false)}>取消</Button>
            <Button variant="primary" onClick={submit}>
              {editing ? '确定' : '添加'}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div>
            <SectionTitle>基础信息</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="分类">
                <Select
                  value={form.cat}
                  onChange={(e) => setForm({ ...form, cat: e.target.value })}
                  options={catOptions}
                />
              </Field>
              <Field label="名称" required error={errors.name}>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="如：抛釉砖 800×800"
                />
              </Field>
              <Field label="规格">
                <Input
                  value={form.spec}
                  onChange={(e) => setForm({ ...form, spec: e.target.value })}
                  placeholder="如：800×800mm"
                />
              </Field>
              <Field label="单位">
                <Input
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  placeholder="如：㎡ / 套 / 延米"
                />
              </Field>
              <Field label="品牌">
                <Input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
              </Field>
              <Field label="环保等级">
                <Input
                  value={form.env}
                  onChange={(e) => setForm({ ...form, env: e.target.value })}
                  placeholder="如：E0 / E1 / 十环认证"
                />
              </Field>
            </div>
          </div>

          <div>
            <SectionTitle>价格与利润</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="供货价">
                <NumberInput value={form.supply} min={0} onChange={(v) => setForm({ ...form, supply: v })} />
              </Field>
              <Field label="报价系数" required error={errors.factor}>
                <NumberInput value={form.factor} min={0} onChange={(v) => setForm({ ...form, factor: v })} />
              </Field>
              <ReadonlyValue
                label="对外报价"
                hint="供货价 × 报价系数，自动计算"
                value={<Money value={formPrice} />}
              />
              <ReadonlyValue
                label="利润"
                hint="对外报价 − 供货价，自动计算"
                value={<Money value={formProfit} />}
              />
            </div>
          </div>

          <div>
            <SectionTitle>供应商</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="关联供应商" className="sm:col-span-2">
                <Select
                  value={form.supplierId}
                  onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                  options={supplierOptions}
                />
              </Field>
              {linkedSupplier ? (
                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3 border border-line bg-surface2 px-3 py-2.5">
                  <div>
                    <div className="text-[12px] text-ink3">联系人</div>
                    <div className="text-[13px] text-ink mt-0.5">{linkedSupplier.contact || '—'}</div>
                  </div>
                  <div>
                    <div className="text-[12px] text-ink3">电话</div>
                    <div className="text-[13px] text-ink mt-0.5 num">{linkedSupplier.phone || '—'}</div>
                  </div>
                  <div>
                    <div className="text-[12px] text-ink3">地址</div>
                    <div className="text-[13px] text-ink mt-0.5">{linkedSupplier.address || '—'}</div>
                  </div>
                </div>
              ) : form.supplierId ? (
                <div className="sm:col-span-2 text-[12px] text-ink3">
                  该供应商已不在供应商库中，保存后仍会保留关联编号。
                </div>
              ) : (
                <div className="sm:col-span-2 text-[12px] text-ink3">选择供应商后自动带出联系人、电话与地址。</div>
              )}
            </div>
          </div>

          <div>
            <SectionTitle>备注</SectionTitle>
            <Textarea
              rows={3}
              value={form.remark}
              onChange={(e) => setForm({ ...form, remark: e.target.value })}
              placeholder="含安装、配件、质保等补充说明"
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={batchOpen}
        title="批量按系数改价"
        onClose={() => setBatchOpen(false)}
        width="max-w-md"
        footer={
          <>
            <Button onClick={() => setBatchOpen(false)}>取消</Button>
            <Button variant="primary" disabled={!batchPreview.count} onClick={applyBatch}>
              确认应用
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="text-[13px] text-ink2">
            改价范围：{selected.length ? `已勾选的 ${selected.length} 条` : `当前筛选结果 ${filtered.length} 条`}
          </div>
          <Field label="新报价系数" required hint="对外报价 = 供货价 × 系数">
            <NumberInput value={batchFactor} min={0} onChange={setBatchFactor} />
          </Field>
          <div className="border border-line bg-surface2 px-3 py-2.5 text-[13px] space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-ink3">受影响条目</span>
              <span className="num text-ink">{batchPreview.count} 条</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-ink3">对外报价合计（前 → 后）</span>
              <span className="flex items-center gap-1.5">
                <Money value={batchPreview.priceBefore} />
                <span className="text-ink3">→</span>
                <Money value={batchPreview.priceAfter} />
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-ink3">利润合计（前 → 后）</span>
              <span className="flex items-center gap-1.5">
                <Money value={batchPreview.profitBefore} />
                <span className="text-ink3">→</span>
                <Money value={batchPreview.profitAfter} />
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-ink3">利润变化</span>
              <span className="money text-ink">
                {batchPreview.profitDiff > 0 ? '+' : ''}¥{money(batchPreview.profitDiff)}
              </span>
            </div>
          </div>
          <div className="text-[12px] text-ink3">确认后只更新当前列表，点击「保存」后写入服务器。</div>
        </div>
      </Modal>

      <Confirm
        open={!!deleting}
        title="删除主材条目"
        danger
        confirmText="删除"
        message={deleting ? `确认从列表中删除「${deleting.name}」？点击保存后生效。` : ''}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />

      <Confirm
        open={restoreOpen}
        title="恢复默认主材库"
        danger
        confirmText="恢复默认"
        loading={restoring}
        message="将读取默认主材库并替换当前全部条目，未保存的修改会丢失。"
        onConfirm={() => void restoreDefault()}
        onCancel={() => setRestoreOpen(false)}
      />
    </div>
  )
}
