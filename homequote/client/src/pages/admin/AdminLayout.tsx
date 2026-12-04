import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  Building2,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  ScrollText,
  Settings,
  Ticket,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { Button } from '@/components/ui'

interface AdminNavItem {
  to: string
  label: string
  icon: typeof LayoutDashboard
  end?: boolean
}

const NAV: Array<{ group: string; items: AdminNavItem[] }> = [
  {
    group: '运营概览',
    items: [{ to: '/admin', label: '仪表盘', icon: LayoutDashboard, end: true }],
  },
  {
    group: '客户与账号',
    items: [
      { to: '/admin/tenants', label: '租户管理', icon: Building2 },
      { to: '/admin/users', label: '账号管理', icon: Users },
      { to: '/admin/codes', label: '邀请码 / 兑换码', icon: Ticket },
    ],
  },
  {
    group: '运营支持',
    items: [
      { to: '/admin/feedback', label: '意见反馈', icon: MessageSquare },
      { to: '/admin/audit', label: '操作审计', icon: ScrollText },
    ],
  },
  {
    group: '系统',
    items: [{ to: '/admin/settings', label: '平台设置', icon: Settings }],
  },
]

export default function AdminLayout() {
  const { user, platform, logout } = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [leaving, setLeaving] = useState(false)

  const signOut = async () => {
    setLeaving(true)
    try {
      await logout()
      navigate('/login')
    } finally {
      setLeaving(false)
    }
  }

  const platformName = platform?.name || '家装全案报价管理系统'

  const sidebar = (
    <aside className="w-60 shrink-0 bg-deep text-[#D8DEE2] flex flex-col min-h-screen no-print">
      <div className="px-5 py-5 border-b border-[#33424D]">
        <div className="text-[11px] tracking-[0.24em] text-[#9FB0BB] uppercase">PLATFORM OPS</div>
        <div className="text-[16px] text-white font-medium mt-1 leading-snug">平台运营后台</div>
        <div className="text-[12px] text-[#9FB0BB] mt-1 truncate">{platformName}</div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
        {NAV.map((group) => (
          <div key={group.group}>
            <div className="px-2 text-[11px] tracking-[0.2em] text-[#7E909C] uppercase mb-1.5">{group.group}</div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-2.5 py-2 text-[13px] transition-colors ${
                        isActive ? 'bg-[#2B3A45] text-white' : 'text-[#C7D0D6] hover:bg-[#26343F] hover:text-white'
                      }`
                    }
                    style={{ borderRadius: 2 }}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="px-4 py-3 border-t border-[#33424D] text-[12px] text-[#9FB0BB]">
        <div className="truncate">{user?.displayName || '管理员'}</div>
        <div className="text-[11px] text-[#7E909C] truncate">{user?.username} · 平台管理员</div>
      </div>
    </aside>
  )

  return (
    <div className="min-h-screen flex bg-paper">
      <div className="hidden lg:block">{sidebar}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="relative z-10">{sidebar}</div>
          <button type="button" className="flex-1 bg-ink/40" onClick={() => setMobileOpen(false)} aria-label="关闭菜单" />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 border-b border-line bg-surface px-4 lg:px-6 flex items-center gap-3 no-print">
          <button
            type="button"
            className="lg:hidden text-ink2"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="打开菜单"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <div className="min-w-0">
            <div className="text-[14px] text-ink font-medium truncate">{platformName}</div>
            <div className="hidden sm:block text-[11px] text-ink3 truncate">平台运营后台 · 数据跨租户可见</div>
          </div>

          <div className="flex-1" />

          <span className="hidden md:inline text-[12px] text-ink3 truncate max-w-[200px]">
            {user?.displayName || user?.username}
          </span>
          <Button size="sm" loading={leaving} onClick={() => void signOut()}>
            <LogOut className="w-3.5 h-3.5" />
            退出登录
          </Button>
        </header>

        <main className="flex-1 min-w-0 px-4 lg:px-6 py-5">
          <Outlet />
        </main>

        <footer className="px-4 lg:px-6 py-3 border-t border-line text-[11px] text-ink3 flex flex-wrap items-center justify-between gap-2 no-print">
          <span>{platformName} · 平台运营后台</span>
          <span>仅平台管理员可访问</span>
        </footer>
      </div>
    </div>
  )
}
