import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { NavLink, Outlet, useBlocker, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Avatar,
  Box,
  Button,
  ButtonBase,
  Chip,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Menu,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useAuthStore } from '@/features/auth/store/authStore';
import { getSectionPath } from '@/app/permissions/accessPolicy';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';
import FlightTakeoffRounded from '@mui/icons-material/FlightTakeoffRounded';
import PlaylistAddCheckRounded from '@mui/icons-material/PlaylistAddCheckRounded';
import CloudUploadOutlined from '@mui/icons-material/CloudUploadOutlined';
import AssignmentTurnedInOutlined from '@mui/icons-material/AssignmentTurnedInOutlined';
import ExpandLessRounded from '@mui/icons-material/ExpandLessRounded';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import MoreVertRounded from '@mui/icons-material/MoreVertRounded';
import SupportAgentOutlined from '@mui/icons-material/SupportAgentOutlined';
import { AuthenticatedImage } from '@/shared/ui/AuthenticatedImage';
import {
  GlassIconBadge,
  GlassScheduleIcon,
  GlassWarningIcon,
} from '@/shared/ui/GradientGlassIcons';
import { PageBreadcrumbs } from '@/shared/ui/PageBreadcrumbs';
import { PageHeader } from '@/shared/ui/PageHeader';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { MutationProblemAlert } from '@/shared/ui/MutationProblemAlert';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getEffectiveNowMs, subscribeDemoClock } from '@/shared/utils/demoClock';
import {
  platformUserApi,
  type PlatformUser,
} from '@/features/admin/api/platformUserApi';
import '../styles/trace-ledger.css';
import { useInspectionRealtime } from '../hooks/useInspectionRealtime';
import { useToastStore } from '@/shared/ui/Toast';
import {
  useAcceptInspection,
  useCancelInspection,
  useDeclineInspection,
  useFieldSessions,
  useForceAbortFieldSession,
  useInspection,
  useInspectionEvidence,
  useInspectionFindings,
  useInspectionWorkflowState,
  useReportPaymentStatus,
  useReportVersions,
} from '../hooks/useInspections';
import { InspectorPayoutSummaryBar } from '../components/InspectorPayoutSummaryBar';
import {
  InspectionContextDialogs,
  type InspectionContextModalType,
} from '../components/InspectionContextDialogs';
import { NeedHelpManagerDialog } from '../components/NeedHelpManagerDialog';
import { RescheduleFlightWindowDialog } from '../components/RescheduleFlightWindowDialog';
import {
  resolveInspectionMetadata,
  resolveInspectorFinanceBreakdown,
} from '../utils/inspectorFinance';
import { getProblemStatus } from '@/shared/api/problem';
import {
  isFlightPermitVerified,
  isPermitFromDifferentInspector,
  resolveFlightPermitVerificationStatus,
} from '../utils/workflowStepResolver';
import { RestrictedAirspaceChip } from '@/shared/airspace/RestrictedAirspaceNotice';
import { hasFlightTelemetry } from '@/features/reports/utils/flightSessionSelection';

interface WorkflowStep {
  step: number;
  value: string;
  label: string;
  title: string;
  sublabel: string;
  to: string;
  icon: typeof FlightTakeoffRounded;
}

type WorkflowStepState = 'active' | 'complete' | 'ready' | 'blocked' | 'pending';

const STEP_STATE_COPY: Record<WorkflowStepState, string> = {
  active: 'In progress',
  complete: 'Complete',
  ready: 'Ready',
  blocked: 'Waiting',
  pending: 'Not started',
};

const INSPECTOR_STEPS: readonly WorkflowStep[] = [
  {
    step: 1,
    value: 'permit',
    label: 'Flight Permit',
    title: 'Flight Permit',
    sublabel: 'Upload & Preview',
    to: 'permit',
    icon: DescriptionOutlined,
  },
  {
    step: 2,
    value: 'pre-flight',
    label: 'Pre-flight',
    title: 'Pre-flight Check',
    sublabel: 'Safety Checklist',
    to: 'pre-flight',
    icon: FactCheckOutlined,
  },
  {
    step: 3,
    value: 'field-session',
    label: 'Field session',
    title: 'Flight Operation',
    sublabel: 'Flight & Signal',
    to: 'field-session',
    icon: FlightTakeoffRounded,
  },
  {
    step: 4,
    value: 'post-flight',
    label: 'Post-flight',
    title: 'Post-flight & Items',
    sublabel: 'Items & Completion',
    to: 'post-flight',
    icon: PlaylistAddCheckRounded,
  },
  {
    step: 5,
    value: 'evidence',
    label: 'Evidence',
    title: 'Field Evidence',
    sublabel: 'Upload & Review',
    to: 'evidence',
    icon: CloudUploadOutlined,
  },
  {
    step: 6,
    value: 'findings',
    label: 'Findings',
    title: 'Defect Findings',
    sublabel: 'AI Detection & Review',
    to: 'findings',
    icon: FactCheckOutlined,
  },
  {
    step: 7,
    value: 'report',
    label: 'Report',
    title: 'Review & Submit',
    sublabel: 'Review & Submit',
    to: 'report',
    icon: AssignmentTurnedInOutlined,
  },
] as const;

const REINSPECTION_STEPS: readonly WorkflowStep[] = [
  {
    step: 1,
    value: 'permit',
    label: 'Flight Permit',
    title: 'Flight Permit',
    sublabel: 'Upload & Preview',
    to: 'permit',
    icon: DescriptionOutlined,
  },
  {
    step: 2,
    value: 'pre-flight',
    label: 'Pre-flight',
    title: 'Pre-flight Check',
    sublabel: 'Safety Checklist',
    to: 'pre-flight',
    icon: FactCheckOutlined,
  },
  {
    step: 3,
    value: 'field-session',
    label: 'Field session',
    title: 'Re-flight Operation',
    sublabel: 'Flight & Target Site',
    to: 'field-session',
    icon: FlightTakeoffRounded,
  },
  {
    step: 4,
    value: 'post-flight',
    label: 'Post-flight',
    title: 'Post-flight Check',
    sublabel: 'Checklist & Completion',
    to: 'post-flight',
    icon: PlaylistAddCheckRounded,
  },
  {
    step: 5,
    value: 'findings',
    label: 'Findings',
    title: 'Defect Verification',
    sublabel: 'Before ↔ After',
    to: 'findings',
    icon: FactCheckOutlined,
  },
  {
    step: 6,
    value: 'report',
    label: 'Report',
    title: 'Verify & Submit',
    sublabel: 'Verify & Submit',
    to: 'report',
    icon: AssignmentTurnedInOutlined,
  },
] as const;

/**
 * Platform Manager workspace stages (4 steps):
 * 1. Field & Evidence Audit -> 2. Report Decision -> 3. Customer Settlement -> 4. Inspector Payout
 */
const MANAGER_REVIEWER_STEPS: readonly WorkflowStep[] = [
  {
    step: 1,
    value: 'audit',
    label: 'Field Audit',
    title: 'Field & Evidence Audit',
    sublabel: 'Flight & Captures',
    to: 'audit',
    icon: FlightTakeoffRounded,
  },
  {
    step: 2,
    value: 'review',
    label: 'Report Decision',
    title: 'Report Decision',
    sublabel: 'Approve or Return',
    to: 'review',
    icon: AssignmentTurnedInOutlined,
  },
  {
    step: 3,
    value: 'settlement',
    label: 'Customer Settlement',
    title: 'Customer Settlement',
    sublabel: 'Invoice & Payment',
    to: 'settlement',
    icon: FactCheckOutlined,
  },
  {
    step: 4,
    value: 'payout',
    label: 'Inspector Payout',
    title: 'Inspector Payout',
    sublabel: 'Commission & Payout',
    to: 'payout',
    icon: FactCheckOutlined,
  },
] as const;

const ADMIN_REVIEWER_STEPS: readonly WorkflowStep[] = [
  {
    step: 1,
    value: 'audit',
    label: 'Field Audit',
    title: 'Field & Evidence Audit',
    sublabel: 'Flight & Captures',
    to: 'audit',
    icon: FlightTakeoffRounded,
  },
  {
    step: 2,
    value: 'review',
    label: 'Report Decision',
    title: 'Report Decision',
    sublabel: 'Inspect Deliverable',
    to: 'review',
    icon: AssignmentTurnedInOutlined,
  },
] as const;

const CUSTOMER_STEPS: readonly WorkflowStep[] = [
  {
    step: 1,
    value: 'tracking',
    label: 'Progress',
    title: 'Inspection Progress',
    sublabel: 'Field & Review Status',
    to: 'tracking',
    icon: FlightTakeoffRounded,
  },
  {
    step: 2,
    value: 'report',
    label: 'Official Report',
    title: 'Inspection Report',
    sublabel: 'Review & Acceptance',
    to: 'report',
    icon: AssignmentTurnedInOutlined,
  },
  {
    step: 3,
    value: 'settlement',
    label: 'Settlement',
    title: 'Service Payment',
    sublabel: 'Sepay, VNPay & Receipt',
    to: 'settlement',
    icon: FactCheckOutlined,
  },
] as const;

/** Return a shallow copy of router state without the consumed flag keys, or null when empty. */
function omitLocationStateKeys(
  state: unknown,
  ...keys: readonly string[]
): Record<string, unknown> | null {
  if (!state || typeof state !== 'object') {
    return null;
  }
  const next = { ...(state as Record<string, unknown>) };
  for (const key of keys) {
    delete next[key];
  }
  return Object.keys(next).length > 0 ? next : null;
}

