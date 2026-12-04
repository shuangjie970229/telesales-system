import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bookmark, PackagePlus, Pencil, Plus, RefreshCw, RotateCcw, Save, Search, Trash2, Upload } from 'lucide-react'
import { api, ApiError, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useToast } from '@/lib/toast'
import { toNumber, uid } from '@/lib/format'
import {
  Badge,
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
  Tabs,
  Textarea,
} from '@/components/ui'
import type { AuxMaterialItem, MainMaterialItem, ModuleEnvelope, SupplierItem } from '@/types'
import { AUX_CATS, MAIN_CATS, materialQuotePrice } from '@shared/calc'

type MaterialKind = 'main' | 'aux'

interface DefaultEnvelope<T> {
  data: T
  version: number
  fromSystem?: boolean
}

interface SupplierForm {
  name: string
  cat: string
  contact: string
  phone: string
  status: string
  scope: string
  address: string
  photo: string
}

interface MaterialForm {
  cat: string
  name: string
  spec: string
  unit: string
  brand: string
  supply: number
  factor: number
}

const STATUS = ['合作中', '潜在', '停止合作']

const emptyForm = (): SupplierForm => ({
  name: '',
  cat: '',
  contact: '',
  phone: '',
  status: STATUS[0],
  scope: '',
  address: '',
  photo: '',
})

const formOf = (item: SupplierItem): SupplierForm => ({
  name: item.name,
  cat: item.cat,
  contact: item.contact,
  phone: item.phone,
  status: item.status,
  scope: item.scope,
  address: item.address,
  photo: item.photo,
})

const emptyMaterialForm = (kind: MaterialKind): MaterialForm => ({
  cat: (kind === 'main' ? MAIN_CATS : AUX_CATS)[0] || '',
  name: '',
  spec: '',
  unit: '',
  brand: '',
  supply: 0,
  factor: 1.3,
})

const normalize = (raw: unknown): SupplierItem[] => {
  if (!Array.isArray(raw)) return []
  return raw.map((row) => {
    const it = (row || {}) as Partial<SupplierItem>
    const status = String(it.status ?? '')
    return {
      id: it.id ? String(it.id) : uid('sup'),
      name: String(it.name ?? ''),
      cat: String(it.cat ?? ''),
      contact: String(it.contact ?? ''),
      phone: String(it.phone ?? ''),
      status: STATUS.includes(status) ? status : '潜在',
      scope: String(it.scope ?? ''),
      address: String(it.address ?? ''),
      photo: String(it.photo ?? ''),
    }
  })
}

const statusTone = (status: string): 'ok' | 'warn' | 'neutral' =>
  status === '合作中' ? 'ok' : status === '潜在' ? 'warn' : 'neutral'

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

