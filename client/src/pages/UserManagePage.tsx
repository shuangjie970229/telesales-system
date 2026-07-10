import * as React from 'react'
import {
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Search,
  Store,
  Trash2,
  UserCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import { accountsApi, storesApi } from '@/lib/services'
import type { IAccount, IStore, Paginated, Quota } from '@/lib/types'
import type { AccountRole } from '@/lib/auth'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { RoleBadge } from '@/components/ui/status-badge'
import { EmptyState } from '@/components/ui/empty-state'
import { getPaginationItems } from '@/lib/utils'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

const ROLE_OPTIONS: { value: AccountRole; label: string }[] = [
  { value: 'telesales', label: '电销人员' },
  { value: 'guide', label: '导购员' },
  { value: 'admin', label: '管理员' },
  { value: 'traffic', label: '流量人员' },
]

/**
 * 角色对应的左侧色条强调色（与 RoleBadge 颜色体系保持一致），
 * 用于移动端卡片的左侧/顶部 accent。
 */
const ROLE_ACCENT_BORDER: Record<AccountRole, string> = {
  telesales: 'border-l-indigo-400',
  guide: 'border-l-teal-400',
  admin: 'border-l-amber-400',
  traffic: 'border-l-fuchsia-400',
}

function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState(false)
  React.useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])
  return isMobile
}

