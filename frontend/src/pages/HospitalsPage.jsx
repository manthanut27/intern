import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2, MapPin, ShieldCheck } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/useAuth';
import { formatDateOnly } from '../utils/format';

export default function HospitalsPage() {
  const { user } = useAuth();
  const [city, setCity] = useState('');
  const isMember = user?.role === 'member';

  const { data: hospitals = [], isLoading } = useQuery({
    queryKey: ['hospitals', city],
    queryFn: async () => (await api.get('/hospitals', { params: city ? { city } : {} })).data.hospitals,
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{isMember ? 'Find Cashless Network Hospitals' : 'Network Hospitals Directory'}</h1>
          <p className="page-subtitle">
            {isMember
              ? 'Search empanelled cashless hospitals near you and check active cashless status'
              : 'Search empanelled cashless hospitals by city and verify contract validity, discounts & TDS'}
          </p>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="field" style={{ maxWidth: 360 }}>
          <label>Search by City</label>
          <input
            className="input"
            placeholder="e.g. Mumbai, Pune, Delhi..."
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="card">Loading hospitals...</div>
      ) : isMember ? (
        <div className="grid-3">
          {hospitals.map((h) => (
            <div key={h.id} className="card" style={{ marginTop: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Building2 size={18} color="var(--primary)" />
                  <strong>{h.name}</strong>
                </div>
                <span className={`badge ${h.suspended ? 'badge-danger' : 'badge-success'}`}>
                  {h.suspended ? 'Suspended' : 'Cashless Active'}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-muted)' }}>
                <MapPin size={14} /> {h.city} • {h.tier}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-muted)' }}>
                <ShieldCheck size={14} /> Valid until <span className="mono">{formatDateOnly(h.contract_end)}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Hospital Name</th>
                  <th>City</th>
                  <th>Tier</th>
                  <th>Contract Dates</th>
                  <th>Discount %</th>
                  <th>TDS Tax %</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {hospitals.map((h) => (
                  <tr key={h.id}>
                    <td className="mono" style={{ fontWeight: 700 }}>{h.code}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Building2 size={15} color="var(--primary)" />
                        <strong>{h.name}</strong>
                      </div>
                    </td>
                    <td>{h.city}</td>
                    <td>{h.tier}</td>
                    <td className="mono" style={{ fontSize: 12.5 }}>
                      {formatDateOnly(h.contract_start)} to {formatDateOnly(h.contract_end)}
                    </td>
                    <td className="mono">{Number(h.discount_pct).toFixed(2)}%</td>
                    <td className="mono">{Number(h.tax_pct).toFixed(2)}%</td>
                    <td>
                      <span className={`badge ${h.suspended ? 'badge-danger' : 'badge-success'}`}>
                        {h.suspended ? 'Suspended' : 'Active'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
