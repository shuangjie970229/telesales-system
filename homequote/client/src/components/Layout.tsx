import { useMemo, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  FolderKanban,
  FileSpreadsheet,
  Calculator,
  Package,
  Boxes,
  Truck,
  Palette,
  BookOpen,
  HardHat,
  GanttChartSquare,
  Receipt,
  Users,
  UserCog,
  LogOut,
  MessageSquarePlus,
  Menu,
  X,
  ChevronRight,
} from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { useProjects } from '@/lib/project'
import { useToast } from '@/lib/toast'
import { api, errorMessage } from '@/lib/api'
import { Button, Field, Input, Modal, Select, Textarea } from './ui'
import { daysLeft } from '@/lib/format'

interface NavItem {
  to: string
  label: string
  perm?: string
  vis?: string
  ownerOnly?: boolean
  icon: typeof BarChart3
}

const NAV: Array<{ group: string; items: NavItem[] }> = [
  {
    group: '项目管理',
    items: [
      { to: '/dashboard', label: '数据看板', perm: 'analytics', icon: BarChart3 },
      { to: '/projects', label: '工程项目', perm: 'site', icon: FolderKanban },
    ],
  },
  {
    group: '报价系统',
    items: [
      { to: '/quote', label: '客户报价', perm: 'quote', icon: FileSpreadsheet },
      { to: '/base', label: '基价管理', perm: 'system', icon: Calculator },
      { to: '/main', label: '主材管理', perm: 'system', icon: Package },
      { to: '/aux', label: '辅材管理', perm: 'system', icon: Boxes },
      { to: '/suppliers', label: '供应商管理', perm: 'system', icon: Truck },
    ],
  },
  {
    group: '模板管理',
    items: [
      { to: '/template', label: '报价模板', perm: 'template', vis: 'quoteTemplate', icon: Palette },
      { to: '/manual', label: '物料手册', perm: 'template', vis: 'materialManual', icon: BookOpen },
    ],
  },
  {
    group: '工地管理',
    items: [
      { to: '/site', label: '工地管理', perm: 'sitemanage', vis: 'siteManage', icon: HardHat },
      { to: '/gantt', label: '进度表', perm: 'sitemanage', vis: 'gantt', icon: GanttChartSquare },
      { to: '/accounting', label: '工地记账', perm: 'sitemanage', vis: 'accounting', icon: Receipt },
    ],
  },
  {
    group: '系统设置',
    items: [
      { to: '/team', label: '团队管理', ownerOnly: true, icon: Users },
      { to: '/profile', label: '个人中心', icon: UserCog },
    ],
  },
]

