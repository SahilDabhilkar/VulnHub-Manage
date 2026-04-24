import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';

function FloatingParticles() {
  const particles = useMemo(() =>
    Array.from({ length: 18 }).map((_, i) => ({
      id: i,
      size: 60 + Math.random() * 200,
      left: `${Math.random() * 100}%`,
      top: `${Math.random() * 100}%`,
      delay: `${Math.random() * 6}s`,
      duration: `${6 + Math.random() * 8}s`,
      color: ['var(--accent)', 'var(--accent2)', 'var(--purple)'][i % 3],
    }))
  , []);

  return (
    <div className="login-bg">
      {particles.map(p => (
        <div
          key={p.id}
          className="particle"
          style={{
            width: p.size, height: p.size,
            left: p.left, top: p.top,
            background: p.color,
            animationDelay: p.delay,
            animationDuration: p.duration,
          }}
        />
      ))}
    </div>
  );
}

export default function LoginPage() {
  const [error, setError] = useState('');
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const { login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    api.getConfig()
      .then(setConfig)
      .catch(() => setError('Failed to load auth config'))
      .finally(() => setLoading(false));
  }, []);

  const handleGoogleCallback = useCallback(async (response) => {
    setError('');
    try {
      const data = await api.googleLogin(response.credential);
      login(data.token, data.user);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Login failed');
    }
  }, [login, navigate]);

  useEffect(() => {
    if (!config?.google_client_id || config.google_client_id === 'YOUR_GOOGLE_CLIENT_ID') return;
    const initGoogle = () => {
      if (window.google?.accounts?.id) {
        window.google.accounts.id.initialize({ client_id: config.google_client_id, callback: handleGoogleCallback });
        window.google.accounts.id.renderButton(
          document.getElementById('google-signin-btn'),
          { theme: 'filled_black', size: 'large', width: 300, text: 'signin_with', shape: 'rectangular' }
        );
      }
    };
    if (window.google?.accounts?.id) {
      initGoogle();
    } else {
      const interval = setInterval(() => {
        if (window.google?.accounts?.id) { clearInterval(interval); initGoogle(); }
      }, 100);
      return () => clearInterval(interval);
    }
  }, [config, handleGoogleCallback]);

  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative">
      <FloatingParticles />

      {/* Login Card */}
      <div
        className="glass-strong rounded-2xl p-10 max-w-md w-full text-center relative z-10 animate-scale-in"
        style={{ boxShadow: 'var(--shadow-lg)' }}
      >
        {/* Logo */}
        <div className="flex justify-center mb-6">
          <div
            className="w-14 h-14 rounded-xl flex items-center justify-center text-black font-bold text-2xl animate-float"
            style={{
              background: 'linear-gradient(135deg, var(--accent), #38d98a)',
              boxShadow: '0 4px 20px rgba(74,240,160,0.3)',
            }}
          >
            V
          </div>
        </div>

        <div className="font-mono text-[11px] uppercase tracking-[0.25em] mb-3 animate-fade-in stagger-1" style={{ color: 'var(--accent)' }}>
          VulnHub Manage
        </div>
        <h1 className="text-2xl font-semibold mb-2 animate-fade-in stagger-2" style={{ color: 'var(--text)' }}>
          Security Operations Platform
        </h1>
        <p className="text-sm mb-8 animate-fade-in stagger-3" style={{ color: 'var(--muted)' }}>
          Sign in with your company Google account
        </p>

        {error && (
          <div className="rounded-lg p-3 text-xs mb-6 border text-left animate-fade-in" style={{ background: 'rgba(240,90,74,0.1)', borderColor: 'rgba(240,90,74,0.3)', color: '#f07a6a' }}>
            {error}
          </div>
        )}

        <div className="animate-fade-in stagger-4">
          {loading ? (
            <div className="flex justify-center py-3">
              <div className="spinner" style={{ width: '24px', height: '24px' }} />
            </div>
          ) : config?.google_client_id && config.google_client_id !== 'YOUR_GOOGLE_CLIENT_ID' ? (
            <div className="flex justify-center" id="google-signin-btn" />
          ) : (
            <div className="rounded-lg p-4 border text-xs text-left" style={{ background: 'rgba(240,184,74,0.08)', borderColor: 'rgba(240,184,74,0.2)', color: '#f0c86a' }}>
              <strong>Google OAuth not configured.</strong><br /><br />
              Set <code className="font-mono px-1 rounded" style={{ background: 'var(--surface2)' }}>GOOGLE_CLIENT_ID</code> in your <code className="font-mono px-1 rounded" style={{ background: 'var(--surface2)' }}>.env</code> file and restart the server.
            </div>
          )}
        </div>

        <div className="mt-6"></div>

        {/* Security badges */}
        <div className="flex justify-center gap-4 mt-6 animate-fade-in stagger-6">
          {['OWASP', 'RBAC', 'E2E Encrypted'].map(label => (
            <span key={label} className="text-[9px] font-mono uppercase tracking-wider px-2 py-1 rounded" style={{ background: 'var(--surface2)', color: 'var(--muted)', border: '1px solid var(--border)' }}>
              {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
