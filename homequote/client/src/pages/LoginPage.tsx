import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '@/lib/auth'
import { useToast } from '@/lib/toast'
import { errorMessage } from '@/lib/api'
import { Button, Field, Input, Tabs } from '@/components/ui'

export default function LoginPage() {
  const { login, register, user, needsSetup, booted, loading, platform } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [tab, setTab] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  if (booted && needsSetup) return <Navigate to="/setup" replace />
  if (user) return <Navigate to={user.role === 'platform_admin' ? '/admin' : '/dashboard'} replace />

  const submit = async () => {
    setError('')
    setSubmitting(true)
    try {
      if (tab === 'login') {
        const data = await login(username.trim(), password)
        toast.ok(`欢迎回来，${data.user.displayName}`)
        navigate(data.user.role === 'platform_admin' ? '/admin' : '/dashboard', { replace: true })
      } else {
        const data = await register({
          inviteCode: inviteCode.trim(),
          username: username.trim(),
          password,
          displayName: displayName.trim() || username.trim(),
        })
        toast.ok(`已加入 ${data.tenant?.name || '团队'}`)
        navigate('/dashboard', { replace: true })
      }
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.1fr_1fr] bg-paper">
      <div className="hidden lg:flex flex-col justify-between bg-deep text-[#D8DEE2] p-12">
        <div>
          <div className="text-[11px] tracking-[0.28em] text-[#9FB0BB] uppercase">HOMEQUOTE</div>
          <h1 className="text-[32px] leading-snug text-white font-semibold mt-3 max-w-md">
            家装全案报价管理系统
          </h1>
          <p className="text-[14px] text-[#C7D0D6] mt-4 max-w-md leading-relaxed">
            从工程项目、房屋结构、价格库到客户报价单与工地记账，一套系统串起全案交付的每个环节。
          </p>
        </div>

        <div className="space-y-5 max-w-md">
          {[
            ['报价引擎', '基价、主材、辅材三条公式统一口径，费率与税额实时重算'],
            ['价格库', '供货价与对外报价分离，利润与成本构成一目了然'],
            ['交付跟踪', '13 阶段工地清单、进度表与收支记账同源同步'],
          ].map(([title, desc]) => (
            <div key={title} className="border-t border-[#33424D] pt-4">
              <div className="text-[13px] text-white">{title}</div>
              <div className="text-[12px] text-[#9FB0BB] mt-1 leading-relaxed">{desc}</div>
            </div>
          ))}
        </div>

        <div className="text-[11px] text-[#7E909C]">账号由租户管理员开通，或凭邀请码自助加入</div>
      </div>

      <div className="flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-sm">
          <div className="text-[11px] tracking-[0.24em] text-ink3 uppercase">SIGN IN</div>
          <h2 className="text-[22px] font-semibold text-ink mt-1">{platform?.name || '家装全案报价管理系统'}</h2>
          <div className="mt-4">
            <Tabs
              value={tab}
              onChange={(v) => {
                setTab(v)
                setError('')
              }}
              items={[
                { value: 'login', label: '账号登录' },
                { value: 'register', label: '邀请码加入' },
              ]}
            />
          </div>

          <form
            className="mt-5 space-y-3.5"
            onSubmit={(e) => {
              e.preventDefault()
              void submit()
            }}
          >
            {tab === 'register' && (
              <Field label="邀请码" required hint="向你的团队主账号索取">
                <Input
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="INV-XXXXX-XXXXX"
                  autoComplete="off"
                />
              </Field>
            )}
            <Field label="账号" required>
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="字母、数字，3–32 位"
                autoComplete="username"
              />
            </Field>
            {tab === 'register' && (
              <Field label="姓名">
                <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="用于协作显示" />
              </Field>
            )}
            <Field label="密码" required>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="至少 6 位"
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
              />
            </Field>

            {error && <div className="text-[12px] text-err bg-[#FBF1EF] border border-[#E9CFC9] px-3 py-2">{error}</div>}

            <Button type="submit" variant="primary" className="w-full" loading={submitting || loading}>
              {tab === 'login' ? '登录' : '加入并登录'}
            </Button>
          </form>

          <div className="mt-6 text-[12px] text-ink3 leading-relaxed">
            {tab === 'login'
              ? '忘记密码请联系租户主账号或平台管理员重置。'
              : '加入后默认只有客户报价的只读权限（可填写数量），其余栏目由主账号开通。'}
          </div>

          {platform?.notice && (
            <div className="mt-4 border-l-2 border-accent bg-wash px-3 py-2 text-[12px] text-ink2 leading-relaxed">
              {platform.notice}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
