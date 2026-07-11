import * as React from 'react'
import {
  BarChart3,
  Database,
  Download,
  FileSpreadsheet,
  Loader2,
  Medal,
  RefreshCw,
  Trash2,
  Upload,
  Users as UsersIcon,
} from 'lucide-react'
import { useDropzone } from 'react-dropzone'
import * as XLSX from 'xlsx'
import { toast } from 'sonner'
import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts'
import { customersApi } from '@/lib/services'
import type {
  ChannelStatItem,
  CustomerStats,
  GuidePerformanceItem,
  ResponseTimeStats,
  StoreChannelStatItem,
} from '@/lib/types'
import { cn, formatCurrency, formatPercent } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Label } from '@/components/ui/label'

const STATUS_COLORS: Record<string, string> = {
  pending: 'hsl(170 10% 60%)',
  connected_interested: 'hsl(152 55% 45%)',
  connected_not_interested: 'hsl(38 65% 55%)',
  no_answer: 'hsl(210 55% 55%)',
  invalid_number: 'hsl(0 60% 60%)',
  rejected: 'hsl(0 60% 50%)',
}

const STATUS_LABELS: Record<string, string> = {
  pending: '未沟通',
  connected_interested: '已接通-有意向',
  connected_not_interested: '已接通-无意向',
  no_answer: '未接通',
  invalid_number: '空号/停机',
  rejected: '拒接',
}

function KpiCard({
  label,
  value,
  sub,
  icon,
  accent = 'primary',
}: {
  label: string
  value: React.ReactNode
  sub?: string
  icon: React.ReactNode
  accent?: 'primary' | 'info' | 'warning' | 'success' | 'destructive'
}) {
  const accentMap = {
    primary: 'bg-primary/10 text-primary',
    info: 'bg-info/10 text-info',
    warning: 'bg-warning/10 text-warning',
    success: 'bg-success/10 text-success',
    destructive: 'bg-destructive/10 text-destructive',
  }
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
        <div className={cn('flex h-8 w-8 items-center justify-center rounded-xl', accentMap[accent])}>
          {icon}
        </div>
      </div>
      <p className="mt-2 text-2xl font-bold text-foreground">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-muted-foreground">{sub}</p>}
    </Card>
  )
}

function SectionCard({ title, icon, children, action }: { title: string; icon: React.ReactNode; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/10 text-primary">{icon}</div>
          <h3 className="text-base font-bold text-foreground">{title}</h3>
        </div>
        {action}
      </div>
      {children}
    </Card>
  )
}

