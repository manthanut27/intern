import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Banknote,
  Building2,
  Check,
  Eye,
  EyeOff,
  HeartPulse,
  Lock,
  Settings,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { getApiError } from '../api/client';
import TideReveal from '../components/TideReveal';
import TideScrollBar from '../components/TideScrollBar';
import { ROLE_META, getDefaultRouteForRole } from '../utils/format';

const DEMO_USERS = [
  { username: 'desk_hosp_a', label: 'Apollo Desk (Hospital A)', role: 'hospital_desk' },
  { username: 'desk_hosp_b', label: 'Sunrise Desk (Hospital B)', role: 'hospital_desk' },
  { username: 'mo_dr_sen', label: 'Dr. Arjun Sen (Medical Officer)', role: 'medical_officer' },
  { username: 'cm_neha', label: 'Neha Gupta (Claims Manager 1)', role: 'claims_manager' },
  { username: 'cm_rajesh', label: 'Rajesh Khanna (Claims Manager 2)', role: 'claims_manager' },
  { username: 'member_aarav', label: 'Aarav Sharma (Member MEM-101)', role: 'member' },
  { username: 'admin_sys', label: 'System Admin', role: 'admin' },
];

const PORTAL_CARDS = [
  { role: 'hospital_desk', icon: Building2, defaultUser: 'desk_hosp_a' },
  { role: 'medical_officer', icon: Stethoscope, defaultUser: 'mo_dr_sen' },
  { role: 'claims_manager', icon: Banknote, defaultUser: 'cm_neha' },
  { role: 'member', icon: HeartPulse, defaultUser: 'member_aarav' },
  { role: 'admin', icon: Settings, defaultUser: 'admin_sys' },
];

export default function LoginPage() {
  const { login, enterPreview } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('desk_hosp_a');
  const [password, setPassword] = useState('Demo@123');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const selectDemoUser = (uname) => {
    setUsername(uname);
    setPassword('Demo@123');
    setError('');
  };

  const switchToCustomUser = () => {
    setUsername('');
    setPassword('');
    setError('');
  };

  const launchPreview = (targetUsername) => {
    const u = enterPreview(targetUsername || username || 'desk_hosp_a');
    navigate(getDefaultRouteForRole(u.role));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const u = await login(username, password);
      navigate(getDefaultRouteForRole(u.role));
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-shell">
      <TideScrollBar />

      {/* Left: Clear List of All 5 Role Portals */}
      <section className="login-showcase">
        <TideReveal direction="right">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div className="brand-mark" style={{ width: 46, height: 46 }}>
              <ShieldCheck size={24} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 25, color: '#ffffff' }}>ShieldCare Cashless TPA</h1>
              <div style={{ fontSize: 13, color: '#a7f3d0' }}>
                Click any role card to prefill its live account, or sign in with your own user.
              </div>
            </div>
          </div>
        </TideReveal>

        <TideReveal delay={60}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {PORTAL_CARDS.map(({ role, icon: Icon, defaultUser }) => {
              const meta = ROLE_META[role];
              const isSelected = DEMO_USERS.some((u) => u.username === username && u.role === role);
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => selectDemoUser(defaultUser)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '11px 14px',
                    borderRadius: 12,
                    background: isSelected ? 'rgba(16, 185, 129, 0.24)' : 'rgba(255, 255, 255, 0.08)',
                    border: '1px solid',
                    borderColor: isSelected ? '#6ee7b7' : 'rgba(255, 255, 255, 0.14)',
                    color: '#ffffff',
                    textAlign: 'left',
                    cursor: 'pointer',
                    width: '100%',
                    transition: 'background 0.16s, border-color 0.16s',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
                    <span style={{ width: 34, height: 34, borderRadius: 9, background: 'rgba(255, 255, 255, 0.14)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                      <Icon size={17} color="#6ee7b7" />
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{meta.label}</div>
                      <div style={{ fontSize: 12, color: '#cbd5e1' }}>{meta.tagline}</div>
                    </div>
                  </div>

                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 700,
                      padding: '4px 10px',
                      borderRadius: 999,
                      background: isSelected ? '#10b981' : 'rgba(255, 255, 255, 0.12)',
                      color: '#ffffff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      flexShrink: 0,
                    }}
                  >
                    {isSelected ? <><Check size={12} /> Demo Selected</> : 'Fill Demo'}
                  </span>
                </button>
              );
            })}
          </div>
        </TideReveal>
      </section>

      {/* Right: Clean Single Sign-In Card */}
      <section className="login-form-pane">
        <TideReveal delay={80} direction="scale" style={{ width: '100%', maxWidth: 420 }}>
          <div className="card" style={{ padding: 26, boxShadow: 'var(--shadow-lg)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 21, fontWeight: 800 }}>Sign in</h2>
              <span className="badge badge-success">Live MySQL</span>
            </div>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--text-muted)' }}>
              Choose a quick role account or type your own username and password.
            </p>

            {error && (
              <div className="alert alert-danger" style={{ marginBottom: 14, flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <Lock size={15} style={{ flexShrink: 0 }} />
                  <span>{error}</span>
                </div>
                <button type="button" className="btn btn-sm" onClick={() => launchPreview()}>
                  Open Offline UI Preview instead
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div className="field">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <label htmlFor="demo-select">Quick Demo Account</label>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '2px 8px', fontSize: 11.5 }}
                    onClick={switchToCustomUser}
                  >
                    Use Custom / Created User
                  </button>
                </div>
                <select
                  id="demo-select"
                  className="select"
                  value={DEMO_USERS.some((u) => u.username === username) ? username : ''}
                  onChange={(e) => {
                    if (e.target.value) selectDemoUser(e.target.value);
                    else switchToCustomUser();
                  }}
                >
                  <option value="">-- Enter custom username below --</option>
                  {DEMO_USERS.map((d) => (
                    <option key={d.username} value={d.username}>{d.label}</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="username">Username</label>
                <input
                  id="username"
                  className="input mono"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Exact Username (e.g. DESKCASH, desk_hosp_a)"
                  required
                  autoComplete="username"
                />
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Sign in with your exact <b>Username</b> (not Full Name).
                </div>
              </div>

              <div className="field">
                <label htmlFor="password">Password</label>
                <div className="input-wrap">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    className="input has-right"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    required
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    className="input-icon-btn"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <button type="submit" className="btn btn-primary" disabled={submitting} style={{ padding: '11px 16px' }}>
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '2px 0' }}>
                <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>OR</span>
                <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
              </div>

              <button type="button" className="btn" onClick={() => launchPreview()} style={{ padding: '9px 16px', fontSize: 13 }}>
                Try Offline UI Preview (No Database)
              </button>
            </form>

            <div style={{ marginTop: 14, fontSize: 12, color: 'var(--text-muted)' }}>
              Demo password: <code className="mono">Demo@123</code>
            </div>
          </div>
        </TideReveal>
      </section>
    </div>
  );
}
