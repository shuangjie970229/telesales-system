import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bookmark, Percent, Pencil, Plus, RefreshCw, RotateCcw, Save, Search, Trash2 } from 'lucide-react'
import { api, ApiError, errorMessage, qs } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useProjects } from '@/lib/project'
import { useToast } from '@/lib/toast'
import { money, num2, toNumber, uid } from '@/lib/format'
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
  TableWrap,
  Tabs,
  Textarea,
} from '@/components/ui'
import type { BasePriceItem, ModuleEnvelope } from '@/types'
import { BASE_CATS, baseQuotePrice, round2 } from '@shared/calc'

type Scope = 'project' | 'tenant'

interface DefaultEnvelope<T> {
  data: T
  version: number
  fromSystem?: boolean
}

interface BaseForm {
  cat: string
  name: string
  spec: string
  unit: string
  l: number
  m: number
  factor: number
  d: string
}

const CUSTOM_CAT = '__custom__'

const emptyForm = (): BaseForm => ({
  cat: BASE_CATS[0] || '',
  name: '',
  spec: '',
  unit: '',
  l: 0,
  m: 0,
  factor: 1.3,
  d: '',
})

const formOf = (item: BasePriceItem): BaseForm => ({
  cat: item.cat,
  name: item.name,
  spec: item.spec,
  unit: item.unit,
  l: item.l,
  m: item.m,
  factor: item.factor,
  d: item.d,
})

const normalize = (raw: unknown): BasePriceItem[] => {
  if (!Array.isArray(raw)) return []
  return raw.map((row) => {
    const it = (row || {}) as Partial<BasePriceItem>
    const l = toNumber(it.l)
    const m = toNumber(it.m)
    const factor = toNumber(it.factor, 1)
    return {
      id: it.id ? String(it.id) : uid('base'),
      cat: String(it.cat ?? ''),
      name: String(it.name ?? ''),
      spec: String(it.spec ?? ''),
      unit: String(it.unit ?? ''),
      l,
      m,
      factor,
      price: baseQuotePrice(l, m, factor),
      d: String(it.d ?? ''),
    }
  })
}

