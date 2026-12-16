import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Eye, EyeOff, Lock, Plus, Search, Settings, ShieldCheck, Sliders, Users, X } from 'lucide-react';
import api, { getApiError } from '../api/client';
import TideReveal from '../components/TideReveal';
import { ROLE_LABELS, formatDateOnly, formatInr, formatIst } from '../utils/format';

export default function AdminPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState('hospitals');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [nowMs] = useState(() => Date.now());
  const [roleFilter, setRoleFilter] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [showUserPw, setShowUserPw] = useState(false);
  const [pwResetRow, setPwResetRow] = useState({ id: null, password: '' });

  // Hospital form
  const [hForm, setHForm] = useState({
    code: '', name: '', city: '', tier: 'Tier 1',
    contract_start: '2026-01-01', contract_end: '2028-12-31',
    discount_pct: 0, tax_pct: 0,
  });

  // Member/Policy form
  const [mForm, setMForm] = useState({
    policy_no: '', policy_type: 'individual', start_date: '2026-01-01', end_date: '2027-12-31',
    premium_paid: true, room_rent_pct: 1, icu_rent_pct: 2, co_pay_pct: 10,
    sum_insured: 500000, member_no: '', name: '', mobile: '', continuity_date: '2026-01-01',
    declared_diseases: [],
  });

  // Clinical & non-payable forms
  const [diagForm, setDiagForm] = useState({ code: '', name: '', is_specific_disease: false });
  const [procForm, setProcForm] = useState({ code: '', name: '', sub_limit: '', is_day_care: false });
  const [npForm, setNpForm] = useState({ item_name: '', category: 'Non-Medical' });

  // User form
  const [uForm, setUForm] = useState({
    username: '', name: '', role: 'hospital_desk', hospital_id: '1', member_id: '', password: '',
  });

  // Settings form
  const [settingKey, setSettingKey] = useState('planned_sla_hours');
  const [settingVal, setSettingVal] = useState('4');
  const [settingRemark, setSettingRemark] = useState('');

  const { data: hospitals = [] } = useQuery({
    queryKey: ['admin-hospitals'],
    queryFn: async () => (await api.get('/admin/hospitals')).data.hospitals,
  });
  const { data: members = [] } = useQuery({
    queryKey: ['admin-members'],
    queryFn: async () => (await api.get('/admin/members')).data.members,
  });
  const { data: lists } = useQuery({
    queryKey: ['admin-lists'],
    queryFn: async () => (await api.get('/admin/lists')).data,
  });
  const { data: users = [] } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => (await api.get('/admin/users')).data.users,
  });
  const { data: settingsData } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: async () => (await api.get('/admin/settings')).data,
  });

  const run = async (fn, ok) => {
    setErr('');
    setMsg('');
    try {
      const customOk = await fn();
      await qc.invalidateQueries();
      setMsg(typeof customOk === 'string' && customOk ? customOk : ok);
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  const activeHospitals = hospitals.filter((h) => !h.suspended).length;
  const lockedUsers = users.filter((u) => u.locked_until && new Date(u.locked_until).getTime() > nowMs).length;
  const userQ = userSearch.trim().toLowerCase();
  const filteredUsers = users.filter((u) => {
    if (roleFilter && u.role !== roleFilter) return false;
    if (!userQ) return true;
    return (
      u.username.toLowerCase().includes(userQ) ||
      u.name.toLowerCase().includes(userQ) ||
      (u.hospital_name || '').toLowerCase().includes(userQ) ||
      (u.member_no || '').toLowerCase().includes(userQ)
    );
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Settings size={22} color="var(--primary)" /> Governance &amp; Rule Control Plane
          </h1>
          <p className="page-subtitle">
            Manage hospital network contracts, policies &amp; members, clinical code catalogs, RBAC accounts, and versioned business rules
          </p>
        </div>
      </div>

      {/* Governance KPI Strip */}
      <TideReveal delay={50}>
      <div className="grid-4">
        <div className="kpi-card accent-left">
          <div className="kpi-label">Network Hospitals</div>
          <div className="kpi-value mono">{hospitals.length}</div>
          <div className="kpi-sub">{activeHospitals} active • {hospitals.length - activeHospitals} suspended</div>
        </div>
        <div className="kpi-card accent-left">
          <div className="kpi-label">Enrolled Members</div>
          <div className="kpi-value mono">{members.length}</div>
          <div className="kpi-sub">Active covers &amp; waiting-period baselines</div>
        </div>
        <div className={`kpi-card ${lockedUsers > 0 ? 'danger-left' : 'accent-left'}`}>
          <div className="kpi-label">System Users</div>
          <div className="kpi-value mono">{users.length}</div>
          <div className="kpi-sub">{lockedUsers} locked account(s)</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Rule Versions Logged</div>
          <div className="kpi-value mono">{settingsData?.history?.length ?? 0}</div>
          <div className="kpi-sub">Append-only change log</div>
        </div>
      </div>
      </TideReveal>

      {err && <div className="alert alert-danger">{err}</div>}
      {msg && <div className="alert alert-success">{msg}</div>}

      <TideReveal delay={110}>
      <div className="card">
        <div className="tabs">
          <button type="button" className={`tab-btn ${tab === 'hospitals' ? 'active' : ''}`} onClick={() => setTab('hospitals')}>
            <Building2 size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
            Network Hospitals ({hospitals.length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'members' ? 'active' : ''}`} onClick={() => setTab('members')}>
            <ShieldCheck size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
            Members &amp; Policies ({members.length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'lists' ? 'active' : ''}`} onClick={() => setTab('lists')}>
            Clinical &amp; Non-Payable Catalog
          </button>
          <button type="button" className={`tab-btn ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>
            <Users size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
            Users &amp; Locks ({users.length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'settings' ? 'active' : ''}`} onClick={() => setTab('settings')}>
            <Sliders size={14} style={{ verticalAlign: '-2px', marginRight: 5 }} />
            Rule Settings &amp; History
          </button>
        </div>

        {/* HOSPITALS */}
        {tab === 'hospitals' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ padding: 14, border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface-alt)' }}>
              <div style={{ fontWeight: 700, marginBottom: 10, fontSize: 13.5 }}>Onboard Network Hospital</div>
              <div className="grid-4" style={{ gap: 10 }}>
                <div className="field">
                  <label>Hospital Code</label>
                  <input className="input mono" placeholder="HOSP-D" value={hForm.code} onChange={(e) => setHForm({ ...hForm, code: e.target.value })} />
                </div>
                <div className="field">
                  <label>Hospital Name</label>
                  <input className="input" placeholder="City Care Hospital" value={hForm.name} onChange={(e) => setHForm({ ...hForm, name: e.target.value })} />
                </div>
                <div className="field">
                  <label>City</label>
                  <input className="input" placeholder="Bengaluru" value={hForm.city} onChange={(e) => setHForm({ ...hForm, city: e.target.value })} />
                </div>
                <div className="field">
                  <label>Tier</label>
                  <input className="input" placeholder="Tier 1" value={hForm.tier} onChange={(e) => setHForm({ ...hForm, tier: e.target.value })} />
                </div>
                <div className="field">
                  <label>Contract Start</label>
                  <input type="date" className="input" value={hForm.contract_start} onChange={(e) => setHForm({ ...hForm, contract_start: e.target.value })} />
                </div>
                <div className="field">
                  <label>Contract End</label>
                  <input type="date" className="input" value={hForm.contract_end} onChange={(e) => setHForm({ ...hForm, contract_end: e.target.value })} />
                </div>
                <div className="field">
                  <label>Discount %</label>
                  <input type="number" className="input mono" value={hForm.discount_pct} onChange={(e) => setHForm({ ...hForm, discount_pct: e.target.value })} />
                </div>
                <div className="field">
                  <label>TDS Tax %</label>
                  <input type="number" className="input mono" value={hForm.tax_pct} onChange={(e) => setHForm({ ...hForm, tax_pct: e.target.value })} />
                </div>
              </div>
              <div style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => run(() => api.post('/admin/hospitals', hForm), 'Hospital added')}
                >
                  <Plus size={14} /> Add Network Hospital
                </button>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Code</th><th>Name</th><th>City</th><th>Tier</th><th>Contract</th><th>Discount</th><th>Tax</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {hospitals.map((h) => (
                    <tr key={h.id}>
                      <td className="mono" style={{ fontWeight: 700 }}>{h.code}</td>
                      <td><strong>{h.name}</strong></td>
                      <td>{h.city}</td>
                      <td>{h.tier}</td>
                      <td className="mono">{formatDateOnly(h.contract_start)} to {formatDateOnly(h.contract_end)}</td>
                      <td className="mono">{h.discount_pct}%</td>
                      <td className="mono">{h.tax_pct}%</td>
                      <td>
                        <span className={`badge ${h.suspended ? 'badge-danger' : 'badge-success'}`}>
                          {h.suspended ? 'Suspended' : 'Active'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            run(() => api.patch(`/admin/hospitals/${h.id}`, { suspended: !h.suspended }), 'Hospital status updated')
                          }
                        >
                          {h.suspended ? 'Reinstate' : 'Suspend'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MEMBERS & POLICIES */}
        {tab === 'members' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ padding: 14, border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface-alt)' }}>
              <div style={{ fontWeight: 700, marginBottom: 10, fontSize: 13.5 }}>Enroll Member &amp; Policy</div>
              <div className="grid-4" style={{ gap: 10 }}>
                <div className="field">
                  <label>Policy No</label>
                  <input className="input mono" placeholder="POL-IND-009" value={mForm.policy_no} onChange={(e) => setMForm({ ...mForm, policy_no: e.target.value })} />
                </div>
                <div className="field">
                  <label>Policy Type</label>
                  <select className="select" value={mForm.policy_type} onChange={(e) => setMForm({ ...mForm, policy_type: e.target.value })}>
                    <option value="individual">Individual</option>
                    <option value="floater">Floater</option>
                  </select>
                </div>
                <div className="field">
                  <label>Policy Start</label>
                  <input type="date" className="input" value={mForm.start_date} onChange={(e) => setMForm({ ...mForm, start_date: e.target.value })} />
                </div>
                <div className="field">
                  <label>Policy End</label>
                  <input type="date" className="input" value={mForm.end_date} onChange={(e) => setMForm({ ...mForm, end_date: e.target.value })} />
                </div>
                <div className="field">
                  <label>Sum Insured (INR)</label>
                  <input type="number" className="input mono" value={mForm.sum_insured} onChange={(e) => setMForm({ ...mForm, sum_insured: e.target.value })} />
                </div>
                <div className="field">
                  <label>Co-pay %</label>
                  <input type="number" className="input mono" value={mForm.co_pay_pct} onChange={(e) => setMForm({ ...mForm, co_pay_pct: e.target.value })} />
                </div>
                <div className="field">
                  <label>Ward / ICU Cap %</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input type="number" className="input mono" title="Ward %" value={mForm.room_rent_pct} onChange={(e) => setMForm({ ...mForm, room_rent_pct: e.target.value })} />
                    <input type="number" className="input mono" title="ICU %" value={mForm.icu_rent_pct} onChange={(e) => setMForm({ ...mForm, icu_rent_pct: e.target.value })} />
                  </div>
                </div>
                <div className="field">
                  <label>Continuity Date</label>
                  <input type="date" className="input" value={mForm.continuity_date} onChange={(e) => setMForm({ ...mForm, continuity_date: e.target.value })} />
                </div>
                <div className="field">
                  <label>Member No</label>
                  <input className="input mono" placeholder="MEM-109" value={mForm.member_no} onChange={(e) => setMForm({ ...mForm, member_no: e.target.value })} />
                </div>
                <div className="field">
                  <label>Member Full Name</label>
                  <input className="input" placeholder="Full Name" value={mForm.name} onChange={(e) => setMForm({ ...mForm, name: e.target.value })} />
                </div>
                <div className="field">
                  <label>Mobile</label>
                  <input className="input mono" placeholder="9876543219" value={mForm.mobile} onChange={(e) => setMForm({ ...mForm, mobile: e.target.value })} />
                </div>
                <div className="field" style={{ justifyContent: 'flex-end' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input type="checkbox" checked={mForm.premium_paid} onChange={(e) => setMForm({ ...mForm, premium_paid: e.target.checked })} />
                    Premium Paid (Active)
                  </label>
                </div>
              </div>

              {lists?.diagnoses?.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
                    Declared Pre-Existing Diseases (24-Month Wait)
                  </div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {lists.diagnoses.map((d) => {
                      const checked = mForm.declared_diseases.includes(d.code);
                      return (
                        <label key={d.code} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...mForm.declared_diseases, d.code]
                                : mForm.declared_diseases.filter((c) => c !== d.code);
                              setMForm({ ...mForm, declared_diseases: next });
                            }}
                          />
                          <span className="mono">{d.code}</span> ({d.name})
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => run(() => api.post('/admin/members', mForm), 'Member & policy saved')}
                >
                  <Plus size={14} /> Add Member / Policy
                </button>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Member</th><th>Policy</th><th>Type</th><th>Dates</th><th>Continuity</th><th>Sum Insured</th><th>Used</th><th>Co-pay</th><th>PED</th></tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.id}>
                      <td><strong>{m.name}</strong> <span className="mono">({m.member_no})</span></td>
                      <td className="mono">{m.policy_no}</td>
                      <td>{m.policy_type}</td>
                      <td className="mono" style={{ fontSize: 12 }}>{formatDateOnly(m.start_date)} → {formatDateOnly(m.end_date)}</td>
                      <td className="mono">{formatDateOnly(m.continuity_date)}</td>
                      <td className="mono">{formatInr(m.sum_insured)}</td>
                      <td className="mono">{formatInr(m.amount_used)}</td>
                      <td className="mono">{m.co_pay_pct}%</td>
                      <td className="mono">{m.declared_diseases?.length ? m.declared_diseases.join(', ') : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CLINICAL & NON-PAYABLE LISTS */}
        {tab === 'lists' && lists && (
          <div className="grid-3" style={{ alignItems: 'start' }}>
            <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 14 }}>
              <h3 style={{ marginTop: 0 }}>Diagnosis Codes</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12, paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
                <input className="input mono" placeholder="Code (e.g. E11)" value={diagForm.code} onChange={(e) => setDiagForm({ ...diagForm, code: e.target.value })} />
                <input className="input" placeholder="Diagnosis name" value={diagForm.name} onChange={(e) => setDiagForm({ ...diagForm, name: e.target.value })} />
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
                  <input type="checkbox" checked={diagForm.is_specific_disease} onChange={(e) => setDiagForm({ ...diagForm, is_specific_disease: e.target.checked })} />
                  24-month specific waiting period
                </label>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    run(async () => {
                      await api.post('/admin/lists/diagnoses', diagForm);
                      setDiagForm({ code: '', name: '', is_specific_disease: false });
                    }, 'Diagnosis code saved')
                  }
                >
                  Save Diagnosis
                </button>
              </div>
              <ul style={{ paddingLeft: 18, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {lists.diagnoses.map((d) => (
                  <li key={d.code}>
                    <strong className="mono">{d.code}</strong> — {d.name} {d.is_specific_disease ? <span className="badge badge-warning">24m Wait</span> : ''}
                  </li>
                ))}
              </ul>
            </div>

            <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 14 }}>
              <h3 style={{ marginTop: 0 }}>Procedures &amp; Sub-Limits</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12, paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
                <input className="input mono" placeholder="Code (e.g. PROC-ENT)" value={procForm.code} onChange={(e) => setProcForm({ ...procForm, code: e.target.value })} />
                <input className="input" placeholder="Procedure name" value={procForm.name} onChange={(e) => setProcForm({ ...procForm, name: e.target.value })} />
                <input type="number" className="input mono" placeholder="Sub-limit INR (optional)" value={procForm.sub_limit} onChange={(e) => setProcForm({ ...procForm, sub_limit: e.target.value })} />
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
                  <input type="checkbox" checked={procForm.is_day_care} onChange={(e) => setProcForm({ ...procForm, is_day_care: e.target.checked })} />
                  Day-care procedure (1 day stay)
                </label>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    run(async () => {
                      await api.post('/admin/lists/procedures', {
                        ...procForm,
                        sub_limit: procForm.sub_limit === '' ? null : Number(procForm.sub_limit),
                      });
                      setProcForm({ code: '', name: '', sub_limit: '', is_day_care: false });
                    }, 'Procedure saved')
                  }
                >
                  Save Procedure
                </button>
              </div>
              <ul style={{ paddingLeft: 18, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {lists.procedures.map((p) => (
                  <li key={p.code}>
                    <strong className="mono">{p.code}</strong> — {p.name}{' '}
                    {p.sub_limit && <span className="mono">({formatInr(p.sub_limit)})</span>}{' '}
                    {p.is_day_care ? <span className="badge badge-info">Day-Care</span> : ''}
                  </li>
                ))}
              </ul>
            </div>

            <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 14 }}>
              <h3 style={{ marginTop: 0 }}>Non-Payable Items</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12, paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
                <input className="input" placeholder="Item name (e.g. Admission Kit)" value={npForm.item_name} onChange={(e) => setNpForm({ ...npForm, item_name: e.target.value })} />
                <input className="input" placeholder="Category" value={npForm.category} onChange={(e) => setNpForm({ ...npForm, category: e.target.value })} />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    run(async () => {
                      await api.post('/admin/lists/non-payables', npForm);
                      setNpForm({ item_name: '', category: 'Non-Medical' });
                    }, 'Non-payable item added')
                  }
                >
                  Add Non-Payable
                </button>
              </div>
              <ul style={{ paddingLeft: 18, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {lists.non_payables.map((n) => (
                  <li key={n.id}>
                    {n.item_name} <span style={{ color: 'var(--text-muted)' }}>({n.category})</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* USERS */}
        {tab === 'users' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ padding: 14, border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface-alt)' }}>
              <div style={{ fontWeight: 700, marginBottom: 4, fontSize: 13.5 }}>Provision Role Account</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
                Hospital Desk accounts are scoped to one hospital; Member accounts link to one policyholder; Medical Officer, Claims Manager, and Admin have global access.
              </div>
              <div className="grid-4" style={{ gap: 10 }}>
                <div className="field">
                  <label>Username (min 3 chars)</label>
                  <input className="input mono" autoComplete="off" placeholder="e.g. desk_hosp_c" value={uForm.username} onChange={(e) => setUForm({ ...uForm, username: e.target.value })} />
                </div>
                <div className="field">
                  <label>Full Name</label>
                  <input className="input" autoComplete="off" placeholder="e.g. Priya Sharma" value={uForm.name} onChange={(e) => setUForm({ ...uForm, name: e.target.value })} />
                </div>
                <div className="field">
                  <label>Role</label>
                  <select
                    className="select"
                    value={uForm.role}
                    onChange={(e) => {
                      const nextRole = e.target.value;
                      setUForm({
                        ...uForm,
                        role: nextRole,
                        hospital_id: nextRole === 'hospital_desk' ? (uForm.hospital_id || (hospitals[0]?.id ? String(hospitals[0].id) : '')) : '',
                        member_id: nextRole === 'member' ? uForm.member_id : '',
                      });
                    }}
                  >
                    <option value="hospital_desk">Hospital Desk</option>
                    <option value="medical_officer">Medical Officer</option>
                    <option value="claims_manager">Claims Manager</option>
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div className="field">
                  <label>Password (min 6 chars)</label>
                  <div className="input-wrap">
                    <input
                      type={showUserPw ? 'text' : 'password'}
                      className="input has-right"
                      autoComplete="new-password"
                      placeholder="Set initial password"
                      value={uForm.password}
                      onChange={(e) => setUForm({ ...uForm, password: e.target.value })}
                    />
                    <button
                      type="button"
                      className="input-icon-btn"
                      onClick={() => setShowUserPw((v) => !v)}
                      aria-label={showUserPw ? 'Hide password' : 'Show password'}
                    >
                      {showUserPw ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>
                {uForm.role === 'hospital_desk' && (
                  <div className="field">
                    <label>Assigned Hospital</label>
                    <select className="select" value={uForm.hospital_id || (hospitals[0]?.id ? String(hospitals[0].id) : '')} onChange={(e) => setUForm({ ...uForm, hospital_id: e.target.value })}>
                      <option value="">-- Select Hospital --</option>
                      {hospitals.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                    </select>
                  </div>
                )}
                {uForm.role === 'member' && (
                  <div className="field">
                    <label>Linked Member</label>
                    <select className="select" value={uForm.member_id} onChange={(e) => setUForm({ ...uForm, member_id: e.target.value })}>
                      <option value="">-- Select Member --</option>
                      {members.map((m) => <option key={m.id} value={m.id}>{m.member_no} — {m.name}</option>)}
                    </select>
                  </div>
                )}
              </div>
              <div style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    run(async () => {
                      const effectiveHospitalId = uForm.role === 'hospital_desk'
                        ? (uForm.hospital_id || (hospitals[0]?.id ? String(hospitals[0].id) : ''))
                        : '';
                      const createdUsername = uForm.username.trim();
                      const createdRoleLabel = ROLE_LABELS[uForm.role] || uForm.role;
                      await api.post('/admin/users', {
                        username: createdUsername,
                        name: uForm.name.trim(),
                        role: uForm.role,
                        password: uForm.password,
                        hospital_id: effectiveHospitalId ? Number(effectiveHospitalId) : null,
                        member_id: uForm.role === 'member' && uForm.member_id ? Number(uForm.member_id) : null,
                      });
                      setUForm((prev) => ({
                        ...prev,
                        username: '',
                        name: '',
                        password: '',
                      }));
                      return `Created user "${createdUsername}" (${createdRoleLabel}). Sign out and log in with Username "${createdUsername}".`;
                    }, 'User created')
                  }
                >
                  <Plus size={14} /> Create User
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <strong>Registered Accounts ({filteredUsers.length} of {users.length})</strong>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <div className="input-wrap" style={{ width: 230 }}>
                  <Search size={14} className="input-icon-left" />
                  <input
                    className="input has-left has-right"
                    placeholder="Filter username, name..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                  />
                  {userSearch && (
                    <button type="button" className="input-icon-btn" onClick={() => setUserSearch('')} aria-label="Clear search">
                      <X size={13} />
                    </button>
                  )}
                </div>
                <select className="select" style={{ width: 190 }} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                  <option value="">All Roles</option>
                  {Object.entries(ROLE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>{label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Username</th><th>Name</th><th>Role</th><th>Scope</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => {
                    const isLocked = u.locked_until && new Date(u.locked_until).getTime() > nowMs;
                    return (
                      <tr key={u.id}>
                        <td className="mono">{u.username}</td>
                        <td>{u.name}</td>
                        <td><span className="badge badge-slate">{ROLE_LABELS[u.role] || u.role}</span></td>
                        <td>{u.hospital_name || u.member_no || 'Global'}</td>
                        <td>
                          {isLocked ? (
                            <span className="badge badge-danger"><Lock size={11} /> Locked</span>
                          ) : (
                            <span className={`badge ${u.active ? 'badge-success' : 'badge-slate'}`}>
                              {u.active ? 'Active' : 'Disabled'}
                            </span>
                          )}
                        </td>
                        <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={!isLocked && !u.failed_attempts}
                            title={isLocked ? 'Unlock account' : 'Account is not locked'}
                            onClick={() => run(() => api.patch(`/admin/users/${u.id}`, { unlock: true }), 'User unlocked')}
                          >
                            {isLocked ? 'Unlock' : 'Unlocked'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => run(() => api.patch(`/admin/users/${u.id}`, { active: !u.active }), 'User status updated')}
                          >
                            {u.active ? 'Disable' : 'Enable'}
                          </button>
                          {pwResetRow.id === u.id ? (
                            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                              <input
                                type="password"
                                className="input"
                                autoComplete="new-password"
                                style={{ width: 135, padding: '4px 8px', fontSize: 12 }}
                                placeholder="New pw (6+)"
                                value={pwResetRow.password}
                                onChange={(e) => setPwResetRow({ id: u.id, password: e.target.value })}
                              />
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() =>
                                  run(async () => {
                                    await api.patch(`/admin/users/${u.id}`, { password: pwResetRow.password });
                                    setPwResetRow({ id: null, password: '' });
                                    return `Password updated for "${u.username}".`;
                                  }, 'Password updated')
                                }
                              >
                                Save
                              </button>
                              <button type="button" className="btn btn-sm" onClick={() => setPwResetRow({ id: null, password: '' })}>
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => setPwResetRow({ id: u.id, password: '' })}
                            >
                              Set Password
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* RULE SETTINGS */}
        {tab === 'settings' && settingsData && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="grid-4" style={{ gap: 10 }}>
              {Object.entries(settingsData.active).map(([key, val]) => (
                <div key={key} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: 10, background: 'var(--surface-alt)' }}>
                  <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{key}</div>
                  <div className="mono" style={{ fontSize: 17, fontWeight: 700, color: 'var(--primary)', marginTop: 2 }}>{String(val)}</div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', padding: 14, border: '1px solid var(--border)', borderRadius: 10 }}>
              <div className="field">
                <label>Rule Setting Key</label>
                <select className="select" value={settingKey} onChange={(e) => { setSettingKey(e.target.value); setSettingVal(String(settingsData.active[e.target.value] ?? '')); }}>
                  {Object.keys(settingsData.active).map((k) => <option key={k} value={k}>{k}</option>)}
                </select>
              </div>
              <div className="field">
                <label>New Value</label>
                <input className="input mono" value={settingVal} onChange={(e) => setSettingVal(e.target.value)} />
              </div>
              <div className="field" style={{ flex: 1, minWidth: 220 }}>
                <label>Change Reason</label>
                <input className="input" placeholder="Reason for change" value={settingRemark} onChange={(e) => setSettingRemark(e.target.value)} />
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() =>
                  run(() => api.post('/admin/settings', { setting_key: settingKey, setting_value: settingVal, remark: settingRemark || 'Updated via console' }), 'Setting updated and logged in history')
                }
              >
                Save New Setting Version
              </button>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Key</th><th>Value</th><th>Effective From</th><th>Changed By</th><th>Remark</th></tr>
                </thead>
                <tbody>
                  {settingsData.history.map((h) => (
                    <tr key={h.id}>
                      <td className="mono">{h.setting_key}</td>
                      <td className="mono" style={{ fontWeight: 700 }}>{h.setting_value}</td>
                      <td style={{ fontSize: 12 }}>{formatIst(h.effective_from)}</td>
                      <td>{h.changed_by_name || 'System'}</td>
                      <td>{h.remark}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
      </TideReveal>
    </div>
  );
}
