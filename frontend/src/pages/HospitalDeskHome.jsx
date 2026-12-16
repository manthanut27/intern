import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  FilePlus2,
  Search,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/useAuth';
import CoverBar from '../components/CoverBar';
import SlaTimerBadge from '../components/SlaTimerBadge';
import TideReveal from '../components/TideReveal';
import { STATUS_BADGES, formatInr, formatIst } from '../utils/format';

const TABS = [
  { id: 'action', label: 'Needs Your Action' },
  { id: 'inpatient', label: 'In-Patient' },
  { id: 'waiting', label: 'Waiting on TPA' },
  { id: 'done', label: 'Settled / Closed' },
];

function getDeskActionLabel(status) {
  if (status === 'Query') return 'Reply to Query';
  if (status === 'Draft') return 'Edit & Submit';
  if (status === 'Approved') return 'Record Admission';
  if (status === 'Admitted') return 'Enhance / Discharge';
  if (status === 'Discharged') return 'Submit Final Bill';
  return 'Open';
}

export default function HospitalDeskHome() {
  const { user } = useAuth();
  const [memberQuery, setMemberQuery] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState(null);
  const [tab, setTab] = useState('action');

  const { data: dashData } = useQuery({
    queryKey: ['dashboard', 'desk-home'],
    queryFn: async () => (await api.get('/dashboard')).data,
    refetchInterval: 30000,
  });

  const { data: preauths = [], isLoading: loadingCases } = useQuery({
    queryKey: ['preauths', 'desk-all'],
    queryFn: async () => (await api.get('/preauths')).data.preauths,
    refetchInterval: 25000,
  });

  const { data: members = [], isLoading: loadingMembers } = useQuery({
    queryKey: ['members', 'desk-checkin', memberQuery],
    queryFn: async () => (await api.get('/members', { params: { q: memberQuery } })).data.members,
    enabled: memberQuery.trim().length > 0,
  });

  const selectedMember = members.find((m) => m.member.id === selectedMemberId) || members[0] || null;
  const metrics = dashData?.metrics || {};

  const buckets = {
    action: preauths.filter(
      (p) => ['Query', 'Draft', 'Approved'].includes(p.status) || (p.status === 'Discharged' && !p.settlement_status)
    ),
    inpatient: preauths.filter((p) => ['Admitted', 'Enhancement pending'].includes(p.status)),
    waiting: preauths.filter((p) => ['Submitted', 'Under review'].includes(p.status) || (p.status === 'Discharged' && p.settlement_status)),
    done: preauths.filter((p) => ['Settled', 'Paid', 'Rejected', 'Rejected (no response)'].includes(p.status)),
  };

  const activeList = buckets[tab] || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Focused Hero Header */}
      <TideReveal>
        <section className="desk-hero">
          <div>
            <div style={{ fontSize: 12, color: '#ccfbf1', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              {user?.hospital_code || 'HOSP'} • Hospital Cashless Desk
            </div>
            <h1 style={{ margin: '4px 0 2px', fontSize: 22 }}>{user?.hospital_name || 'Hospital Admission Desk'}</h1>
            <p style={{ margin: 0, fontSize: 13, color: '#e6fffa' }}>
              Check member cover, submit planned or emergency requests, and track active admissions.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link to="/emergency" className="btn btn-warning">
              <ShieldAlert size={16} /> Emergency (1h)
            </Link>
            <Link to="/preauths/new" className="btn" style={{ background: '#ffffff', color: '#047857', borderColor: '#ffffff' }}>
              <FilePlus2 size={16} /> New Pre-Auth
            </Link>
          </div>
        </section>
      </TideReveal>

      {/* Instant Patient Check-In */}
      <TideReveal delay={50}>
        <section className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              <UserCheck size={17} color="var(--primary)" /> Quick Patient Lookup
            </div>
            <Link to="/members" style={{ fontSize: 12.5, fontWeight: 600 }}>
              All Members <ArrowRight size={13} style={{ verticalAlign: '-2px' }} />
            </Link>
          </div>

          <div className="input-wrap">
            <Search size={16} className="input-icon-left" />
            <input
              className="input has-left has-right"
              placeholder="Search Member ID (MEM-101), Policy No, Name, or Mobile..."
              value={memberQuery}
              onChange={(e) => {
                setMemberQuery(e.target.value);
                setSelectedMemberId(null);
              }}
            />
            {memberQuery && (
              <button
                type="button"
                className="input-icon-btn"
                onClick={() => {
                  setMemberQuery('');
                  setSelectedMemberId(null);
                }}
                aria-label="Clear member search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {memberQuery.trim().length > 0 && (
            <div style={{ marginTop: 12 }}>
              {loadingMembers ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Searching...</div>
              ) : members.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No matching member found.</div>
              ) : (
                <div className="grid-2" style={{ alignItems: 'start' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {members.slice(0, 4).map((m) => (
                      <button
                        key={m.member.id}
                        type="button"
                        onClick={() => setSelectedMemberId(m.member.id)}
                        style={{
                          textAlign: 'left',
                          padding: 10,
                          borderRadius: 8,
                          border: '1px solid',
                          borderColor: selectedMember?.member.id === m.member.id ? 'var(--primary)' : 'var(--border)',
                          background: selectedMember?.member.id === m.member.id ? 'var(--primary-soft)' : 'var(--surface)',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong>{m.member.name}</strong>
                          <span className={`badge ${m.policy.status === 'Active' ? 'badge-success' : 'badge-danger'}`}>
                            {m.policy.status}
                          </span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {m.member.member_no} • Avail: <strong className="mono">{formatInr(m.cover.available)}</strong>
                        </div>
                      </button>
                    ))}
                  </div>

                  {selectedMember && (
                    <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 12, background: 'var(--surface-alt)' }}>
                      <CoverBar cover={selectedMember.cover} policy={selectedMember.policy} />
                      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                        <Link to={`/preauths/new?memberId=${selectedMember.member.id}`} className="btn btn-primary btn-sm">
                          <FilePlus2 size={14} /> Planned Pre-Auth
                        </Link>
                        <Link to={`/emergency?memberId=${selectedMember.member.id}`} className="btn btn-warning btn-sm">
                          <ShieldAlert size={14} /> Emergency Pre-Auth
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </TideReveal>

      {/* Clean 4-Metric Bar */}
      <TideReveal delay={90}>
        <section className="grid-4">
          <div className="kpi-card warning-left">
            <div className="kpi-label">Needs Action</div>
            <div className="kpi-value mono">{buckets.action.length}</div>
            <div className="kpi-sub">Queries, drafts, admissions &amp; bills</div>
          </div>
          <div className="kpi-card accent-left">
            <div className="kpi-label">In-Patient</div>
            <div className="kpi-value mono">{buckets.inpatient.length}</div>
            <div className="kpi-sub">Admitted / enhancement pending</div>
          </div>
          <div className="kpi-card accent-left">
            <div className="kpi-label">Total Approved</div>
            <div className="kpi-value mono" style={{ color: 'var(--primary)' }}>{formatInr(metrics.amount_approved)}</div>
            <div className="kpi-sub">{metrics.approved_count ?? 0} of {metrics.preauths_received ?? 0} filed</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Settled Payouts</div>
            <div className="kpi-value mono" style={{ color: 'var(--accent)' }}>{formatInr(metrics.amount_settled)}</div>
            <div className="kpi-sub">Approved settlements</div>
          </div>
        </section>
      </TideReveal>

      {/* Single Clean Tabbed Worklist */}
      <TideReveal delay={130}>
        <section className="card">
          <div className="tabs">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`tab-btn ${tab === t.id ? 'active' : ''}`}
                onClick={() => setTab(t.id)}
              >
                {t.label} ({buckets[t.id].length})
              </button>
            ))}
          </div>

          {loadingCases ? (
            <div style={{ color: 'var(--text-muted)' }}>Loading cases...</div>
          ) : activeList.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No cases in this tab right now.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Case</th>
                    <th>Patient</th>
                    <th>Diagnosis</th>
                    <th>Status</th>
                    <th>SLA / Submitted</th>
                    <th style={{ textAlign: 'right' }}>Amount</th>
                    <th>Next Step</th>
                  </tr>
                </thead>
                <tbody>
                  {activeList.map((pa) => (
                    <tr key={pa.id}>
                      <td>
                        <Link to={`/preauths/${pa.id}`} className="mono" style={{ fontWeight: 700 }}>
                          {pa.preauth_no}
                        </Link>
                        {pa.kind === 'emergency' && <span className="badge badge-danger" style={{ marginLeft: 6 }}>1h</span>}
                      </td>
                      <td>
                        <strong>{pa.member_name}</strong>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }} className="mono">{pa.member_no}</div>
                      </td>
                      <td style={{ fontSize: 12.5 }}>{pa.diagnosis_name}</td>
                      <td>
                        <span className={`badge ${STATUS_BADGES[pa.status] || 'badge-slate'}`}>{pa.status}</span>
                      </td>
                      <td>
                        <SlaTimerBadge preauth={pa} />
                        {pa.submitted_at && (
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{formatIst(pa.submitted_at)}</div>
                        )}
                      </td>
                      <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {formatInr(pa.held_amount > 0 ? pa.held_amount : pa.latest_estimate_total)}
                      </td>
                      <td>
                        <Link to={`/preauths/${pa.id}`} className="btn btn-sm btn-primary">
                          {getDeskActionLabel(pa.status)}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </TideReveal>
    </div>
  );
}
