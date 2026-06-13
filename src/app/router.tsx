/* eslint-disable react-refresh/only-export-components --
   This module's export is the route table, not a component; the small guard
   components defined here are route plumbing and never hot-edited alone. */
import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate, useLocation } from 'react-router';
import { hasRole, isExpired, useSession } from '@/shared/auth/session';
import { type RoleName } from '@/shared/api/schemas';
import { Skeleton } from '@/shared/ui/states';
import { TurbineMark } from '@/shared/ui/TurbineMark';
import { AppShell } from './layout/AppShell';

const LoginPage = lazy(() =>
  import('@/features/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import('@/features/auth/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const OverviewPage = lazy(() =>
  import('@/features/overview/OverviewPage').then((m) => ({ default: m.OverviewPage })),
);
const AnomaliesPage = lazy(() =>
  import('@/features/anomalies/AnomaliesPage').then((m) => ({ default: m.AnomaliesPage })),
);
const AnomalyDetailPage = lazy(() =>
  import('@/features/anomalies/AnomalyDetailPage').then((m) => ({
    default: m.AnomalyDetailPage,
  })),
);
const InferencesPage = lazy(() =>
  import('@/features/inferences/InferencesPage').then((m) => ({ default: m.InferencesPage })),
);
const VectorsPage = lazy(() =>
  import('@/features/vectors/VectorsPage').then((m) => ({ default: m.VectorsPage })),
);
const SensorsPage = lazy(() =>
  import('@/features/sensors/SensorsPage').then((m) => ({ default: m.SensorsPage })),
);
const TwinPage = lazy(() =>
  import('@/features/twin/TwinPage').then((m) => ({ default: m.TwinPage })),
);
const UsersPage = lazy(() =>
  import('@/features/users/UsersPage').then((m) => ({ default: m.UsersPage })),
);

function PageFallback() {
  return (
    <div className="page" aria-busy="true">
      <div className="route-loading" role="status" aria-label="Loading">
        <TurbineMark size={30} />
        <span className="microlabel">WindGuard</span>
      </div>
      <Skeleton height={48} width="320px" />
      <Skeleton height={280} />
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const session = useSession((s) => s.session);
  const location = useLocation();
  if (!session || isExpired(session)) {
    return <Navigate to={`/login?from=${encodeURIComponent(location.pathname)}`} replace />;
  }
  return children;
}

/**
 * Role guard mirrors the backend ACLs (the API's 403 is unreliable — see
 * docs/backend-analysis.md §3), so under-privileged users never see a route
 * that would error.
 */
function RequireRole({ min, children }: { min: RoleName; children: ReactNode }) {
  const session = useSession((s) => s.session);
  if (!hasRole(session, min)) return <Navigate to="/" replace />;
  return children;
}

function page(node: ReactNode) {
  return <Suspense fallback={<PageFallback />}>{node}</Suspense>;
}

export const router = createBrowserRouter([
  { path: '/login', element: page(<LoginPage />) },
  { path: '/register', element: page(<RegisterPage />) },
  {
    path: '/',
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: page(<OverviewPage />) },
      { path: 'anomalies', element: page(<AnomaliesPage />) },
      { path: 'anomalies/:id', element: page(<AnomalyDetailPage />) },
      {
        path: 'inferences',
        element: <RequireRole min="operator">{page(<InferencesPage />)}</RequireRole>,
      },
      {
        path: 'vectors',
        element: <RequireRole min="operator">{page(<VectorsPage />)}</RequireRole>,
      },
      { path: 'twin', element: page(<TwinPage />) },
      { path: 'sensors', element: page(<SensorsPage />) },
      {
        path: 'admin/users',
        element: <RequireRole min="admin">{page(<UsersPage />)}</RequireRole>,
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