function OverviewDashboard() {
  const [stats, setStats] = React.useState<CustomerStats | null>(null)
  const [responseTime, setResponseTime] = React.useState<ResponseTimeStats | null>(null)
  const [guidePerf, setGuidePerf] = React.useState<GuidePerformanceItem[]>([])
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    Promise.all([
      customersApi.stats(),
      customersApi.responseTimeStats(),
      customersApi.guidePerformance(),
    ])
      .then(([s, r, g]) => {
        setStats(s)
        setResponseTime(r)
        setGuidePerf(g)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <Skeleton className="h-96" />

  const total = stats?.total || 0
  const connected = stats?.connected || 0
  const interested = stats?.interested || 0
  const dealCount = guidePerf.reduce((s, g) => s + g.dealCount, 0)
  const totalDealAmount = guidePerf.reduce((s, g) => s + g.totalDealAmount, 0)
  const guideDealRate = guidePerf.length > 0 ? guidePerf.reduce((s, g) => s + g.dealRate, 0) / guidePerf.length : 0

  const funnelData = [
    { name: '总数', value: total, color: 'hsl(160 100% 36%)' },
    { name: '已沟通', value: connected, color: 'hsl(160 84% 50%)' },
    { name: '有意向', value: interested, color: 'hsl(239 84% 67%)' },
    { name: '已成交', value: dealCount, color: 'hsl(25 95% 53%)' },
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="客户总数" value={total} icon={<UsersIcon className="h-4 w-4" />} accent="primary" />
        <KpiCard label="已沟通" value={connected} icon={<BarChart3 className="h-4 w-4" />} accent="info" />
        <KpiCard label="有意向" value={interested} icon={<BarChart3 className="h-4 w-4" />} accent="success" />
        <KpiCard label="已成交" value={dealCount} icon={<Medal className="h-4 w-4" />} accent="warning" />
      </div>

      <SectionCard title="转化漏斗" icon={<BarChart3 className="h-4 w-4" />}>
        <div className="space-y-2">
          {funnelData.map((d, idx) => {
            const prev = idx === 0 ? d.value : funnelData[idx - 1].value
            const rate = prev > 0 ? (d.value / prev) * 100 : 0
            const widthPercent = total > 0 ? (d.value / total) * 100 : 0
            return (
              <div key={d.name}>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-foreground">{d.name}</span>
                  <span className="text-muted-foreground">
                    {d.value} {idx > 0 && <span className="ml-2 text-xs">转化率 {formatPercent(rate / 100, 1)}</span>}
                  </span>
                </div>
                <div className="mt-1 h-8 w-full rounded-lg bg-secondary/60">
                  <div
                    className="flex h-8 items-center justify-end rounded-lg px-2 text-xs font-bold text-white transition-all"
                    style={{ width: `${Math.max(widthPercent, 5)}%`, background: d.color }}
                  >
                    {d.value}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </SectionCard>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="电销平均响应(分)" value={responseTime?.telesalesAvgMinutes || 0} icon={<RefreshCw className="h-4 w-4" />} accent="info" />
        <KpiCard label="导购平均响应(分)" value={responseTime?.guideAvgMinutes || 0} icon={<RefreshCw className="h-4 w-4" />} accent="info" />
        <KpiCard label="导购成交率" value={formatPercent(guideDealRate, 1)} icon={<Medal className="h-4 w-4" />} accent="success" />
        <KpiCard label="成交总额" value={formatCurrency(totalDealAmount)} icon={<BarChart3 className="h-4 w-4" />} accent="warning" />
      </div>
    </div>
  )
}

function TelesalesStatsSection() {
  const [stats, setStats] = React.useState<CustomerStats | null>(null)
  const [responseTime, setResponseTime] = React.useState<ResponseTimeStats | null>(null)
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    Promise.all([customersApi.stats(), customersApi.responseTimeStats()])
      .then(([s, r]) => {
        setStats(s)
        setResponseTime(r)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <Skeleton className="h-96" />

  const total = stats?.total || 0
  const pending = stats?.pending || 0
  const connected = stats?.connected || 0
  const interested = stats?.interested || 0
  const completionRate = total > 0 ? connected / total : 0

  const statusDist = [
    { name: '未沟通', value: stats?.pending || 0, key: 'pending' },
    { name: '已接通-有意向', value: interested, key: 'connected_interested' },
    { name: '已接通-无意向', value: (connected - interested) || 0, key: 'connected_not_interested' },
    { name: '未接通', value: 0, key: 'no_answer' },
    { name: '空号/停机', value: 0, key: 'invalid_number' },
    { name: '拒接', value: 0, key: 'rejected' },
  ].filter((s) => s.key !== 'pending' && s.key !== 'connected_interested' && s.key !== 'connected_not_interested')

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="外呼总数" value={connected} icon={<BarChart3 className="h-4 w-4" />} accent="primary" />
        <KpiCard label="完成数" value={connected} icon={<BarChart3 className="h-4 w-4" />} accent="info" />
        <KpiCard label="完成率" value={formatPercent(completionRate, 1)} icon={<RefreshCw className="h-4 w-4" />} accent="success" />
        <KpiCard label="有意向数" value={interested} icon={<Medal className="h-4 w-4" />} accent="warning" />
      </div>

      <SectionCard title="沟通状态分布" icon={<BarChart3 className="h-4 w-4" />}>
        <div className="space-y-2">
          {Object.entries(STATUS_LABELS).map(([k, label]) => {
            const value =
              k === 'pending' ? pending :
              k === 'connected_interested' ? interested :
              k === 'connected_not_interested' ? Math.max(0, connected - interested) :
              0
            const max = Math.max(connected, 1)
            return (
              <div key={k} className="flex items-center gap-2 md:gap-3 min-w-0">
                <div className="w-20 shrink-0 truncate text-xs text-muted-foreground md:w-28">{label}</div>
                <div className="h-6 min-w-0 flex-1 overflow-hidden rounded-md bg-secondary/60">
                  <div
                    className="h-6 max-w-full rounded-md transition-all"
                    style={{ width: `${Math.max((value / max) * 100, value > 0 ? 5 : 0)}%`, background: STATUS_COLORS[k] }}
                  />
                </div>
                <div className="w-8 shrink-0 text-right text-sm font-bold text-foreground md:w-10">{value}</div>
              </div>
            )
          })}
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <SectionCard title="完成率" icon={<RefreshCw className="h-4 w-4" />}>
          <div className="flex items-center gap-3">
            <div className="relative h-24 w-24">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 36 36">
                <circle cx="18" cy="18" r="15.9155" fill="none" stroke="hsl(220 14% 96%)" strokeWidth="3" />
                <circle
                  cx="18" cy="18" r="15.9155" fill="none"
                  stroke="hsl(160 100% 36%)" strokeWidth="3"
                  strokeDasharray={`${completionRate * 100} 100`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center text-sm font-bold text-foreground">
                {formatPercent(completionRate, 0)}
              </div>
            </div>
            <div className="text-sm">
              <p className="text-muted-foreground">已完成 {connected} / {total}</p>
              <p className="mt-1 text-xs text-muted-foreground">剩余待沟通 {pending}</p>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="响应时间" icon={<RefreshCw className="h-4 w-4" />}>
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-lg bg-secondary/60 px-3 py-2">
              <span className="text-muted-foreground">电销平均响应</span>
              <span className="font-bold text-foreground">{responseTime?.telesalesAvgMinutes || 0} 分钟</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-secondary/60 px-3 py-2">
              <span className="text-muted-foreground">导购平均响应</span>
              <span className="font-bold text-foreground">{responseTime?.guideAvgMinutes || 0} 分钟</span>
            </div>
          </div>
        </SectionCard>
      </div>

      <SectionCard title="电销人员响应明细" icon={<UsersIcon className="h-4 w-4" />}>
        {responseTime && responseTime.telesalesByPerson.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="p-2 text-left">姓名</th>
                  <th className="p-2 text-left">平均响应(分)</th>
                  <th className="p-2 text-left">处理数</th>
                </tr>
              </thead>
              <tbody>
                {responseTime.telesalesByPerson.map((p) => (
                  <tr key={p.name} className="border-t border-border">
                    <td className="p-2 font-medium">{p.name}</td>
                    <td className="p-2">{p.avgMinutes}</td>
                    <td className="p-2">{p.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="暂无数据" />
        )}
      </SectionCard>
    </div>
  )
}

function GuideStatsSection() {
  const [guides, setGuides] = React.useState<GuidePerformanceItem[]>([])
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    customersApi.guidePerformance()
      .then(setGuides)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <Skeleton className="h-96" />

  const totalAssigned = guides.reduce((s, g) => s + g.customerCount, 0)
  const totalDeal = guides.reduce((s, g) => s + g.dealCount, 0)
  const totalAmount = guides.reduce((s, g) => s + g.totalDealAmount, 0)
  const avgResponse = guides.length > 0 ? guides.reduce((s, g) => s + g.avgResponseMinutes, 0) / guides.length : 0
  const avgDealRate = totalAssigned > 0 ? totalDeal / totalAssigned : 0

  const sorted = [...guides].sort((a, b) => b.totalDealAmount - a.totalDealAmount)
  const top3 = sorted.slice(0, 3)
  const medals = ['🥇', '🥈', '🥉']
  const medalColors = ['bg-warning/20 text-warning', 'bg-muted/40 text-muted-foreground', 'bg-orange-200/40 text-orange-700']

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <KpiCard label="分配总数" value={totalAssigned} icon={<UsersIcon className="h-4 w-4" />} />
        <KpiCard label="已成交" value={totalDeal} icon={<Medal className="h-4 w-4" />} accent="success" />
        <KpiCard label="成交率" value={formatPercent(avgDealRate, 1)} icon={<BarChart3 className="h-4 w-4" />} accent="info" />
        <KpiCard label="成交总额" value={formatCurrency(totalAmount)} icon={<BarChart3 className="h-4 w-4" />} accent="warning" />
        <KpiCard label="平均响应(分)" value={Math.round(avgResponse)} icon={<RefreshCw className="h-4 w-4" />} accent="info" />
      </div>

      <SectionCard title="导购排行榜（前 3 名）" icon={<Medal className="h-4 w-4" />}>
        {top3.length === 0 ? (
          <EmptyState title="暂无排行数据" />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {top3.map((g, idx) => (
              <div key={g.guideName} className={cn('rounded-2xl border p-4', medalColors[idx])}>
                <div className="flex items-center justify-between">
                  <span className="text-2xl">{medals[idx]}</span>
                  <span className="text-xs font-semibold">第 {idx + 1} 名</span>
                </div>
                <p className="mt-2 text-lg font-bold text-foreground">{g.guideName}</p>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-muted-foreground">成交额</p>
                    <p className="font-bold text-foreground">{formatCurrency(g.totalDealAmount)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">成交率</p>
                    <p className="font-bold text-foreground">{formatPercent(g.dealRate, 1)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title="导购绩效卡片" icon={<UsersIcon className="h-4 w-4" />}>
        {guides.length === 0 ? (
          <EmptyState title="暂无导购数据" />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {guides.map((g) => (
              <div key={g.guideName} className="rounded-2xl border border-border p-4">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-foreground">{g.guideName}</p>
                  <span className={cn('rounded-full px-2 py-0.5 text-xs', g.dealRate > 0.3 ? 'bg-success/15 text-success' : 'bg-warning/15 text-warning')}>
                    {formatPercent(g.dealRate, 0)}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <Cell2 label="客户数" value={g.customerCount} />
                  <Cell2 label="响应(分)" value={g.avgResponseMinutes} />
                  <Cell2 label="成交数" value={g.dealCount} />
                  <Cell2 label="成交额" value={formatCurrency(g.totalDealAmount)} />
                  <Cell2 label="成交单价" value={formatCurrency(g.avgDealAmount)} />
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  )
}

function Cell2({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-secondary/60 px-2 py-1.5">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-semibold text-foreground">{value}</p>
    </div>
  )
}

function ChannelStatsSection() {
  const [channels, setChannels] = React.useState<ChannelStatItem[]>([])
  const [byStore, setByStore] = React.useState<StoreChannelStatItem[]>([])
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    Promise.all([customersApi.channelStats(), customersApi.channelStatsByStore()])
      .then(([c, s]) => {
        setChannels(c)
        setByStore(s)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <Skeleton className="h-96" />

  const max = Math.max(...channels.map((c) => c.count), 1)
  const allChannels = Array.from(new Set(byStore.flatMap((s) => s.channels.map((c) => c.source))))

  return (
    <div className="space-y-4">
      <SectionCard title="全局渠道占比" icon={<BarChart3 className="h-4 w-4" />}>
        {channels.length === 0 ? (
          <EmptyState title="暂无渠道数据" />
        ) : (
          <div className="space-y-2">
            {channels.map((c) => (
              <div key={c.source} className="flex items-center gap-2 md:gap-3">
                <div className="w-16 shrink-0 truncate text-xs text-muted-foreground md:w-24" title={c.source}>{c.source || '未知'}</div>
                <div className="h-6 min-w-0 flex-1 rounded-md bg-secondary/60">
                  <div
                    className="h-6 rounded-md bg-primary transition-all"
                    style={{ width: `${Math.max((c.count / max) * 100, 5)}%` }}
                  />
                </div>
                <div className="w-10 shrink-0 text-right text-sm font-bold text-foreground md:w-16">{c.count}</div>
                <div className="w-12 shrink-0 text-right text-xs text-muted-foreground md:w-14">{formatPercent(c.percentage / 100, 1)}</div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title="各门店渠道分布" icon={<Database className="h-4 w-4" />}>
        {byStore.length === 0 ? (
          <EmptyState title="暂无门店渠道数据" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="p-2 text-left">门店</th>
                  {allChannels.map((c) => (
                    <th key={c} className="p-2 text-left">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {byStore.map((s) => (
                  <tr key={s.storeName} className="border-t border-border">
                    <td className="p-2 font-medium">{s.storeName}</td>
                    {allChannels.map((c) => {
                      const found = s.channels.find((x) => x.source === c)
                      return <td key={c} className="p-2">{found?.count || 0}</td>
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  )
}

function DataMaintenanceSection() {
  const [file, setFile] = React.useState<File | null>(null)
  const [rows, setRows] = React.useState<any[]>([])
  const [headers, setHeaders] = React.useState<string[]>([])
  const [mapping, setMapping] = React.useState<{ name: string; phone: string; address: string }>({
    name: '',
    phone: '',
    address: '',
  })
  const [importing, setImporting] = React.useState(false)
  const [resetLoading, setResetLoading] = React.useState(false)
  const [clearLoading, setClearLoading] = React.useState(false)
  const [exportLoading, setExportLoading] = React.useState(false)

  const onDrop = React.useCallback((accepted: File[]) => {
    if (accepted.length === 0) return
    const f = accepted[0]
    setFile(f)
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer)
        const wb = XLSX.read(data, { type: 'array' })
        const sheet = wb.Sheets[wb.SheetNames[0]]
        const json = XLSX.utils.sheet_to_json<any>(sheet, { defval: '' })
        if (json.length === 0) {
          toast.error('文件中没有数据')
          return
        }
        const keys = Object.keys(json[0])
        setHeaders(keys)
        setRows(json)
        // 自动匹配
        const nameKey = keys.find((k) => /姓名|name/i.test(k)) || keys[0]
        const phoneKey = keys.find((k) => /电话|手机|phone|mobile/i.test(k)) || keys[1] || keys[0]
        const addressKey = keys.find((k) => /地址|address/i.test(k)) || keys[2] || keys[0]
        setMapping({ name: nameKey, phone: phoneKey, address: addressKey })
        toast.success(`解析成功，共 ${json.length} 条记录`)
      } catch (err) {
        toast.error('文件解析失败')
      }
    }
    reader.readAsArrayBuffer(f)
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'application/vnd.ms-excel': ['.xls'],
      'text/csv': ['.csv'],
    },
    multiple: false,
  })

  const handleImport = async () => {
    if (rows.length === 0) {
      toast.error('请先上传文件')
      return
    }
    if (!mapping.name || !mapping.phone || !mapping.address) {
      toast.error('请完成字段映射')
      return
    }
    setImporting(true)
    try {
      const customers = rows.map((r) => ({
        name: String(r[mapping.name] || '').trim(),
        phone: String(r[mapping.phone] || '').trim(),
        address: String(r[mapping.address] || '').trim(),
      })).filter((c) => c.name && c.phone)
      if (customers.length === 0) {
        toast.error('没有有效的客户数据')
        setImporting(false)
        return
      }
      await customersApi.import(customers)
      toast.success(`成功导入 ${customers.length} 条客户记录`)
      setFile(null)
      setRows([])
      setHeaders([])
    } catch {
      /* ignored */
    } finally {
      setImporting(false)
    }
  }

  const handleExport = async () => {
    setExportLoading(true)
    try {
      await customersApi.export()
      toast.success('导出成功')
    } catch {
      /* ignored */
    } finally {
      setExportLoading(false)
    }
  }

  const handleReset = async () => {
    setResetLoading(true)
    try {
      await customersApi.resetRecords()
      toast.success('沟通记录已重置')
    } catch {
      /* ignored */
    } finally {
      setResetLoading(false)
    }
  }

  const handleClear = async () => {
    setClearLoading(true)
    try {
      await customersApi.clearAll()
      toast.success('所有客户数据已清空')
    } catch {
      /* ignored */
    } finally {
      setClearLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <SectionCard title="客户名单导入" icon={<Upload className="h-4 w-4" />}>
        <div
          {...getRootProps()}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-8 text-center transition-colors',
            isDragActive ? 'border-primary bg-accent' : 'border-border hover:border-primary/50',
          )}
        >
          <input {...getInputProps} />
          <FileSpreadsheet className="h-8 w-8 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">
            {file ? file.name : '拖拽 Excel/CSV 文件到此处，或点击选择'}
          </p>
          <p className="text-xs text-muted-foreground">支持 .xlsx / .xls / .csv 格式</p>
        </div>

        {rows.length > 0 && (
          <div className="mt-4 space-y-3">
            <div className="rounded-2xl bg-secondary/60 p-3 text-xs">
              共解析到 <span className="font-bold text-foreground">{rows.length}</span> 条记录，字段映射如下：
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <Label className="text-xs">姓名字段</Label>
                <Select value={mapping.name} onValueChange={(v) => setMapping((m) => ({ ...m, name: v }))}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {headers.map((h) => <SelectItem key={h} value={h}>{h}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">电话字段</Label>
                <Select value={mapping.phone} onValueChange={(v) => setMapping((m) => ({ ...m, phone: v }))}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {headers.map((h) => <SelectItem key={h} value={h}>{h}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">地址字段</Label>
                <Select value={mapping.address} onValueChange={(v) => setMapping((m) => ({ ...m, address: v }))}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {headers.map((h) => <SelectItem key={h} value={h}>{h}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-2xl border border-border p-3">
              <p className="mb-2 text-xs font-semibold text-muted-foreground">前 3 条预览</p>
              <div className="space-y-1.5">
                {rows.slice(0, 3).map((r, i) => (
                  <div key={i} className="flex items-center gap-3 rounded-lg bg-secondary/40 px-3 py-1.5 text-xs">
                    <span className="font-bold text-foreground">{r[mapping.name]}</span>
                    <span className="font-mono text-muted-foreground">{r[mapping.phone]}</span>
                    <span className="truncate text-muted-foreground">{r[mapping.address]}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <Button onClick={handleImport} disabled={importing}>
                {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                确认导入 ({rows.length})
              </Button>
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard title="沟通记录导出" icon={<Download className="h-4 w-4" />}>
        <div className="flex items-center justify-between rounded-2xl bg-secondary/60 p-4">
          <div>
            <p className="text-sm font-medium text-foreground">导出已沟通的客户记录</p>
            <p className="mt-0.5 text-xs text-muted-foreground">格式为 Excel (.xlsx)，包含表头加粗和列宽自适应</p>
          </div>
          <Button onClick={handleExport} disabled={exportLoading}>
            {exportLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            导出 Excel
          </Button>
        </div>
      </SectionCard>

      <SectionCard title="数据重置" icon={<Trash2 className="h-4 w-4" />}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-2xl border border-warning/30 bg-warning/5 p-4">
            <p className="text-sm font-semibold text-foreground">清空沟通记录</p>
            <p className="mt-1 text-xs text-muted-foreground">将所有客户状态重置为未沟通，清空备注/通话时间/电销分配</p>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="warning" size="sm" className="mt-3">
                  <RefreshCw className="h-3 w-3" />
                  执行重置
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>确认清空沟通记录？</AlertDialogTitle>
                  <AlertDialogDescription>
                    此操作将清空所有客户的沟通状态、备注、通话时间和电销分配信息，且不可恢复。
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>取消</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleReset}
                    disabled={resetLoading}
                    className="bg-warning text-warning-foreground hover:bg-warning/90"
                  >
                    {resetLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                    确认清空
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
            <p className="text-sm font-semibold text-foreground">清空所有数据</p>
            <p className="mt-1 text-xs text-muted-foreground">删除全部客户记录（不可恢复，请谨慎操作）</p>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" size="sm" className="mt-3">
                  <Trash2 className="h-3 w-3" />
                  清空所有
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>确认清空所有客户数据？</AlertDialogTitle>
                  <AlertDialogDescription>
                    此操作将删除所有客户记录及跟进记录，且不可恢复。请确保已备份重要数据。
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>取消</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleClear}
                    disabled={clearLoading}
                  >
                    {clearLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                    确认清空
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </SectionCard>
    </div>
  )
}

export default function DataManagePage() {
  const [tab, setTab] = React.useState('analysis')

  return (
    <div className="space-y-6 pb-16 md:pb-0">
      <div>
        <h1 className="text-2xl font-black text-foreground">数据管理</h1>
        <p className="mt-1 text-sm text-muted-foreground">数据分析与数据维护</p>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="analysis">数据分析</TabsTrigger>
          <TabsTrigger value="maintenance">数据维护</TabsTrigger>
        </TabsList>

        <TabsContent value="analysis" className="space-y-6">
          <div>
            <h2 className="mb-3 text-lg font-bold text-foreground">全局概览</h2>
            <OverviewDashboard />
          </div>
          <div>
            <h2 className="mb-3 text-lg font-bold text-foreground">外呼效率分析</h2>
            <TelesalesStatsSection />
          </div>
          <div>
            <h2 className="mb-3 text-lg font-bold text-foreground">导购绩效分析</h2>
            <GuideStatsSection />
          </div>
          <div>
            <h2 className="mb-3 text-lg font-bold text-foreground">渠道来源分析</h2>
            <ChannelStatsSection />
          </div>
        </TabsContent>

        <TabsContent value="maintenance">
          <DataMaintenanceSection />
        </TabsContent>
      </Tabs>
    </div>
  )
}
