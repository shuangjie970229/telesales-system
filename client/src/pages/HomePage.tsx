import * as React from 'react'
import { Link } from 'react-router-dom'
import {
  ClipboardList,
  FileText,
  Inbox,
  Phone,
  Settings,
  Users,
  TrendingUp,
  Zap,
} from 'lucide-react'
import { ROLE_LABELS, useAuth } from '@/lib/auth'
import type { AccountRole } from '@/lib/auth'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

// 各角色首页快捷入口
const ROLE_SHORTCUTS: Record<AccountRole, { label: string; path: string; icon: string; desc: string }[]> = {
  guide: [
    { label: '导购工作台', path: '/guide', icon: 'ClipboardList', desc: '处理客户报价请求' },
    { label: '报价台', path: '/quotations', icon: 'FileText', desc: '查看历史报价记录' },
  ],
  telesales: [
    { label: '外呼工作台', path: '/calling', icon: 'Phone', desc: '开始外呼客户' },
  ],
  traffic: [
    { label: '线索管理', path: '/leads', icon: 'Inbox', desc: '查看和分配线索' },
  ],
  admin: [
    { label: '客户列表', path: '/customers', icon: 'Users', desc: '管理全部客户信息' },
    { label: '报价台', path: '/quotations', icon: 'FileText', desc: '查看报价记录' },
    { label: '管理中心', path: '/stores', icon: 'Settings', desc: '门店、产品、账号等' },
  ],
}

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  ClipboardList,
  FileText,
  Inbox,
  Phone,
  Settings,
  Users,
}

const ROLE_BADGE_STYLES: Record<AccountRole, string> = {
  guide: 'bg-blue-100 text-blue-700',
  telesales: 'bg-emerald-100 text-emerald-700',
  admin: 'bg-violet-100 text-violet-700',
  traffic: 'bg-orange-100 text-orange-700',
}

export default function HomePage() {
  const { account, role } = useAuth()

  const shortcuts = role ? ROLE_SHORTCUTS[role] : []
  const hour = new Date().getHours()
  const greeting = hour < 6 ? '凌晨好' : hour < 12 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好'

  return (
    <div className="space-y-4 py-2">
      {/* 欢迎卡片 */}
      <Card className="overflow-hidden border-none bg-gradient-to-br from-primary to-primary/80 text-primary-foreground shadow-lg">
        <CardContent className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm opacity-90">{greeting}，</p>
              <h1 className="mt-0.5 text-xl font-bold">{account?.name ?? '用户'}</h1>
              <p className="mt-1 text-xs opacity-80">
                欢迎使用电销客户管理系统
              </p>
            </div>
            {role && (
              <span
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold',
                  ROLE_BADGE_STYLES[role],
                )}
              >
                {ROLE_LABELS[role]}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 基本统计（占位） */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={<TrendingUp className="h-5 w-5" />} label="今日处理" value="-" />
        <StatCard icon={<Zap className="h-5 w-5" />} label="待办事项" value="-" />
        <StatCard icon={<Users className="h-5 w-5" />} label="客户总数" value="-" />
        <StatCard icon={<FileText className="h-5 w-5" />} label="报价总数" value="-" />
      </div>

      {/* 快捷入口 */}
      {shortcuts.length > 0 && (
        <div>
          <h2 className="mb-2 px-1 text-sm font-semibold text-foreground">快捷入口</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {shortcuts.map((item) => {
              const Icon = ICON_MAP[item.icon] || FileText
              return (
                <Link key={item.path} to={item.path}>
                  <Card className="transition-all hover:shadow-md active:scale-[0.98]">
                    <CardContent className="flex items-center gap-3 p-4">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">{item.label}</p>
                        <p className="truncate text-xs text-muted-foreground">{item.desc}</p>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              )
            })}
          </div>
        </div>
      )}

      {/* 提示信息 */}
      <Card>
        <CardContent className="p-4">
          <p className="text-center text-xs text-muted-foreground">
            首页数据统计功能开发中，敬请期待
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: string
}) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-1 p-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
          {icon}
        </div>
        <p className="mt-1 text-xl font-bold text-foreground">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </CardContent>
    </Card>
  )
}
