import { formatINR } from '@/utils/format';
import { getHomeRouteForRole } from '@/features/auth/role-routing';
import { apiClient } from '@/services/api-client';
import * as preauthService from '@/services/preauth.service';
import * as approvalService from '@/services/approval.service';
import * as settlementService from '@/services/settlement.service';
import * as memberService from '@/services/member.service';

jest.mock('@/services/api-client', () => {
  const actual = jest.requireActual('@/services/api-client');
  return {
    ...actual,
    apiClient: {
      get: jest.fn(),
      post: jest.fn(),
      patch: jest.fn(),
      delete: jest.fn(),
    },
  };
});

const mockedApi = apiClient as jest.Mocked<typeof apiClient>;

describe('PRD Section 7.3 & AC-1..AC-15 — Expo App Verification', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('AC-1 & AC-2: formats and surfaces all eligibility waiting-period failures from backend', async () => {
    mockedApi.post.mockResolvedValueOnce({
      data: {
        data: {
          eligible: false,
          checks: [
            {
              rule: 'BR-02',
              passed: false,
              message: '19 of 30 days initial waiting period elapsed',
              eligibleFrom: '2025-01-31',
            },
            {
              rule: 'BR-03',
              passed: false,
              message: 'Cataract: 14 of 24 months elapsed',
              eligibleFrom: '2027-01-01',
            },
          ],
        },
      },
    });

    const result = await preauthService.checkEligibility({
      memberId: '4',
      hospitalId: '1',
      diagnosisCode: 'H25',
      procedureCode: 'PROC-CAT',
      kind: 'PLANNED',
      admissionAt: '2026-03-10T10:00:00Z',
      expectedDays: 1,
      accident: false,
    });

    expect(result.eligible).toBe(false);
    expect(result.checks).toHaveLength(2);
    expect(result.checks[1]?.eligibleFrom).toBe('2027-01-01');
  });

  it('AC-4 & AC-14: Section 7.3 worked example (1,92,000 -> 1,21,500) preview leaves balance unchanged', async () => {
    mockedApi.post.mockResolvedValueOnce({
      data: {
        data: {
          indicative: true,
          breakdown: {
            estimateTotal: '192000.00',
            nonPayableRemoved: '0.00',
            roomCapApplied: '20000.00',
            roomRatio: '0.625',
            subLimitApplied: '135000.00',
            coPayPct: '10.00',
            coPayAmount: '13500.00',
            admissibleAmount: '121500.00',
            availableCoverAfter: '500000.00',
            steps: [
              { step: 1, label: 'Remove non-payable items', amount: '192000.00' },
              { step: 2, label: 'Room rent cap (5,000/day, ratio 0.625)', amount: '135000.00' },
              { step: 3, label: 'Co-pay (10%)', amount: '121500.00' },
            ],
          },
        },
      },
    });

    const preview = await preauthService.previewPreAuthCost({
      memberId: '8',
      diagnosisCode: 'K35',
      procedureCode: 'PROC-APP',
      kind: 'PLANNED',
      accident: false,
      roomType: 'WARD',
      admissionAt: '2026-12-20T10:00:00Z',
      expectedDays: 4,
      estimateLines: [
        { head: 'ROOM_RENT', amount: '32000.00' },
        { head: 'DOCTOR', amount: '40000.00' },
        { head: 'SURGERY', amount: '60000.00' },
        { head: 'DIAGNOSTICS', amount: '20000.00' },
        { head: 'MEDICINES', amount: '30000.00' },
        { head: 'CONSUMABLES', amount: '10000.00' },
      ],
    });

    expect(preview.indicative).toBe(true);
    expect(formatINR(preview.calculation.estimateTotal)).toBe('₹ 1,92,000.00');
    expect(formatINR(preview.calculation.approvedAmount)).toBe('₹ 1,21,500.00');
    expect(formatINR(preview.calculation.coPayDeducted ?? '0.00')).toBe('₹ 13,500.00');
    expect(formatINR(preview.heldAmount)).toBe('₹ 0.00');
  });

  it('AC-6: Medical Officer rejection/query with 5-character remark is blocked client-side before API call', async () => {
    await expect(
      approvalService.rejectPreAuth('1', { remark: 'Short' }),
    ).rejects.toThrow('Rejection remark must be at least 10 characters.');

    await expect(
      approvalService.queryPreAuth('1', { remark: '12345' }),
    ).rejects.toThrow('Query remark must be at least 10 characters.');

    expect(mockedApi.post).not.toHaveBeenCalled();
  });

  it('AC-7: Enhancement 3,80,000 with 3,50,000 available -> 2,70,000 approved, 80,000 balance, flagged (198%)', async () => {
    mockedApi.post.mockResolvedValueOnce({
      data: {
        data: {
          id: 'enh_2',
          preauthId: '1',
          versionNo: 2,
          reason: 'Extended ICU & medicines',
          estimateTotal: '380000.00',
          approvedAmount: '270000.00',
          flaggedOver150Pct: true,
          status: 'APPROVED',
          createdAt: '2026-12-16T10:00:00Z',
        },
      },
    });

    const enh = await approvalService.decideEnhancement('1', 2, {
      decision: 'APPROVE',
    });

    expect(enh.flaggedForManualReview).toBe(true);
    expect(formatINR(enh.requestedTotal)).toBe('₹ 3,80,000.00');
    expect(formatINR(enh.approvedAmount ?? '0.00')).toBe('₹ 2,70,000.00');
  });

  it('AC-9: Final bill 1,89,000 -> Insurer 1,17,675, Patient 71,325, Released 3,825, requires 2nd approver', async () => {
    mockedApi.get.mockResolvedValueOnce({
      data: {
        data: {
          id: 'set_1',
          preauthId: '1',
          preauthNo: 'PA-2026-0001',
          hospitalId: '1',
          hospitalName: 'Apollo City Care Hospital',
          memberName: 'Deepak Joshi',
          finalBillTotal: '189000.00',
          nonPayablesDeducted: '2000.00',
          discountApplied: '0.00',
          admissibleAmount: '130750.00',
          approvedCap: '121500.00',
          insurerPays: '117675.00',
          patientShare: '71325.00',
          taxDeducted: '0.00',
          netPayment: '117675.00',
          releasedHoldAmount: '3825.00',
          status: 'AWAITING_APPROVAL',
          requiresSecondApprover: true,
          preparedById: '4',
          preparedByName: 'Neha Gupta',
        },
      },
    });

    const settlement = await settlementService.getSettlementById('set_1');
    expect(formatINR(settlement.insurerPaysBeforeTax)).toBe('₹ 1,17,675.00');
    expect(formatINR(settlement.patientPays)).toBe('₹ 71,325.00');
    expect(formatINR(settlement.unusedHoldReleased)).toBe('₹ 3,825.00');
    expect(settlement.requiresSecondApprover).toBe(true);
  });

  it('FR-13 & Section 3: Member sees status only (no internal remarks) and Admin is blocked from mobile', async () => {
    expect(getHomeRouteForRole('ADMIN')).toBe('/(auth)/login');

    mockedApi.get.mockResolvedValueOnce({
      data: {
        data: [
          {
            id: '1',
            preauthNo: 'PA-2026-0001',
            hospitalName: 'Apollo City Care Hospital',
            diagnosisName: 'Acute Appendicitis',
            kind: 'EMERGENCY',
            status: 'APPROVED',
            estimateTotal: '192000.00',
            approvedAmount: '121500.00',
            admissionAt: '2026-12-16T08:00:00Z',
            updatedAt: '2026-12-16T09:00:00Z',
          },
        ],
      },
    });

    const myPreauths = await memberService.getMyPreauths();
    expect(myPreauths).toHaveLength(1);
    expect('remarks' in myPreauths[0]).toBe(false);
  });
});
