import type {
  FlightPermitVerificationStatus,
  InspectionDetail,
  InspectionListItem,
  InspectionStatus,
  InspectionWorkflowState,
} from '../api/inspectionApi';

export type InspectionRoleView = 'inspector' | 'manager' | 'customer' | 'admin';

const FLIGHT_STARTED_STATUSES: readonly string[] = [
  'IN_PROGRESS',
  'FIELD_COMPLETED',
  'UNDER_REVIEW',
  'COMPLETED',
];

export function isInspectionAwaitingReassignment(
  inspection?: Pick<InspectionListItem, 'status' | 'assignmentStatus' | 'reassignmentRequired'>,
): boolean {
  return (
    inspection?.status !== 'CANCELLED' &&
    (Boolean(inspection?.reassignmentRequired) ||
      ((inspection?.status === 'SCHEDULED' || inspection?.status === 'FIELD_COMPLETED') &&
        inspection.assignmentStatus === 'DECLINED'))
  );
}

export function resolveFlightPermitVerificationStatus(
  inspection?: Pick<
    InspectionDetail,
    'flightPermitFileName' | 'flightPermitVerificationStatus'
  > | null,
  workflowState?: Pick<InspectionWorkflowState, 'flightPermitVerificationStatus'> | null,
): FlightPermitVerificationStatus {
  const explicit =
    inspection?.flightPermitVerificationStatus ??
    workflowState?.flightPermitVerificationStatus;
  if (explicit) {
    return explicit;
  }
  return inspection?.flightPermitFileName ? 'APPROVED' : 'NOT_UPLOADED';
}

export function isPermitFromDifferentInspector(
  inspection?: Pick<
    InspectionDetail,
    'inspectorId' | 'flightPermitUploadedBy' | 'flightPermitFileName'
  > | null,
): boolean {
  return Boolean(
    inspection?.flightPermitFileName &&
      inspection?.flightPermitUploadedBy &&
      inspection?.inspectorId &&
      inspection.flightPermitUploadedBy !== inspection.inspectorId,
  );
}

export function isFlightPermitVerified(
  inspection?: Pick<
    InspectionDetail,
    'status' | 'flightPermitFileName' | 'flightPermitVerificationStatus'
  > | null,
  workflowState?: Pick<
    InspectionWorkflowState,
    'status' | 'flightPermitVerificationStatus'
  > | null,
): boolean {
  const status = workflowState?.status ?? inspection?.status ?? '';
  if (FLIGHT_STARTED_STATUSES.includes(status)) {
    return true;
  }
  return resolveFlightPermitVerificationStatus(inspection, workflowState) === 'APPROVED';
}

export interface OverviewStageGuidance {
  tip: string;
  actionLabel: string;
  subpath: string;
}

/**
 * Resolves the target step route (`permit`, `pre-flight`, `field-session`, `post-flight`,
 * `evidence`, `findings`, `report`, `audit`, `review`, `settlement`, `tracking`)
 * for an inspection list item based on the active portal role.
 */
export function resolveInitialStepForRow(
  row: Partial<InspectionListItem> | undefined | null,
  roleView: InspectionRoleView,
  options?: {
    isReportsQueue?: boolean;
    resolvedReportAccepted?: boolean;
    resolvedPaymentStatus?: string;
  },
): string {
  const isReportsQueue = Boolean(options?.isReportsQueue);

  if (roleView === 'admin') {
    if (
      row?.reportStatus === 'PUBLISHED' ||
      row?.reportStatus === 'APPROVED' ||
      row?.reportStatus === 'SUBMITTED' ||
      row?.reportStatus === 'RETURNED' ||
      row?.status === 'COMPLETED' ||
      row?.status === 'UNDER_REVIEW'
    ) {
      return 'review';
    }
    return 'audit';
  }

  if (roleView === 'manager') {
    if (row?.reportStatus === 'PUBLISHED' || row?.status === 'COMPLETED') {
      return row?.paymentStatus === 'PAID' ? 'payout' : 'settlement';
    }
    if (row?.reportStatus === 'APPROVED') {
      return 'payout';
    }
    if (
      !isReportsQueue &&
      (row?.status === 'SCHEDULED' || row?.status === 'IN_PROGRESS')
    ) {
      return 'audit';
    }
    return 'review';
  }

  if (roleView === 'customer') {
    if (isReportsQueue) {
      if (row?.reportStatus === 'PUBLISHED') {
        return 'report';
      }
      return 'review';
    }

    if (row?.reportStatus !== 'PUBLISHED') {
      return 'tracking';
    }
    const accepted = options?.resolvedReportAccepted ?? Boolean(row?.reportAccepted);
    if (!accepted) {
      return 'report';
    }
    const paymentStatus = options?.resolvedPaymentStatus ?? row?.paymentStatus;
    if (paymentStatus !== 'PAID') {
      return 'settlement';
    }
    return 'settlement';
  }

  // Inspector ('operations' portal)
  if (
    Boolean(row?.reassignmentRequired) ||
    ((row?.status === 'SCHEDULED' || row?.status === 'FIELD_COMPLETED') &&
      (row?.assignmentStatus === 'DECLINED' || row?.assignmentStatus === 'PENDING_ACCEPTANCE'))
  ) {
    return 'permit';
  }
  if (
    row?.reportStatus === 'PUBLISHED' ||
    row?.reportStatus === 'APPROVED' ||
    row?.reportStatus === 'SUBMITTED' ||
    row?.reportStatus === 'RETURNED' ||
    row?.status === 'UNDER_REVIEW' ||
    row?.status === 'COMPLETED'
  ) {
    return 'report';
  }
  if (row?.status === 'FIELD_COMPLETED') {
    if (row?.reportId) {
      return 'report';
    }
    return 'evidence';
  }
  if (row?.status === 'IN_PROGRESS') {
    return 'field-session';
  }
  if (
    row?.status === 'SCHEDULED' &&
    row?.flightPermitVerificationStatus === 'APPROVED'
  ) {
    return 'pre-flight';
  }
  return 'permit';
}

