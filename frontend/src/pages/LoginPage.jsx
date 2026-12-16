import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { getApiError } from '../api/client';

const DEMO_USERS = [
  { username: 'desk_hosp_a', label: 'Apollo Desk (Hospital A)', role: 'Hospital Desk' },
  { username: 'desk_hosp_b', label: 'Sunrise Desk (Hospital B)', role: 'Hospital Desk' },
  { username: 'mo_dr_sen', label: 'Dr. Arjun Sen', role: 'Medical Officer' },
  { username: 'cm_neha', label: 'Neha Gupta (Manager 1)', role: 'Claims Manager' },
  { username: 'cm_rajesh', label: 'Rajesh Khanna (Manager 2)', role: 'Claims Manager' },
  { username: 'member_aarav', label: 'Aarav Sharma (MEM-101)', role: 'Member' },
  { username: 'admin_sys', label: 'System Admin', role: 'Admin' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const u = await login(username, password);
      if (u.role === 'member') navigate('/my-cover');
      else if (u.role === 'admin') navigate('/admin');
      else if (u.role === 'medical_officer') navigate('/preauths?queue=pending');
      else if (u.role === 'claims_manager') navigate('/preauths?status=Discharged');
      else navigate('/dashboard');
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 18, background: 'linear-gradient(135deg, #f0fdfa 0%, #f1f5f9 100%)' }}>
      <div style={{ width: '100%', maxWidth: 480, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card" style={{ padding: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
            <div className="brand-mark" style={{ width: 42, height: 42 }}>
              <ShieldCheck size={22} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 20 }}>ShieldCare Cashless Pre-Auth</h1>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Health Insurance Pre-Authorization, Enhancements &amp; Claims Settlement
              </div>
            </div>
          </div>

          {error && (
            <div className="alert alert-danger" style={{ marginBottom: 14 }}>
              <Lock size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="field">
              <label htmlFor="username">Username</label>
              <input
                id="username"
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                required
                autoComplete="username"
              />
            </div>

            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                required
                autoComplete="current-password"
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={submitting} style={{ padding: '10px 16px' }}>
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div style={{ marginTop: 14, fontSize: 12, color: 'var(--text-muted)' }}>
            Security policy: Account locks for 15 minutes after 5 failed passwords; sessions expire after 30 minutes of inactivity.
          </div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>
            Demo Accounts (Password: <code className="mono">Demo@123</code>)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: 6 }}>
            {DEMO_USERS.map((d) => (
              <button
                key={d.username}
                type="button"
                className="btn btn-sm"
                style={{ justifyContent: 'flex-start', textAlign: 'left', flexDirection: 'column', alignItems: 'flex-start', gap: 1 }}
                onClick={() => {
                  setUsername(d.username);
                  setPassword('Demo@123');
                  setError('');
                }}
              >
                <span style={{ fontWeight: 700, fontSize: 12 }}>{d.label}</span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {d.role} • {d.username}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
