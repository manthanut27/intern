import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api, { getApiError } from '../api/client';
import { formatDateOnly, formatInr, formatIst } from '../utils/format';

export default function AdminPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState('hospitals');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [nowMs] = useState(() => Date.now());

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
  });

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
      await fn();
      await qc.invalidateQueries();
      setMsg(ok);
    } catch (e) {
      setErr(getApiError(e));
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Admin Master &amp; Rule Console</h1>
          <p className="page-subtitle">Manage network hospitals, policies, members, clinical lists, users, and rule settings history</p>
        </div>
      </div>

      {err && <div className="alert alert-danger" style={{ marginBottom: 12 }}>{err}</div>}
      {msg && <div className="alert alert-success" style={{ marginBottom: 12 }}>{msg}</div>}

      <div className="card">
        <div className="tabs">
          <button type="button" className={`tab-btn ${tab === 'hospitals' ? 'active' : ''}`} onClick={() => setTab('hospitals')}>
            Network Hospitals ({hospitals.length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'members' ? 'active' : ''}`} onClick={() => setTab('members')}>
            Members &amp; Policies ({members.length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'lists' ? 'active' : ''}`} onClick={() => setTab('lists')}>
            Clinical &amp; Non-Payable Lists
          </button>
          <button type="button" className={`tab-btn ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>
            Users ({users.length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'settings' ? 'active' : ''}`} onClick={() => setTab('settings')}>
            Rule Settings &amp; History (X-12)
          </button>
        </div>

        {tab === 'hospitals' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="grid-4" style={{ gap: 10 }}>
              <input className="input" placeholder="Code (e.g. HOSP-D)" value={hForm.code} onChange={(e) => setHForm({ ...hForm, code: e.target.value })} />
              <input className="input" placeholder="Hospital Name" value={hForm.name} onChange={(e) => setHForm({ ...hForm, name: e.target.value })} />
              <input className="input" placeholder="City" value={hForm.city} onChange={(e) => setHForm({ ...hForm, city: e.target.value })} />
              <input className="input" placeholder="Tier" value={hForm.tier} onChange={(e) => setHForm({ ...hForm, tier: e.target.value })} />
              <input type="date" className="input" value={hForm.contract_start} onChange={(e) => setHForm({ ...hForm, contract_start: e.target.value })} />
              <input type="date" className="input" value={hForm.contract_end} onChange={(e) => setHForm({ ...hForm, contract_end: e.target.value })} />
              <input type="number" className="input" placeholder="Discount %" value={hForm.discount_pct} onChange={(e) => setHForm({ ...hForm, discount_pct: e.target.value })} />
              <input type="number" className="input" placeholder="TDS Tax %" value={hForm.tax_pct} onChange={(e) => setHForm({ ...hForm, tax_pct: e.target.value })} />
            </div>
            <div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => run(() => api.post('/admin/hospitals', hForm), 'Hospital added')}
              >
                + Add Network Hospital
              </button>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Code</th><th>Name</th><th>City</th><th>Contract</th><th>Discount</th><th>Tax</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {hospitals.map((h) => (
                    <tr key={h.id}>
                      <td className="mono">{h.code}</td>
                      <td>{h.name}</td>
                      <td>{h.city}</td>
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

        {tab === 'members' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="grid-4" style={{ gap: 10 }}>
              <input className="input" placeholder="Policy No" value={mForm.policy_no} onChange={(e) => setMForm({ ...mForm, policy_no: e.target.value })} />
              <select className="select" value={mForm.policy_type} onChange={(e) => setMForm({ ...mForm, policy_type: e.target.value })}>
                <option value="individual">Individual</option>
                <option value="floater">Floater</option>
              </select>
              <input type="number" className="input" placeholder="Sum Insured" value={mForm.sum_insured} onChange={(e) => setMForm({ ...mForm, sum_insured: e.target.value })} />
              <input type="number" className="input" placeholder="Co-pay %" value={mForm.co_pay_pct} onChange={(e) => setMForm({ ...mForm, co_pay_pct: e.target.value })} />
              <input className="input" placeholder="Member No (MEM-109)" value={mForm.member_no} onChange={(e) => setMForm({ ...mForm, member_no: e.target.value })} />
              <input className="input" placeholder="Full Name" value={mForm.name} onChange={(e) => setMForm({ ...mForm, name: e.target.value })} />
              <input className="input" placeholder="Mobile" value={mForm.mobile} onChange={(e) => setMForm({ ...mForm, mobile: e.target.value })} />
              <input type="date" className="input" value={mForm.continuity_date} onChange={(e) => setMForm({ ...mForm, continuity_date: e.target.value })} />
            </div>
            <div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => run(() => api.post('/admin/members', mForm), 'Member & policy saved')}
              >
                + Add Member / Policy
              </button>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Member</th><th>Policy</th><th>Type</th><th>Continuity</th><th>Sum Insured</th><th>Used</th><th>Co-pay</th></tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.id}>
                      <td><strong>{m.name}</strong> <span className="mono">({m.member_no})</span></td>
                      <td className="mono">{m.policy_no}</td>
                      <td>{m.policy_type}</td>
                      <td className="mono">{formatDateOnly(m.continuity_date)}</td>
                      <td className="mono">{formatInr(m.sum_insured)}</td>
                      <td className="mono">{formatInr(m.amount_used)}</td>
                      <td className="mono">{m.co_pay_pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'lists' && lists && (
          <div className="grid-3" style={{ alignItems: 'start' }}>
            <div>
              <h3>Diagnosis Codes</h3>
              <ul style={{ paddingLeft: 18 }}>
                {lists.diagnoses.map((d) => (
                  <li key={d.code}>
                    <strong className="mono">{d.code}</strong> — {d.name} {d.is_specific_disease ? <span className="badge badge-warning">24m Wait</span> : ''}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3>Procedures &amp; Sub-Limits</h3>
              <ul style={{ paddingLeft: 18 }}>
                {lists.procedures.map((p) => (
                  <li key={p.code}>
                    <strong className="mono">{p.code}</strong> — {p.name}{' '}
                    {p.sub_limit && <span className="mono">({formatInr(p.sub_limit)})</span>}{' '}
                    {p.is_day_care ? <span className="badge badge-info">Day-Care</span> : ''}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3>Non-Payable Items</h3>
              <ul style={{ paddingLeft: 18 }}>
                {lists.non_payables.map((n) => (
                  <li key={n.id}>
                    {n.item_name} <span style={{ color: 'var(--text-muted)' }}>({n.category})</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {tab === 'users' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="grid-4" style={{ gap: 10 }}>
              <input className="input" placeholder="Username" value={uForm.username} onChange={(e) => setUForm({ ...uForm, username: e.target.value })} />
              <input className="input" placeholder="Full Name" value={uForm.name} onChange={(e) => setUForm({ ...uForm, name: e.target.value })} />
              <select className="select" value={uForm.role} onChange={(e) => setUForm({ ...uForm, role: e.target.value })}>
                <option value="hospital_desk">Hospital Desk</option>
                <option value="medical_officer">Medical Officer</option>
                <option value="claims_manager">Claims Manager</option>
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
              <input type="password" className="input" placeholder="Password (min 6)" value={uForm.password} onChange={(e) => setUForm({ ...uForm, password: e.target.value })} />
              {uForm.role === 'hospital_desk' && (
                <select className="select" value={uForm.hospital_id} onChange={(e) => setUForm({ ...uForm, hospital_id: e.target.value })}>
                  {hospitals.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                </select>
              )}
              {uForm.role === 'member' && (
                <select className="select" value={uForm.member_id} onChange={(e) => setUForm({ ...uForm, member_id: e.target.value })}>
                  <option value="">-- Select Member --</option>
                  {members.map((m) => <option key={m.id} value={m.id}>{m.member_no} — {m.name}</option>)}
                </select>
              )}
            </div>
            <div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => run(() => api.post('/admin/users', uForm), 'User created')}
              >
                + Create User
              </button>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Username</th><th>Name</th><th>Role</th><th>Scope</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="mono">{u.username}</td>
                      <td>{u.name}</td>
                      <td>{u.role}</td>
                      <td>{u.hospital_name || u.member_no || 'Global'}</td>
                      <td>
                        {u.locked_until && new Date(u.locked_until).getTime() > nowMs ? (
                          <span className="badge badge-danger">Locked</span>
                        ) : (
                          <span className={`badge ${u.active ? 'badge-success' : 'badge-slate'}`}>
                            {u.active ? 'Active' : 'Disabled'}
                          </span>
                        )}
                      </td>
                      <td style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => run(() => api.patch(`/admin/users/${u.id}`, { unlock: true }), 'User unlocked')}
                        >
                          Unlock
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => run(() => api.patch(`/admin/users/${u.id}`, { active: !u.active }), 'User status updated')}
                        >
                          {u.active ? 'Disable' : 'Enable'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'settings' && settingsData && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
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
              <div className="field" style={{ minWidth: 240 }}>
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
    </div>
  );
}
