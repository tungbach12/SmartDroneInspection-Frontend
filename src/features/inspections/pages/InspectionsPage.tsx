import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { TaskAltOutlined } from '@mui/icons-material';
import Add from '@mui/icons-material/Add';
import {
  getSectionPath,
  PORTAL_IDS,
  type PortalId,
} from '@/app/permissions/accessPolicy';
import { useAuthStore } from '@/features/auth/store/authStore';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PageHeader } from '@/shared/ui/PageHeader';
import { QueryState } from '@/shared/ui/QueryState';
import { normalizeSearchText } from '../utils/normalizeSearchText';
import { InspectionListTable } from '../components/InspectionListTable';
import { CreateInspectionDialog } from '../components/CreateInspectionDialog';
import type { InspectionListItem, InspectionSortOrder } from '../api/inspectionApi';
import { CustomerInspectionsPage } from './CustomerInspectionsPage';
import {
  resolveInitialStepForRow,
  type InspectionRoleView,
} from '../utils/workflowStepResolver';
import { AssignmentsLedger } from '../components/AssignmentsLedger';
import { InspectorScheduleCalendar } from '../components/InspectorScheduleCalendar';
import { InspectionWorkDetailDialog } from '../components/InspectionWorkDetailDialog';
import {
  useAcceptInspection,
  useDeclineInspection,
  useInspections,
  useInspectionsWithReports,
} from '../hooks/useInspections';
import { useInspectionRealtime } from '../hooks/useInspectionRealtime';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { MutationProblemAlert } from '@/shared/ui/MutationProblemAlert';

type InspectionsView = 'all' | 'reports' | 'calendar' | 'assignments';

const EMPTY_ITEMS: never[] = [];

const VALID_STATUS_FILTERS = new Set([
  'ALL',
  'NEEDS_ACTION',
  'OVERDUE',
  'REASSIGNMENT_REQUIRED',
  'PENDING_ACCEPTANCE',
  'SESSION_ABORTED',
  'SCHEDULED',
  'IN_PROGRESS',
  'FIELD_COMPLETED',
  'UNDER_REVIEW',
  'COMPLETED',
  'CANCELLED',
]);

function isOverdueRow(item: InspectionListItem): boolean {
  return (
    item.status === 'SCHEDULED' &&
    !item.reassignmentRequired &&
    item.latestSessionStatus !== 'ABORTED' &&
    Boolean(item.overdue || item.overdueNotifiedAt)
  );
}

function isDeclinedRow(item: InspectionListItem): boolean {
  return (
    Boolean(item.reassignmentRequired) ||
    ((item.status === 'SCHEDULED' || item.status === 'FIELD_COMPLETED') &&
      item.assignmentStatus === 'DECLINED')
  );
}

function isAbortedRow(item: InspectionListItem): boolean {
  return (
    (item.status === 'SCHEDULED' || item.status === 'FIELD_COMPLETED') &&
    item.latestSessionStatus === 'ABORTED'
  );
}

function isSubmittedReviewRow(item: InspectionListItem): boolean {
  return (
    item.status !== 'CANCELLED' &&
    (item.status === 'UNDER_REVIEW' ||
      item.pendingAction === 'REPORT_REVIEW' ||
      item.reportStatus === 'SUBMITTED')
  );
}

