import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';

export default function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  if (loading) return <p className="center">Loading…</p>;
  if (!user) {
    if (pathname.startsWith('/manager') || (roles?.length === 1 && roles[0] === 'district_manager')) {
      return <Navigate to="/manager/login" replace />;
    }
    if (pathname.startsWith('/admin') && (!roles || (roles.length === 1 && roles[0] === 'admin'))) {
      return <Navigate to="/admin/login" replace />;
    }
    return <Navigate to="/login" replace />;
  }
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
}
