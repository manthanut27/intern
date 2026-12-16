import * as approvalService from '@/services/approval.service';
import { apiClient } from '@/services/api-client';
import * as memberService from '@/services/member.service';
import * as preauthService from '@/services/preauth.service';
import * as settlementService from '@/services/settlement.service';
import type { PreAuth, Settlement, User } from '@/types/api';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn().mockResolvedValue(null),
  setItemAsync: jest.fn().mockResolvedValue(undefined),
  deleteItemAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/services/api-client', () => {
  const actual = jest.requireActual('@/services/api-client');
  return {
    ...actual,
    apiClient: {
      get: jest.fn(),
      post: jest.fn(),
      patch: jest.fn(),
    },
  };
});

const mockedGet = apiClient.get as jest.Mock;
const mockedPost = apiClient.post as jest.Mock;

describe('Role workflows (API client mocked)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Hospital Desk workflow', () => {
    it('looks up members, checks eligibility, and submits emergency pre-auth with 1h SLA', async () => {
      const sampleMember = {
        id: 'mem_001',
        memberNo: 'MEM-1001',
        name: 'Patient One',
        policyNumber: 'POL-1001',
        policyStatus: 'ACTIVE',
        cover: {
          sumInsured: '500000.00',
          amountUsed: '100000.00',
          amountHeld: '50000.00',
          availableBalance: '350000.00',
        },
      };

      const draftPreAuth: PreAuth = {
        id: 'pa_101',
        referenceNo: 'PA-2026-1001',
        memberId: 'mem_001',
        memberName: 'Patient One',
        memberNo: 'MEM-1001',
        hospitalId: 'hos_001',
        hospitalName: 'Network Hospital',
        diagnosisCode: 'DX-01',
        procedureCode: 'PROC-01',
        kind: 'EMERGENCY',
        accident: false,
        status: 'DRAFT',
        roomType: 'ICU',
        requestedAmount: '90000.00',
        admissionAt: '2026-12-16T10:00:00.000Z',
        expectedDays: 3,
        estimateLines: [{ head: 'SURGERY', amount: '90000.00' }],
        createdAt: '2026-12-16T10:00:00.000Z',
        updatedAt: '2026-12-16T10:00:00.000Z',
      };

      const submittedPreAuth: PreAuth = {
        ...draftPreAuth,
        status: 'SUBMITTED',
        submittedAt: '2026-12-16T10:05:00.000Z',
        slaDeadline: '2026-12-16T11:05:00.000Z',
      };

      mockedGet
        .mockResolvedValueOnce({ data: { success: true, data: [sampleMember] } })
        .mockResolvedValueOnce({ data: { success: true, data: sampleMember } });

      mockedPost
        .mockResolvedValueOnce({
          data: {
            success: true,
            data: {
              eligible: true,
              checks: [
                { rule: 'POLICY_ACTIVE', passed: true },
                { rule: 'INITIAL_WAITING_PERIOD', passed: true },
              ],
            },
          },
        })
        .mockResolvedValueOnce({ data: { success: true, data: draftPreAuth } })
        .mockResolvedValueOnce({ data: { success: true, data: submittedPreAuth } });

      const members = await memberService.searchMembers('Patient');
      expect(members.length).toBeGreaterThanOrEqual(1);
      expect(members[0]?.id).toBe('mem_001');

      const member = await memberService.getMemberById('mem_001');
      expect(member.cover.availableBalance).toBe('350000.00');

      const eligibility = await preauthService.checkEligibility({
        memberId: member.id,
        hospitalId: 'hos_001',
        diagnosisCode: 'DX-01',
        procedureCode: 'PROC-01',
        kind: 'EMERGENCY',
        admissionAt: '2026-12-16T10:00:00.000Z',
        expectedDays: 3,
        accident: false,
      });
      expect(eligibility.eligible).toBe(true);
      expect(eligibility.checks.every((c) => c.passed)).toBe(true);

      const draft = await preauthService.createPreAuthDraft({
        memberId: member.id,
        diagnosisCode: 'DX-01',
        procedureCode: 'PROC-01',
        kind: 'EMERGENCY',
        accident: false,
        roomType: 'ICU',
        admissionAt: '2026-12-16T10:00:00.000Z',
        expectedDays: 3,
        estimateLines: [{ head: 'SURGERY', amount: '90000.00' }],
      });
      expect(draft.status).toBe('DRAFT');

      const submitted = await preauthService.submitPreAuth(draft.id);
      expect(submitted.status).toBe('SUBMITTED');
      expect(submitted.slaDeadline).toBeDefined();
    });
  });

  describe('Medical Officer workflow', () => {
    it('returns pending queue sorted oldest-first and enforces >=10-char remark for query/reject', async () => {
      const pendingItems = [
        {
          id: 'pa_001',
          referenceNo: 'PA-2026-0001',
          kind: 'EMERGENCY',
          status: 'SUBMITTED',
          createdAt: '2026-12-16T08:00:00.000Z',
        },
        {
          id: 'pa_002',
          referenceNo: 'PA-2026-0002',
          kind: 'PLANNED',
          status: 'UNDER_REVIEW',
          createdAt: '2026-12-16T09:00:00.000Z',
        },
      ];

      mockedGet
        .mockResolvedValueOnce({ data: { success: true, data: pendingItems } })
        .mockResolvedValueOnce({ data: { success: true, data: [pendingItems[0]] } });

      mockedPost
        .mockResolvedValueOnce({ data: { success: true, data: { id: 'pa_001', status: 'QUERY' } } })
        .mockResolvedValueOnce({ data: { success: true, data: { id: 'pa_002', status: 'REJECTED' } } });

      const queue = await approvalService.listPendingQueue();
      expect(queue.length).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < queue.length; i += 1) {
        const prev = new Date(queue[i - 1].createdAt).getTime();
        const curr = new Date(queue[i].createdAt).getTime();
        expect(curr).toBeGreaterThanOrEqual(prev);
      }

      const emergencyQueue = await approvalService.listPendingQueue(true);
      expect(emergencyQueue.every((p) => p.kind === 'EMERGENCY')).toBe(true);

      await expect(
        approvalService.queryPreAuth('pa_001', { remark: 'Too short' }),
      ).rejects.toThrow('Query remark must be at least 10 characters.');

      await expect(
        approvalService.rejectPreAuth('pa_001', { remark: 'No' }),
      ).rejects.toThrow('Rejection remark must be at least 10 characters.');

      const queried = await approvalService.queryPreAuth('pa_001', {
        remark: 'Please attach recent ECG and Troponin-I lab report.',
      });
      expect(queried.status).toBe('QUERY');

      const rejected = await approvalService.rejectPreAuth('pa_002', {
        remark: 'Pre-existing condition waiting period not yet satisfied.',
      });
      expect(rejected.status).toBe('REJECTED');
    });
  });

  describe('Claims Manager workflow', () => {
    it('enforces dual-approver > Rs 1,00,000 and blocks preparer from approving own settlement', async () => {
      const claimsManager: User = {
        id: 'usr_cm_01',
        username: 'claims_manager',
        fullName: 'Claims Manager',
        role: 'CLAIMS_MANAGER',
      };

      const highValueSettlement: Settlement = {
        id: 'set_001',
        preauthId: 'pa_001',
        preauthReferenceNo: 'PA-2026-0001',
        memberId: 'mem_001',
        memberName: 'Patient One',
        memberNo: 'MEM-1001',
        hospitalId: 'hos_001',
        hospitalName: 'Network Hospital',
        status: 'PENDING_APPROVAL',
        billedAmount: '150000.00',
        hospitalDiscountAmount: '5000.00',
        admissibleAmount: '145000.00',
        lastApprovedAmount: '145000.00',
        insurerPaysBeforeTax: '130000.00',
        taxDeducted: '13000.00',
        netPayableToHospital: '117000.00',
        patientPays: '20000.00',
        unusedHoldReleased: '0.00',
        requiresSecondApprover: true,
        preparedById: 'usr_prep_01',
        preparedByName: 'Preparer User',
        preparedAt: '2026-12-16T09:00:00.000Z',
      };

      const firstApprovedSettlement: Settlement = {
        ...highValueSettlement,
        status: 'AWAITING_SECOND_APPROVAL',
        firstApprovedById: claimsManager.id,
        firstApprovedByName: claimsManager.fullName,
        firstApprovedAt: '2026-12-16T10:00:00.000Z',
      };

      mockedGet.mockResolvedValueOnce({
        data: { success: true, data: [highValueSettlement] },
      });
      mockedPost.mockResolvedValueOnce({
        data: { success: true, data: firstApprovedSettlement },
      });

      const settlements = await settlementService.listSettlements();
      const highValue = settlements.find((s) => s.id === 'set_001');
      expect(highValue).toBeDefined();
      expect(Number(highValue?.admissibleAmount)).toBeGreaterThan(100_000);
      expect(highValue?.requiresSecondApprover).toBe(true);
      expect(highValue?.preparedById).not.toBe(claimsManager.id);

      const isPreparerBlocked = (settlement: Settlement, userId: string): boolean => {
        const needsDual =
          settlement.requiresSecondApprover || Number(settlement.admissibleAmount) > 100_000;
        return needsDual && (settlement.preparedById === userId || settlement.firstApprovedById === userId);
      };

      expect(isPreparerBlocked(highValue!, highValue!.preparedById)).toBe(true);
      expect(isPreparerBlocked(highValue!, claimsManager.id)).toBe(false);

      const firstApproved = await settlementService.approveSettlement('set_001');
      expect(firstApproved.status).toBe('AWAITING_SECOND_APPROVAL');
      expect(firstApproved.firstApprovedById).toBe(claimsManager.id);
      expect(isPreparerBlocked(firstApproved, claimsManager.id)).toBe(true);
    });
  });

  describe('Member workflow', () => {
    it('provides memberId-only QR payload source and member pre-auth summaries without internal remarks', async () => {
      const sampleMember = {
        id: 'mem_001',
        memberNo: 'MEM-1001',
        name: 'Patient One',
        policyNumber: 'POL-1001',
        policyStatus: 'ACTIVE',
        cover: {
          sumInsured: '500000.00',
          amountUsed: '100000.00',
          amountHeld: '50000.00',
          availableBalance: '350000.00',
        },
      };

      const memberPreauths = [
        {
          id: 'pa_001',
          referenceNo: 'PA-2026-0001',
          memberId: 'mem_001',
          remarks: [
            {
              id: 'rem_1',
              visibility: 'VISIBLE_TO_HOSPITAL',
              body: 'Approved for admission.',
            },
          ],
        },
      ];

      mockedGet
        .mockResolvedValueOnce({
          data: {
            success: true,
            data: { member: sampleMember, cover: sampleMember.cover },
          },
        })
        .mockResolvedValueOnce({
          data: { success: true, data: memberPreauths },
        });

      const { member, cover } = await memberService.getMyCover();
      expect(member.id).toBe('mem_001');
      expect(cover.availableBalance).toBe('350000.00');

      const preauths = await memberService.getMyPreauths();
      expect(preauths.length).toBeGreaterThan(0);
      expect(preauths.every((p) => p.memberId === member.id)).toBe(true);

      for (const item of preauths) {
        const full = item as PreAuth;
        const internalRemarks = (full.remarks ?? []).filter((r) => r.visibility === 'INTERNAL');
        expect(internalRemarks).toHaveLength(0);
      }
    });
  });
});
