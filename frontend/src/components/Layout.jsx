import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Bell,
  Building2,
  ClipboardCheck,
  FilePlus2,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Search,
  Settings,
  ShieldAlert,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import api, { getApiError } from '../api/client';
import { useAuth } from '../context/useAuth';
import {
  ROLE_LABELS,
  formatIst,
  getOfflineDrafts,
  removeOfflineDraft,
} from '../utils/format';

function getNavForRole(role) {
  switch (role) {
    case 'hospital_desk':
      return [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/preauths/new', label: 'New Pre-Auth', icon: FilePlus2 },
        { to: '/emergency', label: 'Emergency Quick', icon: ShieldAlert },
        { to: '/preauths', label: 'Pre-Auths', icon: ClipboardCheck },
        { to: '/members', label: 'Member Search', icon: Search },
        { to: '/hospitals', label: 'Hospitals', icon: Building2 },
        { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
      ];
    case 'medical_officer':
      return [
        { to: '/preauths?queue=pending', label: 'Review Queue', icon: ClipboardCheck },
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/preauths', label: 'All Pre-Auths', icon: Activity },
        { to: '/members', label: 'Member Search', icon: Search },
        { to: '/hospitals', label: 'Hospitals', icon: Building2 },
        { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
      ];
    case 'claims_manager':
      return [
        { to: '/preauths?status=Discharged', label: 'Pending Settlement', icon: ClipboardCheck },
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/preauths', label: 'All Pre-Auths', icon: Activity },
        { to: '/members', label: 'Member Search', icon: Search },
        { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
      ];
    case 'member':
      return [
        { to: '/my-cover', label: 'My Cover & E-Card', icon: QrCode },
        { to: '/hospitals', label: 'Network Hospitals', icon: Building2 },
      ];
    case 'admin':
      return [
        { to: '/admin', label: 'Admin Console', icon: Settings },
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/preauths', label: 'All Pre-Auths', icon: Activity },
        { to: '/members', label: 'Member Search', icon: Users },
        { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
      ];
    default:
      return [];
  }
}

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [offlineDrafts, setOfflineDrafts] = useState(() => getOfflineDrafts());
  const [syncMessage, setSyncMessage] = useState('');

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

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => (await api.get('/notifications')).data.notifications,
    enabled: Boolean(user),
    refetchInterval: 20000,
  });

  const notifications = notifData || [];
  const unreadCount = notifications.filter((n) => !n.read_at).length;

  const markAllRead = async () => {
    await api.post('/notifications/read-all');
    qc.invalidateQueries({ queryKey: ['notifications'] });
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
        ? `Synced ${synced} offline emergency request(s) using server receipt time.${failedMsg ? ` Note: ${failedMsg}` : ''}`
        : `Sync error: ${failedMsg}`
    );
  };

  const navItems = getNavForRole(user?.role);

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">SC</div>
          <div style={{ flex: 1 }}>
            <div className="brand-title">ShieldCare TPA</div>
            <div className="brand-sub">Cashless Pre-Auth</div>
          </div>
          <button
            type="button"
            className="btn btn-sm mobile-menu-btn"
            style={{ background: 'transparent', color: '#cbd5e1', borderColor: '#334155' }}
            onClick={() => setSidebarOpen(false)}
          >
            <X size={16} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div style={{ color: '#fff', fontWeight: 600 }}>{user?.name}</div>
          <div>{ROLE_LABELS[user?.role] || user?.role}</div>
          {user?.hospital_name && <div style={{ marginTop: 2, color: '#5eead4' }}>{user.hospital_name}</div>}
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn btn-sm mobile-menu-btn"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <span className="badge badge-teal">{ROLE_LABELS[user?.role]}</span>
            {user?.hospital_code && (
              <span className="badge badge-slate">
                {user.hospital_code} — {user.hospital_name}
              </span>
            )}
          </div>

          <div className="topbar-right">
            {!online && (
              <span className="badge badge-danger">
                <WifiOff size={13} /> Offline
              </span>
            )}

            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
              >
                <Bell size={16} />
                {unreadCount > 0 && <span className="badge badge-danger">{unreadCount}</span>}
              </button>

              {notifOpen && (
                <div className="notif-popover">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong>Notifications</strong>
                    <button type="button" className="btn btn-sm" onClick={markAllRead}>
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
                            cursor: n.preauth_id ? 'pointer' : 'default',
                          }}
                          onClick={() => {
                            if (n.preauth_id && user?.role !== 'member') {
                              navigate(`/preauths/${n.preauth_id}`);
                              setNotifOpen(false);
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

            <button
              type="button"
              className="btn btn-sm"
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
            >
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </header>

        <main className="page-content">
          {user?.role === 'hospital_desk' && offlineDrafts.length > 0 && (
            <div className="alert alert-warning" style={{ marginBottom: 14, justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <strong>{offlineDrafts.length} Offline Emergency Draft(s)</strong> saved on this device (48-hour rule uses server receipt time on sync).
              </div>
              <button type="button" className="btn btn-sm btn-primary" disabled={!online} onClick={syncOfflineQueue}>
                {online ? 'Sync Now' : 'Waiting for connection...'}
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
      </div>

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
