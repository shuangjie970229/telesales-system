import * as React from 'react'
import {
  Eye,
  Inbox,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/lib/auth'
import { accountsApi, leadsApi, leadChannelsApi } from '@/lib/services'
import type { IAccount, ICustomer, ILead, ILeadChannel, Paginated } from '@/lib/types'
import { cn, formatCurrency, formatDateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { Pagination } from '@/components/ui/pagination'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { SourceBadge } from '@/components/ui/source-badge'
import { PersonnelBadge } from '@/components/ui/personnel-badge'
import { LeadStatusBadge } from '@/components/ui/status-badge'
import { PhotoGallery } from '@/components/ui/photo-gallery'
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

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
        <div className={`h-2 w-2 rounded-full ${color}`} />
      </div>
      <p className="mt-2 text-2xl font-bold text-foreground">{value}</p>
    </Card>
  )
}

function LeadFormDialog({
  open,
  onClose,
  editing,
  channels,
  onChanged,
}: {
  open: boolean
  onClose: () => void
  editing: ILead | null
  channels: ILeadChannel[]
  onChanged: () => void
}) {
  const [name, setName] = React.useState('')
  const [phone, setPhone] = React.useState('')
  const [address, setAddress] = React.useState('')
  const [channelId, setChannelId] = React.useState('')
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    if (open) {
      setName(editing?.name || '')
      setPhone(editing?.phone || '')
      setAddress(editing?.address || '')
      setChannelId(editing?.channelId || '')
    }
  }, [open, editing])

  const submit = async () => {
    if (!name.trim()) {
      toast.error('请输入姓名')
      return
    }
    if (!phone.trim()) {
      toast.error('请输入电话')
      return
    }
    setSaving(true)
    try {
      const channel = channels.find((c) => c.id === channelId)
      if (editing) {
        await leadsApi.update(editing.id, {
          name: name.trim(),
          phone: phone.trim(),
          address: address.trim(),
          channelId: channelId || null,
          channelName: channel?.name || null,
        })
        toast.success('线索已更新')
      } else {
        await leadsApi.create({
          name: name.trim(),
          phone: phone.trim(),
          address: address.trim(),
          channelId: channelId || undefined,
          channelName: channel?.name,
        })
        toast.success('线索已创建')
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
          <DialogTitle>{editing ? '编辑线索' : '新建线索'}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>姓名 <span className="text-destructive">*</span></Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <Label>电话 <span className="text-destructive">*</span></Label>
            <Input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))} className="mt-1.5" inputMode="numeric" maxLength={11} />
          </div>
          <div>
            <Label>地址</Label>
            <Input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1.5" />
          </div>
          <div>
            <Label>渠道</Label>
            <Select value={channelId || '__none__'} onValueChange={(v) => setChannelId(v === '__none__' ? '' : v)}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">无</SelectItem>
                {channels.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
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

function ConvertDialog({
  open,
  onClose,
  lead,
  guides,
  onChanged,
}: {
  open: boolean
  onClose: () => void
  lead: ILead | null
  guides: IAccount[]
  onChanged: () => void
}) {
  const [guideName, setGuideName] = React.useState('')
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    if (open) setGuideName('')
  }, [open])

  const submit = async () => {
    if (!lead) return
    if (!guideName) {
      toast.error('请选择导购员')
      return
    }
    setSaving(true)
    try {
      await leadsApi.convert(lead.id, guideName)
      toast.success('线索已转化为客户')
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
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-primary" />
            转化为客户
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          将线索 <span className="font-bold text-foreground">{lead?.name}</span> 转化为客户，并分配给导购。
        </p>
        <div>
          <Label>选择导购员 <span className="text-destructive">*</span></Label>
          <Select value={guideName} onValueChange={setGuideName}>
            <SelectTrigger className="mt-1.5"><SelectValue placeholder="请选择导购员" /></SelectTrigger>
            <SelectContent>
              {guides.map((g) => <SelectItem key={g.id} value={g.name}>{g.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>取消</Button>
          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            <UserPlus className="h-4 w-4" />
            确认转化
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function FollowUpsDialog({
  open,
  onClose,
  lead,
}: {
  open: boolean
  onClose: () => void
  lead: ILead | null
}) {
  const [data, setData] = React.useState<{ followUps: any[]; customer: any } | null>(null)
  const [loading, setLoading] = React.useState(false)

  React.useEffect(() => {
    if (open && lead) {
      setLoading(true)
      leadsApi.followUps(lead.id)
        .then((res) => setData(res))
        .catch(() => setData({ followUps: [], customer: null }))
        .finally(() => setLoading(false))
    }
  }, [open, lead?.id])

  const customer = data?.customer
  const followUps = data?.followUps || []

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>跟进记录 - {lead?.name}</DialogTitle>
        </DialogHeader>
        {loading ? (
          <Skeleton className="h-32" />
        ) : (
          <div className="space-y-3">
            {customer && (
              <div
                className={cn(
                  'rounded-xl border p-3',
                  customer.followUpStatus === 'deal'
                    ? 'border-green-200 bg-green-50'
                    : customer.followUpStatus === 'lost'
                      ? 'border-red-200 bg-red-50'
                      : 'border-blue-200 bg-blue-50',
                )}
              >
                <div className="flex flex-wrap items-center gap-2">
                  {customer.followUpStatus === 'deal' ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">💰 已成交</span>
                  ) : customer.followUpStatus === 'lost' ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">已流失</span>
                  ) : customer.followUpStatus === 'seeded' ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-700">🌱 已种草</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">跟进中</span>
                  )}
                  {customer.assignedTo && (
                    <span className="inline-flex items-center gap-1">
                      <PersonnelBadge name={customer.assignedTo} role="guide" />
                    </span>
                  )}
                  {customer.followUpStatus === 'deal' && customer.dealAmount != null && (
                    <span className="text-xs font-medium text-green-700">成交金额：{formatCurrency(customer.dealAmount)}</span>
                  )}
                  {customer.followUpStatus === 'lost' && customer.lostReason && (
                    <span className="text-xs text-red-700">流失原因：{customer.lostReason}</span>
                  )}
                </div>
              </div>
            )}

            {followUps.length === 0 ? (
              <EmptyState title="暂无跟进记录" />
            ) : (
              followUps.map((f) => {
                const photos = Array.isArray(f.attachments)
                  ? f.attachments
                      .map((att: any) => ({
                        name: att.name,
                        url: att.url || att.file_path || att.bucket_id,
                      }))
                      .filter((p: any) => !!p.url)
                  : []
                return (
                  <div key={f.id} className="rounded-xl bg-secondary/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] text-muted-foreground">{formatDateTime(f.createdAt)}</p>
                      {f.guideName && <PersonnelBadge name={f.guideName} role="guide" />}
                    </div>
                    <p className="mt-1 text-sm">{f.content}</p>
                    {photos.length > 0 && (
                      <div className="mt-2">
                        <PhotoGallery photos={photos} size={72} />
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function ChannelFormDialog({
  open,
  onClose,
  editing,
  channels,
  onChanged,
}: {
  open: boolean
  onClose: () => void
  editing: ILeadChannel | null
  channels: ILeadChannel[]
  onChanged: () => void
}) {
  const [name, setName] = React.useState('')
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    if (open) setName(editing?.name || '')
  }, [open, editing])

  const submit = async () => {
    if (!name.trim()) {
      toast.error('请输入渠道名称')
      return
    }
    // 唯一约束
    if (channels.some((c) => c.name === name.trim() && c.id !== editing?.id)) {
      toast.error('渠道名称已存在')
      return
    }
    setSaving(true)
    try {
      if (editing) {
        await leadChannelsApi.update(editing.id, { name: name.trim() })
        toast.success('渠道已更新')
      } else {
        await leadChannelsApi.create({ name: name.trim() })
        toast.success('渠道已创建')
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
          <DialogTitle>{editing ? '编辑渠道' : '新增渠道'}</DialogTitle>
        </DialogHeader>
        <div>
          <Label>渠道名称 <span className="text-destructive">*</span></Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} className="mt-1.5" placeholder="请输入渠道名称（唯一）" />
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

export default function LeadManagePage() {
  const { account, role } = useAuth()
  const isTraffic = role === 'traffic'
  const providerName = account?.name || ''
  const isMobile = useIsMobile()

  const [tab, setTab] = React.useState('leads')
  const [data, setData] = React.useState<Paginated<ILead> | null>(null)
  const [channels, setChannels] = React.useState<ILeadChannel[]>([])
  const [guides, setGuides] = React.useState<IAccount[]>([])
  const [loading, setLoading] = React.useState(true)
  const [keyword, setKeyword] = React.useState('')
  const [channelId, setChannelId] = React.useState('')
  const [status, setStatus] = React.useState('all')
  const [page, setPage] = React.useState(1)
  const [pageSize, setPageSize] = React.useState(10)
  const [dateFrom, setDateFrom] = React.useState('')
  const [dateTo, setDateTo] = React.useState('')
  const [providerFilter, setProviderFilter] = React.useState('')
  const [guideFilter, setGuideFilter] = React.useState('')
  const [dealStatus, setDealStatus] = React.useState('') // '' | 'deal' | 'lost' | 'active'
  const [distinctData, setDistinctData] = React.useState<{ providers: string[]; guides: string[] }>({ providers: [], guides: [] })

  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<ILead | null>(null)
  const [convertLead, setConvertLead] = React.useState<ILead | null>(null)
  const [convertOpen, setConvertOpen] = React.useState(false)
  const [followUpsLead, setFollowUpsLead] = React.useState<ILead | null>(null)
  const [followUpsOpen, setFollowUpsOpen] = React.useState(false)
  const [delLead, setDelLead] = React.useState<ILead | null>(null)
  const [delOpen, setDelOpen] = React.useState(false)

  // 渠道管理
  const [channelFormOpen, setChannelFormOpen] = React.useState(false)
  const [editingChannel, setEditingChannel] = React.useState<ILeadChannel | null>(null)
  const [delChannel, setDelChannel] = React.useState<ILeadChannel | null>(null)
  const [delChannelOpen, setDelChannelOpen] = React.useState(false)

  const loadLeads = React.useCallback(async () => {
    setLoading(true)
    try {
      const query: any = {
        page,
        pageSize,
        keyword: keyword || undefined,
        channelId: channelId || undefined,
        status: status === 'all' ? undefined : status,
        providerName: isTraffic ? providerName : (providerFilter || undefined),
        assignedTo: guideFilter || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        dealStatus: dealStatus || undefined,
      }
      const res = await leadsApi.list(query)
      setData(res)
    } catch {
      /* ignored */
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, keyword, channelId, status, isTraffic, providerName, providerFilter, guideFilter, dateFrom, dateTo, dealStatus])

  const loadChannels = React.useCallback(async () => {
    try {
      const c = await leadChannelsApi.list()
      setChannels(c)
    } catch {
      /* ignored */
    }
  }, [])

  React.useEffect(() => {
    accountsApi.listAll({ keyword: '' }).then((res) => {
      setGuides(res.items.filter((a) => a.role === 'guide' && a.active))
    })
    loadChannels()
    leadsApi.distinct().then(setDistinctData).catch(() => {})
  }, [loadChannels])

  React.useEffect(() => {
    if (tab === 'leads') loadLeads()
  }, [tab, loadLeads])

  const stats = {
    total: data?.total || 0,
    pending: data?.items.filter((l) => l.status === 'pending').length || 0,
    assigned: data?.items.filter((l) => l.status === 'assigned').length || 0,
  }

  const handleDeleteLead = async () => {
    if (!delLead) return
    try {
      await leadsApi.remove(delLead.id)
      toast.success('线索已删除')
      setDelOpen(false)
      loadLeads()
    } catch {
      /* ignored */
    }
  }

  const handleDeleteChannel = async () => {
    if (!delChannel) return
    try {
      await leadChannelsApi.remove(delChannel.id)
      toast.success('渠道已删除')
      setDelChannelOpen(false)
      loadChannels()
    } catch (err: any) {
      if (err?.message && /关联|线索/.test(err.message)) {
        toast.error('该渠道有关联线索，禁止删除')
      }
    }
  }

  const items = data?.items || []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-foreground">线索管理</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {isTraffic ? '查看您提供的线索，可转化为客户' : '管理线索与渠道'}
        </p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="leads">线索列表</TabsTrigger>
          <TabsTrigger value="channels">渠道管理</TabsTrigger>
        </TabsList>

        <TabsContent value="leads" className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <StatCard label="线索总数" value={stats.total} color="bg-primary" />
            <StatCard label="待处理" value={stats.pending} color="bg-warning" />
            <StatCard label="已转化" value={stats.assigned} color="bg-success" />
          </div>

          <Card className="p-3">
            <div className="flex flex-col gap-2 md:flex-row md:items-center">
              <div className="relative w-full md:flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={keyword}
                  onChange={(e) => { setKeyword(e.target.value); setPage(1) }}
                  placeholder="搜索姓名/电话"
                  className="pl-9"
                />
              </div>
              <Select value={channelId || '__all__'} onValueChange={(v) => { setChannelId(v === '__all__' ? '' : v); setPage(1) }}>
                <SelectTrigger className="h-9 w-full md:w-40"><SelectValue placeholder="全部渠道" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">全部渠道</SelectItem>
                  {channels.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1) }}>
                <SelectTrigger className="h-9 w-full md:w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部状态</SelectItem>
                  <SelectItem value="pending">待处理</SelectItem>
                  <SelectItem value="assigned">已转化</SelectItem>
                </SelectContent>
              </Select>
              <Button onClick={() => { setEditing(null); setFormOpen(true) }} className="w-full md:w-auto">
                <Plus className="h-4 w-4" />
                新建线索
              </Button>
            </div>
            <div className="mt-2 flex flex-col gap-2 md:flex-row md:items-center">
              <div className="flex items-center gap-1.5 w-full md:w-auto">
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => { setDateFrom(e.target.value); setPage(1) }}
                  className="h-9 flex-1 md:flex-none md:w-[150px]"
                  title="开始日期"
                />
                <span className="text-xs text-muted-foreground">至</span>
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => { setDateTo(e.target.value); setPage(1) }}
                  className="h-9 flex-1 md:flex-none md:w-[150px]"
                  title="结束日期"
                />
              </div>
              {!isTraffic && (
                <Select value={providerFilter || '__all__'} onValueChange={(v) => { setProviderFilter(v === '__all__' ? '' : v); setPage(1) }}>
                  <SelectTrigger className="h-9 w-full md:w-36"><SelectValue placeholder="全部提供者" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">全部提供者</SelectItem>
                    {distinctData.providers.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}
              <Select value={guideFilter || '__all__'} onValueChange={(v) => { setGuideFilter(v === '__all__' ? '' : v); setPage(1) }}>
                <SelectTrigger className="h-9 w-full md:w-36"><SelectValue placeholder="全部导购" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">全部导购</SelectItem>
                  {distinctData.guides.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </Card>

          <div className="flex items-center gap-1.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden">
            {[
              { value: '', label: '全部' },
              { value: 'active', label: '跟进中' },
              { value: 'deal', label: '已成交' },
              { value: 'lost', label: '已流失' },
            ].map((t) => (
              <button
                key={t.value}
                onClick={() => { setDealStatus(t.value); setPage(1) }}
                className={cn(
                  'shrink-0 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors',
                  dealStatus === t.value
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-secondary text-muted-foreground hover:bg-accent',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          <Card className="overflow-hidden">
            {loading ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className={isMobile ? 'h-28' : 'h-12'} />
                ))}
              </div>
            ) : items.length === 0 ? (
              <EmptyState title="暂无线索" icon={<Inbox className="h-7 w-7" />} />
            ) : isMobile ? (
              <div className="space-y-3 p-3">
                {items.map((l) => (
                  <div key={l.id} className="rounded-xl border border-border bg-card p-3.5 space-y-2.5">
                    {/* 顶部：姓名+电话 / 状态 */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-bold text-foreground truncate block">{l.name}</span>
                        <p className="mt-0.5 font-mono text-xs text-muted-foreground">{l.phone}</p>
                      </div>
                      <LeadStatusBadge status={l.status} />
                    </div>

                    {/* 渠道 + 提供者 */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SourceBadge source={l.channelName} />
                      <PersonnelBadge name={l.providerName} role="traffic" />
                    </div>

                    {/* 地址 */}
                    {l.address ? (
                      <p className="text-xs text-muted-foreground truncate" title={l.address}>{l.address}</p>
                    ) : null}

                    {/* 导购 + 客户状态 + 创建时间 */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {l.assignedTo && (
                        <span className="inline-flex items-center gap-1">
                          导购<span className="text-foreground font-medium">{l.assignedTo}</span>
                        </span>
                      )}
                      {l.convertedCustomerId ? (
                        l.customerFollowUpStatus === 'deal' ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-green-50 px-1.5 py-0.5 text-[11px] font-medium text-green-600 border border-green-200">💰 已成交</span>
                        ) : l.customerFollowUpStatus === 'lost' ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-600 border border-red-200">已流失</span>
                        ) : l.customerFollowUpStatus === 'seeded' ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-purple-50 px-1.5 py-0.5 text-[11px] font-medium text-purple-600 border border-purple-200">🌱 已种草</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-600 border border-blue-200">跟进中</span>
                        )
                      ) : null}
                      <span className="ml-auto">{formatDateTime(l.createdAt)}</span>
                    </div>

                    {/* 操作 */}
                    <div className="flex items-center gap-1.5 pt-2 border-t border-border/60">
                      {l.status === 'pending' ? (
                        <>
                          <Button size="xs" variant="ghost" onClick={() => { setEditing(l); setFormOpen(true) }}>
                            <Pencil className="h-3 w-3" />编辑
                          </Button>
                          <Button size="xs" variant="ghost" onClick={() => { setDelLead(l); setDelOpen(true) }}>
                            <Trash2 className="h-3 w-3 text-destructive" />
                          </Button>
                          <Button size="xs" variant="outline" className="ml-auto" onClick={() => { setConvertLead(l); setConvertOpen(true) }}>
                            <UserPlus className="h-3 w-3" />
                            转化
                          </Button>
                        </>
                      ) : (
                        <Button size="xs" variant="ghost" onClick={() => { setFollowUpsLead(l); setFollowUpsOpen(true) }}>
                          <Eye className="h-3 w-3" />跟进记录
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-secondary/60 text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="p-3 text-left">姓名</th>
                      <th className="p-3 text-left">电话</th>
                      <th className="p-3 text-left">地址</th>
                      <th className="p-3 text-left">渠道</th>
                      <th className="p-3 text-left">提供者</th>
                      <th className="p-3 text-left">状态</th>
                      <th className="p-3 text-left">导购</th>
                      <th className="p-3 text-left">客户状态</th>
                      <th className="p-3 text-left">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((l) => (
                      <tr key={l.id} className="border-t border-border hover:bg-muted/40">
                        <td className="p-3 font-medium">{l.name}</td>
                        <td className="p-3 font-mono text-xs">{l.phone}</td>
                        <td className="p-3 max-w-[180px] truncate text-muted-foreground" title={l.address || ''}>{l.address || '-'}</td>
                      <td className="p-3">
                        <SourceBadge source={l.channelName} />
                      </td>
                      <td className="p-3">
                        <PersonnelBadge name={l.providerName} role="traffic" />
                      </td>
                      <td className="p-3">
                        <LeadStatusBadge status={l.status} />
                      </td>
                        <td className="p-3 text-muted-foreground">{l.assignedTo || '-'}</td>
                        <td className="p-3">
                          {l.convertedCustomerId ? (
                            l.customerFollowUpStatus === 'deal' ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-green-50 px-2 py-0.5 text-xs font-medium text-green-600 border border-green-200">💰 已成交</span>
                            ) : l.customerFollowUpStatus === 'lost' ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-0.5 text-xs font-medium text-red-600 border border-red-200">已流失</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-600 border border-blue-200">跟进中</span>
                            )
                          ) : (
                            <span className="text-xs text-muted-foreground">-</span>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-1">
                            {l.status === 'pending' ? (
                              <>
                                <Button size="xs" variant="ghost" onClick={() => { setEditing(l); setFormOpen(true) }}>
                                  <Pencil className="h-3 w-3" />编辑
                                </Button>
                                <Button size="xs" variant="ghost" onClick={() => { setDelLead(l); setDelOpen(true) }}>
                                  <Trash2 className="h-3 w-3 text-destructive" />
                                </Button>
                                <Button size="xs" variant="outline" onClick={() => { setConvertLead(l); setConvertOpen(true) }}>
                                  <UserPlus className="h-3 w-3" />
                                  转化
                                </Button>
                              </>
                            ) : (
                              <Button size="xs" variant="ghost" onClick={() => { setFollowUpsLead(l); setFollowUpsOpen(true) }}>
                                <Eye className="h-3 w-3" />跟进记录
                              </Button>
                            )}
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
            <div className="overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <Pagination
                page={page}
                pageSize={pageSize}
                total={data.total}
                totalPages={data.totalPages}
                showPageSize={!isMobile}
                onPageChange={setPage}
                onPageSizeChange={(s) => { setPageSize(s); setPage(1) }}
              />
            </div>
          )}
        </TabsContent>

        <TabsContent value="channels" className="space-y-4">
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-foreground">渠道列表</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">共 {channels.length} 个渠道</p>
              </div>
              <Button onClick={() => { setEditingChannel(null); setChannelFormOpen(true) }}>
                <Plus className="h-4 w-4" />
                新增渠道
              </Button>
            </div>
          </Card>

          <Card className="overflow-hidden">
            {channels.length === 0 ? (
              <EmptyState title="暂无渠道" />
            ) : isMobile ? (
              <div className="space-y-3 p-3">
                {channels.map((c) => (
                  <div key={c.id} className="rounded-xl border border-border bg-card p-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-foreground truncate">{c.name}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(c.createdAt)}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button size="xs" variant="ghost" onClick={() => { setEditingChannel(c); setChannelFormOpen(true) }}>
                        <Pencil className="h-3 w-3" />编辑
                      </Button>
                      <Button size="xs" variant="ghost" onClick={() => { setDelChannel(c); setDelChannelOpen(true) }}>
                        <Trash2 className="h-3 w-3 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-secondary/60 text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="p-3 text-left">渠道名称</th>
                      <th className="p-3 text-left">创建时间</th>
                      <th className="p-3 text-left">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {channels.map((c) => (
                      <tr key={c.id} className="border-t border-border hover:bg-muted/40">
                        <td className="p-3 font-medium">{c.name}</td>
                        <td className="p-3 text-muted-foreground">{formatDateTime(c.createdAt)}</td>
                        <td className="p-3">
                          <div className="flex items-center gap-1">
                            <Button size="xs" variant="ghost" onClick={() => { setEditingChannel(c); setChannelFormOpen(true) }}>
                              <Pencil className="h-3 w-3" />编辑
                            </Button>
                            <Button size="xs" variant="ghost" onClick={() => { setDelChannel(c); setDelChannelOpen(true) }}>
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
        </TabsContent>
      </Tabs>

      <LeadFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editing={editing}
        channels={channels}
        onChanged={loadLeads}
      />
      <ConvertDialog
        open={convertOpen}
        onClose={() => setConvertOpen(false)}
        lead={convertLead}
        guides={guides}
        onChanged={loadLeads}
      />
      <FollowUpsDialog
        open={followUpsOpen}
        onClose={() => setFollowUpsOpen(false)}
        lead={followUpsLead}
      />
      <AlertDialog open={delOpen} onOpenChange={setDelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除线索？</AlertDialogTitle>
            <AlertDialogDescription>
              将删除线索 <span className="font-bold text-foreground">{delLead?.name}</span>，已转化的线索禁止删除。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteLead}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ChannelFormDialog
        open={channelFormOpen}
        onClose={() => setChannelFormOpen(false)}
        editing={editingChannel}
        channels={channels}
        onChanged={loadChannels}
      />
      <AlertDialog open={delChannelOpen} onOpenChange={setDelChannelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除渠道？</AlertDialogTitle>
            <AlertDialogDescription>
              将删除渠道 <span className="font-bold text-foreground">{delChannel?.name}</span>。
              若该渠道有关联线索，将禁止删除。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteChannel}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
