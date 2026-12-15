import type { ReactElement } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import AdminPage from './pages/AdminPage';
import CaseDetailPage from './pages/CaseDetailPage';
import ChangePasswordPage from './pages/ChangePasswordPage';

/** Pages that need a logged-in user. */
function Protected({ children }: { children: ReactElement }) {
  const { user, initializing } = useAuth();
  const location = useLocation();
  if (initializing) {
    return <p className="p-6 text-gray-600">Loading...</p>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  // After logging in with a temporary password the only page allowed is Change Password.
  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }
  return (
    <div className="min-h-screen bg-gray-100">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}

/** The admin manages users; every other role sees the cases dashboard. */
function Home() {
  const { user } = useAuth();
  return user?.role === 'ADMIN' ? <AdminPage /> : <DashboardPage />;
}

export default function App() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
      <Route path="/dashboard" element={<Protected><Home /></Protected>} />
      <Route path="/cases/:id" element={<Protected><CaseDetailPage /></Protected>} />
      <Route path="/change-password" element={<Protected><ChangePasswordPage /></Protected>} />
      <Route path="*" element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />
    </Routes>
  );
}
