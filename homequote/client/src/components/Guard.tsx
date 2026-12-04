import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/lib/auth'
import { Loading, Empty } from './ui'
import type { Perm } from '@/types'

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, booted, needsSetup } = useAuth()
  const location = useLocation()
  if (loading || !booted) return <Loading text="正在校验登录状态" />
  if (needsSetup) return <Navigate to="/setup" replace />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}

export function RequirePerm({
  perm,
  mode = 'ro',
  children,
}: {
  perm: string
  mode?: Perm
  children: ReactNode
}) {
  const { can } = useAuth()
  if (!can(perm, mode)) {
    return (
      <Empty
        title="没有该栏目的访问权限"
        desc="如需使用，请联系主账号在「团队管理」中为你开通对应栏目权限。"
      />
    )
  }
  return <>{children}</>
}

export function RequireOwner({ children }: { children: ReactNode }) {
  const { isOwner } = useAuth()
  if (!isOwner) {
    return <Empty title="仅主账号可访问" desc="团队管理由主账号维护。" />
  }
  return <>{children}</>
}

export function RequirePlatformAdmin({ children }: { children: ReactNode }) {
  const { isPlatformAdmin } = useAuth()
  if (!isPlatformAdmin) return <Navigate to="/dashboard" replace />
  return <>{children}</>
}
