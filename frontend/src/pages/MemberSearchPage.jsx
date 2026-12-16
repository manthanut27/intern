import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FilePlus2, Search, ShieldAlert, X } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/useAuth';
import CoverBar from '../components/CoverBar';
import WaitingTimeline from '../components/WaitingTimeline';
import { STATUS_BADGES, formatDateOnly, formatInr } from '../utils/format';

export default function MemberSearchPage() {
  const { user } = useAuth();
  const [queryText, setQueryText] = useState('');
  const [selectedId, setSelectedId] = useState(null);

  const { data: listData, isLoading } = useQuery({
    queryKey: ['members', queryText],
    queryFn: async () => (await api.get('/members', { params: { q: queryText } })).data.members,
  });

  const members = listData || [];
  const effectiveSelectedId =
    selectedId && members.some((m) => m.member.id === selectedId)
      ? selectedId
      : members[0]?.member?.id || null;

  const { data: detailData } = useQuery({
    queryKey: ['member-detail', effectiveSelectedId],
    queryFn: async () => (await api.get(`/members/${effectiveSelectedId}`)).data,
    enabled: Boolean(effectiveSelectedId),
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Member &amp; Cover Search</h1>
          <p className="page-subtitle">
            Search by policy number, member ID, name, or mobile. Held balance aggregates across all hospitals.
          </p>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 10 }}>
          <div className="input-wrap" style={{ flex: 1 }}>
            <Search size={16} className="input-icon-left" />
            <input
              className="input has-left has-right"
              placeholder="Search MEM-101, POL-FAM-001, Aarav Sharma, or 9876543210..."
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
            />
            {queryText && (
              <button type="button" className="input-icon-btn" onClick={() => setQueryText('')} aria-label="Clear search">
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="card-title">Matching Members ({members.length})</div>
          {isLoading ? (
            <div>Searching...</div>
          ) : members.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              No members found for &ldquo;{queryText}&rdquo;.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {members.map((m) => (
                <div
                  key={m.member.id}
                  onClick={() => setSelectedId(m.member.id)}
                  style={{
                    border: '1px solid',
                    borderColor: effectiveSelectedId === m.member.id ? 'var(--primary)' : 'var(--border)',
                    background: effectiveSelectedId === m.member.id ? 'var(--primary-soft)' : 'var(--surface)',
                    borderRadius: 8,
                    padding: 12,
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div>
                      <strong>{m.member.name}</strong>{' '}
                      <span className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        ({m.member.member_no})
                      </span>
                    </div>
                    <span className={`badge ${m.policy.status === 'Active' ? 'badge-success' : 'badge-danger'}`}>
                      {m.policy.status}
                    </span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }}>
                    Policy: <span className="mono">{m.policy.policy_no}</span> ({m.policy.type}) | Mobile:{' '}
                    <span className="mono">{m.member.mobile}</span>
                  </div>
                  <div style={{ fontSize: 12.5, marginTop: 4 }}>
                    Available: <strong className="mono" style={{ color: 'var(--primary)' }}>{formatInr(m.cover.available)}</strong>{' '}
                    / {formatInr(m.cover.sum_insured)} | Co-pay: {m.policy.co_pay_pct}%
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          {!detailData ? (
            <div className="card" style={{ color: 'var(--text-muted)' }}>
              Select a member on the left to inspect policy dates, cover bar, waiting periods, and last 5 pre-authorizations.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="card">
                <div className="card-title">
                  <span>
                    {detailData.member.name} ({detailData.member.member_no})
                  </span>
                  <span className={`badge ${detailData.policy.status === 'Active' ? 'badge-success' : 'badge-danger'}`}>
                    Policy {detailData.policy.status}
                  </span>
                </div>

                <div className="grid-2" style={{ fontSize: 13, marginBottom: 14 }}>
                  <div>
                    <div><strong>Policy No:</strong> <span className="mono">{detailData.policy.policy_no}</span></div>
                    <div><strong>Policy Dates:</strong> {detailData.policy.start_date} to {detailData.policy.end_date}</div>
                    <div><strong>Premium Paid:</strong> {detailData.policy.premium_paid ? 'Yes' : 'No'}</div>
                  </div>
                  <div>
                    <div><strong>Continuity Date:</strong> <span className="mono">{detailData.member.continuity_date}</span></div>
                    <div><strong>Co-Pay:</strong> {detailData.policy.co_pay_pct}% | <strong>Room Cap:</strong> {detailData.policy.room_rent_pct}% (ICU {detailData.policy.icu_rent_pct}%)</div>
                    <div>
                      <strong>Declared PED:</strong>{' '}
                      {detailData.member.declared_diseases?.length > 0
                        ? detailData.member.declared_diseases.join(', ')
                        : 'None'}
                    </div>
                  </div>
                </div>

                <CoverBar cover={detailData.cover} policy={detailData.policy} />

                {user?.role === 'hospital_desk' && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                    <Link className="btn btn-primary btn-sm" to={`/preauths/new?memberId=${detailData.member.id}`}>
                      <FilePlus2 size={14} /> Start Planned Pre-Auth
                    </Link>
                    <Link className="btn btn-warning btn-sm" to={`/emergency?memberId=${detailData.member.id}`}>
                      <ShieldAlert size={14} /> Emergency Pre-Auth
                    </Link>
                  </div>
                )}
              </div>

              <div className="card">
                <WaitingTimeline waitingPeriods={detailData.waiting_periods} />
              </div>

              <div className="card">
                <div className="card-title">
                  Last 5 Pre-Authorizations
                  {user?.role === 'hospital_desk' && (
                    <span className="badge badge-slate">Filtered to your hospital</span>
                  )}
                </div>
                {detailData.last_5_preauths.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No pre-authorizations found for this member.</div>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Ref</th>
                          <th>Hospital</th>
                          <th>Admission</th>
                          <th>Status</th>
                          <th style={{ textAlign: 'right' }}>Held</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detailData.last_5_preauths.map((pa) => (
                          <tr key={pa.id}>
                            <td>
                              <Link to={`/preauths/${pa.id}`} className="mono" style={{ fontWeight: 700 }}>
                                {pa.preauth_no}
                              </Link>
                            </td>
                            <td>{pa.hospital_name}</td>
                            <td style={{ fontSize: 12 }}>{formatDateOnly(pa.admission_at)}</td>
                            <td>
                              <span className={`badge ${STATUS_BADGES[pa.status] || 'badge-slate'}`}>{pa.status}</span>
                            </td>
                            <td className="mono" style={{ textAlign: 'right' }}>{formatInr(pa.held_amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
