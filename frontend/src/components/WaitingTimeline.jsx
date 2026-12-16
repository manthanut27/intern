import { CheckCircle2, Clock } from 'lucide-react';
import { formatDateOnly } from '../utils/format';

/**
 * X-04: Waiting-period timeline with the date each one ends.
 */
export default function WaitingTimeline({ timeline = [], waitingPeriods = null }) {
  const items = timeline.length > 0
    ? timeline
    : waitingPeriods
      ? [
          {
            rule: 'BR-02',
            label: `${waitingPeriods.initial_wait.required_days}-day initial waiting period`,
            ends_on: waitingPeriods.initial_wait.ends_on,
            elapsed: `${waitingPeriods.initial_wait.days_elapsed} of ${waitingPeriods.initial_wait.required_days} days`,
            passed: waitingPeriods.initial_wait.completed,
          },
          {
            rule: 'BR-03',
            label: `${waitingPeriods.specific_wait.required_months}-month specific / declared PED waiting period`,
            ends_on: waitingPeriods.specific_wait.ends_on,
            elapsed: `${waitingPeriods.specific_wait.months_elapsed} of ${waitingPeriods.specific_wait.required_months} months`,
            passed: waitingPeriods.specific_wait.completed,
          },
        ]
      : [];

  if (items.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ fontWeight: 700, fontSize: 13 }}>Waiting-Period Timeline (BR-02 to BR-04)</div>
      <div className="grid-2">
        {items.map((item) => (
          <div
            key={item.rule}
            style={{
              border: '1px solid var(--border)',
              borderRadius: 8,
              padding: '10px 12px',
              background: item.passed ? 'var(--success-soft)' : 'var(--warning-soft)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
            }}
          >
            {item.passed ? (
              <CheckCircle2 size={18} color="#047857" style={{ flexShrink: 0, marginTop: 2 }} />
            ) : (
              <Clock size={18} color="#b45309" style={{ flexShrink: 0, marginTop: 2 }} />
            )}
            <div style={{ fontSize: 12.5 }}>
              <div style={{ fontWeight: 700 }}>
                {item.rule}: {item.label}
              </div>
              <div style={{ marginTop: 2 }}>
                Progress: <strong>{item.elapsed}</strong> | Eligible from:{' '}
                <strong className="mono">{formatDateOnly(item.ends_on)}</strong>
              </div>
              {item.exempt && (
                <div style={{ marginTop: 2, color: '#047857', fontWeight: 600 }}>
                  Accident case: Exempt from initial waiting period
                </div>
              )}
              {item.applies === false && (
                <div style={{ marginTop: 2, color: 'var(--text-muted)' }}>
                  Selected diagnosis is not a listed specific disease / PED
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
