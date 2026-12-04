import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Copy, Plus, RefreshCw } from 'lucide-react'
import { api, errorMessage, qs } from '@/lib/api'
import { useToast } from '@/lib/toast'
import { daysLeft, fmtDate, fmtDateTime } from '@/lib/format'
import {
  Badge,
  Button,
  Empty,
  Field,
  Input,
  Loading,
  Modal,
  NumberInput,
  PageHeader,
  Select,
  TableWrap,
  Tabs,
  Toggle,
} from '@/components/ui'
import type { CodeItem } from '@/types'

type CodeKind = 'invite' | 'redeem'
type Plan = 'personal' | 'team'

interface TenantOption {
  id: string
  name: string
}

const PLAN_OPTIONS = [
  { value: 'personal', label: '个人版' },
  { value: 'team', label: '团队版' },
]

const PLAN_LABEL: Record<string, string> = { personal: '个人版', team: '团队版' }

const PLAN_SEATS: Record<Plan, number> = { personal: 1, team: 3 }

interface InviteForm {
  tenantId: string
  maxUses: number
  durationDays: number
  count: number
  note: string
}

interface RedeemForm {
  plan: Plan
  seats: number
  durationDays: number
  reusable: boolean
  maxUses: number
  count: number
  note: string
}

const codeState = (c: CodeItem): { text: string; tone: 'ok' | 'warn' | 'err' | 'neutral' } => {
  if (c.status !== 'active') return { text: '已停用', tone: 'neutral' }
  if (c.expiresAt && new Date(c.expiresAt).getTime() < Date.now()) return { text: '已过期', tone: 'err' }
  if ((c.usedCount || 0) >= (c.maxUses || 1)) return { text: '已用完', tone: 'warn' }
  return { text: '可用', tone: 'ok' }
}

