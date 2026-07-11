import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ROLE_LABELS, useAuth } from '@/lib/auth'
import { achievementsApi } from '@/lib/services'
import type { IAccount } from '@/lib/types'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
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
import { cn, formatCurrency } from '@/lib/utils'
import {
  Phone,
  Building2,
  ChevronRight,
  Lock,
  FileText,
  Info,
  UserCheck,
  Package,
  LogOut,
} from 'lucide-react'
import { motion } from 'framer-motion'

// ============ 类型 ============

interface AchievementStats {
  totalQuotations?: number
  totalDeals?: number
  totalDealAmount?: number
}

interface MenuItem {
  label: string
  icon: React.ComponentType<{ className?: string }>
  onClick: () => void
}

// ============ 主页面 ============

export default function ProfilePage() {
  const { account: rawAccount, role, logout } = useAuth()
  const account = rawAccount as IAccount | null
  const navigate = useNavigate()
  const [stats, setStats] = React.useState<AchievementStats | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [logoutOpen, setLogoutOpen] = React.useState(false)

  React.useEffect(() => {
    achievementsApi
      .stats()
      .then((st) => setStats(st))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const handleLogout = async () => {
    setLogoutOpen(false)
    await logout()
    navigate('/login', { replace: true })
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-muted-foreground">加载中...</p>
      </div>
    )
  }
  if (!account) return null

  const roleLabel = role ? ROLE_LABELS[role] : ''
  const totalQuotations = stats?.totalQuotations ?? account.totalQuotations ?? 0
  const totalDeals = stats?.totalDeals ?? account.totalDeals ?? 0
  const totalDealAmount = stats?.totalDealAmount ?? account.totalDealAmount ?? 0

  // 基础功能项
  const baseMenus: MenuItem[] = [
    {
      label: '修改密码',
      icon: Lock,
      onClick: () => toast.info('修改密码功能开发中'),
    },
    {
      label: '我的报价单',
      icon: FileText,
      onClick: () => navigate('/quotations'),
    },
    {
      label: '关于系统',
      icon: Info,
      onClick: () => toast.info('电销客户管理系统 v1.0'),
    },
  ]

  // 管理员额外功能项
  const adminMenus: MenuItem[] = [
    {
      label: '账号管理',
      icon: UserCheck,
      onClick: () => navigate('/users'),
    },
    {
      label: '门店管理',
      icon: Building2,
      onClick: () => navigate('/stores'),
    },
    {
      label: '产品管理',
      icon: Package,
      onClick: () => navigate('/products'),
    },
  ]

  const menus = role === 'admin' ? [...baseMenus, ...adminMenus] : baseMenus

  return (
    <div className="mx-auto max-w-2xl space-y-4 md:space-y-5">
      {/* === 用户信息卡片 === */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <Card className="overflow-hidden border-none shadow-lg">
          {/* 渐变背景 */}
          <div className="relative bg-gradient-to-br from-primary to-primary/80 px-5 pb-7 pt-8 text-primary-foreground md:px-6 md:pb-8 md:pt-10">
            {/* 装饰光斑 */}
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 80% 15%, rgba(255,255,255,0.35) 0%, transparent 50%), radial-gradient(circle at 15% 85%, rgba(255,255,255,0.15) 0%, transparent 50%)',
              }}
            />
            <div className="relative flex flex-col items-center text-center">
              {/* 头像 */}
              <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-white text-2xl font-bold text-primary shadow-lg md:h-24 md:w-24 md:text-3xl">
                {account.profileImage ? (
                  <img
                    src={account.profileImage}
                    alt={account.name}
                    className="h-full w-full rounded-full object-cover"
                  />
                ) : (
                  account.name.slice(0, 1)
                )}
              </div>
              {/* 姓名 */}
              <h1 className="mt-3 text-xl font-bold tracking-tight md:text-2xl">
                {account.name}
              </h1>
              {/* 角色标签 */}
              {roleLabel && (
                <span className="mt-2 inline-flex items-center rounded-full bg-white/20 px-3 py-0.5 text-xs font-medium backdrop-blur-sm">
                  {roleLabel}
                </span>
              )}
              {/* 手机号 */}
              <p className="mt-3 flex items-center gap-1.5 text-sm opacity-90">
                <Phone className="h-3.5 w-3.5" />
                {account.phone}
              </p>
              {/* 门店名称 */}
              {account.storeName && (
                <p className="mt-1 flex items-center gap-1.5 text-sm opacity-90">
                  <Building2 className="h-3.5 w-3.5" />
                  {account.storeName}
                </p>
              )}
            </div>
          </div>
        </Card>
      </motion.div>

      {/* === 数据统计 === */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.05 }}
      >
        <div className="grid grid-cols-3 gap-3">
          <Card className="p-4 text-center md:p-5">
            <p className="text-2xl font-bold tabular-nums text-foreground md:text-3xl">
              {totalQuotations}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">报价单数</p>
          </Card>
          <Card className="p-4 text-center md:p-5">
            <p className="text-2xl font-bold tabular-nums text-emerald-600 md:text-3xl">
              {totalDeals}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">成交数</p>
          </Card>
          <Card className="flex flex-col items-center justify-center p-4 text-center md:p-5">
            <p className="text-lg font-bold tabular-nums text-primary md:text-2xl">
              {formatCurrency(totalDealAmount)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">成交金额</p>
          </Card>
        </div>
      </motion.div>

      {/* === 功能列表 === */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.1 }}
      >
        <Card className="overflow-hidden">
          {menus.map((item, idx) => {
            const Icon = item.icon
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className={cn(
                  'flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-accent active:bg-accent/80 md:px-5 md:py-4',
                  idx !== menus.length - 1 && 'border-b border-border/60',
                )}
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="flex-1 text-sm font-medium text-foreground">
                  {item.label}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
            )
          })}
        </Card>
      </motion.div>

      {/* === 退出登录 === */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.15 }}
        className="pb-2"
      >
        <Button
          variant="outline"
          className="mx-auto flex w-full items-center justify-center gap-2 border-red-300 text-red-600 hover:bg-red-50 hover:text-red-600"
          onClick={() => setLogoutOpen(true)}
        >
          <LogOut className="h-4 w-4" />
          退出登录
        </Button>
      </motion.div>

      {/* === 退出登录确认对话框 === */}
      <AlertDialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认退出登录？</AlertDialogTitle>
            <AlertDialogDescription>
              退出后需要重新登录才能继续使用系统。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-600/90"
              onClick={handleLogout}
            >
              确认退出
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
