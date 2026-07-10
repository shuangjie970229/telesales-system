import * as React from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Building2,
  Calendar,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  User,
  Users as UsersIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  accountsApi,
  customersApi,
  districtApi,
  storesApi,
} from '@/lib/services'
import type {
  GuidePerformanceItem,
  IAccount,
  IDistrictAssignment,
  IStore,
  IStoreDetailStats,
} from '@/lib/types'
import { cn, formatCurrency, formatDate, formatPercent } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { PersonnelBadge } from '@/components/ui/personnel-badge'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

function MetricCard({
  label,
  value,
  sub,
  accent = 'bg-primary/10 text-primary',
}: {
  label: string
  value: React.ReactNode
  sub?: string
  accent?: string
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold text-foreground">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-muted-foreground">{sub}</p>}
      <div className={cn('mt-2 inline-flex h-1.5 w-10 rounded-full', accent)} />
    </div>
  )
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl bg-secondary/60 p-3">
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className="mt-0.5 break-words text-sm font-medium text-foreground">{value || '-'}</p>
      </div>
    </div>
  )
}

function StoreEditDialog({
  open,
  onClose,
  store,
  onChanged,
}: {
  open: boolean
  onClose: () => void
  store: IStore | null
  onChanged: () => void
}) {
  const [name, setName] = React.useState('')
  const [address, setAddress] = React.useState('')
  const [phone, setPhone] = React.useState('')
  const [manager, setManager] = React.useState('')
  const [openingDate, setOpeningDate] = React.useState('')
  const [staffCount, setStaffCount] = React.useState('0')
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    if (open && store) {
      setName(store.name || '')
      setAddress(store.address || '')
      setPhone(store.phone || '')
      setManager(store.manager || '')
      setOpeningDate(store.openingDate ? store.openingDate.slice(0, 10) : '')
      setStaffCount(String(store.staffCount || 0))
    }
  }, [open, store])

  const submit = async () => {
    if (!store) return
    if (!name.trim() || !address.trim()) {
      toast.error('请填写门店名称和地址')
      return
    }
    setSaving(true)
    try {
      await storesApi.update(store.id, {
        name: name.trim(),
        address: address.trim(),
        phone: phone || null,
        manager: manager || null,
        openingDate: openingDate || null,
        staffCount: Number(staffCount) || 0,
      })
      toast.success('门店已更新')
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
          <DialogTitle>编辑门店</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>名称 <span className="text-destructive">*</span></Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <Label>地址 <span className="text-destructive">*</span></Label>
            <Input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1.5" />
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
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>取消</Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function StoreDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [store, setStore] = React.useState<IStore | null>(null)
  const [stats, setStats] = React.useState<IStoreDetailStats | null>(null)
  const [guides, setGuides] = React.useState<IAccount[]>([])
  const [guidePerf, setGuidePerf] = React.useState<GuidePerformanceItem[]>([])
  const [districts, setDistricts] = React.useState<IDistrictAssignment[]>([])
  const [loading, setLoading] = React.useState(true)
  const [editOpen, setEditOpen] = React.useState(false)

  const loadData = React.useCallback(async () => {
    if (!id) return
    setLoading(true)
    try {
      const [s, detailStats, accounts, perf, dist] = await Promise.all([
        storesApi.detail(id),
        storesApi.detailStats(id).catch(() => null),
        accountsApi.listAll({ keyword: '' }),
        customersApi.guidePerformance().catch(() => [] as GuidePerformanceItem[]),
        districtApi.list().catch(() => [] as IDistrictAssignment[]),
      ])
      setStore(s)
      setStats(detailStats)
      setGuides(accounts.items.filter((a) => a.storeId === id && a.role === 'guide'))
      setGuidePerf(perf)
      setDistricts(dist.filter((d) => d.storeId === id))
    } catch {
      /* ignored */
    } finally {
      setLoading(false)
    }
  }, [id])

  React.useEffect(() => {
    loadData()
  }, [loadData])

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-32" />
        <Skeleton className="h-32 w-full" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (!store) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" onClick={() => navigate('/stores')}>
          <ArrowLeft className="h-4 w-4" />
          返回门店列表
        </Button>
        <EmptyState title="门店不存在" description="该门店可能已被删除" />
      </div>
    )
  }

  const storeDistricts = districts.filter((d) => d.storeId === id)

  return (
    <div className="space-y-6">
      {/* 顶部：返回 + 标题 + 编辑 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate('/stores')} title="返回">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-black text-foreground">{store.name}</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">门店详情与运营数据</p>
          </div>
        </div>
        <Button variant="outline" onClick={() => setEditOpen(true)}>
          <Pencil className="h-4 w-4" />
          编辑门店
        </Button>
      </div>

      {/* 基本信息 */}
      <Card className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <Building2 className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold text-foreground">基本信息</h3>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          <InfoRow icon={<MapPin className="h-4 w-4" />} label="门店地址" value={store.address} />
          <InfoRow icon={<User className="h-4 w-4" />} label="负责人" value={store.manager} />
          <InfoRow icon={<Phone className="h-4 w-4" />} label="联系电话" value={store.phone} />
          <InfoRow icon={<Calendar className="h-4 w-4" />} label="开业日期" value={formatDate(store.openingDate)} />
          <InfoRow icon={<UsersIcon className="h-4 w-4" />} label="员工数" value={`${store.staffCount || 0} 人`} />
          <InfoRow icon={<Building2 className="h-4 w-4" />} label="门店ID" value={store.id} />
        </div>
      </Card>

      {/* 统计概览 */}
      <Card className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <UsersIcon className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold text-foreground">统计概览</h3>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
          <MetricCard label="客户数" value={stats?.customerCount ?? '-'} accent="bg-info" />
          <MetricCard label="成交数" value={stats?.dealCount ?? '-'} accent="bg-success" />
          <MetricCard label="成交率" value={stats ? formatPercent(stats.dealRate, 1) : '-'} accent="bg-success" />
          <MetricCard label="成交总额" value={stats ? formatCurrency(stats.totalDealAmount) : '-'} accent="bg-warning" />
          <MetricCard
            label="平均响应时间"
            value={stats ? `${stats.avgResponseMinutes} 分钟` : '-'}
            sub={stats ? `员工 ${stats.employeeCount}（导购 ${stats.guideCount} / 电销 ${stats.telesalesCount}）` : undefined}
            accent="bg-primary"
          />
        </div>
      </Card>

      {/* 导购列表 */}
      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UsersIcon className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-bold text-foreground">导购列表</h3>
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
              {guides.length} 人
            </span>
          </div>
        </div>
        {guides.length === 0 ? (
          <EmptyState title="暂无导购" description="该门店下尚未分配导购人员" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-secondary/60 text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="p-3 text-left">导购</th>
                  <th className="p-3 text-left">客户数</th>
                  <th className="p-3 text-left">成交数</th>
                  <th className="p-3 text-left">成交率</th>
                  <th className="p-3 text-left">成交额</th>
                </tr>
              </thead>
              <tbody>
                {guides.map((g) => {
                  const perf = guidePerf.find((p) => p.guideName === g.name)
                  return (
                    <tr key={g.id} className="border-t border-border hover:bg-muted/40">
                      <td className="p-3">
                        <PersonnelBadge name={g.name} role="guide" />
                      </td>
                      <td className="p-3">{perf?.customerCount ?? 0}</td>
                      <td className="p-3">{perf?.dealCount ?? 0}</td>
                      <td className="p-3">{perf ? formatPercent(perf.dealRate, 1) : '0%'}</td>
                      <td className="p-3 font-medium">{perf ? formatCurrency(perf.totalDealAmount) : '¥0'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* 分配的行政区 */}
      <Card className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <MapPin className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold text-foreground">分配的行政区</h3>
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
            {storeDistricts.length} 个
          </span>
        </div>
        {storeDistricts.length === 0 ? (
          <p className="rounded-xl bg-secondary/60 p-4 text-center text-sm text-muted-foreground">
            暂未分配行政区，可在"分配规则"页面为该门店添加区县映射
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {storeDistricts.map((d) => (
              <span
                key={d.id}
                className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-3 py-1.5 text-sm font-medium text-primary"
              >
                <MapPin className="h-3.5 w-3.5" />
                {d.district}
              </span>
            ))}
          </div>
        )}
      </Card>

      <StoreEditDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        store={store}
        onChanged={loadData}
      />
    </div>
  )
}
