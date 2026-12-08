import { useId, useState } from 'react';
import {
  Alert,
  Button,
  MenuItem,
  Paper,
  Stack,
  TextField,
} from '@mui/material';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { isConflict } from '@/shared/api/problem';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { MutationProblemAlert, RefusalNotice } from '@/shared/ui/MutationProblemAlert';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import {
  formatReportReturnReason,
  REPORT_REVISION_LABELS,
  REPORT_REVISION_STEPS,
  reportReturnReasonLimit,
  type ReportRevisionStep,
} from '../reportRevision';

export interface ReportReviewDecisionBarProps {
  isPending: boolean;
  reportReadLoading: boolean;
  hasReadError: boolean;
  onApprove: () => void;
  onReturn: (reason: string) => void;
  reviewError: unknown;
  isReviewError: boolean;
  approveLabel?: string | undefined;
  pendingApproveLabel?: string | undefined;
  confirmTitle?: string | undefined;
  confirmMessage?: string | undefined;
  confirmLabel?: string | undefined;
}

/**
 * Bottom reviewer decision bar for approving/publishing or returning a submitted inspection report.
 */
export function ReportReviewDecisionBar({
  isPending,
  reportReadLoading,
  hasReadError,
  onApprove,
  onReturn,
  reviewError,
  isReviewError,
  approveLabel,
  pendingApproveLabel,
  confirmTitle,
  confirmMessage,
  confirmLabel,
}: ReportReviewDecisionBarProps) {
  const { t } = useLocale();
  const fieldId = useId();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [showReturnBox, setShowReturnBox] = useState(false);
  const [reviewReason, setReviewReason] = useState('');
  const [revisionStep, setRevisionStep] = useState<ReportRevisionStep>('report');
  const reasonLimit = reportReturnReasonLimit(revisionStep);
  const reasonTooLong = reviewReason.trim().length > reasonLimit;

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2.5,
        borderRadius: '10px',
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        boxShadow: 'none',
      }}
    >
      <Stack spacing={2}>
        {reportReadLoading && (
          <Alert severity={hasReadError ? 'error' : 'info'}>
            {hasReadError
              ? 'Could not load the report sources. Retry before approving or returning.'
              : 'Loading report sources…'}
          </Alert>
        )}

        {showReturnBox ? (
          <Stack spacing={1.5}>
            <TextField
              id={`${fieldId}-step`}
              select
              size="small"
              label={t('What needs revision?')}
              value={revisionStep}
              disabled={isPending}
              onChange={(event) => {
                const selected = REPORT_REVISION_STEPS.find((step) => step === event.target.value);
                if (selected) setRevisionStep(selected);
              }}
            >
              {REPORT_REVISION_STEPS.map((step) => (
                <MenuItem key={step} value={step}>
                  {t(REPORT_REVISION_LABELS[step])}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              id={`${fieldId}-reason`}
              label={t('Reason for return')}
              placeholder={t('Required when returning for author revisions')}
              multiline
              minRows={2}
              autoFocus
              required
              value={reviewReason}
              error={reasonTooLong || (reviewReason.length > 0 && !reviewReason.trim())}
              helperText={
                reasonTooLong
                  ? t('Keep the return reason within {limit} characters.').replace('{limit}', String(reasonLimit))
                  : t('Include the finding code when applicable, what is wrong, and what to change.')
              }
              onChange={(e) => setReviewReason(e.target.value)}
              sx={{ '& .MuiOutlinedInput-root': { borderRadius: '10px' } }}
            />
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', justifyContent: 'flex-end' }}>
              <Button
                variant="text"
                size="small"
                disabled={isPending}
                onClick={() => {
                  setRevisionStep('evidence');
                  setReviewReason(
                    t(
                      'Please attach clearer close-up evidence for Defect #1 and verify severity rating before resubmitting.',
                    ),
                  );
                }}
                sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, mr: 'auto' }}
              >
                {t('Quick fill')}
              </Button>
              <Button
                variant="outlined"
                color="inherit"
                disabled={isPending}
                onClick={() => {
                  setShowReturnBox(false);
                  setReviewReason('');
                  setRevisionStep('report');
                }}
                sx={{ borderRadius: '8px', px: 2, textTransform: 'none', fontWeight: 600 }}
              >
                {t('Cancel')}
              </Button>
              <Button
                variant="contained"
                color="error"
                disabled={isPending || reportReadLoading || !reviewReason.trim() || reasonTooLong}
                onClick={() => onReturn(formatReportReturnReason(revisionStep, reviewReason))}
                sx={{ borderRadius: '8px', px: 2.5, textTransform: 'none', fontWeight: 600 }}
              >
                {t('Return with reason')}
              </Button>
            </Stack>
          </Stack>
        ) : (
          <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'flex-end' }}>
            <Button
              variant="outlined"
              color="error"
              disabled={isPending || reportReadLoading}
              onClick={() => setShowReturnBox(true)}
              sx={{ borderRadius: '8px', px: 2.5, minHeight: 44, textTransform: 'none', fontWeight: 600 }}
            >
              {t('Return with reason')}
            </Button>
            <Button
              variant="contained"
              color="primary"
              disabled={isPending || reportReadLoading}
              onClick={() => setConfirmOpen(true)}
              sx={{ borderRadius: '8px', px: 2.5, minHeight: 44, textTransform: 'none', fontWeight: 600 }}
            >
              {isPending
                ? (pendingApproveLabel ?? t('Publishing…'))
                : (approveLabel ?? t('Approve & publish'))}
            </Button>
          </Stack>
        )}

        {isReviewError && isConflict(reviewError) ? (
          <RefusalNotice
            testId="report-review-refusal"
            reason={getErrorMessage(reviewError, '')}
            fallbackMessage={t('The server refused this report review. Refresh the report before trying again.')}
          />
        ) : null}
        <MutationProblemAlert
          error={reviewError}
          isError={isReviewError && !isConflict(reviewError)}
          fallbackMessage={t('Could not record this report review.')}
        />
      </Stack>
      <ConfirmDialog
        open={confirmOpen}
        title={confirmTitle ?? t('Publish report?')}
        message={confirmMessage ?? t('Publish? Locks the report and sends it to the Customer.')}
        confirmLabel={confirmLabel ?? t('Publish')}
        cancelLabel={t('Cancel')}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          onApprove();
        }}
      />
    </Paper>
  );
}
