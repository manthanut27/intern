const Decimal = require('decimal.js');
const {
  toDate,
  toIstDateString,
  toDateOnlyString,
  diffDaysDateOnly,
  addDaysDateOnly,
  addMonthsDateOnly,
  diffCompleteMonthsDateOnly,
} = require('./time');

/**
 * Pure eligibility evaluation implementing BR-01 to BR-06 and X-04 waiting-period timeline.
 * Runs EVERY check without short-circuiting so all failures are returned (BR-04).
 */
function checkEligibility({
  member,
  policy,
  hospital,
  diagnosis,
  procedure,
  request,
  settings = {},
  now = new Date(),
}) {
  const initialWaitDays = Number(settings.initial_wait_days ?? 30);
  const specificWaitMonths = Number(settings.specific_wait_months ?? 24);
  const emergencyFilingHours = Number(settings.emergency_filing_hours ?? 48);

  const nowDate = toDate(now);
  const todayIst = toIstDateString(nowDate);
  const admissionDateObj = toDate(request.admission_at);
  const admissionIst = toIstDateString(admissionDateObj);

  const failures = [];
  const timeline = [];

  // BR-01: Policy active on admission date and premium paid
  const policyStart = toDateOnlyString(policy.start_date);
  const policyEnd = toDateOnlyString(policy.end_date);
  if (!policy.premium_paid) {
    failures.push({
      rule: 'BR-01',
      code: 'PREMIUM_UNPAID',
      message: 'Policy premium is not marked paid',
    });
  }
  if (admissionIst < policyStart || admissionIst > policyEnd) {
    failures.push({
      rule: 'BR-01',
      code: 'POLICY_INACTIVE',
      message: `Policy (${policy.policy_no}) is not active on admission date ${admissionIst}; active period ${policyStart} to ${policyEnd}`,
    });
  }

  // BR-02: 30-day initial wait from continuity date (accidents exempt)
  const continuityYmd = toDateOnlyString(member.continuity_date);
  const initialEligibleFrom = addDaysDateOnly(continuityYmd, initialWaitDays);
  const daysElapsed = diffDaysDateOnly(continuityYmd, admissionIst);
  const isAccident = Boolean(request.accident);
  const br02Passed = isAccident || daysElapsed >= initialWaitDays;

  timeline.push({
    rule: 'BR-02',
    label: `${initialWaitDays}-day initial waiting period`,
    continuity_date: continuityYmd,
    ends_on: initialEligibleFrom,
    elapsed: `${Math.max(0, daysElapsed)} of ${initialWaitDays} days`,
    exempt: isAccident,
    passed: br02Passed,
  });

  if (!br02Passed) {
    failures.push({
      rule: 'BR-02',
      code: 'INITIAL_WAITING_PERIOD',
      message: `Not eligible: initial waiting period (${Math.max(0, daysElapsed)} of ${initialWaitDays} days elapsed); eligible from ${initialEligibleFrom}`,
      eligible_from: initialEligibleFrom,
    });
  }

  // BR-03: 24-month specific disease & declared PED wait
  const declared = new Set(member.declared_diseases || []);
  const appliesSpecific = Boolean(diagnosis.is_specific_disease) || declared.has(diagnosis.code);
  const specificEligibleFrom = addMonthsDateOnly(continuityYmd, specificWaitMonths);
  const monthsElapsed = diffCompleteMonthsDateOnly(continuityYmd, admissionIst);
  const br03Passed = !appliesSpecific || admissionIst >= specificEligibleFrom;

  timeline.push({
    rule: 'BR-03',
    label: `${specificWaitMonths}-month specific / declared PED waiting period`,
    continuity_date: continuityYmd,
    ends_on: specificEligibleFrom,
    elapsed: `${Math.max(0, monthsElapsed)} of ${specificWaitMonths} months`,
    applies: appliesSpecific,
    passed: br03Passed,
  });

  if (!br03Passed) {
    failures.push({
      rule: 'BR-03',
      code: 'SPECIFIC_WAITING_PERIOD',
      message: `Not eligible: ${diagnosis.name} (${diagnosis.code}) requires ${specificWaitMonths}-month wait (${Math.max(0, monthsElapsed)} of ${specificWaitMonths} months elapsed); eligible from ${specificEligibleFrom}`,
      eligible_from: specificEligibleFrom,
    });
  }

  // BR-05: Network hospital contract, suspension & minimum 24h stay unless day-care
  const hospStart = toDateOnlyString(hospital.contract_start);
  const hospEnd = toDateOnlyString(hospital.contract_end);
  if (hospital.suspended) {
    failures.push({
      rule: 'BR-05',
      code: 'HOSPITAL_SUSPENDED',
      message: `Hospital ${hospital.name} is currently suspended`,
    });
  }
  if (admissionIst < hospStart || admissionIst > hospEnd) {
    failures.push({
      rule: 'BR-05',
      code: 'HOSPITAL_CONTRACT_INACTIVE',
      message: `Hospital contract (${hospStart} to ${hospEnd}) does not cover admission date ${admissionIst}`,
    });
  }
  const expectedDays = Number(request.expected_days);
  if (!procedure.is_day_care && (!Number.isFinite(expectedDays) || expectedDays < 1)) {
    failures.push({
      rule: 'BR-05',
      code: 'MIN_STAY_REQUIRED',
      message: 'Stay must be at least 24 hours (1 day) unless day-care procedure',
    });
  }

  // BR-06: Planned today or later; emergency within 48h; stay >= 1 day; estimate > 0
  if (request.kind === 'planned') {
    if (admissionIst < todayIst) {
      failures.push({
        rule: 'BR-06',
        code: 'PAST_PLANNED_ADMISSION',
        message: `Planned admission date (${admissionIst}) must be today (${todayIst}) or later`,
      });
    }
  } else if (request.kind === 'emergency') {
    const hoursDiff = (nowDate.getTime() - admissionDateObj.getTime()) / (3600 * 1000);
    if (hoursDiff > emergencyFilingHours) {
      failures.push({
        rule: 'BR-06',
        code: 'EMERGENCY_48H_EXPIRED',
        message: `Refused: 48-hour rule — emergency filed ${Math.floor(hoursDiff)} hours after admission (max ${emergencyFilingHours} hours)`,
      });
    }
  }

  if (!Number.isFinite(expectedDays) || expectedDays < 1) {
    failures.push({
      rule: 'BR-06',
      code: 'INVALID_STAY_DAYS',
      message: 'Expected stay must be at least 1 day',
    });
  }

  const estTotal = new Decimal(request.estimate_total || 0);
  if (estTotal.lte(0)) {
    failures.push({
      rule: 'BR-06',
      code: 'ZERO_ESTIMATE',
      message: 'Estimate total must be greater than 0',
    });
  }

  return {
    eligible: failures.length === 0,
    admission_date_ist: admissionIst,
    today_ist: todayIst,
    failures,
    waiting_period_timeline: timeline,
  };
}

module.exports = { checkEligibility };
