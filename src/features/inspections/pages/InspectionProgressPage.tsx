import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Paper,
  Stack,
  Step,
  StepContent,
  StepLabel,
  Stepper,
  Typography,
} from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import RadioButtonCheckedRounded from '@mui/icons-material/RadioButtonCheckedRounded';
import RadioButtonUncheckedRounded from '@mui/icons-material/RadioButtonUncheckedRounded';
import FlightTakeoffRounded from '@mui/icons-material/FlightTakeoffRounded';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import PaidOutlined from '@mui/icons-material/PaidOutlined';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';
import AssignmentTurnedInOutlined from '@mui/icons-material/AssignmentTurnedInOutlined';
import {
  inspectionApi,
  type ReportPaymentStatusDetails,
} from '../api/inspectionApi';
import {
  useInspection,
  useInspectionEvidence,
  useInspectionWorkflowState,
  useReportVersions,
} from '../hooks/useInspections';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { StatusChip } from '@/shared/ui/StatusChip';

export default function InspectionProgressPage() {
  const { t } = useLocale();
  const { inspectionId = '' } = useParams<{ inspectionId: string }>();
  const navigate = useNavigate();

  const inspectionQuery = useInspection(inspectionId);
  const inspection = inspectionQuery.data;
  const workflowQuery = useInspectionWorkflowState(inspectionId);
  const workflow = workflowQuery.data;
  const evidenceQuery = useInspectionEvidence(inspectionId);
  const activeCaptures = (evidenceQuery.data ?? []).filter((item) => !item.isDeleted).length;
  const versionsQuery = useReportVersions(inspectionId);
  const publishedVersion = versionsQuery.data?.find((v) => v.status === 'PUBLISHED');
  const hasPublishedVersion = Boolean(publishedVersion);

  const [paymentDetails, setPaymentDetails] = useState<ReportPaymentStatusDetails | null>(null);
  useEffect(() => {
    if (!inspectionId || typeof inspectionApi?.getReportPaymentStatus !== 'function') return;
    let active = true;
    inspectionApi
      .getReportPaymentStatus(inspectionId)
      .then((res) => {
        if (active && res) setPaymentDetails(res);
      })
      .catch(() => {
        // Optional commercial metadata
      });
    return () => {
      active = false;
    };
  }, [inspectionId]);

  const status = workflow?.status ?? inspection?.status ?? 'SCHEDULED';
  const isCancelled = status === 'CANCELLED';

  // Determine stage progression:
  // 1. Mission setup & dispatch
  // 2. Drone aerial flight operation
  // 3. Evidence intake & AI defect detection
  // 4. Manager technical review
  // 5. Official publication & deliverable
  const isStage1Complete = ['IN_PROGRESS', 'FIELD_COMPLETED', 'UNDER_REVIEW', 'COMPLETED'].includes(status);
  const isStage2Complete = ['FIELD_COMPLETED', 'UNDER_REVIEW', 'COMPLETED'].includes(status);
  const isStage3Complete = ['UNDER_REVIEW', 'COMPLETED'].includes(status);
  const isStage4Complete = ['COMPLETED'].includes(status) || hasPublishedVersion;
  const isStage5Complete = hasPublishedVersion;

  const currentStageIndex = isCancelled
    ? -1
    : isStage5Complete
    ? 4
    : isStage4Complete
      ? 4
      : isStage3Complete
        ? 3
        : isStage2Complete
          ? 2
          : isStage1Complete
            ? 1
            : 0;

  const STAGES = [
    {
      title: t('Mission dispatch & flight permit'),
      complete: isStage1Complete,
      active: currentStageIndex === 0,
      description: t('Flight operations scheduled and airspace clearances registered.'),
      icon: DescriptionOutlined,
    },
    {
      title: t('Aerial drone survey'),
      complete: isStage2Complete,
      active: currentStageIndex === 1,
      description: t('Certified drone pilot conducts field flight and automated data capture.'),
      icon: FlightTakeoffRounded,
    },
    {
      title: t('Evidence intake & AI defect analysis'),
      complete: isStage3Complete,
      active: currentStageIndex === 2,
      description: t('Field images uploaded, validated, and processed through AI vision detection models.'),
      icon: FactCheckOutlined,
    },
    {
      title: t('Technical report review'),
      complete: isStage4Complete,
      active: currentStageIndex === 3,
      description: t('Manager audits defect assessments, technical notes, and report accuracy.'),
      icon: AssignmentTurnedInOutlined,
    },
    {
      title: t('Official report publication'),
      complete: isStage5Complete,
      active: currentStageIndex === 4,
      description: t('Official stamped deliverable published and available for client acceptance and download.'),
      icon: CheckCircleRounded,
    },
  ];

  return (
    <Stack spacing={3}>
      {/* Compact Summary Strip (avoids repeating header asset / inspector / drone) */}
      <Paper
        variant="outlined"
        sx={{
          p: { xs: 2, sm: 2.5 },
          borderRadius: '10px',
          bgcolor: 'background.paper',
          borderColor: 'divider',
        }}
      >
        <Stack
          direction={{ xs: 'column', lg: 'row' }}
          spacing={2}
          sx={{ alignItems: { lg: 'center' }, justifyContent: 'space-between' }}
        >
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(4, minmax(0, 1fr))' },
              gap: 2,
              flex: 1,
            }}
          >
            <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
              <Typography variant="caption" color="text.secondary">
                {t('Mission Stage')}
              </Typography>
              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <Chip
                  size="small"
                  label={
                    inspection?.inspectionType === 'RE_INSPECTION'
                      ? t('Re-inspection')
                      : t('Standard Inspection')
                  }
                  color="default"
                  variant="outlined"
                  sx={{ fontWeight: 600 }}
                />
                <StatusChip status={status} />
              </Stack>
            </Stack>

            <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
              <FactCheckOutlined color="action" />
              <Box>
                <Typography variant="caption" color="text.secondary">
                  {t('Collected Imagery')}
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                  {activeCaptures > 0
                    ? `${activeCaptures} ${t('photos')}`
                    : isCancelled
                      ? t('Cancelled')
                      : t('Pending flight')}
                </Typography>
              </Box>
            </Stack>

            <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
              <DescriptionOutlined color="action" />
              <Box>
                <Typography variant="caption" color="text.secondary">
                  {t('Official Report Deliverable')}
                </Typography>
                <Typography
                  variant="body2"
                  sx={{
                    fontWeight: 650,
                    color: hasPublishedVersion ? '#176B52' : 'text.primary',
                  }}
                >
                  {hasPublishedVersion
                    ? `${t('Published')} (v${publishedVersion?.versionNo ?? 1})`
                    : isCancelled
                      ? t('Cancelled')
                      : status === 'UNDER_REVIEW'
                        ? t('In technical quality review')
                        : t('Not yet published')}
                </Typography>
              </Box>
            </Stack>

            <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
              <PaidOutlined color="action" />
              <Box>
                <Typography variant="caption" color="text.secondary">
                  {t('Service Fee & Settlement')}
                </Typography>
                <Typography
                  variant="body2"
                  sx={{ fontWeight: 650, fontVariantNumeric: 'tabular-nums' }}
                >
                  {isCancelled
                    ? t('Cancelled')
                    : paymentDetails?.amount
                      ? `${paymentDetails.amount.toLocaleString('en-US')} ₫ · ${
                          paymentDetails.paid || paymentDetails.paymentStatus === 'PAID'
                            ? t('Paid')
                            : paymentDetails.paymentStatus === 'PAYMENT_DUE'
                              ? t('Payment due')
                              : t('Billed upon report acceptance')
                        }`
                      : hasPublishedVersion
                        ? t('Ready for acceptance')
                        : t('Billed upon report publication')}
                </Typography>
              </Box>
            </Stack>
          </Box>

          {hasPublishedVersion && (
            <Button
              variant="contained"
              color="primary"
              endIcon={<ArrowForwardRounded />}
              onClick={() => navigate('../report')}
              sx={{ borderRadius: '8px', px: 2.5, fontWeight: 700, textTransform: 'none', flexShrink: 0 }}
            >
              {t('View official report')}
            </Button>
          )}
        </Stack>
      </Paper>

      {/* Contextual Status Guidance */}
      {!hasPublishedVersion && isCancelled ? (
        <Paper
          variant="outlined"
          sx={{
            px: 2,
            py: 1.5,
            borderRadius: '10px',
            borderColor: 'divider',
            bgcolor: 'background.paper',
          }}
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'text.primary' }}>
            {t('Inspection Cancelled')}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
            {inspection?.cancellationReason
              ? `${t('Reason')}: “${inspection.cancellationReason}”`
              : t('This inspection was cancelled and will not proceed.')}
          </Typography>
        </Paper>
      ) : !hasPublishedVersion ? (
        <Alert severity="info" sx={{ borderRadius: '10px' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.25 }}>
            {status === 'UNDER_REVIEW'
              ? t('Quality Review in Progress')
              : status === 'FIELD_COMPLETED'
                ? t('Field Survey Completed — Preparing Report')
                : status === 'IN_PROGRESS'
                  ? t('Field Survey in Progress')
                  : t('Inspection Scheduled')}
          </Typography>
          <Typography variant="body2">
            {status === 'UNDER_REVIEW'
              ? t('The field flight and AI analysis are complete. The Manager is currently conducting technical quality review. Once approved and published, the official report will become available here.')
              : status === 'FIELD_COMPLETED'
                ? t('Field operations and evidence collection are complete. Findings are being finalized and compiled into the technical report.')
                : status === 'IN_PROGRESS'
                  ? t('Field operations and data collection are in progress. Track mission progress below; you will be notified as soon as the final report is published.')
                  : t('The inspection is scheduled. Flight permit verification and pre-flight preparation are underway before on-site capture begins.')}
          </Typography>
        </Alert>
      ) : (
        <Alert
          severity="success"
          sx={{ borderRadius: '10px' }}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => navigate('../report')}
              sx={{ fontWeight: 700, textTransform: 'none' }}
            >
              {t('Open report')} →
            </Button>
          }
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            {t('Official report has been published!')}
          </Typography>
          <Typography variant="body2">
            {t('The final technical inspection report is ready for your review, acceptance, and download.')}
          </Typography>
        </Alert>
      )}

      {/* 5-Step Visual Timeline */}
      <Card variant="outlined" sx={{ borderRadius: '10px', bgcolor: 'background.paper', borderColor: 'divider' }}>
        <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
          <Typography variant="h6" component="h2" sx={{ fontWeight: 800, mb: 3 }}>
            {t('Inspection Lifecycle Progress')}
          </Typography>

          <Stepper orientation="vertical" nonLinear activeStep={currentStageIndex}>
            {STAGES.map((stage, idx) => {
              const isPast = stage.complete;
              const isCurrent = stage.active && !stage.complete;

              return (
                <Step key={stage.title} active={isCurrent} completed={isPast}>
                  <StepLabel
                    icon={
                      isPast ? (
                        <CheckCircleRounded sx={{ color: 'success.main', fontSize: 24 }} />
                      ) : isCurrent ? (
                        <RadioButtonCheckedRounded sx={{ color: 'primary.main', fontSize: 24 }} />
                      ) : (
                        <RadioButtonUncheckedRounded sx={{ color: 'text.disabled', fontSize: 24 }} />
                      )
                    }
                  >
                    <Typography
                      variant="subtitle2"
                      sx={{
                        fontWeight: isCurrent || isPast ? 700 : 500,
                        color: isCurrent ? 'primary.main' : isPast ? 'text.primary' : 'text.secondary',
                      }}
                    >
                      {stage.title}
                    </Typography>
                  </StepLabel>
                  <StepContent>
                    <Box sx={{ pb: idx === STAGES.length - 1 ? 0 : 2, pt: 0.5 }}>
                      <Typography variant="body2" color="text.secondary">
                        {stage.description}
                      </Typography>
                      {isCurrent && (
                        <Chip
                          size="small"
                          label={t('Current Stage')}
                          color="primary"
                          sx={{ mt: 1, fontWeight: 600, height: 22, fontSize: '0.75rem' }}
                        />
                      )}
                    </Box>
                  </StepContent>
                </Step>
              );
            })}
          </Stepper>
        </CardContent>
      </Card>
    </Stack>
  );
}
