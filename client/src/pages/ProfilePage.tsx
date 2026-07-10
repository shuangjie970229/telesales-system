import * as React from 'react'
import { useAuth } from '@/lib/auth'
import { achievementsApi } from '@/lib/services'
import type { IAchievement, IAccount } from '@/lib/types'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { cn, formatCurrency } from '@/lib/utils'
import {
  Crown,
  Award,
  Flame,
  Target,
  TrendingUp,
  FileText,
  Zap,
  Rocket,
  Diamond,
  Lock,
  Star,
  Trophy,
  Phone,
  Building2,
  Calendar,
  ChevronRight,
  Sparkles,
} from 'lucide-react'
import { motion } from 'framer-motion'

// ============ 常量 ============

const ACHIEVEMENT_ICONS: Record<string, React.ReactNode> = {
  FileText: <FileText className="h-5 w-5" />,
  TrendingUp: <TrendingUp className="h-5 w-5" />,
  Award: <Award className="h-5 w-5" />,
  Target: <Target className="h-5 w-5" />,
  Flame: <Flame className="h-5 w-5" />,
  Crown: <Crown className="h-5 w-5" />,
  Diamond: <Diamond className="h-5 w-5" />,
  Zap: <Zap className="h-5 w-5" />,
  Rocket: <Rocket className="h-5 w-5" />,
}

const TIER_STYLES: Record<string, { gradient: string; ring: string; text: string; label: string; bg: string }> = {
  bronze: { gradient: 'from-amber-700 to-amber-900', ring: 'ring-amber-600/30', text: 'text-amber-600', label: '青铜', bg: 'bg-amber-50 dark:bg-amber-950/20' },
  silver: { gradient: 'from-slate-400 to-slate-600', ring: 'ring-slate-400/30', text: 'text-slate-500', label: '白银', bg: 'bg-slate-50 dark:bg-slate-900/20' },
  gold: { gradient: 'from-amber-400 to-amber-600', ring: 'ring-amber-400/40', text: 'text-amber-600', label: '黄金', bg: 'bg-amber-50 dark:bg-amber-950/20' },
  platinum: { gradient: 'from-cyan-300 to-blue-500', ring: 'ring-cyan-400/40', text: 'text-cyan-600', label: '铂金', bg: 'bg-cyan-50 dark:bg-cyan-950/20' },
}

const TIER_ORDER = ['platinum', 'gold', 'silver', 'bronze']

const ROLE_LABELS: Record<string, string> = { admin: '管理员', guide: '导购', telesales: '电销', traffic: '流量' }
const ROLE_COLORS: Record<string, string> = {
  admin: 'bg-violet-100 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300',
  guide: 'bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300',
  telesales: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  traffic: 'bg-orange-100 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300',
}

interface AchievementStats {
  totalQuotations?: number
  totalDeals?: number
  totalDealAmount?: number
  points?: number
  ranking?: number
  totalAccounts?: number
  unlockedCount?: number
  totalAchievements?: number
}

// ============ 六边形雷达图 ============

