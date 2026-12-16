import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileText,
  HelpCircle,
  Paperclip,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import api, { getApiError } from '../api/client';
import CoverBar from '../components/CoverBar';
import CalculationBreakdown from '../components/CalculationBreakdown';
import SlaTimerBadge from '../components/SlaTimerBadge';
import TideReveal from '../components/TideReveal';
import { STATUS_BADGES, formatInr, formatIst, openBlobEndpoint } from '../utils/format';

const QUEUE_FILTERS = [
  { id: 'pending', label: 'All Pending' },
  { id: 'Submitted', label: 'New' },
  { id: 'Under review', label: 'In Review' },
  { id: 'Enhancement pending', label: 'Enhancements' },
  { id: 'Query', label: 'Queries Sent' },
];

const INSPECTOR_TABS = [
  { id: 'decide', label: 'Decision & Summary' },
  { id: 'calc', label: 'Calculation Breakdown' },
  { id: 'docs', label: 'Documents & Notes' },
];

export default function MedicalOfficerCockpit() {
  const qc = useQueryClient();
  const [queueFilter, setQueueFilter] = useState('pending');
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [inspectorTab, setInspectorTab] = useState('decide');
  const [remark, setRemark] = useState('');
  const [visibility, setVisibility] = useState('visible_to_hospital');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const { data: lists } = useQuery({
    queryKey: ['lists'],
    queryFn: async () => (await api.get('/lists')).data,
  });

  const { data: preauths = [], isLoading: loadingList } = useQuery({
    queryKey: ['preauths', 'mo-cockpit', queueFilter, emergencyOnly],
    queryFn: async () => {
      const params = {};
      if (queueFilter === 'pending') params.queue = 'pending';
      else params.status = queueFilter;
      if (emergencyOnly) params.emergency = '1';
      return (await api.get('/preauths', { params })).data.preauths;
    },
    refetchInterval: 20000,
  });

  const activeId =
    selectedId && preauths.some((p) => p.id === selectedId)
      ? selectedId
      : preauths[0]?.id ?? null;

  const { data: caseData, isLoading: loadingCase } = useQuery({
    queryKey: ['preauth', activeId],
    queryFn: async () => (await api.get(`/preauths/${activeId}`)).data,
    enabled: Boolean(activeId),
  });

  const runDecision = async (fn, okMsg) => {
    setFeedback({ type: '', text: '' });
    setBusy(true);
    try {
      const res = await fn();
      setRemark('');
      await qc.invalidateQueries({ queryKey: ['preauths'] });
      await qc.invalidateQueries({ queryKey: ['preauth', activeId] });
      await qc.invalidateQueries({ queryKey: ['dashboard'] });
      await qc.invalidateQueries({ queryKey: ['notifications'] });
      setFeedback({ type: 'success', text: typeof okMsg === 'function' ? okMsg(res.data) : okMsg });
    } catch (err) {
      setFeedback({ type: 'danger', text: getApiError(err) });
    } finally {
      setBusy(false);
    }
  };

  const pa = caseData?.preauth;
  const versions = caseData?.versions || [];
  const latestVer = versions[versions.length - 1] || null;
  const activeEnhVer = pa?.active_enhancement_version_no
    ? versions.find((v) => v.version_no === pa.active_enhancement_version_no)
    : null;
  const displayVer = activeEnhVer || latestVer;
  const overlaps = caseData?.overlapping_alerts || [];
  const attachments = caseData?.attachments || [];
  const remarks = caseData?.remarks || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <TideReveal>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <div>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Stethoscope size={21} color="var(--primary)" /> Medical Review Queue
            </h1>
            <p className="page-subtitle">Oldest-first SLA review • Select a case on the left to decide immediately</p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {QUEUE_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`btn btn-sm ${queueFilter === f.id ? 'btn-primary' : ''}`}
                onClick={() => {
                  setQueueFilter(f.id);
                  setFeedback({ type: '', text: '' });
                }}
              >
                {f.label}
              </button>
            ))}
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600, fontSize: 12.5, marginLeft: 6, cursor: 'pointer' }}>
              <input type="checkbox" checked={emergencyOnly} onChange={(e) => setEmergencyOnly(e.target.checked)} />
              Emergency only
            </label>
          </div>
        </div>
      </TideReveal>

      {feedback.text && (
        <div className={`alert ${feedback.type === 'danger' ? 'alert-danger' : 'alert-success'}`}>
          {feedback.text}
        </div>
      )}

      <div className="mo-cockpit">
        {/* Left Queue */}
        <div className="card" style={{ padding: 12 }}>
          <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 10, display: 'flex', justifyContent: 'space-between' }}>
            <span>Queue ({preauths.length})</span>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 500 }}>Oldest first</span>
          </div>

          {loadingList ? (
            <div style={{ color: 'var(--text-muted)' }}>Loading...</div>
          ) : preauths.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No cases in this filter.</div>
          ) : (
            <div className="mo-queue-list">
              {preauths.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    setSelectedId(item.id);
                    setRemark('');
                    setFeedback({ type: '', text: '' });
                  }}
                  className={`mo-queue-card ${item.kind === 'emergency' ? 'emergency' : ''} ${
                    activeId === item.id ? 'selected' : ''
                  }`}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span className="mono" style={{ fontWeight: 700, fontSize: 13 }}>{item.preauth_no}</span>
                    <span className={`badge ${STATUS_BADGES[item.status] || 'badge-slate'}`}>{item.status}</span>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 13, marginTop: 3 }}>{item.member_name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {item.hospital_name} • {item.diagnosis_name}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 7 }}>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      <SlaTimerBadge preauth={item} />
                      {Boolean(item.latest_flagged) && <span className="badge badge-danger">&gt;150%</span>}
                    </div>
                    <span className="mono" style={{ fontWeight: 700, fontSize: 12.5 }}>
                      {formatInr(item.latest_estimate_total || item.held_amount)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Tabbed Inspector */}
        <div className="mo-inspector">
          {!activeId ? (
            <div className="card" style={{ color: 'var(--text-muted)' }}>Select a case from the queue to review.</div>
          ) : loadingCase || !pa ? (
            <div className="card">Loading case...</div>
          ) : (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Sticky Case Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="mono" style={{ fontSize: 18, fontWeight: 800 }}>{pa.preauth_no}</span>
                    <span className={`badge ${STATUS_BADGES[pa.status] || 'badge-slate'}`}>{pa.status}</span>
                    <SlaTimerBadge preauth={pa} />
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                    <strong>{pa.member_name}</strong> ({pa.member_no}) • {pa.hospital_name} • {pa.diagnosis_name}
                  </div>
                </div>
                <Link to={`/preauths/${pa.id}`} className="btn btn-sm">
                  Full Case <ExternalLink size={13} />
                </Link>
              </div>

              {overlaps.length > 0 && (
                <div className="alert alert-warning" style={{ padding: '9px 12px' }}>
                  <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong>Overlapping Hospital Alert:</strong>{' '}
                    {overlaps.map((o) => `${o.preauth_no} at ${o.hospital_name} (${o.status})`).join('; ')}
                  </div>
                </div>
              )}

              {/* Quick Numbers Strip */}
              <div className="grid-3" style={{ gap: 10 }}>
                <div style={{ background: 'var(--surface-alt)', border: '1px solid var(--border)', borderRadius: 10, padding: 10 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>REQUESTED</div>
                  <div className="mono" style={{ fontSize: 17, fontWeight: 700 }}>{formatInr(displayVer?.estimate_total || 0)}</div>
                </div>
                <div style={{ background: 'var(--primary-soft)', border: '1px solid rgba(5,150,105,0.22)', borderRadius: 10, padding: 10 }}>
                  <div style={{ fontSize: 11, color: 'var(--primary)', fontWeight: 700 }}>RULE APPROVED</div>
                  <div className="mono" style={{ fontSize: 17, fontWeight: 800, color: 'var(--primary)' }}>
                    {formatInr(displayVer?.approved_amount || pa.held_amount)}
                  </div>
                </div>
                <div style={{ background: 'var(--surface-alt)', border: '1px solid var(--border)', borderRadius: 10, padding: 10 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>STAY &amp; ROOM</div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 2 }}>
                    {pa.expected_days} days ({pa.room_type.toUpperCase()})
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{formatIst(pa.admission_at)}</div>
                </div>
              </div>

              {/* Inspector Sub-Tabs */}
              <div className="tabs" style={{ marginBottom: 4 }}>
                {INSPECTOR_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`tab-btn ${inspectorTab === t.id ? 'active' : ''}`}
                    onClick={() => setInspectorTab(t.id)}
                  >
                    {t.label}
                    {t.id === 'docs' && ` (${attachments.length + remarks.length})`}
                  </button>
                ))}
              </div>

              {inspectorTab === 'decide' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {caseData.cover_context && (
                    <CoverBar cover={caseData.cover_context.cover} policy={caseData.cover_context.policy} />
                  )}

                  {pa.status === 'Submitted' && (
                    <div style={{ padding: 14, borderRadius: 10, background: 'var(--surface-alt)', border: '1px solid var(--border)' }}>
                      <div style={{ fontWeight: 700, marginBottom: 6 }}>Step 1: Open Case for Review</div>
                      <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text-muted)' }}>
                        Claim this case into <strong>Under review</strong> before approving, querying, or rejecting.
                      </p>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busy}
                        onClick={() => runDecision(() => api.post(`/preauths/${pa.id}/open`), 'Opened for review')}
                      >
                        Open for Medical Review
                      </button>
                    </div>
                  )}

                  {pa.status === 'Under review' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 14, borderRadius: 10, background: 'var(--surface-alt)', border: '1px solid var(--border)' }}>
                      <div className="grid-2" style={{ gap: 10 }}>
                        <div className="field">
                          <label>Quick Query Template</label>
                          <select
                            className="select"
                            value=""
                            onChange={(e) => {
                              if (e.target.value) setRemark(e.target.value);
                            }}
                          >
                            <option value="">-- Insert standard query --</option>
                            {(lists?.ready_made_queries || []).map((q, idx) => (
                              <option key={idx} value={q}>{q}</option>
                            ))}
                          </select>
                        </div>
                        <div className="field">
                          <label>Remark Visibility</label>
                          <select className="select" value={visibility} onChange={(e) => setVisibility(e.target.value)}>
                            <option value="visible_to_hospital">Visible to Hospital</option>
                            <option value="internal">Internal Only</option>
                          </select>
                        </div>
                      </div>

                      <div className="field">
                        <label>Clinical Remark (10+ characters required for Query or Reject)</label>
                        <textarea
                          rows={2}
                          className="textarea"
                          placeholder="Add clinical note or query reason..."
                          value={remark}
                          onChange={(e) => setRemark(e.target.value)}
                        />
                      </div>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busy}
                          onClick={() =>
                            runDecision(
                              () => api.post(`/preauths/${pa.id}/approve`, { remark, visibility }),
                              (d) => `Approved at ${formatInr(d.approved_amount)}`
                            )
                          }
                        >
                          <CheckCircle2 size={15} /> Approve {formatInr(latestVer?.approved_amount)}
                        </button>
                        <button
                          type="button"
                          className="btn btn-warning"
                          disabled={busy}
                          onClick={() => runDecision(() => api.post(`/preauths/${pa.id}/query`, { remark }), 'Query sent')}
                        >
                          <HelpCircle size={15} /> Send Query
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger"
                          disabled={busy}
                          onClick={() => runDecision(() => api.post(`/preauths/${pa.id}/reject`, { remark, visibility }), 'Rejected')}
                        >
                          <XCircle size={15} /> Reject
                        </button>
                      </div>
                    </div>
                  )}

                  {pa.status === 'Enhancement pending' && activeEnhVer && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 14, borderRadius: 10, background: 'var(--surface-alt)', border: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>Enhancement v{activeEnhVer.version_no}</strong>
                        {Boolean(activeEnhVer.flagged) && <span className="badge badge-danger">&gt;150% Flagged</span>}
                      </div>
                      <div style={{ fontSize: 13 }}><strong>Reason:</strong> {activeEnhVer.reason}</div>
                      <textarea
                        rows={2}
                        className="textarea"
                        placeholder="Decision remark (10+ chars required to reject)..."
                        value={remark}
                        onChange={(e) => setRemark(e.target.value)}
                      />
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busy}
                          onClick={() =>
                            runDecision(
                              () => api.post(`/preauths/${pa.id}/enhancements/${activeEnhVer.version_no}/decision`, { decision: 'approve', remark }),
                              (d) => `Enhancement approved at ${formatInr(d.approved_amount)}`
                            )
                          }
                        >
                          <CheckCircle2 size={15} /> Approve Enhancement
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger"
                          disabled={busy}
                          onClick={() =>
                            runDecision(
                              () => api.post(`/preauths/${pa.id}/enhancements/${activeEnhVer.version_no}/decision`, { decision: 'reject', remark }),
                              'Enhancement rejected'
                            )
                          }
                        >
                          <XCircle size={15} /> Reject Enhancement
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {inspectorTab === 'calc' && displayVer && (
                <CalculationBreakdown
                  calculation={{
                    rawTotal: displayVer.estimate_total,
                    finalApproved: displayVer.approved_amount,
                    decisionOutcome: displayVer.decision_outcome,
                    steps: displayVer.steps || [],
                  }}
                />
              )}

              {inspectorTab === 'docs' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>Attachments ({attachments.length})</div>
                    {attachments.length === 0 ? (
                      <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No attachments uploaded.</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {attachments.map((a) => (
                          <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, padding: 8, border: '1px solid var(--border)', borderRadius: 8 }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <Paperclip size={14} /> {a.original_name}
                            </span>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => openBlobEndpoint(`/preauths/${pa.id}/attachments/${a.id}`, a.original_name)}
                            >
                              <FileText size={13} /> Open
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>Remarks ({remarks.length})</div>
                    {remarks.length === 0 ? (
                      <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No remarks yet.</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {remarks.map((r) => (
                          <div key={r.id} style={{ fontSize: 12.5, padding: 9, borderRadius: 8, background: r.visibility === 'internal' ? '#fff7ed' : 'var(--surface-alt)', border: '1px solid var(--border)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <strong>{r.user_name}</strong>
                              <span className={`badge ${r.visibility === 'internal' ? 'badge-warning' : 'badge-info'}`}>
                                {r.visibility === 'internal' ? 'Internal' : 'Visible'}
                              </span>
                            </div>
                            <div style={{ marginTop: 3 }}>{r.body}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
