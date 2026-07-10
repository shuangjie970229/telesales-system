import * as React from 'react'
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  MapPin,
  Phone,
  Search,
  Sparkles,
  Users,
  Wand2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { accountsApi, customersApi } from '@/lib/services'
import type { AutoAssignResult, CustomerStats, CustomerStatus, DistinctNames, ICustomer } from '@/lib/types'
import { CUSTOMER_STATUS_LABELS } from '@/lib/types'
import { cn, debounce, formatCurrency, formatDateTime } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { CustomerStatusBadge, FollowUpStatusBadge } from '@/components/ui/status-badge'
import { SourceBadge } from '@/components/ui/source-badge'
import { PersonnelBadge } from '@/components/ui/personnel-badge'
import { PhotoGallery } from '@/components/ui/photo-gallery'
import { Pagination } from '@/components/ui/pagination'
import { EmptyState } from '@/components/ui/empty-state'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { IAccount } from '@/lib/types'
import type { Paginated } from '@/lib/types'

const FILTERS_STORAGE_KEY = 'customer_list_filters'
const FILTERS_TTL = 30 * 60 * 1000 // 30 min

interface CustomerListFilters {
  keyword: string
  addressSearch: string
  status: CustomerStatus[]
  guideName: string[] // 含 __unassigned__ / __assigned__
  telesalesName: string[]
  source: string[]
  callTimeFrom: string
  callTimeTo: string
  statFilter?: string
  page: number
  pageSize: number
  timestamp?: number
}

const DEFAULT_FILTERS: CustomerListFilters = {
  keyword: '',
  addressSearch: '',
  status: [],
  guideName: [],
  telesalesName: [],
  source: [],
  callTimeFrom: '',
  callTimeTo: '',
  page: 1,
  pageSize: 15,
}

function loadFilters(): CustomerListFilters {
  try {
    const raw = sessionStorage.getItem(FILTERS_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_FILTERS }
    const parsed = JSON.parse(raw) as CustomerListFilters
    if (!parsed.timestamp || Date.now() - parsed.timestamp > FILTERS_TTL) {
      sessionStorage.removeItem(FILTERS_STORAGE_KEY)
      return { ...DEFAULT_FILTERS }
    }
    return { ...DEFAULT_FILTERS, ...parsed }
  } catch {
    return { ...DEFAULT_FILTERS }
  }
}

function saveFilters(f: CustomerListFilters) {
  sessionStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify({ ...f, timestamp: Date.now() }))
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

function StatCard({
  label,
  value,
  active,
  onClick,
  color,
}: {
  label: string
  value: number
  active: boolean
  onClick: () => void
  color: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-2xl border bg-card p-4 text-left shadow-sm transition-all hover:shadow-md',
        active ? 'border-primary ring-2 ring-primary/20' : 'border-border',
      )}
    >
      <div className="flex items-center justify-between">
        <p className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</p>
        <div className={cn('h-2 w-2 rounded-full', color)} />
      </div>
      <p className="mt-2 text-2xl font-bold text-foreground">{value}</p>
    </button>
  )
}

