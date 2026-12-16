import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Clock, ShieldAlert } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/useAuth';
import { STATUS_BADGES, formatInr, formatIst } from '../utils/format';
import SlaTimerBadge from '../components/SlaTimerBadge';

export default function DashboardPage() {
  const { user } = useAuth();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [hospitalId, setHospitalId] = useState('');
  const [onlyEmergency, setOnlyEmergency] = useState(false);

  const { data: hospitalsData } = useQuery({
    queryKey: ['hospitals'],
    queryFn: async () => (await api.get('/hospitals')).data.hospitals,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard', from, to, hospitalId],
    queryFn: async () => {
      const params = {};
      if (from) params.from = from;
      if (to) params.to = to;
      if (hospitalId && user?.role !== 'hospital_desk') params.hospital_id = hospitalId;
      return (await api.get('/dashboard', { params })).data;
    },
    refetchInterval: 30000,
  });

  const metrics = data?.metrics || {};
  const pending = (data?.pending_oldest_first || []).filter((p) => !onlyEmergency || p.kind === 'emergency');

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Operational Dashboard</h1>
          <p className="page-subtitle">
            Live pre-authorization turnaround, utilization, and pending queue (figures match Reports for identical filters)
          </p>
        </div>
        {user?.role === 'hospital_desk' && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link className="btn btn-warning" to="/emergency">
              <ShieldAlert size={16} /> Emergency Quick Pre-Auth
            </Link>
            <Link className="btn btn-primary" to="/preauths/new">
              + New Pre-Auth
            </Link>
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
          <div className="field" style={{ minWidth: 160 }}>
            <label>From Date (IST)</label>
            <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="field" style={{ minWidth: 160 }}>
            <label>To Date (IST)</label>
            <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          {user?.role !== 'hospital_desk' && (
            <div className="field" style={{ minWidth: 220 }}>
              <label>Hospital</label>
              <select className="select" value={hospitalId} onChange={(e) => setHospitalId(e.target.value)}>
                <option value="">All Network Hospitals</option>
                {(hospitalsData || []).map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.code} — {h.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => {
              setFrom('');
              setTo('');
              setHospitalId('');
            }}
          >
            Reset Filters
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="card">Loading dashboard metrics...</div>
      ) : (
        <>
          <div className="grid-3" style={{ marginBottom: 16 }}>
            <div className="kpi-card">
              <div className="kpi-label">Pre-Auths Received</div>
              <div className="kpi-value mono">{metrics.preauths_received ?? 0}</div>
              <div className="kpi-sub">Approved: {metrics.approved_count ?? 0} of {metrics.decided_count ?? 0} decided</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Approval Rate</div>
              <div className="kpi-value mono">{metrics.approval_rate_pct ?? 0}%</div>
              <div className="kpi-sub">Avg Decision Time: {metrics.avg_decision_minutes ?? 0} min</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Past Decision Limit (SLA Breached)</div>
              <div className="kpi-value mono" style={{ color: metrics.past_limit_count > 0 ? 'var(--danger)' : 'var(--text)' }}>
                {metrics.past_limit_count ?? 0}
              </div>
              <div className="kpi-sub">4h planned / 1h emergency target</div>
            </div>
          </div>

          <div className="grid-2" style={{ marginBottom: 16 }}>
            <div className="kpi-card">
              <div className="kpi-label">Total Amount Approved</div>
              <div className="kpi-value mono" style={{ color: 'var(--primary)' }}>
                {formatInr(metrics.amount_approved)}
              </div>
              <div className="kpi-sub">Matches Hospital Summary report for same filter</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Total Amount Settled</div>
              <div className="kpi-value mono" style={{ color: 'var(--accent)' }}>
                {formatInr(metrics.amount_settled)}
              </div>
              <div className="kpi-sub">Insurer payable across approved settlements</div>
            </div>
          </div>

          <div className="card">
            <div className="card-title">
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Clock size={17} /> Pending Decisions Queue (Oldest First)
              </span>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={onlyEmergency}
                  onChange={(e) => setOnlyEmergency(e.target.checked)}
                />
                Emergency only
              </label>
            </div>

            {pending.length === 0 ? (
              <div style={{ color: 'var(--text-muted)' }}>No pending pre-authorizations in queue.</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Pre-Auth</th>
                      <th>Hospital</th>
                      <th>Member</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th>Submitted</th>
                      <th>SLA Timer</th>
                      <th style={{ textAlign: 'right' }}>Estimate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pending.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <Link to={`/preauths/${p.id}`} style={{ fontWeight: 700 }} className="mono">
                            {p.preauth_no}
                          </Link>
                          {Boolean(p.flagged) && (
                            <span className="badge badge-danger" style={{ marginLeft: 6 }}>
                              <AlertTriangle size={11} /> &gt;150%
                            </span>
                          )}
                        </td>
                        <td>{p.hospital_name}</td>
                        <td>
                          <div>{p.member_name}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }} className="mono">
                            {p.member_no}
                          </div>
                        </td>
                        <td>
                          <span className={`badge ${p.kind === 'emergency' ? 'badge-danger' : 'badge-slate'}`}>
                            {p.kind}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${STATUS_BADGES[p.status] || 'badge-slate'}`}>{p.status}</span>
                        </td>
                        <td style={{ fontSize: 12.5 }}>{formatIst(p.submitted_at)}</td>
                        <td>
                          <SlaTimerBadge preauth={p} />
                        </td>
                        <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                          {formatInr(p.estimate_total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
