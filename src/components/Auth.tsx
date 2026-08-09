import React, { useState } from 'react';
import { Mail, Lock, User, ChevronRight, Loader } from 'lucide-react';
import type { Profile } from '../lib/supabase';
import { signIn, signUp } from '../lib/auth';

interface AuthProps {
  initialMode: 'login' | 'register';
  onSuccess: (profile: Profile) => void;
  onNavigateToSplash: () => void;
}

export const Auth: React.FC<AuthProps> = ({ initialMode, onSuccess, onNavigateToSplash }) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);

  // Form State
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email || !password) {
      setError('Please fill in all credentials.');
      return;
    }
    if (mode === 'register') {
      if (!fullName) {
        setError('Please enter your full name.');
        return;
      }
      if (!agreeTerms) {
        setError('You must agree to the Terms & Privacy Policy.');
        return;
      }
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const { profile } = await signIn(email, password);
        onSuccess(profile);
      } else {
        const { profile } = await signUp(email, password, fullName);
        onSuccess(profile);
      }
    } catch (err: any) {
      setError(err.message ?? 'An unexpected error occurred.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="scroll-view" style={{
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      minHeight: '100%'
    }}>
      {/* Top Navigation */}
      <div style={{ display: 'flex', justifyContent: 'flex-start', marginTop: '10px' }}>
        <button
          onClick={onNavigateToSplash}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--text-secondary)',
            fontSize: '14px',
            fontWeight: 500,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '4px'
          }}
        >
          ← Back
        </button>
      </div>

      {/* Main Content Area */}
      <div style={{ margin: '30px 0' }}>
        <h1 style={{
          fontSize: '28px',
          fontWeight: 800,
          textAlign: 'center',
          marginBottom: '8px',
          lineHeight: '1.2'
        }}>
          {mode === 'register' ? 'Create your account' : 'Welcome Back'}
        </h1>
        <p style={{
          fontSize: '14px',
          color: 'var(--text-secondary)',
          textAlign: 'center',
          marginBottom: '28px'
        }}>
          {mode === 'register'
            ? 'Sign up to join your team\'s inventory management.'
            : 'Enter your credentials to access your dashboard.'}
        </p>

        {error && (
          <div style={{
            background: 'var(--status-danger-bg)',
            color: 'var(--status-danger)',
            padding: '12px 16px',
            borderRadius: '12px',
            fontSize: '13px',
            marginBottom: '20px',
            textAlign: 'center',
            border: '1px solid rgba(234, 84, 85, 0.2)'
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <div className="glass-input-group">
              <label className="glass-input-label">Full Name</label>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <User size={18} color="var(--text-muted)" style={{ position: 'absolute', left: '16px' }} />
                <input
                  type="text"
                  className="glass-input"
                  placeholder="e.g. Jai Doshi"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  style={{ width: '100%', paddingLeft: '46px' }}
                  disabled={loading}
                />
              </div>
            </div>
          )}

          <div className="glass-input-group">
            <label className="glass-input-label">Email Address</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Mail size={18} color="var(--text-muted)" style={{ position: 'absolute', left: '16px' }} />
              <input
                type="email"
                className="glass-input"
                placeholder="email@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={{ width: '100%', paddingLeft: '46px' }}
                disabled={loading}
              />
            </div>
          </div>

          <div className="glass-input-group">
            <label className="glass-input-label">{mode === 'register' ? 'Create Password' : 'Password'}</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Lock size={18} color="var(--text-muted)" style={{ position: 'absolute', left: '16px' }} />
              <input
                type="password"
                className="glass-input"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ width: '100%', paddingLeft: '46px' }}
                disabled={loading}
              />
            </div>
          </div>

          {mode === 'register' && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              marginTop: '8px',
              marginBottom: '24px'
            }}>
              <input
                type="checkbox"
                id="terms"
                checked={agreeTerms}
                onChange={(e) => setAgreeTerms(e.target.checked)}
                style={{ accentColor: 'var(--primary-accent)', width: '18px', height: '18px', cursor: 'pointer' }}
              />
              <label htmlFor="terms" style={{ fontSize: '13px', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                I agree to the <span style={{ color: 'var(--primary-accent)', fontWeight: 500 }}>Terms</span> and{' '}
                <span style={{ color: 'var(--primary-accent)', fontWeight: 500 }}>Privacy Policy</span>.
              </label>
            </div>
          )}

          <button
            type="submit"
            className="btn-primary"
            style={{ width: '100%', marginTop: '12px', opacity: loading ? 0.7 : 1 }}
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} />
                <span>{mode === 'register' ? 'Creating account…' : 'Signing in…'}</span>
              </>
            ) : (
              <>
                <span>{mode === 'register' ? 'Create Account' : 'Sign In'}</span>
                <ChevronRight size={18} />
              </>
            )}
          </button>
        </form>
      </div>

      {/* Bottom Switcher */}
      <div style={{ textAlign: 'center', fontSize: '13px', color: 'var(--text-secondary)', paddingBottom: '10px' }}>
        {mode === 'register' ? (
          <>
            Already have an account?{' '}
            <span
              onClick={() => { setMode('login'); setError(''); }}
              style={{ color: 'var(--primary-accent)', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' }}
            >
              Sign In
            </span>
          </>
        ) : (
          <>
            Don&apos;t have an account?{' '}
            <span
              onClick={() => { setMode('register'); setError(''); }}
              style={{ color: 'var(--primary-accent)', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' }}
            >
              Sign Up
            </span>
          </>
        )}
      </div>
    </div>
  );
};
