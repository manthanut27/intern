import { formatInr } from '../utils/format';

/**
 * X-03: Cover bar showing used, held, and available (never below zero).
 */
export default function CoverBar({ cover, policy }) {
  if (!cover) return null;
  const si = Math.max(0, Number(cover.sum_insured || 0));
  const used = Math.max(0, Number(cover.amount_used || 0));
  const held = Math.max(0, Number(cover.held_amount || 0));
  const avail = Math.max(0, Number(cover.available || 0));

  const pct = (v) => (si > 0 ? Math.min(100, (v / si) * 100) : 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ fontWeight: 700, fontSize: 13.5 }}>
          {cover.label || 'Policy Cover'}{' '}
          {policy?.type && (
            <span className="badge badge-slate" style={{ marginLeft: 6, textTransform: 'capitalize' }}>
              {policy.type}
            </span>
          )}
        </div>
        <div className="mono" style={{ fontSize: 13, fontWeight: 700 }}>
          Sum Insured: {formatInr(si)}
        </div>
      </div>

      <div className="cover-bar-track" aria-label="Cover utilization bar">
        <div className="cover-seg-used" style={{ width: `${pct(used)}%` }} title={`Used: ${formatInr(used)}`} />
        <div className="cover-seg-held" style={{ width: `${pct(held)}%` }} title={`Held: ${formatInr(held)}`} />
        <div className="cover-seg-avail" style={{ width: `${pct(avail)}%` }} title={`Available: ${formatInr(avail)}`} />
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: 12.5 }}>
        <span>
          <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: '#334155', marginRight: 5 }} />
          Used: <strong className="mono">{formatInr(used)}</strong>
        </span>
        <span>
          <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: '#d97706', marginRight: 5 }} />
          Held (all hospitals): <strong className="mono">{formatInr(held)}</strong>
        </span>
        <span>
          <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: '#0f766e', marginRight: 5 }} />
          Available: <strong className="mono" style={{ color: 'var(--primary)' }}>{formatInr(avail)}</strong>
        </span>
        {cover.ward_room_limit && (
          <span style={{ color: 'var(--text-muted)' }}>
            Room Limit: <strong className="mono">{formatInr(cover.ward_room_limit)}/day</strong> (ICU:{' '}
            <strong className="mono">{formatInr(cover.icu_room_limit)}/day</strong>)
          </span>
        )}
      </div>
    </div>
  );
}
