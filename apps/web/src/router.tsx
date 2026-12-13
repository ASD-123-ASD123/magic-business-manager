import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router';
import { Result, Spin } from 'antd';
import { lazy, Suspense, type ReactNode } from 'react';
import type { PermissionCode } from '@magic/shared';
import { useAuth } from './auth/AuthContext';
import { AppLayout } from './layouts/AppLayout';
import { LoginPage } from './pages/LoginPage';

// تحميل الصفحات عند الحاجة فقط لتسريع أول فتح للنظام
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const UsersPage = lazy(() => import('./pages/UsersPage').then((m) => ({ default: m.UsersPage })));
const RolesPage = lazy(() => import('./pages/RolesPage').then((m) => ({ default: m.RolesPage })));
const BranchesPage = lazy(() =>
  import('./pages/BranchesPage').then((m) => ({ default: m.BranchesPage })),
);
const CompanyPage = lazy(() =>
  import('./pages/CompanyPage').then((m) => ({ default: m.CompanyPage })),
);
const AuditPage = lazy(() => import('./pages/AuditPage').then((m) => ({ default: m.AuditPage })));
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
);

const fullScreenSpinner = (
  <div style={{ height: '100%', minHeight: 200, display: 'grid', placeItems: 'center' }}>
    <Spin size="large" />
  </div>
);

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return fullScreenSpinner;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Suspense fallback={fullScreenSpinner}>{children}</Suspense>;
}

function Guard({ perm, children }: { perm: PermissionCode; children: ReactNode }) {
  const { can } = useAuth();
  return can(perm) ? (
    <>{children}</>
  ) : (
    <Result status="403" title="403" subTitle="ليس لديك صلاحية لعرض هذه الصفحة" />
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route
            path="users"
            element={
              <Guard perm="users.view">
                <UsersPage />
              </Guard>
            }
          />
          <Route
            path="roles"
            element={
              <Guard perm="roles.view">
                <RolesPage />
              </Guard>
            }
          />
          <Route
            path="branches"
            element={
              <Guard perm="branches.view">
                <BranchesPage />
              </Guard>
            }
          />
          <Route
            path="company"
            element={
              <Guard perm="company.settings.view">
                <CompanyPage />
              </Guard>
            }
          />
          <Route
            path="audit"
            element={
              <Guard perm="audit.view">
                <AuditPage />
              </Guard>
            }
          />
          <Route path="profile" element={<ProfilePage />} />
          <Route
            path="*"
            element={<Result status="404" title="404" subTitle="الصفحة غير موجودة" />}
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
