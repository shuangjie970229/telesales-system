import { useCallback, useEffect, useMemo, useState } from 'react'
import { Copy, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useProjects } from '@/lib/project'
import { useToast } from '@/lib/toast'
import { today } from '@/lib/format'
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
  PageHeader,
  SectionTitle,
  Select,
  Stat,
  TableWrap,
  Textarea,
} from '@/components/ui'
import type { Project, ProjectStats } from '@/types'
import { PROJECT_STATUS } from '@shared/calc'

interface ProjectForm {
  code: string
  name: string
  address: string
  size: string
  owner: string
  phone: string
  status: string
  operator: string
  delivery: string
  time: string
  remark: string
}

const emptyForm = (): ProjectForm => ({
  code: '',
  name: '',
  address: '',
  size: '',
  owner: '',
  phone: '',
  status: PROJECT_STATUS[2] || '未施工',
  operator: '',
  delivery: '',
  time: today(),
  remark: '',
})

const formOf = (p: Project): ProjectForm => ({
  code: p.code || '',
  name: p.name || '',
  address: p.address || '',
  size: p.size === undefined || p.size === null ? '' : String(p.size),
  owner: p.owner || '',
  phone: p.phone || '',
  status: p.status || PROJECT_STATUS[2] || '未施工',
  operator: p.operator || '',
  delivery: p.delivery || '',
  time: p.time || '',
  remark: p.remark || '',
})

const EMPTY_STATS: ProjectStats = { total: 0, 已开工: 0, 待合作: 0, 未施工: 0, 已完成: 0, thisMonth: 0 }

