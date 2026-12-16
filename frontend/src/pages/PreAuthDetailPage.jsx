import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  FileText,
  Lock,
  Paperclip,
  Send,
  Upload,
} from 'lucide-react';
import api, { getApiError } from '../api/client';
import { useAuth } from '../context/useAuth';
import CoverBar from '../components/CoverBar';
import CalculationBreakdown from '../components/CalculationBreakdown';
import FlowStepper from '../components/FlowStepper';
import SlaTimerBadge from '../components/SlaTimerBadge';
import { STATUS_BADGES, formatInr, formatIst, formatDateOnly, getDefaultRouteForRole, openBlobEndpoint } from '../utils/format';

const HEADS = [
  'Room rent',
  'Doctor',
  'OT',
  'Investigations',
  'Medicines',
  'Consumables',
  'Non-payable',
];

function nowIstLocal() {
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 16);
}

function getRoleStageGuidance(role, status) {
  if (role === 'hospital_desk') {
    if (status === 'Draft') return 'Your next action: Review estimate lines and submit this draft for Medical Officer triage.';
    if (status === 'Query') return 'Action needed: Reply to the Medical Officer query and upload any requested clinical documents.';
    if (status === 'Approved') return 'Ready for admission: Record actual patient admission date & time once admitted.';
    if (status === 'Admitted') return 'In-patient care: Request an enhancement (max 5) or record patient discharge.';
    if (status === 'Discharged') return 'Billing step: Submit the final hospital bill so Claims Manager can prepare settlement.';
    return 'Read-only view: Hospital Desk tracks TPA adjudication, settlement, and payout status here.';
  }
  if (role === 'medical_officer') {
    if (status === 'Submitted') return 'Triage step: Open this request for medical review to begin adjudication.';
    if (status === 'Under review') return 'Clinical decision: Approve (at rule-calculated amount), send a query, or reject with remarks.';
    if (status === 'Enhancement pending') return 'Enhancement triage: Review the increased estimate and approve or reject the enhancement.';
    return 'Clinical record view: Inspect versions, calculation steps, overlapping alerts, and remarks.';
  }
  if (role === 'claims_manager') {
    if (status === 'Discharged') return 'Settlement step: Once final bill is submitted, prepare or approve the itemized settlement sheet.';
    if (status === 'Settled') return 'Disbursement step: Record NEFT / RTGS / IMPS / Cheque / UPI payout reference.';
    if (status === 'Paid') return 'Payout audit: Inspect settled payment trail or reverse an erroneous entry.';
    return 'Finance view: Case has not reached discharge & billing stage yet.';
  }
  return 'System audit view: Inspect immutable calculation ledger, remarks, attachments, and timeline.';
}

