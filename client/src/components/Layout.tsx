import * as React from 'react'
import {
  Building2,
  ChevronDown,
  ClipboardList,
  FileText,
  Home,
  Inbox,
  LogOut,
  MapPinned,
  Package,
  Phone,
  Settings,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { ALL_NAV_ITEMS, useAuth } from '@/lib/auth'
import type { NavItem } from '@/lib/auth'
import { districtApi, leadChannelsApi, productCategoriesApi, storesApi, templatesApi } from '@/lib/services'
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
  Home,
  User,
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
}

const ROLE_LABEL_TEXT: Record<string, string> = {
  telesales: '电销人员',
  guide: '导购员',
  admin: '管理员',
  traffic: '流量人员',
}

/** 移动端底部 Tab 排序优先级（数值越小越靠前） */
const MOBILE_TAB_PRIORITY: Record<string, number> = {
  '/home': 0,
  '/guide': 1,
  '/calling': 1,
  '/leads': 1,
  '/customers': 1,
  '/quotations': 2,
  '/profile': 99,
}

/** 管理员在移动端作为独立 Tab 显示的路径（其余项归入「管理」半屏菜单） */
const ADMIN_MOBILE_TAB_PATHS = ['/home', '/customers', '/quotations', '/profile']

export default function Layout() {
  const { account, role, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [manageSheetOpen, setManageSheetOpen] = React.useState(false)

  React.useEffect(() => {
    setManageSheetOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [location.pathname])

  // 预加载不常变化的静态数据，并行请求减少跨境延迟
  // 登录后只需并行请求一次，后续页面切换直接使用缓存
  React.useEffect(() => {
    if (!account?.id) return
    // 各角色按需预加载所需的静态数据，避免不必要的请求
    const tasks: Promise<unknown>[] = [storesApi.list({}).catch(() => null)]
    if (role === 'admin') {
      tasks.push(
        productCategoriesApi.list().catch(() => null),
        templatesApi.list().catch(() => null),
        leadChannelsApi.list().catch(() => null),
        districtApi.list().catch(() => null),
      )
    } else if (role === 'guide') {
      tasks.push(
        productCategoriesApi.list().catch(() => null),
        templatesApi.list().catch(() => null),
      )
    } else if (role === 'traffic') {
      tasks.push(leadChannelsApi.list().catch(() => null))
    }
    // 并行预加载，不阻塞页面渲染
    Promise.all(tasks)
  }, [account?.id, role])

  // 当前角色可见的全部导航项
  const allItems = ALL_NAV_ITEMS.filter((item) => (role ? item.roles.includes(role) : false))

  // 桌面端主导航项（排除分组项和移动端专用项）
  const desktopMainItems = allItems.filter((item) => !item.group && !item.mobileOnly)
  // 管理中心项（桌面端下拉 / 移动端半屏菜单）
  const manageItems = allItems.filter((item) => item.group === 'manage')

  // 移动端底部 Tab 项
  const mobileTabItems = allItems
    .filter((item) => {
      if (!item.mobileTab) return false
      if (role && !item.roles.includes(role)) return false
      // 管理员只显示精选 Tab，其余归入「管理」菜单
      if (role === 'admin' && !ADMIN_MOBILE_TAB_PATHS.includes(item.path)) return false
      return true
    })
    .sort(
      (a, b) =>
        (MOBILE_TAB_PRIORITY[a.path] ?? 50) - (MOBILE_TAB_PRIORITY[b.path] ?? 50),
    )

  // 「我的」始终在最后，「管理」按钮插在它前面
  const profileTab = mobileTabItems.find((item) => item.path === '/profile')
  const regularTabItems = mobileTabItems.filter((item) => item.path !== '/profile')

  const isManageActive = manageItems.some(
    (item) =>
      location.pathname === item.path ||
      location.pathname.startsWith(item.path + '/'),
  )

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  const isActive = (item: NavItem) =>
    location.pathname === item.path || location.pathname.startsWith(item.path + '/')

  return (
    <div className="min-h-screen bg-background">
      {/* ============ 桌面端顶部导航（md 及以上） ============ */}
      <header className="fixed top-0 z-40 hidden h-16 w-full border-b border-border bg-white/80 backdrop-blur-xl md:block">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-4 sm:px-6 lg:px-10">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary/80 text-primary-foreground shadow-md shadow-primary/20">
              <Phone className="h-4 w-4" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Telesales
              </span>
              <span className="text-sm font-bold text-foreground">电销客户管理系统</span>
            </div>
          </div>

          <nav className="flex items-center gap-1">
            {desktopMainItems.map((item) => {
              const Icon = ICON_MAP[item.icon] || Phone
              const active = isActive(item)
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
                    const active = isActive(item)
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
              <div className="flex items-center gap-2">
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
          </div>
        </div>
      </header>

      {/* ============ 移动端极简顶栏（md 以下） ============ */}
      <header className="fixed top-0 left-0 right-0 z-40 h-12 w-full border-b border-border bg-white/90 backdrop-blur-xl md:hidden">
        <div className="flex h-full items-center justify-between px-4">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-primary" />
            <span className="text-xs font-medium text-muted-foreground">电销系统</span>
          </div>
          {account && (
            <Link
              to="/profile"
              title="个人中心"
              className="flex items-center gap-2 rounded-full transition-colors active:scale-95"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-primary/20 to-primary/10 text-xs font-bold text-primary">
                {account.name.slice(0, 1)}
              </div>
            </Link>
          )}
        </div>
      </header>

      {/* ============ 主内容区域 ============ */}
      <main className="mx-auto max-w-[1400px] px-3 pt-12 pb-16 sm:px-6 md:pt-20 md:pb-10 lg:px-10">
        <Outlet />
      </main>

      {/* ============ 移动端底部 Tab Bar（md 以下） ============ */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 flex h-14 w-full shrink-0 items-stretch border-t border-border bg-white md:hidden">
        {/* 常规 Tab */}
        {regularTabItems.map((item) => {
          const Icon = ICON_MAP[item.icon] || Home
          const active = isActive(item)
          return (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                'flex flex-1 flex-col items-center justify-center gap-0.5 transition-colors',
                active ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[10px] font-medium">{item.label}</span>
            </Link>
          )
        })}

        {/* 管理员「管理」Tab — 点击弹出半屏菜单 */}
        {role === 'admin' && manageItems.length > 0 && (
          <button
            type="button"
            onClick={() => setManageSheetOpen(true)}
            className={cn(
              'flex flex-1 flex-col items-center justify-center gap-0.5 transition-colors',
              isManageActive ? 'text-primary' : 'text-muted-foreground',
            )}
          >
            <Settings className="h-5 w-5" />
            <span className="text-[10px] font-medium">管理</span>
          </button>
        )}

        {/* 「我的」Tab 始终在最后 */}
        {profileTab && (() => {
          const Icon = ICON_MAP[profileTab.icon] || User
          const active = isActive(profileTab)
          return (
            <Link
              to={profileTab.path}
              className={cn(
                'flex flex-1 flex-col items-center justify-center gap-0.5 transition-colors',
                active ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[10px] font-medium">{profileTab.label}</span>
            </Link>
          )
        })()}
      </nav>

      {/* ============ 移动端管理半屏菜单 ============ */}
      <AnimatePresence>
        {manageSheetOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/40 md:hidden"
              onClick={() => setManageSheetOpen(false)}
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
              className="fixed bottom-0 left-0 right-0 z-50 max-h-[60vh] overflow-y-auto rounded-t-2xl bg-white p-4 shadow-2xl md:hidden"
            >
              {/* 拖拽指示器 */}
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-muted" />

              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-semibold text-foreground">管理中心</h3>
                <button
                  type="button"
                  onClick={() => setManageSheetOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3 pb-2">
                {manageItems.map((item) => {
                  const Icon = ICON_MAP[item.icon] || Settings
                  const active = isActive(item)
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      className={cn(
                        'flex flex-col items-center gap-2 rounded-xl p-3 transition-colors active:scale-95',
                        active
                          ? 'bg-primary/10 text-primary'
                          : 'text-foreground hover:bg-accent',
                      )}
                    >
                      <Icon className="h-6 w-6" />
                      <span className="text-xs font-medium">{item.label}</span>
                    </Link>
                  )
                })}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  )
}
