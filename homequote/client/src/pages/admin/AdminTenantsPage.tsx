import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarClock, Pencil, Plus, Power, RefreshCw } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useToast } from '@/lib/toast'
import { daysLeft, fmtDate } from '@/lib/format'
import {
  Badge,
  Button,
  Confirm,
  Empty,
  Field,
  Input,
  Loading,
  Modal,
  NumberInput,
  PageHeader,
  SectionTitle,
  Select,
  TableWrap,
  Textarea,
} from '@/components/ui'
import type { Tenant } from '@/types'

interface AdminTenant extends Tenant {
  note: string
  createdAt: string
  members: number
  projects: number
  owner: { id: string; username: string; displayName: string } | null
}

type Plan = 'personal' | 'team'

const PLAN_LABEL: Record<Plan, string> = { personal: '个人版', team: '团队版' }

const PLAN_OPTIONS = [
  { value: 'personal', label: '个人版' },
  { value: 'team', label: '团队版' },
]

const PLAN_DEFAULTS: Record<Plan, { seats: number; projectQuota: number; supplierQuota: number }> = {
  personal: { seats: 1, projectQuota: 100, supplierQuota: 100 },
  team: { seats: 3, projectQuota: 500, supplierQuota: 500 },
}

const STATUS_FILTER_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: 'active', label: '启用' },
  { value: 'suspended', label: '已停用' },
]

const PLAN_FILTER_OPTIONS = [{ value: '', label: '全部套餐' }, ...PLAN_OPTIONS]

interface CreateForm {
  name: string
  plan: Plan
  seats: number
  projectQuota: number
  supplierQuota: number
  durationDays: number
  ownerUsername: string
  ownerName: string
  ownerPassword: string
  note: string
}

interface EditForm {
  name: string
  plan: Plan
  seats: number
  projectQuota: number
  supplierQuota: number
  status: 'active' | 'suspended'
  note: string
}

const newCreateForm = (): CreateForm => ({
  name: '',
  plan: 'team',
  ...PLAN_DEFAULTS.team,
  durationDays: 365,
  ownerUsername: '',
  ownerName: '',
  ownerPassword: '',
  note: '',
})

const editFormOf = (tenant: AdminTenant): EditForm => ({
  name: tenant.name,
  plan: tenant.plan,
  seats: tenant.seats,
  projectQuota: tenant.projectQuota,
  supplierQuota: tenant.supplierQuota,
  status: tenant.status,
  note: tenant.note || '',
})

