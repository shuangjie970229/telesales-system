import { Loader2 } from 'lucide-react'
import { Navigate, useLocation } from 'react-router-dom'
import { canAccess, ROLE_DEFAULT_PAGE, useAuth } from '@/lib/auth'

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { role, isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <p className="text-sm">正在验证身份...</p>
      </div>
    )
  }

  if (!isAuthenticated || !role) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (!canAccess(role, location.pathname)) {
    return <Navigate to={ROLE_DEFAULT_PAGE[role]} replace />
  }

  return <>{children}</>
}
