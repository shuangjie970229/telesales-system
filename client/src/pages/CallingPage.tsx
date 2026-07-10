import * as React from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  CheckCircle2,
  Hash,
  Loader2,
  MapPin,
  Phone,
  PhoneCall,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/lib/auth'
import { customersApi } from '@/lib/services'
import type { CustomerStats, CustomerStatus, DailyStats, ICustomer } from '@/lib/types'
import { CUSTOMER_STATUS_LABELS } from '@/lib/types'
import { cn, formatPercent } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'

const STATUS_OPTIONS: { value: CustomerStatus; label: string }[] = [
  { value: 'connected_interested', label: '已接通-有意向' },
  { value: 'connected_not_interested', label: '已接通-无意向' },
  { value: 'no_answer', label: '未接通' },
  { value: 'invalid_number', label: '空号/停机' },
  { value: 'rejected', label: '拒接' },
]

function KpiCard({
  label,
  value,
  sub,
  icon,
  accent,
}: {
  label: string
  value: React.ReactNode
  sub?: string
  icon: React.ReactNode
  accent?: 'primary' | 'info' | 'warning' | 'success'
}) {
  const accentMap = {
    primary: 'bg-primary/10 text-primary',
    info: 'bg-info/10 text-info',
    warning: 'bg-warning/10 text-warning',
    success: 'bg-success/10 text-success',
  }
  return (
    <Card className="flex items-center gap-3 p-4">
      <div className={cn('flex h-11 w-11 items-center justify-center rounded-2xl', accentMap[accent || 'primary'])}>
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </p>
        <p className="mt-0.5 text-xl font-bold leading-none text-foreground">{value}</p>
        {sub && <p className="mt-1 text-[11px] text-muted-foreground">{sub}</p>}
      </div>
    </Card>
  )
}