function HexRadar({ values, size = 180 }: { values: { label: string; value: number; max: number }[]; size?: number }) {
  const center = size / 2
  const radius = size / 2 - 32
  const sides = values.length

  // 计算多边形顶点
  const getPoint = (index: number, r: number) => {
    const angle = (Math.PI * 2 * index) / sides - Math.PI / 2
    return { x: center + r * Math.cos(angle), y: center + r * Math.sin(angle) }
  }

  // 背景网格（3层）
  const gridLevels = [0.33, 0.66, 1.0]
  const gridPolygons = gridLevels.map((level) =>
    values.map((_, i) => { const p = getPoint(i, radius * level); return `${p.x},${p.y}` }).join(' '),
  )

  // 数据多边形
  const dataPolygon = values
    .map((v, i) => { const p = getPoint(i, radius * (Math.min(v.value / v.max, 1))); return `${p.x},${p.y}` })
    .join(' ')

  return (
    <svg width={size} height={size} className="overflow-visible">
      {/* 网格 */}
      {gridPolygons.map((pts, i) => (
        <polygon key={i} points={pts} fill="none" stroke="currentColor" strokeWidth="0.5" className="text-border/50" />
      ))}
      {/* 轴线 */}
      {values.map((_, i) => {
        const p = getPoint(i, radius)
        return <line key={i} x1={center} y1={center} x2={p.x} y2={p.y} stroke="currentColor" strokeWidth="0.5" className="text-border/30" />
      })}
      {/* 数据区域 */}
      <polygon points={dataPolygon} fill="rgba(0,153,153,0.12)" stroke="#009999" strokeWidth="1.5" />
      {/* 数据点 */}
      {values.map((v, i) => {
        const p = getPoint(i, radius * Math.min(v.value / v.max, 1))
        return <circle key={i} cx={p.x} cy={p.y} r="3" fill="#009999" stroke="white" strokeWidth="1.5" />
      })}
      {/* 标签 */}
      {values.map((v, i) => {
        const p = getPoint(i, radius + 18)
        return (
          <text key={i} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="middle"
            className="fill-muted-foreground text-[10px] font-medium">
            {v.label}
          </text>
        )
      })}
    </svg>
  )
}

// ============ 主页面 ============

