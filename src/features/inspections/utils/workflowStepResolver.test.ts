import { describe, expect, it } from 'vitest';
import {
  resolveInitialStepForRow,
  resolveRowStageSubtitle,
} from './workflowStepResolver';

describe('workflowStepResolver (inspector scheduled stage)', () => {
  it('shows Step 2 and routes to pre-flight when an accepted scheduled inspection has an approved permit', () => {
    const row = {
      status: 'SCHEDULED' as const,
      assignmentStatus: 'ACCEPTED' as const,
      reassignmentRequired: false,
      flightPermitVerificationStatus: 'APPROVED' as const,
    };

    expect(resolveRowStageSubtitle(row, 'inspector')).toBe('Step 2/7 · Pre-flight Check');
    expect(resolveInitialStepForRow(row, 'inspector')).toBe('pre-flight');
  });

  it('stays on Step 1 and routes to permit when the permit is not approved yet', () => {
    for (const permitStatus of ['NOT_UPLOADED', 'PENDING_REVIEW', 'REJECTED'] as const) {
      const row = {
        status: 'SCHEDULED' as const,
        assignmentStatus: 'ACCEPTED' as const,
        reassignmentRequired: false,
        flightPermitVerificationStatus: permitStatus,
      };

      expect(resolveRowStageSubtitle(row, 'inspector')).toBe('Step 1/7 · Permit & Pre-flight');
      expect(resolveInitialStepForRow(row, 'inspector')).toBe('permit');
    }
  });

  it('keeps Step 1 and routes to permit when assignment is pending acceptance, declined, or awaiting reassignment', () => {
    const lockedRows = [
      {
        status: 'SCHEDULED' as const,
        assignmentStatus: 'PENDING_ACCEPTANCE' as const,
        reassignmentRequired: false,
        flightPermitVerificationStatus: 'APPROVED' as const,
      },
      {
        status: 'SCHEDULED' as const,
        assignmentStatus: 'DECLINED' as const,
        reassignmentRequired: false,
        flightPermitVerificationStatus: 'APPROVED' as const,
      },
      {
        status: 'SCHEDULED' as const,
        assignmentStatus: 'ACCEPTED' as const,
        reassignmentRequired: true,
        flightPermitVerificationStatus: 'APPROVED' as const,
      },
    ];

    for (const row of lockedRows) {
      expect(resolveRowStageSubtitle(row, 'inspector')).toBe('Step 1/7 · Permit & Pre-flight');
      expect(resolveInitialStepForRow(row, 'inspector')).toBe('permit');
    }
  });

  it('does not route cancelled inspections to pre-flight even if permit was approved', () => {
    const row = {
      status: 'CANCELLED' as const,
      assignmentStatus: 'ACCEPTED' as const,
      flightPermitVerificationStatus: 'APPROVED' as const,
    };

    expect(resolveRowStageSubtitle(row, 'inspector')).toBe('Step 1/7 · Permit & Pre-flight');
    expect(resolveInitialStepForRow(row, 'inspector')).toBe('permit');
  });
});
