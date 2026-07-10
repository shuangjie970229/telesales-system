import * as React from 'react'
import { motion } from 'framer-motion'
import { Headphones, Loader2, Lock, Phone, User } from 'lucide-react'
import { Navigate, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/lib/auth'
import { ROLE_DEFAULT_PAGE } from '@/lib/auth'
import { onlyDigits } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function LoginPage() {
  const { login, isAuthenticated, role, isLoading } = useAuth()
  const navigate = useNavigate()

  const [name, setName] = React.useState('')
  const [phone, setPhone] = React.useState('')
  const [password, setPassword] = React.useState('')
  const [needPassword, setNeedPassword] = React.useState(false)
  const [error, setError] = React.useState('')
  const [loading, setLoading] = React.useState(false)
  const [success, setSuccess] = React.useState(false)

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    )
  }

  if (isAuthenticated && role) {
    return <Navigate to={ROLE_DEFAULT_PAGE[role]} replace />
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!name.trim()) {
      setError('请输入姓名')
      return
    }
    if (!phone.trim()) {
      setError('请输入电话号码')
      return
    }
    if (needPassword && !password) {
      setError('请输入密码')
      return
    }

    setLoading(true)
    try {
      const res = await login(name.trim(), phone.trim(), needPassword ? password : undefined)
      if (res.success && res.role) {
        setSuccess(true)
        toast.success('登录成功，正在跳转...')
        setTimeout(() => {
          navigate(ROLE_DEFAULT_PAGE[res.role!], { replace: true })
        }, 1000)
      } else if (res.message === 'NEED_PASSWORD') {
        setNeedPassword(true)
        setError('该账号需要密码验证，请输入密码')
        setPassword('')
      } else {
        setError(res.message || '登录失败，请检查账号信息')
      }
    } catch (err: any) {
      setError(err?.message || '登录请求失败')
    } finally {
      setLoading(false)
    }
  }

  const canSubmit = name.trim() && phone.trim() && (!needPassword || password)

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4">
      {/* 背景装饰 */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -left-32 top-10 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
        <div className="absolute right-0 top-1/3 h-96 w-96 rounded-full bg-info/10 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-80 w-80 rounded-full bg-accent blur-3xl" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="w-full max-w-md rounded-[32px] border border-border bg-card p-8 shadow-2xl sm:p-10"
      >
        <div className="flex flex-col items-center text-center">
          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.1, type: 'spring', stiffness: 200 }}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg"
          >
            <Headphones className="h-8 w-8" />
          </motion.div>
          <h1 className="mt-5 text-2xl font-black tracking-tight text-foreground">
            电销客户管理系统
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">请输入您的账号信息</p>
        </div>

        <form onSubmit={onSubmit} className="mt-8 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="name">姓名</Label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="请输入姓名"
                className="pl-9"
                autoComplete="off"
                disabled={loading || success}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phone">电话号码</Label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="phone"
                value={phone}
                onChange={(e) => setPhone(onlyDigits(e.target.value, 11))}
                placeholder="请输入11位手机号"
                className="pl-9"
                inputMode="numeric"
                maxLength={11}
                autoComplete="off"
                disabled={loading || success}
              />
            </div>
          </div>

          {needPassword && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="space-y-1.5"
            >
              <Label htmlFor="password">密码</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入密码"
                  className="pl-9"
                  autoComplete="off"
                  disabled={loading || success}
                />
              </div>
            </motion.div>
          )}

          {error && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-sm font-medium text-destructive"
            >
              {error}
            </motion.p>
          )}

          <Button
            type="submit"
            disabled={!canSubmit || loading || success}
            className="h-12 w-full rounded-2xl text-base"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                验证中...
              </>
            ) : success ? (
              '登录成功，即将跳转'
            ) : needPassword ? (
              '提交并登录'
            ) : (
              '验证身份'
            )}
          </Button>
        </form>

        <p className="mt-6 text-center text-[11px] text-muted-foreground">
          电销客户沟通记录管理系统 v1.0
        </p>
      </motion.div>
    </div>
  )
}