export default function ProfilePage() {
  const { account: rawAccount } = useAuth()
  const account = rawAccount as IAccount | null
  const [achievements, setAchievements] = React.useState<IAchievement[]>([])
  const [stats, setStats] = React.useState<AchievementStats | null>(null)
  const [loading, setLoading] = React.useState(true)

  React.useEffect(() => {
    Promise.all([achievementsApi.list(), achievementsApi.stats()])
      .then(([ach, st]) => { setAchievements(ach || []); setStats(st) })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return <div className="flex min-h-[60vh] items-center justify-center"><p className="text-muted-foreground">加载中...</p></div>
  }
  if (!account) return null

  const unlockedCount = achievements.filter((a) => a.unlocked).length
  const totalCount = achievements.length
  const points = stats?.points ?? account.points ?? 0
  const ranking = stats?.ranking
  const roleLabel = ROLE_LABELS[account.role] || ''
  const roleColor = ROLE_COLORS[account.role] || ''

  const sortedAchievements = [...achievements].sort((a, b) => {
    const ai = TIER_ORDER.indexOf(a.tier); const bi = TIER_ORDER.indexOf(b.tier)
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi)
  })

  // 雷达图数据
  const radarValues = [
    { label: '报价', value: stats?.totalQuotations ?? 0, max: Math.max(20, stats?.totalQuotations ?? 0) },
    { label: '成交', value: stats?.totalDeals ?? 0, max: Math.max(10, stats?.totalDeals ?? 0) },
    { label: '成就', value: unlockedCount, max: Math.max(9, totalCount) },
    { label: '积分', value: points, max: Math.max(500, points) },
    { label: '额(万)', value: Math.round((stats?.totalDealAmount ?? 0) / 10000), max: Math.max(50, Math.round((stats?.totalDealAmount ?? 0) / 10000)) },
    { label: '排名', value: ranking ? Math.max(1, (stats?.totalAccounts ?? 1) - ranking + 1) : 0, max: stats?.totalAccounts ?? 1 },
  ]

  return (
    <div className="mx-auto max-w-5xl space-y-4 md:space-y-6">
      {/* === 个人信息卡片 === */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <Card className="overflow-hidden border-border/40 shadow-sm">
          {/* 渐变头部 */}
          <div className="relative h-28 bg-gradient-to-br from-stone-800 via-stone-700 to-stone-600 md:h-32">
            <div className="absolute inset-0 opacity-30" style={{
              backgroundImage: 'radial-gradient(circle at 30% 50%, rgba(255,255,255,0.15) 0%, transparent 60%), radial-gradient(circle at 80% 20%, rgba(0,153,153,0.15) 0%, transparent 50%)',
            }} />
            <div className="absolute right-4 top-4">
              <Badge className={cn('border-0 text-xs font-medium', roleColor)}>{roleLabel}</Badge>
            </div>
          </div>
          {/* 信息区 */}
          <div className="relative -mt-12 px-5 pb-5 md:px-6 md:pb-6">
            <div className="flex items-end gap-4">
              {/* 头像 */}
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 border-card bg-gradient-to-br from-stone-100 to-stone-200 text-2xl font-bold text-stone-600 shadow-lg dark:from-stone-800 dark:to-stone-700 dark:text-stone-300">
                {account.profileImage ? (
                  <img src={account.profileImage} alt={account.name} className="h-full w-full object-cover" />
                ) : (
                  account.name.slice(0, 1)
                )}
              </div>
              <div className="flex-1 pb-1">
                <h1 className="text-xl font-bold tracking-tight md:text-2xl">{account.name}</h1>
                <p className="mt-0.5 text-sm text-muted-foreground">{account.title || '暂无职称'}</p>
              </div>
            </div>
            {/* 信息行 */}
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" />{account.phone}</span>
              {account.storeName && <span className="flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5" />{account.storeName}</span>}
              {account.createdAt && <span className="flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5" />加入于 {new Date(account.createdAt).toLocaleDateString('zh-CN')}</span>}
            </div>
            {account.bio && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{account.bio}</p>}
          </div>
        </Card>
      </motion.div>

      {/* === 积分 & 排名 横幅 === */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.05 }}>
        <div className="grid grid-cols-3 gap-3 md:gap-4">
          <Card className="relative overflow-hidden border-border/40 p-4 md:p-5">
            <div className="absolute right-0 top-0 h-20 w-20 rounded-full bg-amber-500/5 blur-2xl" />
            <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground md:text-[11px]">积分</p>
            <p className="mt-1 bg-gradient-to-r from-amber-500 to-amber-600 bg-clip-text text-2xl font-bold tabular-nums text-transparent md:text-3xl">{points}</p>
          </Card>
          <Card className="relative overflow-hidden border-border/40 p-4 md:p-5">
            <div className="absolute right-0 top-0 h-20 w-20 rounded-full bg-blue-500/5 blur-2xl" />
            <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground md:text-[11px]">排名</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-blue-600 md:text-3xl">
              {ranking ? `#${ranking}` : '—'}
              <span className="ml-1 text-xs font-normal text-muted-foreground">/ {stats?.totalAccounts ?? '—'}</span>
            </p>
          </Card>
          <Card className="relative overflow-hidden border-border/40 p-4 md:p-5">
            <div className="absolute right-0 top-0 h-20 w-20 rounded-full bg-emerald-500/5 blur-2xl" />
            <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground md:text-[11px]">成就</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 md:text-3xl">
              {unlockedCount}<span className="text-sm font-normal text-muted-foreground">/{totalCount}</span>
            </p>
          </Card>
        </div>
      </motion.div>

      {/* === 雷达图 + 统计 === */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.1 }}>
        <div className="grid gap-3 md:grid-cols-[auto_1fr] md:gap-4">
          {/* 雷达图 */}
          <Card className="flex flex-col items-center justify-center border-border/40 p-5 md:p-6">
            <div className="mb-3 flex items-center gap-2 self-start">
              <Sparkles className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold">能力雷达</h3>
            </div>
            <HexRadar values={radarValues} size={180} />
          </Card>

          {/* 统计卡片 */}
          <Card className="border-border/40 p-5 md:p-6">
            <div className="mb-4 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold">业绩数据</h3>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-2">
              <div className="rounded-xl bg-muted/40 p-3 md:p-4">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">总报价数</p>
                <p className="mt-1 text-xl font-bold tabular-nums md:text-2xl">{stats?.totalQuotations ?? account.totalQuotations ?? 0}</p>
              </div>
              <div className="rounded-xl bg-muted/40 p-3 md:p-4">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">总成交数</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-emerald-600 md:text-2xl">{stats?.totalDeals ?? account.totalDeals ?? 0}</p>
              </div>
              <div className="rounded-xl bg-muted/40 p-3 md:p-4">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">总成交额</p>
                <p className="mt-1 text-xl font-bold tabular-nums md:text-2xl">{formatCurrency(stats?.totalDealAmount ?? account.totalDealAmount ?? 0)}</p>
              </div>
              <div className="rounded-xl bg-muted/40 p-3 md:p-4">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">成交率</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-blue-600 md:text-2xl">
                  {(stats?.totalQuotations ?? 0) > 0
                    ? Math.round(((stats?.totalDeals ?? 0) / (stats?.totalQuotations ?? 1)) * 100)
                    : 0}%
                </p>
              </div>
            </div>
          </Card>
        </div>
      </motion.div>

      {/* === 成就墙 === */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.15 }}>
        <div className="mb-3 flex items-center justify-between md:mb-4">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-500" />
            <h2 className="text-base font-bold md:text-lg">成就墙</h2>
            <Badge variant="secondary" className="text-[10px]">{unlockedCount}/{totalCount}</Badge>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sortedAchievements.map((ach, idx) => {
            const tier = TIER_STYLES[ach.tier] || TIER_STYLES.bronze
            const isUnlocked = ach.unlocked
            const progress = ach.target > 0 ? Math.min(100, (ach.progress / ach.target) * 100) : 0
            return (
              <motion.div key={ach.code} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.04 }}>
                <Card className={cn(
                  'group relative overflow-hidden border p-4 transition-all duration-300 hover:shadow-md md:p-5',
                  isUnlocked ? cn('border-transparent bg-gradient-to-br text-white', tier.gradient) : cn('border-border/40 bg-card', tier.bg),
                )}>
                  {/* 右上角解锁标记 */}
                  {isUnlocked && (
                    <div className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm">
                      <Star className="h-3.5 w-3.5 fill-white text-white" />
                    </div>
                  )}
                  {/* 图标 */}
                  <div className={cn(
                    'mb-3 flex h-10 w-10 items-center justify-center rounded-xl transition-transform group-hover:scale-110',
                    isUnlocked ? 'bg-white/20' : 'bg-muted',
                  )}>
                    <span className={isUnlocked ? 'text-white' : 'text-muted-foreground'}>
                      {ACHIEVEMENT_ICONS[ach.icon] || <Award className="h-5 w-5" />}
                    </span>
                  </div>
                  {/* 标题 */}
                  <h3 className={cn('text-sm font-semibold', isUnlocked ? 'text-white' : 'text-foreground')}>{ach.name}</h3>
                  <p className={cn('mt-1 text-xs leading-relaxed', isUnlocked ? 'text-white/80' : 'text-muted-foreground')}>{ach.description}</p>
                  {/* 进度条 / 等级 */}
                  {!isUnlocked && ach.target > 1 && (
                    <div className="mt-3">
                      <div className="mb-1 flex items-center justify-between text-[10px] text-muted-foreground">
                        <span className="tabular-nums">{ach.progress}/{ach.target}</span>
                        <span className="tabular-nums">{Math.round(progress)}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-amber-600 transition-all duration-500" style={{ width: `${progress}%` }} />
                      </div>
                    </div>
                  )}
                  {isUnlocked ? (
                    <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-medium text-white">
                      <Crown className="h-3 w-3" />{tier.label}级
                    </div>
                  ) : (
                    <div className="mt-3 flex items-center gap-1 text-[10px] text-muted-foreground">
                      <Lock className="h-3 w-3" />未解锁 · 需达到 {ach.target}
                    </div>
                  )}
                </Card>
              </motion.div>
            )
          })}
        </div>
      </motion.div>
    </div>
  )
}
