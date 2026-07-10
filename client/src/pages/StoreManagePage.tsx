import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Building2,
  Eye,
  Loader2,
  Pencil,
  Percent,
  Phone,
  Plus,
  Search,
  Trash2,
  User,
  Users as UsersIcon,
  Wallet,
} from 'lucide-react'
import { toast } from 'sonner'
import { storesApi } from '@/lib/services'
import type { IStore, IStoreStats, IStoreWithStats, Paginated } from '@/lib/types'
import { cn, formatCurrency } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { Pagination } from '@/components/ui/pagination'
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

function KpiCard({ label, value, icon, accent = 'primary' }: { label: string; value: React.ReactNode; icon: React.ReactNode; accent?: string }) {
  const accentMap: Record<string, string> = {
    primary: 'bg-primary/10 text-primary',
    info: 'bg-info/10 text-info',
    warning: 'bg-warning/10 text-warning',
    success: 'bg-success/10 text-success',
  }
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
        <div className={cn('flex h-8 w-8 items-center justify-center rounded-xl', accentMap[accent])}>{icon}</div>
      </div>
      <p className="mt-2 text-2xl font-bold text-foreground">{value}</p>
    </Card>
  )
}

function StoreFormDialog({
  open,
  onClose,
  editing,
  onChanged,
}: {
  open: boolean
  onClose: () => void
  editing: IStore | null
  onChanged: () => void
}) {
  const [name, setName] = React.useState('')
  const [address, setAddress] = React.useState('')
  const [phone, setPhone] = React.useState('')
  const [manager, setManager] = React.useState('')
  const [openingDate, setOpeningDate] = React.useState('')
  const [staffCount, setStaffCount] = React.useState('0')
  const [maxDiscount, setMaxDiscount] = React.useState('0')
  const [saving, setSaving] = React.useState(false)
  const [errors, setErrors] = React.useState<{ name?: string; address?: string }>({})

  React.useEffect(() => {
    if (open) {
      setName(editing?.name || '')
      setAddress(editing?.address || '')
      setPhone(editing?.phone || '')
      setManager(editing?.manager || '')
      setOpeningDate(editing?.openingDate ? editing.openingDate.slice(0, 10) : '')
      setStaffCount(String(editing?.staffCount || 0))
      setMaxDiscount(String(editing?.maxDiscount || 0))
      setErrors({})
    }
  }, [open, editing])

  const submit = async () => {
    const errs: typeof errors = {}
    if (!name.trim()) errs.name = '请输入门店名称'
    if (!address.trim()) errs.address = '请输入门店地址'
    if (Object.keys(errs).length > 0) {
      setErrors(errs)
      return
    }
    setSaving(true)
    try {
      const payload: Partial<IStore> = {
        name: name.trim(),
        address: address.trim(),
        phone: phone || null,
        manager: manager || null,
        openingDate: openingDate || null,
        staffCount: Number(staffCount) || 0,
        maxDiscount: Number(maxDiscount) || 0,
      }
      if (editing) {
        await storesApi.update(editing.id, payload)
        toast.success('门店已更新')
      } else {
        await storesApi.create(payload)
        toast.success('门店已创建')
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? '编辑门店' : '新增门店'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>名称 <span className="text-destructive">*</span></Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} className="mt-1.5" />
            {errors.name && <p className="mt-1 text-xs text-destructive">{errors.name}</p>}
          </div>
          <div>
            <Label>地址 <span className="text-destructive">*</span></Label>
            <Input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1.5" />
            {errors.address && <p className="mt-1 text-xs text-destructive">{errors.address}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>联系电话</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1.5" />
            </div>
            <div>
              <Label>负责人</Label>
              <Input value={manager} onChange={(e) => setManager(e.target.value)} className="mt-1.5" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>开业时间</Label>
              <Input type="date" value={openingDate} onChange={(e) => setOpeningDate(e.target.value)} className="mt-1.5" />
            </div>
            <div>
              <Label>员工数</Label>
              <Input type="number" value={staffCount} onChange={(e) => setStaffCount(e.target.value)} className="mt-1.5" min={0} />
            </div>
          </div>
          <div>
            <Label>标价折扣下限 (%)</Label>
            <Input
              type="number"
              value={maxDiscount}
              onChange={(e) => setMaxDiscount(e.target.value)}
              className="mt-1.5"
              min={0}
              max={100}
              placeholder="0"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              设置该门店所有人员报价时的最低折扣。如85表示最低85折，即成交价不得低于标价的85%
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>取消</Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {editing ? '保存' : '创建'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function StoreCard({
  store,
  onView,
  onEdit,
  onDelete,
}: {
  store: IStoreWithStats
  onView: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <Card
      className="group flex h-full flex-col p-5 transition-all duration-200 hover:-translate-y-1 hover:shadow-xl"
    >
      {/* 标题区 */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-foreground line-clamp-1">{store.name}</h3>
            <p className="text-xs text-muted-foreground line-clamp-1">{store.address || '暂无地址'}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDelete}
          className="rounded-lg p-1.5 text-muted-foreground opacity-0 transition-all hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
          title="删除门店"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {/* 负责人 / 电话 */}
      <div className="mt-4 space-y-1.5 text-sm">
        <div className="flex items-center gap-2 text-muted-foreground">
          <User className="h-3.5 w-3.5" />
          <span>负责人：</span>
          <span className="font-medium text-foreground">{store.manager || '-'}</span>
        </div>
        <div className="flex items-center gap-2 text-muted-foreground">
          <Phone className="h-3.5 w-3.5" />
          <span>电话：</span>
          <span className="font-mono font-medium text-foreground">{store.phone || '-'}</span>
        </div>
        <div className="flex items-center gap-2 text-muted-foreground">
          <Percent className="h-3.5 w-3.5" />
          <span>折扣下限：</span>
          <span className="font-medium text-foreground">
            {store.maxDiscount && store.maxDiscount > 0 ? `最低${store.maxDiscount}折` : '无限制'}
          </span>
        </div>
      </div>

      {/* 三个小指标 */}
      <div className="mt-4 grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-info/10 p-2.5 text-center">
          <div className="flex items-center justify-center text-info">
            <UsersIcon className="h-3.5 w-3.5" />
          </div>
          <p className="mt-1 text-lg font-bold text-foreground">{store.staffCount || 0}</p>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">员工数</p>
        </div>
        <div className="rounded-xl bg-success/10 p-2.5 text-center">
          <div className="flex items-center justify-center text-success">
            <UsersIcon className="h-3.5 w-3.5" />
          </div>
          <p className="mt-1 text-lg font-bold text-foreground">{store.customerCount || 0}</p>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">客户数</p>
        </div>
        <div className="rounded-xl bg-warning/10 p-2.5 text-center">
          <div className="flex items-center justify-center text-warning">
            <Wallet className="h-3.5 w-3.5" />
          </div>
          <p className="mt-1 text-lg font-bold text-foreground">{formatCurrency(store.totalDealAmount)}</p>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">成交额</p>
        </div>
      </div>

      {/* 操作按钮 */}
      <div className="mt-4 flex items-center gap-2 pt-1">
        <Button size="sm" variant="default" className="flex-1" onClick={onView}>
          <Eye className="h-4 w-4" />
          查看详情
        </Button>
        <Button size="sm" variant="outline" onClick={onEdit}>
          <Pencil className="h-3.5 w-3.5" />
          编辑
        </Button>
      </div>
    </Card>
  )
}

export default function StoreManagePage() {
  const navigate = useNavigate()
  const [data, setData] = React.useState<Paginated<IStoreWithStats> | null>(null)
  const [stats, setStats] = React.useState<IStoreStats | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [keyword, setKeyword] = React.useState('')
  const [page, setPage] = React.useState(1)
  const [pageSize, setPageSize] = React.useState(12)

  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<IStore | null>(null)
  const [delStore, setDelStore] = React.useState<IStore | null>(null)
  const [delOpen, setDelOpen] = React.useState(false)
  const [delLoading, setDelLoading] = React.useState(false)

  const loadData = React.useCallback(async () => {
    setLoading(true)
    try {
      const [list, s] = await Promise.all([
        storesApi.list({ page, pageSize, keyword }),
        storesApi.stats(),
      ])
      setData(list)
      setStats(s)
    } catch {
      /* ignored */
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, keyword])

  React.useEffect(() => {
    loadData()
  }, [loadData])

  const handleDelete = async () => {
    if (!delStore) return
    setDelLoading(true)
    try {
      await storesApi.remove(delStore.id)
      toast.success('门店已删除')
      setDelOpen(false)
      loadData()
    } catch (err: any) {
      // 有关联账号时禁止删除
      if (err?.message && /账号|关联/.test(err.message)) {
        toast.error('请先移除该门店下的账号')
      }
    } finally {
      setDelLoading(false)
    }
  }

  const items = data?.items || []

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-black text-foreground">门店管理</h1>
          <p className="mt-1 text-sm text-muted-foreground">管理门店信息与运营指标</p>
        </div>
        <Button onClick={() => { setEditing(null); setFormOpen(true) }}>
          <Plus className="h-4 w-4" />
          新增门店
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {loading && !stats ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)
        ) : (
          <>
            <KpiCard label="门店总数" value={stats?.totalStores || 0} icon={<Building2 className="h-4 w-4" />} />
            <KpiCard label="总员工数" value={stats?.totalEmployees || 0} icon={<UsersIcon className="h-4 w-4" />} accent="info" />
            <KpiCard label="总客户数" value={stats?.totalCustomers || 0} icon={<UsersIcon className="h-4 w-4" />} accent="success" />
            <KpiCard label="总成交额" value={formatCurrency(stats?.totalDealAmount)} icon={<Wallet className="h-4 w-4" />} accent="warning" />
          </>
        )}
      </div>

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={keyword}
          onChange={(e) => { setKeyword(e.target.value); setPage(1) }}
          placeholder="搜索门店名称/地址"
          className="pl-9"
        />
      </div>

      {/* 门店卡片网格 */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-64" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState title="暂无门店" description={'点击右上角"新增门店"开始创建'} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((s) => (
            <StoreCard
              key={s.id}
              store={s}
              onView={() => navigate(`/stores/${s.id}`)}
              onEdit={() => { setEditing(s as IStore); setFormOpen(true) }}
              onDelete={() => { setDelStore(s as IStore); setDelOpen(true) }}
            />
          ))}
        </div>
      )}

      {!loading && data && data.items.length > 0 && (
        <Pagination
          page={page}
          pageSize={pageSize}
          total={data.total}
          totalPages={data.totalPages}
          onPageChange={setPage}
          onPageSizeChange={(s) => { setPageSize(s); setPage(1) }}
        />
      )}

      <StoreFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editing={editing}
        onChanged={loadData}
      />
      <AlertDialog open={delOpen} onOpenChange={setDelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除门店？</AlertDialogTitle>
            <AlertDialogDescription>
              将删除门店 <span className="font-bold text-foreground">{delStore?.name}</span>。
              若该门店有关联账号，将无法删除，请先移除该门店下的账号。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={delLoading}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {delLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