function isNeedsActionRow(item: InspectionListItem, roleView: InspectionRoleView): boolean {
  if (item.status === 'CANCELLED') {
    return false;
  }
  if (roleView === 'manager') {
    const payout = (item.payoutStatus ?? '').toUpperCase();
    const payoutDue =
      item.reportStatus === 'APPROVED' ||
      ((item.reportStatus === 'PUBLISHED' || item.status === 'COMPLETED') &&
        item.paymentStatus === 'PAID' &&
        Boolean(payout) &&
        payout !== 'PAID' &&
        payout !== 'SETTLED');
    return (
      isOverdueRow(item) ||
      isDeclinedRow(item) ||
      isAbortedRow(item) ||
      isSubmittedReviewRow(item) ||
      payoutDue
    );
  }
  if (roleView === 'inspector') {
    const pendingAcceptance =
      (item.status === 'SCHEDULED' || item.status === 'FIELD_COMPLETED') &&
      item.assignmentStatus === 'PENDING_ACCEPTANCE';
    const returned = item.status !== 'COMPLETED' && item.reportStatus === 'RETURNED';
    const awaitingSubmission =
      item.status === 'FIELD_COMPLETED' && !isDeclinedRow(item) && !isSubmittedReviewRow(item);
    return (
      isOverdueRow(item) ||
      isAbortedRow(item) ||
      pendingAcceptance ||
      returned ||
      awaitingSubmission
    );
  }
  if (roleView === 'customer') {
    return (
      item.reportStatus === 'PUBLISHED' &&
      ((!item.reportAccepted && item.paymentStatus !== 'PAID') ||
        item.paymentStatus === 'PAYMENT_DUE')
    );
  }
  return (
    isOverdueRow(item) ||
    isDeclinedRow(item) ||
    isAbortedRow(item) ||
    isSubmittedReviewRow(item)
  );
}

/**
 * The scoped inspection collection — the discovery path Report 3 §3.5.1 requires. Selecting a row
 * opens that inspection's own route, where the MF3 workflow lives; the list holds no decisions of
 * its own, so a deep link and a row click reach the same workflow.
 *
 * The report queue is the `?view=reports` filtered view of this list: it shows only rows whose
 * report summary already carries a status or version number.
 */
