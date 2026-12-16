import { formatInr } from '../utils/format';

/**
 * X-02: Visual breakdown of each calculation step following BR-07 order.
 */
export default function CalculationBreakdown({ calculation, indicative = false }) {
  if (!calculation) return null;
  const { steps = [], perHeadBreakdown = [], rawTotal, finalApproved, decisionOutcome } = calculation;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {indicative && (
        <div className="alert alert-info">
          <strong>Indicative Cost Preview (X-01):</strong> Uses exact BR-07 rules, holds no money, and saves no records.
        </div>
      )}

      <div className="grid-3">
        <div className="kpi-card">
          <div className="kpi-label">Estimate / Billed Total</div>
          <div className="kpi-value mono">{formatInr(rawTotal)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">{indicative ? 'Likely Approved' : 'Calculated Approved'}</div>
          <div className="kpi-value mono" style={{ color: 'var(--primary)' }}>
            {formatInr(finalApproved)}
          </div>
          {decisionOutcome && (
            <div className="kpi-sub" style={{ textTransform: 'capitalize' }}>
              {decisionOutcome.replace(/_/g, ' ')}
            </div>
          )}
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Likely Patient Share</div>
          <div className="kpi-value mono" style={{ color: 'var(--warning)' }}>
            {formatInr(Number(rawTotal || 0) - Number(finalApproved || 0))}
          </div>
        </div>
      </div>

      <div>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>Step-by-Step BR-07 Calculation</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {steps.map((s) => (
            <div
              key={s.step}
              style={{
                border: '1px solid var(--border)',
                borderRadius: 8,
                padding: '9px 12px',
                background: 'var(--surface-alt)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>
                  Step {s.step}: {s.title}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {s.removed && Number(s.removed) > 0 && `Removed non-payable: ${formatInr(s.removed)} `}
                  {s.ratio && Number(s.ratio) < 1 && `Room cap ratio applied: ${s.ratio} (actual ${formatInr(s.actualDailyRent)}/day vs cap ${formatInr(s.capPerDay)}/day) `}
                  {s.subLimit && `Sub-limit: ${formatInr(s.subLimit)} (${s.subLimitApplied ? 'capped' : 'within limit'}) `}
                  {s.coPayAmount && `Co-pay deducted: ${formatInr(s.coPayAmount)} `}
                  {s.availableSumInsured && `Available cover: ${formatInr(s.availableSumInsured)} `}
                </div>
              </div>
              <div className="mono" style={{ fontWeight: 700, fontSize: 13.5 }}>
                {formatInr(s.after)}
              </div>
            </div>
          ))}
        </div>
      </div>

      {perHeadBreakdown?.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Cost Head</th>
                <th style={{ textAlign: 'right' }}>Entered</th>
                <th style={{ textAlign: 'right' }}>After Discount</th>
                <th style={{ textAlign: 'right' }}>After Room Cap</th>
              </tr>
            </thead>
            <tbody>
              {perHeadBreakdown.map((row) => (
                <tr key={row.head}>
                  <td>{row.head}</td>
                  <td className="mono" style={{ textAlign: 'right' }}>{formatInr(row.raw)}</td>
                  <td className="mono" style={{ textAlign: 'right' }}>{formatInr(row.afterDiscount)}</td>
                  <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>{formatInr(row.afterRoomCap)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
