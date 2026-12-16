import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Banknote,
  Bell,
  Building2,
  ClipboardCheck,
  FilePlus2,
  FileSpreadsheet,
  HeartPulse,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Search,
  Settings,
  Stethoscope,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import api, { getApiError } from '../api/client';
import { useAuth } from '../context/useAuth';
import TideScrollBar from './TideScrollBar';
import {
  ROLE_META,
  formatIst,
  getDefaultRouteForRole,
  getOfflineDrafts,
  removeOfflineDraft,
} from '../utils/format';

const PREVIEW_ROLE_OPTIONS = [
  { username: 'desk_hosp_a', role: 'hospital_desk', label: 'Hospital Desk' },
  { username: 'mo_dr_sen', role: 'medical_officer', label: 'Medical Officer' },
  { username: 'cm_neha', role: 'claims_manager', label: 'Claims Manager' },
  { username: 'member_aarav', role: 'member', label: 'Member' },
  { username: 'admin_sys', role: 'admin', label: 'Admin' },
];

function getNavForRole(role) {
  switch (role) {
    case 'hospital_desk':
      return [
        { to: '/desk', label: 'Home', icon: LayoutDashboard },
        { to: '/preauths/new', label: 'New Request', icon: FilePlus2 },
        { to: '/preauths', label: 'Cases', icon: ClipboardCheck },
        { to: '/members', label: 'Members', icon: Search },
        { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
      ];
    case 'medical_officer':
      return [
        { to: '/review', label: 'Review Queue', icon: Stethoscope, badgeKey: 'pending' },
        { to: '/preauths', label: 'All Cases', icon: Activity },
        { to: '/members', label: 'Members', icon: Search },
        { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
      ];
    case 'claims_manager':
      return [
        { to: '/settlements', label: 'Settlements', icon: Banknote },
        { to: '/preauths', label: 'All Claims', icon: ClipboardCheck },
        { to: '/members', label: 'Members', icon: Search },
        { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
      ];
    case 'member':
      return [
        { to: '/my-cover', label: 'My Cover & E-Card', icon: QrCode },
        { to: '/hospitals', label: 'Network Hospitals', icon: Building2 },
      ];
    case 'admin':
      return [
        { to: '/admin', label: 'Setup Console', icon: Settings },
        { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
        { to: '/preauths', label: 'All Cases', icon: Activity },
        { to: '/members', label: 'Members', icon: Users },
        { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
      ];
    default:
      return [];
  }
}

function RoleBadgeIcon({ role }) {
  if (role === 'medical_officer') return <Stethoscope size={18} />;
  if (role === 'claims_manager') return <Banknote size={18} />;
  if (role === 'member') return <HeartPulse size={18} />;
  if (role === 'admin') return <Settings size={18} />;
  return <Building2 size={18} />;
}

const ROLE_QUICK_GUIDE = {
  hospital_desk: [
    '1. Search patient cover under Members or Home before admission.',
    '2. Run Check Eligibility & Preview (holds no money yet), then Submit Pre-Auth.',
    '3. Reply to Queries quickly (unanswered queries auto-reject after 48h).',
    '4. After approval, Record Admission, raise Enhancements if needed, then Discharge & upload Final Bill.',
  ],
  medical_officer: [
    '1. Review oldest-first SLA cases on the left queue (Emergency = 1h SLA, Planned = 4h).',
    '2. Click Open for Medical Review to inspect rules, room caps & overlap alerts.',
    '3. Approve, Send Query (use Quick Query templates), or Reject with clinical remarks.',
  ],
  claims_manager: [
    '1. Prepare Settlement sheets for Discharged cases with Final Bills.',
    '2. Approve prepared claims (payouts > ₹1,00,000 require a 2nd Claims Manager).',
    '3. Record NEFT/RTGS/UPI payment reference (UTR); reverse mistakes via offset rows.',
  ],
  member: [
    '1. Present your Cashless E-Card QR code at any network hospital desk.',
    '2. Track Available Sum Insured (Total minus Used and Held amounts).',
    '3. Download Approval Letters or Settlement Sheets directly under your requests.',
  ],
  admin: [
    '1. Onboard network hospitals, configure discounts/TDS, or suspend non-compliant hospitals.',
    '2. Enroll policies & members, maintain clinical/non-payable codes.',
    '3. Manage staff/member accounts & locks under Users & Locks, and version business rules.',
  ],
};

function useDismissOnOutside(ref, isOpen, onClose) {
  useEffect(() => {
    if (!isOpen) return;
    const handlePointer = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [ref, isOpen, onClose]);
}

function QuickGuideControl({ role }) {
  const [open, setOpen] = useState(false);
  const popRef = useRef(null);
  useDismissOnOutside(popRef, open, () => setOpen(false));
  const steps = ROLE_QUICK_GUIDE[role] || [];
  const label = ROLE_META[role]?.label || 'Workspace';

  return (
    <div style={{ position: 'relative' }} ref={popRef}>
      <button
        type="button"
        className="btn btn-sm btn-ghost-dark"
        onClick={() => setOpen((v) => !v)}
        aria-label="Quick workflow guide"
        title="Workflow & terms help"
      >
        <HelpCircle size={16} />
        <span className="hide-xs">Help</span>
      </button>

      {open && (
        <div className="notif-popover" style={{ width: 340 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong>{label} Quick Guide</strong>
            <button type="button" className="btn btn-sm" onClick={() => setOpen(false)} aria-label="Close guide">
              <X size={13} />
            </button>
          </div>
          <ol style={{ margin: '0 0 10px', paddingLeft: 18, fontSize: 12.5, display: 'flex', flexDirection: 'column', gap: 5 }}>
            {steps.map((s) => (
              <li key={s}>{s.replace(/^\d+\.\s*/, '')}</li>
            ))}
          </ol>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', borderTop: '1px solid var(--border)', paddingTop: 8 }}>
            <strong>Key Terms:</strong> <b>Held</b> = reserved upon approval; <b>Used</b> = paid out after settlement; <b>SLA</b> = review deadline.
          </div>
        </div>
      )}
    </div>
  );
}

function NotificationControl({ user }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const popRef = useRef(null);
  useDismissOnOutside(popRef, open, () => setOpen(false));

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get('/notifications')).data.notifications,
    enabled: Boolean(user),
    refetchInterval: 20000,
  });

  const unreadCount = notifications.filter((n) => !n.read_at).length;

  const markAllRead = async () => {
    await api.post('/notifications/read-all');
    qc.invalidateQueries({ queryKey: ['notifications'] });
  };

  return (
    <div style={{ position: 'relative' }} ref={popRef}>
      <button
        type="button"
        className="btn btn-sm btn-ghost-dark"
        onClick={() => setOpen((v) => !v)}
        aria-label="Notifications"
        title="Notifications"
      >
        <Bell size={16} />
        {unreadCount > 0 && <span className="badge badge-danger">{unreadCount}</span>}
      </button>

      {open && (
        <div className="notif-popover">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong>Notifications ({unreadCount} unread)</strong>
            <button type="button" className="btn btn-sm" onClick={markAllRead} disabled={unreadCount === 0}>
              Mark all read
            </button>
          </div>
          {notifications.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No notifications yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {notifications.map((n) => (
                <div
                  key={n.id}
                  style={{
                    padding: 8,
                    borderRadius: 8,
                    background: n.read_at ? 'var(--surface-alt)' : 'var(--primary-soft)',
                    border: '1px solid var(--border)',
                    cursor: n.preauth_id && user?.role !== 'member' ? 'pointer' : 'default',
                  }}
                  onClick={() => {
                    if (n.preauth_id && user?.role !== 'member') {
                      navigate(`/preauths/${n.preauth_id}`);
                      setOpen(false);
                    }
                  }}
                >
                  <div style={{ fontSize: 12.5, fontWeight: n.read_at ? 500 : 700 }}>{n.message}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                    {formatIst(n.created_at)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function Layout({ children }) {
  const { user, isDemoPreview, enterPreview, logout } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [offlineDrafts, setOfflineDrafts] = useState(() => getOfflineDrafts());
  const [syncMessage, setSyncMessage] = useState('');

  const role = user?.role || 'hospital_desk';
  const meta = ROLE_META[role] || ROLE_META.hospital_desk;
  const navItems = getNavForRole(role);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    const onQueueChange = () => setOfflineDrafts(getOfflineDrafts());
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('offline-drafts:changed', onQueueChange);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('offline-drafts:changed', onQueueChange);
    };
  }, []);

  const { data: moQueueData = [] } = useQuery({
    queryKey: ['preauths', 'mo-rail-counts'],
    queryFn: async () => (await api.get('/preauths', { params: { queue: 'pending' } })).data.preauths,
    enabled: role === 'medical_officer',
    refetchInterval: 25000,
  });

  const pendingCount = moQueueData.length;

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  const syncOfflineQueue = async () => {
    if (!navigator.onLine || offlineDrafts.length === 0) return;
    let synced = 0;
    let failedMsg = '';
    for (const d of offlineDrafts) {
      try {
        await api.post('/preauths', { ...d.payload, submit: true });
        removeOfflineDraft(d.local_id);
        synced += 1;
      } catch (err) {
        failedMsg = getApiError(err);
      }
    }
    setOfflineDrafts(getOfflineDrafts());
    qc.invalidateQueries({ queryKey: ['preauths'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    setSyncMessage(
      synced > 0
        ? `Synced ${synced} offline emergency request(s).${failedMsg ? ` Note: ${failedMsg}` : ''}`
        : `Sync error: ${failedMsg}`
    );
  };

  return (
    <div className="app-shell shell-vertical" data-role={role}>
      <TideScrollBar />

      {/* Single Unified, Clean Navigation Bar */}
      <header className="unified-nav-header">
        <div className="unified-nav-inner">
          {/* Left: Brand & Current Role (clickable Home) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <button
              type="button"
              className="btn btn-sm mobile-menu-btn btn-ghost-dark"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X size={17} /> : <Menu size={17} />}
            </button>
            <Link
              to={getDefaultRouteForRole(role)}
              style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, textDecoration: 'none' }}
              title="Go to role home"
            >
              <div className="brand-mark">
                <RoleBadgeIcon role={role} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14.5, color: '#ffffff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  ShieldCare • {meta.label}
                </div>
                <div style={{ fontSize: 11.5, color: '#cbd5e1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {user?.hospital_name || user?.name}
                </div>
              </div>
            </Link>
          </div>

          {/* Center: Single Clean Row of Role Links */}
          <nav className="unified-nav-links" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `unified-nav-pill ${isActive ? 'active' : ''}`}
                >
                  <Icon size={15} />
                  <span>{item.label}</span>
                  {item.badgeKey === 'pending' && pendingCount > 0 && (
                    <span className="unified-nav-count">{pendingCount}</span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          {/* Right: Compact Role Switcher (Preview), Notifications, Sign Out */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {!online && (
              <span className="badge badge-danger">
                <WifiOff size={13} /> Offline
              </span>
            )}

            {isDemoPreview && (
              <select
                aria-label="Switch preview role"
                className="preview-role-select"
                value={role}
                onChange={(e) => {
                  const chosen = PREVIEW_ROLE_OPTIONS.find((o) => o.role === e.target.value);
                  if (chosen) {
                    const u = enterPreview(chosen.username);
                    navigate(getDefaultRouteForRole(u.role));
                  }
                }}
              >
                {PREVIEW_ROLE_OPTIONS.map((opt) => (
                  <option key={opt.role} value={opt.role}>
                    Preview: {opt.label}
                  </option>
                ))}
              </select>
            )}

            <QuickGuideControl role={role} />

            <NotificationControl user={user} />

            <button type="button" className="btn btn-sm btn-ghost-dark" onClick={handleSignOut}>
              <LogOut size={14} /> <span className="hide-xs">{isDemoPreview ? 'Exit' : 'Sign out'}</span>
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Drawer */}
        {mobileMenuOpen && (
          <div className="unified-mobile-drawer">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `unified-nav-pill ${isActive ? 'active' : ''}`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <Icon size={15} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        )}
      </header>

      <main className="page-content">
        {isDemoPreview && (
          <div className="alert alert-warning" style={{ marginBottom: 14, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
            <div>
              <strong>Offline Preview Mode:</strong> Viewing sample data only. Actions here are not saved to MySQL.
            </div>
            <button type="button" className="btn btn-sm btn-primary" onClick={handleSignOut}>
              Sign In to Live Database
            </button>
          </div>
        )}
        {role === 'hospital_desk' && offlineDrafts.length > 0 && (
          <div className="alert alert-warning" style={{ marginBottom: 14, justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <strong>{offlineDrafts.length} Offline Emergency Draft(s)</strong> saved locally.
            </div>
            <button type="button" className="btn btn-sm btn-primary" disabled={!online} onClick={syncOfflineQueue}>
              {online ? 'Sync Now' : 'Offline'}
            </button>
          </div>
        )}
        {syncMessage && (
          <div className="alert alert-info" style={{ marginBottom: 14, justifyContent: 'space-between' }}>
            <span>{syncMessage}</span>
            <button type="button" className="btn btn-sm" onClick={() => setSyncMessage('')}>Dismiss</button>
          </div>
        )}
        {children}
      </main>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navItems.slice(0, 4).map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => (isActive ? 'active' : '')}>
              <Icon size={18} />
              <span>{item.label.split(' ')[0]}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