export default function ProjectsPage() {
  const { tenant, usage, can, refresh: refreshAuth } = useAuth()
  const { currentId, setCurrentId, refresh: refreshProjects } = useProjects()
  const toast = useToast()

  const writable = can('site', 'rw')
  const quota = tenant?.projectQuota ?? 0
  const used = usage?.projects ?? 0
  const quotaFull = !!tenant && used >= quota

  const [items, setItems] = useState<Project[]>([])
  const [stats, setStats] = useState<ProjectStats>(EMPTY_STATS)
  const [loading, setLoading] = useState(true)
  const [keyword, setKeyword] = useState('')
  const [status, setStatus] = useState('')
  const [selected, setSelected] = useState<string[]>([])

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Project | null>(null)
  const [form, setForm] = useState<ProjectForm>(emptyForm)
  const [errors, setErrors] = useState<{ name?: string; size?: string }>({})
  const [saving, setSaving] = useState(false)

  const [deleting, setDeleting] = useState<Project | null>(null)
  const [removing, setRemoving] = useState(false)
  const [copying, setCopying] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get<{ items: Project[]; stats: ProjectStats }>('/api/projects')
      setItems(res.items)
      setStats(res.stats)
      setSelected((prev) => prev.filter((id) => res.items.some((p) => p.id === id)))
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  const reloadAll = useCallback(async () => {
    await Promise.all([load(), refreshProjects(), refreshAuth()])
  }, [load, refreshProjects, refreshAuth])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return items.filter((p) => {
      if (status && p.status !== status) return false
      if (!kw) return true
      return [p.name, p.code, p.owner, p.address].some((v) => String(v || '').toLowerCase().includes(kw))
    })
  }, [items, keyword, status])

  const allChecked = filtered.length > 0 && filtered.every((p) => selected.includes(p.id))

  const toggleAll = () => {
    if (allChecked) {
      const ids = new Set(filtered.map((p) => p.id))
      setSelected((prev) => prev.filter((id) => !ids.has(id)))
    } else {
      setSelected((prev) => Array.from(new Set([...prev, ...filtered.map((p) => p.id)])))
    }
  }

  const toggleOne = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm())
    setErrors({})
    setModalOpen(true)
  }

  const openEdit = (project: Project) => {
    setEditing(project)
    setForm(formOf(project))
    setErrors({})
    setModalOpen(true)
  }

  const submit = async () => {
    const next: { name?: string; size?: string } = {}
    if (!form.name.trim()) next.name = '请填写项目名称'
    const sizeText = form.size.trim()
    const sizeNum = sizeText === '' ? 0 : Number(sizeText)
    if (!Number.isFinite(sizeNum) || sizeNum < 0) next.size = '面积需为非负数字'
    setErrors(next)
    if (next.name || next.size) return

    const body = {
      code: form.code.trim(),
      name: form.name.trim(),
      address: form.address.trim(),
      size: sizeNum,
      owner: form.owner.trim(),
      phone: form.phone.trim(),
      status: form.status,
      operator: form.operator.trim(),
      delivery: form.delivery.trim(),
      time: form.time.trim(),
      remark: form.remark.trim(),
    }

    setSaving(true)
    try {
      if (editing) {
        await api.patch(`/api/projects/${editing.id}`, body)
        toast.ok('已保存项目信息')
      } else {
        await api.post('/api/projects', body)
        toast.ok('已新建项目')
      }
      setModalOpen(false)
      await reloadAll()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!deleting) return
    setRemoving(true)
    try {
      await api.del(`/api/projects/${deleting.id}`)
      toast.ok('已删除项目')
      setDeleting(null)
      await reloadAll()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setRemoving(false)
    }
  }

  const batchCopy = async () => {
    if (!selected.length) return
    setCopying(true)
    try {
      const res = await api.post<{ items: Project[] }>('/api/projects/batch-copy', { ids: selected })
      toast.ok(`已复制 ${res.items.length} 个项目`)
      setSelected([])
      await reloadAll()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setCopying(false)
    }
  }

  const copyDisabled = !writable || selected.length === 0 || (!!tenant && used + selected.length > quota)

  return (
    <div>
      <PageHeader
        eyebrow="PROJECTS"
        title="工程项目"
        desc="维护项目档案与状态，报价、工地清单与记账都以项目为单位展开。"
        actions={
          <>
            {tenant && (
              <span className="chip num">
                项目 {used} / 配额 {quota}
              </span>
            )}
            <Button size="sm" onClick={() => void load()} loading={loading}>
              <RefreshCw className="w-3.5 h-3.5" />
              刷新
            </Button>
            <Button
              size="sm"
              onClick={() => void batchCopy()}
              loading={copying}
              disabled={copyDisabled}
              title={
                !writable
                  ? '当前为只读权限'
                  : selected.length === 0
                    ? '请先勾选要复制的项目'
                    : '复制所选项目（含报价与价格数据）'
              }
            >
              <Copy className="w-3.5 h-3.5" />
              批量复制{selected.length ? `（${selected.length}）` : ''}
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={openCreate}
              disabled={!writable || quotaFull}
              title={
                !writable
                  ? '当前为只读权限'
                  : quotaFull
                    ? `项目数已达上限（${quota} 个），请联系管理员提升额度`
                    : '新建项目'
              }
            >
              <Plus className="w-3.5 h-3.5" />
              新建项目
            </Button>
          </>
        }
      />

      {!writable && (
        <div className="mb-4 border border-line2 bg-surface2 px-3 py-2 text-[12px] text-ink2">
          当前账号对工程项目仅有只读权限，如需新建或修改，请联系主账号在「团队管理」中开通。
        </div>
      )}
      {writable && quotaFull && (
        <div className="mb-4 border border-[#DCC3AE] bg-[#FBF6F0] px-3 py-2 text-[12px] text-warn">
          项目数已达上限（{quota} 个），无法继续新建或复制，请联系管理员提升额度。
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <Stat label="全部" value={stats.total} />
        <Stat label="已开工" value={stats.已开工} />
        <Stat label="待合作" value={stats.待合作} />
        <Stat label="未施工" value={stats.未施工} />
        <Stat label="已完成" value={stats.已完成} />
        <Stat label="本月新增" value={stats.thisMonth} />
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
                  placeholder="搜索名称 / 编号 / 业主 / 地址"
                  className="w-64 pl-8"
                  aria-label="搜索项目"
                />
              </div>
              <Select
                small
                className="w-32"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                options={[{ value: '', label: '全部状态' }, ...PROJECT_STATUS.map((s) => ({ value: s, label: s }))]}
                aria-label="状态筛选"
              />
            </div>
          }
        >
          项目列表
        </SectionTitle>

        {loading && !items.length ? (
          <Loading text="正在加载项目" />
        ) : !items.length ? (
          <Empty
            title="还没有项目"
            desc="新建项目后即可录入房屋结构与客户报价。"
            action={
              writable && !quotaFull ? (
                <Button variant="primary" onClick={openCreate}>
                  新建项目
                </Button>
              ) : undefined
            }
          />
        ) : !filtered.length ? (
          <Empty
            title="没有符合条件的项目"
            desc="调整搜索关键词或状态筛选后再试。"
            action={
              <Button
                onClick={() => {
                  setKeyword('')
                  setStatus('')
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
                  <th>立项日期</th>
                  <th>编号</th>
                  <th>项目名称</th>
                  <th>地址</th>
                  <th>业主</th>
                  <th>电话</th>
                  <th className="text-right">面积</th>
                  <th>状态</th>
                  <th>操作人</th>
                  <th>交付日期</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => {
                  const isCurrent = p.id === currentId
                  return (
                    <tr key={p.id} className={isCurrent ? 'bg-wash' : ''}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selected.includes(p.id)}
                          onChange={() => toggleOne(p.id)}
                          aria-label={`选择 ${p.name}`}
                          className="align-middle"
                        />
                      </td>
                      <td className="num text-ink2 whitespace-nowrap">{p.time || '—'}</td>
                      <td className="num text-ink2 whitespace-nowrap">{p.code}</td>
                      <td className="text-ink font-medium">
                        <span className="inline-flex items-center gap-2">
                          {p.name}
                          {isCurrent && <Badge tone="accent">当前</Badge>}
                        </span>
                      </td>
                      <td className="text-ink2 max-w-[220px]">{p.address || '—'}</td>
                      <td className="text-ink2 whitespace-nowrap">{p.owner || '—'}</td>
                      <td className="num text-ink2 whitespace-nowrap">{p.phone || '—'}</td>
                      <td className="text-right num whitespace-nowrap">{p.size} ㎡</td>
                      <td className="whitespace-nowrap">
                        <Badge tone={p.status === '已开工' ? 'ok' : p.status === '待合作' ? 'warn' : 'neutral'}>
                          {p.status}
                        </Badge>
                      </td>
                      <td className="text-ink2 whitespace-nowrap">{p.operator || '—'}</td>
                      <td className="num text-ink2 whitespace-nowrap">{p.delivery || '—'}</td>
                      <td className="whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            disabled={isCurrent}
                            onClick={() => {
                              setCurrentId(p.id)
                              toast.ok(`已切换到「${p.name}」`)
                            }}
                          >
                            {isCurrent ? '当前项目' : '设为当前'}
                          </Button>
                          <IconButton
                            title={writable ? '编辑' : '当前为只读权限'}
                            disabled={!writable}
                            onClick={() => openEdit(p)}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </IconButton>
                          <IconButton
                            title={writable ? '删除' : '当前为只读权限'}
                            disabled={!writable}
                            onClick={() => setDeleting(p)}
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
        title={editing ? `编辑项目 · ${editing.code}` : '新建项目'}
        onClose={() => setModalOpen(false)}
        width="max-w-2xl"
        footer={
          <>
            <Button onClick={() => setModalOpen(false)}>取消</Button>
            <Button variant="primary" loading={saving} onClick={() => void submit()}>
              {editing ? '保存' : '新建'}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div>
            <SectionTitle>基本信息</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="项目名称" required error={errors.name}>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="如：XX 花园 3 栋 1201"
                />
              </Field>
              <Field label="项目编号" hint="留空则自动生成">
                <Input
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="PRJ-20240101-001"
                />
              </Field>
              <Field label="地址" className="sm:col-span-2">
                <Input
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="项目详细地址"
                />
              </Field>
              <Field label="面积（㎡）" error={errors.size} hint="非负数字">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.size}
                  onChange={(e) => setForm({ ...form, size: e.target.value })}
                  placeholder="0"
                  className="num"
                />
              </Field>
              <Field label="状态">
                <Select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  options={PROJECT_STATUS.map((s) => ({ value: s, label: s }))}
                />
              </Field>
            </div>
          </div>

          <div>
            <SectionTitle>业主信息</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="业主">
                <Input value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} />
              </Field>
              <Field label="电话">
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </Field>
            </div>
          </div>

          <div>
            <SectionTitle>进度与备注</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="操作人">
                <Input value={form.operator} onChange={(e) => setForm({ ...form, operator: e.target.value })} />
              </Field>
              <Field label="立项日期">
                <Input type="date" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
              </Field>
              <Field label="交付日期">
                <Input
                  type="date"
                  value={form.delivery}
                  onChange={(e) => setForm({ ...form, delivery: e.target.value })}
                />
              </Field>
              <Field label="备注" className="sm:col-span-3">
                <Textarea
                  rows={3}
                  value={form.remark}
                  onChange={(e) => setForm({ ...form, remark: e.target.value })}
                  placeholder="补充说明，如付款方式、特殊要求"
                />
              </Field>
            </div>
          </div>
        </div>
      </Modal>

      <Confirm
        open={!!deleting}
        title="删除项目"
        danger
        confirmText="删除项目"
        loading={removing}
        message={
          deleting
            ? `确认删除「${deleting.name}」？该项目的客户报价、报价快照、工地清单与记账数据会一并删除，且无法恢复。`
            : ''
        }
        onConfirm={() => void remove()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}