export default function Layout() {
  const { user, tenant, plan, visibility, platform, can, isOwner, logout } = useAuth()
  const { projects, current, currentId, setCurrentId } = useProjects()
  const toast = useToast()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [fbType, setFbType] = useState('问题反馈')
  const [fbContent, setFbContent] = useState('')
  const [fbContact, setFbContact] = useState('')
  const [fbLoading, setFbLoading] = useState(false)

  const groups = useMemo(() => {
    return NAV.map((g) => ({
      ...g,
      items: g.items.filter((item) => {
        if (item.ownerOnly && !isOwner) return false
        if (item.vis && visibility && visibility[item.vis as keyof typeof visibility] === false) return false
        if (item.perm && !can(item.perm, 'ro')) return false
        return true
      }),
    })).filter((g) => g.items.length > 0)
  }, [can, isOwner, visibility])

  const planDays = plan?.daysLeft ?? null

  const submitFeedback = async () => {
    if (!fbContent.trim()) {
      toast.err('请填写反馈内容')
      return
    }
    setFbLoading(true)
    try {
      await api.post('/api/feedback', { type: fbType, content: fbContent, contact: fbContact })
      toast.ok('已提交，感谢反馈')
      setFeedbackOpen(false)
      setFbContent('')
      setFbContact('')
    } catch (err) {
      toast.err(errorMessage(err))
    } finally {
      setFbLoading(false)
    }
  }

  const sidebar = (
    <aside className="w-60 shrink-0 bg-deep text-[#D8DEE2] flex flex-col min-h-screen no-print">
      <div className="px-5 py-5 border-b border-[#33424D]">
        <div className="text-[11px] tracking-[0.24em] text-[#9FB0BB] uppercase">HOMEQUOTE</div>
        <div className="text-[16px] text-white font-medium mt-1 leading-snug">{platform?.name || '家装全案报价管理系统'}</div>
        {tenant && <div className="text-[12px] text-[#9FB0BB] mt-1 truncate">{tenant.name}</div>}
      </div>
      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
        {groups.map((group) => (
          <div key={group.group}>
            <div className="px-2 text-[11px] tracking-[0.2em] text-[#7E909C] uppercase mb-1.5">{group.group}</div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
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
        <div className="truncate">{user?.displayName}</div>
        <div className="text-[11px] text-[#7E909C] truncate">{user?.username}</div>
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
          <button type="button" className="lg:hidden text-ink2" onClick={() => setMobileOpen(true)} aria-label="打开菜单">
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          {tenant && can('site', 'ro') && (
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[12px] text-ink3 shrink-0">当前项目</span>
              <select
                value={currentId}
                onChange={(e) => setCurrentId(e.target.value)}
                className="field field-sm w-56 lg:w-72 truncate"
                aria-label="当前项目"
              >
                {projects.length === 0 && <option value="">暂无项目</option>}
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              {current && (
                <span className="hidden xl:inline-flex items-center gap-1 text-[12px] text-ink3">
                  <ChevronRight className="w-3.5 h-3.5" />
                  {current.code} · {current.size}㎡ · {current.status}
                </span>
              )}
            </div>
          )}

          <div className="flex-1" />

          {plan && (
            <span
              className={`chip ${plan.expired ? 'text-err border-[#DDB9B4] bg-[#FBF1EF]' : 'text-accent2 border-[#D8C7AE] bg-wash'}`}
              title={plan.expired ? '套餐已到期' : `到期剩余 ${planDays ?? '—'} 天`}
            >
              {plan.name}
              {plan.expired ? ' · 已到期' : planDays !== null && planDays <= 30 ? ` · 剩 ${planDays} 天` : ''}
            </span>
          )}

          <Button size="sm" onClick={() => setFeedbackOpen(true)}>
            <MessageSquarePlus className="w-3.5 h-3.5" />
            意见反馈
          </Button>
          <Button
            size="sm"
            onClick={async () => {
              await logout()
              navigate('/login')
            }}
          >
            <LogOut className="w-3.5 h-3.5" />
            退出
          </Button>
        </header>

        <main className="flex-1 min-w-0 px-4 lg:px-6 py-5">
          <Outlet />
        </main>

        <footer className="px-4 lg:px-6 py-3 border-t border-line text-[11px] text-ink3 flex flex-wrap items-center justify-between gap-2 no-print">
          <span>{platform?.name || '家装全案报价管理系统'} · 网页端</span>
          <span>{tenant ? `${tenant.name} · 数据仅本租户可见` : ''}</span>
        </footer>
      </div>

      <Modal
        open={feedbackOpen}
        title="意见反馈"
        onClose={() => setFeedbackOpen(false)}
        width="max-w-lg"
        footer={
          <>
            <Button onClick={() => setFeedbackOpen(false)}>取消</Button>
            <Button variant="primary" loading={fbLoading} onClick={submitFeedback}>
              提交
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="类型">
            <Select
              value={fbType}
              onChange={(e) => setFbType(e.target.value)}
              options={[
                { value: '问题反馈', label: '问题反馈' },
                { value: '功能建议', label: '功能建议' },
                { value: '体验吐槽', label: '体验吐槽' },
              ]}
            />
          </Field>
          <Field label="内容" required>
            <Textarea rows={4} value={fbContent} onChange={(e) => setFbContent(e.target.value)} placeholder="请描述问题或建议" />
          </Field>
          <Field label="联系方式（选填）">
            <Input value={fbContact} onChange={(e) => setFbContact(e.target.value)} placeholder="便于我们回复" />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