function DailyStatsPanel({ telesalesName }: { telesalesName: string }) {
  const [stats, setStats] = React.useState<DailyStats | null>(null)
  const [target, setTarget] = React.useState<number>(50)
  const [targetInput, setTargetInput] = React.useState('50')
  const [loading, setLoading] = React.useState(true)
  const targetKey = `dailyTarget_${telesalesName}`

  const refresh = React.useCallback(async () => {
    if (!telesalesName) return
    try {
      const data = await customersApi.dailyStats()
      setStats(data)
    } catch {
      /* ignored */
    } finally {
      setLoading(false)
    }
  }, [telesalesName])

  React.useEffect(() => {
    const saved = localStorage.getItem(targetKey)
    if (saved) {
      const n = Number(saved)
      if (!Number.isNaN(n) && n > 0) {
        setTarget(n)
        setTargetInput(String(n))
      }
    }
    refresh()
  }, [targetKey, refresh])

  const saveTarget = () => {
    const n = Number(targetInput)
    if (Number.isNaN(n) || n <= 0) {
      toast.error('请输入有效的目标数量')
      return
    }
    setTarget(n)
    localStorage.setItem(targetKey, String(n))
    toast.success('每日目标已更新')
  }

  const todayCalls = stats?.todayCalls || 0
  const todayInterested = stats?.todayInterested || 0
  const interestedRate = todayCalls > 0 ? todayInterested / todayCalls : 0
  const targetProgress = target > 0 ? Math.min(100, (todayCalls / target) * 100) : 0

  return (
    <Card className="overflow-hidden rounded-[32px] p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-bold text-foreground">每日数据面板</h3>
        </div>
        <span className="text-[11px] text-muted-foreground">
          {new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        {loading ? (
          <>
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </>
        ) : (
          <>
            <div className="rounded-2xl bg-secondary/60 p-3">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">今日外呼</p>
              <p className="mt-1 text-2xl font-bold text-foreground">{todayCalls}</p>
              <p className="mt-0.5 text-[10px] text-muted-foreground">通</p>
            </div>
            <div className="rounded-2xl bg-accent/60 p-3">
              <p className="text-[10px] uppercase tracking-wider text-accent-foreground">有意向</p>
              <p className="mt-1 text-2xl font-bold text-accent-foreground">{todayInterested}</p>
              <p className="mt-0.5 text-[10px] text-muted-foreground">个</p>
            </div>
            <div className="rounded-2xl bg-info/10 p-3">
              <p className="text-[10px] uppercase tracking-wider text-info">有意向率</p>
              <p className="mt-1 text-2xl font-bold text-info">
                {formatPercent(interestedRate, 1)}
              </p>
              <p className="mt-0.5 text-[10px] text-muted-foreground">
                {todayInterested}/{todayCalls}
              </p>
            </div>
          </>
        )}
      </div>

      <div className="mt-5 rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex-1">
            <Label className="text-xs text-muted-foreground">每日外呼目标</Label>
            <div className="mt-1.5 flex items-center gap-2">
              <Input
                type="number"
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                className="h-9 w-28"
                min={1}
              />
              <span className="text-xs text-muted-foreground">通</span>
              <Button size="sm" variant="outline" onClick={saveTarget}>
                保存
              </Button>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">完成进度</p>
            <p className="mt-1 text-xl font-bold text-primary">
              {todayCalls}
              <span className="text-sm text-muted-foreground"> / {target}</span>
            </p>
          </div>
        </div>
        <div className="mt-3">
          <Progress value={targetProgress} className="h-2.5" />
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            已完成 {formatPercent(targetProgress / 100, 1)} 的今日目标
          </p>
        </div>
      </div>
    </Card>
  )
}

export default function CallingPage() {
  const { account } = useAuth()
  const telesalesName = account?.name || ''

  const [customer, setCustomer] = React.useState<ICustomer | null>(null)
  const [stats, setStats] = React.useState<CustomerStats | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [submitting, setSubmitting] = React.useState(false)
  const [status, setStatus] = React.useState<CustomerStatus | ''>('')
  const [remark, setRemark] = React.useState('')
  const [direction, setDirection] = React.useState<1 | -1>(1)
  const [allDone, setAllDone] = React.useState(false)

  const loadData = React.useCallback(async () => {
    setLoading(true)
    try {
      const [next, s] = await Promise.all([
        customersApi.nextPending(),
        customersApi.stats(),
      ])
      setCustomer(next)
      setStats(s)
      setStatus('')
      setRemark('')
      setAllDone(!next)
    } catch {
      /* toast 已由 api 层处理 */
    } finally {
      setLoading(false)
    }
  }, [telesalesName])

  React.useEffect(() => {
    loadData()
  }, [loadData])

  React.useEffect(() => {
    const handler = () => {
      if (document.visibilityState === 'visible') {
        loadData()
      }
    }
    document.addEventListener('visibilitychange', handler)
    return () => document.removeEventListener('visibilitychange', handler)
  }, [loadData])

  const handleSubmit = async () => {
    if (!customer || !status) {
      toast.error('请选择沟通结果')
      return
    }
    setSubmitting(true)
    try {
      await customersApi.callResult(customer.id, { status, remark })
      toast.success('已保存沟通结果')
      setDirection(1)
      setStatus('')
      setRemark('')
      const [next, s] = await Promise.all([
        customersApi.nextPending(),
        customersApi.stats(),
      ])
      setCustomer(next)
      setStats(s)
      setAllDone(!next)
    } catch {
      /* ignored */
    } finally {
      setSubmitting(false)
    }
  }

  const total = stats?.total || 0
  const pending = stats?.pending || 0
  const interested = stats?.interested || 0
  const connected = stats?.connected || 0
  const progress = total > 0 ? ((total - pending) / total) * 100 : 0

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-foreground">外呼工作台</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            逐条推进外呼任务，{telesalesName ? `当前电销：${telesalesName}` : ''}
          </p>
        </div>
        <div className="hidden rounded-2xl bg-card px-4 py-2 text-right shadow-sm sm:block">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">第几个</p>
          <p className="text-lg font-bold text-primary">
            {total - pending + 1}
            <span className="text-sm text-muted-foreground"> / {total}</span>
          </p>
        </div>
      </div>

      {/* KPI 卡 */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20" />)
        ) : (
          <>
            <KpiCard
              label="完成进度"
              value={`${total - pending} / ${total}`}
              icon={<Hash className="h-5 w-5" />}
              accent="primary"
            />
            <KpiCard
              label="待沟通"
              value={pending}
              icon={<Phone className="h-5 w-5" />}
              accent="warning"
            />
            <KpiCard
              label="有意向"
              value={interested}
              icon={<Sparkles className="h-5 w-5" />}
              accent="success"
            />
            <KpiCard
              label="已完成"
              value={connected}
              icon={<CheckCircle2 className="h-5 w-5" />}
              accent="info"
            />
          </>
        )}
      </div>

      {/* 进度条 */}
      <Card className="p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-muted-foreground">总体外呼进度</span>
          <span className="font-semibold text-primary">{progress.toFixed(1)}%</span>
        </div>
        <Progress value={progress} className="mt-2 h-2" />
      </Card>

      {/* 客户信息卡片 / 全部完成 */}
      <AnimatePresence mode="wait" custom={direction}>
        {loading ? (
          <motion.div key="loading" exit={{ opacity: 0 }}>
            <Card className="rounded-[48px] p-8">
              <Skeleton className="h-8 w-40" />
              <Skeleton className="mt-4 h-10 w-56" />
              <Skeleton className="mt-4 h-5 w-72" />
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-12" />
                ))}
              </div>
              <Skeleton className="mt-4 h-24" />
              <Skeleton className="mt-4 h-12 w-full" />
            </Card>
          </motion.div>
        ) : allDone ? (
          <motion.div
            key="done"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
          >
            <Card className="flex flex-col items-center justify-center gap-4 rounded-[48px] py-16 text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-success/10 text-success">
                <CheckCircle2 className="h-10 w-10" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-foreground">全部完成</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  当前没有待沟通的客户了，您已完成了所有外呼任务
                </p>
              </div>
              <Button variant="outline" onClick={loadData}>
                刷新数据
              </Button>
            </Card>
          </motion.div>
        ) : customer ? (
          <motion.div
            key={customer.id}
            custom={direction}
            initial={{ opacity: 0, x: direction * 60, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: direction * -60, scale: 0.98 }}
            transition={{ duration: 0.25 }}
          >
            <Card className="relative overflow-hidden rounded-[48px] p-8 shadow-lg">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-info to-primary" />
              <div className="flex flex-col gap-1">
                <span className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                  待沟通客户
                </span>
                <div className="flex flex-wrap items-baseline gap-3">
                  <h2 className="text-3xl font-black text-foreground">{customer.name}</h2>
                  <p className="text-2xl font-mono tracking-wide text-primary">
                    {customer.phone}
                  </p>
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <MapPin className="h-4 w-4" />
                  {customer.address || '暂无地址'}
                </p>
              </div>

              <div className="mt-6">
                <Label className="text-xs font-semibold text-foreground">沟通结果</Label>
                <RadioGroup
                  value={status}
                  onValueChange={(v) => setStatus(v as CustomerStatus)}
                  className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <label
                      key={opt.value}
                      htmlFor={`status-${opt.value}`}
                      className={cn(
                        'flex cursor-pointer items-center gap-2 rounded-2xl border px-3 py-2.5 text-sm transition-all hover:border-primary/50',
                        status === opt.value
                          ? 'border-primary bg-accent text-accent-foreground shadow-sm'
                          : 'border-border bg-card text-foreground',
                      )}
                    >
                      <RadioGroupItem id={`status-${opt.value}`} value={opt.value} />
                      <span className="font-medium">{opt.label}</span>
                    </label>
                  ))}
                </RadioGroup>
              </div>

              <div className="mt-5">
                <Label htmlFor="remark" className="text-xs font-semibold text-foreground">
                  沟通备注
                </Label>
                <Textarea
                  id="remark"
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  placeholder="记录沟通中的关键信息..."
                  className="mt-2 min-h-[88px]"
                />
              </div>

              <div className="mt-5">
                <Button
                  onClick={handleSubmit}
                  disabled={!status || submitting}
                  size="lg"
                  className={cn(
                    'h-12 w-full rounded-2xl text-base transition-all',
                    status && !submitting && 'hover:scale-[1.01] active:scale-[0.99]',
                  )}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      提交中...
                    </>
                  ) : (
                    <>
                      <PhoneCall className="h-4 w-4" />
                      完成并继续
                    </>
                  )}
                </Button>
              </div>
            </Card>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* 每日数据面板 */}
      {telesalesName && <DailyStatsPanel telesalesName={telesalesName} />}

      <div className="flex items-center gap-2 rounded-2xl bg-info/5 px-4 py-3 text-xs text-info">
        <TrendingUp className="h-4 w-4" />
        切换浏览器标签页后回到本页，将自动刷新外呼数据
      </div>
    </div>
  )
}