export default function BasePricePage() {
  const { can } = useAuth()
  const { current, currentId } = useProjects()
  const toast = useToast()
  const navigate = useNavigate()
  const editable = can('system', 'rw')

  const [scope, setScope] = useState<Scope>('project')
  const [items, setItems] = useState<BasePriceItem[]>([])
  const [version, setVersion] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)

  const [keyword, setKeyword] = useState('')
  const [catFilter, setCatFilter] = useState('')
  const [selected, setSelected] = useState<string[]>([])

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<BasePriceItem | null>(null)
  const [form, setForm] = useState<BaseForm>(emptyForm)
  const [customCat, setCustomCat] = useState(false)
  const [errors, setErrors] = useState<{ cat?: string; name?: string; factor?: string }>({})

  const [deleting, setDeleting] = useState<BasePriceItem | null>(null)
  const [batchOpen, setBatchOpen] = useState(false)
  const [batchFactor, setBatchFactor] = useState(1.3)
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [defaulting, setDefaulting] = useState(false)

  const needProject = scope === 'project' && !currentId

  const load = useCallback(async () => {
    if (scope === 'project' && !currentId) {
      setItems([])
      setVersion(0)
      setLoadError('')
      setDirty(false)
      setSelected([])
      setLoading(false)
      return
    }
    setLoading(true)
    setLoadError('')
    try {
      const path = `/api/modules/base${scope === 'project' ? qs({ projectId: currentId }) : ''}`
      const res = await api.get<ModuleEnvelope<BasePriceItem[]>>(path)
      setItems(normalize(res.data))
      setVersion(res.version)
      setDirty(false)
      setSelected([])
    } catch (err) {
      setLoadError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [scope, currentId])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return items.filter((it) => {
      if (catFilter && it.cat !== catFilter) return false
      if (!kw) return true
      return [it.name, it.cat].some((v) => v.toLowerCase().includes(kw))
    })
  }, [items, keyword, catFilter])

  const catOptions = useMemo(() => {
    const set = new Set<string>(BASE_CATS)
    for (const it of items) if (it.cat) set.add(it.cat)
    return Array.from(set).map((c) => ({ value: c, label: c }))
  }, [items])

  const filterCats = useMemo(() => {
    const set = new Set<string>()
    for (const it of items) if (it.cat) set.add(it.cat)
    return Array.from(set)
  }, [items])

  const summary = useMemo(() => {
    return {
      labor: round2(filtered.reduce((sum, it) => sum + it.l, 0)),
      material: round2(filtered.reduce((sum, it) => sum + it.m, 0)),
      price: round2(filtered.reduce((sum, it) => sum + it.price, 0)),
    }
  }, [filtered])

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
    const before = round2(batchTargets.reduce((sum, it) => sum + it.price, 0))
    const after = round2(batchTargets.reduce((sum, it) => sum + baseQuotePrice(it.l, it.m, factor), 0))
    return { count: batchTargets.length, before, after, diff: round2(after - before) }
  }, [batchTargets, batchFactor])

  const formPrice = baseQuotePrice(form.l, form.m, form.factor)

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm())
    setCustomCat(false)
    setErrors({})
    setModalOpen(true)
  }

  const openEdit = (item: BasePriceItem) => {
    setEditing(item)
    setForm(formOf(item))
    setCustomCat(!!item.cat && !BASE_CATS.includes(item.cat))
    setErrors({})
    setModalOpen(true)
  }

  const submit = () => {
    const next: { cat?: string; name?: string; factor?: string } = {}
    if (!form.cat.trim()) next.cat = '请选择或填写工艺分类'
    if (!form.name.trim()) next.name = '请填写名称'
    if (!(toNumber(form.factor, 0) > 0)) next.factor = '报价系数需大于 0'
    setErrors(next)
    if (next.cat || next.name || next.factor) return

    const l = toNumber(form.l)
    const m = toNumber(form.m)
    const factor = toNumber(form.factor, 1)
    const item: BasePriceItem = {
      id: editing?.id || uid('base'),
      cat: form.cat.trim(),
      name: form.name.trim(),
      spec: form.spec.trim(),
      unit: form.unit.trim(),
      l,
      m,
      factor,
      price: baseQuotePrice(l, m, factor),
      d: form.d.trim(),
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
      prev.map((it) => (ids.has(it.id) ? { ...it, factor, price: baseQuotePrice(it.l, it.m, factor) } : it)),
    )
    setDirty(true)
    setBatchOpen(false)
    toast.ok(`已按系数 ${num2(factor)} 重算 ${batchTargets.length} 条对外报价，点击保存后生效`)
  }

  const save = async () => {
    if (!editable) return
    setSaving(true)
    try {
      const path = `/api/modules/base${scope === 'project' ? qs({ projectId: currentId }) : ''}`
      const res = await api.put<ModuleEnvelope<BasePriceItem[]>>(path, { data: items, version })
      setItems(normalize(res.data))
      setVersion(res.version)
      setDirty(false)
      toast.ok(scope === 'project' ? '项目基价已保存' : '租户默认基价库已保存')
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
      const cur = await api.get<DefaultEnvelope<BasePriceItem[]>>('/api/modules/base/default')
      await api.put('/api/modules/base/default', { data: items, version: cur.version })
      toast.ok('已把当前列表存为租户默认基价库')
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setDefaulting(false)
    }
  }

  const restoreDefault = async () => {
    setRestoring(true)
    try {
      const res = await api.get<DefaultEnvelope<BasePriceItem[]>>('/api/modules/base/default')
      const next = normalize(res.data)
      setRestoreOpen(false)
      if (!next.length) {
        toast.err('租户默认基价库为空，暂无可恢复的数据')
        return
      }
      setItems(next)
      setSelected([])
      setDirty(true)
      toast.ok(`已载入默认基价库（${next.length} 条），点击保存后生效`)
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setRestoring(false)
    }
  }

  const scopeTabs: Array<{ value: Scope; label: string }> = [
    { value: 'project', label: '当前项目基价' },
    { value: 'tenant', label: '租户默认基价库' },
  ]

  return (
    <div>
      <PageHeader
        eyebrow="BASE PRICE"
        title="基价管理"
        desc="按项目维护基础工程的人工费、材料费与报价系数，对外报价由（人工费 + 材料费）× 报价系数自动计算。"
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
            {scope === 'project' && (
              <>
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
              </>
            )}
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
          当前账号对价格库仅有只读权限，可查看基价与报价构成；如需新增或修改，请联系主账号在「团队管理」中开通写入权限。
        </div>
      )}

      <Tabs items={scopeTabs} value={scope} onChange={setScope} />

      <div className="mt-4">
        <SectionTitle
          right={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-ink3 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  small
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="搜索名称 / 分类"
                  className="w-56 pl-8"
                  aria-label="搜索基价"
                />
              </div>
              <Select
                small
                className="w-36"
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                options={[
                  { value: '', label: '全部工艺分类' },
                  ...filterCats.map((c) => ({ value: c, label: c })),
                ]}
                aria-label="分类筛选"
              />
              <Button size="sm" variant="primary" disabled={!editable || needProject} onClick={openCreate}>
                <Plus className="w-3.5 h-3.5" />
                新建条目
              </Button>
            </div>
          }
        >
          {scope === 'project' ? '项目基价' : '租户默认基价库'}
        </SectionTitle>

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink3">
          <span>
            {scope === 'project'
              ? current
                ? `项目：${current.name}（${current.code}）`
                : '尚未选择项目'
              : '租户默认基价库：项目基价可通过「恢复默认」载入这份清单。'}
          </span>
          <span className="num">
            共 {filtered.length} 条 · 人工费合计 ¥{money(summary.labor)} · 材料费合计 ¥{money(summary.material)} · 对外报价合计 ¥
            {money(summary.price)}
          </span>
        </div>

        {loading && !items.length ? (
          <Loading text="正在加载基价" />
        ) : loadError ? (
          <Empty
            title="基价加载失败"
            desc={loadError}
            action={<Button onClick={() => void load()}>重新加载</Button>}
          />
        ) : needProject ? (
          <Empty
            title="尚未选择项目"
            desc="基价按项目维护。请先新建或选择一个项目，再录入该项目的基价；也可以先维护租户默认基价库。"
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button variant="primary" onClick={() => navigate('/projects')}>
                  去新建项目
                </Button>
                <Button onClick={() => setScope('tenant')}>查看租户默认基价库</Button>
              </div>
            }
          />
        ) : !items.length ? (
          <Empty
            title="还没有基价条目"
            desc={
              scope === 'project'
                ? '可以新建条目，或从租户默认基价库恢复一份后再按项目调整。'
                : '先录入一份通用基价，之后各项目可直接引用。'
            }
            action={
              editable ? (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button variant="primary" onClick={openCreate}>
                    新建条目
                  </Button>
                  {scope === 'project' && <Button onClick={() => setRestoreOpen(true)}>恢复默认</Button>}
                </div>
              ) : undefined
            }
          />
        ) : !filtered.length ? (
          <Empty
            title="没有符合条件的条目"
            desc="调整搜索关键词或分类筛选后再试。"
            action={
              <Button
                onClick={() => {
                  setKeyword('')
                  setCatFilter('')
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
                  <th>单位</th>
                  <th className="text-right">人工费</th>
                  <th className="text-right">材料费</th>
                  <th className="text-right">系数</th>
                  <th className="text-right">对外报价</th>
                  <th>说明</th>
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
                    <td className="whitespace-nowrap text-ink2">{it.unit || '—'}</td>
                    <td className="text-right">
                      <Money value={it.l} />
                    </td>
                    <td className="text-right">
                      <Money value={it.m} />
                    </td>
                    <td className="text-right num text-ink2">{num2(it.factor)}</td>
                    <td className="text-right font-medium">
                      <Money value={it.price} />
                    </td>
                    <td className="max-w-[240px] text-ink2">{it.d || '—'}</td>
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
        title={editing ? `编辑基价 · ${editing.name}` : '新建基价条目'}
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
              {customCat ? (
                <Field label="工艺分类" required error={errors.cat}>
                  <div className="flex items-center gap-2">
                    <Input
                      value={form.cat}
                      onChange={(e) => setForm({ ...form, cat: e.target.value })}
                      placeholder="输入自定义分类"
                    />
                    <Button
                      size="sm"
                      className="shrink-0"
                      onClick={() => {
                        setCustomCat(false)
                        setForm({ ...form, cat: BASE_CATS[0] || '' })
                      }}
                    >
                      预设分类
                    </Button>
                  </div>
                </Field>
              ) : (
                <Field label="工艺分类" required error={errors.cat}>
                  <Select
                    value={form.cat}
                    onChange={(e) => {
                      const value = e.target.value
                      if (value === CUSTOM_CAT) {
                        setCustomCat(true)
                        setForm({ ...form, cat: '' })
                      } else {
                        setForm({ ...form, cat: value })
                      }
                    }}
                    options={[...catOptions, { value: CUSTOM_CAT, label: '自定义分类…' }]}
                  />
                </Field>
              )}
              <Field label="名称" required error={errors.name}>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="如：强电布线"
                />
              </Field>
              <Field label="规格">
                <Input
                  value={form.spec}
                  onChange={(e) => setForm({ ...form, spec: e.target.value })}
                  placeholder="如：含开槽封槽"
                />
              </Field>
              <Field label="单位">
                <Input
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  placeholder="如：㎡ / 项 / 个"
                />
              </Field>
            </div>
          </div>

          <div>
            <SectionTitle>价格构成</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="人工费">
                <NumberInput value={form.l} min={0} onChange={(v) => setForm({ ...form, l: v })} />
              </Field>
              <Field label="材料费">
                <NumberInput value={form.m} min={0} onChange={(v) => setForm({ ...form, m: v })} />
              </Field>
              <Field label="报价系数" required error={errors.factor}>
                <NumberInput value={form.factor} min={0} onChange={(v) => setForm({ ...form, factor: v })} />
              </Field>
              <Field label="对外报价" hint="（人工费 + 材料费）× 报价系数，自动计算">
                <div className="field flex items-center bg-paper">
                  <Money value={formPrice} />
                </div>
              </Field>
            </div>
          </div>

          <div>
            <SectionTitle>说明</SectionTitle>
            <Textarea
              rows={3}
              value={form.d}
              onChange={(e) => setForm({ ...form, d: e.target.value })}
              placeholder="工艺做法、材料要求等补充说明"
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
          <Field label="新报价系数" required hint="对外报价 =（人工费 + 材料费）× 系数">
            <NumberInput value={batchFactor} min={0} onChange={setBatchFactor} />
          </Field>
          <div className="border border-line bg-surface2 px-3 py-2.5 text-[13px] space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-ink3">受影响条目</span>
              <span className="num text-ink">{batchPreview.count} 条</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-ink3">改价前对外报价合计</span>
              <Money value={batchPreview.before} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-ink3">改价后对外报价合计</span>
              <Money value={batchPreview.after} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-ink3">差异</span>
              <span className="money text-ink">
                {batchPreview.diff > 0 ? '+' : ''}¥{money(batchPreview.diff)}
              </span>
            </div>
          </div>
          <div className="text-[12px] text-ink3">确认后只更新当前列表，点击「保存」后写入服务器。</div>
        </div>
      </Modal>

      <Confirm
        open={!!deleting}
        title="删除基价条目"
        danger
        confirmText="删除"
        message={deleting ? `确认从列表中删除「${deleting.name}」？点击保存后生效。` : ''}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />

      <Confirm
        open={restoreOpen}
        title="恢复默认基价"
        danger
        confirmText="恢复默认"
        loading={restoring}
        message="将读取租户默认基价库并替换当前项目的全部基价条目，未保存的修改会丢失。"
        onConfirm={() => void restoreDefault()}
        onCancel={() => setRestoreOpen(false)}
      />
    </div>
  )
}
