import { useCallback, useEffect, useState } from 'react'
import { Copy, KeyRound, Power, RefreshCw, Trash2, UserPlus } from 'lucide-react'
import { api, errorMessage } from '@/lib/api'
import { useProjects } from '@/lib/project'
import { useToast } from '@/lib/toast'
import { daysLeft, fmtDate, fmtDateTime } from '@/lib/format'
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
  PageHeader,
  SectionTitle,
  TableWrap,
  Toggle,
} from '@/components/ui'
import type { Member, Perm, PermMap } from '@/types'
import { PERM_KEYS, emptyPerms } from '@shared/calc'

interface TeamData {
  items: Member[]
  seats: number
  used: number
  projectQuota: number
  projects: number
}

interface InviteItem {
  id: string
  code: string
  maxUses: number
  usedCount: number
  expiresAt: string | null
  status: 'active' | 'disabled'
  note: string
  createdAt: string
}

interface MemberForm {
  username: string
  displayName: string
  password: string
  perms: PermMap
  viewAllProjects: boolean
  projectIds: string[]
}

const PERM_LEVELS: Array<{ value: Perm; label: string }> = [
  { value: 'none', label: '无' },
  { value: 'ro', label: '只读' },
  { value: 'rw', label: '读写' },
]

const LEVEL_LABEL: Record<string, string> = { rw: '读写', ro: '只读', none: '无' }

const newMemberForm = (): MemberForm => ({
  username: '',
  displayName: '',
  password: '',
  perms: { ...emptyPerms(), quote: 'ro' },
  viewAllProjects: false,
  projectIds: [],
})

const memberFormOf = (m: Member): MemberForm => ({
  username: m.username,
  displayName: m.displayName || '',
  password: '',
  perms: { ...emptyPerms(), ...(m.perms || {}) },
  viewAllProjects: !!m.viewAllProjects,
  projectIds: Array.isArray(m.projectIds) ? m.projectIds : [],
})

const permSummary = (m: Member): string => {
  if (m.role !== 'member') return '全部栏目'
  const list = PERM_KEYS.filter((p) => (m.perms?.[p.key] || 'none') !== 'none')
  if (!list.length) return '暂未开通栏目'
  return list.map((p) => `${p.name}·${LEVEL_LABEL[m.perms[p.key]] || '无'}`).join('、')
}

const inviteState = (c: InviteItem): { text: string; tone: 'ok' | 'warn' | 'err' | 'neutral' } => {
  if (c.status !== 'active') return { text: '已停用', tone: 'neutral' }
  if (c.expiresAt && new Date(c.expiresAt).getTime() < Date.now()) return { text: '已过期', tone: 'err' }
  if ((c.usedCount || 0) >= (c.maxUses || 1)) return { text: '已用完', tone: 'warn' }
  return { text: '可用', tone: 'ok' }
}

