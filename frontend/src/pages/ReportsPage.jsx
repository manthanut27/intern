import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/useAuth';
import { formatInr } from '../utils/format';

const REPORTS = [
  { id: 'preauth-register', label: 'Pre-Auth Register' },
  { id: 'queries-pending', label: 'Queries Pending' },
  { id: 'settlement-register', label: 'Settlement Register' },
  { id: 'hospital-summary', label: 'Hospital-Wise Approved vs Settled' },
  { id: 'policy-usage', label: 'Policy-Wise Use of Sum Insured' },
];

export default function ReportsPage() {
  const { user } = useAuth();
  const [report, setReport] = useState('preauth-register');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [hospitalId, setHospitalId] = useState('');

  const { data: hospitals = [] } = useQuery({
    queryKey: ['hospitals'],
    queryFn: async () => (await api.get('/hospitals')).data.hospitals,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['report', report, from, to, hospitalId],
    queryFn: async () => {
      const params = {};
      if (from) params.from = from;
      if (to) params.to = to;
      if (hospitalId && user?.role !== 'hospital_desk') params.hospital_id = hospitalId;
      return (await api.get(`/reports/${report}`, { params })).data;
    },
  });

  const exportCsv = async () => {
    const params = { format: 'csv' };
    if (from) params.from = from;
    if (to) params.to = to;
    if (hospitalId && user?.role !== 'hospital_desk') params.hospital_id = hospitalId;
    const res = await api.get(`/reports/${report}`, { params, responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report}.csv`;
    a.click();
  };

  const headers = data?.headers || [];
  const rows = data?.rows || [];
  const totals = data?.totals || {};

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Operational &amp; Financial Reports (FR-25)</h1>
          <p className="page-subtitle">Filterable registers with totals row and CSV export matching Dashboard figures</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={exportCsv}>
          <Download size={16} /> Export CSV
        </button>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="tabs" style={{ marginBottom: 14 }}>
          {REPORTS.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`tab-btn ${report === r.id ? 'active' : ''}`}
              onClick={() => setReport(r.id)}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
          <div className="field">
            <label>From Date (IST)</label>
            <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="field">
            <label>To Date (IST)</label>
            <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          {user?.role !== 'hospital_desk' && (
            <div className="field" style={{ minWidth: 220 }}>
              <label>Hospital</label>
              <select className="select" value={hospitalId} onChange={(e) => setHospitalId(e.target.value)}>
                <option value="">All Hospitals</option>
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>{h.code} — {h.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        {isLoading ? (
          <div>Loading report...</div>
        ) : rows.length === 0 ? (
          <div style={{ color: 'var(--text-muted)' }}>No records found for this filter.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {headers.map((h) => (
                    <th key={h.key}>{h.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    {headers.map((h) => {
                      const val = r[h.key];
                      const isMoney = /(amount|total|pays|payment|deducted|released|insured|used|held|available)/i.test(h.key);
                      return (
                        <td key={h.key} className={isMoney ? 'mono' : ''}>
                          {isMoney && val != null ? formatInr(val) : (val ?? '—')}
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {Object.keys(totals).length > 0 && (
                  <tr style={{ background: 'var(--primary-soft)', fontWeight: 700 }}>
                    {headers.map((h, idx) => {
                      const t = totals[h.key];
                      const isMoney = /(amount|total|pays|payment|deducted|released|insured|used|held|available)/i.test(h.key);
                      if (idx === 0 && t === undefined) return <td key={h.key}>TOTAL ({totals.count ?? rows.length})</td>;
                      return (
                        <td key={h.key} className="mono">
                          {t !== undefined ? (isMoney ? formatInr(t) : t) : ''}
                        </td>
                      );
                    })}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
