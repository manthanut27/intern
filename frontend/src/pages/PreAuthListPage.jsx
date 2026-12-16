import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Search, ShieldAlert, X } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/useAuth';
import { STATUS_BADGES, formatInr, formatIst } from '../utils/format';
import SlaTimerBadge from '../components/SlaTimerBadge';

const QUICK_CHIPS = [
  { id: '', label: 'All', kind: 'all' },
  { id: 'pending', label: 'Pending Review', kind: 'queue' },
  { id: 'Query', label: 'Query', kind: 'status' },
  { id: 'Approved', label: 'Approved', kind: 'status' },
  { id: 'Admitted', label: 'Admitted', kind: 'status' },
  { id: 'Discharged', label: 'Discharged', kind: 'status' },
  { id: 'Settled', label: 'Settled', kind: 'status' },
  { id: 'Paid', label: 'Paid', kind: 'status' },
];

export default function PreAuthListPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [queueFilter, setQueueFilter] = useState(searchParams.get('queue') || '');
  const [emergencyOnly, setEmergencyOnly] = useState(searchParams.get('emergency') === '1');
  const [searchText, setSearchText] = useState('');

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

  const selectChip = (chip) => {
    if (chip.kind === 'queue') {
      setQueueFilter(chip.id);
      setStatusFilter('');
      applyParams('', chip.id, emergencyOnly);
    } else {
      setStatusFilter(chip.id);
      setQueueFilter('');
      applyParams(chip.id, '', emergencyOnly);
    }
  };

  const q = searchText.trim().toLowerCase();
  const visiblePreauths = q
    ? preauths.filter(
        (pa) =>
          pa.preauth_no.toLowerCase().includes(q) ||
          pa.member_name.toLowerCase().includes(q) ||
          pa.member_no.toLowerCase().includes(q) ||
          pa.hospital_name.toLowerCase().includes(q) ||
          pa.diagnosis_name.toLowerCase().includes(q)
      )
    : preauths;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>{queueFilter === 'pending' ? 'Pending Review Queue' : 'All Cases'}</h1>
          <p className="page-subtitle">
            {user?.role === 'hospital_desk'
              ? `Showing cases for ${user.hospital_name}`
              : 'Search by case ID, patient, hospital, or filter by stage'}
          </p>
        </div>
        {user?.role === 'hospital_desk' && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link className="btn btn-warning btn-sm" to="/emergency">
              <ShieldAlert size={15} /> Emergency (1h)
            </Link>
            <Link className="btn btn-primary btn-sm" to="/preauths/new">
              + New Request
            </Link>
          </div>
        )}
      </div>

      <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="input-wrap" style={{ flex: 1, minWidth: 220 }}>
            <Search size={15} className="input-icon-left" />
            <input
              className="input has-left has-right"
              placeholder="Search PA number, patient name, member ID, hospital..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            {searchText && (
              <button type="button" className="input-icon-btn" onClick={() => setSearchText('')} aria-label="Clear search">
                <X size={14} />
              </button>
            )}
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 13, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={emergencyOnly}
              onChange={(e) => {
                setEmergencyOnly(e.target.checked);
                applyParams(statusFilter, queueFilter, e.target.checked);
              }}
            />
            Emergency Only
          </label>

          {(searchText || statusFilter || queueFilter || emergencyOnly) && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setSearchText('');
                setStatusFilter('');
                setQueueFilter('');
                setEmergencyOnly(false);
                setSearchParams({});
              }}
            >
              Reset Filters
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {QUICK_CHIPS.map((chip) => {
              const active =
                chip.kind === 'queue'
                  ? queueFilter === chip.id
                  : chip.kind === 'status'
                    ? statusFilter === chip.id
                    : !statusFilter && !queueFilter;
              return (
                <button
                  key={chip.label}
                  type="button"
                  className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                  onClick={() => selectChip(chip)}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Showing <strong>{visiblePreauths.length}</strong> of {preauths.length}
          </span>
        </div>
      </div>

      <div className="card">
        {isLoading ? (
          <div>Loading cases...</div>
        ) : visiblePreauths.length === 0 ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, color: 'var(--text-muted)' }}>
            <span>No cases match your current search or filter.</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setSearchText('');
                setStatusFilter('');
                setQueueFilter('');
                setEmergencyOnly(false);
                setSearchParams({});
              }}
            >
              Show All Cases
            </button>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Case No</th>
                  <th>Hospital</th>
                  <th>Member</th>
                  <th>Diagnosis / Procedure</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>SLA Timer</th>
                  <th style={{ textAlign: 'right' }}>Estimate</th>
                  <th style={{ textAlign: 'right' }}>Held / Settled</th>
                </tr>
              </thead>
              <tbody>
                {visiblePreauths.map((pa) => (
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
