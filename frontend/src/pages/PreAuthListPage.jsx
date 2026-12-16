import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/useAuth';
import { STATUS_BADGES, formatInr, formatIst } from '../utils/format';
import SlaTimerBadge from '../components/SlaTimerBadge';

const ALL_STATUSES = [
  'Draft',
  'Submitted',
  'Under review',
  'Query',
  'Rejected (no response)',
  'Approved',
  'Rejected',
  'Admitted',
  'Enhancement pending',
  'Discharged',
  'Settled',
  'Paid',
];

export default function PreAuthListPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [queueFilter, setQueueFilter] = useState(searchParams.get('queue') || '');
  const [emergencyOnly, setEmergencyOnly] = useState(searchParams.get('emergency') === '1');

  const { data: preauths = [], isLoading } = useQuery({
    queryKey: ['preauths', statusFilter, queueFilter, emergencyOnly],
    queryFn: async () => {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (queueFilter) params.queue = queueFilter;
      if (emergencyOnly) params.emergency = '1';
      return (await api.get('/preauths', { params })).data.preauths;
    },
    refetchInterval: 25000,
  });

  const applyParams = (nextStatus, nextQueue, nextEmergency) => {
    const p = {};
    if (nextStatus) p.status = nextStatus;
    if (nextQueue) p.queue = nextQueue;
    if (nextEmergency) p.emergency = '1';
    setSearchParams(p);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>
            {queueFilter === 'pending'
              ? 'Medical Officer Review Queue (Oldest First)'
              : 'Pre-Authorizations & Claims'}
          </h1>
          <p className="page-subtitle">
            {user?.role === 'hospital_desk'
              ? `Showing records for ${user.hospital_name} only`
              : user?.role === 'medical_officer'
                ? 'Sorted oldest first by submission time; breached and emergency cases highlighted'
                : 'Track pre-authorizations, enhancements, discharges, settlements, and payments'}
          </p>
        </div>
        {user?.role === 'hospital_desk' && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link className="btn btn-warning" to="/emergency">
              <ShieldAlert size={16} /> Emergency Quick
            </Link>
            <Link className="btn btn-primary" to="/preauths/new">
              + New Pre-Auth
            </Link>
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
          <div className="field" style={{ minWidth: 200 }}>
            <label>Status</label>
            <select
              className="select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setQueueFilter('');
                applyParams(e.target.value, '', emergencyOnly);
              }}
            >
              <option value="">All Statuses</option>
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="field" style={{ minWidth: 180 }}>
            <label>Queue View</label>
            <select
              className="select"
              value={queueFilter}
              onChange={(e) => {
                setQueueFilter(e.target.value);
                setStatusFilter('');
                applyParams('', e.target.value, emergencyOnly);
              }}
            >
              <option value="">All Requests</option>
              <option value="pending">Pending Decision Queue</option>
            </select>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 6, paddingBottom: 8, fontWeight: 600, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={emergencyOnly}
              onChange={(e) => {
                setEmergencyOnly(e.target.checked);
                applyParams(statusFilter, queueFilter, e.target.checked);
              }}
            />
            Emergency Only (X-06)
          </label>
        </div>
      </div>

      <div className="card">
        {isLoading ? (
          <div>Loading pre-authorizations...</div>
        ) : preauths.length === 0 ? (
          <div style={{ color: 'var(--text-muted)' }}>No pre-authorizations match the selected filters.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Pre-Auth No</th>
                  <th>Hospital</th>
                  <th>Member</th>
                  <th>Diagnosis / Proc</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>SLA Timer</th>
                  <th style={{ textAlign: 'right' }}>Estimate</th>
                  <th style={{ textAlign: 'right' }}>Held / Settled</th>
                </tr>
              </thead>
              <tbody>
                {preauths.map((pa) => (
                  <tr key={pa.id}>
                    <td>
                      <Link to={`/preauths/${pa.id}`} className="mono" style={{ fontWeight: 700 }}>
                        {pa.preauth_no}
                      </Link>
                      {Boolean(pa.latest_flagged) && (
                        <span className="badge badge-danger" style={{ marginLeft: 6 }}>
                          <AlertTriangle size={11} /> Flagged
                        </span>
                      )}
                    </td>
                    <td>{pa.hospital_name}</td>
                    <td>
                      <div>{pa.member_name}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }} className="mono">
                        {pa.member_no} • {pa.policy_no}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: 12.5 }}>{pa.diagnosis_name}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{pa.procedure_name}</div>
                    </td>
                    <td>
                      <span className={`badge ${pa.kind === 'emergency' ? 'badge-danger' : 'badge-slate'}`}>
                        {pa.kind}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${STATUS_BADGES[pa.status] || 'badge-slate'}`}>{pa.status}</span>
                      {pa.settlement_status && (
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                          Settlement: {pa.settlement_status}
                        </div>
                      )}
                    </td>
                    <td>
                      <SlaTimerBadge preauth={pa} />
                      {pa.submitted_at && (
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                          {formatIst(pa.submitted_at)}
                        </div>
                      )}
                    </td>
                    <td className="mono" style={{ textAlign: 'right' }}>
                      {pa.latest_estimate_total ? formatInr(pa.latest_estimate_total) : 'Draft'}
                    </td>
                    <td className="mono" style={{ textAlign: 'right', fontWeight: 700 }}>
                      {pa.insurer_pays ? formatInr(pa.insurer_pays) : formatInr(pa.held_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