export default function TeamPage() {
  const { projects } = useProjects()
  const toast = useToast()

  const [data, setData] = useState<TeamData | null>(null)
  const [invites, setInvites] = useState<InviteItem[]>([])
  const [loading, setLoading] = useState(true)

  const [memberOpen, setMemberOpen] = useState(false)
  const [editing, setEditing] = useState<Member | null>(null)
  const [form, setForm] = useState<MemberForm>(newMemberForm)
  const [saving, setSaving] = useState(false)

  const [resetTarget, setResetTarget] = useState<Member | null>(null)
  const [pwd, setPwd] = useState('')
  const [pwd2, setPwd2] = useState('')
  const [pwdSaving, setPwdSaving] = useState(false)

  const [statusTarget, setStatusTarget] = useState<Member | null>(null)
  const [statusSaving, setStatusSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteMaxUses, setInviteMaxUses] = useState('1')
  const [inviteDays, setInviteDays] = useState('7')
  const [inviteNote, setInviteNote] = useState('')
  const [inviteSaving, setInviteSaving] = useState(false)
  const [inviteBusy, setInviteBusy] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [members, codes] = await Promise.all([
        api.get<TeamData>('/api/team/members'),
        api.get<{ items: InviteItem[] }>('/api/team/invites'),
      ])
      setData(members)
      setInvites(codes.items)
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  const seats = data?.seats ?? 0
  const used = data?.used ?? 0
  const seatFull = !!data && used >= seats
  const seatRate = seats > 0 ? Math.min(100, Math.round((used / seats) * 100)) : 0
  const projectQuota = data?.projectQuota ?? 0
  const projectUsed = data?.projects ?? 0
  const projectRate = projectQuota > 0 ? Math.min(100, Math.round((projectUsed / projectQuota) * 100)) : 0

  const openCreate = () => {
    setEditing(null)
    setForm(newMemberForm())
    setMemberOpen(true)
  }

  const openEdit = (member: Member) => {
    setEditing(member)
    setForm(memberFormOf(member))
    setMemberOpen(true)
  }

  const setPerm = (key: string, value: Perm) => {
    setForm((prev) => ({ ...prev, perms: { ...prev.perms, [key]: value } }))
  }

  const toggleProject = (id: string) => {
    setForm((prev) => ({
      ...prev,
      projectIds: prev.projectIds.includes(id)
        ? prev.projectIds.filter((x) => x !== id)
        : [...prev.projectIds, id],
    }))
  }

  const saveMember = async () => {
    if (!editing) {
      if (!form.username.trim()) {
        toast.err('请填写账号')
        return
      }
      if (form.password.length < 6) {
        toast.err('密码至少 6 位')
        return
      }
    }
    setSaving(true)
    try {
      const payload = {
        displayName: form.displayName.trim(),
        perms: form.perms,
        viewAllProjects: form.viewAllProjects,
        projectIds: form.viewAllProjects ? [] : form.projectIds,
      }
      if (editing) {
        await api.patch(`/api/team/members/${editing.id}`, payload)
        toast.ok('已保存成员权限')
      } else {
        await api.post('/api/team/members', {
          username: form.username.trim(),
          password: form.password,
          ...payload,
        })
        toast.ok('已开通成员账号')
      }
      setMemberOpen(false)
      await load()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const savePassword = async () => {
    if (!resetTarget) return
    if (pwd.length < 6) {
      toast.err('密码至少 6 位')
      return
    }
    if (pwd !== pwd2) {
      toast.err('两次输入的密码不一致')
      return
    }
    setPwdSaving(true)
    try {
      await api.patch(`/api/team/members/${resetTarget.id}`, { password: pwd })
      toast.ok('已重置密码')
      setResetTarget(null)
      setPwd('')
      setPwd2('')
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setPwdSaving(false)
    }
  }

  const toggleStatus = async () => {
    if (!statusTarget) return
    setStatusSaving(true)
    try {
      const next = statusTarget.status === 'active' ? 'disabled' : 'active'
      await api.patch(`/api/team/members/${statusTarget.id}`, { status: next })
      toast.ok(next === 'active' ? '已启用账号' : '已停用账号')
      setStatusTarget(null)
      await load()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setStatusSaving(false)
    }
  }

  const removeMember = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.del(`/api/team/members/${deleteTarget.id}`)
      toast.ok('已删除成员')
      setDeleteTarget(null)
      await load()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  const createInvite = async () => {
    setInviteSaving(true)
    try {
      await api.post('/api/team/invites', {
        maxUses: Number(inviteMaxUses) || 1,
        expiresInDays: Number(inviteDays) || 7,
        note: inviteNote.trim(),
      })
      toast.ok('已生成邀请码')
      setInviteOpen(false)
      setInviteMaxUses('1')
      setInviteDays('7')
      setInviteNote('')
      await load()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setInviteSaving(false)
    }
  }

  const toggleInvite = async (item: InviteItem) => {
    setInviteBusy(item.id)
    try {
      await api.patch(`/api/team/invites/${item.id}`, {
        status: item.status === 'active' ? 'disabled' : 'active',
      })
      toast.ok(item.status === 'active' ? '邀请码已停用' : '邀请码已启用')
      await load()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setInviteBusy('')
    }
  }

  const copyCode = async (code: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code)
      } else {
        const ta = document.createElement('textarea')
        ta.value = code
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      }
      toast.ok('已复制邀请码')
    } catch {
      toast.err('复制失败，请手动选择复制')
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="TEAM"
        title="团队管理"
        desc="开通成员账号、分配栏目权限与可见项目，并用邀请码让成员自助加入。"
        actions={
          <>
            <Button size="sm" onClick={() => void load()} loading={loading}>
              <RefreshCw className="w-3.5 h-3.5" />
              刷新
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={openCreate}
              disabled={seatFull}
              title={seatFull ? `席位已满（${seats} 席），可使用兑换码扩容` : '开通成员账号'}
            >
              <UserPlus className="w-3.5 h-3.5" />
              新建成员
            </Button>
          </>
        }
      />

      {seatFull && (
        <div className="mb-4 border border-[#DCC3AE] bg-[#FBF6F0] px-3 py-2 text-[12px] text-warn">
          成员席位已满（{used} / {seats}），无法继续开通账号。可在「个人中心」使用兑换码扩容席位。
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHead title="席位使用" desc="成员账号数量（含主账号）" />
          <div className="p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-[22px] font-semibold text-ink num">
                {used} <span className="text-[13px] font-normal text-ink3">/ {seats} 席</span>
              </span>
              <span className="text-[12px] text-ink3 num">{seatRate}%</span>
            </div>
            <div className="h-2 bg-[#EFEBE4] mt-2">
              <div className="h-full bg-accent" style={{ width: `${seatRate}%` }} />
            </div>
            <div className="text-[12px] text-ink3 mt-2">
              {seatFull ? '席位已满，可使用兑换码扩容' : `还可开通 ${Math.max(0, seats - used)} 个成员账号`}
            </div>
          </div>
        </Card>

        <Card>
          <CardHead title="项目额度" desc="租户可创建的工程项目数量" />
          <div className="p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-[22px] font-semibold text-ink num">
                {projectUsed} <span className="text-[13px] font-normal text-ink3">/ {projectQuota} 个</span>
              </span>
              <span className="text-[12px] text-ink3 num">{projectRate}%</span>
            </div>
            <div className="h-2 bg-[#EFEBE4] mt-2">
              <div className="h-full bg-accent" style={{ width: `${projectRate}%` }} />
            </div>
            <div className="text-[12px] text-ink3 mt-2">
              {projectQuota > 0 && projectUsed >= projectQuota
                ? '已达上限，请联系管理员提升额度'
                : `还可创建 ${Math.max(0, projectQuota - projectUsed)} 个项目`}
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-6">
        <SectionTitle>成员账号</SectionTitle>
        {loading && !data ? (
          <Loading text="正在加载成员" />
        ) : !data || !data.items.length ? (
          <Empty title="还没有成员" desc="可开通成员账号，或生成邀请码让成员自助注册。" />
        ) : (
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th>姓名</th>
                  <th>账号</th>
                  <th>角色</th>
                  <th>栏目权限</th>
                  <th>查看项目</th>
                  <th>状态</th>
                  <th>最近登录</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((m) => {
                  const isOwnerRow = m.role !== 'member'
                  return (
                    <tr key={m.id}>
                      <td className="text-ink font-medium whitespace-nowrap">{m.displayName}</td>
                      <td className="num text-ink2 whitespace-nowrap">{m.username}</td>
                      <td className="text-ink2 whitespace-nowrap">{m.role === 'owner' ? '主账号' : '成员'}</td>
                      <td className="text-ink2 max-w-[280px] truncate" title={permSummary(m)}>
                        {permSummary(m)}
                      </td>
                      <td className="text-ink2 whitespace-nowrap">
                        {isOwnerRow || m.viewAllProjects ? '全部项目' : `${m.projectIds?.length || 0} 个指定项目`}
                      </td>
                      <td className="whitespace-nowrap">
                        <Badge tone={m.status === 'active' ? 'ok' : 'neutral'}>
                          {m.status === 'active' ? '启用' : '已停用'}
                        </Badge>
                      </td>
                      <td className="num text-ink2 whitespace-nowrap">{fmtDateTime(m.lastLoginAt)}</td>
                      <td className="whitespace-nowrap">
                        {isOwnerRow ? (
                          <span className="text-[12px] text-ink3">主账号请在个人中心维护</span>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <Button size="sm" onClick={() => openEdit(m)}>
                              编辑权限
                            </Button>
                            <IconButton
                              title="重置密码"
                              onClick={() => {
                                setResetTarget(m)
                                setPwd('')
                                setPwd2('')
                              }}
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </IconButton>
                            <IconButton
                              title={m.status === 'active' ? '停用账号' : '启用账号'}
                              onClick={() => setStatusTarget(m)}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </IconButton>
                            <IconButton title="删除成员" onClick={() => setDeleteTarget(m)}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </IconButton>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </TableWrap>
        )}
      </div>

      <div className="mt-6">
        <SectionTitle
          right={
            <Button size="sm" onClick={() => setInviteOpen(true)}>
              生成邀请码
            </Button>
          }
        >
          邀请码
        </SectionTitle>
        {!invites.length ? (
          <Empty
            title="还没有邀请码"
            desc="生成邀请码后，成员可在登录页凭码自助注册并加入团队。"
            action={<Button onClick={() => setInviteOpen(true)}>生成邀请码</Button>}
          />
        ) : (
          <TableWrap>
            <table className="table">
              <thead>
                <tr>
                  <th>邀请码</th>
                  <th className="text-right">已用 / 可用次数</th>
                  <th>有效期</th>
                  <th>状态</th>
                  <th>备注</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {invites.map((c) => {
                  const state = inviteState(c)
                  const left = daysLeft(c.expiresAt)
                  return (
                    <tr key={c.id}>
                      <td className="num text-ink font-medium whitespace-nowrap">{c.code}</td>
                      <td className="text-right num whitespace-nowrap">
                        {c.usedCount || 0} / {c.maxUses || 1}
                      </td>
                      <td className="num text-ink2 whitespace-nowrap">
                        {c.expiresAt ? fmtDate(c.expiresAt) : '长期有效'}
                        {c.expiresAt && left !== null && left >= 0 && (
                          <span className="text-ink3">（剩 {left} 天）</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        <Badge tone={state.tone}>{state.text}</Badge>
                      </td>
                      <td className="text-ink2 max-w-[220px] truncate" title={c.note}>
                        {c.note || '—'}
                      </td>
                      <td className="whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Button size="sm" onClick={() => void copyCode(c.code)}>
                            <Copy className="w-3.5 h-3.5" />
                            复制
                          </Button>
                          <Button
                            size="sm"
                            loading={inviteBusy === c.id}
                            onClick={() => void toggleInvite(c)}
                          >
                            {c.status === 'active' ? '停用' : '启用'}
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
      </div>

      <Modal
        open={memberOpen}
        title={editing ? `编辑权限 · ${editing.username}` : '新建成员'}
        onClose={() => setMemberOpen(false)}
        width="max-w-2xl"
        footer={
          <>
            <Button onClick={() => setMemberOpen(false)}>取消</Button>
            <Button variant="primary" loading={saving} onClick={() => void saveMember()}>
              {editing ? '保存权限' : '开通账号'}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div>
            <SectionTitle>账号信息</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="账号" required hint={editing ? '账号创建后不可修改' : '3–32 位字母、数字、下划线等'}>
                <Input
                  value={form.username}
                  disabled={!!editing}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  placeholder="如：zhangsan"
                  autoComplete="off"
                />
              </Field>
              <Field label="姓名" hint="留空则使用账号名">
                <Input
                  value={form.displayName}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                  placeholder="用于协作显示"
                />
              </Field>
              {!editing && (
                <Field label="密码" required hint="至少 6 位">
                  <Input
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    autoComplete="new-password"
                  />
                </Field>
              )}
            </div>
          </div>

          <div>
            <SectionTitle right={<span className="text-[12px] text-ink3">只读成员仅可查看，不能保存</span>}>
              栏目权限
            </SectionTitle>
            <div className="border border-line">
              {PERM_KEYS.map((p, idx) => (
                <div
                  key={p.key}
                  className={`flex items-center justify-between gap-3 px-3 py-2 ${
                    idx === PERM_KEYS.length - 1 ? '' : 'border-b border-line'
                  }`}
                >
                  <span className="text-[13px] text-ink2">{p.name}</span>
                  <div className="flex items-center gap-1">
                    {PERM_LEVELS.map((lv) => {
                      const active = (form.perms[p.key] || 'none') === lv.value
                      return (
                        <button
                          key={lv.value}
                          type="button"
                          onClick={() => setPerm(p.key, lv.value)}
                          className={`h-7 px-2.5 text-[12px] border transition-colors ${
                            active
                              ? 'border-accent text-accent2 bg-wash'
                              : 'border-line2 text-ink3 hover:text-ink hover:border-ink3'
                          }`}
                          style={{ borderRadius: 2 }}
                        >
                          {lv.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <SectionTitle>项目可见范围</SectionTitle>
            <Toggle
              checked={form.viewAllProjects}
              onChange={(next) => setForm({ ...form, viewAllProjects: next })}
              label="可查看全部工程项目"
            />
            {!form.viewAllProjects && (
              <div className="mt-3">
                {projects.length ? (
                  <div className="max-h-48 overflow-y-auto border border-line divide-y divide-line">
                    {projects.map((p) => (
                      <label key={p.id} className="flex items-center gap-2 px-3 py-2 text-[13px] text-ink2">
                        <input
                          type="checkbox"
                          checked={form.projectIds.includes(p.id)}
                          onChange={() => toggleProject(p.id)}
                        />
                        <span className="truncate">
                          {p.name}
                          <span className="text-ink3 num"> · {p.code}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <div className="text-[12px] text-ink3">当前没有可分配的工程项目。</div>
                )}
                <div className="text-[12px] text-ink3 mt-1.5">
                  未勾选任何项目时，该成员看不到任何项目数据。
                </div>
              </div>
            )}
          </div>
        </div>
      </Modal>

      <Modal
        open={!!resetTarget}
        title={resetTarget ? `重置密码 · ${resetTarget.username}` : '重置密码'}
        onClose={() => setResetTarget(null)}
        width="max-w-md"
        footer={
          <>
            <Button onClick={() => setResetTarget(null)}>取消</Button>
            <Button variant="primary" loading={pwdSaving} onClick={() => void savePassword()}>
              重置密码
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="新密码" required hint="至少 6 位">
            <Input
              type="password"
              value={pwd}
              onChange={(e) => setPwd(e.target.value)}
              autoComplete="new-password"
            />
          </Field>
          <Field label="确认新密码" required>
            <Input
              type="password"
              value={pwd2}
              onChange={(e) => setPwd2(e.target.value)}
              autoComplete="new-password"
            />
          </Field>
        </div>
      </Modal>

      <Confirm
        open={!!statusTarget}
        title={statusTarget?.status === 'active' ? '停用账号' : '启用账号'}
        confirmText={statusTarget?.status === 'active' ? '停用' : '启用'}
        danger={statusTarget?.status === 'active'}
        loading={statusSaving}
        message={
          statusTarget?.status === 'active'
            ? `停用后「${statusTarget.displayName}」将无法登录，已登录的会话会立即失效。`
            : `启用后「${statusTarget?.displayName || ''}」可重新登录并使用已分配的栏目权限。`
        }
        onConfirm={() => void toggleStatus()}
        onCancel={() => setStatusTarget(null)}
      />

      <Confirm
        open={!!deleteTarget}
        title="删除成员"
        danger
        confirmText="删除成员"
        loading={deleting}
        message={
          deleteTarget
            ? `确认删除「${deleteTarget.displayName}」（${deleteTarget.username}）？该账号将无法恢复，其创建的项目与报价会保留。`
            : ''
        }
        onConfirm={() => void removeMember()}
        onCancel={() => setDeleteTarget(null)}
      />

      <Modal
        open={inviteOpen}
        title="生成邀请码"
        onClose={() => setInviteOpen(false)}
        width="max-w-md"
        footer={
          <>
            <Button onClick={() => setInviteOpen(false)}>取消</Button>
            <Button variant="primary" loading={inviteSaving} onClick={() => void createInvite()}>
              生成
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="可用次数" hint="1–50 次">
            <Input
              type="number"
              min="1"
              max="50"
              value={inviteMaxUses}
              onChange={(e) => setInviteMaxUses(e.target.value)}
              className="num"
            />
          </Field>
          <Field label="有效期（天）" hint="1–365 天">
            <Input
              type="number"
              min="1"
              max="365"
              value={inviteDays}
              onChange={(e) => setInviteDays(e.target.value)}
              className="num"
            />
          </Field>
          <Field label="备注">
            <Input
              value={inviteNote}
              onChange={(e) => setInviteNote(e.target.value)}
              placeholder="如：给设计师小李"
            />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