export default function InspectionsPage() {
  const { t } = useLocale();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const portal = (location.pathname.split('/').filter(Boolean)[0] ??
    PORTAL_IDS[0]) as PortalId;
  const roles = useAuthStore((state) => state.roles);
  const isOrganizationAdmin = roles.includes('CUSTOMER');
  const isPlatformManager = roles.includes('ADMIN') || roles.includes('MANAGER');
  const isReviewer = isOrganizationAdmin || isPlatformManager;
  const canBrowse =
    roles.includes('INSPECTOR') ||
    roles.includes('CUSTOMER') ||
    roles.includes('MANAGER') ||
    roles.includes('ADMIN');
  const isOrgAdmin = roles.includes('CUSTOMER');
  const [createInspectionOpen, setCreateInspectionOpen] = useState(false);
  const [selectedWorkDetailId, setSelectedWorkDetailId] = useState<string | null>(null);
  const [declineTargetId, setDeclineTargetId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState('');
  const rawStatusParam = (searchParams.get('status') ?? '').trim().toUpperCase();
  const [statusFilter, setStatusFilter] = useState<string>(
    VALID_STATUS_FILTERS.has(rawStatusParam) ? rawStatusParam : 'ALL',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<InspectionSortOrder>('CREATED_DESC');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const acceptInspection = useAcceptInspection(null);
  const declineInspection = useDeclineInspection(declineTargetId);
  const rawViewParam = searchParams.get('view');
  const view: InspectionsView =
    rawViewParam === 'reports'
      ? 'reports'
      : rawViewParam === 'calendar'
        ? 'calendar'
        : rawViewParam === 'assignments' || rawViewParam === 'pending'
          ? 'assignments'
          : 'all';
  const initialAssignmentFilter = rawViewParam === 'pending' ? 'PENDING' : 'ALL';

  const sortParam = sortOrder !== 'CREATED_DESC' ? { sort: sortOrder } : {};
  const listFilters = useMemo(
    () => ({
      page,
      pageSize,
      ...(view === 'all' && statusFilter !== 'ALL' ? { status: statusFilter } : {}),
      ...sortParam,
    }),
    [page, pageSize, view, statusFilter, sortOrder],
  );
  const allInspections = useInspections(
    view === 'assignments' ? { page: 1, pageSize: 100 } : listFilters,
    view === 'all' || view === 'assignments',
  );
  const normalizedSearch = normalizeSearchText(searchQuery);
  const searchingReports = view === 'reports' && Boolean(normalizedSearch);
  const reportInspections = useInspectionsWithReports(
    searchingReports ? { page: 1, pageSize: 100, ...sortParam } : listFilters,
    view === 'reports',
    searchingReports,
  );
  useInspectionRealtime?.({
    managerFeed: isPlatformManager,
    enabled: canBrowse && !isOrganizationAdmin,
  });
  const inspections = view === 'reports' ? reportInspections : allInspections;

  const roleView: InspectionRoleView =
    portal === 'admin'
      ? 'admin'
      : portal === 'manager'
        ? 'manager'
        : portal === 'client'
          ? 'customer'
          : 'inspector';

  const openInspection = (
    inspectionId: string,
    dispatchAction?: 'reschedule' | 'reassign' | 'cancel' | 'forceAbort',
  ) => {
    const row = visibleItems.find((item) => item.id === inspectionId);
    const target = resolveInitialStepForRow(row, roleView, {
      isReportsQueue: view === 'reports',
    });
    navigate(`${getSectionPath(portal, 'inspections')}/${inspectionId}/${target}`, {
      state: { autoResumeStep: true, ...(dispatchAction ? { dispatchAction } : {}) },
    });
  };

  const getActionLabel = (row: InspectionListItem): string | undefined => {
    if (view === 'reports' && isReviewer) {
      if (row.pendingAction === 'REPORT_REVIEW') return t('Review submission');
      if (row.reportStatus === 'RETURNED') return t('Read returned report');
      return t('Open report');
    }
    if (portal === 'client') {
      return row.reportStatus === 'PUBLISHED' ? t('View report') : t('Track progress');
    }
    return undefined;
  };

  // Metrics calculation
  const visibleItems = inspections.data?.items ?? EMPTY_ITEMS;
  const items = visibleItems;
  const displayedItems = useMemo(() => {
    let result = visibleItems;
    if (statusFilter !== 'ALL') {
      if (statusFilter === 'NEEDS_ACTION') {
        result = result.filter((item) => isNeedsActionRow(item, roleView));
      } else if (statusFilter === 'OVERDUE') {
        result = result.filter(isOverdueRow);
      } else if (statusFilter === 'REASSIGNMENT_REQUIRED') {
        result = result.filter(isDeclinedRow);
      } else if (statusFilter === 'PENDING_ACCEPTANCE') {
        result = result.filter(
          (item) =>
            (item.status === 'SCHEDULED' || item.status === 'FIELD_COMPLETED') &&
            item.assignmentStatus === 'PENDING_ACCEPTANCE',
        );
      } else if (statusFilter === 'SESSION_ABORTED') {
        result = result.filter(isAbortedRow);
      } else if (statusFilter === 'UNDER_REVIEW') {
        result = result.filter(
          (item) => item.status === 'UNDER_REVIEW' || item.pendingAction === 'REPORT_REVIEW' || item.reportStatus === 'SUBMITTED',
        );
      } else {
        result = result.filter((item) => item.status === statusFilter);
      }
    }
    if (normalizedSearch) {
      result = result.filter((item) => [
        item.assetName,
        item.assetCode,
        item.assetLocation,
        item.objective,
        item.ownerCustomerName,
        item.inspectorName,
        item.droneModel,
        item.droneSerialNumber,
      ].some((value) => value && normalizeSearchText(value).includes(normalizedSearch)));
    }
    return result;
  }, [visibleItems, statusFilter, normalizedSearch]);
  const resultCount = searchingReports ? displayedItems.length : (inspections.data?.totalCount ?? 0);
  const resultPages = searchingReports ? Math.ceil(resultCount / pageSize) : (inspections.data?.totalPages ?? 0);
  const resultPage = searchingReports ? Math.min(page, Math.max(1, resultPages)) : page;
  const pageRows = searchingReports
    ? displayedItems.slice((resultPage - 1) * pageSize, resultPage * pageSize)
    : displayedItems;

  // The administrator's queue is the decisions, not the records. The server names the phase on
  // each row, so the counts below are read rather than inferred from a status.
  const reportDueCount = items.filter((item) => item.pendingAction === 'REPORT_REVIEW').length;
  const pendingAssignmentItems = useMemo(
    () =>
      items.filter(
        (item) =>
          item.status === 'SCHEDULED' &&
          !item.reassignmentRequired &&
          item.assignmentStatus === 'PENDING_ACCEPTANCE',
      ),
    [items],
  );

  const newInspectionButton = isOrgAdmin ? (
    <Button
      variant="contained"
      startIcon={<Add />}
      onClick={() => setCreateInspectionOpen(true)}
      sx={{
        borderRadius: '10px',
        px: 2.5,
        py: 1,
        bgcolor: 'primary.main',
        fontSize: '0.875rem',
        fontWeight: 600,
        textTransform: 'none',
        boxShadow: 'none',
        '&:hover': { bgcolor: 'primary.dark', boxShadow: '0 1px 2px rgba(16,24,40,0.05)' },
      }}
    >
      {t('New inspection')}
    </Button>
  ) : undefined;

  if (portal === 'client' && isOrganizationAdmin && view === 'all') {
    return <CustomerInspectionsPage />;
  }

  return (
    <Box className="workspace-page workspace-page--inspections">
      {view === 'calendar' ? (
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            mb: 2.5,
          }}
        >
          <Typography
            component="h1"
            sx={{
              fontSize: '1.625rem',
              lineHeight: '2rem',
              fontWeight: 600,
              color: 'text.primary',
            }}
          >
            {t('Calendar')}
          </Typography>
          <Box component="nav" aria-label="Breadcrumb">
            <Box
              component="ol"
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                listStyle: 'none',
                m: 0,
                p: 0,
                fontSize: '0.875rem',
                fontWeight: 500,
              }}
            >
              <Box component="li" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Box
                  component={Link}
                  to={`/${portal}/dashboard`}
                  sx={{
                    color: '#71717A',
                    textDecoration: 'none',
                    '&:hover': { color: 'primary.main' },
                  }}
                >
                  {t('Dashboard')}
                </Box>
                <Box
                  component="svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  sx={{ color: '#71717A', flexShrink: 0 }}
                >
                  <path
                    d="M9.62 18.25L15.87 12L9.62 5.75"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Box>
              </Box>
              <Box component="li" sx={{ color: 'text.primary' }}>
                {t('Calendar')}
              </Box>
            </Box>
          </Box>
        </Box>
      ) : (
        <PageHeader
          title={
            view === 'assignments'
              ? t('Assignments')
              : view === 'reports'
                ? isOrganizationAdmin
                  ? t('Report review queue')
                  : t('Reports')
                : isOrganizationAdmin
                  ? t('Organization inspections')
                  : t('Inspections')
          }
          {...(portal === 'admin' && view === 'reports'
            ? {
                subtitle: t(
                  'Inspection reports submitted for review and published across the platform.',
                ),
              }
            : {})}
          breadcrumbs={[
            { label: t('Dashboard'), to: getSectionPath(portal, 'dashboard') },
            {
              label:
                view === 'assignments'
                  ? t('Assignments')
                  : view === 'reports'
                    ? isOrganizationAdmin
                      ? t('Report review queue')
                      : t('Reports')
                    : t('Inspections'),
            },
          ]}
        />
      )}

      {!canBrowse ? (
        <Alert severity="info">
          The inspection list is available to Inspectors, customers, managers, and administrators.
        </Alert>
      ) : (
        <Stack spacing={2.5}>
          {isOrganizationAdmin && view === 'reports' && (
            <Alert severity="info">
              The administrator's decision is report-level: approve or return the submitted report
              with a reason. Evidence and Inspector findings are read inside the report document.
            </Alert>
          )}
          {portal === 'operations' && view === 'all' && pendingAssignmentItems.length > 0 && (
            <Alert severity="warning" sx={{ borderRadius: '10px', '& .MuiAlert-message': { width: '100%' } }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1.25}
                sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
              >
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {pendingAssignmentItems.length} {t(pendingAssignmentItems.length === 1 ? 'pending assignment' : 'pending assignments')}
                </Typography>
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  onClick={() => navigate('/operations/inspections?view=pending')}
                  sx={{ fontWeight: 700, textTransform: 'none', borderRadius: '8px', alignSelf: { xs: 'flex-start', sm: 'center' }, minHeight: 36 }}
                >
                  {t('Review')}
                </Button>
              </Stack>
            </Alert>
          )}
          {isOrganizationAdmin && view !== 'calendar' && view !== 'assignments' && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              <Paper variant="outlined" role="group" aria-label={`Report reviews due on this page: ${reportDueCount}`} sx={{ flex: 1, p: 1.75, display: 'flex', gap: 1.25, alignItems: 'center' }}>
                <TaskAltOutlined color={reportDueCount ? 'warning' : 'disabled'} />
                <Box><Typography variant="caption" color="text.secondary">{t('Report review · this page')}</Typography><Typography variant="h6">{reportDueCount}</Typography></Box>
              </Paper>

            </Stack>
          )}
          {view === 'calendar' ? (
            <InspectorScheduleCalendar onSelectInspection={(id) => setSelectedWorkDetailId(id)} />
          ) : view === 'assignments' ? (
            <QueryState
              isLoading={inspections.isLoading}
              error={inspections.error}
              isEmpty={items.length === 0}
              onRetry={() => void inspections.refetch()}
              loadingLabel={t('Loading assignments…')}
              empty={
                <EmptyState
                  title={t('No assignments')}
                  description={t('New assignments will appear here.')}
                />
              }
            >
              <AssignmentsLedger
                key={initialAssignmentFilter}
                rows={items}
                initialFilter={initialAssignmentFilter}
                acceptingId={acceptInspection.isPending ? (acceptInspection.variables ?? null) : null}
                onAccept={(id) => acceptInspection.mutate(id)}
                onDecline={(id) => {
                  setDeclineReason('');
                  setDeclineTargetId(id);
                }}
                onOverview={(id) => setSelectedWorkDetailId(id)}
                onOpen={openInspection}
              />
            </QueryState>
          ) : (
            <InspectionListTable
              title={
                isOrganizationAdmin
                  ? view === 'reports'
                    ? 'Reports requiring organization action'
                    : 'Organization inspections'
                  : 'Inspection records'
              }
              rows={pageRows}
              page={resultPage}
              pageSize={pageSize}
              totalCount={resultCount}
              totalPages={resultPages}
              onPageChange={setPage}
              onPageSizeChange={(next) => {
                setPageSize(next);
                setPage(1);
              }}
              onOpen={openInspection}
              onOverview={(id) => setSelectedWorkDetailId(id)}
              onAccept={(id) => acceptInspection.mutate(id)}
              onDecline={(id) => {
                setDeclineReason('');
                setDeclineTargetId(id);
              }}
              canDispatch={portal === 'manager' && roles.includes('MANAGER')}
              onReschedule={(id) => openInspection(id, 'reschedule')}
              onCancelInspection={(id) => openInspection(id, 'cancel')}
              onForceAbort={(id) => openInspection(id, 'forceAbort')}
              acceptingId={acceptInspection.isPending ? (acceptInspection.variables ?? null) : null}
              getActionLabel={getActionLabel}
              showReportColumn={view === 'reports'}
              reviewerMode={view === 'reports'}
              roleView={roleView}
              searchQuery={searchQuery}
              onSearchChange={(next) => {
                setSearchQuery(next);
                setPage(1);
              }}
              searchPlaceholder={t('Search asset, customer, inspector, drone…')}
              statusFilter={statusFilter}
              onStatusFilterChange={(next) => {
                setStatusFilter(next);
                setPage(1);
              }}
              sortOrder={sortOrder}
              onSortOrderChange={(next) => {
                setSortOrder(next as InspectionSortOrder);
                setPage(1);
              }}
              sortOptions={[
                { value: 'CREATED_DESC', label: t('Newest created (default)') },
                { value: 'PRIORITY', label: t('Priority') },
                { value: 'SCHEDULE_DESC', label: t('Latest schedule') },
                { value: 'SCHEDULE_ASC', label: t('Upcoming first') },
                { value: 'AMOUNT_DESC', label: t('Highest value') },
              ]}
              {...(isPlatformManager && view === 'all'
                ? {
                    statusOptions: [
                      { value: 'ALL', label: t('All statuses') },
                      { value: 'NEEDS_ACTION', label: t('Needs action') },
                      { value: 'OVERDUE', label: t('Overdue') },
                      { value: 'REASSIGNMENT_REQUIRED', label: t('Reassignment required') },
                      { value: 'PENDING_ACCEPTANCE', label: t('Pending acceptance') },
                      { value: 'SESSION_ABORTED', label: t('Session aborted') },
                      { value: 'SCHEDULED', label: t('Scheduled') },
                      { value: 'IN_PROGRESS', label: t('In Progress') },
                      { value: 'FIELD_COMPLETED', label: t('Field Completed') },
                      { value: 'UNDER_REVIEW', label: t('Under Review') },
                      { value: 'COMPLETED', label: t('Completed') },
                      { value: 'CANCELLED', label: t('Cancelled') },
                    ],
                  }
                : portal === 'operations' && view === 'all'
                  ? {
                      statusOptions: [
                        { value: 'ALL', label: t('All statuses') },
                        { value: 'NEEDS_ACTION', label: t('Needs action') },
                        { value: 'OVERDUE', label: t('Overdue') },
                        { value: 'PENDING_ACCEPTANCE', label: t('Pending acceptance') },
                        { value: 'REASSIGNMENT_REQUIRED', label: t('Declined') },
                        { value: 'SESSION_ABORTED', label: t('Session aborted') },
                        { value: 'SCHEDULED', label: t('Scheduled') },
                        { value: 'IN_PROGRESS', label: t('In Progress') },
                        { value: 'FIELD_COMPLETED', label: t('Field Completed') },
                        { value: 'UNDER_REVIEW', label: t('Under Review') },
                        { value: 'COMPLETED', label: t('Completed') },
                        { value: 'CANCELLED', label: t('Cancelled') },
                      ],
                    }
                  : {})}
              resultsFallback={
                (inspections.isLoading || inspections.error || displayedItems.length === 0) && (
                  <QueryState
                    isLoading={inspections.isLoading}
                    error={inspections.error}
                    isEmpty={displayedItems.length === 0}
                    onRetry={() => void inspections.refetch()}
                    loadingLabel={t('Loading inspections…')}
                    empty={
                      <EmptyState
                        title={t(view === 'reports' ? 'No reports available' : 'No inspections available')}
                        description={
                          statusFilter !== 'ALL' || searchQuery.trim()
                            ? t(view === 'reports' ? 'No reports match your current filter criteria.' : 'No inspection missions match your current filter criteria.')
                            : t(view === 'reports' ? 'Inspection reports will appear here.' : 'Inspections you can see will appear here.')
                        }
                        action={
                          statusFilter !== 'ALL' || searchQuery.trim() || sortOrder !== 'CREATED_DESC' ? (
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={() => {
                                setStatusFilter('ALL');
                                setSearchQuery('');
                                setSortOrder('CREATED_DESC');
                                setPage(1);
                              }}
                              sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                            >
                              {t('Clear filters')}
                            </Button>
                          ) : undefined
                        }
                      />
                    }
                  >
                    {null}
                  </QueryState>
                )
              }
              actions={newInspectionButton}
            />
          )}
        </Stack>
      )}

      <CreateInspectionDialog
        open={createInspectionOpen}
        onClose={() => setCreateInspectionOpen(false)}
        onSuccess={(id) => openInspection(id)}
      />

      <InspectionWorkDetailDialog
        open={Boolean(selectedWorkDetailId)}
        inspectionId={selectedWorkDetailId}
        onClose={() => setSelectedWorkDetailId(null)}
      />

      <Dialog
        open={Boolean(declineTargetId)}
        onClose={() => setDeclineTargetId(null)}
        maxWidth="xs"
        fullWidth
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!declineTargetId || !declineReason.trim()) return;
            declineInspection.mutate(declineReason.trim(), {
              onSuccess: () => {
                setDeclineTargetId(null);
                setDeclineReason('');
              },
            });
          }}
        >
          <DialogTitle sx={{ fontWeight: 700 }}>{t('Decline assigned mission?')}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 1 }}>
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
                error={declineInspection.error}
                isError={declineInspection.isError}
                fallbackMessage={t('Could not decline inspection.')}
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setDeclineTargetId(null)}>{t('Back')}</Button>
            <LoadingButton
              type="submit"
              variant="contained"
              color="warning"
              loading={declineInspection.isPending}
              disabled={!declineReason.trim()}
            >
              {t('Confirm decline')}
            </LoadingButton>
          </DialogActions>
        </form>
      </Dialog>
    </Box>
  );
}
