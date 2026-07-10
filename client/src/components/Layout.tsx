import * as React from 'react'
import {
  Building2,
  ChevronDown,
  ClipboardList,
  FileText,
  Inbox,
  LayoutTemplate,
  LogOut,
  MapPinned,
  Menu,
  Package,
  Phone,
  Settings,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { ALL_NAV_ITEMS, ROLE_DEFAULT_PAGE, useAuth } from '@/lib/auth'
import { cn } from '@/lib/utils'
import { Button } from './ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu'

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Phone,
  ClipboardList,
  Users,
  FileText,
  Settings,
  Building2,
  Package,
  MapPinned,
  Inbox,
  UserCheck,
  LayoutTemplate,
}

export default function Layout() {
  const { account, role, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = React.useState(false)

  React.useEffect(() => {
    setMobileOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [location.pathname])

  const allItems = ALL_NAV_ITEMS.filter((item) => (role ? item.roles.includes(role) : false))
  const mainItems = allItems.filter((item) => !item.group)
  const manageItems = allItems.filter((item) => item.group === 'manage')

  const isManageActive = manageItems.some(
    (item) => location.pathname === item.path || location.pathname.startsWith(item.path + '/'),
  )

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-background">
      {/* 顶部导航 */}
      <header className="fixed top-0 z-40 h-16 w-full border-b border-border bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-4 sm:px-6 lg:px-10">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary/80 text-primary-foreground shadow-md shadow-primary/20">
              <Phone className="h-4 w-4" />
            </div>
            <div className="hidden flex-col leading-none sm:flex">
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Telesales
              </span>
              <span className="text-sm font-bold text-foreground">电销客户管理系统</span>
            </div>
            <span className="text-sm font-bold text-foreground sm:hidden">电销系统</span>
          </div>

          <nav className="hidden items-center gap-1 md:flex">
            {mainItems.map((item) => {
              const Icon = ICON_MAP[item.icon] || Phone
              const active =
                location.pathname === item.path || location.pathname.startsWith(item.path + '/')
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium transition-all',
                    active
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              )
            })}

            {/* 管理中心下拉菜单 */}
            {manageItems.length > 0 && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium h-auto',
                      isManageActive
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                    )}
                  >
                    <Settings className="h-4 w-4" />
                    <span>管理中心</span>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="center" className="w-48">
                  <DropdownMenuLabel className="text-xs text-muted-foreground">
                    系统管理
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {manageItems.map((item) => {
                    const Icon = ICON_MAP[item.icon] || Settings
                    const active =
                      location.pathname === item.path ||
                      location.pathname.startsWith(item.path + '/')
                    return (
                      <DropdownMenuItem key={item.path} asChild>
                        <Link
                          to={item.path}
                          className={cn(
                            'cursor-pointer',
                            active && 'bg-accent text-accent-foreground',
                          )}
                        >
                          <Icon className="h-4 w-4 mr-2 text-muted-foreground" />
                          {item.label}
                        </Link>
                      </DropdownMenuItem>
                    )
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </nav>

          <div className="flex items-center gap-2">
            {account && (
              <div className="hidden items-center gap-2 lg:flex">
                <Link
                  to="/profile"
                  title="个人中心"
                  className="flex items-center gap-2 rounded-xl px-1.5 py-1 transition-colors hover:bg-accent"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-primary/20 to-primary/10 text-xs font-bold text-primary">
                    {account.name.slice(0, 1)}
                  </div>
                  <div className="leading-tight">
                    <p className="text-xs font-semibold text-foreground">{account.name}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {role ? ROLE_LABEL_TEXT[role] : ''}
                    </p>
                  </div>
                </Link>
                <Button variant="ghost" size="icon" onClick={handleLogout} title="退出登录">
                  <LogOut className="h-4 w-4" />
                </Button>
              </div>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileOpen((v) => !v)}
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </Button>
          </div>
        </div>

        <AnimatePresence>
          {mobileOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 top-16 z-30 bg-black/20 backdrop-blur-sm md:hidden"
                onClick={() => setMobileOpen(false)}
              />
              <motion.div
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
                className="absolute left-0 right-0 top-16 z-40 border-b border-border bg-card/95 p-3 shadow-xl shadow-black/5 backdrop-blur-xl md:hidden"
              >
                {mainItems.map((item) => {
                  const Icon = ICON_MAP[item.icon] || Phone
                  const active =
                    location.pathname === item.path ||
                    location.pathname.startsWith(item.path + '/')
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      className={cn(
                        'flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all active:scale-[0.98]',
                        active
                          ? 'bg-primary text-primary-foreground shadow-sm'
                          : 'text-foreground hover:bg-accent',
                      )}
                    >
                      <Icon className="h-[18px] w-[18px]" />
                      {item.label}
                    </Link>
                  )
                })}
                {manageItems.length > 0 && (
                  <>
                    <div className="my-2 border-t border-border/60" />
                    <p className="px-4 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">管理中心</p>
                    {manageItems.map((item) => {
                      const Icon = ICON_MAP[item.icon] || Settings
                      const active =
                        location.pathname === item.path ||
                        location.pathname.startsWith(item.path + '/')
                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          className={cn(
                            'flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all active:scale-[0.98]',
                            active
                              ? 'bg-primary text-primary-foreground shadow-sm'
                              : 'text-foreground hover:bg-accent',
                          )}
                        >
                          <Icon className="h-[18px] w-[18px]" />
                          {item.label}
                        </Link>
                      )
                    })}
                  </>
                )}
                {account && (
                  <div className="mt-2 flex items-center justify-between border-t border-border pt-3">
                    <Link to="/profile" className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
                        {account.name.slice(0, 1)}
                      </div>
                      <div className="text-sm">
                        <p className="font-semibold text-foreground">{account.name}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {role ? ROLE_LABEL_TEXT[role] : ''}
                        </p>
                      </div>
                    </Link>
                    <Button variant="outline" size="sm" onClick={handleLogout}>
                      <LogOut className="h-4 w-4" />
                      退出
                    </Button>
                  </div>
                )}
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </header>

      <main className="mx-auto max-w-[1400px] px-3 pb-20 pt-[4.5rem] sm:px-6 sm:pt-20 lg:px-10">
        <Outlet />
      </main>
    </div>
  )
}

const ROLE_LABEL_TEXT: Record<string, string> = {
  telesales: '电销人员',
  guide: '导购员',
  admin: '管理员',
  traffic: '流量人员',
}
