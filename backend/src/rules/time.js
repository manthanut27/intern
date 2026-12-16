const IST_OFFSET_MS = 330 * 60 * 1000;

function toDate(value) {
  if (value instanceof Date) return new Date(value.getTime());
  if (typeof value === 'string') {
    // Handle MySQL 'YYYY-MM-DD HH:mm:ss' as UTC
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
      return new Date(value.replace(' ', 'T') + 'Z');
    }
    // Handle date-only 'YYYY-MM-DD' as IST midnight -> UTC
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return new Date(`${value}T00:00:00+05:30`);
    }
    return new Date(value);
  }
  return new Date(value);
}

function toMySqlUtc(value) {
  const d = toDate(value);
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

function toIstDateString(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }
  const d = toDate(value);
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  return ist.toISOString().slice(0, 10);
}

function toIstDisplayString(value) {
  if (!value) return null;
  const d = toDate(value);
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  return ist.toISOString().slice(0, 19).replace('T', ' ') + ' IST';
}

function toDateOnlyString(value) {
  if (!value) return null;
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'string') {
    return value.slice(0, 10);
  }
  return String(value).slice(0, 10);
}

function parseYmdToUtcMidnight(ymd) {
  const clean = toDateOnlyString(ymd);
  const [y, m, d] = clean.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function diffDaysDateOnly(fromYmd, toYmd) {
  const fromMs = parseYmdToUtcMidnight(fromYmd);
  const toMs = parseYmdToUtcMidnight(toYmd);
  return Math.floor((toMs - fromMs) / 86400000);
}

function addDaysDateOnly(ymd, days) {
  const ms = parseYmdToUtcMidnight(ymd) + days * 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

function addMonthsDateOnly(ymd, months) {
  const clean = toDateOnlyString(ymd);
  const [y, m, d] = clean.split('-').map(Number);
  const totalMonths = y * 12 + (m - 1) + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, daysInTargetMonth);
  return new Date(Date.UTC(targetYear, targetMonth, clampedDay)).toISOString().slice(0, 10);
}

function diffCompleteMonthsDateOnly(fromYmd, toYmd) {
  const [fy, fm, fd] = toDateOnlyString(fromYmd).split('-').map(Number);
  const [ty, tm, td] = toDateOnlyString(toYmd).split('-').map(Number);
  let months = (ty - fy) * 12 + (tm - fm);
  if (td < fd) months -= 1;
  return months;
}

function calculateActualDays(admissionAt, dischargedAt) {
  const adm = toDate(admissionAt);
  const dis = toDate(dischargedAt);
  const diffMs = dis.getTime() - adm.getTime();
  if (diffMs <= 0) {
    return { valid: false, actualDays: 0, under24h: false, diffHours: 0 };
  }
  const diffHours = diffMs / (3600 * 1000);
  const actualDays = Math.ceil(diffMs / (24 * 3600 * 1000));
  return {
    valid: true,
    actualDays,
    under24h: diffHours < 24,
    diffHours,
  };
}

module.exports = {
  IST_OFFSET_MS,
  toDate,
  toMySqlUtc,
  toIstDateString,
  toIstDisplayString,
  toDateOnlyString,
  diffDaysDateOnly,
  addDaysDateOnly,
  addMonthsDateOnly,
  diffCompleteMonthsDateOnly,
  calculateActualDays,
};
