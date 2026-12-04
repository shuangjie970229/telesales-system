import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '@/lib/auth'
import { useToast } from '@/lib/toast'
import { errorMessage } from '@/lib/api'
import { Button, Field, Input } from '@/components/ui'

export default function SetupPage() {
  const { setup, needsSetup, booted, user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [displayName, setDisplayName] = useState('平台管理员')
  const [platformName, setPlatformName] = useState('家装全案报价管理系统')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  if (booted && !needsSetup) return <Navigate to={user ? '/admin' : '/login'} replace />

  const submit = async () => {
    setError('')
    if (password !== confirm) {
      setError('两次输入的密码不一致')
      return
    }
    setSubmitting(true)
    try {
      await setup({ username: username.trim(), password, displayName: displayName.trim(), platformName: platformName.trim() })
      toast.ok('平台管理员已创建')
      navigate('/admin', { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-paper p-6">
      <div className="w-full max-w-md card p-6">
        <div className="text-[11px] tracking-[0.24em] text-ink3 uppercase">FIRST RUN</div>
        <h1 className="text-[20px] font-semibold text-ink mt-1">初始化平台管理员</h1>
        <p className="text-[13px] text-ink2 mt-1.5 leading-relaxed">
          这是系统的第一个账号，用于开通租户与主账号、生成邀请码与兑换码。创建后即可进入运营后台。
        </p>

        <form
          className="mt-5 space-y-3.5"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <Field label="系统名称">
            <Input value={platformName} onChange={(e) => setPlatformName(e.target.value)} />
          </Field>
          <Field label="管理员账号" required hint="字母、数字，3–32 位">
            <Input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
          </Field>
          <Field label="姓名">
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </Field>
          <Field label="密码" required hint="至少 6 位">
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          </Field>
          <Field label="确认密码" required>
            <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          </Field>

          {error && <div className="text-[12px] text-err bg-[#FBF1EF] border border-[#E9CFC9] px-3 py-2">{error}</div>}

          <Button type="submit" variant="primary" className="w-full" loading={submitting}>
            创建并进入运营后台
          </Button>
        </form>
      </div>
    </div>
  )
}
