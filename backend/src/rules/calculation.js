const Decimal = require('decimal.js');

const HEADS = [
  'Room rent',
  'Doctor',
  'OT',
  'Investigations',
  'Medicines',
  'Consumables',
  'Non-payable',
];

const EXEMPT_FROM_ROOM_CAP = new Set(['Medicines', 'Consumables']);

function fmt2(dec) {
  return new Decimal(dec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

/**
 * Pure calculation function implementing BR-07 to BR-10 and BR-14.
 * Runs identically for pre-auths, enhancements, previews, and final bills.
 */
function calculateApproval({
  lines = [],
  expectedDays = 1,
  roomType = 'ward',
  sumInsured,
  roomRentPct = 1,
  icuRentPct = 2,
  coPayPct = 10,
  availableSumInsured,
  procedureSubLimit = null,
  hospitalDiscountPct = 0,
  taxPct = 0,
  lastApprovedAmount = null,
  isFinalBill = false,
}) {
  const days = Decimal.max(new Decimal(expectedDays || 1), 1);
  const si = new Decimal(sumInsured);
  const capPct = roomType === 'icu' ? new Decimal(icuRentPct) : new Decimal(roomRentPct);
  const capPerDay = si.mul(capPct).div(100);
  const coPay = new Decimal(coPayPct || 0);
  const avail = Decimal.max(new Decimal(availableSumInsured ?? sumInsured), 0);
  const discountPct = isFinalBill ? new Decimal(hospitalDiscountPct || 0) : new Decimal(0);
  const discountFactor = new Decimal(1).sub(discountPct.div(100));

  // Aggregate raw lines and discounted lines by head
  const rawByHead = {};
  const workingByHead = {};
  for (const h of HEADS) {
    rawByHead[h] = new Decimal(0);
    workingByHead[h] = new Decimal(0);
  }

  let rawTotal = new Decimal(0);
  let nonPayableRaw = new Decimal(0);

  for (const line of lines) {
    const amt = new Decimal(line.amount || 0);
    if (amt.lt(0)) {
      throw new Error(`Negative amount not allowed for head ${line.head}`);
    }
    const head = HEADS.includes(line.head) ? line.head : 'Non-payable';
    rawByHead[head] = rawByHead[head].add(amt);
    rawTotal = rawTotal.add(amt);

    const isNonPayable = head === 'Non-payable' || line.non_payable_id != null;
    const afterDisc = amt.mul(discountFactor);
    if (isNonPayable) {
      nonPayableRaw = nonPayableRaw.add(afterDisc);
    } else {
      workingByHead[head] = workingByHead[head].add(afterDisc);
    }
  }

  const discountedTotal = rawTotal.mul(discountFactor);

  // Step 1: Remove non-payable items
  let afterNonPayable = new Decimal(0);
  for (const h of HEADS) {
    if (h !== 'Non-payable') {
      afterNonPayable = afterNonPayable.add(workingByHead[h]);
    }
  }

  // Step 2: Apply room rent cap (BR-08)
  const roomTotal = workingByHead['Room rent'];
  const actualDailyRent = roomTotal.div(days);
  let ratio = new Decimal(1);
  if (roomTotal.gt(0) && actualDailyRent.gt(capPerDay)) {
    ratio = capPerDay.div(actualDailyRent);
  }

  const afterRoomCapByHead = {};
  let afterRoomCap = new Decimal(0);
  for (const h of HEADS) {
    if (h === 'Non-payable') {
      afterRoomCapByHead[h] = new Decimal(0);
    } else if (EXEMPT_FROM_ROOM_CAP.has(h)) {
      afterRoomCapByHead[h] = workingByHead[h];
    } else {
      afterRoomCapByHead[h] = workingByHead[h].mul(ratio);
    }
    afterRoomCap = afterRoomCap.add(afterRoomCapByHead[h]);
  }

  // Step 3: Apply procedure sub-limit (BR-09)
  let admissible = afterRoomCap;
  let subLimitApplied = false;
  if (procedureSubLimit !== null && procedureSubLimit !== undefined && procedureSubLimit !== '') {
    const subLim = new Decimal(procedureSubLimit);
    if (afterRoomCap.gt(subLim)) {
      admissible = subLim;
      subLimitApplied = true;
    }
  }

  // Step 4: Apply co-pay (BR-09)
  const coPayAmount = admissible.mul(coPay).div(100);
  const afterCoPay = admissible.sub(coPayAmount);

  // Step 5: Cap at available sum insured (BR-10) & last approved amount (BR-14)
  let capped = Decimal.min(afterCoPay, avail);
  if (isFinalBill && lastApprovedAmount !== null && lastApprovedAmount !== undefined) {
    capped = Decimal.min(capped, new Decimal(lastApprovedAmount));
  }
  capped = Decimal.max(capped, 0);

  // Round final amounts only (NFR-3, Section 9)
  const finalApprovedDec = capped.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const rawTotalDec = rawTotal.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  let decisionOutcome = 'approved_in_part';
  if (finalApprovedDec.lte(0)) {
    decisionOutcome = 'rejected';
  } else if (finalApprovedDec.eq(rawTotalDec)) {
    decisionOutcome = 'approved_in_full';
  }

  // Final bill settlement outputs (BR-14)
  const insurerPaysDec = finalApprovedDec;
  const taxDec = insurerPaysDec
    .mul(new Decimal(taxPct || 0))
    .div(100)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const netPaymentDec = insurerPaysDec.sub(taxDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const patientPaysDec = rawTotalDec.sub(insurerPaysDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  const perHeadBreakdown = HEADS.map((head) => ({
    head,
    raw: fmt2(rawByHead[head]),
    afterDiscount: fmt2(head === 'Non-payable' ? 0 : workingByHead[head]),
    afterRoomCap: fmt2(afterRoomCapByHead[head]),
  }));

  const steps = [];
  if (isFinalBill && discountPct.gt(0)) {
    steps.push({
      step: 0,
      title: `Apply hospital discount (${fmt2(discountPct)}%)`,
      before: fmt2(rawTotal),
      after: fmt2(discountedTotal),
      deduction: fmt2(rawTotal.sub(discountedTotal)),
    });
  }
  steps.push(
    {
      step: 1,
      title: 'Remove non-payable items',
      before: fmt2(discountedTotal),
      removed: fmt2(nonPayableRaw),
      after: fmt2(afterNonPayable),
    },
    {
      step: 2,
      title: `Apply room rent cap (${roomType.toUpperCase()} ${fmt2(capPct)}% = Rs ${fmt2(capPerDay)}/day)`,
      capPerDay: fmt2(capPerDay),
      actualDailyRent: fmt2(actualDailyRent),
      ratio: ratio.toDecimalPlaces(6, Decimal.ROUND_HALF_UP).toString(),
      before: fmt2(afterNonPayable),
      after: fmt2(afterRoomCap),
    },
    {
      step: 3,
      title: 'Apply procedure sub-limit',
      subLimit: procedureSubLimit != null ? fmt2(procedureSubLimit) : null,
      subLimitApplied,
      before: fmt2(afterRoomCap),
      after: fmt2(admissible),
    },
    {
      step: 4,
      title: `Apply co-pay (${fmt2(coPay)}%)`,
      coPayPct: fmt2(coPay),
      coPayAmount: fmt2(coPayAmount),
      before: fmt2(admissible),
      after: fmt2(afterCoPay),
    },
    {
      step: 5,
      title: isFinalBill
        ? 'Cap at available sum insured & last approved amount'
        : 'Cap at available sum insured',
      availableSumInsured: fmt2(avail),
      lastApprovedAmount: lastApprovedAmount != null ? fmt2(lastApprovedAmount) : null,
      before: fmt2(afterCoPay),
      after: finalApprovedDec.toFixed(2),
    }
  );

  return {
    rawTotal: rawTotalDec.toFixed(2),
    discountedTotal: fmt2(discountedTotal),
    admissibleBeforeCap: fmt2(afterCoPay),
    finalApproved: finalApprovedDec.toFixed(2),
    decisionOutcome,
    insurerPays: insurerPaysDec.toFixed(2),
    taxDeducted: taxDec.toFixed(2),
    netPayment: netPaymentDec.toFixed(2),
    patientPays: patientPaysDec.toFixed(2),
    ratio: ratio.toString(),
    steps,
    perHeadBreakdown,
  };
}

module.exports = {
  HEADS,
  calculateApproval,
  fmt2,
};
