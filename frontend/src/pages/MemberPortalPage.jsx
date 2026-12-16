import { useQuery } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import api from '../api/client';
import CoverBar from '../components/CoverBar';
import WaitingTimeline from '../components/WaitingTimeline';
import { STATUS_BADGES, formatInr, formatIst } from '../utils/format';

/**
 * Member Portal (FR-05, FR-13, X-08):
 * Shows own cover, balance, waiting periods, QR e-card (member ID only), and pre-auth statuses (no remarks).
 */
export default function MemberPortalPage() {
  const { data: coverData, isLoading: loadingCover } = useQuery({
    queryKey: ['me-cover'],
    queryFn: async () => (await api.get('/me/cover')).data,
  });

  const { data: preauths = [], isLoading: loadingPa } = useQuery({
    queryKey: ['me-preauths'],
    queryFn: async () => (await api.get('/me/preauths')).data.preauths,
  });

  if (loadingCover) return <div className="card">Loading your policy cover...</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="page-header">
        <div>
          <h1>My Policy Cover &amp; Cashless E-Card</h1>
          <p className="page-subtitle">View your live balance, waiting periods, and cashless pre-authorization status</p>
        </div>
      </div>

      {coverData && (
        <div className="grid-2" style={{ alignItems: 'stretch' }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
            <div>
              <div className="card-title">
                <span>{coverData.member.name}</span>
                <span className={`badge ${coverData.policy.status === 'Active' ? 'badge-success' : 'badge-danger'}`}>
                  {coverData.policy.status}
                </span>
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>
                Policy <strong className="mono">{coverData.policy.policy_no}</strong> | Valid{' '}
                {coverData.policy.start_date} to {coverData.policy.end_date} | Continuity:{' '}
                <strong className="mono">{coverData.member.continuity_date}</strong>
              </div>
              <CoverBar cover={coverData.cover} policy={coverData.policy} />
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              Co-pay: <strong>{coverData.policy.co_pay_pct}%</strong> | Ward Room Limit:{' '}
              <strong className="mono">{formatInr(coverData.cover.ward_room_limit)}/day</strong> | ICU Limit:{' '}
              <strong className="mono">{formatInr(coverData.cover.icu_room_limit)}/day</strong>
            </div>
          </div>

          <div
            className="card"
            style={{
              background: 'linear-gradient(135deg, #0f1f24 0%, #134e4a 100%)',
              color: '#ffffff',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ flex: 1, minWidth: 180 }}>
              <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#99f6e4' }}>
                ShieldCare Cashless E-Card (X-08)
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 6 }}>{coverData.member.name}</div>
              <div className="mono" style={{ fontSize: 15, color: '#5eead4', marginTop: 4 }}>
                {coverData.member.member_no}
              </div>
              <div style={{ fontSize: 12.5, color: '#cbd5e1', marginTop: 10 }}>
                Policy: <span className="mono">{coverData.policy.policy_no}</span>
              </div>
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                Show this QR at the hospital desk (encodes member ID only)
              </div>
            </div>
            <div style={{ background: '#ffffff', padding: 10, borderRadius: 10 }}>
              <QRCodeSVG value={coverData.member.member_no} size={112} />
            </div>
          </div>
        </div>
      )}

      {coverData && (
        <div className="card">
          <WaitingTimeline waitingPeriods={coverData.waiting_periods} />
        </div>
      )}

      <div className="card">
        <div className="card-title">My Pre-Authorization Requests</div>
        {loadingPa ? (
          <div>Loading requests...</div>
        ) : preauths.length === 0 ? (
          <div style={{ color: 'var(--text-muted)' }}>No pre-authorizations raised yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Pre-Auth No</th>
                  <th>Hospital</th>
                  <th>Diagnosis &amp; Procedure</th>
                  <th>Admission</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Approved / Held</th>
                </tr>
              </thead>
              <tbody>
                {preauths.map((pa) => (
                  <tr key={pa.id}>
                    <td className="mono" style={{ fontWeight: 700 }}>{pa.preauth_no}</td>
                    <td>{pa.hospital_name} ({pa.hospital_city})</td>
                    <td>
                      <div>{pa.diagnosis_name}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{pa.procedure_name}</div>
                    </td>
                    <td style={{ fontSize: 12.5 }}>{formatIst(pa.admission_at)}</td>
                    <td>
                      <span className={`badge ${STATUS_BADGES[pa.status] || 'badge-slate'}`}>{pa.status}</span>
                    </td>
                    <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                      {formatInr(pa.held_amount)}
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
