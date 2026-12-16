const { toIstDisplayString } = require('../rules/time');

let cachedPdfDocument = null;
async function getPdfDocument() {
  if (!cachedPdfDocument) {
    const mod = await import('pdfkit');
    cachedPdfDocument = mod.default || mod;
  }
  return cachedPdfDocument;
}

async function renderApprovalLetterPdf(preauth, version, lines) {
  const PDFDocument = await getPdfDocument();
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).text('HEALTH CASHLESS PRE-AUTHORIZATION APPROVAL LETTER', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(10).fillColor('#555555').text(`Generated: ${toIstDisplayString(new Date())}`, { align: 'center' });
    doc.fillColor('#000000').moveDown(1);

    doc.fontSize(12).text(`Pre-Auth Reference: ${preauth.preauth_no}`);
    doc.text(`Status: ${preauth.status}`);
    doc.text(`Hospital: ${preauth.hospital_name} (${preauth.hospital_code}, ${preauth.hospital_city})`);
    doc.text(`Member: ${preauth.member_name} (${preauth.member_no}) | Policy: ${preauth.policy_no}`);
    doc.text(`Diagnosis: ${preauth.diagnosis_code} - ${preauth.diagnosis_name}`);
    doc.text(`Procedure: ${preauth.procedure_code} - ${preauth.procedure_name}`);
    doc.text(`Admission: ${toIstDisplayString(preauth.admission_at)} | Expected Stay: ${preauth.expected_days} day(s) | Room: ${preauth.room_type.toUpperCase()}`);
    doc.moveDown(1);

    doc.fontSize(13).text(`Version #${version.version_no} Summary`, { underline: true });
    doc.moveDown(0.4);
    doc.fontSize(11).text(`Estimated Amount: Rs ${Number(version.estimate_total).toFixed(2)}`);
    doc.text(`Approved Amount (Held): Rs ${Number(version.approved_amount).toFixed(2)}`);
    doc.text(`Outcome: ${version.decision_outcome || preauth.decision_outcome || '-'}`);
    doc.moveDown(0.8);

    doc.fontSize(12).text('Estimate Breakdown by Head', { underline: true });
    doc.moveDown(0.3);
    for (const l of lines) {
      doc.fontSize(10).text(`- ${l.head}${l.description ? ` (${l.description})` : ''}: Rs ${Number(l.amount).toFixed(2)}`);
    }

    doc.moveDown(1);
    doc.fontSize(12).text('Calculation Steps (BR-07 Order)', { underline: true });
    doc.moveDown(0.3);
    const steps = JSON.parse(version.steps_json || '[]');
    for (const s of steps) {
      doc.fontSize(10).text(`Step ${s.step}: ${s.title} -> After: Rs ${s.after}`);
    }

    doc.moveDown(1.5);
    doc.fontSize(9).fillColor('#666666').text(
      'This authorization is based on policy terms, room rent limits, procedure sub-limits, co-pay, and available sum insured at the time of approval. Final settlement is subject to actual discharge bill verification.',
      { align: 'left' }
    );

    doc.end();
  });
}

async function renderSettlementSheetPdf(preauth, settlement, billLines, payments) {
  const PDFDocument = await getPdfDocument();
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).text('CASHLESS CLAIM SETTLEMENT SHEET', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(10).fillColor('#555555').text(`Generated: ${toIstDisplayString(new Date())}`, { align: 'center' });
    doc.fillColor('#000000').moveDown(1);

    doc.fontSize(11).text(`Pre-Auth Reference: ${preauth.preauth_no} | Status: ${preauth.status}`);
    doc.text(`Hospital: ${preauth.hospital_name} (${preauth.hospital_code})`);
    doc.text(`Member: ${preauth.member_name} (${preauth.member_no}) | Policy: ${preauth.policy_no}`);
    doc.text(`Settlement Status: ${settlement.status.toUpperCase()}`);
    if (settlement.short_stay_flag) {
      doc.fillColor('#b45309').text('FLAG: Non-day-care stay ended within 24 hours').fillColor('#000000');
    }
    doc.moveDown(1);

    doc.fontSize(12).text('Financial Summary', { underline: true });
    doc.moveDown(0.3);
    doc.fontSize(11).text(`Total Billed Amount: Rs ${Number(settlement.billed_total).toFixed(2)}`);
    doc.text(`Insurer Pays (Before Tax): Rs ${Number(settlement.insurer_pays).toFixed(2)}`);
    doc.text(`Tax Deducted at Source (${settlement.tax_pct_applied}%): Rs ${Number(settlement.tax_deducted).toFixed(2)}`);
    doc.text(`Net Payment to Hospital: Rs ${Number(settlement.net_payment).toFixed(2)}`);
    doc.text(`Patient Share (Payable by Patient): Rs ${Number(settlement.patient_pays).toFixed(2)}`);
    doc.text(`Unused Hold Released: Rs ${Number(settlement.hold_released).toFixed(2)}`);
    doc.moveDown(0.8);

    doc.fontSize(12).text('Final Bill Lines', { underline: true });
    doc.moveDown(0.3);
    for (const bl of billLines) {
      doc.fontSize(10).text(`- ${bl.head}: Rs ${Number(bl.amount).toFixed(2)}`);
    }

    doc.moveDown(0.8);
    doc.fontSize(12).text('Payment Records', { underline: true });
    doc.moveDown(0.3);
    if (!payments || payments.length === 0) {
      doc.fontSize(10).text('No payment recorded yet.');
    } else {
      for (const p of payments) {
        doc.fontSize(10).text(
          `- [${p.kind.toUpperCase()}] ${p.mode} | Ref: ${p.reference_no} | Rs ${Number(p.amount).toFixed(2)} | Date: ${String(p.paid_on).slice(0, 10)}`
        );
      }
    }

    doc.end();
  });
}

module.exports = {
  renderApprovalLetterPdf,
  renderSettlementSheetPdf,
};