export default function CustomerListPage() {
  const [filters, setFilters] = React.useState<CustomerListFilters>(() => loadFilters())
  const [stats, setStats] = React.useState<CustomerStats | null>(null)
  const [data, setData] = React.useState<Paginated<ICustomer> | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [distinct, setDistinct] = React.useState<DistinctNames>({ guideNames: [], telesalesNames: [] })
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const [current, setCurrent] = React.useState<ICustomer | null>(null)
  const [sheetOpen, setSheetOpen] = React.useState(false)
  const [assignOpen, setAssignOpen] = React.useState(false)
  const isMobile = useIsMobile()

  // 批量操作相关（人员列表在 AssignDialog 中使用）
  const [telesalesList, setTelesalesList] = React.useState<IAccount[]>([])
  const [guideList, setGuideList] = React.useState<IAccount[]>([])

  // 加载 distinct 与账号
  React.useEffect(() => {
    customersApi.distinctNames().then(setDistinct).catch(() => {})
    accountsApi.listAll({ keyword: '' }).then((res) => {
      setTelesalesList(res.items.filter((a) => a.role === 'telesales'))
      setGuideList(res.items.filter((a) => a.role === 'guide'))
    })
  }, [])

  const loadData = React.useCallback(async () => {
    setLoading(true)
    try {
      const query: any = {
        page: filters.page,
        pageSize: filters.pageSize,
        keyword: filters.keyword || undefined,
        addressSearch: filters.addressSearch || undefined,
        status: filters.status.length > 0 ? filters.status : undefined,
        guideName: filters.guideName.length > 0 ? filters.guideName : undefined,
        telesalesName: filters.telesalesName.length > 0 ? filters.telesalesName : undefined,
        source: filters.source.length > 0 ? filters.source : undefined,
        callTimeFrom: filters.callTimeFrom || undefined,
        callTimeTo: filters.callTimeTo || undefined,
      }
      const [list, s] = await Promise.all([
        customersApi.list(query),
        customersApi.stats(),
      ])
      setData(list)
      setStats(s)
    } catch {
      /* ignored */
    } finally {
      setLoading(false)
    }
  }, [filters])

  React.useEffect(() => {
    saveFilters(filters)
    loadData()
  }, [filters, loadData])

  // 防抖关键词搜索
  const debouncedKeyword = React.useMemo(
    () => debounce((v: string) => setFilters((f) => ({ ...f, keyword: v, page: 1 })), 300),
    [],
  )
  const debouncedAddress = React.useMemo(
    () => debounce((v: string) => setFilters((f) => ({ ...f, addressSearch: v, page: 1 })), 300),
    [],
  )

  React.useEffect(() => {
    const handler = () => {
      if (document.visibilityState === 'visible') loadData()
    }
    document.addEventListener('visibilitychange', handler)
    return () => document.removeEventListener('visibilitychange', handler)
  }, [loadData])

  const toggleStatus = (s: CustomerStatus) => {
    setFilters((f) => {
      const next = f.status.includes(s) ? f.status.filter((x) => x !== s) : [...f.status, s]
      return { ...f, status: next, page: 1 }
    })
  }

  const toggleSource = (s: string) => {
    setFilters((f) => {
      const next = f.source.includes(s) ? f.source.filter((x) => x !== s) : [...f.source, s]
      return { ...f, source: next, page: 1 }
    })
  }

  const toggleGuideName = (n: string) => {
    setFilters((f) => {
      const next = f.guideName.includes(n) ? f.guideName.filter((x) => x !== n) : [...f.guideName, n]
      return { ...f, guideName: next, page: 1 }
    })
  }

  const toggleTelesalesName = (n: string) => {
    setFilters((f) => {
      const next = f.telesalesName.includes(n)
        ? f.telesalesName.filter((x) => x !== n)
        : [...f.telesalesName, n]
      return { ...f, telesalesName: next, page: 1 }
    })
  }

  const statFilter = (key: string) => {
    setFilters((f) => {
      if (f.statFilter === key) {
        const { statFilter, ...rest } = f
        return { ...rest, status: [], guideName: [], telesalesName: [], page: 1 }
      }
      const next: CustomerListFilters = {
        ...f,
        statFilter: key,
        page: 1,
        status: [],
        guideName: [],
        telesalesName: [],
      }
      if (key === 'pending') next.status = ['pending']
      if (key === 'connected') next.status = ['connected_interested', 'connected_not_interested', 'no_answer', 'invalid_number', 'rejected']
      if (key === 'interested') next.status = ['connected_interested']
      if (key === 'assignedGuide') next.guideName = ['__assigned__']
      if (key === 'assignedTelesales') next.telesalesName = ['__assigned__']
      return next
    })
  }

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectAll = () => {
    if (!data) return
    if (selected.size === data.items.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(data.items.map((c) => c.id)))
    }
  }

  const openProfile = (c: ICustomer) => {
    setCurrent(c)
    setSheetOpen(true)
  }

  const handleBatchSetTelesales = async () => {
    if (selected.size === 0) {
      toast.error('请先选择客户')
      return
    }
    try {
      await customersApi.batchSetSource({ ids: Array.from(selected), source: '电销' })
      toast.success(`已将 ${selected.size} 个客户标记为电销来源`)
      setSelected(new Set())
      loadData()
    } catch {
      /* toast handled by apiFetch */
    }
  }

  const items = data?.items || []
  const allChecked = items.length > 0 && selected.size === items.length

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-foreground">客户列表</h1>
        <p className="mt-1 text-sm text-muted-foreground">查看全部客户，进行筛选、分配与批量操作</p>
      </div>

      {/* 统计卡 */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {loading && !stats ? (
          Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-24" />)
        ) : (
          <>
            <StatCard label="客户总数" value={stats?.total || 0} active={filters.statFilter === 'total'} onClick={() => statFilter('total')} color="bg-primary" />
            <StatCard label="已沟通" value={stats?.connected || 0} active={filters.statFilter === 'connected'} onClick={() => statFilter('connected')} color="bg-info" />
            <StatCard label="待沟通" value={stats?.pending || 0} active={filters.statFilter === 'pending'} onClick={() => statFilter('pending')} color="bg-warning" />
            <StatCard label="有意向" value={stats?.interested || 0} active={filters.statFilter === 'interested'} onClick={() => statFilter('interested')} color="bg-success" />
            <StatCard label="已分配导购" value={stats?.assignedGuide || 0} active={filters.statFilter === 'assignedGuide'} onClick={() => statFilter('assignedGuide')} color="bg-info" />
            <StatCard label="已分配电销" value={stats?.assignedTelesales || 0} active={filters.statFilter === 'assignedTelesales'} onClick={() => statFilter('assignedTelesales')} color="bg-primary" />
          </>
        )}
      </div>

      {/* 搜索栏 */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              defaultValue={filters.keyword}
              onChange={(e) => debouncedKeyword(e.target.value)}
              placeholder="按姓名/电话搜索（300ms 防抖）"
              className="pl-9"
            />
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              defaultValue={filters.addressSearch}
              onChange={(e) => debouncedAddress(e.target.value)}
              placeholder="按地址搜索"
              className="pl-9"
            />
          </div>
        </div>

        {/* 移动端筛选：横向滚动 */}
        <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1 md:hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <FilterDropdown
            label="来源"
            options={[
              ...(distinct.sources || []).map((s) => ({ value: s, label: s })),
            ]}
            selected={filters.source}
            onToggle={toggleSource}
          />
          <FilterDropdown
            label="沟通状态"
            options={(Object.keys(CUSTOMER_STATUS_LABELS) as CustomerStatus[]).map((s) => ({
              value: s,
              label: CUSTOMER_STATUS_LABELS[s],
            }))}
            selected={filters.status}
            onToggle={(v) => toggleStatus(v as CustomerStatus)}
          />
          <FilterDropdown
            label="分配导购"
            options={[
              { value: '__unassigned__', label: '未分配' },
              { value: '__assigned__', label: '已分配' },
              ...distinct.guideNames.map((g) => ({ value: g, label: g })),
            ]}
            selected={filters.guideName}
            onToggle={toggleGuideName}
          />
          <FilterDropdown
            label="分配电销"
            options={[
              { value: '__unassigned__', label: '未分配' },
              { value: '__assigned__', label: '已分配' },
              ...distinct.telesalesNames.map((t) => ({ value: t, label: t })),
            ]}
            selected={filters.telesalesName}
            onToggle={toggleTelesalesName}
          />
          <DateRangeFilter
            from={filters.callTimeFrom}
            to={filters.callTimeTo}
            onFromChange={(v) => setFilters((f) => ({ ...f, callTimeFrom: v, page: 1 }))}
            onToChange={(v) => setFilters((f) => ({ ...f, callTimeTo: v, page: 1 }))}
          />
        </div>
      </Card>

      {/* 批量操作工具栏（桌面端） */}
      {selected.size > 0 && (
        <Card className="hidden border-primary/30 bg-accent/30 p-4 md:block">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              已选 {selected.size} 个客户
            </div>
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => setAssignOpen(true)}>
                <Users className="h-4 w-4" />
                分配客户
              </Button>
              <Button size="sm" variant="outline" onClick={() => handleBatchSetTelesales()}>
                <Phone className="h-4 w-4" />
                批量标记电销
              </Button>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
              <X className="h-4 w-4" />
              取消选择
            </Button>
          </div>
        </Card>
      )}

      {/* 批量操作底栏（移动端） */}
      {selected.size > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 p-3 shadow-lg backdrop-blur md:hidden">
          <div className="mx-auto flex max-w-md items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              已选 {selected.size}
            </span>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={() => setAssignOpen(true)}>
                <Users className="h-4 w-4" />
                分配
              </Button>
              <Button size="sm" variant="outline" onClick={() => handleBatchSetTelesales()}>
                <Phone className="h-4 w-4" />
                电销
              </Button>
              <Button size="icon" variant="ghost" onClick={() => setSelected(new Set())}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 表格 */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState title="暂无客户" description="没有符合筛选条件的客户" />
        ) : isMobile ? (
          /* 移动端：卡片列表，字段纵向堆叠 */
          <div className="divide-y divide-border">
            {/* 全选行 */}
            <div className="flex items-center gap-2 px-3 py-2.5 text-sm text-muted-foreground">
              <Checkbox checked={allChecked} onCheckedChange={toggleSelectAll} />
              <span>{allChecked ? '取消全选' : '全选当前页'}</span>
              <span className="ml-auto tabular-nums">共 {data?.total || 0} 条</span>
            </div>
            {items.map((c) => (
              <div key={c.id} className="p-3">
                {/* 顶部：勾选 + 姓名 + 电话 */}
                <div className="flex items-center gap-2.5">
                  <Checkbox
                    checked={selected.has(c.id)}
                    onCheckedChange={() => toggleSelect(c.id)}
                  />
                  <p className="font-bold text-foreground">{c.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">{c.phone}</p>
                </div>

                {/* 状态 + 来源 */}
                <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-8">
                  <CustomerStatusBadge status={c.status} />
                  <SourceBadge source={c.source} />
                </div>

                {/* 地址 */}
                <p className="mt-2 flex items-center gap-1.5 pl-8 text-xs text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
                  <span className="truncate" title={c.address || ''}>{c.address || '暂无地址'}</span>
                </p>

                {/* 分配人员：导购 / 电销 */}
                <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-8">
                  <PersonnelBadge name={c.assignedTo} role="guide" />
                  <PersonnelBadge name={c.telesalesName} role="telesales" />
                </div>

                {/* 沟通时间 */}
                <p className="mt-2 pl-8 text-xs text-muted-foreground">
                  沟通时间：{c.callTime ? formatDateTime(c.callTime) : '未沟通'}
                </p>

                {/* 操作 */}
                <div className="mt-2.5 pl-8">
                  <Button size="sm" variant="outline" onClick={() => openProfile(c)}>
                    <Eye className="h-4 w-4" />
                    详情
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
                  <th className="p-3 text-left">
                    <Checkbox checked={allChecked} onCheckedChange={toggleSelectAll} />
                  </th>
                  <th className="p-3 text-left">姓名</th>
                  <th className="p-3 text-left">电话</th>
                  <th className="p-3 text-left">地址</th>
                  <th className="p-3 text-left">
                    <FilterDropdown
                      label="来源"
                      options={[
                        ...(distinct.sources || []).map((s) => ({ value: s, label: s })),
                      ]}
                      selected={filters.source}
                      onToggle={toggleSource}
                    />
                  </th>
                  <th className="p-3 text-left">
                    <FilterDropdown
                      label="沟通状态"
                      options={(Object.keys(CUSTOMER_STATUS_LABELS) as CustomerStatus[]).map((s) => ({
                        value: s,
                        label: CUSTOMER_STATUS_LABELS[s],
                      }))}
                      selected={filters.status}
                      onToggle={(v) => toggleStatus(v as CustomerStatus)}
                    />
                  </th>
                  <th className="p-3 text-left">
                    <FilterDropdown
                      label="分配导购"
                      options={[
                        { value: '__unassigned__', label: '未分配' },
                        { value: '__assigned__', label: '已分配' },
                        ...distinct.guideNames.map((g) => ({ value: g, label: g })),
                      ]}
                      selected={filters.guideName}
                      onToggle={toggleGuideName}
                    />
                  </th>
                  <th className="p-3 text-left">
                    <FilterDropdown
                      label="分配电销"
                      options={[
                        { value: '__unassigned__', label: '未分配' },
                        { value: '__assigned__', label: '已分配' },
                        ...distinct.telesalesNames.map((t) => ({ value: t, label: t })),
                      ]}
                      selected={filters.telesalesName}
                      onToggle={toggleTelesalesName}
                    />
                  </th>
                  <th className="p-3 text-left">备注</th>
                  <th className="p-3 text-left">
                    <DateRangeFilter
                      from={filters.callTimeFrom}
                      to={filters.callTimeTo}
                      onFromChange={(v) => setFilters((f) => ({ ...f, callTimeFrom: v, page: 1 }))}
                      onToChange={(v) => setFilters((f) => ({ ...f, callTimeTo: v, page: 1 }))}
                    />
                  </th>
                  <th className="p-3 text-left">操作</th>
                </tr>
              </thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.id} className="border-t border-border hover:bg-muted/40">
                    <td className="p-3">
                      <Checkbox
                        checked={selected.has(c.id)}
                        onCheckedChange={() => toggleSelect(c.id)}
                      />
                    </td>
                    <td className="p-3 font-medium text-foreground">{c.name}</td>
                    <td className="p-3 font-mono text-xs">{c.phone}</td>
                    <td className="p-3 max-w-[180px] truncate text-muted-foreground" title={c.address || ''}>
                      {c.address || '-'}
                    </td>
                    <td className="p-3">
                      <SourceBadge source={c.source} />
                    </td>
                    <td className="p-3">
                      <CustomerStatusBadge status={c.status} />
                    </td>
                    <td className="p-3">
                      <PersonnelBadge name={c.assignedTo} role="guide" />
                    </td>
                    <td className="p-3">
                      <PersonnelBadge name={c.telesalesName} role="telesales" />
                    </td>
                    <td className="p-3 max-w-[160px] truncate text-muted-foreground" title={c.remark || ''}>
                      {c.remark || '-'}
                    </td>
                    <td className="p-3 text-xs text-muted-foreground">{formatDateTime(c.callTime)}</td>
                    <td className="p-3">
                      <Button size="icon" variant="ghost" onClick={() => openProfile(c)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {!loading && data && data.items.length > 0 && (
        isMobile ? (
          /* 移动端：紧凑分页，仅显示 上一页 / x/y / 下一页 */
          <div className="flex items-center justify-center gap-4 pb-16">
            <Button
              variant="outline"
              size="icon"
              disabled={filters.page <= 1}
              onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm tabular-nums text-muted-foreground">
              {filters.page} / {data.totalPages || 1}
            </span>
            <Button
              variant="outline"
              size="icon"
              disabled={filters.page >= (data.totalPages || 1)}
              onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <Pagination
            page={filters.page}
            pageSize={filters.pageSize}
            total={data.total}
            totalPages={data.totalPages}
            onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))}
            onPageSizeChange={(s) => setFilters((f) => ({ ...f, pageSize: s, page: 1 }))}
          />
        )
      )}

      <CustomerProfileSheet
        customer={current}
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
      />

      <AssignDialog
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        ids={Array.from(selected)}
        telesalesList={telesalesList}
        guideList={guideList}
        onAssigned={() => {
          setSelected(new Set())
          loadData()
        }}
      />
    </div>
  )
}

function FilterDropdown({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string
  options: { value: string; label: string }[]
  selected: string[]
  onToggle: (v: string) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-accent">
          {label}
          {selected.length > 0 && (
            <span className="rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">
              {selected.length}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {options.map((opt) => (
          <DropdownMenuCheckboxItem
            key={opt.value}
            checked={selected.includes(opt.value)}
            onCheckedChange={() => onToggle(opt.value)}
          >
            {opt.label}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function DateRangeFilter({
  from,
  to,
  onFromChange,
  onToChange,
}: {
  from: string
  to: string
  onFromChange: (v: string) => void
  onToChange: (v: string) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-accent">
          沟通时间
          {(from || to) && <span className="rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">!</span>}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64 p-3">
        <div className="space-y-2">
          <Label className="text-xs">起始日期</Label>
          <Input type="date" value={from ? from.slice(0, 10) : ''} onChange={(e) => onFromChange(e.target.value ? new Date(e.target.value).toISOString() : '')} />
          <Label className="text-xs">结束日期</Label>
          <Input type="date" value={to ? to.slice(0, 10) : ''} onChange={(e) => onToChange(e.target.value ? new Date(e.target.value).toISOString() : '')} />
          {(from || to) && (
            <Button size="xs" variant="ghost" onClick={() => { onFromChange(''); onToChange('') }}>
              清除
            </Button>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function CustomerProfileSheet({
  customer,
  open,
  onClose,
}: {
  customer: ICustomer | null
  open: boolean
  onClose: () => void
}) {
  const [followUps, setFollowUps] = React.useState<any[]>([])

  React.useEffect(() => {
    if (open && customer) {
      customersApi.followUps(customer.id).then(setFollowUps).catch(() => setFollowUps([]))
    }
  }, [open, customer?.id])

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>客户资料</SheetTitle>
        </SheetHeader>
        {customer && (
          <div className="mt-4 space-y-4 px-1 pb-6">
            <div className="flex items-center gap-3 rounded-2xl bg-secondary/60 p-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground">
                {customer.name.slice(0, 1)}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-lg font-bold text-foreground">{customer.name}</p>
                  <CustomerStatusBadge status={customer.status} />
                </div>
                <p className="font-mono text-sm text-muted-foreground">
                  <Phone className="inline h-3 w-3" /> {customer.phone}
                </p>
              </div>
            </div>

            <Section title="基本信息">
              <Row label="地址" value={customer.address || '-'} />
              <Row label="来源" value={<SourceBadge source={customer.source} />} />
              <Row label="线索提供人" value={customer.leadProviderName || '-'} />
              <Row label="创建时间" value={formatDateTime(customer.createdAt)} />
            </Section>

            <Section title="电销沟通记录">
              <Row label="电销人员" value={<PersonnelBadge name={customer.telesalesName} role="telesales" />} />
              <Row label="沟通状态" value={<CustomerStatusBadge status={customer.status} />} />
              <Row label="沟通时间" value={formatDateTime(customer.callTime)} />
              <Row label="沟通备注" value={customer.remark || '-'} />
            </Section>

            <Section title="导购跟进记录">
              <Row label="分配导购" value={<PersonnelBadge name={customer.assignedTo} role="guide" />} />
              <Row label="跟进状态" value={<FollowUpStatusBadge status={customer.followUpStatus} />} />
              {customer.followUpStatus === 'deal' && (
                <Row label="成交金额" value={formatCurrency(customer.dealAmount)} />
              )}
              {customer.followUpStatus === 'lost' && (
                <Row label="流失原因" value={customer.lostReason || '-'} />
              )}
              <Row label="导购备注" value={customer.followUpRemark || '-'} />
            </Section>

            <Section title="跟进时间线">
              {followUps.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">暂无跟进记录</p>
              ) : (
                <div className="space-y-3">
                  {followUps.map((f, idx) => {
                    const photos = Array.isArray(f.attachments)
                      ? f.attachments
                          .map((att: any) => ({
                            name: att.name,
                            url: att.url || att.file_path || att.bucket_id,
                          }))
                          .filter((p: any) => !!p.url)
                      : []
                    return (
                      <div key={f.id} className="flex gap-2">
                        <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" />
                        <div className="flex-1">
                          <p className="text-[11px] text-muted-foreground">{formatDateTime(f.createdAt)}</p>
                          <p className={cn('mt-0.5 rounded-lg px-2 py-1 text-sm', idx === followUps.length - 1 ? 'bg-accent text-accent-foreground' : 'bg-secondary text-foreground')}>
                            {f.content}
                          </p>
                          {photos.length > 0 && (
                            <div className="mt-2">
                              <PhotoGallery photos={photos} size={64} />
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </Section>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border p-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">{title}</p>
      <div className="space-y-2">{children}</div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium text-foreground">{value}</span>
    </div>
  )
}

// ============ 分配 Dialog ============

type AssignMode = 'manual' | 'auto' | 'average' | 'performance' | 'cancel'

const ASSIGN_MODE_TABS: { value: AssignMode; label: string; icon: React.ReactNode; desc: string }[] = [
  { value: 'manual', label: '手动分配', icon: <Users className="h-3.5 w-3.5" />, desc: '为选中的客户指定导购或电销人员' },
  { value: 'auto', label: '智能分配', icon: <Wand2 className="h-3.5 w-3.5" />, desc: '按客户所在区县匹配对应门店的导购' },
  { value: 'average', label: '平均分配', icon: <Users className="h-3.5 w-3.5" />, desc: '将客户平均分配给所有导购' },
  { value: 'performance', label: '业绩分配', icon: <Sparkles className="h-3.5 w-3.5" />, desc: '按导购成交业绩加权分配' },
  { value: 'cancel', label: '取消分配', icon: <X className="h-3.5 w-3.5" />, desc: '清空选中客户的导购分配' },
]

function AssignResultView({ result }: { result: AutoAssignResult }) {
  return (
    <div className="space-y-4 text-sm">
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-secondary/60 p-3 text-center">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">总处理</p>
          <p className="mt-1 text-xl font-bold text-foreground">{result.totalProcessed}</p>
        </div>
        <div className="rounded-xl bg-secondary/60 p-3 text-center">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">已过滤</p>
          <p className="mt-1 text-xl font-bold text-foreground">{result.filtered}</p>
        </div>
        <div className="rounded-xl bg-secondary/60 p-3 text-center">
          <p className="text-[11px] uppercase tracking-wider text-muted-foreground">未识别</p>
          <p className="mt-1 text-xl font-bold text-destructive">{result.unrecognized.length}</p>
        </div>
      </div>
      <div>
        <p className="mb-2 font-semibold">已分配列表</p>
        {result.assigned.length === 0 ? (
          <p className="text-muted-foreground">无</p>
        ) : (
          <div className="space-y-1.5">
            {result.assigned.map((a, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-lg bg-secondary/60 px-3 py-2"
              >
                <span className="font-medium">{a.guideName}</span>
                <span className="text-muted-foreground">{a.storeName}</span>
                <span className="font-bold text-primary">{a.count} 个</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div>
        <p className="mb-2 font-semibold">未识别区域客户</p>
        {result.unrecognized.length === 0 ? (
          <p className="text-muted-foreground">无</p>
        ) : (
          <div className="max-h-40 space-y-1.5 overflow-y-auto">
            {result.unrecognized.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between rounded-lg bg-destructive/5 px-3 py-2"
              >
                <span className="font-medium">{u.name}</span>
                <span className="text-xs text-muted-foreground">{u.address}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function AssignDialog({
  open,
  onClose,
  ids,
  telesalesList,
  guideList,
  onAssigned,
}: {
  open: boolean
  onClose: () => void
  ids: string[]
  telesalesList: IAccount[]
  guideList: IAccount[]
  onAssigned: () => void
}) {
  const [mode, setMode] = React.useState<AssignMode>('manual')
  const [manualRole, setManualRole] = React.useState<'guide' | 'telesales'>('guide')
  const [manualName, setManualName] = React.useState('')
  const [batchCount, setBatchCount] = React.useState('')
  const [cancelTarget, setCancelTarget] = React.useState<'guide' | 'telesales' | 'both'>('both')
  const [loading, setLoading] = React.useState(false)
  const [result, setResult] = React.useState<AutoAssignResult | null>(null)
  const [done, setDone] = React.useState(false)

  // 打开时重置
  React.useEffect(() => {
    if (open) {
      setMode('manual')
      setManualRole('guide')
      setManualName('')
      setBatchCount('')
      setCancelTarget('both')
      setResult(null)
      setDone(false)
    }
  }, [open])

  const list = manualRole === 'guide' ? guideList : telesalesList

  const handleSubmit = async () => {
    if (ids.length === 0) {
      toast.error('请先选择客户')
      return
    }
    setLoading(true)
    setResult(null)
    setDone(false)
    try {
      if (mode === 'manual') {
        if (!manualName) {
          toast.error(manualRole === 'guide' ? '请选择导购员' : '请选择电销人员')
          setLoading(false)
          return
        }
        const count = batchCount ? Number(batchCount) : undefined
        if (manualRole === 'guide') {
          await customersApi.batchAssignGuide({ ids, guideName: manualName, batchCount: count })
        } else {
          await customersApi.batchAssignTelesales({ ids, telesalesName: manualName, batchCount: count })
        }
        toast.success(`已${manualRole === 'guide' ? '分配导购' : '分配电销'}：${manualName}`)
        setDone(true)
        onAssigned()
      } else if (mode === 'auto') {
        const r = await customersApi.autoAssign(ids)
        setResult(r)
        toast.success('智能分配完成')
        onAssigned()
      } else if (mode === 'average') {
        const r = await customersApi.averageAssign(ids)
        setResult(r)
        toast.success('平均分配完成')
        onAssigned()
      } else if (mode === 'performance') {
        const r = await customersApi.performanceAssign(ids)
        setResult(r)
        toast.success('业绩分配完成')
        onAssigned()
      } else if (mode === 'cancel') {
        const tasks: Promise<any>[] = []
        if (cancelTarget === 'guide' || cancelTarget === 'both') {
          tasks.push(...ids.map((id) => customersApi.assignGuide(id, '').catch(() => {})))
        }
        if (cancelTarget === 'telesales' || cancelTarget === 'both') {
          tasks.push(...ids.map((id) => customersApi.assignTelesales(id, '').catch(() => {})))
        }
        await Promise.all(tasks)
        const label = cancelTarget === 'both' ? '导购和电销' : cancelTarget === 'guide' ? '导购' : '电销'
        toast.success(`已取消${label}分配`)
        setDone(true)
        onAssigned()
      }
    } catch {
      /* ignored */
    } finally {
      setLoading(false)
    }
  }

  const currentTab = ASSIGN_MODE_TABS.find((t) => t.value === mode)!

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            分配客户
          </DialogTitle>
        </DialogHeader>

        {/* 已选数量提示 */}
        <div className="flex items-center gap-2 rounded-xl bg-accent/40 px-3 py-2 text-sm">
          <CheckCircle2 className="h-4 w-4 text-primary" />
          <span>
            已选择 <span className="font-bold text-primary">{ids.length}</span> 个客户
          </span>
        </div>

        {/* 分配方式 Tabs */}
        <Tabs value={mode} onValueChange={(v) => { setMode(v as AssignMode); setResult(null); setDone(false) }}>
          <TabsList className="grid w-full grid-cols-5">
            {ASSIGN_MODE_TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value} className="flex items-center gap-1 text-xs">
                {t.icon}
                <span className="hidden sm:inline">{t.label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="rounded-2xl border border-border p-4">
          <div className="mb-3 flex items-center gap-2">
            <span className="text-base">{currentTab.icon}</span>
            <p className="text-sm font-semibold text-foreground">{currentTab.label}</p>
          </div>
          <p className="mb-4 text-xs text-muted-foreground">{currentTab.desc}</p>

          {mode === 'manual' && (
            <div className="space-y-3">
              {/* 角色切换 */}
              <div className="inline-flex rounded-lg border border-border p-0.5">
                <button
                  type="button"
                  onClick={() => { setManualRole('guide'); setManualName('') }}
                  className={cn(
                    'rounded-md px-3 py-1 text-xs font-medium transition-colors',
                    manualRole === 'guide' ? 'bg-teal-500 text-white' : 'text-muted-foreground hover:bg-accent',
                  )}
                >
                  导购
                </button>
                <button
                  type="button"
                  onClick={() => { setManualRole('telesales'); setManualName('') }}
                  className={cn(
                    'rounded-md px-3 py-1 text-xs font-medium transition-colors',
                    manualRole === 'telesales' ? 'bg-indigo-500 text-white' : 'text-muted-foreground hover:bg-accent',
                  )}
                >
                  电销
                </button>
              </div>

              <div>
                <Label className="text-xs">
                  选择{manualRole === 'guide' ? '导购员' : '电销人员'} <span className="text-destructive">*</span>
                </Label>
                <Select value={manualName} onValueChange={setManualName}>
                  <SelectTrigger className="mt-1.5">
                    <SelectValue placeholder={`请选择${manualRole === 'guide' ? '导购员' : '电销人员'}`} />
                  </SelectTrigger>
                  <SelectContent>
                    {list.map((p) => (
                      <SelectItem key={p.id} value={p.name}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {list.length === 0 && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    暂无可用{manualRole === 'guide' ? '导购员' : '电销人员'}，请先在账号管理中创建
                  </p>
                )}
              </div>

              <div>
                <Label className="text-xs">分配数量（可选）</Label>
                <Input
                  type="number"
                  value={batchCount}
                  onChange={(e) => setBatchCount(e.target.value)}
                  placeholder="留空则分配全部选中客户"
                  className="mt-1.5"
                  min={1}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  设置后仅分配前 N 个客户，适用于将一批客户分给多个人员的场景
                </p>
              </div>
            </div>
          )}

          {mode === 'cancel' && (
            <div className="space-y-3">
              <div className="rounded-xl bg-destructive/5 p-3 text-sm text-destructive">
                将清空 {ids.length} 个客户的分配信息，此操作不可撤销。
              </div>
              <div>
                <Label className="text-xs">取消范围</Label>
                <div className="mt-2 flex gap-2">
                  {([
                    { value: 'both', label: '导购+电销' },
                    { value: 'guide', label: '仅导购' },
                    { value: 'telesales', label: '仅电销' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setCancelTarget(opt.value)}
                      className={cn(
                        'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                        cancelTarget === opt.value
                          ? 'border-destructive bg-destructive text-destructive-foreground'
                          : 'border-border text-muted-foreground hover:bg-accent',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {(mode === 'auto' || mode === 'average' || mode === 'performance') && !result && (
            <div className="rounded-xl bg-secondary/60 p-3 text-xs text-muted-foreground">
              点击下方按钮执行分配，分配结果将在本窗口内展示。
            </div>
          )}

          {/* 结果展示 */}
          {result && <div className="mt-3 border-t border-border pt-3"><AssignResultView result={result} /></div>}
          {done && !result && (
            <div className="mt-3 rounded-xl bg-success/10 p-3 text-sm text-success">
              操作完成
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            关闭
          </Button>
          <Button onClick={handleSubmit} disabled={loading || ids.length === 0}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'cancel' ? '确认取消分配' : '执行分配'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
