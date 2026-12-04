import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from '@/components/Layout'
import { Loading } from '@/components/ui'
import { RequireAuth, RequireOwner, RequirePerm, RequirePlatformAdmin } from '@/components/Guard'

const LoginPage = lazy(() => import('@/pages/LoginPage'))
const SetupPage = lazy(() => import('@/pages/SetupPage'))
const DashboardPage = lazy(() => import('@/pages/DashboardPage'))
const ProjectsPage = lazy(() => import('@/pages/ProjectsPage'))
const QuotePage = lazy(() => import('@/pages/QuotePage'))
const QuotePreviewPage = lazy(() => import('@/pages/QuotePreviewPage'))
const TemplatePage = lazy(() => import('@/pages/TemplatePage'))
const ManualPage = lazy(() => import('@/pages/ManualPage'))
const BasePricePage = lazy(() => import('@/pages/BasePricePage'))
const MainMaterialPage = lazy(() => import('@/pages/MainMaterialPage'))
const AuxMaterialPage = lazy(() => import('@/pages/AuxMaterialPage'))
const SupplierPage = lazy(() => import('@/pages/SupplierPage'))
const SiteManagePage = lazy(() => import('@/pages/SiteManagePage'))
const GanttPage = lazy(() => import('@/pages/GanttPage'))
const AccountingPage = lazy(() => import('@/pages/AccountingPage'))
const TeamPage = lazy(() => import('@/pages/TeamPage'))
const ProfilePage = lazy(() => import('@/pages/ProfilePage'))

const AdminLayout = lazy(() => import('@/pages/admin/AdminLayout'))
const AdminDashboardPage = lazy(() => import('@/pages/admin/AdminDashboardPage'))
const AdminTenantsPage = lazy(() => import('@/pages/admin/AdminTenantsPage'))
const AdminUsersPage = lazy(() => import('@/pages/admin/AdminUsersPage'))
const AdminCodesPage = lazy(() => import('@/pages/admin/AdminCodesPage'))
const AdminSettingsPage = lazy(() => import('@/pages/admin/AdminSettingsPage'))
const AdminAuditPage = lazy(() => import('@/pages/admin/AdminAuditPage'))
const AdminFeedbackPage = lazy(() => import('@/pages/admin/AdminFeedbackPage'))

const fallback = <Loading />

export default function App() {
  return (
    <Suspense fallback={fallback}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/setup" element={<SetupPage />} />

        <Route
          path="/admin"
          element={
            <RequireAuth>
              <RequirePlatformAdmin>
                <AdminLayout />
              </RequirePlatformAdmin>
            </RequireAuth>
          }
        >
          <Route index element={<AdminDashboardPage />} />
          <Route path="tenants" element={<AdminTenantsPage />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="codes" element={<AdminCodesPage />} />
          <Route path="feedback" element={<AdminFeedbackPage />} />
          <Route path="audit" element={<AdminAuditPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
        </Route>

        <Route
          element={
            <RequireAuth>
              <Layout />
            </RequireAuth>
          }
        >
          <Route
            path="/dashboard"
            element={
              <RequirePerm perm="analytics">
                <DashboardPage />
              </RequirePerm>
            }
          />
          <Route
            path="/projects"
            element={
              <RequirePerm perm="site">
                <ProjectsPage />
              </RequirePerm>
            }
          />
          <Route
            path="/quote"
            element={
              <RequirePerm perm="quote">
                <QuotePage />
              </RequirePerm>
            }
          />
          <Route
            path="/quote/preview"
            element={
              <RequirePerm perm="quote">
                <QuotePreviewPage />
              </RequirePerm>
            }
          />
          <Route
            path="/template"
            element={
              <RequirePerm perm="template">
                <TemplatePage />
              </RequirePerm>
            }
          />
          <Route
            path="/manual"
            element={
              <RequirePerm perm="template">
                <ManualPage />
              </RequirePerm>
            }
          />
          <Route
            path="/base"
            element={
              <RequirePerm perm="system">
                <BasePricePage />
              </RequirePerm>
            }
          />
          <Route
            path="/main"
            element={
              <RequirePerm perm="system">
                <MainMaterialPage />
              </RequirePerm>
            }
          />
          <Route
            path="/aux"
            element={
              <RequirePerm perm="system">
                <AuxMaterialPage />
              </RequirePerm>
            }
          />
          <Route
            path="/suppliers"
            element={
              <RequirePerm perm="system">
                <SupplierPage />
              </RequirePerm>
            }
          />
          <Route
            path="/site"
            element={
              <RequirePerm perm="sitemanage">
                <SiteManagePage />
              </RequirePerm>
            }
          />
          <Route
            path="/gantt"
            element={
              <RequirePerm perm="sitemanage">
                <GanttPage />
              </RequirePerm>
            }
          />
          <Route
            path="/accounting"
            element={
              <RequirePerm perm="sitemanage">
                <AccountingPage />
              </RequirePerm>
            }
          />
          <Route
            path="/team"
            element={
              <RequireOwner>
                <TeamPage />
              </RequireOwner>
            }
          />
          <Route path="/profile" element={<ProfilePage />} />
        </Route>

        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  )
}