/**
 * Resolves the compact `Step X/Y · Label` subtitle for table rows across all 3 roles.
 */
export function resolveRowStageSubtitle(
  row: Partial<InspectionListItem>,
  roleView: InspectionRoleView,
  options?: {
    resolvedReportAccepted?: boolean;
    resolvedPaymentStatus?: string;
  },
): string {
  if (roleView === 'admin') {
    if (row.reportStatus === 'PUBLISHED' || row.status === 'COMPLETED') {
      return 'Step 2/2 · Published Report';
    }
    if (row.reportStatus === 'APPROVED') {
      return 'Step 2/2 · Approved Report';
    }
    if (row.status === 'UNDER_REVIEW' || row.reportStatus === 'SUBMITTED') {
      return 'Step 2/2 · Report Decision';
    }
    if (row.reportStatus === 'RETURNED') {
      return 'Step 2/2 · Returned for Revision';
    }
    return 'Step 1/2 · Field & Evidence Audit';
  }

  if (roleView === 'manager') {
    if (row.reportStatus === 'PUBLISHED' || row.status === 'COMPLETED') {
      if (row.paymentStatus !== 'PAID') {
        return 'Step 3/4 · Customer Settlement';
      }
      const payout = (row.payoutStatus ?? '').toUpperCase();
      return payout === 'PAID' || payout === 'SETTLED'
        ? 'Step 4/4 · Settled'
        : 'Step 4/4 · Inspector Payout';
    }
    if (row.reportStatus === 'APPROVED') {
      return 'Step 4/4 · Inspector Payout';
    }
    if (row.status === 'UNDER_REVIEW' || row.reportStatus === 'SUBMITTED') {
      return 'Step 2/4 · Report Decision';
    }
    if (row.reportStatus === 'RETURNED') {
      return 'Step 2/4 · Returned for Revision';
    }
    if (row.status === 'FIELD_COMPLETED') {
      return 'Step 2/4 · Awaiting report submission';
    }
    return 'Step 1/4 · Field & Evidence Audit';
  }

  if (roleView === 'customer') {
    const total = 3;
    const isPublished = row.reportStatus === 'PUBLISHED';
    if (!isPublished) {
      if (row.status === 'UNDER_REVIEW') {
        return `Step 1/${total} · Report under review`;
      }
      if (row.status === 'FIELD_COMPLETED') {
        return `Step 1/${total} · Preparing report`;
      }
      return `Step 1/${total} · In progress`;
    }
    const accepted = options?.resolvedReportAccepted ?? Boolean(row.reportAccepted);
    if (!accepted) {
      return `Step 2/${total} · Report ready`;
    }
    return `Step 3/${total} · Settled`;
  }

  // Inspector
  const total = 7;
  if (row.reportStatus === 'PUBLISHED' || row.status === 'COMPLETED') {
    return `Step ${total}/${total} · Published`;
  }
  if (row.status === 'UNDER_REVIEW' || row.reportStatus === 'SUBMITTED') {
    return `Step ${total}/${total} · Under Review`;
  }
  if (row.reportStatus === 'RETURNED') {
    return `Step ${total}/${total} · Revision`;
  }
  if (row.status === 'FIELD_COMPLETED') {
    if (row.reportId) {
      return `Step ${total}/${total} · Draft Report`;
    }
    return `Step 5/${total} · Evidence & AI`;
  }
  if (row.status === 'IN_PROGRESS') {
    return `Step 3/${total} · Flight Operation`;
  }
  if (
    row.status === 'SCHEDULED' &&
    !row.reassignmentRequired &&
    row.assignmentStatus !== 'DECLINED' &&
    row.assignmentStatus !== 'PENDING_ACCEPTANCE' &&
    row.flightPermitVerificationStatus === 'APPROVED'
  ) {
    return `Step 2/${total} · Pre-flight Check`;
  }
  return `Step 1/${total} · Permit & Pre-flight`;
}

/**
 * Resolves role-specific workflow guidance and CTA destination for the Overview dialog.
 */
