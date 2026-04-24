import { useState } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

/* ─── SVG Icons (inline, no dependency) ─────────────────── */
const icons = {
  dashboard: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>,
  assets: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/><path d="M6 18h12"/><path d="M6 14h12"/></svg>,
  vulns: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>,
  vapt: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>,
  reports: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>,
  apiKeys: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>,
  users: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
  audit: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/><path d="M10 9H8"/></svg>,
  sun: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>,
  moon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>,
  logout: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>,
  menu: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>,
  close: <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>,
  apiDocs: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M8 7h8"/><path d="M8 11h6"/></svg>,
};

const navItems = [
  { to: '/', label: 'Dashboard', icon: icons.dashboard },
  { to: '/assets', label: 'Assets', icon: icons.assets },
  { to: '/vulnerabilities', label: 'Vulnerabilities', icon: icons.vulns },
  { to: '/vapt', label: 'VAPT Calendar', icon: icons.vapt },
  { to: '/reports', label: 'Reports', icon: icons.reports },
  { to: '/api-keys', label: 'API Keys', icon: icons.apiKeys },
  { to: '/api-docs', label: 'API Docs', icon: icons.apiDocs },
];

const adminNav = [
  { to: '/users', label: 'Users & Roles', icon: icons.users, minRole: 'security_manager' },
  { to: '/audit-logs', label: 'Audit Log', icon: icons.audit, minRole: 'admin' },
];

export default function Layout() {
  const { user, logout, hasMinRole } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => { logout(); navigate('/login'); };
  const roleLabel = (role) => role?.replace(/_/g, ' ');

  const pageName = navItems.find(n => n.to === location.pathname)?.label
    || adminNav.find(n => n.to === location.pathname)?.label
    || '';

  const SidebarContent = () => (
    <>
      <div className="px-5 pb-3 pt-1">
        <div className="text-[9px] font-mono uppercase tracking-[0.2em]" style={{ color: 'var(--muted)' }}>Platform</div>
      </div>
      {navItems.map((item, idx) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.to === '/'}
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) => `flex items-center gap-3 px-5 py-2.5 text-[13px] border-l-2 transition-all ${isActive ? 'font-medium' : ''}`}
          style={({ isActive }) => ({
            color: isActive ? 'var(--accent)' : 'var(--muted)',
            borderLeftColor: isActive ? 'var(--accent)' : 'transparent',
            background: isActive ? 'rgba(74,240,160,0.06)' : 'transparent',
            animationDelay: `${idx * 0.03}s`,
          })}
        >
          <span style={{ opacity: 0.85 }}>{item.icon}</span>
          <span>{item.label}</span>
        </NavLink>
      ))}

      {adminNav.some(item => hasMinRole(item.minRole)) && (
        <>
          <div className="px-5 pt-5 pb-3">
            <div className="text-[9px] font-mono uppercase tracking-[0.2em]" style={{ color: 'var(--muted)' }}>Admin</div>
          </div>
          {adminNav.map(item =>
            hasMinRole(item.minRole) ? (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) => `flex items-center gap-3 px-5 py-2.5 text-[13px] border-l-2 transition-all ${isActive ? 'font-medium' : ''}`}
                style={({ isActive }) => ({
                  color: isActive ? 'var(--accent)' : 'var(--muted)',
                  borderLeftColor: isActive ? 'var(--accent)' : 'transparent',
                  background: isActive ? 'rgba(74,240,160,0.06)' : 'transparent',
                })}
              >
                <span style={{ opacity: 0.85 }}>{item.icon}</span>
                <span>{item.label}</span>
              </NavLink>
            ) : null
          )}
        </>
      )}
    </>
  );

  return (
    <div className="flex flex-col h-screen" style={{ background: 'var(--bg)', color: 'var(--text)' }}>
      {/* ─── Header ────────────────────────────────────── */}
      <header
        className="flex items-center justify-between px-5 py-2.5 shrink-0 animate-fade-in-down"
        style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)', boxShadow: 'var(--shadow-sm)' }}
      >
        <div className="flex items-center gap-3">
          {/* Mobile hamburger */}
          <button className="md:hidden mr-1" onClick={() => setMobileOpen(true)} style={{ color: 'var(--muted)' }}>
            {icons.menu}
          </button>

          {/* Logo */}
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center text-black font-bold text-sm"
            style={{
              background: 'linear-gradient(135deg, var(--accent), #38d98a)',
              boxShadow: '0 2px 8px rgba(74,240,160,0.3)',
            }}
          >
            V
          </div>
          <div className="hide-mobile">
            <div className="text-sm font-semibold tracking-tight" style={{ color: 'var(--text)' }}>VulnHub Manage</div>
            <div className="text-[10px] font-mono uppercase tracking-widest" style={{ color: 'var(--muted)' }}>Security Operations</div>
          </div>
        </div>

        {/* Page title breadcrumb */}
        {pageName && (
          <div className="absolute left-1/2 -translate-x-1/2 text-xs font-medium hide-mobile" style={{ color: 'var(--muted)' }}>
            {pageName}
          </div>
        )}

        <div className="flex items-center gap-3">
          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-all hover:scale-105"
            style={{ border: '1px solid var(--border)', color: 'var(--muted)' }}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? icons.sun : icons.moon}
          </button>

          {/* User Info */}
          <div className="flex items-center gap-2.5">
            {user?.avatar && (
              <img
                src={user.avatar}
                alt=""
                className="w-7 h-7 rounded-full ring-2"
                style={{ ringColor: 'var(--border)' }}
              />
            )}
            <div className="text-right hide-mobile">
              <div className="text-[12px] font-medium" style={{ color: 'var(--text)' }}>{user?.name}</div>
              <div className="text-[9px] font-mono uppercase tracking-wider" style={{ color: 'var(--muted)' }}>{roleLabel(user?.role)}</div>
            </div>
          </div>

          <button onClick={handleLogout} className="btn btn-ghost btn-sm gap-1.5" title="Sign Out">
            {icons.logout}
            <span className="hide-mobile">Sign Out</span>
          </button>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* ─── Desktop Sidebar ─────────────────────────── */}
        <nav
          className="w-52 py-4 overflow-y-auto shrink-0 animate-slide-in-left hide-mobile"
          style={{ borderRight: '1px solid var(--border)', background: 'var(--surface)' }}
        >
          <SidebarContent />
        </nav>

        {/* ─── Mobile Sidebar Overlay ──────────────────── */}
        {mobileOpen && (
          <div className="fixed inset-0 z-40 md:hidden">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
            <nav
              className="absolute left-0 top-0 bottom-0 w-64 py-4 overflow-y-auto animate-slide-in-left"
              style={{ background: 'var(--surface)', borderRight: '1px solid var(--border)', boxShadow: 'var(--shadow-lg)' }}
            >
              <div className="flex items-center justify-between px-5 pb-4 mb-2" style={{ borderBottom: '1px solid var(--border)' }}>
                <span className="text-sm font-semibold" style={{ color: 'var(--text)' }}>Navigation</span>
                <button onClick={() => setMobileOpen(false)} style={{ color: 'var(--muted)' }}>{icons.close}</button>
              </div>
              <SidebarContent />
            </nav>
          </div>
        )}

        {/* ─── Main Content ────────────────────────────── */}
        <main className="flex-1 overflow-y-auto p-6" style={{ background: 'var(--bg)' }}>
          <div className="animate-fade-in-up" key={location.pathname}>
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