export default function InspectionDetailPage() {
  const { formatDate, formatDateTime, t } = useLocale();
  const [reportDirty, setReportDirty] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [declineReason, setDeclineReason] = useState('');
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleInitialMode, setRescheduleInitialMode] = useState<'schedule' | 'crew'>('schedule');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [forceAbortOpen, setForceAbortOpen] = useState(false);
  const [forceAbortReason, setForceAbortReason] = useState('');
  const [actionsAnchor, setActionsAnchor] = useState<HTMLElement | null>(null);
  const [contextModal, setContextModal] = useState<InspectionContextModalType>(null);
  const [needHelpOpen, setNeedHelpOpen] = useState(false);
  const stageContentRef = useRef<HTMLDivElement>(null);
  const [nowMs, setNowMs] = useState(() => getEffectiveNowMs());
  useEffect(() => {
    const syncNow = () => setNowMs(getEffectiveNowMs());
    const timerId = window.setInterval(syncNow, 60_000);
    const unsubscribe = subscribeDemoClock(syncNow);
    return () => {
      window.clearInterval(timerId);
      unsubscribe();
    };
  }, []);
  const blocker = useBlocker(reportDirty);
  useEffect(() => {
    if (!reportDirty) return undefined;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [reportDirty]);
  const { inspectionId = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const roles = useAuthStore((state) => state.roles);
  const isCustomer = roles.includes('CUSTOMER') && location.pathname.startsWith('/client/');
  const reviewerPortal = location.pathname.startsWith('/manager/') ? 'manager' : 'admin';
  const isReviewerAdmin =
    (roles.includes('ADMIN') || roles.includes('MANAGER')) &&
    (location.pathname.startsWith('/admin/') || location.pathname.startsWith('/manager/'));
  const isOrganizationAdmin = isReviewerAdmin;
  const canDispatch = roles.includes('MANAGER') && location.pathname.startsWith('/manager/');
  const inspectionQuery = useInspection(inspectionId);
  const inspection = inspectionQuery.data;
  const isReinspection = inspection?.inspectionType === 'RE_INSPECTION';
  const reviewerSteps =
    reviewerPortal === 'manager' ? MANAGER_REVIEWER_STEPS : ADMIN_REVIEWER_STEPS;
  const steps = isCustomer
    ? CUSTOMER_STEPS
    : isReviewerAdmin
      ? reviewerSteps
      : isReinspection
        ? REINSPECTION_STEPS
        : INSPECTOR_STEPS;
  const current = location.pathname.split('/').filter(Boolean).pop() ?? 'permit';
  const workflowQuery = useInspectionWorkflowState(inspectionId);
  const evidenceQuery = useInspectionEvidence(inspectionId);
  const findingsQuery = useInspectionFindings(inspectionId);

  const activeEvidenceCount = (evidenceQuery.data ?? []).filter((item) => !item.isDeleted).length;
  const versions = useReportVersions(inspectionId);
  const [platformUsers, setPlatformUsers] = useState<PlatformUser[]>([]);
  const [contextOverviewOpen, setContextOverviewOpen] = useState(false);

  useEffect(() => {
    if (!isReviewerAdmin || !inspection?.id) return;
    let active = true;
    platformUserApi
      .list()
      .then((users) => {
        if (active && Array.isArray(users)) setPlatformUsers(users);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isReviewerAdmin, inspection?.id]);

  const matchedCustomer = platformUsers.find((u) => u.id === inspection?.ownerCustomerId);
  const matchedInspector = platformUsers.find((u) => u.id === inspection?.inspectorId);
  const customerLabel =
    inspection?.ownerCustomerName ||
    matchedCustomer?.fullName ||
    versions.data?.[0]?.reportContext?.organizationName ||
    (inspection?.ownerCustomerId ? `#${inspection.ownerCustomerId.slice(0, 8)}` : null);
  const inspectorLabel =
    inspection?.inspectorName ||
    matchedInspector?.fullName ||
    (inspection?.inspectorId ? `#${inspection.inspectorId.slice(0, 8)}` : null);
  const managerLabel = inspection?.managerName || null;
  const customerAvatarUrl = inspection?.ownerCustomerAvatarUrl || null;
  const inspectorAvatarUrl = inspection?.inspectorAvatarUrl || null;
  const managerAvatarUrl = inspection?.managerAvatarUrl || null;
  const primaryAssetPhotoId = inspection?.assetPhotoDocumentIds?.[0] ?? null;
  const droneShortName =
    inspection?.droneModel || inspection?.droneSerialNumber || t('Unassigned');
  const scheduleSummary = (() => {
    if (!inspection?.plannedStartAt) return null;
    const startDate = new Date(inspection.plannedStartAt);
    if (Number.isNaN(startDate.getTime())) return null;
    const endDate = inspection.plannedEndAt ? new Date(inspection.plannedEndAt) : null;
    const hasValidEnd = Boolean(endDate && !Number.isNaN(endDate.getTime()));
    const sameDay =
      !hasValidEnd ||
      (startDate.getFullYear() === endDate!.getFullYear() &&
        startDate.getMonth() === endDate!.getMonth() &&
        startDate.getDate() === endDate!.getDate());
    const dateLabel = sameDay
      ? formatDate(startDate)
      : `${formatDate(startDate)} – ${formatDate(endDate!)}`;
    const startTime = formatDate(startDate, { hour: '2-digit', minute: '2-digit' });
    const timeWindow = hasValidEnd
      ? `${startTime} – ${formatDate(endDate!, { hour: '2-digit', minute: '2-digit' })}`
      : startTime;
    return { dateLabel, timeWindow };
  })();
  const hasPublishedVersion = Boolean(
    versions.data?.some((version) => version.status === 'PUBLISHED'),
  );
  const hasApprovedVersion = Boolean(
    versions.data?.some((version) => version.status === 'APPROVED'),
  );
  const hasSubmittedOrFinalReport = Boolean(
    versions.data?.some(
      (version) =>
        version.status === 'SUBMITTED' ||
        version.status === 'APPROVED' ||
        version.status === 'PUBLISHED',
    ),
  );
  const paymentStatusQuery = useReportPaymentStatus?.(
    (hasPublishedVersion || (hasApprovedVersion && isReviewerAdmin)) &&
      (isReviewerAdmin || isCustomer)
      ? inspectionId
      : null,
  );
  const isCustomerAccepted = Boolean(paymentStatusQuery?.data?.reportAccepted);
  const isPaymentSettled =
    Boolean(paymentStatusQuery?.data?.paid) ||
    paymentStatusQuery?.data?.paymentStatus === 'PAID';
  const paymentDueAtMs = paymentStatusQuery?.data?.paymentDueAt
    ? new Date(paymentStatusQuery.data.paymentDueAt).getTime()
    : Number.NaN;
  const isPaymentOverdue =
    isCustomerAccepted &&
    !isPaymentSettled &&
    Number.isFinite(paymentDueAtMs) &&
    paymentDueAtMs < nowMs;
  const payoutStatus = (paymentStatusQuery?.data?.payoutStatus ?? '').toUpperCase();
  const isPayoutSettled = payoutStatus === 'PAID' || payoutStatus === 'SETTLED';
  const showToast = useToastStore((state) => state.showToast);

  useInspectionRealtime?.({
    inspectionId,
    managerFeed: isReviewerAdmin,
    enabled: Boolean(inspectionId),
    onEvent: (evt) => {
      if (isReviewerAdmin && evt.event === 'PAYMENT_SETTLED') {
        showToast(t('Customer payment confirmed — ready for Inspector payout.'), 'success');
      } else if (isReviewerAdmin && evt.event === 'REPORT_ACCEPTED') {
        showToast(t('Customer accepted the official report.'), 'info');
      }
    },
  });

  const sessionsQuery = useFieldSessions(inspectionId);
  const acceptMutation = useAcceptInspection(inspectionId);
  const declineMutation = useDeclineInspection(inspectionId);
  const cancelMutation = useCancelInspection(inspectionId);
  const forceAbortMutation = useForceAbortFieldSession(inspectionId);
  const openSession = sessionsQuery.data?.find(
    (s) => s.status === 'IN_PROGRESS' || s.status === 'PLANNED',
  );
  const latestSession = sessionsQuery.data?.at(-1);
  const isRecoverableDispatchStatus =
    inspection?.status === 'SCHEDULED' ||
    (inspection?.status === 'FIELD_COMPLETED' &&
      !openSession &&
      !hasSubmittedOrFinalReport &&
      !isCustomerAccepted &&
      !isPaymentSettled);
  const wasAborted =
    latestSession?.status === 'ABORTED' &&
    (inspection?.status === 'SCHEDULED' || inspection?.status === 'FIELD_COMPLETED');
  const isOverdue =
    inspection?.status === 'SCHEDULED' &&
    Boolean(inspection?.overdueNotifiedAt) &&
    !wasAborted;
  const windowEndMs = inspection?.plannedEndAt ? new Date(inspection.plannedEndAt).getTime() : Number.NaN;
  const isWindowExpired = Number.isFinite(windowEndMs) && windowEndMs < nowMs;
  const openRescheduleDialog = (mode: 'schedule' | 'crew' = 'schedule') => {
    setRescheduleInitialMode(mode === 'crew' && !isWindowExpired ? 'crew' : 'schedule');
    setRescheduleOpen(true);
  };
  const dispatchAction = (location.state as { dispatchAction?: string } | null)?.dispatchAction;
  useEffect(() => {
    if (!dispatchAction || !inspection || !canDispatch) return;
    if (dispatchAction === 'forceAbort' && sessionsQuery.isLoading) return;
    if (dispatchAction === 'reschedule' && isRecoverableDispatchStatus) {
      openRescheduleDialog('schedule');
    }
    if (dispatchAction === 'reassign' && isRecoverableDispatchStatus) {
      openRescheduleDialog('crew');
    }
    if (dispatchAction === 'cancel' && isRecoverableDispatchStatus) {
      setCancelReason('');
      setCancelOpen(true);
    }
    if (dispatchAction === 'forceAbort' && inspection.status === 'IN_PROGRESS' && openSession?.status === 'IN_PROGRESS') {
      setForceAbortReason('');
      setForceAbortOpen(true);
    }
    navigate(`${location.pathname}${location.search}`, {
      replace: true,
      state: omitLocationStateKeys(location.state, 'dispatchAction'),
    });
  }, [
    dispatchAction,
    inspection,
    canDispatch,
    isRecoverableDispatchStatus,
    isWindowExpired,
    openSession,
    sessionsQuery.isLoading,
    location.pathname,
    location.search,
    location.state,
    navigate,
  ]);
  const openDispatchAction = (action: 'reschedule' | 'reassign' | 'cancel' | 'forceAbort') => {
    setActionsAnchor(null);
    if (action === 'reschedule') openRescheduleDialog('schedule');
    else if (action === 'reassign') openRescheduleDialog('crew');
    else if (action === 'cancel') {
      setCancelReason('');
      setCancelOpen(true);
    } else if (openSession?.status === 'IN_PROGRESS') {
      setForceAbortReason('');
      setForceAbortOpen(true);
    }
  };
  const hasScheduledDispatchActions = canDispatch && isRecoverableDispatchStatus;
  const hasForceAbortAction = canDispatch && inspection?.status === 'IN_PROGRESS' && openSession?.status === 'IN_PROGRESS';
  const recoveryActionButtonSx = {
    textTransform: 'none',
    fontWeight: 600,
    borderRadius: '8px',
    boxShadow: 'none',
    fontSize: '0.8125rem',
  } as const;
  const subtleNeutralActionSx = {
    ...recoveryActionButtonSx,
    borderColor: 'divider',
    color: 'text.primary',
    '&:hover': {
      borderColor: 'text.secondary',
      bgcolor: 'action.hover',
    },
  } as const;
  const renderDispatchRecoveryActions = (primaryAction: 'reschedule' | 'reassign') => {
    const targetAction = isWindowExpired ? 'reschedule' : primaryAction;
    return hasScheduledDispatchActions ? (
      <Stack direction="row" spacing={1} sx={{ flexShrink: 0, flexWrap: 'wrap', rowGap: 1 }}>
        <Button
          size="small"
          variant={isWindowExpired ? 'contained' : 'outlined'}
          color="inherit"
          onClick={() => openDispatchAction(targetAction)}
          sx={
            isWindowExpired
              ? {
                  ...recoveryActionButtonSx,
                  bgcolor: 'text.primary',
                  border: '1px solid',
                  borderColor: 'text.primary',
                  color: 'background.paper',
                  boxShadow: 'none',
                  '&:hover': {
                    bgcolor: 'text.secondary',
                    borderColor: 'text.secondary',
                    boxShadow: 'none',
                  },
                }
              : subtleNeutralActionSx
          }
        >
          {t('Reschedule & Reassign')}
        </Button>
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          onClick={() => openDispatchAction('cancel')}
          sx={{
            ...subtleNeutralActionSx,
            '&:hover': {
              borderColor: 'rgba(185, 28, 28, 0.4)',
              color: '#B91C1C',
              bgcolor: 'rgba(185, 28, 28, 0.04)',
            },
          }}
        >
          {t('Cancel inspection')}
        </Button>
      </Stack>
    ) : null;
  };
  const showDispatchMenu = Boolean(hasScheduledDispatchActions || hasForceAbortAction);
  const canOpenInspectionChat = Boolean(
    (isCustomer || (!isReviewerAdmin && roles.includes('INSPECTOR'))) &&
      inspection?.inspectorId &&
      inspection.status !== 'CANCELLED' &&
      inspection.assignmentStatus !== 'DECLINED',
  );
  const chatInboxPath = `/${isCustomer ? 'client' : 'operations'}/messages?inspectionId=${inspection?.id ?? ''}`;
  const managerChatInboxPath =
    !isCustomer &&
    !isReviewerAdmin &&
    roles.includes('INSPECTOR') &&
    inspection?.serviceRequestId &&
    inspection?.inspectorId
      ? `/operations/messages?partnerRequestId=${inspection.serviceRequestId}&inspectorId=${inspection.inspectorId}`
      : null;
  const canAskManagerHelp = Boolean(
    managerChatInboxPath &&
      inspection &&
      !['COMPLETED', 'CANCELLED'].includes(inspection.status) &&
      inspection.assignmentStatus !== 'DECLINED',
  );
  const workspaceActions =
    showDispatchMenu || canAskManagerHelp ? (
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        {canAskManagerHelp && (
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            startIcon={<SupportAgentOutlined fontSize="small" />}
            onClick={() => setNeedHelpOpen(true)}
            sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
          >
            {t('Need help?')}
          </Button>
        )}
        {showDispatchMenu && (
          <>
            <IconButton
              aria-label={t('Inspection actions')}
              aria-haspopup="menu"
              aria-expanded={Boolean(actionsAnchor)}
              onClick={(event: MouseEvent<HTMLElement>) => setActionsAnchor(event.currentTarget)}
              sx={{
                width: { xs: 44, sm: 36 },
                height: { xs: 44, sm: 36 },
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: '8px',
              }}
            >
              <MoreVertRounded />
            </IconButton>
            <Menu
              anchorEl={actionsAnchor}
              open={Boolean(actionsAnchor)}
              onClose={() => setActionsAnchor(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
              transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              slotProps={{ paper: { sx: { minWidth: 200, borderRadius: '12px' } } }}
            >
              {hasScheduledDispatchActions && (
                <MenuItem onClick={() => openDispatchAction('reschedule')}>
                  {t('Reschedule & Reassign')}
                </MenuItem>
              )}
              {hasScheduledDispatchActions && <Divider />}
              {hasScheduledDispatchActions && (
                <MenuItem onClick={() => openDispatchAction('cancel')} sx={{ color: 'error.main' }}>
                  {t('Cancel inspection')}
                </MenuItem>
              )}
              {hasForceAbortAction && (
                <MenuItem onClick={() => openDispatchAction('forceAbort')} sx={{ color: 'error.main' }}>
                  {t('Force-abort session')}
                </MenuItem>
              )}
            </Menu>
          </>
        )}
      </Stack>
    ) : null;
  const isInspectorRole = !isCustomer && !isReviewerAdmin && roles.includes('INSPECTOR');
  const isSchedulableOrFieldCompleted =
    inspection?.status === 'SCHEDULED' || inspection?.status === 'FIELD_COMPLETED';
  const isPendingAcceptance =
    isInspectorRole &&
    isSchedulableOrFieldCompleted &&
    !inspection?.reassignmentRequired &&
    inspection?.assignmentStatus === 'PENDING_ACCEPTANCE';
  const isDeclinedAwaitingReassign =
    isSchedulableOrFieldCompleted &&
    (Boolean(inspection?.reassignmentRequired) || inspection?.assignmentStatus === 'DECLINED');
  const isExecutionLockedByAssignment =
    isInspectorRole && (isPendingAcceptance || isDeclinedAwaitingReassign);

  const [flightStatusTick, setFlightStatusTick] = useState(0);
  useEffect(() => {
    const onFlightUpdated = () => setFlightStatusTick((n) => n + 1);
    window.addEventListener('sdi-flight-session-updated', onFlightUpdated);
    return () => window.removeEventListener('sdi-flight-session-updated', onFlightUpdated);
  }, []);

  void flightStatusTick;
  const hasLiveFlightInActiveSession = Boolean(
    openSession?.id &&
      typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem(`sdi_has_flown_${openSession.id}`) === 'true',
  );
  const activeSessionFlights = openSession?.flights ?? [];
  const hasFlightRecordInPastSessions = Boolean(
    sessionsQuery.data?.some(
      (session) =>
        session.id !== openSession?.id &&
        (Boolean(session.flights?.some(hasFlightTelemetry)) ||
          Boolean(session.hasFlightReport) ||
          Boolean(session.telemetrySource && session.telemetrySource !== 'NONE')),
    ),
  );
  const hasFlightRecordInActiveSession = Boolean(
    hasFlightRecordInPastSessions ||
      (activeSessionFlights.length > 0
        ? activeSessionFlights.some((flight) => flight.hasFlightReport)
        : openSession?.hasFlightReport || openSession?.telemetrySource),
  );

  const visibleSteps = isCustomer
    ? CUSTOMER_STEPS
    : isReviewerAdmin
      ? reviewerSteps
      : steps;

  const reviewerSourceRoutes = ['evidence', 'findings'];
  const tabValue = visibleSteps.some((step) => step.value === current)
    ? current
    : isCustomer
      ? hasPublishedVersion && (current === 'report' || current === 'settlement')
        ? current
        : 'tracking'
      : isReviewerAdmin
        ? reviewerSourceRoutes.includes(current)
          ? 'review'
          : visibleSteps[0]?.value ?? 'review'
        : isReinspection && current === 'evidence'
          ? 'findings'
          : visibleSteps[0]?.value ?? 'permit';

  useEffect(() => {
    if (
      isInspectorRole &&
      isExecutionLockedByAssignment &&
      !visibleSteps.some((step) => step.value === current)
    ) {
      navigate(`${getSectionPath('operations', 'inspections')}/${inspectionId}/permit`, {
        replace: true,
        state: omitLocationStateKeys(location.state, 'autoResumeStep'),
      });
    }
  }, [
    isInspectorRole,
    isExecutionLockedByAssignment,
    visibleSteps,
    current,
    inspectionId,
    navigate,
    location.state,
  ]);

  // Guard against Customer directly visiting forbidden operational or reviewer URLs.
  useEffect(() => {
    if (isCustomer && !versions.isLoading) {
      const forbiddenForCustomer = [
        'permit',
        'pre-flight',
        'field-session',
        'post-flight',
        'evidence',
        'findings',
        'audit',
        'review',
        'payout',
      ];
      if (forbiddenForCustomer.includes(current)) {
        const dest = hasPublishedVersion ? 'report' : 'tracking';
        navigate(`${getSectionPath('client', 'inspections')}/${inspectionId}/${dest}`, { replace: true });
      } else if (
        !hasPublishedVersion &&
        (current === 'report' || current === 'settlement')
      ) {
        navigate(`${getSectionPath('client', 'inspections')}/${inspectionId}/tracking`, { replace: true });
      }
    }
  }, [isCustomer, isReviewerAdmin, reviewerPortal, versions.isLoading, hasPublishedVersion, current, inspectionId, navigate]);

  const isStepCompleted = (stepValue: string): boolean => {
    const status = workflowQuery.data?.status ?? inspection?.status ?? '';
    if (isCustomer) {
      if (stepValue === 'tracking') {
        return ['FIELD_COMPLETED', 'UNDER_REVIEW', 'COMPLETED'].includes(status) || hasPublishedVersion;
      }
      if (stepValue === 'report') {
        return hasPublishedVersion && (isCustomerAccepted || isPaymentSettled);
      }
      if (stepValue === 'settlement') {
        return (
          hasPublishedVersion &&
          isPaymentSettled
        );
      }
      return false;
    }
    if (isReviewerAdmin) {
      if (stepValue === 'audit') {
        return (
          ['FIELD_COMPLETED', 'UNDER_REVIEW', 'COMPLETED'].includes(status) ||
          hasApprovedVersion ||
          hasPublishedVersion
        );
      }
      if (stepValue === 'review') {
        return hasApprovedVersion || hasPublishedVersion;
      }
      if (stepValue === 'settlement') {
        return hasPublishedVersion && isPaymentSettled;
      }
      if (stepValue === 'payout') {
        return isPayoutSettled;
      }
      return false;
    }

    const hasCurrentFindingsConfirmation =
      Boolean(workflowQuery.data?.findingsConfirmedAt) &&
      ['FIELD_COMPLETED', 'UNDER_REVIEW', 'COMPLETED'].includes(status);
    switch (stepValue) {
      case 'permit':
        return isFlightPermitVerified(inspection, workflowQuery.data);
      case 'pre-flight':
        return (
          Boolean(
            sessionsQuery.data?.some(
              (session) =>
                session.status === 'IN_PROGRESS' || session.status === 'FIELD_COMPLETED',
            ),
          ) ||
          ['IN_PROGRESS', 'FIELD_COMPLETED', 'UNDER_REVIEW', 'COMPLETED'].includes(status)
        );
      case 'field-session':
        return (
          ['FIELD_COMPLETED', 'UNDER_REVIEW', 'COMPLETED'].includes(status) ||
          hasLiveFlightInActiveSession ||
          hasFlightRecordInActiveSession
        );
      case 'post-flight':
        return ['FIELD_COMPLETED', 'UNDER_REVIEW', 'COMPLETED'].includes(status);
      case 'evidence':
        return (
          activeEvidenceCount > 0 ||
          Boolean(workflowQuery.data?.findingsConfirmedAt) ||
          ['UNDER_REVIEW', 'COMPLETED'].includes(status) ||
          hasPublishedVersion
        );
      case 'findings':
        return (
          hasCurrentFindingsConfirmation ||
          ['UNDER_REVIEW', 'COMPLETED'].includes(status) ||
          hasPublishedVersion
        );
      case 'report':
        return (
          hasPublishedVersion ||
          status === 'COMPLETED'
        );
      default:
        return false;
    }
  };

  const workflowStatus = workflowQuery.data?.status ?? inspection?.status ?? '';
  const isFieldWorkComplete = [
    'FIELD_COMPLETED',
    'UNDER_REVIEW',
    'COMPLETED',
  ].includes(workflowStatus);
  const permitVerificationStatus = resolveFlightPermitVerificationStatus(
    inspection,
    workflowQuery.data,
  );
  const hasPermitReady = isFlightPermitVerified(inspection, workflowQuery.data);
  const hasSessionStarted =
    isFieldWorkComplete || hasLiveFlightInActiveSession || hasFlightRecordInActiveSession;
  const hasEvidence =
    activeEvidenceCount > 0 ||
    ['FIELD_COMPLETED', 'UNDER_REVIEW', 'COMPLETED'].includes(workflowStatus);
  const hasRequiredMediaMet = isReinspection || inspection?.allRequirementsMet !== false;
  const canOpenFindings = (isReinspection ? isFieldWorkComplete : hasEvidence) && hasRequiredMediaMet;
  const findingsComplete = isStepCompleted('findings');
  const readinessFor = (step: WorkflowStep): WorkflowStepState => {
    if (workflowStatus === 'CANCELLED') {
      return isStepCompleted(step.value) ? 'complete' : 'blocked';
    }
    if (isCustomer) {
      if (isStepCompleted(step.value)) return 'complete';
      if (
        (step.value === 'report' || step.value === 'settlement') &&
        !hasPublishedVersion
      ) {
        return 'blocked';
      }
      if (tabValue === step.value) return 'active';
      if (
        step.value === 'tracking' ||
        step.value === 'report' ||
        step.value === 'settlement'
      ) {
        return 'ready';
      }
      return 'pending';
    }
    if (isExecutionLockedByAssignment) {
      return 'blocked';
    }
    if (isStepCompleted(step.value)) return 'complete';
    if ((step.value === 'pre-flight' || step.value === 'field-session') && !hasPermitReady) {
      return 'blocked';
    }
    if (step.value === 'post-flight' && !hasSessionStarted) return 'blocked';
    if (step.value === 'evidence' && !isFieldWorkComplete) return 'blocked';
    if (step.value === 'findings' && (!hasEvidence || (!isReinspection && !hasRequiredMediaMet))) return 'blocked';
    if (step.value === 'report' && !findingsComplete) return 'blocked';
    if (step.value === 'settlement' && !hasPublishedVersion) return 'blocked';
    if (
      step.value === 'payout' &&
      !hasPublishedVersion && !hasApprovedVersion
    ) {
      return 'blocked';
    }
    if (tabValue === step.value) return 'active';
    if (step.value === 'permit' || step.value === 'audit') return 'ready';
    if (step.value === 'field-session') return hasPermitReady ? 'ready' : 'blocked';
    if (step.value === 'review') return versions.data?.length ? 'ready' : 'blocked';
    if (step.value === 'settlement') {
      return hasPublishedVersion ? 'ready' : 'blocked';
    }
    if (step.value === 'payout') {
      return hasPublishedVersion || hasApprovedVersion ? 'ready' : 'blocked';
    }
    if (step.value === 'pre-flight') return hasPermitReady ? 'ready' : 'blocked';
    if (step.value === 'post-flight') return hasSessionStarted ? 'ready' : 'blocked';
    if (step.value === 'evidence') return isFieldWorkComplete ? 'ready' : 'blocked';
    if (step.value === 'findings') return canOpenFindings ? 'ready' : 'blocked';
    if (step.value === 'report') return findingsComplete ? 'ready' : 'blocked';
    return 'pending';
  };

  const blockedReason = (step: WorkflowStep): string | null => {
    if (workflowStatus === 'CANCELLED') {
      return t('This inspection has been cancelled.');
    }
    if (isPendingAcceptance) {
      return t('Accept this mission assignment before starting flight preparation.');
    }
    if (isInspectorRole && isDeclinedAwaitingReassign) {
      return t('This mission was declined and is awaiting manager reassignment.');
    }
    if (isCustomer) {
      if ((step.value === 'report' || step.value === 'settlement') && !hasPublishedVersion) {
        return t('The official report is being reviewed and has not been published yet. Please track progress.');
      }
      return null;
    }
    if ((step.value === 'pre-flight' || step.value === 'field-session') && !hasPermitReady) {
      if (permitVerificationStatus === 'PENDING_REVIEW') {
        return isPermitFromDifferentInspector(inspection)
          ? t('Mission reassigned — upload your flight permit before starting the pre-flight checklist.')
          : t(
              'The drone or schedule changed — upload an updated flight permit before starting the pre-flight checklist.',
            );
      }
      if (permitVerificationStatus === 'REJECTED') {
        return t('Upload a replacement flight permit before starting the pre-flight checklist.');
      }
      return t('Upload the flight permit before starting the pre-flight checklist.');
    }
    if (step.value === 'post-flight' && !hasSessionStarted) return t('Record flight activity using live telemetry, an imported log, or a manual declaration before completing post-flight checks.');
    if (step.value === 'evidence' && !isFieldWorkComplete) return t('Complete the field session first.');
    if (step.value === 'findings' && isReinspection && !isFieldWorkComplete) {
      return t('Complete the re-inspection flight session before verifying target defects.');
    }
    if (step.value === 'findings' && !isReinspection && !hasEvidence) return t('Upload evidence to review findings.');
    if (step.value === 'findings' && !isReinspection && !hasRequiredMediaMet) {
      return t('Upload the required photos and videos for all inspection items before reviewing findings.');
    }
    if (step.value === 'report' && !findingsComplete) return t('Confirm findings before compiling the report.');
    if (step.value === 'review' && !versions.data?.length) {
      return t('Awaiting Inspector report submission before manager review.');
    }
    if (step.value === 'settlement' && !hasPublishedVersion) {
      return t('Approve and publish the inspection report before tracking customer settlement.');
    }
    if (
      step.value === 'payout' &&
      !hasPublishedVersion && !hasApprovedVersion
    ) {
      return t('Approve and publish the report before paying Inspector.');
    }
    return null;
  };

  const currentStep = visibleSteps.find((step) => step.value === tabValue);
  const currentStepState = currentStep ? readinessFor(currentStep) : 'pending';

  const abortedGuidance: {
    description: string | null;
    continueAction: { label: string; to?: string; scrollToContent?: boolean } | null;
  } = (() => {
    if (canDispatch) {
      return {
        description: isWindowExpired ? t('Window elapsed — reschedule or cancel.') : null,
        continueAction: null,
      };
    }
    if (isInspectorRole) {
      if (isPendingAcceptance || isDeclinedAwaitingReassign) {
        return {
          description: t('Execution resumes once the mission assignment is confirmed.'),
          continueAction: null,
        };
      }
      if (isWindowExpired) {
        return {
          description: t('The scheduled flight window has elapsed. Contact the Manager to reschedule before starting a new session.'),
          continueAction: null,
        };
      }
      if (!hasPermitReady) {
        return {
          description: null,
          continueAction:
            tabValue === 'permit'
              ? { scrollToContent: true, label: t('Upload Flight Permit') }
              : { to: 'permit', label: t('Upload Flight Permit') },
        };
      }
      return {
        description: null,
        continueAction:
          tabValue === 'pre-flight'
            ? { scrollToContent: true, label: t('Complete Pre-flight Checklist') }
            : { to: 'pre-flight', label: t('Go to Pre-flight Check') },
      };
    }
    return {
      description: isWindowExpired
        ? t('The flight session was stopped before completion. The Manager will reschedule or reassign this inspection as needed.')
        : t('Session paused on site. The Inspector will resume within the scheduled window.'),
      continueAction: null,
    };
  })();
  const abortContinueAction = abortedGuidance.continueAction;

  const autoResumeStep = Boolean(
    (location.state as { autoResumeStep?: boolean } | null)?.autoResumeStep,
  );
  const consumedAutoResumeRef = useRef<string | null>(null);
  const queriesReadyForResume =
    !inspectionQuery.isLoading &&
    !workflowQuery.isLoading &&
    !evidenceQuery.isLoading &&
    !findingsQuery.isLoading &&
    !versions.isLoading &&
    !sessionsQuery.isLoading;

  useEffect(() => {
    if (!autoResumeStep || !queriesReadyForResume || visibleSteps.length === 0) {
      return;
    }
    const resumeKey = `${inspectionId}:${location.key}`;
    if (consumedAutoResumeRef.current === resumeKey) {
      return;
    }
    consumedAutoResumeRef.current = resumeKey;

    const firstIncomplete = visibleSteps.find((step) => !isStepCompleted(step.value));
    const targetStep = firstIncomplete ?? visibleSteps[visibleSteps.length - 1];
    if (!targetStep) return;

    const portalPrefix = isCustomer
      ? 'client'
      : isReviewerAdmin
        ? reviewerPortal
        : 'operations';
    const nextState = omitLocationStateKeys(location.state, 'autoResumeStep');
    if (targetStep.value !== current) {
      navigate(`${getSectionPath(portalPrefix, 'inspections')}/${inspectionId}/${targetStep.to}`, {
        replace: true,
        state: nextState,
      });
    } else {
      navigate(`${location.pathname}${location.search}`, {
        replace: true,
        state: nextState,
      });
    }
  });
  const workspaceAccessError =
    inspectionQuery.error ??
    [workflowQuery.error, sessionsQuery.error].find((err) => {
      const status = getProblemStatus(err);
      return status === 403 || status === 404;
    }) ??
    null;
  const workspaceAccessStatus = getProblemStatus(workspaceAccessError);
  const isWorkspaceUnavailable =
    Boolean(workspaceAccessError) &&
    (workspaceAccessStatus === 403 || workspaceAccessStatus === 404 || inspectionQuery.isError);

  return (
    <Box
      className="workspace-page workspace-page--inspections trace-ledger-workspace inspection-detail-page"
      sx={{ width: '100%', maxWidth: '100%', mx: 'auto' }}
    >
      <Box className="trace-ledger-header" sx={{ mb: { xs: 2, md: 2.5 } }}>
        <PageBreadcrumbs
          items={[
            {
              label: t('Dashboard'),
              to: getSectionPath(
                isCustomer ? 'client' : isReviewerAdmin ? reviewerPortal : 'operations',
                'dashboard',
              ),
            },
            {
              label: t('Inspections'),
              to: isCustomer
                ? getSectionPath('client', 'inspections')
                : isReviewerAdmin
                  ? getSectionPath(reviewerPortal, 'inspections')
                  : getSectionPath('operations', 'inspections'),
            },
            {
              label:
                (!isWorkspaceUnavailable ? inspection?.assetName : null) ||
                (isCustomer
                  ? t('Inspection workspace')
                  : isReviewerAdmin
                    ? t('Inspection review')
                    : t('Inspection workspace')),
            },
          ]}
        />

        <PageHeader
          title={isCustomer ? t('Inspection workspace') : isReviewerAdmin ? t('Inspection review') : t('Inspection workspace')}
          actions={isWorkspaceUnavailable ? undefined : workspaceActions}
        />

        {!isWorkspaceUnavailable && (
        <>
        {inspection && (() => {
          const contextSummaryColumns: Array<{
            label: string;
            value: string;
            secondaryValue?: string;
            tabular?: boolean;
            modalKey?: Exclude<InspectionContextModalType, null> | undefined;
            avatarUrl?: string | null;
            droneId?: string | null;
          }> = [];
          if (!isCustomer && customerLabel) {
            contextSummaryColumns.push({
              label: t('Customer'),
              value: customerLabel,
              modalKey: 'customer',
              avatarUrl: customerAvatarUrl,
            });
          }
          if ((isReviewerAdmin || isCustomer) && (inspectorLabel || isDeclinedAwaitingReassign)) {
            contextSummaryColumns.push({
              label: t('Inspector'),
              value: isDeclinedAwaitingReassign
                ? t('Pending reassignment')
                : inspectorLabel!,
              modalKey: isDeclinedAwaitingReassign ? undefined : 'inspector',
              avatarUrl: isDeclinedAwaitingReassign ? null : inspectorAvatarUrl,
            });
          }
          if (!isReviewerAdmin && managerLabel) {
            contextSummaryColumns.push({
              label: t('Manager'),
              value: managerLabel,
              modalKey: 'manager',
              avatarUrl: managerAvatarUrl,
            });
          }
          if (!isCustomer) {
            contextSummaryColumns.push({
              label: t('Drone'),
              value: droneShortName,
              modalKey:
                inspection.droneId || inspection.droneModel || inspection.droneSerialNumber
                  ? 'drone'
                  : undefined,
              droneId: inspection.droneId,
            });
          }
          if (!isReviewerAdmin && scheduleSummary) {
            contextSummaryColumns.push({
              label: t('Schedule'),
              value: scheduleSummary.dateLabel,
              secondaryValue: scheduleSummary.timeWindow,
              tabular: true,
            });
          }
          const hasOverviewPanel =
            !isReviewerAdmin &&
            !isOrganizationAdmin &&
            !isCustomer &&
            Boolean(resolveInspectorFinanceBreakdown(inspection.id, null));
          return (
            <Paper
              elevation={0}
              className="inspection-trace-context"
              sx={{
                mt: 1,
                px: { xs: 1.75, sm: 2.25 },
                py: { xs: 1.25, sm: 1.5 },
                borderRadius: '10px',
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.paper',
                boxShadow: 'none',
              }}
            >
              <Stack spacing={1.25}>
                <Stack
                  direction="row"
                  spacing={1.5}
                  sx={{
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.5,
                  }}
                >
                  <Stack
                    direction="row"
                    spacing={1.25}
                    sx={{
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      rowGap: 0.5,
                      minWidth: 0,
                      flex: 1,
                    }}
                  >
                    <ButtonBase
                      onClick={() => setContextModal('asset')}
                      aria-label={t('View asset details')}
                      title={t('View asset details')}
                      sx={{
                        textAlign: 'left',
                        borderRadius: '8px',
                        px: 0.5,
                        mx: -0.5,
                        py: 0.25,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 1.25,
                        transition: 'color 150ms ease, background-color 150ms ease',
                        '&:hover': {
                          color: 'primary.main',
                          bgcolor: 'action.hover',
                        },
                        '&:hover .asset-title-text': {
                          color: 'primary.main',
                          textDecoration: 'underline',
                        },
                      }}
                    >
                      {primaryAssetPhotoId && (
                        <Box
                          sx={{
                            width: 36,
                            height: 36,
                            flexShrink: 0,
                            borderRadius: '8px',
                            border: '1px solid',
                            borderColor: 'divider',
                            bgcolor: 'action.hover',
                            overflow: 'hidden',
                          }}
                        >
                          <AuthenticatedImage
                            src={`/inspections/${inspection.id}/asset-photos/${primaryAssetPhotoId}/content`}
                            alt={inspection.assetName || t('Asset')}
                            maxHeight={36}
                            sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                          />
                        </Box>
                      )}
                      <Typography
                        component="span"
                        variant="subtitle2"
                        className="asset-title-text"
                        sx={{ fontWeight: 700, color: 'text.primary', fontSize: '0.95rem', lineHeight: 1.35 }}
                      >
                        {inspection.assetName || resolveInspectionMetadata(inspection).displayName}
                      </Typography>
                    </ButtonBase>

                    {inspection.inspectionType === 'RE_INSPECTION' && (
                      <Chip
                        size="small"
                        variant="outlined"
                        color="secondary"
                        label={
                          inspection.sourceInspectionId
                            ? `${t('Re-inspection')} · #${inspection.sourceInspectionId.slice(0, 8)}`
                            : t('Re-inspection')
                        }
                        sx={{
                          height: 22,
                          fontSize: '0.75rem',
                          fontWeight: 600,
                        }}
                      />
                    )}
                    {!isCustomer && inspection.status === 'CANCELLED' && (
                      <Chip
                        size="small"
                        variant="outlined"
                        label={t('Cancelled')}
                        sx={{
                          height: 22,
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: '#B91C1C',
                          borderColor: 'rgba(185, 28, 28, 0.35)',
                        }}
                      />
                    )}
                    <RestrictedAirspaceChip
                      latitude={inspection.assetLatitude}
                      longitude={inspection.assetLongitude}
                    />
                  </Stack>

                  {hasOverviewPanel && (
                    <Button
                      size="small"
                      variant="text"
                      aria-expanded={contextOverviewOpen}
                      endIcon={contextOverviewOpen ? <ExpandLessRounded fontSize="small" /> : <ExpandMoreRounded fontSize="small" />}
                      onClick={() => setContextOverviewOpen((prev) => !prev)}
                      sx={{ textTransform: 'none', fontWeight: 600, minWidth: 'auto', px: 1, flexShrink: 0 }}
                    >
                      {t('Overview')}
                    </Button>
                  )}
                </Stack>

                {contextSummaryColumns.length > 0 && (
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: {
                        xs: 'repeat(2, minmax(0, 1fr))',
                        sm: `repeat(${Math.min(2, contextSummaryColumns.length)}, minmax(0, 1fr))`,
                        md: `repeat(${Math.min(4, contextSummaryColumns.length)}, minmax(0, 1fr))`,
                      },
                      gap: { xs: 1.25, md: 2 },
                      pt: 1.15,
                      borderTop: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    {contextSummaryColumns.map((col) => (
                      <Box key={col.label} sx={{ minWidth: 0 }}>
                        <Typography
                          variant="caption"
                          sx={{
                            display: 'block',
                            color: 'text.secondary',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            letterSpacing: '0.04em',
                            textTransform: 'uppercase',
                            lineHeight: 1.2,
                            mb: 0.25,
                          }}
                        >
                          {col.label}
                        </Typography>
                        {col.modalKey ? (
                          <ButtonBase
                            onClick={() => setContextModal(col.modalKey!)}
                            sx={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'flex-start',
                              gap: 0.75,
                              width: '100%',
                              maxWidth: '100%',
                              textAlign: 'left',
                              borderRadius: '4px',
                              px: 0.5,
                              mx: -0.5,
                              transition: 'background-color 150ms ease',
                              '&:hover': {
                                bgcolor: 'action.hover',
                              },
                              '&:hover .context-col-value': {
                                color: 'primary.main',
                                textDecoration: 'underline',
                              },
                            }}
                          >
                            {col.modalKey === 'drone' ? (
                              <Box
                                sx={{
                                  width: 22,
                                  height: 22,
                                  borderRadius: '6px',
                                  border: '1px solid',
                                  borderColor: 'divider',
                                  bgcolor: 'action.hover',
                                  overflow: 'hidden',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexShrink: 0,
                                }}
                              >
                                {col.droneId ? (
                                  <AuthenticatedImage
                                    src={`/drone-registration-applications/drones/${col.droneId}/image?index=0`}
                                    alt={col.value}
                                    maxHeight={22}
                                    sx={{
                                      width: '100%',
                                      height: '100%',
                                      objectFit: 'cover',
                                      display: 'block',
                                      borderRadius: 0,
                                    }}
                                    fallback={
                                      <FlightTakeoffRounded sx={{ fontSize: 13, color: 'text.secondary' }} />
                                    }
                                  />
                                ) : (
                                  <FlightTakeoffRounded sx={{ fontSize: 13, color: 'text.secondary' }} />
                                )}
                              </Box>
                            ) : (
                              <Avatar
                                src={col.avatarUrl ?? undefined}
                                alt={col.value}
                                sx={{ width: 22, height: 22, fontSize: '0.68rem', fontWeight: 700, flexShrink: 0 }}
                              >
                                {col.value.slice(0, 1).toUpperCase()}
                              </Avatar>
                            )}
                            <Typography
                              variant="body2"
                              noWrap
                              title={col.value}
                              className="context-col-value"
                              sx={{
                                color: 'text.primary',
                                fontWeight: 600,
                                fontSize: '0.84rem',
                                fontVariantNumeric: col.tabular ? 'tabular-nums' : undefined,
                              }}
                            >
                              {col.value}
                            </Typography>
                          </ButtonBase>
                        ) : (
                          <Box
                            title={col.secondaryValue ? `${col.value} · ${col.secondaryValue}` : col.value}
                            sx={{ minWidth: 0 }}
                          >
                            <Typography
                              variant="body2"
                              noWrap
                              sx={{
                                color: 'text.primary',
                                fontWeight: 600,
                                fontSize: '0.84rem',
                                lineHeight: 1.25,
                                fontVariantNumeric: col.tabular ? 'tabular-nums' : undefined,
                              }}
                            >
                              {col.value}
                            </Typography>
                            {col.secondaryValue && (
                              <Typography
                                variant="caption"
                                noWrap
                                sx={{
                                  display: 'block',
                                  color: 'text.secondary',
                                  fontWeight: 500,
                                  fontSize: '0.75rem',
                                  lineHeight: 1.25,
                                  fontVariantNumeric: col.tabular ? 'tabular-nums' : undefined,
                                }}
                              >
                                {col.secondaryValue}
                              </Typography>
                            )}
                          </Box>
                        )}
                      </Box>
                    ))}
                  </Box>
                )}
              </Stack>

              <InspectionContextDialogs
                inspection={inspection}
                openModal={contextModal}
                onClose={() => setContextModal(null)}
                isCustomer={isCustomer}
                isReviewerAdmin={isReviewerAdmin}
                isInspector={isInspectorRole}
                portal={reviewerPortal}
                droneShortName={droneShortName}
                chatInboxPath={chatInboxPath}
                managerChatInboxPath={managerChatInboxPath}
                canOpenInspectionChat={canOpenInspectionChat}
                customerAvatarUrl={customerAvatarUrl}
                managerAvatarUrl={managerAvatarUrl}
                inspectorAvatarUrl={inspectorAvatarUrl}
              />
              {needHelpOpen && inspection.serviceRequestId && inspection.inspectorId && (
                <NeedHelpManagerDialog
                  open
                  onClose={() => setNeedHelpOpen(false)}
                  inspection={inspection}
                  serviceRequestId={inspection.serviceRequestId}
                  inspectorId={inspection.inspectorId}
                />
              )}

              {hasOverviewPanel && (
                <Collapse in={contextOverviewOpen} unmountOnExit>
                  <Stack
                    spacing={2}
                    sx={{
                      mt: 1.5,
                      pt: 1.5,
                      borderTop: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <InspectorPayoutSummaryBar inspectionId={inspection.id} roleView="inspector" />
                  </Stack>
                </Collapse>
              )}
            </Paper>
          );
        })()}

        {isPendingAcceptance && (
          <Alert severity="info" sx={{ mt: 1.5, borderRadius: '10px', '& .MuiAlert-message': { width: '100%' } }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.25}
              sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
            >
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {t('Assignment pending confirmation')}
                </Typography>
                <Typography variant="body2" sx={{ mt: 0.25, fontVariantNumeric: 'tabular-nums' }}>
                  {inspection?.plannedStartAt
                    ? `${t('Planned Start')}: ${formatDateTime(new Date(inspection.plannedStartAt))}`
                    : t('Not scheduled')}
                  {inspection?.plannedEndAt ? ` – ${formatDateTime(new Date(inspection.plannedEndAt))}` : ''}
                </Typography>
              </Box>
            </Stack>
          </Alert>
        )}

        {!isInspectorRole && isDeclinedAwaitingReassign && (
          <Paper
            variant="outlined"
            sx={{
              mt: 1.5,
              px: 2,
              py: 1.35,
              borderRadius: '12px',
              borderColor: 'divider',
              bgcolor: 'background.paper',
            }}
          >
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={1.25}
              sx={{ alignItems: { md: 'center' }, justifyContent: 'space-between' }}
            >
              <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
                <GlassIconBadge size={34} borderRadius="10px" tone="rose">
                  <GlassWarningIcon size={18} />
                </GlassIconBadge>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'text.primary' }}>
                    {t('Reassignment required — assigned inspector declined')}
                  </Typography>
                  {inspection?.declineReason && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.15 }}>
                      “{inspection.declineReason}”
                    </Typography>
                  )}
                </Box>
              </Stack>
              {renderDispatchRecoveryActions('reschedule')}
            </Stack>
          </Paper>
        )}

        {!isCustomer && inspection?.status === 'CANCELLED' && (
          <Paper
            variant="outlined"
            sx={{
              mt: 1.5,
              px: 2,
              py: 1.5,
              borderRadius: '12px',
              borderColor: 'divider',
              bgcolor: 'background.paper',
            }}
          >
            <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'text.primary' }}>
              {t('Inspection Cancelled')}
            </Typography>
            {inspection.cancellationReason && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                {t('Reason')}: “{inspection.cancellationReason}”
              </Typography>
            )}
          </Paper>
        )}

        {wasAborted && (
          <Paper
            variant="outlined"
            sx={{
              mt: 1.5,
              px: 2,
              py: 1.5,
              borderRadius: '12px',
              borderColor: 'divider',
              bgcolor: 'background.paper',
            }}
          >
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={1.5}
              sx={{ alignItems: { md: 'center' }, justifyContent: 'space-between' }}
            >
              <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
                <GlassIconBadge size={34} borderRadius="10px" tone="amber">
                  <GlassWarningIcon size={18} />
                </GlassIconBadge>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'text.primary' }}>
                    {t('Previous flight session was aborted')}
                  </Typography>
                  {(latestSession?.endedAt || latestSession?.abortReason) && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                      {latestSession?.endedAt ? `${t('Ended')} ${formatDate(new Date(latestSession.endedAt))}` : ''}
                      {latestSession?.endedAt && latestSession?.abortReason ? ' · ' : ''}
                      {latestSession?.abortReason ? `“${latestSession.abortReason}”` : null}
                    </Typography>
                  )}
                  {abortedGuidance.description && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.4 }}>
                      {abortedGuidance.description}
                    </Typography>
                  )}
                </Box>
              </Stack>
              {canDispatch
                ? renderDispatchRecoveryActions('reschedule')
                : abortContinueAction && (
                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      onClick={() => {
                        if (abortContinueAction.scrollToContent) {
                          stageContentRef.current?.scrollIntoView?.({
                            behavior: 'smooth',
                            block: 'start',
                          });
                          return;
                        }
                        if (abortContinueAction.to) {
                          navigate(
                            `${getSectionPath('operations', 'inspections')}/${inspectionId}/${abortContinueAction.to}`,
                          );
                        }
                      }}
                      sx={{ ...subtleNeutralActionSx, flexShrink: 0 }}
                    >
                      {abortContinueAction.label}
                    </Button>
                  )}
            </Stack>
          </Paper>
        )}

        {isReviewerAdmin && isOverdue && (
          <Paper
            variant="outlined"
            sx={{
              mt: 1.5,
              px: 2,
              py: 1.35,
              borderRadius: '12px',
              borderColor: 'divider',
              bgcolor: 'background.paper',
            }}
          >
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={1.25}
              sx={{ alignItems: { md: 'center' }, justifyContent: 'space-between' }}
            >
              <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
                <GlassIconBadge size={34} borderRadius="10px" tone="amber">
                  <GlassScheduleIcon size={18} />
                </GlassIconBadge>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'text.primary' }}>
                  {t('Scheduled window passed without starting')}
                </Typography>
              </Stack>
              {renderDispatchRecoveryActions('reschedule')}
            </Stack>
          </Paper>
        )}

        {isReviewerAdmin && inspection?.status === 'IN_PROGRESS' && openSession && (
          <Alert severity="info" sx={{ mt: 1.5, borderRadius: '10px' }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              {t('Field session in progress')}
            </Typography>
            <Typography variant="body2" sx={{ mt: 0.25 }}>
              {openSession.startedAt
                ? `${t('Started at')}: ${formatDateTime(new Date(openSession.startedAt))}`
                : t('Session active on site')}
            </Typography>
          </Alert>
        )}

        {(isCustomer || isReviewerAdmin) && isPaymentOverdue && (
          <Alert
            severity="warning"
            sx={{ mt: 1.5, borderRadius: '10px', alignItems: 'center' }}
            action={
              (isCustomer && tabValue !== 'settlement') ||
              (isReviewerAdmin && tabValue !== 'payout') ? (
                <Button
                  color="inherit"
                  size="small"
                  onClick={() =>
                    navigate(
                      isCustomer
                        ? `/client/inspections/${inspectionId}/settlement`
                        : `/${reviewerPortal}/inspections/${inspectionId}/payout`,
                    )
                  }
                  sx={{ textTransform: 'none', fontWeight: 600, whiteSpace: 'nowrap' }}
                >
                  {isCustomer ? t('Settlement') : t('Payout')}
                </Button>
              ) : undefined
            }
          >
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              {t('Customer payment is overdue')}
            </Typography>
            {paymentStatusQuery?.data?.paymentDueAt && (
              <Typography variant="body2" sx={{ mt: 0.25 }}>
                {t('Pay by {date}').replace(
                  '{date}',
                  formatDateTime(new Date(paymentStatusQuery.data.paymentDueAt)),
                )}
              </Typography>
            )}
          </Alert>
        )}

        {visibleSteps.length > 1 && (
        <Paper
          component="nav"
          aria-label={t('Inspection workflow stages')}
          className="inspection-stage-rail"
          elevation={0}
          sx={{
            mt: 1.5,
            px: { xs: 1.5, sm: 2.5 },
            py: { xs: 1.5, sm: 2 },
            bgcolor: 'background.paper',
            borderRadius: '10px',
            border: '1px solid',
            borderColor: 'divider',
            boxShadow: 'none',
          }}
        >
          <Stack
            direction="row"
            sx={{ alignItems: 'flex-start', display: { xs: 'none', md: 'flex' } }}
          >
            {visibleSteps.map((step, idx) => {
              const state = readinessFor(step);
              const reason = blockedReason(step);
              const isCurrent = tabValue === step.value;
              const prevStep = idx > 0 ? visibleSteps[idx - 1] : undefined;
              const prevCompleted = prevStep ? readinessFor(prevStep) === 'complete' : false;
              const isCompleted = state === 'complete';
              const completeGreen = '#176B52';
              const activePrimary = 'primary.main';

              return (
                <ButtonBase
                  key={step.value}
                  component={NavLink}
                  to={step.to}
                  aria-current={isCurrent ? 'step' : undefined}
                  aria-disabled={state === 'blocked' ? true : undefined}
                  aria-label={`${t(step.title)}: ${t(STEP_STATE_COPY[state])}${reason ? `. ${reason}` : ''}`}
                  title={reason ?? `${t(step.title)} · ${t(step.sublabel)}`}
                  className={`trace-stage-link${isCurrent ? ' is-active' : ''}${isCompleted ? ' is-complete' : ''}${state === 'blocked' ? ' is-blocked' : ''}`}
                  sx={{
                    flex: 1,
                    minWidth: 0,
                    py: 1,
                    px: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'flex-start',
                    textAlign: 'center',
                    borderRadius: '10px',
                    transition: 'color 160ms ease',
                    bgcolor: 'transparent',
                    '&:hover .trace-stage-title': {
                      color: 'text.primary',
                    },
                    '&:focus-visible': {
                      outline: '2px solid',
                      outlineColor: 'primary.main',
                      outlineOffset: -2,
                    },
                  }}
                >
                  {/* Connector and step number */}
                  <Box
                    sx={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                    }}
                  >
                    <Box
                      aria-hidden="true"
                      sx={{
                        flex: 1,
                        height: 2.5,
                        bgcolor:
                          idx === 0
                            ? 'transparent'
                            : prevCompleted
                              ? completeGreen
                              : 'divider',
                        transition: 'background-color 220ms ease',
                      }}
                    />
                    <Box
                      aria-hidden="true"
                      sx={{
                        width: 32,
                        height: 32,
                        flex: '0 0 auto',
                        display: 'grid',
                        placeItems: 'center',
                        borderRadius: '50%',
                        border: '2px solid',
                        borderColor: isCompleted
                          ? completeGreen
                          : isCurrent
                            ? activePrimary
                            : state === 'ready'
                              ? 'text.secondary'
                              : 'divider',
                        bgcolor: isCompleted
                          ? completeGreen
                          : isCurrent
                            ? activePrimary
                            : 'background.paper',
                        color:
                          isCompleted ? '#ffffff' : isCurrent ? 'primary.contrastText' : 'text.primary',
                        boxShadow: 'none',
                        fontSize: '0.875rem',
                        fontWeight: 700,
                        transition: 'all 180ms ease',
                      }}
                    >
                      {idx + 1}
                    </Box>
                    <Box
                      aria-hidden="true"
                      sx={{
                        flex: 1,
                        height: 2.5,
                        bgcolor:
                          idx === visibleSteps.length - 1
                            ? 'transparent'
                            : isCompleted
                              ? completeGreen
                              : 'divider',
                        transition: 'background-color 220ms ease',
                      }}
                    />
                  </Box>

                  {/* Step Title */}
                  <Box sx={{ mt: 1.1, px: 0.75, minWidth: 0, width: '100%' }}>
                    <Typography
                      component="span"
                      className="trace-stage-title"
                      sx={{
                        display: 'block',
                        color: isCurrent || isCompleted ? 'text.primary' : 'text.secondary',
                        fontSize: '0.875rem',
                        fontWeight: isCurrent ? 700 : isCompleted ? 600 : 500,
                        lineHeight: 1.25,
                        overflowWrap: 'anywhere',
                      }}
                    >
                      {t(step.title)}
                    </Typography>
                    {isReviewerAdmin &&
                      step.value === 'settlement' &&
                      hasPublishedVersion &&
                      !isPaymentSettled && (
                        <Typography
                          component="span"
                          sx={{
                            display: 'block',
                            mt: 0.25,
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            color: 'primary.main',
                            lineHeight: 1.2,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {isCustomerAccepted ? t('Awaiting payment') : t('Awaiting customer')}
                        </Typography>
                      )}
                  </Box>
                </ButtonBase>
              );
            })}
          </Stack>

          {currentStep && (
            <Box sx={{ display: { xs: 'block', md: 'none' } }}>
              <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.25 }}>
                <Typography sx={{ fontWeight: 700, color: 'text.primary' }}>{t(currentStep.title)}</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {t(STEP_STATE_COPY[currentStepState])}
                </Typography>
              </Stack>
              <Stack direction="row" sx={{ alignItems: 'center' }}>
                {visibleSteps.map((step, idx) => {
                  const state = readinessFor(step);
                  const isCurrent = tabValue === step.value;
                  const isCompleted = state === 'complete';
                  const completeGreen = '#176B52';
                  const activePrimary = 'primary.main';
                  return (
                    <Box
                      key={step.value}
                      sx={{ display: 'flex', alignItems: 'center', flex: idx < visibleSteps.length - 1 ? 1 : '0 0 auto' }}
                    >
                      <ButtonBase
                        component={NavLink}
                        to={step.to}
                        aria-current={isCurrent ? 'step' : undefined}
                        aria-disabled={state === 'blocked' ? true : undefined}
                        aria-label={`${t(step.label)}: ${t(STEP_STATE_COPY[state])}`}
                        title={`${t(step.title)} · ${t(STEP_STATE_COPY[state])}`}
                        sx={{
                          width: 44,
                          height: 44,
                          minWidth: 44,
                          minHeight: 44,
                          borderRadius: '50%',
                          border: '2px solid',
                          borderColor: isCompleted
                            ? completeGreen
                            : isCurrent
                              ? activePrimary
                              : 'divider',
                          bgcolor: isCompleted ? completeGreen : isCurrent ? activePrimary : 'background.paper',
                          color: isCompleted ? '#ffffff' : isCurrent ? 'primary.contrastText' : 'text.primary',
                          boxShadow: isCurrent ? '0 0 0 3px rgba(55, 88, 249, 0.2)' : 'none',
                          fontWeight: 700,
                          fontSize: '0.875rem',
                        }}
                      >
                        {idx + 1}
                      </ButtonBase>
                      {idx < visibleSteps.length - 1 && (
                        <Box
                          aria-hidden="true"
                          sx={{
                            flex: 1,
                            height: 2,
                            bgcolor: isCompleted ? completeGreen : 'divider',
                          }}
                        />
                      )}
                    </Box>
                  );
                })}
              </Stack>
            </Box>
          )}

        </Paper>
        )}
        </>
        )}
      </Box>

      {isWorkspaceUnavailable ? (
        <Paper
          variant="outlined"
          sx={{
            mt: { xs: 2, md: 2.5 },
            p: { xs: 2.5, sm: 3.5 },
            borderRadius: '12px',
            bgcolor: 'background.paper',
          }}
        >
          {workspaceAccessStatus === 403 || workspaceAccessStatus === 404 ? (
            <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                <GlassIconBadge size={40} borderRadius="12px" tone="amber">
                  <GlassWarningIcon size={20} />
                </GlassIconBadge>
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'text.primary' }}>
                    {t('Inspection is no longer available')}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                    {isInspectorRole
                      ? t('This inspection may have been reassigned to another Inspector or you no longer have access.')
                      : t('This inspection could not be found or you do not have access to view it.')}
                  </Typography>
                </Box>
              </Stack>
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
                <Button
                  variant="contained"
                  size="small"
                  onClick={() =>
                    navigate(
                      getSectionPath(
                        isCustomer ? 'client' : isReviewerAdmin ? reviewerPortal : 'operations',
                        'inspections',
                      ),
                    )
                  }
                  sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px', boxShadow: 'none' }}
                >
                  {t('Back to inspections')}
                </Button>
                {isInspectorRole && (
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={() =>
                      navigate(`${getSectionPath('operations', 'inspections')}?view=assignments`)
                    }
                    sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
                  >
                    {t('View assignments')}
                  </Button>
                )}
              </Stack>
            </Stack>
          ) : (
            <Alert
              severity="error"
              action={
                <Button color="inherit" size="small" onClick={() => void inspectionQuery.refetch()}>
                  {t('Try again')}
                </Button>
              }
              sx={{ alignItems: 'center', borderRadius: '10px' }}
            >
              {t('We could not load this information. Please try again.')}
            </Alert>
          )}
        </Paper>
      ) : (
      <Box ref={stageContentRef} className="trace-stage-content" sx={{ mt: { xs: 2, md: 2.5 } }}>
        {isExecutionLockedByAssignment ? (
          <Paper
            variant="outlined"
            sx={{ p: { xs: 2.5, sm: 3.5 }, borderRadius: '12px', textAlign: 'center' }}
          >
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              {isPendingAcceptance
                ? t('Accept assignment to begin')
                : t('Mission declined')}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
              {isPendingAcceptance
                ? t('Confirm or decline this assignment to proceed.')
                : t('Awaiting manager reassignment.')}
            </Typography>
            {isPendingAcceptance && (
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1.5}
                sx={{ justifyContent: 'center', mt: 2.5 }}
              >
                <Button
                  variant="outlined"
                  color="warning"
                  onClick={() => {
                    setDeclineReason('');
                    setDeclineOpen(true);
                  }}
                  sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px', minHeight: { xs: 44, sm: 38 } }}
                >
                  {t('Decline mission')}
                </Button>
                <LoadingButton
                  variant="contained"
                  color="primary"
                  loading={acceptMutation.isPending}
                  onClick={() => acceptMutation.mutate(undefined)}
                  sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px', boxShadow: 'none', minHeight: { xs: 44, sm: 38 } }}
                >
                  {t('Accept mission')}
                </LoadingButton>
              </Stack>
            )}
          </Paper>
        ) : (
          <Outlet context={{ onReportDirtyChange: setReportDirty }} />
        )}
      </Box>
      )}

      <Dialog open={declineOpen} onClose={() => setDeclineOpen(false)} maxWidth="xs" fullWidth>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!declineReason.trim()) return;
            declineMutation.mutate(declineReason.trim(), {
              onSuccess: () => {
                setDeclineOpen(false);
              },
            });
          }}
        >
          <DialogTitle sx={{ fontWeight: 700 }}>{t('Decline assigned mission?')}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 1 }}>
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                <Chip
                  size="small"
                  variant="outlined"
                  color="warning"
                  clickable
                  label={t('Unable to obtain restricted-airspace flight permit')}
                  onClick={() =>
                    setDeclineReason(t('Unable to obtain restricted-airspace flight permit'))
                  }
                />
              </Stack>
              <TextField
                label={t('Decline reason')}
                multiline
                minRows={3}
                required
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                helperText={t('Explain why you cannot perform this inspection so the Manager can reassign it.')}
              />
              <MutationProblemAlert
                error={declineMutation.error}
                isError={declineMutation.isError}
                fallbackMessage={t('Could not decline inspection.')}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setDeclineOpen(false)}>{t('Back')}</Button>
            <LoadingButton
              type="submit"
              variant="contained"
              color="warning"
              loading={declineMutation.isPending}
              disabled={!declineReason.trim()}
            >
              {t('Confirm decline')}
            </LoadingButton>
          </DialogActions>
        </form>
      </Dialog>

      {canDispatch && (
        <>
          <RescheduleFlightWindowDialog
            open={rescheduleOpen}
            initialMode={rescheduleInitialMode}
            inspection={inspection}
            onClose={() => setRescheduleOpen(false)}
          />

          <Dialog open={cancelOpen} onClose={() => setCancelOpen(false)} maxWidth="xs" fullWidth>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                cancelMutation.mutate(
                  { reason: cancelReason.trim() },
                  { onSuccess: () => setCancelOpen(false) },
                );
              }}
            >
              <DialogTitle sx={{ fontWeight: 700 }}>{t('Cancel this inspection?')}</DialogTitle>
              <DialogContent>
                <Stack spacing={2} sx={{ mt: 1 }}>
                  <TextField
                    label={t('Cancellation reason')}
                    multiline
                    minRows={3}
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    helperText={t('Enter the reason for cancelling this scheduled mission.')}
                  />
                  <MutationProblemAlert
                    error={cancelMutation.error}
                    isError={cancelMutation.isError}
                    fallbackMessage={t('Could not cancel inspection.')}
                  />
                </Stack>
              </DialogContent>
              <DialogActions sx={{ px: 3, pb: 2 }}>
                <Button onClick={() => setCancelOpen(false)}>{t('Back')}</Button>
                <LoadingButton
                  type="submit"
                  variant="contained"
                  color="error"
                  loading={cancelMutation.isPending}
                >
                  {t('Confirm cancellation')}
                </LoadingButton>
              </DialogActions>
            </form>
          </Dialog>

          <Dialog open={forceAbortOpen} onClose={() => setForceAbortOpen(false)} maxWidth="xs" fullWidth>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!openSession?.id || !forceAbortReason.trim()) return;
                forceAbortMutation.mutate(
                  { sessionId: openSession.id, reason: forceAbortReason.trim() },
                  { onSuccess: () => setForceAbortOpen(false) },
                );
              }}
            >
              <DialogTitle sx={{ fontWeight: 700 }}>{t('Force-abort active session?')}</DialogTitle>
              <DialogContent>
                <Stack spacing={2} sx={{ mt: 1 }}>
                  <TextField
                    label={t('Force-abort reason')}
                    multiline
                    minRows={3}
                    required
                    value={forceAbortReason}
                    onChange={(e) => setForceAbortReason(e.target.value)}
                  />
                  <MutationProblemAlert
                    error={forceAbortMutation.error}
                    isError={forceAbortMutation.isError}
                    fallbackMessage={t('Could not force-abort field session.')}
                  />
                </Stack>
              </DialogContent>
              <DialogActions sx={{ px: 3, pb: 2 }}>
                <Button onClick={() => setForceAbortOpen(false)}>{t('Back')}</Button>
                <LoadingButton
                  type="submit"
                  variant="contained"
                  color="error"
                  loading={forceAbortMutation.isPending}
                  disabled={!forceAbortReason.trim()}
                >
                  {t('Confirm force-abort')}
                </LoadingButton>
              </DialogActions>
            </form>
          </Dialog>
        </>
      )}

      <Dialog
        open={blocker.state === 'blocked'}
        onClose={() => {
          if (blocker.state === 'blocked') blocker.reset();
        }}
        aria-labelledby="unsaved-report-title"
        aria-describedby="unsaved-report-description"
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle id="unsaved-report-title">{t('Unsaved report changes')}</DialogTitle>
        <DialogContent id="unsaved-report-description">
          <Typography variant="body2" color="text.secondary">
            {t('You have unsaved report changes. Review or discard them before leaving.')}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => {
            if (blocker.state === 'blocked') blocker.reset();
          }}>{t('Stay here')}</Button>
          <Button color="error" onClick={() => {
            setReportDirty(false);
            if (blocker.state === 'blocked') blocker.proceed();
          }}>{t('Discard edits')}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

