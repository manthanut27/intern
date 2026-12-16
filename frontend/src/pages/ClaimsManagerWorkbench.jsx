import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Banknote,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  Lock,
  Receipt,
  ShieldCheck,
} from 'lucide-react';
import api, { getApiError } from '../api/client';
import { useAuth } from '../context/useAuth';
import TideReveal from '../components/TideReveal';
import { STATUS_BADGES, formatInr, formatIst, openBlobEndpoint } from '../utils/format';

const STAGES = [
  { id: 'prepare', label: '1. Prepare Settlement' },
  { id: 'approve', label: '2. Approval / Dual-Auth (>₹1L)' },
  { id: 'payout', label: '3. Record Payout' },
  { id: 'paid', label: '4. Paid & Reversal Audit' },
];

export default function ClaimsManagerWorkbench() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [stage, setStage] = useState('prepare');
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [payDrafts, setPayDrafts] = useState({});
  const [todayIst] = useState(() => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10));

  const { data: dashData } = useQuery({
    queryKey: ['dashboard', 'claims-home'],
    queryFn: async () => (await api.get('/dashboard')).data,
    refetchInterval: 30000,
  });

  const { data: preauths = [], isLoading } = useQuery({
    queryKey: ['preauths', 'claims-workbench'],
    queryFn: async () => (await api.get('/preauths')).data.preauths,
    refetchInterval: 20000,
  });

  const prepareQueue = preauths.filter((p) => p.status === 'Discharged' && !p.settlement_status);
  const approveQueue = preauths.filter((p) => p.status === 'Discharged' && p.settlement_status === 'prepared');
  const payoutQueue = preauths.filter((p) => p.status === 'Settled');
  const paidQueue = preauths.filter((p) => p.status === 'Paid');

  const dualAuthCount = approveQueue.filter((p) => Number(p.insurer_pays || 0) > 100000).length;
  const pendingPayoutTotal = payoutQueue.reduce((sum, p) => sum + Number(p.net_payment || 0), 0);
  const metrics = dashData?.metrics || {};

  const runAction = async (id, fn, okMsg) => {
    setFeedback({ type: '', text: '' });
    setBusyId(id);
    try {
      const res = await fn();
      await qc.invalidateQueries({ queryKey: ['preauths'] });
      await qc.invalidateQueries({ queryKey: ['preauth'] });
      await qc.invalidateQueries({ queryKey: ['dashboard'] });
      await qc.invalidateQueries({ queryKey: ['notifications'] });
      setFeedback({ type: 'success', text: typeof okMsg === 'function' ? okMsg(res.data) : okMsg });
    } catch (err) {
      setFeedback({ type: 'danger', text: getApiError(err) });
    } finally {
      setBusyId(null);
    }
  };

  const getPayDraft = (id) => payDrafts[id] || { mode: 'NEFT', reference_no: '', paid_on: todayIst };
  const updatePayDraft = (id, patch) => {
    setPayDrafts((prev) => ({ ...prev, [id]: { ...getPayDraft(id), ...patch } }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Banknote size={22} color="var(--primary)" /> Claims &amp; Settlement Ledger
          </h1>
          <p className="page-subtitle">
            Prepare settlement sheets, approve payouts above ₹1,00,000 with a second manager, and record transfers
          </p>
        </div>
        <Link to="/reports" className="btn">
          <Download size={15} /> Settlement Registers &amp; CSV
        </Link>
      </div>

      {/* Finance KPI Strip */}
      <TideReveal delay={50}>
      <div className="grid-4">
        <div className="kpi-card accent-left">
          <div className="kpi-label">Total Approved Cover</div>
          <div className="kpi-value mono" style={{ color: 'var(--primary)' }}>{formatInr(metrics.amount_approved)}</div>
          <div className="kpi-sub">Across {metrics.approved_count ?? 0} approved cases</div>
        </div>
        <div className="kpi-card accent-left">
          <div className="kpi-label">Total Settled (Insurer)</div>
          <div className="kpi-value mono">{formatInr(metrics.amount_settled)}</div>
          <div className="kpi-sub">Matches Settlement Register</div>
        </div>
        <div className="kpi-card warning-left">
          <div className="kpi-label">Awaiting Approval</div>
          <div className="kpi-value mono">{approveQueue.length}</div>
          <div className="kpi-sub">{dualAuthCount} require 2nd Claims Manager (&gt;₹1L)</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Ready for Disbursement</div>
          <div className="kpi-value mono" style={{ color: 'var(--accent)' }}>{formatInr(pendingPayoutTotal)}</div>
          <div className="kpi-sub">{payoutQueue.length} settled claim(s) pending UTR</div>
        </div>
      </div>
      </TideReveal>

      {feedback.text && (
        <div className={`alert ${feedback.type === 'danger' ? 'alert-danger' : 'alert-success'}`}>
          {feedback.text}
        </div>
      )}

      {/* 4-Stage Pipeline Card */}
      <TideReveal delay={110}>
      <div className="card">
        <div className="tabs">
          {STAGES.map((s) => {
            const count =
              s.id === 'prepare'
                ? prepareQueue.length
                : s.id === 'approve'
                  ? approveQueue.length
                  : s.id === 'payout'
                    ? payoutQueue.length
                    : paidQueue.length;
            return (
              <button
                key={s.id}
                type="button"
                className={`tab-btn ${stage === s.id ? 'active' : ''}`}
                onClick={() => setStage(s.id)}
              >
                {s.label} ({count})
              </button>
            );
          })}
        </div>

        {isLoading ? (
          <div>Loading settlement pipeline...</div>
        ) : (
          <>
            {stage === 'prepare' && (
              <StageList
                items={prepareQueue}
                emptyText="No discharged claims awaiting settlement preparation."
                renderActions={(pa) => (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyId === pa.id}
                      onClick={() =>
                        runAction(
                          pa.id,
                          () => api.post(`/settlements/${pa.id}/prepare`),
                          (d) => `Prepared settlement for ${pa.preauth_no}: Insurer ${formatInr(d.settlement.insurer_pays)}`
                        )
                      }
                    >
                      <Receipt size={14} /> Prepare Settlement Sheet
                    </button>
                    <Link to={`/preauths/${pa.id}`} className="btn btn-sm">
                      Inspect Final Bill <ExternalLink size={13} />
                    </Link>
                  </div>
                )}
              />
            )}

            {stage === 'approve' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {approveQueue.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)' }}>No prepared settlements awaiting approval.</div>
                ) : (
                  approveQueue.map((pa) => (
                    <PreparedApprovalRow
                      key={pa.id}
                      pa={pa}
                      currentUserId={user?.id}
                      busy={busyId === pa.id}
                      onApprove={() =>
                        runAction(
                          pa.id,
                          () => api.post(`/settlements/${pa.id}/approve`),
                          (d) => `Approved settlement for ${pa.preauth_no}; released hold ${formatInr(d.hold_released)}`
                        )
                      }
                    />
                  ))
                )}
              </div>
            )}

            {stage === 'payout' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {payoutQueue.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)' }}>No approved settlements awaiting payment recording.</div>
                ) : (
                  payoutQueue.map((pa) => {
                    const draft = getPayDraft(pa.id);
                    return (
                      <div key={pa.id} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 14, background: 'var(--surface-alt)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
                          <div>
                            <Link to={`/preauths/${pa.id}`} className="mono" style={{ fontWeight: 700, fontSize: 14 }}>
                              {pa.preauth_no}
                            </Link>{' '}
                            <span className="badge badge-teal">{pa.status}</span>
                            <div style={{ fontSize: 13, marginTop: 2 }}>
                              <strong>{pa.hospital_name}</strong> • {pa.member_name} ({pa.member_no})
                            </div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div className="mono" style={{ fontWeight: 700, fontSize: 16, color: 'var(--primary)' }}>
                              Net Payout: {formatInr(pa.net_payment)}
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--text-muted)' }} className="mono">
                              Insurer: {formatInr(pa.insurer_pays)} | TDS: {formatInr(pa.tax_deducted)}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                          <div className="field" style={{ minWidth: 110 }}>
                            <label>Mode</label>
                            <select
                              className="select"
                              value={draft.mode}
                              onChange={(e) => updatePayDraft(pa.id, { mode: e.target.value })}
                            >
                              <option value="NEFT">NEFT</option>
                              <option value="RTGS">RTGS</option>
                              <option value="IMPS">IMPS</option>
                              <option value="Cheque">Cheque</option>
                              <option value="UPI">UPI</option>
                            </select>
                          </div>
                          <div className="field" style={{ flex: 1, minWidth: 180 }}>
                            <label>Reference No (UTR)</label>
                            <input
                              className="input mono"
                              placeholder="e.g. UTR-2026-0009"
                              value={draft.reference_no}
                              onChange={(e) => updatePayDraft(pa.id, { reference_no: e.target.value })}
                            />
                          </div>
                          <div className="field" style={{ minWidth: 150 }}>
                            <label>Paid On</label>
                            <input
                              type="date"
                              className="input"
                              value={draft.paid_on}
                              onChange={(e) => updatePayDraft(pa.id, { paid_on: e.target.value })}
                            />
                          </div>
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={busyId === pa.id || !draft.reference_no.trim()}
                            onClick={() =>
                              runAction(
                                pa.id,
                                () => api.post(`/settlements/${pa.id}/payments`, draft),
                                `Payment recorded for ${pa.preauth_no}`
                              )
                            }
                          >
                            <CheckCircle2 size={15} /> Record Payout
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => openBlobEndpoint(`/settlements/${pa.id}/sheet.pdf`, `settlement-${pa.preauth_no}.pdf`)}
                          >
                            <Download size={14} /> Sheet PDF
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {stage === 'paid' && (
              paidQueue.length === 0 ? (
                <div style={{ color: 'var(--text-muted)' }}>No paid settlements yet.</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Pre-Auth</th>
                        <th>Hospital</th>
                        <th>Member</th>
                        <th style={{ textAlign: 'right' }}>Insurer Pays</th>
                        <th style={{ textAlign: 'right' }}>TDS</th>
                        <th style={{ textAlign: 'right' }}>Net Paid</th>
                        <th style={{ textAlign: 'right' }}>Patient Share</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paidQueue.map((pa) => (
                        <tr key={pa.id}>
                          <td>
                            <Link to={`/preauths/${pa.id}`} className="mono" style={{ fontWeight: 700 }}>
                              {pa.preauth_no}
                            </Link>
                          </td>
                          <td>{pa.hospital_name}</td>
                          <td>{pa.member_name} ({pa.member_no})</td>
                          <td className="mono" style={{ textAlign: 'right' }}>{formatInr(pa.insurer_pays)}</td>
                          <td className="mono" style={{ textAlign: 'right' }}>{formatInr(pa.tax_deducted)}</td>
                          <td className="mono" style={{ textAlign: 'right', fontWeight: 700, color: 'var(--primary)' }}>
                            {formatInr(pa.net_payment)}
                          </td>
                          <td className="mono" style={{ textAlign: 'right' }}>{formatInr(pa.patient_pays)}</td>
                          <td style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => openBlobEndpoint(`/settlements/${pa.id}/sheet.pdf`, `settlement-${pa.preauth_no}.pdf`)}
                            >
                              <Download size={13} /> PDF
                            </button>
                            <Link to={`/preauths/${pa.id}`} className="btn btn-sm">
                              Audit / Reverse
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}
          </>
        )}
      </div>
      </TideReveal>
    </div>
  );
}

function StageList({ items, emptyText, renderActions }) {
  if (items.length === 0) {
    return <div style={{ color: 'var(--text-muted)' }}>{emptyText}</div>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {items.map((pa) => (
        <div
          key={pa.id}
          style={{
            border: '1px solid var(--border)',
            borderRadius: 10,
            padding: 14,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Link to={`/preauths/${pa.id}`} className="mono" style={{ fontWeight: 700 }}>
                {pa.preauth_no}
              </Link>
              <span className={`badge ${STATUS_BADGES[pa.status] || 'badge-slate'}`}>{pa.status}</span>
            </div>
            <div style={{ fontSize: 13, marginTop: 3 }}>
              <strong>{pa.hospital_name}</strong> • {pa.member_name} ({pa.member_no}) • {pa.diagnosis_name}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Held Cover: <strong className="mono">{formatInr(pa.held_amount)}</strong> | Updated {formatIst(pa.updated_at || pa.created_at)}
            </div>
          </div>
          {renderActions(pa)}
        </div>
      ))}
    </div>
  );
}

function PreparedApprovalRow({ pa, currentUserId, busy, onApprove }) {
  const { data } = useQuery({
    queryKey: ['preauth', pa.id, 'settlement-prep'],
    queryFn: async () => (await api.get(`/preauths/${pa.id}`)).data,
  });

  const settlement = data?.settlement;
  const needsDual = Boolean(settlement?.requires_second_approver);
  const blockedSameUser = needsDual && settlement?.prepared_by === currentUserId;

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 14, background: 'var(--surface-alt)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Link to={`/preauths/${pa.id}`} className="mono" style={{ fontWeight: 700, fontSize: 14 }}>
              {pa.preauth_no}
            </Link>
            <span className="badge badge-info">Prepared</span>
            {needsDual && (
              <span className="badge badge-warning">
                <ShieldCheck size={12} /> Dual Approver (&gt; ₹1,00,000)
              </span>
            )}
          </div>
          <div style={{ fontSize: 13, marginTop: 3 }}>
            <strong>{pa.hospital_name}</strong> • {pa.member_name} ({pa.member_no})
          </div>
          {settlement && (
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 4 }} className="mono">
              Billed: {formatInr(settlement.billed_total)} | Insurer Pays: <strong>{formatInr(settlement.insurer_pays)}</strong> | Patient:{' '}
              {formatInr(settlement.patient_pays)} | Prepared by: {settlement.prepared_by_name}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {blockedSameUser ? (
            <span className="badge badge-warning">
              <Lock size={12} /> Awaiting 2nd Claims Manager
            </span>
          ) : (
            <button type="button" className="btn btn-primary btn-sm" disabled={busy || !settlement} onClick={onApprove}>
              <FileCheck2 size={14} /> Approve Settlement
            </button>
          )}
          <Link to={`/preauths/${pa.id}`} className="btn btn-sm">
            Inspect Sheet <ExternalLink size={13} />
          </Link>
        </div>
      </div>
    </div>
  );
}