export function resolveOverviewGuidance(
  inspection: Pick<
    InspectionDetail,
    | 'status'
    | 'flightPermitFileName'
    | 'flightPermitVerificationStatus'
    | 'inspectorId'
    | 'flightPermitUploadedBy'
  >,
  roleView: InspectionRoleView,
  t: (key: string) => string,
): OverviewStageGuidance {
  const status: InspectionStatus = inspection.status;
  const permitStatus = resolveFlightPermitVerificationStatus(inspection);

  if (roleView === 'admin') {
    switch (status) {
      case 'UNDER_REVIEW':
        return {
          tip: t('Review submitted report to approve or return.'),
          actionLabel: t('Review submitted report'),
          subpath: 'review',
        };
      case 'COMPLETED':
        return {
          tip: t('Published inspection report ready for review.'),
          actionLabel: t('Open published report'),
          subpath: 'review',
        };
      default:
        return {
          tip: t('Audit flight permit, telemetry, and captured evidence.'),
          actionLabel: t('Open field & evidence audit'),
          subpath: 'audit',
        };
    }
  }

  if (roleView === 'manager') {
    switch (status) {
      case 'SCHEDULED':
        if (permitStatus === 'PENDING_REVIEW') {
          return {
            tip: t(
              'The drone or schedule changed. The assigned Inspector must upload an updated permit before pre-flight.',
            ),
            actionLabel: t('Open field & evidence audit'),
            subpath: 'audit',
          };
        }
        return {
          tip: t('Field mission and evidence capture phase. Audit flight permit, telemetry, and captured evidence.'),
          actionLabel: t('Open field & evidence audit'),
          subpath: 'audit',
        };
      case 'IN_PROGRESS':
      case 'FIELD_COMPLETED':
        return {
          tip: t('Field mission and evidence capture phase. Audit flight permit, telemetry, and captured evidence.'),
          actionLabel: t('Open field & evidence audit'),
          subpath: 'audit',
        };
      case 'UNDER_REVIEW':
        return {
          tip: t('Report submitted. Review the submitted report, record a decision, and publish approved versions.'),
          actionLabel: t('Review submitted report'),
          subpath: 'review',
        };
      case 'COMPLETED':
        return {
          tip: t('Inspection report is officially published. Review platform commission and partner payout settlement.'),
          actionLabel: t('Open commission & settlement'),
          subpath: 'settlement',
        };
      default:
        return {
          tip: `${t('Inspection is in status')}: ${status}`,
          actionLabel: t('Open inspection workspace'),
          subpath: 'audit',
        };
    }
  }

  if (roleView === 'customer') {
    switch (status) {
      case 'COMPLETED':
        return {
          tip: t('Inspection report is officially published. Review deliverable, accept findings, or settle payment.'),
          actionLabel: t('View published report'),
          subpath: 'report',
        };
      default:
        return {
          tip: t('Drone inspection is actively progressing. Track flight schedule, field execution, and report preparation.'),
          actionLabel: t('Track inspection progress'),
          subpath: 'tracking',
        };
    }
  }

  // Inspector
  switch (status) {
    case 'SCHEDULED':
      if (permitStatus === 'APPROVED') {
        return {
          tip: t('Flight permit recorded and self-confirmed. Complete the pre-flight safety checklist.'),
          actionLabel: t('Open pre-flight check'),
          subpath: 'pre-flight',
        };
      }
      if (permitStatus === 'PENDING_REVIEW') {
        const differentInspector = isPermitFromDifferentInspector(inspection);
        return {
          tip: differentInspector
            ? t('Mission reassigned — upload your flight permit for the assigned drone and schedule.')
            : t('The drone or schedule changed — upload an updated permit before pre-flight.'),
          actionLabel: differentInspector
            ? t('Upload flight permit')
            : t('Upload updated permit'),
          subpath: 'permit',
        };
      }
      if (permitStatus === 'REJECTED') {
        return {
          tip: t('The recorded permit is no longer usable. Upload a replacement in Step 1 before starting the session.'),
          actionLabel: t('Upload replacement permit'),
          subpath: 'permit',
        };
      }
      return {
        tip: t('Upload and confirm your flight permit in Step 1 before starting pre-flight checks.'),
        actionLabel: t('Upload flight permit'),
        subpath: 'permit',
      };
    case 'IN_PROGRESS':
      return {
        tip: t('Flight operation is actively in progress. Monitor MAVLink telemetry or complete post-flight items.'),
        actionLabel: t('Open flight operation'),
        subpath: 'field-session',
      };
    case 'FIELD_COMPLETED':
      return {
        tip: t('Field flight completed. Upload captured drone evidence, review AI detections, confirm findings, and draft report.'),
        actionLabel: t('Review evidence & findings'),
        subpath: 'evidence',
      };
    case 'UNDER_REVIEW':
      return {
        tip: t('Report submitted. Awaiting Manager review and publication.'),
        actionLabel: t('View submitted report'),
        subpath: 'report',
      };
    case 'COMPLETED':
      return {
        tip: t('Inspection report is officially published.'),
        actionLabel: t('View published report'),
        subpath: 'report',
      };
    default:
      return {
        tip: `${t('Inspection is in status')}: ${status}`,
        actionLabel: t('Open inspection workspace'),
        subpath: 'permit',
      };
  }
}
