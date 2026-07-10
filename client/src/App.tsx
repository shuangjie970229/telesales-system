import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AuthProvider } from '@/lib/auth'
import Layout from '@/components/Layout'
import ProtectedRoute from '@/components/ProtectedRoute'
import SmartRedirect from '@/components/SmartRedirect'
import LoginPage from '@/pages/LoginPage'

const CallingPage = lazy(() => import('@/pages/CallingPage'))
const GuideWorkstationPage = lazy(() => import('@/pages/GuideWorkstationPage'))
const CustomerListPage = lazy(() => import('@/pages/CustomerListPage'))
const DataManagePage = lazy(() => import('@/pages/DataManagePage'))
const UserManagePage = lazy(() => import('@/pages/UserManagePage'))
const StoreManagePage = lazy(() => import('@/pages/StoreManagePage'))
const StoreDetailPage = lazy(() => import('@/pages/StoreDetailPage'))
const DistrictAssignmentPage = lazy(() => import('@/pages/DistrictAssignmentPage'))
const LeadManagePage = lazy(() => import('@/pages/LeadManagePage'))
const ProductManagePage = lazy(() => import('@/pages/ProductManagePage'))
const QuotationDeskPage = lazy(() => import('@/pages/QuotationDeskPage'))
const QuotationSharePage = lazy(() => import('@/pages/QuotationSharePage'))
const TemplateManagePage = lazy(() => import('@/pages/TemplateManagePage'))
const ProfilePage = lazy(() => import('@/pages/ProfilePage'))

function PageFallback() {
  return (
    <div className="flex h-[60vh] items-center justify-center text-sm text-muted-foreground">
      页面加载中...
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          {/* 公开分享页面 - 无需登录 */}
          <Route path="/q/:token" element={<QuotationSharePage />} />
          <Route path="/" element={<SmartRedirect />} />
          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route path="/calling" element={<CallingPage />} />
            <Route path="/guide" element={<GuideWorkstationPage />} />
            <Route path="/customers" element={<CustomerListPage />} />
            <Route path="/manage" element={<DataManagePage />} />
            <Route path="/users" element={<UserManagePage />} />
            <Route path="/stores" element={<StoreManagePage />} />
            <Route path="/stores/:id" element={<StoreDetailPage />} />
            <Route path="/district-rules" element={<DistrictAssignmentPage />} />
            <Route path="/leads" element={<LeadManagePage />} />
            <Route path="/products" element={<ProductManagePage />} />
            <Route path="/quotations" element={<QuotationDeskPage />} />
            <Route path="/template-manage" element={<TemplateManagePage />} />
            <Route path="/profile" element={<ProfilePage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <Toaster position="top-center" richColors closeButton />
    </AuthProvider>
  )
}
