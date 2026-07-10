import { Loader2 } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { ROLE_DEFAULT_PAGE, useAuth } from '@/lib/auth'

export default function SmartRedirect() {
  const { role, isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <p className="text-sm">正在加载...</p>
      </div>
    )
  }

  if (!isAuthenticated || !role) {
    return <Navigate to="/login" replace />
  }

  return <Navigate to={ROLE_DEFAULT_PAGE[role]} replace />
}
