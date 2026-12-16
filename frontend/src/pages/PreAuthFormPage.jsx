import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Calculator, Plus, Search, ShieldAlert, Trash2, Upload, WifiOff, X } from 'lucide-react';
import api, { getApiError } from '../api/client';
import CoverBar from '../components/CoverBar';
import CalculationBreakdown from '../components/CalculationBreakdown';
import WaitingTimeline from '../components/WaitingTimeline';
import { formatInr, saveOfflineDraft } from '../utils/format';

const HEADS = [
  'Room rent',
  'Doctor',
  'OT',
  'Investigations',
  'Medicines',
  'Consumables',
  'Non-payable',
];

function defaultIstInputValue(offsetHours = 0) {
  const d = new Date(Date.now() + offsetHours * 3600 * 1000);
  const ist = new Date(d.getTime() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 16);
}

export default function PreAuthFormPage({ emergencyMode = false }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialMemberId = searchParams.get('memberId') || '';

  const [memberId, setMemberId] = useState(initialMemberId);
  const [memberSearch, setMemberSearch] = useState('');
  const [diagnosisCode, setDiagnosisCode] = useState('K35');
  const [procedureCode, setProcedureCode] = useState('PROC-APP');
  const [kind, setKind] = useState(emergencyMode ? 'emergency' : 'planned');
  const [accident, setAccident] = useState(false);
  const [admissionLocal, setAdmissionLocal] = useState(() => defaultIstInputValue(emergencyMode ? -1 : 2));
  const [expectedDays, setExpectedDays] = useState(emergencyMode ? 2 : 4);
  const [roomType, setRoomType] = useState('ward');
  const [lines, setLines] = useState(
    emergencyMode
      ? [
          { head: 'Room rent', amount: 10000, non_payable_id: null, description: '' },
          { head: 'Doctor', amount: 25000, non_payable_id: null, description: '' },
          { head: 'Medicines', amount: 15000, non_payable_id: null, description: '' },
        ]
      : [
          { head: 'Room rent', amount: 32000, non_payable_id: null, description: '' },
          { head: 'Doctor', amount: 40000, non_payable_id: null, description: '' },
          { head: 'OT', amount: 60000, non_payable_id: null, description: '' },
          { head: 'Investigations', amount: 20000, non_payable_id: null, description: '' },
          { head: 'Medicines', amount: 30000, non_payable_id: null, description: '' },
          { head: 'Consumables', amount: 10000, non_payable_id: null, description: '' },
        ]
  );
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [failures, setFailures] = useState([]);
  const [duplicates, setDuplicates] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const { data: members = [] } = useQuery({
    queryKey: ['members-all'],
    queryFn: async () => (await api.get('/members')).data.members,
  });

  const { data: lists } = useQuery({
    queryKey: ['lists'],
    queryFn: async () => (await api.get('/lists')).data,
  });

  const selectedMember = members.find((m) => String(m.member.id) === String(memberId));
  const memberFilter = memberSearch.trim().toLowerCase();
  const filteredMembers = memberFilter
    ? members.filter(
        (m) =>
          m.member.member_no.toLowerCase().includes(memberFilter) ||
          m.member.name.toLowerCase().includes(memberFilter) ||
          m.policy.policy_no.toLowerCase().includes(memberFilter) ||
          String(m.member.id) === String(memberId)
      )
    : members;
  const selectedProcedure = (lists?.procedures || []).find((p) => p.code === procedureCode);
  const effectiveKind = emergencyMode ? 'emergency' : kind;
  const effectiveDays = selectedProcedure?.is_day_care ? 1 : expectedDays;

  const estimateTotal = lines.reduce((sum, l) => sum + Number(l.amount || 0), 0);

  const buildPayload = () => ({
    member_id: Number(memberId),
    diagnosis_code: diagnosisCode,
    procedure_code: procedureCode,
    kind: effectiveKind,
    accident,
    admission_at: `${admissionLocal}:00+05:30`,
    expected_days: Number(effectiveDays),
    room_type: roomType,
    lines: lines.map((l) => ({
      head: l.head,
      amount: Number(l.amount || 0),
      non_payable_id: l.non_payable_id ? Number(l.non_payable_id) : null,
      description: l.description || null,
    })),
  });

  const runPreview = async () => {
    setError('');
    setFailures([]);
    if (!memberId) {
      setError('Select a member first.');
      return;
    }
    if (!admissionLocal) {
      setError('Admission date and time are required.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.post('/preauths/preview', buildPayload());
      setPreviewData(res.data);
      if (!res.data.eligibility.eligible) {
        setFailures(res.data.eligibility.failures);
      }
    } catch (err) {
      setError(getApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (shouldSubmit) => {
    setError('');
    setFailures([]);
    setDuplicates([]);
    if (!memberId) {
      setError('Please select a member.');
      return;
    }
    if (!admissionLocal) {
      setError('Admission date and time are required.');
      return;
    }

    // X-14: Offline emergency draft queued on device
    if (emergencyMode && shouldSubmit && !navigator.onLine) {
      saveOfflineDraft({ payload: buildPayload(), member_name: selectedMember?.member?.name });
      window.dispatchEvent(new CustomEvent('offline-drafts:changed'));
      setError('Device is offline. Emergency draft saved locally and will submit when back online (48h rule uses server receipt time).');
      return;
    }

    setBusy(true);
    try {
      const res = await api.post('/preauths', { ...buildPayload(), submit: shouldSubmit });
      const newId = res.data.preauth_id;
      if (attachmentFile && newId) {
        const fd = new FormData();
        fd.append('file', attachmentFile);
        fd.append('stage', 'preauth');
        await api.post(`/preauths/${newId}/attachments`, fd);
      }
      if (res.data.duplicate_warnings?.length > 0) {
        setDuplicates(res.data.duplicate_warnings);
      }
      navigate(`/preauths/${newId}`);
    } catch (err) {
      const data = err?.response?.data;
      if (data?.failures) {
        setFailures(data.failures);
        setPreviewData((prev) => ({
          ...(prev || {}),
          eligibility: {
            eligible: false,
            failures: data.failures,
            waiting_period_timeline: data.waiting_period_timeline || [],
          },
        }));
      }
      setError(
        data?.preauth_id
          ? `Saved as Draft (#${data.preauth_id}), but submission blocked by eligibility rules.`
          : getApiError(err)
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <Link to="/desk" className="back-crumb">
          <ArrowLeft size={14} /> Back to Hospital Desk
        </Link>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <div>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {emergencyMode && <ShieldAlert size={22} color="#d97706" />}
              {emergencyMode ? 'Emergency Quick Pre-Authorization' : 'New Cashless Pre-Authorization'}
            </h1>
            <p className="page-subtitle">
              {emergencyMode
                ? 'Fast 1-hour SLA emergency filing with offline draft support'
                : 'Check eligibility, preview approved amount, save a Draft, or Submit for review'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <Link to="/preauths/new" className={`btn btn-sm ${!emergencyMode ? 'btn-primary' : ''}`}>
              Planned Request
            </Link>
            <Link to="/emergency" className={`btn btn-sm ${emergencyMode ? 'btn-warning' : ''}`}>
              <ShieldAlert size={14} /> Emergency (1h)
            </Link>
          </div>
        </div>
      </div>

      {!navigator.onLine && emergencyMode && (
        <div className="alert alert-warning">
          <WifiOff size={16} />
          <span>You are currently offline. Submitting will save an offline emergency draft to send once back online.</span>
        </div>
      )}

      {error && (
        <div className="alert alert-danger">
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>{error}</div>
        </div>
      )}

      {failures.length > 0 && (
        <div className="alert alert-danger" style={{ flexDirection: 'column', gap: 6 }}>
          <strong>Eligibility Checks Failed:</strong>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {failures.map((f, i) => (
              <li key={i}>
                <strong>{f.rule}:</strong> {f.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {duplicates.length > 0 && (
        <div className="alert alert-warning">
          <strong>Possible Duplicate:</strong> Found {duplicates.length} existing request(s) for this member &amp; hospital within 7 days.
        </div>
      )}

      <div className="card">
        <div className="card-title">1. Member, Admission &amp; Clinical Details</div>
        <div className="grid-2" style={{ gap: 14 }}>
          <div className="field">
            <label>Member (Filter &amp; Select)</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="input-wrap">
                <Search size={14} className="input-icon-left" />
                <input
                  className="input has-left has-right"
                  placeholder="Quick-filter by name, MEM-101, or policy no..."
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                />
                {memberSearch && (
                  <button type="button" className="input-icon-btn" onClick={() => setMemberSearch('')} aria-label="Clear member filter">
                    <X size={13} />
                  </button>
                )}
              </div>
              <select className="select" value={memberId} onChange={(e) => setMemberId(e.target.value)} required>
                <option value="">-- Select Member ({filteredMembers.length} shown) --</option>
                {filteredMembers.map((m) => (
                  <option key={m.member.id} value={m.member.id}>
                    {m.member.member_no} — {m.member.name} ({m.policy.policy_no} | Avail: {formatInr(m.cover.available)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label>Admission Type</label>
            <select className="select" value={effectiveKind} onChange={(e) => setKind(e.target.value)} disabled={emergencyMode}>
              <option value="planned">Planned Admission (4h SLA)</option>
              <option value="emergency">Emergency Admission (1h SLA)</option>
            </select>
          </div>

          <div className="field">
            <label>Diagnosis</label>
            <select className="select" value={diagnosisCode} onChange={(e) => setDiagnosisCode(e.target.value)}>
              {(lists?.diagnoses || []).map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.name} {d.is_specific_disease ? '(24m Specific Wait)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Procedure</label>
            <select className="select" value={procedureCode} onChange={(e) => setProcedureCode(e.target.value)}>
              {(lists?.procedures || []).map((p) => (
                <option key={p.code} value={p.code}>
                  {p.code} — {p.name}
                  {p.sub_limit ? ` (Sub-limit: ${formatInr(p.sub_limit)})` : ''}
                  {p.is_day_care ? ' [Day-care]' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Admission Date &amp; Time (IST)</label>
            <input
              type="datetime-local"
              className="input"
              value={admissionLocal}
              onChange={(e) => setAdmissionLocal(e.target.value)}
            />
          </div>

          <div className="grid-2" style={{ gap: 10 }}>
            <div className="field">
              <label>Expected Stay (Days)</label>
              <input
                type="number"
                min={1}
                className="input"
                value={effectiveDays}
                disabled={Boolean(selectedProcedure?.is_day_care)}
                onChange={(e) => setExpectedDays(e.target.value)}
              />
            </div>

            <div className="field">
              <label>Room Type</label>
              <select className="select" value={roomType} onChange={(e) => setRoomType(e.target.value)}>
                <option value="ward">Ward (1% cap/day)</option>
                <option value="icu">ICU (2% cap/day)</option>
              </select>
            </div>
          </div>
        </div>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 14, fontWeight: 600, cursor: 'pointer' }}>
          <input type="checkbox" checked={accident} onChange={(e) => setAccident(e.target.checked)} />
          Accident / Trauma Case (Exempt from 30-day initial waiting period BR-02)
        </label>

        {selectedMember && (
          <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
            <CoverBar cover={selectedMember.cover} policy={selectedMember.policy} />
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title">
          <span>2. Estimate Breakdown by Head</span>
          <span className="mono" style={{ fontSize: 15, color: 'var(--primary)' }}>
            Total: {formatInr(estimateTotal)}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="estimate-line-header">
            <span>Cost Head</span>
            <span>Amount (₹)</span>
            <span>Line Note / Non-Payable Item</span>
            <span />
          </div>
          {lines.map((line, idx) => (
            <div key={idx} className="estimate-line-row">
              <select
                className="select"
                value={line.head}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx] = { ...next[idx], head: e.target.value, non_payable_id: null };
                  setLines(next);
                }}
              >
                {HEADS.map((h) => (
                  <option key={h} value={h}>{h}</option>
                ))}
              </select>

              <input
                type="number"
                min={0}
                step="0.01"
                className="input mono"
                value={line.amount}
                onChange={(e) => {
                  const next = [...lines];
                  next[idx] = { ...next[idx], amount: e.target.value };
                  setLines(next);
                }}
              />

              {line.head === 'Non-payable' ? (
                <select
                  className="select"
                  value={line.non_payable_id || ''}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx] = { ...next[idx], non_payable_id: e.target.value || null };
                    setLines(next);
                  }}
                >
                  <option value="">-- Non-payable item --</option>
                  {(lists?.non_payables || []).map((np) => (
                    <option key={np.id} value={np.id}>{np.item_name}</option>
                  ))}
                </select>
              ) : (
                <input
                  className="input"
                  placeholder="Optional line note"
                  value={line.description || ''}
                  onChange={(e) => {
                    const next = [...lines];
                    next[idx] = { ...next[idx], description: e.target.value };
                    setLines(next);
                  }}
                />
              )}

              <button
                type="button"
                className="btn btn-sm"
                disabled={lines.length <= 1}
                onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                aria-label="Remove line"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setLines([...lines, { head: 'Medicines', amount: 0, non_payable_id: null, description: '' }])}
          >
            <Plus size={14} /> Add Cost Line
          </button>

          <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
            <Upload size={14} /> {attachmentFile ? attachmentFile.name : 'Attach Estimate / Clinical Note'}
            <input
              type="file"
              hidden
              onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
            />
          </label>
        </div>

        <div className="helper-hint" style={{ marginTop: 14 }}>
          <span>
            <strong>Preview</strong> simulates deductions without reserving balance • <strong>Draft</strong> saves progress without starting the SLA timer • <strong>Submit</strong> starts the review clock immediately.
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 12, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
          <button type="button" className="btn" disabled={busy} onClick={runPreview}>
            <Calculator size={16} /> Check Eligibility &amp; Cost Preview
          </button>
          {!emergencyMode && (
            <button type="button" className="btn" disabled={busy} onClick={() => handleCreate(false)}>
              Save Draft
            </button>
          )}
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => handleCreate(true)}>
            {emergencyMode ? 'Submit Emergency Pre-Auth' : 'Submit Pre-Auth'}
          </button>
        </div>
      </div>

      {previewData?.eligibility?.waiting_period_timeline && (
        <div className="card">
          <WaitingTimeline timeline={previewData.eligibility.waiting_period_timeline} />
        </div>
      )}

      {previewData?.calculation && (
        <div className="card">
          <CalculationBreakdown calculation={previewData.calculation} indicative />
        </div>
      )}
    </div>
  );
}
