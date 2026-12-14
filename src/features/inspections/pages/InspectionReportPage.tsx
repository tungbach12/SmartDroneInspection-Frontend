import { useEffect, useMemo, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Link as RouterLink, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import FlightTakeoffRounded from '@mui/icons-material/FlightTakeoffRounded';
import PictureAsPdfRounded from '@mui/icons-material/PictureAsPdfRounded';
import { useAuthStore } from '@/features/auth/store/authStore';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { ItemMediaQuotaWarning } from '../components/ItemMediaQuotaWarning';
import { getProblemCode, isConflict } from '@/shared/api/problem';
import { MutationProblemAlert } from '@/shared/ui/MutationProblemAlert';
import {
  useAuthorManualDraft,
  useFieldSessions,
  useGenerateReportDraft,
  useInspection,
  useInspectionEvidence,
  useInspectionFindings,
  useInspectionWorkflowState,
  useReinspectionVerifications,
  useReportVersions,
  useSubmitReportVersion,
  useWithdrawReportVersion,
} from '../hooks/useInspections';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { useToastStore } from '@/shared/ui/Toast';
import { DraftProgressTracker } from '../components/DraftProgressTracker';
import { StepActionBar } from '../components/StepActionBar';
import { VerdictExpiryBanner } from '../components/VerdictExpiryBanner';
import { readStoredRemoteAiSummary } from '@/features/reports/components/ReportAiSummaryCard';
import { ReportAuthoringPanel } from '@/features/reports/components/ReportAuthoringPanel';
import { ReportDerivedSections } from '@/features/reports/components/ReportDerivedSections';
import { FlightOperationsReportView } from '@/features/reports/components/FlightOperationsReportView';
import { parseReportReturnReason, REPORT_REVISION_LABELS } from '@/features/reports/reportRevision';
import type { InspectionReport } from '../api/inspectionApi';
import { useLocale } from '@/shared/i18n/LocaleProvider';

const NEXT_STEP: Record<string, string> = {
  SUBMITTED: 'Submitted for Manager review. Report sections and sources are locked while awaiting review.',
  PUBLISHED: 'Published. This report version and its PDF are immutable.',
  SUPERSEDED: 'Superseded by a newer published version.',
};

/**
 * Step 7: Report Synthesis — automated compilation from confirmed findings,
 * submission for Manager review, and version history.
 */
export default function InspectionReportPage() {
  const { t, locale } = useLocale();
  const showToast = useToastStore((state) => state.showToast);
  const outletContext = useOutletContext<{ onReportDirtyChange?: (dirty: boolean) => void }>() as
    | { onReportDirtyChange?: (dirty: boolean) => void }
    | null;
  const onReportDirtyChange = outletContext?.onReportDirtyChange;
  const { inspectionId = '' } = useParams();
  const isInspector = useAuthStore((state) => state.roles.includes('INSPECTOR'));
  const userId = useAuthStore((state) => state.user?.id ?? state.userId);

  const workflow = useInspectionWorkflowState(inspectionId);
  const versions = useReportVersions(inspectionId);
  const findings = useInspectionFindings(inspectionId);
  const evidence = useInspectionEvidence(inspectionId);
  const reinspectionVerifications = useReinspectionVerifications?.(inspectionId);
  const fieldSessionsQuery = useFieldSessions?.(inspectionId);

  const createDraft = useGenerateReportDraft(inspectionId);
  const authorManualDraft = useAuthorManualDraft(inspectionId);
  const submit = useSubmitReportVersion(inspectionId);
  const withdraw = useWithdrawReportVersion(inspectionId);

  const [openVersionId, setOpenVersionId] = useState<string | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [activeDocTab, setActiveDocTab] = useState<'inspection' | 'flight'>('inspection');
  const [revisionDraft, setRevisionDraft] = useState<{ versionId: string; summary: string } | null>(null);
  const revisionSummaryRef = useRef<HTMLTextAreaElement>(null);

  const versionList = versions.data ?? [];
  const openVersion =
    versionList.find((v) => v.id === openVersionId) ??
    versionList[0] ??
    null;

  const inspectionStatus = workflow.data?.status ?? '';
  const findingsConfirmed =
    Boolean(workflow.data?.findingsConfirmedAt) &&
    ['FIELD_COMPLETED', 'UNDER_REVIEW', 'COMPLETED'].includes(inspectionStatus);

  const isAuthor = Boolean(
    openVersion && (!openVersion.authorUserId || userId === openVersion.authorUserId),
  );
  const canWithdrawSubmission = Boolean(
    isInspector &&
      isAuthor &&
      openVersion?.status === 'SUBMITTED' &&
      openVersion.reviewerUserId == null &&
      openVersion.reviewedAt == null,
  );
  const canEditReturnedText = Boolean(
    isInspector && isAuthor && openVersion?.status === 'RETURNED',
  );
  const currentFindingsConfirmationAt =
    workflow.data?.findingsConfirmedAt ?? openVersion?.reportContext?.findingsConfirmedAt;
  const sourcesChangedAfterVersion = Boolean(
    openVersion &&
      ((inspectionStatus === 'FIELD_COMPLETED' &&
        workflow.data?.findingsConfirmedAt == null) ||
        (currentFindingsConfirmationAt &&
          openVersion.createdAt &&
          new Date(currentFindingsConfirmationAt).getTime() >
            new Date(openVersion.createdAt).getTime())),
  );
  const canEditOpenVersion = Boolean(
    isInspector && isAuthor && !sourcesChangedAfterVersion && openVersion?.status === 'RETURNED',
  );

  const isSubmitting = createDraft.isPending || submit.isPending;

  const inspectionQuery = useInspection?.(inspectionId);
  const inspectionData = inspectionQuery?.data;
  const isReinspection = inspectionData?.inspectionType === 'RE_INSPECTION';
  const revision = parseReportReturnReason(openVersion?.returnReason);
  const revisionStep = isReinspection && revision.step === 'evidence' ? 'findings' : revision.step;
  const canOpenRevisionStep = canEditReturnedText && openVersion?.id === versionList[0]?.id;
  const canReviseSummary = canOpenRevisionStep && canEditOpenVersion && findingsConfirmed;
  const originalSummary = openVersion?.summary ?? '';
  const revisedSummary = revisionDraft && revisionDraft.versionId === openVersion?.id
    ? revisionDraft.summary
    : originalSummary;
  const hasEditedSummary = canReviseSummary && revisedSummary.trim() !== originalSummary.trim();
  const summaryRequired = hasEditedSummary && !revisedSummary.trim();

  useEffect(() => {
    onReportDirtyChange?.(hasEditedSummary);
    return () => onReportDirtyChange?.(false);
  }, [hasEditedSummary, onReportDirtyChange]);
  const fieldSessionItems = fieldSessionsQuery?.data ?? [];
  const latestFieldSessionId =
    openVersion?.reportContext?.fieldSessions?.at(-1)?.id ??
    fieldSessionItems.at(-1)?.id ??
    null;

  const activeEvidenceList = useMemo(
    () => (evidence.data ?? []).filter((item) => !item.isDeleted),
    [evidence.data],
  );

  const draftPreviewVersion: InspectionReport = useMemo(() => {
    const verifications = reinspectionVerifications?.data ?? [];
    const isReinspectionReport = isReinspection || verifications.length > 0;
    const resolvedCount = verifications.filter((v) => v.resolutionStatus === 'RESOLVED').length;
    const unresolvedCount = verifications.filter((v) => v.resolutionStatus === 'UNRESOLVED').length;
    const inconclusiveCount = verifications.filter((v) => v.resolutionStatus === 'INCONCLUSIVE').length;

    const reinspectionSummary =
      locale === 'vi'
        ? `Báo cáo bay kiểm tra lại đối chiếu Trước ↔ Sau cho công trình ${inspectionData?.assetName || 'công trình'}. Đã đối soát ${verifications.length} khuyết tật mục tiêu (${resolvedCount} ĐÃ KHẮC PHỤC${unresolvedCount > 0 ? `, ${unresolvedCount} CHƯA KHẮC PHỤC` : ''}${inconclusiveCount > 0 ? `, ${inconclusiveCount} CHƯA KẾT LUẬN` : ''}) cùng ${activeEvidenceList.length} bằng chứng bay lại.`
        : `Post-remediation re-inspection Before vs After verification report for ${inspectionData?.assetName || 'the inspected structure'}. Verified ${verifications.length} target defect(s) (${resolvedCount} RESOLVED${unresolvedCount > 0 ? `, ${unresolvedCount} UNRESOLVED` : ''}${inconclusiveCount > 0 ? `, ${inconclusiveCount} INCONCLUSIVE` : ''}) with ${activeEvidenceList.length} field evidence capture(s).`;

    return {
      id: `preview-${inspectionId}`,
      inspectionReportId: `preview-${inspectionId}`,
      versionNo: 1,
      status: 'DRAFT',
      authorUserId: userId ?? '',
      submittedAt: null,
      reviewerUserId: null,
      reviewedAt: null,
      returnReason: null,
      publishedAt: null,
      createdAt: new Date().toISOString(),
      summary: isReinspectionReport ? reinspectionSummary : null,
      omissionDisclosure: null,
      reportContext: {
        organizationName: null,
        assetCode: null,
        assetName: inspectionData?.assetName ?? null,
        assetLocation: inspectionData?.locationText ?? null,
        assetCategory: null,
        assignedDrone: inspectionData?.droneSerialNumber
          ? {
              serialNumber: inspectionData.droneSerialNumber,
              manufacturer: null,
              model: inspectionData.droneModel ?? null,
            }
          : null,
        inspectionItems: inspectionData?.inspectionItems ?? null,
        flightPermitFileName: inspectionData?.flightPermitFileName ?? null,
        flightPermitUploadedAt: inspectionData?.flightPermitUploadedAt ?? null,
        fieldSessions: fieldSessionItems.map((s) => ({
          id: s.id,
          status: s.status,
          startedAt: s.startedAt,
          endedAt: s.endedAt,
          preFlightChecklistNote: s.preFlightChecklistNote,
          postponementReason: s.postponementReason,
          abortReason: s.abortReason,
          outcomeNotes: s.outcomeNotes,
          droneSerialNumber: inspectionData?.droneSerialNumber ?? null,
          droneManufacturer: null,
          droneModel: inspectionData?.droneModel ?? null,
        })),
        reviewerQualificationDisclosure: null,
        findingsConfirmedAt: workflow.data?.findingsConfirmedAt ?? null,
      },
    };
  }, [
    inspectionId,
    isReinspection,
    userId,
    findings.data,
    activeEvidenceList,
    reinspectionVerifications?.data,
    inspectionData,
    workflow.data,
    fieldSessionItems,
    locale,
  ]);

  return (
    <Stack className="trace-ledger-workspace" spacing={2}>
      <VerdictExpiryBanner verifications={reinspectionVerifications?.data} />
      {!isInspector && (
        <Alert severity="info" sx={{ borderRadius: '12px' }}>
          {t('Manager review actions are available on the Review report tab. This stage is retained for read-only status and version history.')}
        </Alert>
      )}
      {!openVersion && versionList.length > 0 && createDraft.isPending && <DraftProgressTracker />}
      {!openVersion && createDraft.isError && (
        <MutationProblemAlert
          error={createDraft.error}
          isError
          fallbackMessage={t('The report was not generated.')}
        />
      )}
      {!openVersion && submit.isError && (
        <MutationProblemAlert
          error={submit.error}
          isError
          fallbackMessage={t('Could not submit this report.')}
        />
      )}

      {openVersion && (
        <Paper
          variant="outlined"
          className="trace-stage-panel"
          sx={{
            p: { xs: 2, sm: 2.5 },
            borderRadius: '8px',
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          <Stack spacing={1.5}>
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={1.5}
              sx={{ alignItems: { xs: 'flex-start', md: 'center' }, justifyContent: 'space-between' }}
            >
              <Box>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75 }}>
                  <Typography variant="h6" component="h2" sx={{ fontWeight: 800, color: 'text.primary' }}>
                    {`${t('Version')} ${openVersion.versionNo}`}
                  </Typography>
                  <Chip
                    size="small"
                    variant={openVersion.status === 'PUBLISHED' ? 'outlined' : 'filled'}
                    label={openVersion.status}
                    color={
                      openVersion.status === 'PUBLISHED'
                        ? 'success'
                        : openVersion.status === 'RETURNED'
                          ? 'warning'
                          : 'primary'
                    }
                    sx={
                      openVersion.status === 'PUBLISHED'
                        ? (theme) => ({
                            fontWeight: 700,
                            bgcolor: alpha(theme.palette.success.main, 0.12),
                            borderColor: alpha(theme.palette.success.main, 0.36),
                            color:
                              theme.palette.mode === 'dark'
                                ? theme.palette.success.light
                                : theme.palette.success.dark,
                          })
                        : { fontWeight: 700 }
                    }
                  />
                  {openVersion.status === 'PUBLISHED' && (
                    <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                      {t('The report has been published. This version is immutable.')}
                    </Typography>
                  )}
                  {versionList.length > 1 &&
                    versionList.map((version) => {
                      const isSelected = openVersion?.id === version.id;
                      return (
                        <Chip
                          key={version.id}
                          size="small"
                          label={`v${version.versionNo} · ${version.status}`}
                          variant={isSelected ? 'filled' : 'outlined'}
                          color={isSelected ? 'primary' : 'default'}
                          onClick={() => setOpenVersionId(version.id)}
                          sx={{ cursor: 'pointer', fontWeight: 600, borderRadius: '8px' }}
                        />
                      );
                    })}
                </Stack>
              </Box>
            </Stack>

            {openVersion.status === 'RETURNED' && (
              <Alert
                severity="warning"
                sx={{ borderRadius: '10px', '& .MuiAlert-message': { minWidth: 0 } }}
                action={canOpenRevisionStep && (
                  revisionStep && revisionStep !== 'report' ? (
                    <Button
                      component={RouterLink}
                      to={`../${revisionStep}`}
                      color="inherit"
                      size="small"
                    >
                      {t('Open {step}').replace(
                        '{step}',
                        t(isReinspection ? 'Defect Verification' : REPORT_REVISION_LABELS[revisionStep]),
                      )}
                    </Button>
                  ) : canReviseSummary ? (
                    <Button
                      color="inherit"
                      size="small"
                      onClick={() => revisionSummaryRef.current?.focus()}
                    >
                      {t('Open report editor')}
                    </Button>
                  ) : null
                )}
              >
                {t(
                  revision.step === 'evidence'
                    ? 'Returned for revision. Update evidence, then reconfirm findings and resubmit the report.'
                    : revision.step === 'findings'
                      ? 'Returned for revision. Update findings, reconfirm, and resubmit the report.'
                      : 'Returned for revision. Apply the requested changes and resubmit the report.',
                )}
                {revision.reason && (
                  <Typography variant="body2" sx={{ mt: 0.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                    <strong>{t('Reason for return')}</strong>{' · '}{revision.reason}
                  </Typography>
                )}
              </Alert>
            )}

            {openVersion.status === 'PUBLISHED' ? null : !findingsConfirmed ? (
              <Alert
                severity="info"
                sx={{ borderRadius: '10px' }}
                action={!(canOpenRevisionStep && revisionStep === 'findings') && (
                  <Button
                    component={RouterLink}
                    to={inspectionData?.allRequirementsMet === false ? '../evidence' : '../findings'}
                    color="inherit"
                    size="small"
                  >
                    {inspectionData?.allRequirementsMet === false ? t('Go to Evidence') : t('Go to Findings')}
                  </Button>
                )}
              >
                {t('Confirm the reviewed findings before compiling the report.')}
              </Alert>
            ) : sourcesChangedAfterVersion ? (
              <Alert severity="warning" sx={{ borderRadius: '10px' }}>
                {t(
                  'Findings were reconfirmed after Version ' +
                    openVersion.versionNo +
                    ' was created. A new report version will be compiled to include your latest changes.',
                )}
              </Alert>
            ) : openVersion.status !== 'APPROVED' && openVersion.status !== 'RETURNED' && (
              <Alert
                severity="info"
                sx={{ borderRadius: '10px' }}
              >
                {t(NEXT_STEP[openVersion.status] ?? openVersion.status)}
              </Alert>
            )}

            <ItemMediaQuotaWarning progress={inspectionData?.itemEvidenceProgress} />
            {createDraft.isPending && <DraftProgressTracker />}
            {createDraft.isError && (
              <Alert severity="warning" sx={{ borderRadius: '10px' }}>
                {getErrorMessage(createDraft.error, 'The report was not generated.')}
              </Alert>
            )}
            {authorManualDraft.isError && (
              <Alert severity="error" sx={{ borderRadius: '10px' }}>
                {getErrorMessage(authorManualDraft.error, 'The structured report was not saved.')}
              </Alert>
            )}
            {submit.isError && (
              <MutationProblemAlert
                error={submit.error}
                isError
                fallbackMessage={
                  getProblemCode(submit.error) === 'ITEM_MEDIA_QUOTA_UNMET'
                    ? getErrorMessage(submit.error, t('Could not submit this report.'))
                    : isConflict(submit.error)
                    ? t('Submission blocked. Confirm findings and create a new report version if evidence or findings changed.')
                    : t('Could not submit this report.')
                }
              />
            )}
            {withdraw.isError && (
              <MutationProblemAlert
                error={withdraw.error}
                isError
                fallbackMessage={t('Could not withdraw this submission.')}
              />
            )}
          </Stack>
        </Paper>
      )}

      {createDraft.isPending && versionList.length === 0 && (
        <Paper
          variant="outlined"
          sx={{
            p: { xs: 2.5, sm: 3 },
            borderRadius: '10px',
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          <DraftProgressTracker />
        </Paper>
      )}

      {!createDraft.isPending && versionList.length === 0 ? (
        <Stack spacing={2}>
          <Paper
            variant="outlined"
            sx={{
              p: { xs: 2, sm: 2.5 },
              borderRadius: '10px',
              borderColor: 'divider',
              bgcolor: 'background.paper',
            }}
          >
            <Stack spacing={1.5}>
              <Stack
                direction={{ xs: 'column', md: 'row' }}
                spacing={2}
                sx={{ alignItems: { xs: 'flex-start', md: 'center' }, justifyContent: 'space-between' }}
              >
                <Box>
                  <Typography variant="h6" component="h2" sx={{ fontWeight: 700, color: 'text.primary', mb: 0.5 }}>
                    {findingsConfirmed ? t('Review reports') : t('Report not ready')}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {findingsConfirmed
                      ? t('Check both reports before submitting.')
                      : t('Confirm findings to continue.')}
                  </Typography>
                </Box>

                {!findingsConfirmed && (
                  <Button
                    component={RouterLink}
                    to={inspectionData?.allRequirementsMet === false ? '../evidence' : '../findings'}
                    variant="outlined"
                    sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                  >
                    {inspectionData?.allRequirementsMet === false ? t('Go to Evidence') : t('Go to Findings')}
                  </Button>
                )}
              </Stack>
              <ItemMediaQuotaWarning progress={inspectionData?.itemEvidenceProgress} />
            </Stack>
          </Paper>

          {findingsConfirmed && (
            <Paper
              variant="outlined"
              sx={{
                p: { xs: 2.5, sm: 3 },
                borderRadius: '10px',
                borderColor: 'divider',
                bgcolor: 'background.paper',
              }}
            >
              <Tabs
                value={activeDocTab}
                onChange={(_, val: 'inspection' | 'flight') => setActiveDocTab(val)}
                sx={{ mb: 2.5, borderBottom: '1px solid', borderColor: 'divider' }}
              >
                <Tab
                  value="inspection"
                  icon={<PictureAsPdfRounded fontSize="small" />}
                  iconPosition="start"
                  label={t('Findings report')}
                  sx={{ textTransform: 'none', fontWeight: 700 }}
                />
                <Tab
                  value="flight"
                  icon={<FlightTakeoffRounded fontSize="small" />}
                  iconPosition="start"
                  label={t('Flight operations')}
                  sx={{ textTransform: 'none', fontWeight: 700 }}
                />
              </Tabs>

              {activeDocTab === 'inspection' ? (
                <ReportDerivedSections
                  version={draftPreviewVersion}
                  findings={findings.data ?? []}
                  evidenceList={activeEvidenceList}
                  fieldSessions={fieldSessionsQuery?.data}
                  inspectionId={inspectionId}
                  inspectionItems={inspectionData?.inspectionItems}
                  reinspectionVerifications={reinspectionVerifications?.data}
                  canRegenerateSummary={isInspector}
                />
              ) : (
                <FlightOperationsReportView
                  inspectionId={inspectionId}
                  fieldSessionId={latestFieldSessionId}
                  flights={
                    draftPreviewVersion.reportContext?.flights ??
                    fieldSessionsQuery?.data?.flatMap((s) => s.flights ?? [])
                  }
                  sessions={fieldSessionsQuery?.data}
                  version={draftPreviewVersion}
                  evidenceList={activeEvidenceList}
                  assetName={inspectionData?.assetName}
                  droneSummary={
                    [inspectionData?.droneModel, inspectionData?.droneSerialNumber]
                      .filter(Boolean)
                      .join(' · ') || null
                  }
                  flightPermitFileName={inspectionData?.flightPermitFileName}
                />
              )}
            </Paper>
          )}
        </Stack>
      ) : (
        openVersion && (
          <Box>
            {canReviseSummary && (
              <TextField
                fullWidth
                multiline
                minRows={4}
                maxRows={10}
                label={t('Report summary')}
                inputRef={revisionSummaryRef}
                value={revisedSummary}
                error={summaryRequired}
                helperText={
                  summaryRequired
                    ? t('Enter a summary before submitting the revision.')
                    : t('Editing the summary creates a new report version.')
                }
                disabled={isSubmitting}
                onChange={(event) => setRevisionDraft({ versionId: openVersion.id, summary: event.target.value })}
                sx={{ mb: 2 }}
              />
            )}
            <Paper
              variant="outlined"
              sx={{
                borderRadius: '12px',
                borderColor: 'divider',
                bgcolor: 'background.paper',
              }}
            >
              <Box
                sx={{
                  px: { xs: 2, sm: 2.5 },
                  pt: 0.75,
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Tabs
                  value={activeDocTab}
                  onChange={(_, val: 'inspection' | 'flight') => setActiveDocTab(val)}
                >
                  <Tab
                    value="inspection"
                    icon={<PictureAsPdfRounded fontSize="small" />}
                    iconPosition="start"
                    label={t('Findings report')}
                    sx={{ textTransform: 'none', fontWeight: 700 }}
                  />
                  <Tab
                    value="flight"
                    icon={<FlightTakeoffRounded fontSize="small" />}
                    iconPosition="start"
                    label={t('Flight operations')}
                    sx={{ textTransform: 'none', fontWeight: 700 }}
                  />
                </Tabs>
              </Box>

              <Box sx={{ p: { xs: 2, sm: 2.5 } }}>
                {activeDocTab === 'inspection' ? (
                  <ReportAuthoringPanel
                    embedded
                    key={openVersion.id}
                    version={openVersion}
                    findings={findings.data ?? []}
                    evidenceList={activeEvidenceList}
                    fieldSessions={fieldSessionsQuery?.data}
                    inspectionId={inspectionId}
                    inspectionItems={inspectionData?.inspectionItems}
                    reinspectionVerifications={reinspectionVerifications?.data}
                    canEdit={canEditOpenVersion}
                    onDirtyChange={onReportDirtyChange}
                    droneSummary={
                      [inspectionData?.droneModel, inspectionData?.droneSerialNumber]
                        .filter(Boolean)
                        .join(' · ') || null
                    }
                    flightPermitFileName={
                      openVersion.reportContext?.flightPermitFileName ??
                      inspectionData?.flightPermitFileName
                    }
                  />
                ) : (
                  <FlightOperationsReportView
                    inspectionId={inspectionId}
                    fieldSessionId={latestFieldSessionId}
                    flights={
                      openVersion.reportContext?.flights ??
                      fieldSessionsQuery?.data?.flatMap((s) => s.flights ?? [])
                    }
                    sessions={fieldSessionsQuery?.data}
                    version={openVersion}
                    evidenceList={activeEvidenceList}
                    assetName={openVersion.reportContext?.assetName ?? inspectionData?.assetName}
                    droneSummary={
                      [inspectionData?.droneModel, inspectionData?.droneSerialNumber]
                        .filter(Boolean)
                        .join(' · ') || null
                    }
                    flightPermitFileName={
                      openVersion.reportContext?.flightPermitFileName ??
                      inspectionData?.flightPermitFileName
                    }
                  />
                )}
              </Box>
            </Paper>
          </Box>
        )
      )}

      {isInspector && (
        <StepActionBar
          backTo="../findings"
          backLabel={t('Defect Findings')}
          secondaryActions={
            openVersion && canWithdrawSubmission ? (
              <Button
                variant="outlined"
                color="warning"
                disabled={withdraw.isPending}
                onClick={() => withdraw.mutate({ versionId: openVersion.id })}
                sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
              >
                {withdraw.isPending ? t('Withdrawing…') : t('Withdraw submission and revise')}
              </Button>
            ) : undefined
          }
          primaryAction={
            !createDraft.isPending && versionList.length === 0 && findingsConfirmed ? (
              <Button
                variant="contained"
                color="primary"
                size="medium"
                disabled={isSubmitting}
                onClick={() => setConfirmSubmitOpen(true)}
                sx={{
                  borderRadius: '8px',
                  px: 2.5,
                  py: 1,
                  textTransform: 'none',
                  fontWeight: 650,
                  whiteSpace: 'nowrap',
                }}
              >
                {isSubmitting ? t('Submitting…') : t('Submit for review')}
              </Button>
            ) : openVersion && canOpenRevisionStep ? (
              <Button
                variant="contained"
                color="primary"
                size="medium"
                disabled={isSubmitting || summaryRequired}
                onClick={() => setConfirmSubmitOpen(true)}
                sx={{
                  borderRadius: '8px',
                  px: 2.5,
                  py: 1,
                  textTransform: 'none',
                  fontWeight: 650,
                  whiteSpace: 'nowrap',
                }}
              >
                {isSubmitting
                  ? t('Submitting…')
                  : sourcesChangedAfterVersion || hasEditedSummary
                    ? t('Compile & submit new version')
                    : t('Submit for review')}
              </Button>
            ) : undefined
          }
        />
      )}

      <ConfirmDialog
        open={confirmSubmitOpen}
        title={t('Confirm Report Submission')}
        cancelLabel={t('Cancel')}
        confirmLabel={t('Confirm and Submit')}
        loading={isSubmitting}
        maxWidth="sm"
        onCancel={() => setConfirmSubmitOpen(false)}
        onConfirm={() => {
          if (
            openVersion &&
            canOpenRevisionStep &&
            !sourcesChangedAfterVersion &&
            !hasEditedSummary
          ) {
            submit.mutate(openVersion.id, {
              onSuccess: () => setConfirmSubmitOpen(false),
            });
          } else {
            const isReinspection =
              inspectionData?.inspectionType === 'RE_INSPECTION' ||
              (reinspectionVerifications?.data?.length ?? 0) > 0;
            const cachedRemoteSummary = !isReinspection
              ? readStoredRemoteAiSummary(inspectionId, findings.data ?? [], locale)?.summary ??
                undefined
              : undefined;
            createDraft.mutate(
              hasEditedSummary
                ? revisedSummary.trim()
                : isReinspection ? draftPreviewVersion.summary : cachedRemoteSummary,
              {
                onSuccess: (version) => {
                  setConfirmSubmitOpen(false);
                  setRevisionDraft(null);
                  setOpenVersionId(version.id);
                  showToast(t('Report compiled successfully. Review the sections below.'));
                },
              },
            );
          }
        }}
      >
        <Alert severity="info" sx={{ borderRadius: '8px', mt: 0.5 }}>
          <Typography variant="body2">
            {t(
              'By submitting, I confirm I reviewed both reports and take responsibility for their contents. Reports and source records are locked during Manager review.',
            )}
          </Typography>
        </Alert>
        {createDraft.isError && (
          <Box sx={{ mt: 1.5 }}>
            <MutationProblemAlert
              error={createDraft.error}
              isError
              fallbackMessage={t('The report was not generated.')}
            />
          </Box>
        )}
        {submit.isError && (
          <Box sx={{ mt: 1.5 }}>
            <MutationProblemAlert
              error={submit.error}
              isError
              fallbackMessage={t('Could not submit this report.')}
            />
          </Box>
        )}
      </ConfirmDialog>
    </Stack>
  );
}
