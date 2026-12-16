import { formatDateIST, formatDateTimeIST, formatINR, getSlaStatus } from '@/utils/format';

describe('formatINR', () => {
  it('formats numbers and decimal strings in Indian Rupee grouping', () => {
    expect(formatINR(125000)).toBe('₹ 1,25,000.00');
    expect(formatINR('125000.00')).toBe('₹ 1,25,000.00');
    expect(formatINR('500000.5')).toBe('₹ 5,00,000.50');
    expect(formatINR(0)).toBe('₹ 0.00');
  });

  it('formats negative amounts with a leading minus sign', () => {
    expect(formatINR(-5000)).toBe('-₹ 5,000.00');
    expect(formatINR('-125000.75')).toBe('-₹ 1,25,000.75');
  });

  it('returns fallback ₹ 0.00 for null, undefined, empty, or non-numeric inputs', () => {
    expect(formatINR(null)).toBe('₹ 0.00');
    expect(formatINR(undefined)).toBe('₹ 0.00');
    expect(formatINR('')).toBe('₹ 0.00');
    expect(formatINR('not-a-number')).toBe('₹ 0.00');
    expect(formatINR(Number.NaN)).toBe('₹ 0.00');
  });
});

describe('IST date formatting', () => {
  it('formats UTC timestamps in Asia/Kolkata (IST)', () => {
    // 2026-05-14T10:30:00Z = 14 May 2026, 04:00 pm IST
    const formattedDateTime = formatDateTimeIST('2026-05-14T10:30:00Z');
    expect(formattedDateTime).toContain('14 May 2026');
    expect(formattedDateTime).toMatch(/4:00\s*pm\s*IST$/i);

    const formattedDate = formatDateIST('2026-05-14T19:00:00Z');
    // 19:00 UTC is 00:30 next day (15 May 2026) in IST
    expect(formattedDate).toBe('15 May 2026');
  });

  it('returns em-dash for missing or invalid date strings', () => {
    expect(formatDateTimeIST(null)).toBe('—');
    expect(formatDateTimeIST(undefined)).toBe('—');
    expect(formatDateTimeIST('invalid-date')).toBe('—');
    expect(formatDateIST(null)).toBe('—');
    expect(formatDateIST('')).toBe('—');
    expect(formatDateIST('invalid-date')).toBe('—');
  });
});

describe('getSlaStatus', () => {
  const baseNow = new Date('2026-06-01T12:00:00Z').getTime();

  it('handles missing or invalid SLA deadlines', () => {
    expect(getSlaStatus(null, baseNow)).toEqual({
      level: 'none',
      breached: false,
      remainingMs: 0,
      label: 'No SLA',
    });
    expect(getSlaStatus(undefined, baseNow)).toEqual({
      level: 'none',
      breached: false,
      remainingMs: 0,
      label: 'No SLA',
    });
    expect(getSlaStatus('not-a-date', baseNow)).toEqual({
      level: 'none',
      breached: false,
      remainingMs: 0,
      label: 'Invalid SLA',
    });
  });

  it('marks breached deadlines as red with overdue duration', () => {
    const twentyMinAgo = new Date(baseNow - 20 * 60_000).toISOString();
    expect(getSlaStatus(twentyMinAgo, baseNow)).toEqual({
      level: 'red',
      breached: true,
      remainingMs: -20 * 60_000,
      label: 'Breached (20m overdue)',
    });

    const seventyFiveMinAgo = new Date(baseNow - 75 * 60_000).toISOString();
    expect(getSlaStatus(seventyFiveMinAgo, baseNow)).toEqual({
      level: 'red',
      breached: true,
      remainingMs: -75 * 60_000,
      label: 'Breached (1h 15m overdue)',
    });
  });

  it('computes green, amber, and red urgency levels for upcoming deadlines', () => {
    const in15Min = new Date(baseNow + 15 * 60_000).toISOString();
    expect(getSlaStatus(in15Min, baseNow)).toEqual({
      level: 'red',
      breached: false,
      remainingMs: 15 * 60_000,
      label: '15m left',
    });

    const in35Min = new Date(baseNow + 35 * 60_000).toISOString();
    expect(getSlaStatus(in35Min, baseNow)).toEqual({
      level: 'amber',
      breached: false,
      remainingMs: 35 * 60_000,
      label: '35m left',
    });

    const in125Min = new Date(baseNow + 125 * 60_000).toISOString();
    expect(getSlaStatus(in125Min, baseNow)).toEqual({
      level: 'green',
      breached: false,
      remainingMs: 125 * 60_000,
      label: '2h 5m left',
    });
  });
});