export default function PreAuthDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState('versions');
  const [error, setError] = useState('');
  const [actionFailures, setActionFailures] = useState([]);
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  // Draft edit states
  const [draftLinesEdit, setDraftLinesEdit] = useState(null);
  const [draftDaysEdit, setDraftDaysEdit] = useState(null);
  const [draftRoomEdit, setDraftRoomEdit] = useState(null);

  // Action form states
  const [moRemark, setMoRemark] = useState('');
  const [moVisibility, setMoVisibility] = useState('visible_to_hospital');
  const [replyText, setReplyText] = useState('');
  const [admitLocal, setAdmitLocal] = useState(nowIstLocal);
  const [dischargeLocal, setDischargeLocal] = useState(nowIstLocal);
  const [dischargeType, setDischargeType] = useState('normal');

  // Enhancement states
  const [enhReason, setEnhReason] = useState('');
  const [enhDays, setEnhDays] = useState(null);
  const [enhLines, setEnhLines] = useState(null);

  // Final bill states
  const [billLines, setBillLines] = useState(null);

  // Payment states
  const [payMode, setPayMode] = useState('NEFT');
  const [payRef, setPayRef] = useState('');
  const [payDate, setPayDate] = useState(() => new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10));
  const [revReason, setRevReason] = useState('');

  // Remark & Upload
  const [newRemark, setNewRemark] = useState('');
  const [newRemVis, setNewRemVis] = useState('visible_to_hospital');
  const [selectedVersionIdx, setSelectedVersionIdx] = useState(-1);

  const { data: lists } = useQuery({
    queryKey: ['lists'],
    queryFn: async () => (await api.get('/lists')).data,
  });

  const { data, isLoading, error: loadErr } = useQuery({
    queryKey: ['preauth', id],
    queryFn: async () => (await api.get(`/preauths/${id}`)).data,
  });

  if (isLoading) return <div className="card">Loading pre-authorization...</div>;
  if (loadErr) {
    return (
      <div className="alert alert-danger">
        {getApiError(loadErr)}
      </div>
    );
  }
  if (!data) return null;

  const {
    preauth: pa,
    cover_context: coverCtx,
    versions = [],
    remarks = [],
    cover_ledger: ledger = [],
    discharge,
    final_bill: finalBill,
    settlement,
    payments = [],
    attachments = [],
    overlapping_alerts: overlaps = [],
    timeline = [],
  } = data;

  const latestVer = versions[versions.length - 1] || null;
  const activeEnhVer = pa.active_enhancement_version_no
    ? versions.find((v) => v.version_no === pa.active_enhancement_version_no)
    : null;
  const firstVer = versions[0] || null;

  const initEnhLines = () => {
    if (enhLines) return enhLines;
    const base = latestVer?.lines || pa.draft_lines || [];
    return base.map((l) => ({
      head: l.head,
      amount: Number(l.amount),
      non_payable_id: l.non_payable_id || null,
      description: l.description || '',
    }));
  };

  const initBillLines = () => {
    if (billLines) return billLines;
    const base = latestVer?.lines || pa.draft_lines || [];
    return base.map((l) => ({
      head: l.head,
      amount: Number(l.amount),
      non_payable_id: l.non_payable_id || null,
      description: l.description || '',
    }));
  };

  const runAction = async (fn, okMsg) => {
    setError('');
    setActionFailures([]);
    setSuccess('');
    setBusy(true);
    try {
      const res = await fn();
      await qc.invalidateQueries({ queryKey: ['preauth', id] });
      await qc.invalidateQueries({ queryKey: ['preauths'] });
      await qc.invalidateQueries({ queryKey: ['dashboard'] });
      await qc.invalidateQueries({ queryKey: ['notifications'] });
      setSuccess(typeof okMsg === 'function' ? okMsg(res.data) : okMsg);
    } catch (err) {
      if (err?.response?.data?.failures) {
        setActionFailures(err.response.data.failures);
      }
      setError(getApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const uploadDoc = async (file, stage = 'preauth') => {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('stage', stage);
    await runAction(() => api.post(`/preauths/${id}/attachments`, fd), `Uploaded ${file.name}`);
  };

  const displayedVer = selectedVersionIdx >= 0 && versions[selectedVersionIdx]
    ? versions[selectedVersionIdx]
    : latestVer;

  // Determine active (un-reversed) payment on settlement
  const reversedPaymentIds = new Set(payments.filter((p) => p.kind === 'reversal').map((p) => p.reverses_id));
  const activePayment = payments.find((p) => p.kind === 'payment' && !reversedPaymentIds.has(p.id));

  // Build enhancement/version ledger rows (FR-15) without mutating outer state during render
  const versionLedger = versions.reduce(
    (acc, v) => {
      const app = Number(v.approved_amount || 0);
      const isDecision = ['approved', 'enhancement_approved'].includes(v.stage);
      const change = isDecision ? app - acc.prevApproved : 0;
      const nextPrev = isDecision ? app : acc.prevApproved;
      const matchingHold = ledger.filter((l) => l.version_id === v.id && l.entry === 'hold').pop();
      acc.rows.push({
        ...v,
        change,
        balance_after: matchingHold ? matchingHold.balance_after : null,
      });
      return { prevApproved: nextPrev, rows: acc.rows };
    },
    { prevApproved: 0, rows: [] }
  ).rows;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Breadcrumb & Header */}
      <div>
        <Link to={getDefaultRouteForRole(user?.role)} className="back-crumb">
          <ArrowLeft size={14} /> Back to Workspace
        </Link>
        <div className="page-header" style={{ marginBottom: 4 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 className="mono" style={{ margin: 0 }}>{pa.preauth_no}</h1>
            <span className={`badge ${STATUS_BADGES[pa.status] || 'badge-slate'}`}>{pa.status}</span>
            <span className={`badge ${pa.kind === 'emergency' ? 'badge-danger' : 'badge-slate'}`}>
              {pa.kind}
            </span>
            {Boolean(pa.accident) && <span className="badge badge-warning">Accident</span>}
            <SlaTimerBadge preauth={pa} />
          </div>
          <p className="page-subtitle">
            {pa.hospital_name} ({pa.hospital_code}, {pa.hospital_city}) • Member: <strong>{pa.member_name}</strong> (
            <span className="mono">{pa.member_no}</span>, Policy <span className="mono">{pa.policy_no}</span>)
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {['Approved', 'Admitted', 'Enhancement pending', 'Discharged', 'Settled', 'Paid'].includes(pa.status) && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => openBlobEndpoint(`/preauths/${id}/approval-letter.pdf`, `approval-${pa.preauth_no}.pdf`)}
            >
              <Download size={14} /> Approval Letter PDF
            </button>
          )}
          {settlement && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => openBlobEndpoint(`/settlements/${id}/sheet.pdf`, `settlement-${pa.preauth_no}.pdf`)}
            >
              <Download size={14} /> Settlement Sheet PDF
            </button>
          )}
        </div>
      </div>
      </div>

      {/* Lifecycle Progress Stepper & Role Action Guidance */}
      <div className="card" style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <FlowStepper status={pa.status} />
        <div style={{ fontSize: 12.5, color: 'var(--text-muted)', borderTop: '1px solid var(--border)', paddingTop: 8 }}>
          <strong style={{ color: 'var(--primary)' }}>Role Workspace Note:</strong> {getRoleStageGuidance(user?.role, pa.status)}
        </div>
      </div>

      {/* Overlapping requests alert (X-13, hidden from hospitals) */}
      {overlaps.length > 0 && (
        <div className="alert alert-warning">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Overlapping Hospital Alert (Hidden from Hospitals):</strong> This member also has{' '}
            {overlaps.map((o) => `${o.preauth_no} at ${o.hospital_name} (${o.status})`).join('; ')}.
          </div>
        </div>
      )}

      {error && <div className="alert alert-danger">{error}</div>}
      {actionFailures.length > 0 && (
        <div className="alert alert-danger" style={{ flexDirection: 'column', gap: 6 }}>
          <strong>Failed Eligibility Checks (Request remains in Draft):</strong>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {actionFailures.map((f, idx) => (
              <li key={idx}><strong>{f.rule}:</strong> {f.message}</li>
            ))}
          </ul>
        </div>
      )}
      {success && <div className="alert alert-success">{success}</div>}

      {/* Summary & Cover Bar */}
      <div className="card">
        <div className="grid-4" style={{ marginBottom: 14, fontSize: 13 }}>
          <div>
            <div style={{ color: 'var(--text-muted)', fontSize: 11.5, fontWeight: 700 }}>DIAGNOSIS &amp; PROCEDURE</div>
            <div><strong>{pa.diagnosis_code}</strong> — {pa.diagnosis_name}</div>
            <div style={{ color: 'var(--text-muted)' }}>{pa.procedure_code} — {pa.procedure_name}</div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)', fontSize: 11.5, fontWeight: 700 }}>ADMISSION &amp; STAY</div>
            <div>{formatIst(pa.admission_at)}</div>
            <div>
              Expected: <strong>{pa.expected_days}d</strong> ({pa.room_type.toUpperCase()})
              {discharge && <> | Actual: <strong>{discharge.actual_days}d</strong></>}
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)', fontSize: 11.5, fontWeight: 700 }}>HELD / APPROVED</div>
            <div className="mono" style={{ fontSize: 18, fontWeight: 700, color: 'var(--primary)' }}>
              {formatInr(pa.held_amount)}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Enhancements used: {pa.enhancement_count} / 5
            </div>
          </div>
          <div>
            <div style={{ color: 'var(--text-muted)', fontSize: 11.5, fontWeight: 700 }}>SLA DEADLINE</div>
            <div>{pa.due_at ? formatIst(pa.due_at) : 'Not submitted'}</div>
            {pa.decided_at && <div style={{ fontSize: 12 }}>Decided: {formatIst(pa.decided_at)}</div>}
          </div>
        </div>

        {coverCtx && <CoverBar cover={coverCtx.cover} policy={coverCtx.policy} />}
      </div>

      {/* Role & Status Workflow Action Panel */}
      {user?.role === 'hospital_desk' && pa.status === 'Draft' && (
        <div className="card">
          <div className="card-title">Draft Actions (Edit or Submit)</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="grid-2">
              <div className="field">
                <label>Expected Stay (Days)</label>
                <input
                  type="number"
                  min={1}
                  className="input"
                  value={draftDaysEdit ?? pa.expected_days}
                  onChange={(e) => setDraftDaysEdit(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Room Type</label>
                <select
                  className="select"
                  value={draftRoomEdit ?? pa.room_type}
                  onChange={(e) => setDraftRoomEdit(e.target.value)}
                >
                  <option value="ward">Ward</option>
                  <option value="icu">ICU</option>
                </select>
              </div>
            </div>
            {(draftLinesEdit || pa.draft_lines || []).map((l, idx) => (
              <div key={idx} style={{ display: 'flex', gap: 8 }}>
                <select
                  className="select"
                  value={l.head}
                  onChange={(e) => {
                    const base = [...(draftLinesEdit || pa.draft_lines || [])];
                    base[idx] = { ...base[idx], head: e.target.value };
                    setDraftLinesEdit(base);
                  }}
                >
                  {HEADS.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
                <input
                  type="number"
                  min={0}
                  className="input mono"
                  value={l.amount}
                  onChange={(e) => {
                    const base = [...(draftLinesEdit || pa.draft_lines || [])];
                    base[idx] = { ...base[idx], amount: Number(e.target.value) };
                    setDraftLinesEdit(base);
                  }}
                />
              </div>
            ))}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () =>
                      api.patch(`/preauths/${id}`, {
                        expected_days: Number(draftDaysEdit || pa.expected_days),
                        room_type: draftRoomEdit || pa.room_type,
                        lines: draftLinesEdit || pa.draft_lines || [],
                      }),
                    'Draft updated'
                  )
                }
              >
                Save Draft Changes
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => runAction(() => api.post(`/preauths/${id}/submit`), 'Pre-authorization submitted!')}
              >
                Submit Draft for Medical Review
              </button>
            </div>
          </div>
        </div>
      )}

      {user?.role === 'medical_officer' && pa.status === 'Submitted' && (
        <div className="card">
          <div className="card-title">Medical Officer Triage</div>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => runAction(() => api.post(`/preauths/${id}/open`), 'Opened for review')}
          >
            Open for Medical Review
          </button>
        </div>
      )}

      {user?.role === 'medical_officer' && pa.status === 'Under review' && (
        <div className="card">
          <div className="card-title">Medical Officer Decision (Amount Determined Strictly by Calculation Rules)</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="field">
              <label>Quick Query Template</label>
              <select
                className="select"
                value=""
                onChange={(e) => {
                  if (e.target.value) setMoRemark(e.target.value);
                }}
              >
                <option value="">-- Insert standard query template --</option>
                {(lists?.ready_made_queries || []).map((q, idx) => (
                  <option key={idx} value={q}>{q}</option>
                ))}
              </select>
            </div>

            <div className="grid-2">
              <div className="field">
                <label>Remark (Min 10 characters required for Query or Reject)</label>
                <textarea
                  rows={3}
                  className="textarea"
                  placeholder="Enter clinical decision remark..."
                  value={moRemark}
                  onChange={(e) => setMoRemark(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Remark Visibility (on Approve / Reject)</label>
                <select className="select" value={moVisibility} onChange={(e) => setMoVisibility(e.target.value)}>
                  <option value="visible_to_hospital">Visible to Hospital</option>
                  <option value="internal">Internal (Hidden from Hospital)</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => api.post(`/preauths/${id}/approve`, { remark: moRemark, visibility: moVisibility }),
                    (resData) => `Approved at ${formatInr(resData.approved_amount)} (${resData.decision_outcome.replace(/_/g, ' ')})`
                  )
                }
              >
                Approve (Calculated Amount)
              </button>
              <button
                type="button"
                className="btn btn-warning"
                disabled={busy}
                onClick={() =>
                  runAction(() => api.post(`/preauths/${id}/query`, { remark: moRemark }), 'Query sent to Hospital Desk')
                }
              >
                Send Query (Visible to Hospital)
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => api.post(`/preauths/${id}/reject`, { remark: moRemark, visibility: moVisibility }),
                    'Pre-authorization Rejected'
                  )
                }
              >
                Reject Pre-Auth
              </button>
            </div>
          </div>
        </div>
      )}

      {user?.role === 'hospital_desk' && pa.status === 'Query' && (
        <div className="card">
          <div className="card-title">Reply to Medical Officer Query</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <textarea
              rows={3}
              className="textarea"
              placeholder="Provide requested clinical clarification..."
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  runAction(() => api.post(`/preauths/${id}/reply`, { remark: replyText }), 'Reply sent; moved back to Under review')
                }
              >
                <Send size={14} /> Submit Reply
              </button>
              <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} /> Upload Query Document
                <input type="file" hidden onChange={(e) => uploadDoc(e.target.files?.[0], 'query_reply')} />
              </label>
            </div>
          </div>
        </div>
      )}

      {user?.role === 'hospital_desk' && pa.status === 'Approved' && (
        <div className="card">
          <div className="card-title">Record Patient Admission</div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="field">
              <label>Actual Admission Date &amp; Time (IST)</label>
              <input
                type="datetime-local"
                className="input"
                value={admitLocal}
                onChange={(e) => setAdmitLocal(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => api.post(`/preauths/${id}/admit`, { admitted_at: `${admitLocal}:00+05:30` }),
                  'Patient marked as Admitted'
                )
              }
            >
              Mark Patient Admitted
            </button>
          </div>
        </div>
      )}

      {user?.role === 'hospital_desk' && pa.status === 'Enhancement pending' && (
        <div className="alert alert-warning">
          <strong>Enhancement Pending Medical Officer Review:</strong> Discharge is blocked until the pending enhancement is decided.
        </div>
      )}

      {user?.role === 'hospital_desk' && pa.status === 'Admitted' && (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <div className="card">
            <div className="card-title">
              <span>Request Enhancement ({pa.enhancement_count} / 5 used)</span>
            </div>
            {pa.enhancement_count >= 5 ? (
              <div className="alert alert-danger">Maximum 5 enhancements reached.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="field">
                  <label>Clinical Reason</label>
                  <input
                    className="input"
                    placeholder="e.g. Extended ICU stay and additional medication"
                    value={enhReason}
                    onChange={(e) => setEnhReason(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Updated Expected Total Days</label>
                  <input
                    type="number"
                    min={1}
                    className="input"
                    placeholder={String(pa.expected_days)}
                    value={enhDays ?? pa.expected_days}
                    onChange={(e) => setEnhDays(e.target.value)}
                  />
                </div>
                <div style={{ fontWeight: 600, fontSize: 12.5 }}>Full New Estimate (must exceed current {formatInr(latestVer?.estimate_total)})</div>
                {initEnhLines().map((l, idx) => (
                  <div key={idx} style={{ display: 'flex', gap: 6 }}>
                    <select
                      className="select"
                      value={l.head}
                      onChange={(e) => {
                        const next = [...initEnhLines()];
                        next[idx] = { ...next[idx], head: e.target.value };
                        setEnhLines(next);
                      }}
                    >
                      {HEADS.map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                    <input
                      type="number"
                      min={0}
                      className="input mono"
                      value={l.amount}
                      onChange={(e) => {
                        const next = [...initEnhLines()];
                        next[idx] = { ...next[idx], amount: e.target.value };
                        setEnhLines(next);
                      }}
                    />
                  </div>
                ))}
                {(() => {
                  const newTot = initEnhLines().reduce((a, b) => a + Number(b.amount || 0), 0);
                  const firstTot = Number(firstVer?.estimate_total || 0);
                  return (
                    <div style={{ fontSize: 12.5 }}>
                      New Total: <strong className="mono">{formatInr(newTot)}</strong>{' '}
                      {firstTot > 0 && newTot > firstTot * 1.5 && (
                        <span className="badge badge-danger">&gt;150% of first estimate (Flagged FR-16)</span>
                      )}
                    </div>
                  );
                })()}
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || enhReason.trim().length < 3}
                  onClick={() =>
                    runAction(
                      () =>
                        api.post(`/preauths/${id}/enhancements`, {
                          reason: enhReason,
                          expected_days: Number(enhDays ?? pa.expected_days),
                          lines: initEnhLines(),
                        }),
                      (d) => `Enhancement v${d.version_no} requested${d.flagged ? ' [FLAGGED >150%]' : ''}`
                    )
                  }
                >
                  Submit Enhancement Request
                </button>
              </div>
            )}
          </div>

          <div className="card">
            <div className="card-title">Enter Patient Discharge</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="field">
                <label>Discharge Date &amp; Time (IST)</label>
                <input
                  type="datetime-local"
                  className="input"
                  value={dischargeLocal}
                  onChange={(e) => setDischargeLocal(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Discharge Type</label>
                <select className="select" value={dischargeType} onChange={(e) => setDischargeType(e.target.value)}>
                  <option value="normal">Normal Discharge</option>
                  <option value="dama">DAMA</option>
                  <option value="lama">LAMA</option>
                  <option value="transfer">Transfer</option>
                  <option value="death">Expired</option>
                </select>
              </div>
              <button
                type="button"
                className="btn btn-warning"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () =>
                      api.post(`/preauths/${id}/discharge`, {
                        discharged_at: `${dischargeLocal}:00+05:30`,
                        discharge_type: dischargeType,
                      }),
                    (d) =>
                      `Discharged (${d.actual_days} actual day(s))${d.stay_warning_message ? ` — WARNING: ${d.stay_warning_message}` : ''}`
                  )
                }
              >
                Confirm Discharge
              </button>
            </div>
          </div>
        </div>
      )}

      {user?.role === 'medical_officer' && pa.status === 'Enhancement pending' && activeEnhVer && (
        <div className="card">
          <div className="card-title">
            <span>Review Pending Enhancement (Version #{activeEnhVer.version_no})</span>
            {Boolean(activeEnhVer.flagged) && (
              <span className="badge badge-danger">
                <AlertTriangle size={13} /> Flagged &gt;150% Manual Review Required
              </span>
            )}
          </div>
          <div style={{ fontSize: 13.5, marginBottom: 12 }}>
            <div><strong>Reason:</strong> {activeEnhVer.reason}</div>
            <div>
              <strong>Requested Estimate:</strong> <span className="mono">{formatInr(activeEnhVer.estimate_total)}</span>{' '}
              | <strong>Calculated Approval:</strong> <span className="mono">{formatInr(activeEnhVer.approved_amount)}</span>{' '}
              | <strong>Current Hold:</strong> <span className="mono">{formatInr(pa.held_amount)}</span>
            </div>
          </div>
          <div className="field" style={{ marginBottom: 10 }}>
            <label>Decision Remark (Min 10 characters required to Reject)</label>
            <textarea
              rows={2}
              className="textarea"
              value={moRemark}
              onChange={(e) => setMoRemark(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() =>
                runAction(
                  () =>
                    api.post(`/preauths/${id}/enhancements/${activeEnhVer.version_no}/decision`, {
                      decision: 'approve',
                      remark: moRemark,
                    }),
                  (d) => `Enhancement approved at ${formatInr(d.approved_amount)} (Balance after: ${formatInr(d.balance_after)})`
                )
              }
            >
              Approve Enhancement
            </button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={busy}
              onClick={() =>
                runAction(
                  () =>
                    api.post(`/preauths/${id}/enhancements/${activeEnhVer.version_no}/decision`, {
                      decision: 'reject',
                      remark: moRemark,
                    }),
                  (d) => `Enhancement rejected; previous hold ${formatInr(d.held_amount)} retained`
                )
              }
            >
              Reject Enhancement
            </button>
          </div>
        </div>
      )}

      {user?.role === 'hospital_desk' && pa.status === 'Discharged' && !finalBill && (
        <div className="card">
          <div className="card-title">
            <span>Submit Final Hospital Bill</span>
            <span className="mono" style={{ color: 'var(--primary)' }}>
              Total: {formatInr(initBillLines().reduce((s, x) => s + Number(x.amount || 0), 0))}
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {initBillLines().map((l, idx) => (
              <div key={idx} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <select
                  className="select"
                  style={{ flex: '1 1 150px' }}
                  value={l.head}
                  onChange={(e) => {
                    const next = [...initBillLines()];
                    next[idx] = { ...next[idx], head: e.target.value, non_payable_id: null };
                    setBillLines(next);
                  }}
                >
                  {HEADS.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="input mono"
                  style={{ flex: '1 1 130px' }}
                  value={l.amount}
                  onChange={(e) => {
                    const next = [...initBillLines()];
                    next[idx] = { ...next[idx], amount: e.target.value };
                    setBillLines(next);
                  }}
                />
                {l.head === 'Non-payable' && (
                  <select
                    className="select"
                    style={{ flex: '1 1 180px' }}
                    value={l.non_payable_id || ''}
                    onChange={(e) => {
                      const next = [...initBillLines()];
                      next[idx] = { ...next[idx], non_payable_id: e.target.value ? Number(e.target.value) : null };
                      setBillLines(next);
                    }}
                  >
                    <option value="">-- Non-payable item --</option>
                    {(lists?.non_payables || []).map((np) => (
                      <option key={np.id} value={np.id}>{np.item_name}</option>
                    ))}
                  </select>
                )}
                {initBillLines().length > 1 && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setBillLines(initBillLines().filter((_, i) => i !== idx))}
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
            <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setBillLines([...initBillLines(), { head: 'Non-payable', amount: 0, non_payable_id: null }])}
              >
                + Add Bill Line
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  runAction(
                    () => api.post(`/preauths/${id}/final-bill`, { lines: initBillLines() }),
                    'Final bill submitted for Claims Manager settlement'
                  )
                }
              >
                Submit Final Bill
              </button>
            </div>
          </div>
        </div>
      )}

      {user?.role === 'claims_manager' && pa.status === 'Discharged' && finalBill && !settlement && (
        <div className="card">
          <div className="card-title">Prepare Settlement Sheet</div>
          <p style={{ marginTop: 0, color: 'var(--text-muted)' }}>
            Final bill of <strong className="mono">{formatInr(finalBill.billed_total)}</strong> is ready. Generate the itemized insurer/patient split sheet.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() =>
              runAction(() => api.post(`/settlements/${id}/prepare`), 'Settlement sheet prepared')
            }
          >
            Prepare Settlement Sheet
          </button>
        </div>
      )}

      {user?.role === 'claims_manager' && settlement && settlement.status === 'prepared' && (
        <div className="card">
          <div className="card-title">
            <span>Approve Settlement Sheet</span>
            {Boolean(settlement.requires_second_approver) && (
              <span className="badge badge-warning">Dual Approver (&gt; ₹1,00,000)</span>
            )}
          </div>
          {Boolean(settlement.requires_second_approver) && settlement.prepared_by === user.id ? (
            <div className="alert alert-warning">
              <Lock size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                Insurer payable ({formatInr(settlement.insurer_pays)}) exceeds ₹1,00,000 and was prepared by you (
                {settlement.prepared_by_name}). Sign in as a second Claims Manager (e.g. <strong>cm_rajesh</strong>) to approve.
              </span>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => api.post(`/settlements/${id}/approve`),
                  (d) => `Settlement approved! Released unused hold: ${formatInr(d.hold_released)}`
                )
              }
            >
              Approve Settlement &amp; Release Unused Hold
            </button>
          )}
        </div>
      )}

      {user?.role === 'claims_manager' && settlement?.status === 'approved' && (
        <div className="card">
          <div className="card-title">Payment Recording &amp; Reversal</div>
          {!activePayment ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
              <div className="field">
                <label>Mode</label>
                <select className="select" value={payMode} onChange={(e) => setPayMode(e.target.value)}>
                  <option value="NEFT">NEFT</option>
                  <option value="RTGS">RTGS</option>
                  <option value="IMPS">IMPS</option>
                  <option value="Cheque">Cheque</option>
                  <option value="UPI">UPI</option>
                </select>
              </div>
              <div className="field" style={{ minWidth: 200 }}>
                <label>Unique Reference No</label>
                <input
                  className="input mono"
                  placeholder="e.g. UTR-2026-0001"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Paid On</label>
                <input type="date" className="input" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
              </div>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || !payRef}
                onClick={() =>
                  runAction(
                    () => api.post(`/settlements/${id}/payments`, { mode: payMode, reference_no: payRef, paid_on: payDate }),
                    'Payment recorded'
                  )
                }
              >
                Record Payment ({formatInr(settlement.net_payment)})
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="alert alert-success">
                Active Payment Recorded: <strong>{activePayment.mode}</strong> | Ref:{' '}
                <strong className="mono">{activePayment.reference_no}</strong> | Amount:{' '}
                <strong className="mono">{formatInr(activePayment.amount)}</strong> on {formatDateOnly(activePayment.paid_on)}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  className="input"
                  style={{ maxWidth: 320 }}
                  placeholder="Reason for reversal (min 5 chars)..."
                  value={revReason}
                  onChange={(e) => setRevReason(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={busy || revReason.trim().length < 5}
                  onClick={() =>
                    runAction(
                      () => api.post(`/payments/${activePayment.id}/reverse`, { reason: revReason }),
                      'Payment reversed; status remains Paid and replacement payment can now be recorded'
                    )
                  }
                >
                  Reverse Wrong Payment
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Detail Tabs */}
      <div className="card">
        <div className="tabs">
          <button type="button" className={`tab-btn ${tab === 'versions' ? 'active' : ''}`} onClick={() => setTab('versions')}>
            Calculation &amp; Version Ledger ({versions.length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'settlement' ? 'active' : ''}`} onClick={() => setTab('settlement')}>
            Discharge, Settlement &amp; Payments
          </button>
          <button type="button" className={`tab-btn ${tab === 'remarks' ? 'active' : ''}`} onClick={() => setTab('remarks')}>
            Remarks &amp; Attachments ({remarks.length + attachments.length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'timeline' ? 'active' : ''}`} onClick={() => setTab('timeline')}>
            Unified Timeline ({timeline.length})
          </button>
        </div>

        {tab === 'versions' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {versionLedger.length > 0 && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Ver</th>
                      <th>Stage</th>
                      <th style={{ textAlign: 'right' }}>Requested</th>
                      <th style={{ textAlign: 'right' }}>Approved</th>
                      <th style={{ textAlign: 'right' }}>Change</th>
                      <th style={{ textAlign: 'right' }}>Balance After</th>
                      <th>Flag</th>
                      <th>Breakdown</th>
                    </tr>
                  </thead>
                  <tbody>
                    {versionLedger.map((v, i) => (
                      <tr key={v.id}>
                        <td className="mono">v{v.version_no}</td>
                        <td style={{ textTransform: 'capitalize' }}>{v.stage.replace(/_/g, ' ')}</td>
                        <td className="mono" style={{ textAlign: 'right' }}>{formatInr(v.estimate_total)}</td>
                        <td className="mono" style={{ textAlign: 'right', fontWeight: 700 }}>{formatInr(v.approved_amount)}</td>
                        <td className="mono" style={{ textAlign: 'right' }}>
                          {v.change !== 0 ? (v.change > 0 ? `+${formatInr(v.change)}` : formatInr(v.change)) : '—'}
                        </td>
                        <td className="mono" style={{ textAlign: 'right' }}>
                          {v.balance_after != null ? formatInr(v.balance_after) : '—'}
                        </td>
                        <td>{v.flagged ? <span className="badge badge-danger">&gt;150%</span> : '—'}</td>
                        <td>
                          <button type="button" className="btn btn-sm" onClick={() => setSelectedVersionIdx(i)}>
                            View Steps
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {displayedVer && (
              <CalculationBreakdown
                calculation={{
                  rawTotal: displayedVer.estimate_total,
                  finalApproved: displayedVer.approved_amount,
                  decisionOutcome: displayedVer.decision_outcome,
                  steps: displayedVer.steps || [],
                  perHeadBreakdown: [],
                }}
              />
            )}
          </div>
        )}

        {tab === 'settlement' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {discharge && (
              <div className={`alert ${discharge.stay_warning || discharge.under_24h_flag ? 'alert-warning' : 'alert-info'}`}>
                <div>
                  <strong>Discharge Recorded:</strong> {formatIst(discharge.discharged_at)} ({discharge.discharge_type.toUpperCase()}) •
                  Actual Stay: <strong>{discharge.actual_days} day(s)</strong>
                  {Boolean(discharge.stay_warning) && ' • WARNING: Stay >20% longer than expected'}
                  {Boolean(discharge.under_24h_flag) && ' • FLAG: Non-day-care stay ended within 24 hours'}
                </div>
              </div>
            )}

            {settlement ? (
              <>
                <div className="grid-4">
                  <div className="kpi-card">
                    <div className="kpi-label">Billed Total</div>
                    <div className="kpi-value mono">{formatInr(settlement.billed_total)}</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Insurer Pays (Pre-Tax)</div>
                    <div className="kpi-value mono" style={{ color: 'var(--primary)' }}>{formatInr(settlement.insurer_pays)}</div>
                    <div className="kpi-sub">TDS: {formatInr(settlement.tax_deducted)} | Net: {formatInr(settlement.net_payment)}</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Patient Pays</div>
                    <div className="kpi-value mono" style={{ color: 'var(--warning)' }}>{formatInr(settlement.patient_pays)}</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Unused Hold Released</div>
                    <div className="kpi-value mono">{formatInr(settlement.hold_released)}</div>
                    <div className="kpi-sub">Status: {settlement.status.toUpperCase()}</div>
                  </div>
                </div>
                <CalculationBreakdown
                  calculation={{
                    rawTotal: settlement.billed_total,
                    finalApproved: settlement.insurer_pays,
                    steps: settlement.steps || [],
                  }}
                />
              </>
            ) : (
              <div style={{ color: 'var(--text-muted)' }}>Settlement sheet not prepared yet.</div>
            )}

            {payments.length > 0 && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Kind</th>
                      <th>Mode</th>
                      <th>Reference</th>
                      <th>Paid On</th>
                      <th style={{ textAlign: 'right' }}>Amount</th>
                      <th>Note / Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <span className={`badge ${p.kind === 'reversal' ? 'badge-danger' : 'badge-success'}`}>
                            {p.kind === 'reversal' ? 'Reversed' : reversedPaymentIds.has(p.id) ? 'Payment (Reversed)' : 'Payment'}
                          </span>
                        </td>
                        <td>{p.mode}</td>
                        <td className="mono">{p.reference_no}</td>
                        <td className="mono">{formatDateOnly(p.paid_on)}</td>
                        <td className="mono" style={{ textAlign: 'right', fontWeight: 700 }}>{formatInr(p.amount)}</td>
                        <td>{p.reason || 'Settled'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'remarks' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontWeight: 700 }}>Add Remark (Append-only, never edited/deleted)</div>
              <textarea
                rows={2}
                className="textarea"
                placeholder="Write a remark..."
                value={newRemark}
                onChange={(e) => setNewRemark(e.target.value)}
              />
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                {user?.role !== 'hospital_desk' && (
                  <select className="select" style={{ maxWidth: 220 }} value={newRemVis} onChange={(e) => setNewRemVis(e.target.value)}>
                    <option value="visible_to_hospital">Visible to Hospital</option>
                    <option value="internal">Internal (Hidden from Hospital)</option>
                  </select>
                )}
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy || !newRemark.trim()}
                  onClick={() =>
                    runAction(async () => {
                      const r = await api.post(`/preauths/${id}/remarks`, { body: newRemark, visibility: newRemVis });
                      setNewRemark('');
                      return r;
                    }, 'Remark added')
                  }
                >
                  Add Remark
                </button>
              </div>
            </div>

            {remarks.map((r) => (
              <div
                key={r.id}
                style={{
                  padding: 10,
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                  background: r.visibility === 'internal' ? '#fff7ed' : 'var(--surface-alt)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                  <strong>{r.user_name}</strong>
                  <span>
                    <span className={`badge ${r.visibility === 'internal' ? 'badge-warning' : 'badge-info'}`} style={{ marginRight: 8 }}>
                      {r.visibility === 'internal' ? 'Internal' : 'Visible to hospital'}
                    </span>
                    {formatIst(r.created_at)}
                  </span>
                </div>
                <div>{r.body}</div>
              </div>
            ))}

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <strong>Attachments (Audit Retained)</strong>
                <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={14} /> Upload Document / Photo
                  <input type="file" hidden onChange={(e) => uploadDoc(e.target.files?.[0], 'preauth')} />
                </label>
              </div>
              {attachments.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No documents uploaded.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {attachments.map((a) => (
                    <div
                      key={a.id}
                      style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 8, border: '1px solid var(--border)', borderRadius: 8 }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Paperclip size={15} />
                        <span>{a.original_name}</span>
                        <span className="badge badge-slate">{a.stage}</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => openBlobEndpoint(`/preauths/${id}/attachments/${a.id}`, a.original_name)}
                      >
                        <FileText size={14} /> Open
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'timeline' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {timeline.map((t, i) => (
              <div
                key={i}
                style={{
                  borderLeft: '3px solid var(--primary)',
                  paddingLeft: 12,
                  paddingTop: 4,
                  paddingBottom: 4,
                }}
              >
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {formatIst(t.at)} • <strong>{t.actor}</strong>
                </div>
                <div style={{ fontWeight: 700 }}>{t.title}</div>
                <div style={{ fontSize: 13 }}>{t.detail}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
