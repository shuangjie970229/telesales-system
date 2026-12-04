import { useCallback, useEffect, useMemo, useState } from 'react'
import { KeyRound, Pencil, Power, RefreshCw } from 'lucide-react'
import { api, errorMessage, qs } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useToast } from '@/lib/toast'
import { fmtDate, fmtDateTime } from '@/lib/format'
import {
  Badge,
  Button,
  Confirm,
  Empty,
  Field,
  Input,
  Loading,
  Modal,
  PageHeader,
  Select,
  TableWrap,
} from '@/components/ui'
import type { Member, Role } from '@/types'

interface TenantOption {
  id: string
  name: string
}

const ROLE_LABEL: Record<Role, string> = {
  platform_admin: '平台管理员',
  owner: '主账号',
  member: '成员',
}

export default function AdminUsersPage() {
  const { user } = useAuth()
  const toast = useToast()

  const [items, setItems] = useState<Member[]>([])
  const [tenants, setTenants] = useState<TenantOption[]>([])
  const [loading, setLoading] = useState(true)
  const [tenantId, setTenantId] = useState('')
  const [q, setQ] = useState('')
  const [appliedQ, setAppliedQ] = useState('')

  const [nameTarget, setNameTarget] = useState<Member | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [nameSaving, setNameSaving] = useState(false)

  const [pwdTarget, setPwdTarget] = useState<Member | null>(null)
  const [password, setPassword] = useState('')
  const [pwdSaving, setPwdSaving] = useState(false)

  const [statusTarget, setStatusTarget] = useState<Member | null>(null)
  const [statusSaving, setStatusSaving] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setAppliedQ(q.trim()), 300)
    return () => clearTimeout(timer)
  }, [q])

  const loadTenants = useCallback(async () => {
    try {
      const res = await api.get<{ items: TenantOption[] }>('/api/admin/tenants')
      setTenants(res.items)
    } catch (err) {
      toast.err(errorMessage(err))
    }
  }, [toast])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get<{ items: Member[] }>(`/api/admin/users${qs({ tenantId, q: appliedQ })}`)
      setItems(res.items)
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [tenantId, appliedQ, toast])

  useEffect(() => {
    void loadTenants()
  }, [loadTenants])

  useEffect(() => {
    void load()
  }, [load])

  const tenantOptions = useMemo(
    () => [{ value: '', label: '全部租户' }, ...tenants.map((t) => ({ value: t.id, label: t.name }))],
    [tenants],
  )

  const saveName = async () => {
    if (!nameTarget) return
    const next = displayName.trim()
    if (!next) {
      toast.err('姓名不能为空')
      return
    }
    setNameSaving(true)
    try {
      await api.patch(`/api/admin/users/${nameTarget.id}`, { displayName: next })
      toast.ok('已保存姓名')
      setNameTarget(null)
      await load()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setNameSaving(false)
    }
  }

  const savePassword = async () => {
    if (!pwdTarget) return
    if (password.length < 6) {
      toast.err('密码至少 6 位')
      return
    }
    setPwdSaving(true)
    try {
      await api.patch(`/api/admin/users/${pwdTarget.id}`, { password })
      toast.ok(`已重置「${pwdTarget.username}」的密码`)
      setPwdTarget(null)
      setPassword('')
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setPwdSaving(false)
    }
  }

  const toggleStatus = async () => {
    if (!statusTarget) return
    const next = statusTarget.status === 'active' ? 'disabled' : 'active'
    setStatusSaving(true)
    try {
      await api.patch(`/api/admin/users/${statusTarget.id}`, { status: next })
      toast.ok(next === 'active' ? '已启用账号' : '已停用账号')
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
        eyebrow="ACCOUNTS"
        title="账号管理"
        desc="查看全平台账号，维护姓名、重置密码，并在必要时停用账号。"
        actions={
          <Button size="sm" onClick={() => void load()} loading={loading}>
            <RefreshCw className="w-3.5 h-3.5" />
            刷新
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-3 mb-3">
        <div className="w-full sm:w-64">
          <Field label="搜索">
            <Input
              small
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="账号 / 姓名"
              aria-label="搜索账号"
            />
          </Field>
        </div>
        <div className="w-full sm:w-64">
          <Field label="所属租户">
            <Select
              small
              value={tenantId}
              onChange={(e) => setTenantId(e.target.value)}
              options={tenantOptions}
              aria-label="租户筛选"
            />
          </Field>
        </div>
        <div className="text-[12px] text-ink3 pb-2 num">共 {items.length} 个账号</div>
      </div>

      {loading && !items.length ? (
        <Loading text="正在加载账号" />
      ) : !items.length ? (
        <Empty
          title="没有符合条件的账号"
          desc="账号由租户主账号在「团队管理」中开通，或由成员凭邀请码自助注册。"
          action={
            <Button
              onClick={() => {
                setQ('')
                setTenantId('')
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
                <th>账号</th>
                <th>姓名</th>
                <th>所属租户</th>
                <th>角色</th>
                <th>状态</th>
                <th>最近登录</th>
                <th>创建时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {items.map((m) => {
                const isSelf = m.id === user?.id
                return (
                  <tr key={m.id}>
                    <td className="num text-ink font-medium whitespace-nowrap">{m.username}</td>
                    <td className="text-ink2 whitespace-nowrap">
                      {m.displayName}
                      {isSelf && <span className="text-[12px] text-ink3">（当前登录）</span>}
                    </td>
                    <td className="text-ink2 whitespace-nowrap">{m.tenantName || '平台'}</td>
                    <td className="text-ink2 whitespace-nowrap">{ROLE_LABEL[m.role] || '成员'}</td>
                    <td className="whitespace-nowrap">
                      <Badge tone={m.status === 'active' ? 'ok' : 'neutral'}>
                        {m.status === 'active' ? '启用' : '已停用'}
                      </Badge>
                    </td>
                    <td className="num text-ink2 whitespace-nowrap">{fmtDateTime(m.lastLoginAt)}</td>
                    <td className="num text-ink2 whitespace-nowrap">{fmtDate(m.createdAt)}</td>
                    <td className="whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          onClick={() => {
                            setNameTarget(m)
                            setDisplayName(m.displayName || '')
                          }}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          编辑姓名
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => {
                            setPwdTarget(m)
                            setPassword('')
                          }}
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          重置密码
                        </Button>
                        <Button
                          size="sm"
                          variant={m.status === 'active' ? 'danger' : 'ghost'}
                          disabled={isSelf}
                          title={isSelf ? '不能停用当前登录的管理员账号' : undefined}
                          onClick={() => setStatusTarget(m)}
                        >
                          <Power className="w-3.5 h-3.5" />
                          {m.status === 'active' ? '停用' : '启用'}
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
        open={!!nameTarget}
        title={nameTarget ? `编辑姓名 · ${nameTarget.username}` : '编辑姓名'}
        onClose={() => setNameTarget(null)}
        width="max-w-md"
        footer={
          <>
            <Button onClick={() => setNameTarget(null)}>取消</Button>
            <Button variant="primary" loading={nameSaving} onClick={() => void saveName()}>
              保存
            </Button>
          </>
        }
      >
        <Field label="姓名" required hint="用于协作与审计展示">
          <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="请输入姓名" />
        </Field>
      </Modal>

      <Modal
        open={!!pwdTarget}
        title={pwdTarget ? `重置密码 · ${pwdTarget.username}` : '重置密码'}
        onClose={() => {
          setPwdTarget(null)
          setPassword('')
        }}
        width="max-w-md"
        footer={
          <>
            <Button
              onClick={() => {
                setPwdTarget(null)
                setPassword('')
              }}
            >
              取消
            </Button>
            <Button variant="primary" loading={pwdSaving} onClick={() => void savePassword()}>
              重置密码
            </Button>
          </>
        }
      >
        <Field label="新密码" required hint="至少 6 位，重置后原密码立即失效">
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
          />
        </Field>
      </Modal>

      <Confirm
        open={!!statusTarget}
        title={statusTarget?.status === 'active' ? '停用账号' : '启用账号'}
        confirmText={statusTarget?.status === 'active' ? '停用' : '启用'}
        danger={statusTarget?.status === 'active'}
        loading={statusSaving}
        message={
          statusTarget?.status === 'active'
            ? `停用后「${statusTarget.displayName}」（${statusTarget.username}）将无法登录，已登录的会话会立即失效。`
            : `启用后「${statusTarget?.displayName || ''}」可重新登录并使用原有权限。`
        }
        onConfirm={() => void toggleStatus()}
        onCancel={() => setStatusTarget(null)}
      />
    </div>
  )
}