function AccountFormDialog({
  open,
  onClose,
  editing,
  stores,
  onChanged,
}: {
  open: boolean
  onClose: () => void
  editing: IAccount | null
  stores: IStore[]
  onChanged: () => void
}) {
  const [name, setName] = React.useState('')
  const [phone, setPhone] = React.useState('')
  const [role, setRole] = React.useState<AccountRole>('telesales')
  const [storeId, setStoreId] = React.useState<string>('')
  const [active, setActive] = React.useState(true)
  const [saving, setSaving] = React.useState(false)
  const [errors, setErrors] = React.useState<{ name?: string; phone?: string }>({})

  React.useEffect(() => {
    if (open) {
      setName(editing?.name || '')
      setPhone(editing?.phone || '')
      setRole((editing?.role as AccountRole) || 'telesales')
      setStoreId(editing?.storeId || '')
      setActive(editing?.active ?? true)
      setErrors({})
    }
  }, [open, editing])

  const submit = async () => {
    const errs: typeof errors = {}
    if (!name.trim()) errs.name = '请输入姓名'
    if (!/^\d{11}$/.test(phone)) errs.phone = '请输入11位手机号'
    if (Object.keys(errs).length > 0) {
      setErrors(errs)
      return
    }
    setSaving(true)
    try {
      const payload: any = {
        name: name.trim(),
        phone: phone.trim(),
        role,
        storeId: storeId || null,
        active,
      }
      if (editing) {
        await accountsApi.update(editing.id, payload)
        toast.success('账号已更新')
      } else {
        await accountsApi.create(payload)
        toast.success('账号已创建')
      }
      onChanged()
      onClose()
    } catch {
      /* ignored */
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] overflow-y-auto p-4 sm:max-w-lg sm:p-6">
        <DialogHeader>
          <DialogTitle>{editing ? '编辑账号' : '新建账号'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>姓名 <span className="text-destructive">*</span></Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} className="mt-1.5" placeholder="请输入姓名" />
            {errors.name && <p className="mt-1 text-xs text-destructive">{errors.name}</p>}
          </div>
          <div>
            <Label>电话 <span className="text-destructive">*</span></Label>
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
              className="mt-1.5"
              placeholder="11位手机号"
              inputMode="numeric"
              maxLength={11}
            />
            {errors.phone && <p className="mt-1 text-xs text-destructive">{errors.phone}</p>}
          </div>
          <div>
            <Label>角色</Label>
            <Select value={role} onValueChange={(v) => setRole(v as AccountRole)}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>
                {ROLE_OPTIONS.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>所属门店</Label>
            <Select value={storeId || '__none__'} onValueChange={(v) => setStoreId(v === '__none__' ? '' : v)}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">无</SelectItem>
                {stores.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-secondary/60 px-3 py-2">
            <Label className="cursor-pointer">启用状态</Label>
            <Switch checked={active} onCheckedChange={setActive} />
          </div>
        </div>
        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" className="w-full sm:w-auto" onClick={onClose}>取消</Button>
          <Button className="w-full sm:w-auto" onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {editing ? '保存' : '创建'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PasswordDialog({
  open,
  onClose,
  account,
  onChanged,
}: {
  open: boolean
  onClose: () => void
  account: IAccount | null
  onChanged: () => void
}) {
  const [pwd, setPwd] = React.useState('')
  const [confirm, setConfirm] = React.useState('')
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    if (open) {
      setPwd('')
      setConfirm('')
    }
  }, [open])

  const submit = async (action: 'set' | 'clear') => {
    if (action === 'set') {
      if (!pwd) {
        toast.error('请输入密码')
        return
      }
      if (pwd !== confirm) {
        toast.error('两次密码输入不一致')
        return
      }
      if (pwd.length < 4) {
        toast.error('密码至少 4 位')
        return
      }
    }
    if (!account) return
    setSaving(true)
    try {
      await accountsApi.setPassword(account.id, action === 'clear' ? null : pwd)
      toast.success(action === 'clear' ? '密码已清除' : '密码已设置')
      onChanged()
      onClose()
    } catch {
      /* ignored */
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] overflow-y-auto p-4 sm:max-w-lg sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-primary" />
            密码管理 - {account?.name}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>新密码</Label>
            <Input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} className="mt-1.5" placeholder="请输入新密码" />
          </div>
          <div>
            <Label>确认密码</Label>
            <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="mt-1.5" placeholder="请再次输入" />
          </div>
        </div>
        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
          <Button variant="destructive" className="w-full sm:w-auto" onClick={() => submit('clear')} disabled={saving}>
            清除密码
          </Button>
          <div className="flex w-full gap-2 sm:w-auto">
            <Button variant="outline" className="flex-1 sm:flex-none" onClick={onClose}>取消</Button>
            <Button className="flex-1 sm:flex-none" onClick={() => submit('set')} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              设置/修改
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DeleteConfirmDialog({
  open,
  onClose,
  account,
  onChanged,
}: {
  open: boolean
  onClose: () => void
  account: IAccount | null
  onChanged: () => void
}) {
  const [loading, setLoading] = React.useState(false)
  const handleDelete = async () => {
    if (!account) return
    setLoading(true)
    try {
      await accountsApi.remove(account.id)
      toast.success('账号已删除')
      onChanged()
      onClose()
    } catch {
      /* ignored */
    } finally {
      setLoading(false)
    }
  }
  return (
    <AlertDialog open={open} onOpenChange={(v) => !v && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>确认删除账号？</AlertDialogTitle>
          <AlertDialogDescription>
            将删除账号 <span className="font-bold text-foreground">{account?.name}</span>（{account?.phone}），同时自动释放该账号名下的未完成客户。此操作不可恢复。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleDelete}
            disabled={loading}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            确认删除
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function PaginationBar({
  page,
  totalPages,
  onPageChange,
  isMobile,
}: {
  page: number
  totalPages: number
  onPageChange: (p: number) => void
  isMobile: boolean
}) {
  const items = getPaginationItems(page, Math.max(1, totalPages))

  // 移动端：精简分页，只保留「页码 / 总页数」+ 上一页 / 下一页
  if (isMobile) {
    return (
      <div className="flex items-center justify-between gap-2">
        <Button
          size="sm"
          variant="outline"
          className="h-9 px-3"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          上一页
        </Button>
        <span className="text-sm font-medium text-muted-foreground tabular-nums">
          {page} / {Math.max(1, totalPages)} 页
        </span>
        <Button
          size="sm"
          variant="outline"
          className="h-9 px-3"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          下一页
        </Button>
      </div>
    )
  }

  return (
    <div className="flex items-center justify-center gap-1.5">
      <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
        上一页
      </Button>
      {items.map((it, idx) =>
        it === '...' ? (
          <span key={`e-${idx}`} className="px-2 text-muted-foreground">...</span>
        ) : (
          <Button
            key={it}
            size="icon"
            variant={it === page ? 'default' : 'outline'}
            className="h-8 w-8"
            onClick={() => onPageChange(it as number)}
          >
            {it}
          </Button>
        ),
      )}
      <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
        下一页
      </Button>
    </div>
  )
}

export default function UserManagePage() {
  const [data, setData] = React.useState<Paginated<IAccount> | null>(null)
  const [quota, setQuota] = React.useState<Quota>({ current: 0, limit: 50 })
  const [stores, setStores] = React.useState<IStore[]>([])
  const [loading, setLoading] = React.useState(true)
  const [keyword, setKeyword] = React.useState('')
  const [page, setPage] = React.useState(1)
  const [pageSize] = React.useState(10)

  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<IAccount | null>(null)
  const [pwdAccount, setPwdAccount] = React.useState<IAccount | null>(null)
  const [pwdOpen, setPwdOpen] = React.useState(false)
  const [delAccount, setDelAccount] = React.useState<IAccount | null>(null)
  const [delOpen, setDelOpen] = React.useState(false)

  const isMobile = useIsMobile()

  const loadData = React.useCallback(async () => {
    setLoading(true)
    try {
      const [list, q] = await Promise.all([
        accountsApi.list({ page, pageSize, keyword }),
        accountsApi.quota(),
      ])
      setData(list)
      setQuota(q)
    } catch {
      /* ignored */
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, keyword])

  React.useEffect(() => {
    storesApi.all().then(setStores).catch(() => {})
  }, [])

  React.useEffect(() => {
    loadData()
  }, [loadData])

  const toggleActive = async (acc: IAccount) => {
    try {
      await accountsApi.update(acc.id, { active: !acc.active })
      toast.success(`账号已${acc.active ? '禁用' : '启用'}`)
      loadData()
    } catch {
      /* ignored */
    }
  }

  const items = data?.items || []
  const quotaWarn = quota.current >= quota.limit

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-foreground">账号管理</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          管理 {quota.current} / {quota.limit} 个账号
        </p>
      </div>

      {/* 配额条 */}
      <Card className="p-4">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-foreground">账号配额</span>
          <span className={cn('font-bold', quotaWarn ? 'text-destructive' : 'text-primary')}>
            当前 {quota.current} / 上限 {quota.limit} 个账号
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-secondary">
          <div
            className={cn('h-full transition-all', quotaWarn ? 'bg-destructive' : 'bg-primary')}
            style={{ width: `${Math.min((quota.current / quota.limit) * 100, 100)}%` }}
          />
        </div>
      </Card>

      {/* 工具栏：搜索 + 新建账号（移动端搜索全宽、按钮在下；桌面端同行） */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value)
              setPage(1)
            }}
            placeholder="搜索姓名/电话"
            className="pl-9"
          />
        </div>
        <Button
          className="w-full sm:w-auto"
          onClick={() => {
            if (quotaWarn && !editing) {
              toast.error('已达账号上限 50，无法新建')
              return
            }
            setEditing(null)
            setFormOpen(true)
          }}
        >
          <Plus className="h-4 w-4" />
          新建账号
        </Button>
      </div>

      {/* 列表：桌面端表格 / 移动端卡片 */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className={isMobile ? 'h-24' : 'h-12'} />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState title="暂无账号" description="点击「新建账号」添加" />
        ) : isMobile ? (
          /* 移动端：账号卡片 */
          <div className="space-y-3 p-3">
            {items.map((a) => (
              <div
                key={a.id}
                className={cn(
                  'rounded-xl border border-border border-l-4 bg-card p-3 shadow-sm',
                  ROLE_ACCENT_BORDER[a.role],
                )}
              >
                {/* 顶部：姓名 + 角色（小号徽章）+ 编辑 */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-bold text-foreground">{a.name}</span>
                    <RoleBadge role={a.role} className="px-2 py-0 text-[10px]" />
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 shrink-0"
                    onClick={() => { setEditing(a); setFormOpen(true) }}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                </div>

                {/* 电话 */}
                <div className="mt-1.5 font-mono text-xs text-muted-foreground">{a.phone}</div>

                {/* 门店 + 平台绑定 */}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Store className="h-3 w-3" />
                    {a.storeName || '未分配门店'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <UserCheck className="h-3 w-3" />
                    {a.platformUserId ? '已绑定平台' : '未绑定平台'}
                  </span>
                </div>

                {/* 底部：状态切换 + 密码 / 删除 */}
                <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                  <button
                    onClick={() => toggleActive(a)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
                      a.active ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    <span className={cn('h-1.5 w-1.5 rounded-full', a.active ? 'bg-success' : 'bg-muted-foreground')} />
                    {a.active ? '启用' : '禁用'}
                  </button>
                  <div className="flex items-center gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => { setPwdAccount(a); setPwdOpen(true) }}
                    >
                      <KeyRound className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => { setDelAccount(a); setDelOpen(true) }}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* 桌面端：表格 */
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-secondary/60 text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="p-3 text-left">姓名</th>
                  <th className="p-3 text-left">电话</th>
                  <th className="p-3 text-left">角色</th>
                  <th className="p-3 text-left">所属门店</th>
                  <th className="p-3 text-left">状态</th>
                  <th className="p-3 text-left">已绑定平台用户</th>
                  <th className="p-3 text-left">操作</th>
                </tr>
              </thead>
              <tbody>
                {items.map((a) => (
                  <tr key={a.id} className="border-t border-border hover:bg-muted/40">
                    <td className="p-3 font-medium">{a.name}</td>
                    <td className="p-3 font-mono text-xs">{a.phone}</td>
                    <td className="p-3"><RoleBadge role={a.role} /></td>
                    <td className="p-3 text-muted-foreground">{a.storeName || '-'}</td>
                    <td className="p-3">
                      <button
                        onClick={() => toggleActive(a)}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
                          a.active ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground',
                        )}
                      >
                        <span className={cn('h-1.5 w-1.5 rounded-full', a.active ? 'bg-success' : 'bg-muted-foreground')} />
                        {a.active ? '启用' : '禁用'}
                      </button>
                    </td>
                    <td className="p-3 text-xs text-muted-foreground">
                      {a.platformUserId ? '已绑定' : '未绑定'}
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-1">
                        <Button size="xs" variant="ghost" onClick={() => { setEditing(a); setFormOpen(true) }}>
                          <Pencil className="h-3 w-3" />编辑
                        </Button>
                        <Button size="xs" variant="ghost" onClick={() => { setPwdAccount(a); setPwdOpen(true) }}>
                          <KeyRound className="h-3 w-3" />密码
                        </Button>
                        <Button size="xs" variant="ghost" onClick={() => { setDelAccount(a); setDelOpen(true) }}>
                          <Trash2 className="h-3 w-3 text-destructive" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {!loading && data && data.items.length > 0 && (
        <PaginationBar page={page} totalPages={data.totalPages} onPageChange={setPage} isMobile={isMobile} />
      )}

      <AccountFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editing={editing}
        stores={stores}
        onChanged={loadData}
      />
      <PasswordDialog
        open={pwdOpen}
        onClose={() => setPwdOpen(false)}
        account={pwdAccount}
        onChanged={loadData}
      />
      <DeleteConfirmDialog
        open={delOpen}
        onClose={() => setDelOpen(false)}
        account={delAccount}
        onChanged={loadData}
      />
    </div>
  )
}