export default function AdminTenantsPage() {
  const toast = useToast()

  const [items, setItems] = useState<AdminTenant[]>([])
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [planFilter, setPlanFilter] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [createForm, setCreateForm] = useState<CreateForm>(newCreateForm)
  const [creating, setCreating] = useState(false)

  const [editTarget, setEditTarget] = useState<AdminTenant | null>(null)
  const [editForm, setEditForm] = useState<EditForm | null>(null)
  const [saving, setSaving] = useState(false)

  const [extendTarget, setExtendTarget] = useState<AdminTenant | null>(null)
  const [extendDays, setExtendDays] = useState(365)
  const [extending, setExtending] = useState(false)

  const [statusTarget, setStatusTarget] = useState<AdminTenant | null>(null)
  const [statusSaving, setStatusSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get<{ items: AdminTenant[] }>('/api/admin/tenants')
      setItems(res.items)
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const keyword = q.trim().toLowerCase()
    return items.filter((t) => {
      if (statusFilter && t.status !== statusFilter) return false
      if (planFilter && t.plan !== planFilter) return false
      if (!keyword) return true
      return (
        t.name.toLowerCase().includes(keyword) ||
        (t.owner?.username || '').toLowerCase().includes(keyword) ||
        (t.note || '').toLowerCase().includes(keyword)
      )
    })
  }, [items, q, statusFilter, planFilter])

  const changeCreatePlan = (plan: Plan) => {
    setCreateForm((prev) => ({ ...prev, plan, ...PLAN_DEFAULTS[plan] }))
  }

  const submitCreate = async () => {
    const name = createForm.name.trim()
    if (!name) {
      toast.err('请填写租户名称')
      return
    }
    const ownerUsername = createForm.ownerUsername.trim()
    if (ownerUsername.length < 3 || ownerUsername.length > 32) {
      toast.err('主账号需为 3–32 个字符')
      return
    }
    if (!/^[A-Za-z0-9_.\-@]+$/.test(ownerUsername)) {
      toast.err('主账号仅支持字母、数字、下划线、点、减号与 @')
      return
    }
    if (createForm.ownerPassword.length < 6) {
      toast.err('主账号密码至少 6 位')
      return
    }
    setCreating(true)
    try {
      await api.post('/api/admin/tenants', {
        name,
        plan: createForm.plan,
        seats: createForm.seats,
        projectQuota: createForm.projectQuota,
        supplierQuota: createForm.supplierQuota,
        durationDays: createForm.durationDays,
        ownerUsername,
        ownerName: createForm.ownerName.trim() || ownerUsername,
        ownerPassword: createForm.ownerPassword,
        note: createForm.note.trim(),
      })
      toast.ok(`已开通租户「${name}」`)
      setCreateOpen(false)
      setCreateForm(newCreateForm())
      await load()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setCreating(false)
    }
  }

  const openEdit = (tenant: AdminTenant) => {
    setEditTarget(tenant)
    setEditForm(editFormOf(tenant))
  }

  const submitEdit = async () => {
    if (!editTarget || !editForm) return
    const name = editForm.name.trim()
    if (!name) {
      toast.err('租户名称不能为空')
      return
    }
    setSaving(true)
    try {
      await api.patch(`/api/admin/tenants/${editTarget.id}`, {
        name,
        plan: editForm.plan,
        seats: editForm.seats,
        projectQuota: editForm.projectQuota,
        supplierQuota: editForm.supplierQuota,
        status: editForm.status,
        note: editForm.note.trim(),
      })
      toast.ok('已保存租户信息')
      setEditTarget(null)
      setEditForm(null)
      await load()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const submitExtend = async () => {
    if (!extendTarget) return
    if (!Number.isFinite(extendDays) || extendDays < 1 || extendDays > 3650) {
      toast.err('延期天数需为 1–3650 天')
      return
    }
    setExtending(true)
    try {
      await api.patch(`/api/admin/tenants/${extendTarget.id}`, { extendDays })
      toast.ok(`已为「${extendTarget.name}」延期 ${extendDays} 天`)
      setExtendTarget(null)
      await load()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setExtending(false)
    }
  }

  const toggleStatus = async () => {
    if (!statusTarget) return
    const next = statusTarget.status === 'active' ? 'suspended' : 'active'
    setStatusSaving(true)
    try {
      await api.patch(`/api/admin/tenants/${statusTarget.id}`, { status: next })
      toast.ok(next === 'active' ? '已启用租户' : '已停用租户')
      setStatusTarget(null)
      await load()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setStatusSaving(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="TENANTS"
        title="租户管理"
        desc="开通租户与主账号，维护套餐、席位与各项配额，并处理到期延期与停用。"
        actions={
          <>
            <Button size="sm" onClick={() => void load()} loading={loading}>
              <RefreshCw className="w-3.5 h-3.5" />
              刷新
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setCreateForm(newCreateForm())
                setCreateOpen(true)
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              新建租户
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-end gap-3 mb-3">
        <div className="w-full sm:w-64">
          <Field label="搜索">
            <Input
              small
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="租户名称 / 主账号 / 备注"
              aria-label="搜索租户"
            />
          </Field>
        </div>
        <div className="w-36">
          <Field label="状态">
            <Select
              small
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={STATUS_FILTER_OPTIONS}
              aria-label="状态筛选"
            />
          </Field>
        </div>
        <div className="w-36">
          <Field label="套餐">
            <Select
              small
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
              options={PLAN_FILTER_OPTIONS}
              aria-label="套餐筛选"
            />
          </Field>
        </div>
        <div className="text-[12px] text-ink3 pb-2 num">
          共 {filtered.length} / {items.length} 个租户
        </div>
      </div>

      {loading && !items.length ? (
        <Loading text="正在加载租户" />
      ) : !items.length ? (
        <Empty
          title="还没有租户"
          desc="开通租户后会自动创建对应的主账号，主账号可登录并开通成员账号。"
          action={
            <Button
              variant="primary"
              onClick={() => {
                setCreateForm(newCreateForm())
                setCreateOpen(true)
              }}
            >
              新建租户
            </Button>
          }
        />
      ) : !filtered.length ? (
        <Empty
          title="没有符合条件的租户"
          desc="可调整搜索关键字或清空状态、套餐筛选。"
          action={
            <Button
              onClick={() => {
                setQ('')
                setStatusFilter('')
                setPlanFilter('')
              }}
            >
              清空筛选
            </Button>
          }
        />
      ) : (
        <TableWrap>
          <table className="table">
            <thead>
              <tr>
                <th>名称</th>
                <th>套餐</th>
                <th className="text-right">席位（已用 / 上限）</th>
                <th className="text-right">项目（已有 / 配额）</th>
                <th className="text-right">供应商配额</th>
                <th>到期时间</th>
                <th>状态</th>
                <th>备注</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => {
                const left = daysLeft(t.planExpiresAt)
                const expired = left !== null && left <= 0
                return (
                  <tr key={t.id}>
                    <td className="min-w-[180px]">
                      <div className="text-ink font-medium">{t.name}</div>
                      <div className="text-[12px] text-ink3 num">
                        {t.owner ? `主账号 ${t.owner.username}` : '暂无主账号'}
                      </div>
                    </td>
                    <td className="text-ink2 whitespace-nowrap">{PLAN_LABEL[t.plan]}</td>
                    <td className="text-right num whitespace-nowrap">
                      {t.members} / {t.seats}
                    </td>
                    <td className="text-right num whitespace-nowrap">
                      {t.projects} / {t.projectQuota}
                    </td>
                    <td className="text-right num whitespace-nowrap">{t.supplierQuota}</td>
                    <td className="num whitespace-nowrap">
                      {t.planExpiresAt ? (
                        <>
                          <span className="text-ink2">{fmtDate(t.planExpiresAt)}</span>
                          <span className={expired ? 'text-err' : left !== null && left <= 7 ? 'text-warn' : 'text-ink3'}>
                            {' · '}
                            {expired ? '已到期' : `剩 ${left} 天`}
                          </span>
                        </>
                      ) : (
                        <span className="text-ink3">长期有效</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      <Badge tone={t.status === 'active' ? 'ok' : 'neutral'}>
                        {t.status === 'active' ? '启用' : '已停用'}
                      </Badge>
                    </td>
                    <td className="text-ink2 max-w-[200px] truncate" title={t.note}>
                      {t.note || '—'}
                    </td>
                    <td className="whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Button size="sm" onClick={() => openEdit(t)}>
                          <Pencil className="w-3.5 h-3.5" />
                          编辑
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => {
                            setExtendTarget(t)
                            setExtendDays(365)
                          }}
                        >
                          <CalendarClock className="w-3.5 h-3.5" />
                          延期
                        </Button>
                        <Button
                          size="sm"
                          variant={t.status === 'active' ? 'danger' : 'ghost'}
                          onClick={() => setStatusTarget(t)}
                        >
                          <Power className="w-3.5 h-3.5" />
                          {t.status === 'active' ? '停用' : '启用'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </TableWrap>
      )}

      <Modal
        open={createOpen}
        title="新建租户"
        onClose={() => setCreateOpen(false)}
        width="max-w-2xl"
        footer={
          <>
            <Button onClick={() => setCreateOpen(false)}>取消</Button>
            <Button variant="primary" loading={creating} onClick={() => void submitCreate()}>
              开通租户
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div>
            <SectionTitle>租户信息</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="租户名称" required>
                <Input
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  placeholder="如：某某装饰设计"
                />
              </Field>
              <Field label="套餐" hint="切换套餐会带出默认配额，可再手动调整">
                <Select
                  value={createForm.plan}
                  onChange={(e) => changeCreatePlan(e.target.value as Plan)}
                  options={PLAN_OPTIONS}
                />
              </Field>
              <Field label="席位数" hint="含主账号，1–500 席">
                <NumberInput
                  value={createForm.seats}
                  onChange={(value) => setCreateForm({ ...createForm, seats: value })}
                  step="1"
                  min={1}
                  max={500}
                />
              </Field>
              <Field label="项目配额" hint="可创建的工程项目数量">
                <NumberInput
                  value={createForm.projectQuota}
                  onChange={(value) => setCreateForm({ ...createForm, projectQuota: value })}
                  step="1"
                  min={1}
                  max={100000}
                />
              </Field>
              <Field label="供应商配额" hint="可维护的供应商数量">
                <NumberInput
                  value={createForm.supplierQuota}
                  onChange={(value) => setCreateForm({ ...createForm, supplierQuota: value })}
                  step="1"
                  min={1}
                  max={100000}
                />
              </Field>
              <Field label="有效天数" hint="1–3650 天，到期后需延期或兑换">
                <NumberInput
                  value={createForm.durationDays}
                  onChange={(value) => setCreateForm({ ...createForm, durationDays: value })}
                  step="1"
                  min={1}
                  max={3650}
                />
              </Field>
            </div>
          </div>

          <div>
            <SectionTitle>主账号</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="账号" required hint="3–32 位字母、数字、下划线等">
                <Input
                  value={createForm.ownerUsername}
                  onChange={(e) => setCreateForm({ ...createForm, ownerUsername: e.target.value })}
                  placeholder="如：zhangsan"
                  autoComplete="off"
                />
              </Field>
              <Field label="姓名" hint="留空则使用账号名">
                <Input
                  value={createForm.ownerName}
                  onChange={(e) => setCreateForm({ ...createForm, ownerName: e.target.value })}
                  placeholder="用于协作显示"
                />
              </Field>
              <Field label="密码" required hint="至少 6 位">
                <Input
                  type="password"
                  value={createForm.ownerPassword}
                  onChange={(e) => setCreateForm({ ...createForm, ownerPassword: e.target.value })}
                  autoComplete="new-password"
                />
              </Field>
            </div>
          </div>

          <div>
            <SectionTitle>备注</SectionTitle>
            <Textarea
              rows={2}
              value={createForm.note}
              onChange={(e) => setCreateForm({ ...createForm, note: e.target.value })}
              placeholder="如：渠道来源、联系人、结算周期"
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={!!editTarget && !!editForm}
        title={editTarget ? `编辑租户 · ${editTarget.name}` : '编辑租户'}
        onClose={() => {
          setEditTarget(null)
          setEditForm(null)
        }}
        width="max-w-2xl"
        footer={
          <>
            <Button
              onClick={() => {
                setEditTarget(null)
                setEditForm(null)
              }}
            >
              取消
            </Button>
            <Button variant="primary" loading={saving} onClick={() => void submitEdit()}>
              保存
            </Button>
          </>
        }
      >
        {editForm && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="租户名称" required>
              <Input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
            </Field>
            <Field label="套餐">
              <Select
                value={editForm.plan}
                onChange={(e) => setEditForm({ ...editForm, plan: e.target.value as Plan })}
                options={PLAN_OPTIONS}
              />
            </Field>
            <Field label="席位数" hint="含主账号，1–500 席">
              <NumberInput
                value={editForm.seats}
                onChange={(value) => setEditForm({ ...editForm, seats: value })}
                step="1"
                min={1}
                max={500}
              />
            </Field>
            <Field label="项目配额">
              <NumberInput
                value={editForm.projectQuota}
                onChange={(value) => setEditForm({ ...editForm, projectQuota: value })}
                step="1"
                min={1}
                max={100000}
              />
            </Field>
            <Field label="供应商配额">
              <NumberInput
                value={editForm.supplierQuota}
                onChange={(value) => setEditForm({ ...editForm, supplierQuota: value })}
                step="1"
                min={1}
                max={100000}
              />
            </Field>
            <Field label="状态" hint="停用会强制下线该租户全部成员">
              <Select
                value={editForm.status}
                onChange={(e) => setEditForm({ ...editForm, status: e.target.value as 'active' | 'suspended' })}
                options={[
                  { value: 'active', label: '启用' },
                  { value: 'suspended', label: '停用' },
                ]}
              />
            </Field>
            <Field label="备注" className="sm:col-span-2">
              <Textarea
                rows={2}
                value={editForm.note}
                onChange={(e) => setEditForm({ ...editForm, note: e.target.value })}
                placeholder="如：渠道来源、联系人、结算周期"
              />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={!!extendTarget}
        title={extendTarget ? `延期 · ${extendTarget.name}` : '延期'}
        onClose={() => setExtendTarget(null)}
        width="max-w-md"
        footer={
          <>
            <Button onClick={() => setExtendTarget(null)}>取消</Button>
            <Button variant="primary" loading={extending} onClick={() => void submitExtend()}>
              确认延期
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="text-[13px] text-ink2">
            当前到期时间：
            <span className="num text-ink">{extendTarget ? fmtDate(extendTarget.planExpiresAt) : '—'}</span>
          </div>
          <Field label="延期天数" required hint="1–3650 天；已到期的租户从今天开始顺延">
            <NumberInput value={extendDays} onChange={setExtendDays} step="1" min={1} max={3650} />
          </Field>
        </div>
      </Modal>

      <Confirm
        open={!!statusTarget}
        title={statusTarget?.status === 'active' ? '停用租户' : '启用租户'}
        confirmText={statusTarget?.status === 'active' ? '停用' : '启用'}
        danger={statusTarget?.status === 'active'}
        loading={statusSaving}
        message={
          statusTarget?.status === 'active'
            ? `停用后「${statusTarget.name}」下所有账号将无法登录，已登录的成员会被强制下线，数据保留。`
            : `启用后「${statusTarget?.name || ''}」的账号可重新登录并继续使用。`
        }
        onConfirm={() => void toggleStatus()}
        onCancel={() => setStatusTarget(null)}
      />
    </div>
  )
}
