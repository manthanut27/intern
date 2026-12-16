import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Maximize2, ShieldCheck, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import api from '../api/client';
import CoverBar from '../components/CoverBar';
import FlowStepper from '../components/FlowStepper';
import TideReveal from '../components/TideReveal';
import WaitingTimeline from '../components/WaitingTimeline';
import { STATUS_BADGES, formatInr, formatIst, openBlobEndpoint } from '../utils/format';

function getMemberFriendlyNote(status) {
  switch (status) {
    case 'Submitted':
    case 'Under review':
      return 'Hospital request received — our medical team is reviewing it.';
    case 'Query':
      return 'Medical team asked the hospital for additional clinical documents.';
    case 'Approved':
      return 'Cashless cover approved — hospital can proceed with admission.';
    case 'Admitted':
      return 'Patient admitted under cashless cover.';
    case 'Enhancement pending':
      return 'Hospital requested an increase in approved amount (under medical review).';
    case 'Discharged':
      return 'Patient discharged — awaiting final settlement calculation.';
    case 'Settled':
      return 'Final settlement approved — insurer payout queued for hospital.';
    case 'Paid':
      return 'Cashless claim settled and paid to the hospital.';
    default:
      return '';
  }
}

export default function MemberPortalPage() {
  const [qrExpanded, setQrExpanded] = useState(false);

  const { data: coverData, isLoading: loadingCover } = useQuery({
    queryKey: ['me-cover'],
    queryFn: async () => (await api.get('/me/cover')).data,
  });

  const { data: preauths = [], isLoading: loadingPa } = useQuery({
    queryKey: ['me-preauths'],
    queryFn: async () => (await api.get('/me/preauths')).data.preauths,
  });

  if (loadingCover) return <div className="card">Loading your health cover...</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>Hello, {coverData?.member?.name || 'Member'}</h1>
          <p className="page-subtitle">Your live cover balance, cashless E-Card, and hospital requests</p>
        </div>
        {coverData && (
          <button type="button" className="btn btn-primary" onClick={() => setQrExpanded(true)}>
            <Maximize2 size={15} /> Open E-Card QR
          </button>
        )}
      </div>

      {coverData && (
        <TideReveal delay={40}>
          <div className="grid-2" style={{ alignItems: 'stretch' }}>
            <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
              <div>
                <div className="card-title">
                  <span>Available Health Cover</span>
                  <span className={`badge ${coverData.policy.status === 'Active' ? 'badge-success' : 'badge-danger'}`}>
                    {coverData.policy.status}
                  </span>
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>
                  Policy <strong className="mono">{coverData.policy.policy_no}</strong> • Valid {coverData.policy.start_date} to {coverData.policy.end_date}
                </div>
                <CoverBar cover={coverData.cover} policy={coverData.policy} />
              </div>

              <div className="grid-3" style={{ gap: 8 }}>
                <div style={{ background: 'var(--surface-alt)', border: '1px solid var(--border)', borderRadius: 8, padding: 9 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>YOUR CO-PAY</div>
                  <div className="mono" style={{ fontSize: 15, fontWeight: 700 }}>{coverData.policy.co_pay_pct}%</div>
                </div>
                <div style={{ background: 'var(--surface-alt)', border: '1px solid var(--border)', borderRadius: 8, padding: 9 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>WARD / DAY</div>
                  <div className="mono" style={{ fontSize: 15, fontWeight: 700 }}>{formatInr(coverData.cover.ward_room_limit)}</div>
                </div>
                <div style={{ background: 'var(--surface-alt)', border: '1px solid var(--border)', borderRadius: 8, padding: 9 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>ICU / DAY</div>
                  <div className="mono" style={{ fontSize: 15, fontWeight: 700 }}>{formatInr(coverData.cover.icu_room_limit)}</div>
                </div>
              </div>
            </div>

            <div
              className="card"
              style={{
                background: 'linear-gradient(135deg, #0f1f24 0%, #115e59 65%, #0d9488 100%)',
                color: '#ffffff',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 16,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ flex: 1, minWidth: 185 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#99f6e4' }}>
                  <ShieldCheck size={14} /> Cashless E-Card
                </div>
                <div style={{ fontSize: 21, fontWeight: 700, marginTop: 6 }}>{coverData.member.name}</div>
                <div className="mono" style={{ fontSize: 15, color: '#5eead4', marginTop: 3 }}>
                  {coverData.member.member_no}
                </div>
                <div style={{ fontSize: 12.5, color: '#e2e8f0', marginTop: 10 }}>
                  Policy: <span className="mono">{coverData.policy.policy_no}</span>
                </div>
                <div style={{ fontSize: 12, color: '#99f6e4', marginTop: 4 }}>
                  Show this QR code at any network hospital desk.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQrExpanded(true)}
                style={{ background: '#ffffff', padding: 10, borderRadius: 12, border: 'none', cursor: 'pointer' }}
                title="Enlarge QR code"
              >
                <QRCodeSVG value={coverData.member.member_no} size={114} />
              </button>
            </div>
          </div>
        </TideReveal>
      )}

      {coverData && (
        <TideReveal delay={80}>
          <div className="card">
            <WaitingTimeline waitingPeriods={coverData.waiting_periods} />
          </div>
        </TideReveal>
      )}

      <TideReveal delay={120}>
        <div className="card">
          <div className="card-title">My Cashless Requests ({preauths.length})</div>

          {loadingPa ? (
            <div>Loading your requests...</div>
          ) : preauths.length === 0 ? (
            <div style={{ color: 'var(--text-muted)' }}>No cashless hospital requests yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {preauths.map((pa) => {
                const hasApprovalLetter = ['Approved', 'Admitted', 'Enhancement pending', 'Discharged', 'Settled', 'Paid'].includes(pa.status);
                const hasSettlementSheet = ['Settled', 'Paid'].includes(pa.status);
                const friendlyNote = getMemberFriendlyNote(pa.status);
                return (
                  <div
                    key={pa.id}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 12,
                      padding: 15,
                      background: 'var(--surface-alt)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span className="mono" style={{ fontWeight: 700, fontSize: 15 }}>{pa.preauth_no}</span>
                          <span className={`badge ${STATUS_BADGES[pa.status] || 'badge-slate'}`}>{pa.status}</span>
                        </div>
                        <div style={{ fontWeight: 600, marginTop: 3 }}>
                          {pa.hospital_name} ({pa.hospital_city})
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                          {pa.diagnosis_name} • {pa.procedure_name} • {formatIst(pa.admission_at)}
                        </div>
                        {friendlyNote && (
                          <div style={{ fontSize: 12.5, color: 'var(--primary)', fontWeight: 600, marginTop: 4 }}>
                            {friendlyNote}
                          </div>
                        )}
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>APPROVED / HELD</div>
                        <div className="mono" style={{ fontSize: 18, fontWeight: 700, color: 'var(--primary)' }}>
                          {formatInr(pa.held_amount)}
                        </div>
                      </div>
                    </div>

                    <FlowStepper status={pa.status} />

                    {(hasApprovalLetter || hasSettlementSheet) && (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {hasApprovalLetter && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => openBlobEndpoint(`/preauths/${pa.id}/approval-letter.pdf`, `approval-${pa.preauth_no}.pdf`)}
                          >
                            <Download size={13} /> Approval Letter PDF
                          </button>
                        )}
                        {hasSettlementSheet && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => openBlobEndpoint(`/settlements/${pa.id}/sheet.pdf`, `settlement-${pa.preauth_no}.pdf`)}
                          >
                            <Download size={13} /> Settlement Sheet PDF
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </TideReveal>

      {qrExpanded && coverData && (
        <div className="modal-backdrop" onClick={() => setQrExpanded(false)}>
          <div className="modal-panel" onClick={(e) => e.stopPropagation()} style={{ textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <strong>Cashless E-Card QR Pass</strong>
              <button type="button" className="btn btn-sm" onClick={() => setQrExpanded(false)}>
                <X size={15} />
              </button>
            </div>
            <div style={{ background: '#ffffff', padding: 16, borderRadius: 12, border: '1px solid var(--border)', display: 'inline-block' }}>
              <QRCodeSVG value={coverData.member.member_no} size={220} />
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, marginTop: 12 }}>{coverData.member.name}</div>
            <div className="mono" style={{ fontSize: 15, color: 'var(--primary)', fontWeight: 700 }}>
              {coverData.member.member_no}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 6 }}>
              Policy {coverData.policy.policy_no}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
