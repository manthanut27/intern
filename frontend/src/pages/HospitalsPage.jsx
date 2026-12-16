import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2 } from 'lucide-react';
import api from '../api/client';
import { formatDateOnly } from '../utils/format';

export default function HospitalsPage() {
  const [city, setCity] = useState('');

  const { data: hospitals = [], isLoading } = useQuery({
    queryKey: ['hospitals', city],
    queryFn: async () => (await api.get('/hospitals', { params: city ? { city } : {} })).data.hospitals,
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Network Hospitals Directory</h1>
          <p className="page-subtitle">Search empanelled cashless hospitals by city and verify contract validity</p>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="field" style={{ maxWidth: 340 }}>
          <label>Filter by City (FR-02)</label>
          <input
            className="input"
            placeholder="e.g. Mumbai, Pune, Delhi..."
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </div>
      </div>

      <div className="card">
        {isLoading ? (
          <div>Loading hospitals...</div>
        ) : (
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
        )}
      </div>
    </div>
  );
}