export default function AdminCodesPage() {
  const toast = useToast()

  const [kind, setKind] = useState<CodeKind>('invite')
  const [invites, setInvites] = useState<CodeItem[]>([])
  const [redeems, setRedeems] = useState<CodeItem[]>([])
  const [tenants, setTenants] = useState<TenantOption[]>([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [busy, setBusy] = useState('')

  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteForm, setInviteForm] = useState<InviteForm>({
    tenantId: '',
    maxUses: 1,
    durationDays: 7,
    count: 1,
    note: '',
  })

  const [redeemOpen, setRedeemOpen] = useState(false)
  const [redeemForm, setRedeemForm] = useState<RedeemForm>({
    plan: 'team',
    seats: PLAN_SEATS.team,
    durationDays: 365,
    reusable: false,
    maxUses: 10,
    count: 1,
    note: '',
  })

  const [generating, setGenerating] = useState(false)
  const [created, setCreated] = useState<CodeItem[] | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [inv, red] = await Promise.all([
        api.get<{ items: CodeItem[] }>(`/api/admin/codes${qs({ kind: 'invite' })}`),
        api.get<{ items: CodeItem[] }>(`/api/admin/codes${qs({ kind: 'redeem' })}`),
      ])
      setInvites(inv.items)
      setRedeems(red.items)
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [toast])

  const loadTenants = useCallback(async () => {
    try {
      const res = await api.get<{ items: TenantOption[] }>('/api/admin/tenants')
      setTenants(res.items)
    } catch (err) {
      toast.err(errorMessage(err))
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    void loadTenants()
  }, [loadTenants])

  const tenantOptions = useMemo(
    () => [
      { value: '', label: '请选择租户' },
      ...tenants.map((t) => ({ value: t.id, label: t.name })),
    ],
    [tenants],
  )

  const copyText = async (text: string, okMessage: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
      } else {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      }
      toast.ok(okMessage)
    } catch {
      toast.err('复制失败，请手动选择复制')
    }
  }

  const toggleStatus = async (item: CodeItem) => {
    setBusy(item.id)
    try {
      const next = item.status === 'active' ? 'disabled' : 'active'
      await api.patch(`/api/admin/codes/${item.id}`, { status: next })
      toast.ok(next === 'active' ? '已启用' : '已停用')
      await load()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setBusy('')
    }
  }

  const generateInvite = async () => {
    if (!inviteForm.tenantId) {
      toast.err('请选择邀请码所属租户')
      return
    }
    if (inviteForm.maxUses < 1 || inviteForm.maxUses > 50) {
      toast.err('可用次数需为 1–50 次')
      return
    }
    if (inviteForm.durationDays < 1 || inviteForm.durationDays > 365) {
      toast.err('有效天数需为 1–365 天')
      return
    }
    if (inviteForm.count < 1 || inviteForm.count > 100) {
      toast.err('生成数量需为 1–100 个')
      return
    }
    setGenerating(true)
    try {
      const res = await api.post<{ items: CodeItem[] }>('/api/admin/codes', {
        kind: 'invite',
        count: inviteForm.count,
        maxUses: inviteForm.maxUses,
        reusable: inviteForm.maxUses > 1,
        durationDays: inviteForm.durationDays,
        tenantId: inviteForm.tenantId,
        note: inviteForm.note.trim(),
      })
      toast.ok(`已生成 ${res.items.length} 个邀请码`)
      setInviteOpen(false)
      setCreated(res.items)
      await load()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setGenerating(false)
    }
  }

  const generateRedeem = async () => {
    if (redeemForm.seats < 1 || redeemForm.seats > 500) {
      toast.err('席位数需为 1–500 席')
      return
    }
    if (redeemForm.durationDays < 1 || redeemForm.durationDays > 3650) {
      toast.err('有效天数需为 1–3650 天')
      return
    }
    if (redeemForm.reusable && (redeemForm.maxUses < 2 || redeemForm.maxUses > 1000)) {
      toast.err('可复用码的最大次数需为 2–1000 次')
      return
    }
    if (redeemForm.count < 1 || redeemForm.count > 100) {
      toast.err('生成数量需为 1–100 个')
      return
    }
    setGenerating(true)
    try {
      const res = await api.post<{ items: CodeItem[] }>('/api/admin/codes', {
        kind: 'redeem',
        count: redeemForm.count,
        plan: redeemForm.plan,
        seats: redeemForm.seats,
        durationDays: redeemForm.durationDays,
        reusable: redeemForm.reusable,
        maxUses: redeemForm.reusable ? redeemForm.maxUses : 1,
        note: redeemForm.note.trim(),
      })
      toast.ok(`已生成 ${res.items.length} 个兑换码`)
      setRedeemOpen(false)
      setCreated(res.items)
      await load()
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setGenerating(false)
    }
  }

  const list = kind === 'invite' ? invites : redeems

  const redeemTenants = (item: CodeItem): string[] => {
    const names = (item.usedBy || []).map((u) => u.tenantName || '').filter(Boolean)
    return Array.from(new Set(names))
  }

  return (
    <div>
      <PageHeader
        eyebrow="CODES"
        title="邀请码与兑换码"
        desc="邀请码用于成员自助注册加入租户；兑换码用于激活或续期套餐与席位。"
        actions={
          <>
            <Button size="sm" onClick={() => void load()} loading={loading}>
              <RefreshCw className="w-3.5 h-3.5" />
              刷新
            </Button>
            {kind === 'invite' ? (
              <Button
                size="sm"
                variant="primary"
                disabled={!tenants.length}
                title={tenants.length ? undefined : '请先在「租户管理」开通租户'}
                onClick={() => setInviteOpen(true)}
              >
                <Plus className="w-3.5 h-3.5" />
                生成邀请码
              </Button>
            ) : (
              <Button size="sm" variant="primary" onClick={() => setRedeemOpen(true)}>
                <Plus className="w-3.5 h-3.5" />
                生成兑换码
              </Button>
            )}
          </>
        }
      />

      <div className="mb-4">
        <Tabs
          value={kind}
          onChange={setKind}
          items={[
            { value: 'invite', label: '邀请码', count: invites.length },
            { value: 'redeem', label: '兑换码', count: redeems.length },
          ]}
        />
      </div>

      {loading && !invites.length && !redeems.length ? (
        <Loading text="正在加载码库" />
      ) : !list.length ? (
        kind === 'invite' ? (
          <Empty
            title="还没有邀请码"
            desc="选择租户后生成邀请码，成员可在登录页凭码自助注册并加入团队。"
            action={
              tenants.length ? (
                <Button variant="primary" onClick={() => setInviteOpen(true)}>
                  生成邀请码
                </Button>
              ) : (
                <span className="text-[12px] text-ink3">请先在「租户管理」开通租户。</span>
              )
            }
          />
        ) : (
          <Empty
            title="还没有兑换码"
            desc="兑换码由租户主账号在「个人中心」使用，用于激活或续期套餐与席位。"
            action={
              <Button variant="primary" onClick={() => setRedeemOpen(true)}>
                生成兑换码
              </Button>
            }
          />
        )
      ) : kind === 'invite' ? (
        <TableWrap>
          <table className="table">
            <thead>
              <tr>
                <th>码</th>
                <th>租户</th>
                <th className="text-right">已用 / 上限</th>
                <th>有效期</th>
                <th>状态</th>
                <th>备注</th>
                <th>使用记录</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {invites.map((c) => {
                const state = codeState(c)
                const left = daysLeft(c.expiresAt)
                const open = !!expanded[c.id]
                return (
                  <Fragment key={c.id}>
                    <tr>
                      <td className="num text-ink font-medium whitespace-nowrap">{c.code}</td>
                      <td className="text-ink2 whitespace-nowrap">{c.tenantName || '—'}</td>
                      <td className="text-right num whitespace-nowrap">
                        {c.usedCount || 0} / {c.maxUses || 1}
                      </td>
                      <td className="num whitespace-nowrap">
                        {c.expiresAt ? (
                          <>
                            <span className="text-ink2">{fmtDate(c.expiresAt)}</span>
                            {left !== null && (
                              <span className={left <= 0 ? 'text-err' : left <= 7 ? 'text-warn' : 'text-ink3'}>
                                {' · '}
                                {left <= 0 ? '已过期' : `剩 ${left} 天`}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-ink3">长期有效</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        <Badge tone={state.tone}>{state.text}</Badge>
                      </td>
                      <td className="text-ink2 max-w-[180px] truncate" title={c.note}>
                        {c.note || '—'}
                      </td>
                      <td className="whitespace-nowrap">
                        <Button
                          size="sm"
                          onClick={() => setExpanded((prev) => ({ ...prev, [c.id]: !prev[c.id] }))}
                        >
                          {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                          使用记录（{c.usedBy?.length || 0}）
                        </Button>
                      </td>
                      <td className="whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Button size="sm" onClick={() => void copyText(c.code, '已复制邀请码')}>
                            <Copy className="w-3.5 h-3.5" />
                            复制
                          </Button>
                          <Button size="sm" loading={busy === c.id} onClick={() => void toggleStatus(c)}>
                            {c.status === 'active' ? '停用' : '启用'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                    {open && (
                      <tr>
                        <td colSpan={8} className="bg-surface2">
                          {c.usedBy?.length ? (
                            <div className="max-w-xl">
                              <table className="table">
                                <thead>
                                  <tr>
                                    <th>使用人</th>
                                    <th>使用时间</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {c.usedBy.map((u, idx) => (
                                    <tr key={`${c.id}-${idx}`}>
                                      <td className="num text-ink2">{u.username || '—'}</td>
                                      <td className="num text-ink2">{fmtDateTime(u.at)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <div className="text-[12px] text-ink3">该邀请码还没有被使用。</div>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </TableWrap>
      ) : (
        <TableWrap>
          <table className="table">
            <thead>
              <tr>
                <th>码</th>
                <th>套餐</th>
                <th className="text-right">席位</th>
                <th className="text-right">时长</th>
                <th className="text-right">已用 / 上限</th>
                <th>有效期</th>
                <th>状态</th>
                <th>已兑换租户</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {redeems.map((c) => {
                const state = codeState(c)
                const left = daysLeft(c.expiresAt)
                const names = redeemTenants(c)
                return (
                  <tr key={c.id}>
                    <td className="num text-ink font-medium whitespace-nowrap">{c.code}</td>
                    <td className="text-ink2 whitespace-nowrap">{PLAN_LABEL[c.plan] || '—'}</td>
                    <td className="text-right num whitespace-nowrap">{c.seats || 0} 席</td>
                    <td className="text-right num whitespace-nowrap">{c.durationDays || 0} 天</td>
                    <td className="text-right num whitespace-nowrap">
                      {c.usedCount || 0} / {c.maxUses || 1}
                    </td>
                    <td className="num whitespace-nowrap">
                      {c.expiresAt ? (
                        <>
                          <span className="text-ink2">{fmtDate(c.expiresAt)}</span>
                          {left !== null && (
                            <span className={left <= 0 ? 'text-err' : left <= 7 ? 'text-warn' : 'text-ink3'}>
                              {' · '}
                              {left <= 0 ? '已过期' : `剩 ${left} 天`}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-ink3">长期有效</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      <Badge tone={state.tone}>{state.text}</Badge>
                    </td>
                    <td className="text-ink2 max-w-[200px] truncate" title={names.join('、')}>
                      {names.length ? names.join('、') : '—'}
                    </td>
                    <td className="whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Button size="sm" onClick={() => void copyText(c.code, '已复制兑换码')}>
                          <Copy className="w-3.5 h-3.5" />
                          复制
                        </Button>
                        <Button size="sm" loading={busy === c.id} onClick={() => void toggleStatus(c)}>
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

      <Modal
        open={inviteOpen}
        title="生成邀请码"
        onClose={() => setInviteOpen(false)}
        width="max-w-lg"
        footer={
          <>
            <Button onClick={() => setInviteOpen(false)}>取消</Button>
            <Button variant="primary" loading={generating} onClick={() => void generateInvite()}>
              生成
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="归属租户" required className="sm:col-span-2">
            <Select
              value={inviteForm.tenantId}
              onChange={(e) => setInviteForm({ ...inviteForm, tenantId: e.target.value })}
              options={tenantOptions}
            />
          </Field>
          <Field label="可用次数" hint="1–50 次">
            <NumberInput
              value={inviteForm.maxUses}
              onChange={(value) => setInviteForm({ ...inviteForm, maxUses: value })}
              step="1"
              min={1}
              max={50}
            />
          </Field>
          <Field label="有效天数" hint="1–365 天">
            <NumberInput
              value={inviteForm.durationDays}
              onChange={(value) => setInviteForm({ ...inviteForm, durationDays: value })}
              step="1"
              min={1}
              max={365}
            />
          </Field>
          <Field label="生成数量" hint="1–100 个">
            <NumberInput
              value={inviteForm.count}
              onChange={(value) => setInviteForm({ ...inviteForm, count: value })}
              step="1"
              min={1}
              max={100}
            />
          </Field>
          <Field label="备注">
            <Input
              value={inviteForm.note}
              onChange={(e) => setInviteForm({ ...inviteForm, note: e.target.value })}
              placeholder="如：给设计师小李"
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={redeemOpen}
        title="生成兑换码"
        onClose={() => setRedeemOpen(false)}
        width="max-w-lg"
        footer={
          <>
            <Button onClick={() => setRedeemOpen(false)}>取消</Button>
            <Button variant="primary" loading={generating} onClick={() => void generateRedeem()}>
              生成
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="套餐" hint="兑换后租户套餐取两者中较高者">
              <Select
                value={redeemForm.plan}
                onChange={(e) => {
                  const plan = e.target.value as Plan
                  setRedeemForm({ ...redeemForm, plan, seats: PLAN_SEATS[plan] })
                }}
                options={PLAN_OPTIONS}
              />
            </Field>
            <Field label="席位数" hint="1–500 席，兑换后取与现有席位较大者">
              <NumberInput
                value={redeemForm.seats}
                onChange={(value) => setRedeemForm({ ...redeemForm, seats: value })}
                step="1"
                min={1}
                max={500}
              />
            </Field>
            <Field label="有效天数" hint="1–3650 天，同时作为码本身的有效期">
              <NumberInput
                value={redeemForm.durationDays}
                onChange={(value) => setRedeemForm({ ...redeemForm, durationDays: value })}
                step="1"
                min={1}
                max={3650}
              />
            </Field>
            <Field label="生成数量" hint="1–100 个">
              <NumberInput
                value={redeemForm.count}
                onChange={(value) => setRedeemForm({ ...redeemForm, count: value })}
                step="1"
                min={1}
                max={100}
              />
            </Field>
          </div>

          <div>
            <Toggle
              checked={redeemForm.reusable}
              onChange={(next) => setRedeemForm({ ...redeemForm, reusable: next })}
              label="可被多个租户复用"
            />
            {redeemForm.reusable && (
              <div className="mt-3 max-w-[240px]">
                <Field label="最大使用次数" hint="2–1000 次，同一租户只能兑换一次">
                  <NumberInput
                    value={redeemForm.maxUses}
                    onChange={(value) => setRedeemForm({ ...redeemForm, maxUses: value })}
                    step="1"
                    min={2}
                    max={1000}
                  />
                </Field>
              </div>
            )}
          </div>

          <Field label="备注">
            <Input
              value={redeemForm.note}
              onChange={(e) => setRedeemForm({ ...redeemForm, note: e.target.value })}
              placeholder="如：渠道合作 12 个月"
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!created}
        title={`已生成 ${created?.length || 0} 个码`}
        onClose={() => setCreated(null)}
        width="max-w-lg"
        footer={
          <>
            <Button onClick={() => setCreated(null)}>关闭</Button>
            <Button
              variant="primary"
              onClick={() =>
                void copyText((created || []).map((c) => c.code).join('\n'), `已复制全部 ${created?.length || 0} 个码`)
              }
            >
              <Copy className="w-3.5 h-3.5" />
              全部复制
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="text-[12px] text-ink3">请及时复制保存，关闭弹窗后仍可在列表中查看与复制。</div>
          <div className="border border-line divide-y divide-line max-h-64 overflow-y-auto">
            {(created || []).map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="num text-ink">{c.code}</span>
                <span className="text-[12px] text-ink3 num">
                  {c.kind === 'invite'
                    ? `${c.tenantName || '—'} · ${c.maxUses || 1} 次`
                    : `${PLAN_LABEL[c.plan] || '—'} · ${c.seats || 0} 席 · ${c.durationDays || 0} 天`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  )
}
