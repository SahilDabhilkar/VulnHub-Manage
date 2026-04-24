import { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('vulnhub_token');
    if (token) {
      api.getMe()
        .then((data) => setUser(data.user))
        .catch(() => {
          localStorage.removeItem('vulnhub_token');
          setUser(null);
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = (token, userData) => {
    localStorage.setItem('vulnhub_token', token);
    setUser(userData);
  };

  const logout = () => {
    localStorage.removeItem('vulnhub_token');
    setUser(null);
  };

  // Role checks
  const ROLE_LEVELS = { admin: 5, security_manager: 4, security_engineer: 3, developer: 2, readonly: 1 };
  const hasMinRole = (minRole) => (ROLE_LEVELS[user?.role] || 0) >= (ROLE_LEVELS[minRole] || 0);
  const isAdmin = () => user?.role === 'admin';
  const canWrite = () => hasMinRole('developer');
  const canManageVulns = () => hasMinRole('security_engineer');
  const canManageUsers = () => hasMinRole('admin');

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, hasMinRole, isAdmin, canWrite, canManageVulns, canManageUsers }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
