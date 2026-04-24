import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import AssetsPage from './pages/AssetsPage';
import CreateAssetPage from './pages/CreateAssetPage';
import AssetDetailPage from './pages/AssetDetailPage';
import VulnsPage from './pages/VulnsPage';
import CreateVulnPage from './pages/CreateVulnPage';
import VulnDetailPage from './pages/VulnDetailPage';
import VaptPage from './pages/VaptPage';
import CreateVaptPage from './pages/CreateVaptPage';
import UsersPage from './pages/UsersPage';
import ReportsPage from './pages/ReportsPage';
import AuditLogPage from './pages/AuditLogPage';
import ApiKeysPage from './pages/ApiKeysPage';
import ImportFindingsPage from './pages/ImportFindingsPage';
import ApiDocsPage from './pages/ApiDocsPage';

function ProtectedRoute({ children, minRole }) {
  const { user, loading, hasMinRole } = useAuth();
  if (loading) return <div className="flex items-center justify-center h-screen"><div className="text-muted">Loading...</div></div>;
  if (!user) return <Navigate to="/login" />;
  if (minRole && !hasMinRole(minRole)) return <div className="p-8 text-center text-muted">Insufficient permissions</div>;
  return children;
}

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="flex items-center justify-center h-screen"><div className="text-muted text-lg">Loading...</div></div>;
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" /> : <LoginPage />} />
      <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route index element={<DashboardPage />} />
        <Route path="assets" element={<AssetsPage />} />
        <Route path="assets/new" element={<ProtectedRoute minRole="security_manager"><CreateAssetPage /></ProtectedRoute>} />
        <Route path="assets/:id" element={<AssetDetailPage />} />
        <Route path="vulnerabilities" element={<VulnsPage />} />
        <Route path="vulnerabilities/new" element={<ProtectedRoute minRole="security_engineer"><CreateVulnPage /></ProtectedRoute>} />
        <Route path="vulnerabilities/import" element={<ProtectedRoute minRole="security_engineer"><ImportFindingsPage /></ProtectedRoute>} />
        <Route path="vulnerabilities/:id" element={<VulnDetailPage />} />
        <Route path="vapt" element={<VaptPage />} />
        <Route path="vapt/new" element={<ProtectedRoute minRole="security_manager"><CreateVaptPage /></ProtectedRoute>} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="users" element={<ProtectedRoute minRole="security_manager"><UsersPage /></ProtectedRoute>} />
        <Route path="api-keys" element={<ProtectedRoute minRole="developer"><ApiKeysPage /></ProtectedRoute>} />
        <Route path="api-docs" element={<ApiDocsPage />} />
        <Route path="audit-logs" element={<ProtectedRoute minRole="admin"><AuditLogPage /></ProtectedRoute>} />
      </Route>
    </Routes>
  );
}
