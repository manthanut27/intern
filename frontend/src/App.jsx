import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './context/useAuth';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import MemberSearchPage from './pages/MemberSearchPage';
import HospitalsPage from './pages/HospitalsPage';
import PreAuthListPage from './pages/PreAuthListPage';
import PreAuthFormPage from './pages/PreAuthFormPage';
import PreAuthDetailPage from './pages/PreAuthDetailPage';
import ReportsPage from './pages/ReportsPage';
import MemberPortalPage from './pages/MemberPortalPage';
import AdminPage from './pages/AdminPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 10000,
    },
  },
});

function DefaultRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'member') return <Navigate to="/my-cover" replace />;
  if (user.role === 'admin') return <Navigate to="/admin" replace />;
  if (user.role === 'medical_officer') return <Navigate to="/preauths?queue=pending" replace />;
  if (user.role === 'claims_manager') return <Navigate to="/preauths?status=Discharged" replace />;
  return <Navigate to="/dashboard" replace />;
}

function Protected({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 32 }}>Loading session...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <DefaultRedirect />;
  return <Layout>{children}</Layout>;
}

const STAFF_ROLES = ['hospital_desk', 'medical_officer', 'claims_manager', 'admin'];

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<DefaultRedirect />} />

            <Route
              path="/dashboard"
              element={
                <Protected roles={STAFF_ROLES}>
                  <DashboardPage />
                </Protected>
              }
            />
            <Route
              path="/members"
              element={
                <Protected roles={STAFF_ROLES}>
                  <MemberSearchPage />
                </Protected>
              }
            />
            <Route
              path="/hospitals"
              element={
                <Protected>
                  <HospitalsPage />
                </Protected>
              }
            />
            <Route
              path="/preauths"
              element={
                <Protected roles={STAFF_ROLES}>
                  <PreAuthListPage />
                </Protected>
              }
            />
            <Route
              path="/preauths/new"
              element={
                <Protected roles={['hospital_desk']}>
                  <PreAuthFormPage key="planned" emergencyMode={false} />
                </Protected>
              }
            />
            <Route
              path="/emergency"
              element={
                <Protected roles={['hospital_desk']}>
                  <PreAuthFormPage key="emergency" emergencyMode />
                </Protected>
              }
            />
            <Route
              path="/preauths/:id"
              element={
                <Protected roles={STAFF_ROLES}>
                  <PreAuthDetailPage />
                </Protected>
              }
            />
            <Route
              path="/reports"
              element={
                <Protected roles={STAFF_ROLES}>
                  <ReportsPage />
                </Protected>
              }
            />
            <Route
              path="/my-cover"
              element={
                <Protected roles={['member']}>
                  <MemberPortalPage />
                </Protected>
              }
            />
            <Route
              path="/admin"
              element={
                <Protected roles={['admin']}>
                  <AdminPage />
                </Protected>
              }
            />
            <Route path="*" element={<DefaultRedirect />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