export default function SupplierPage() {
  const { can, tenant, usage } = useAuth()
  const toast = useToast()
  const editable = can('system', 'rw')

  const [items, setItems] = useState<SupplierItem[]>([])
  const [mains, setMains] = useState<MainMaterialItem[]>([])
  const [auxes, setAuxes] = useState<AuxMaterialItem[]>([])
  const [version, setVersion] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)

  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [batchStatus, setBatchStatus] = useState(STATUS[0])
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<SupplierItem | null>(null)
  const [form, setForm] = useState<SupplierForm>(emptyForm)
  const [errors, setErrors] = useState<{ name?: string }>({})
  const [photoLoading, setPhotoLoading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const [deleting, setDeleting] = useState<SupplierItem | null>(null)
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [defaulting, setDefaulting] = useState(false)

  const [matOpen, setMatOpen] = useState(false)
  const [matSupplier, setMatSupplier] = useState<SupplierItem | null>(null)
  const [matKind, setMatKind] = useState<MaterialKind>('main')
  const [matForm, setMatForm] = useState<MaterialForm>(() => emptyMaterialForm('main'))
  const [matErrors, setMatErrors] = useState<{ name?: string; factor?: string }>({})
  const [matSaving, setMatSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const [sup, mainRes, auxRes] = await Promise.all([
        api.get<ModuleEnvelope<SupplierItem[]>>('/api/modules/supplier'),
        api.get<ModuleEnvelope<MainMaterialItem[]>>('/api/modules/main'),
        api.get<ModuleEnvelope<AuxMaterialItem[]>>('/api/modules/aux'),
      ])
      setItems(normalize(sup.data))
      setVersion(sup.version)
      setMains(Array.isArray(mainRes.data) ? mainRes.data : [])
      setAuxes(Array.isArray(auxRes.data) ? auxRes.data : [])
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

  const reloadMaterials = useCallback(async () => {
    try {
      const [mainRes, auxRes] = await Promise.all([
        api.get<ModuleEnvelope<MainMaterialItem[]>>('/api/modules/main'),
        api.get<ModuleEnvelope<AuxMaterialItem[]>>('/api/modules/aux'),
      ])
      setMains(Array.isArray(mainRes.data) ? mainRes.data : [])
      setAuxes(Array.isArray(auxRes.data) ? auxRes.data : [])
    } catch {
      // 关联材料数仅用于展示，读取失败时保持当前值
    }
  }, [])

  const linked = useMemo(() => {
    const map = new Map<string, number>()
    const add = (id?: string) => {
      if (id) map.set(id, (map.get(id) || 0) + 1)
    }
    for (const m of mains) add(m.supplierId)
    for (const a of auxes) add(a.supplierId)
    return map
  }, [mains, auxes])

  const linkedTotal = useMemo(
    () => items.reduce((sum, s) => sum + (linked.get(s.id) || 0), 0),
    [items, linked],
  )

  const counts = useMemo(() => {
    const out: Record<string, number> = { 合作中: 0, 潜在: 0, 停止合作: 0 }
    for (const s of items) out[s.status] = (out[s.status] || 0) + 1
    return out
  }, [items])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return items.filter((s) => {
      if (statusFilter && s.status !== statusFilter) return false
      if (!kw) return true
      return [s.name, s.cat, s.contact, s.phone, s.scope, s.address].some((v) =>
        v.toLowerCase().includes(kw),
      )
    })
  }, [items, keyword, statusFilter])

  const catSuggestions = useMemo(() => {
    const set = new Set<string>()
    for (const s of items) if (s.cat) set.add(s.cat)
    return Array.from(set)
  }, [items])

  const allChecked = filtered.length > 0 && filtered.every((s) => selected.includes(s.id))

  const toggleAll = () => {
    if (allChecked) {
      const ids = new Set(filtered.map((s) => s.id))
      setSelected((prev) => prev.filter((id) => !ids.has(id)))
    } else {
      setSelected((prev) => Array.from(new Set([...prev, ...filtered.map((s) => s.id)])))
    }
  }

  const toggleOne = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const quota = tenant?.supplierQuota ?? 0
  const used = usage?.suppliers ?? items.length
  const quotaFull = quota > 0 && used >= quota

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm())
    setErrors({})
    setModalOpen(true)
  }

  const openEdit = (item: SupplierItem) => {
    setEditing(item)
    setForm(formOf(item))
    setErrors({})
    setModalOpen(true)
  }

  const submit = () => {
    const next: { name?: string } = {}
    if (!form.name.trim()) next.name = '请填写供应商名称'
    setErrors(next)
    if (next.name) return

    const item: SupplierItem = {
      id: editing?.id || uid('sup'),
      name: form.name.trim(),
      cat: form.cat.trim(),
      contact: form.contact.trim(),
      phone: form.phone.trim(),
      status: form.status,
      scope: form.scope.trim(),
      address: form.address.trim(),
      photo: form.photo,
    }
    setItems((prev) => (editing ? prev.map((s) => (s.id === editing.id ? item : s)) : [...prev, item]))
    setDirty(true)
    setModalOpen(false)
    toast.ok(editing ? '已更新供应商，点击保存后生效' : '已添加供应商，点击保存后生效')
  }

  const remove = () => {
    if (!deleting) return
    const id = deleting.id
    setItems((prev) => prev.filter((s) => s.id !== id))
    setSelected((prev) => prev.filter((x) => x !== id))
    setDirty(true)
    setDeleting(null)
    toast.ok('已删除供应商，点击保存后生效')
  }

  const applyBatchStatus = () => {
    if (!selected.length) return
    const ids = new Set(selected)
    setItems((prev) => prev.map((s) => (ids.has(s.id) ? { ...s, status: batchStatus } : s)))
    setDirty(true)
    toast.ok(`已把 ${ids.size} 家供应商设为「${batchStatus}」，点击保存后生效`)
  }

  const applyBatchDelete = () => {
    const ids = new Set(selected)
    setItems((prev) => prev.filter((s) => !ids.has(s.id)))
    setSelected([])
    setDirty(true)
    setBatchDeleteOpen(false)
    toast.ok(`已删除 ${ids.size} 家供应商，点击保存后生效`)
  }

  const onPickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
    setPhotoLoading(true)
    try {
      const dataUrl = await compressImage(file)
      setForm((prev) => ({ ...prev, photo: dataUrl }))
      toast.ok('照片已载入，点击确定后随供应商一并保存')
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setPhotoLoading(false)
    }
  }

  const save = async () => {
    if (!editable) return
    setSaving(true)
    try {
      const res = await api.put<ModuleEnvelope<SupplierItem[]>>('/api/modules/supplier', {
        data: items,
        version,
      })
      setItems(normalize(res.data))
      setVersion(res.version)
      setDirty(false)
      toast.ok('供应商列表已保存')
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
      await api.put('/api/modules/supplier/default', { data: items })
      toast.ok('已把当前列表存为供应商默认库')
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setDefaulting(false)
    }
  }

  const restoreDefault = async () => {
    setRestoring(true)
    try {
      const res = await api.get<DefaultEnvelope<SupplierItem[]>>('/api/modules/supplier/default')
      const next = normalize(res.data)
      setRestoreOpen(false)
      if (!next.length) {
        toast.err('默认库为空，暂无可恢复的数据')
        return
      }
      setItems(next)
      setSelected([])
      setDirty(true)
      toast.ok(`已载入${res.fromSystem ? '系统默认' : '默认'}供应商库（${next.length} 家），点击保存后生效`)
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setRestoring(false)
    }
  }

  const openMaterial = (supplier: SupplierItem) => {
    setMatSupplier(supplier)
    setMatKind('main')
    setMatForm(emptyMaterialForm('main'))
    setMatErrors({})
    setMatOpen(true)
  }

  const switchMatKind = (kind: MaterialKind) => {
    setMatKind(kind)
    setMatForm((prev) => ({ ...prev, cat: (kind === 'main' ? MAIN_CATS : AUX_CATS)[0] || '' }))
  }

  const submitMaterial = async () => {
    if (!matSupplier) return
    const next: { name?: string; factor?: string } = {}
    if (!matForm.name.trim()) next.name = '请填写材料名称'
    if (!(toNumber(matForm.factor, 0) > 0)) next.factor = '报价系数需大于 0'
    setMatErrors(next)
    if (next.name || next.factor) return

    const supply = toNumber(matForm.supply)
    const factor = toNumber(matForm.factor, 1)
    const price = materialQuotePrice(supply, factor)
    const base = {
      id: uid(matKind),
      cat: matForm.cat,
      name: matForm.name.trim(),
      spec: matForm.spec.trim(),
      unit: matForm.unit.trim(),
      supply,
      factor,
      price,
      brand: matForm.brand.trim(),
      supplierId: matSupplier.id,
      remark: '',
    }
    const item: MainMaterialItem | AuxMaterialItem = matKind === 'main' ? { ...base, env: '' } : base

    setMatSaving(true)
    try {
      const cur = await api.get<ModuleEnvelope<Array<MainMaterialItem | AuxMaterialItem>>>(
        `/api/modules/${matKind}`,
      )
      const list = Array.isArray(cur.data) ? cur.data : []
      await api.put(`/api/modules/${matKind}`, { data: [...list, item], version: cur.version })
      toast.ok(`已把「${base.name}」写入${matKind === 'main' ? '主材' : '辅材'}库，并关联「${matSupplier.name}」`)
      setMatOpen(false)
      await reloadMaterials()
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CONFLICT') toast.err('材料库已被他人更新，请重试')
      else toast.err(errorMessage(err))
    } finally {
      setMatSaving(false)
    }
  }

  const matPrice = materialQuotePrice(matForm.supply, matForm.factor)
  const matCats = matKind === 'main' ? MAIN_CATS : AUX_CATS
  const kindTabs: Array<{ value: MaterialKind; label: string }> = [
    { value: 'main', label: '主材' },
    { value: 'aux', label: '辅材' },
  ]

  return (
    <div>
      <PageHeader
        eyebrow="SUPPLIERS"
        title="供应商管理"
        desc="维护供应商档案与合作状态，并可从供应商直接新增主材或辅材条目，材料会自动关联到该供应商。"
        actions={
          <>
            {tenant && (
              <span className="chip num">
                供应商 {used} / 配额 {quota}
              </span>
            )}
            <Button size="sm" onClick={() => void load()} loading={loading}>
              <RefreshCw className="w-3.5 h-3.5" />
              刷新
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
          当前账号对价格库仅有只读权限，可查看供应商与关联材料；如需新增或修改，请联系主账号在「团队管理」中开通写入权限。
        </div>
      )}
      {editable && quotaFull && (
        <div className="mb-4 border border-[#DCC3AE] bg-[#FBF6F0] px-3.5 py-2.5 text-[13px] text-warn">
          供应商数量已达上限（{quota} 家），继续新增后保存会被服务端拒绝，请联系管理员提升额度。
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        <Stat label="供应商总数" value={items.length} />
        <Stat label="合作中" value={counts.合作中 || 0} />
        <Stat label="潜在" value={counts.潜在 || 0} />
        <Stat label="停止合作" value={counts.停止合作 || 0} />
        <Stat label="关联材料数" value={linkedTotal} hint="主材库 + 辅材库中已关联的条目" />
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
                  placeholder="搜索名称 / 联系人 / 电话 / 范围"
                  className="w-64 pl-8"
                  aria-label="搜索供应商"
                />
              </div>
              <Select
                small
                className="w-32"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={[{ value: '', label: '全部状态' }, ...STATUS.map((s) => ({ value: s, label: s }))]}
                aria-label="状态筛选"
              />
              <Button size="sm" variant="primary" disabled={!editable} onClick={openCreate}>
                <Plus className="w-3.5 h-3.5" />
                新建供应商
              </Button>
            </div>
          }
        >
          供应商列表
        </SectionTitle>

        {editable && selected.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-2 border border-line bg-surface2 px-3 py-2">
            <span className="text-[13px] text-ink2">已选 {selected.length} 家</span>
            <Select
              small
              className="w-32"
              value={batchStatus}
              onChange={(e) => setBatchStatus(e.target.value)}
              options={STATUS.map((s) => ({ value: s, label: s }))}
              aria-label="批量状态"
            />
            <Button size="sm" onClick={applyBatchStatus}>
              批量设为该状态
            </Button>
            <Button size="sm" variant="danger" onClick={() => setBatchDeleteOpen(true)}>
              <Trash2 className="w-3.5 h-3.5" />
              批量删除
            </Button>
            <Button size="sm" onClick={() => setSelected([])}>
              取消选择
            </Button>
          </div>
        )}

        {loading && !items.length ? (
          <Loading text="正在加载供应商" />
        ) : loadError ? (
          <Empty
            title="供应商加载失败"
            desc={loadError}
            action={<Button onClick={() => void load()}>重新加载</Button>}
          />
        ) : !items.length ? (
          <Empty
            title="还没有供应商"
            desc="新建供应商后，可在主材与辅材条目中关联，便于统一查看联系人与供货价。"
            action={
              editable ? (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button variant="primary" onClick={openCreate}>
                    新建供应商
                  </Button>
                  <Button onClick={() => setRestoreOpen(true)}>恢复默认</Button>
                </div>
              ) : undefined
            }
          />
        ) : !filtered.length ? (
          <Empty
            title="没有符合条件的供应商"
            desc="调整搜索关键词或状态筛选后再试。"
            action={
              <Button
                onClick={() => {
                  setKeyword('')
                  setStatusFilter('')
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
                  <th>名称</th>
                  <th>供应类别</th>
                  <th>联系人</th>
                  <th>电话</th>
                  <th>状态</th>
                  <th>主营范围</th>
                  <th>地址</th>
                  <th>门头照片</th>
                  <th className="text-right">关联材料</th>
                  <th className="w-32">操作</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => {
                  const count = linked.get(s.id) || 0
                  return (
                    <tr key={s.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selected.includes(s.id)}
                          onChange={() => toggleOne(s.id)}
                          aria-label={`选择 ${s.name}`}
                          className="align-middle"
                        />
                      </td>
                      <td className="text-ink font-medium">{s.name}</td>
                      <td className="whitespace-nowrap text-ink2">{s.cat || '—'}</td>
                      <td className="whitespace-nowrap text-ink2">{s.contact || '—'}</td>
                      <td className="whitespace-nowrap num text-ink2">{s.phone || '—'}</td>
                      <td className="whitespace-nowrap">
                        <Badge tone={statusTone(s.status)}>{s.status}</Badge>
                      </td>
                      <td className="max-w-[220px] text-ink2">{s.scope || '—'}</td>
                      <td className="max-w-[240px] text-ink2">{s.address || '—'}</td>
                      <td>
                        {s.photo ? (
                          <img
                            src={s.photo}
                            alt={`${s.name} 门头`}
                            className="h-10 w-16 border border-line object-cover"
                          />
                        ) : (
                          <span className="text-ink3">—</span>
                        )}
                      </td>
                      <td className="text-right num text-ink2">{count ? `${count} 条` : '—'}</td>
                      <td className="whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <IconButton
                            title={editable ? '从该供应商新增材料' : '当前为只读权限'}
                            disabled={!editable}
                            onClick={() => openMaterial(s)}
                          >
                            <PackagePlus className="w-3.5 h-3.5" />
                          </IconButton>
                          <IconButton
                            title={editable ? '编辑' : '当前为只读权限'}
                            disabled={!editable}
                            onClick={() => openEdit(s)}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </IconButton>
                          <IconButton
                            title={editable ? '删除' : '当前为只读权限'}
                            disabled={!editable}
                            onClick={() => setDeleting(s)}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </TableWrap>
        )}
      </div>

      <Modal
        open={modalOpen}
        title={editing ? `编辑供应商 · ${editing.name}` : '新建供应商'}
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
            <SectionTitle>基本信息</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="名称" required error={errors.name}>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="如：华东瓷砖供应链"
                />
              </Field>
              <Field label="供应类别">
                <Input
                  list="supplier-cat-options"
                  value={form.cat}
                  onChange={(e) => setForm({ ...form, cat: e.target.value })}
                  placeholder="如：瓷砖 / 地板 / 定制"
                />
                <datalist id="supplier-cat-options">
                  {catSuggestions.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Field>
              <Field label="合作状态">
                <Select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  options={STATUS.map((s) => ({ value: s, label: s }))}
                />
              </Field>
              <Field label="联系人">
                <Input value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
              </Field>
              <Field label="电话">
                <Input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="num"
                  placeholder="手机号或座机"
                />
              </Field>
              <Field label="地址">
                <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </Field>
              <Field label="主营范围" className="sm:col-span-2">
                <Textarea
                  rows={2}
                  value={form.scope}
                  onChange={(e) => setForm({ ...form, scope: e.target.value })}
                  placeholder="如：抛釉砖、仿古砖、岩板"
                />
              </Field>
            </div>
          </div>

          <div>
            <SectionTitle>门头照片</SectionTitle>
            <div className="flex flex-wrap items-center gap-3">
              <div className="h-20 w-32 border border-line bg-surface2 flex items-center justify-center overflow-hidden">
                {form.photo ? (
                  <img src={form.photo} alt="门头照片" className="max-h-full max-w-full object-contain" />
                ) : (
                  <span className="text-[12px] text-ink3">未上传</span>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void onPickPhoto(e)}
              />
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Button size="sm" disabled={!editable || photoLoading} onClick={() => fileRef.current?.click()}>
                    <Upload className="w-3.5 h-3.5" />
                    {photoLoading ? '处理中' : '上传照片'}
                  </Button>
                  <Button
                    size="sm"
                    disabled={!editable || !form.photo}
                    onClick={() => setForm({ ...form, photo: '' })}
                  >
                    清除
                  </Button>
                </div>
                <div className="text-[12px] text-ink3">
                  支持 JPG / PNG / WEBP，单张不超过 8MB，上传后自动压缩。
                </div>
              </div>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={matOpen}
        title={matSupplier ? `从供应商新增材料 · ${matSupplier.name}` : '从供应商新增材料'}
        onClose={() => setMatOpen(false)}
        width="max-w-xl"
        footer={
          <>
            <Button onClick={() => setMatOpen(false)}>取消</Button>
            <Button variant="primary" loading={matSaving} onClick={() => void submitMaterial()}>
              写入材料库
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Tabs items={kindTabs} value={matKind} onChange={switchMatKind} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="分类">
              <Select
                value={matForm.cat}
                onChange={(e) => setMatForm({ ...matForm, cat: e.target.value })}
                options={matCats.map((c) => ({ value: c, label: c }))}
              />
            </Field>
            <Field label="名称" required error={matErrors.name}>
              <Input
                value={matForm.name}
                onChange={(e) => setMatForm({ ...matForm, name: e.target.value })}
                placeholder="如：抛釉砖 800×800"
              />
            </Field>
            <Field label="规格">
              <Input value={matForm.spec} onChange={(e) => setMatForm({ ...matForm, spec: e.target.value })} />
            </Field>
            <Field label="单位">
              <Input value={matForm.unit} onChange={(e) => setMatForm({ ...matForm, unit: e.target.value })} />
            </Field>
            <Field label="品牌">
              <Input value={matForm.brand} onChange={(e) => setMatForm({ ...matForm, brand: e.target.value })} />
            </Field>
            <Field label="供货价">
              <NumberInput value={matForm.supply} min={0} onChange={(v) => setMatForm({ ...matForm, supply: v })} />
            </Field>
            <Field label="报价系数" required error={matErrors.factor}>
              <NumberInput value={matForm.factor} min={0} onChange={(v) => setMatForm({ ...matForm, factor: v })} />
            </Field>
            <Field label="对外报价" hint="供货价 × 报价系数，自动计算">
              <div className="field flex items-center bg-paper">
                <Money value={matPrice} />
              </div>
            </Field>
          </div>

          <div className="text-[12px] text-ink3">
            提交后会直接写入{matKind === 'main' ? '主材' : '辅材'}库，并自动关联供应商「{matSupplier?.name || ''}」。
          </div>
        </div>
      </Modal>

      <Confirm
        open={!!deleting}
        title="删除供应商"
        danger
        confirmText="删除"
        message={
          deleting
            ? `确认从列表中删除「${deleting.name}」？主材库与辅材库中关联该供应商的 ${
                linked.get(deleting.id) || 0
              } 条材料不会丢失，仅会失去供应商关联。点击保存后生效。`
            : ''
        }
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />

      <Confirm
        open={batchDeleteOpen}
        title="批量删除供应商"
        danger
        confirmText="删除"
        message={`确认从列表中删除已勾选的 ${selected.length} 家供应商？关联材料不会丢失，仅会失去供应商关联。点击保存后生效。`}
        onConfirm={applyBatchDelete}
        onCancel={() => setBatchDeleteOpen(false)}
      />

      <Confirm
        open={restoreOpen}
        title="恢复默认供应商库"
        danger
        confirmText="恢复默认"
        loading={restoring}
        message="将读取默认供应商库并替换当前全部供应商，未保存的修改会丢失。"
        onConfirm={() => void restoreDefault()}
        onCancel={() => setRestoreOpen(false)}
      />
    </div>
  )
}
