import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useIsDarkMode } from '@/app/layouts/ColorModeContext';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import type { ServiceRequestOccurrence } from '../api/contractApi';
import {
  useCancelOccurrenceRefund,
  useCompleteOccurrenceRefund,
  useInitiateOccurrenceRefund,
  useOccurrenceFinance,
  useReconcileRefundAllocation,
  useRecordReceivableRecovery,
} from '../hooks/useContracts';

interface Props {
  requestId: string;
  occurrence: ServiceRequestOccurrence;
  enabled: boolean;
  onChanged: () => void;
  onError: (message: string) => void;
}

const amount = (value: string) => Number(value || 0);
const fields = [
  ['inspectorPayoutReduction', 'Inspector payout reduction'],
  ['platformCommissionAdjustment', 'Platform commission adjustment'],
  ['platformAbsorbedAmount', 'Platform absorbed amount'],
] as const;
type Allocation = Record<(typeof fields)[number][0], string>;
const emptyAllocation = (): Allocation => ({
  inspectorPayoutReduction: '',
  platformCommissionAdjustment: '',
  platformAbsorbedAmount: '',
});
const allocationPayload = (value: Allocation) =>
  Object.fromEntries(fields.map(([key]) => [key, amount(value[key])])) as Record<
    keyof Allocation,
    number
  >;

export function RefundControls({ requestId, occurrence, enabled, onChanged, onError }: Props) {
  const { formatNumber, t } = useLocale();
  const isDark = useIsDarkMode();
  const occurrenceId = occurrence.id;
  const finance = useOccurrenceFinance(requestId, occurrenceId, enabled);
  const refunds = finance.data?.refunds ?? [];
  const receivables = finance.data?.inspectorReceivables ?? [];
  const initiate = useInitiateOccurrenceRefund(requestId, occurrenceId);

  const [refundAmount, setRefundAmount] = useState('');
  const [reason, setReason] = useState('');
  const [externalReferences, setExternalReferences] = useState<Record<string, string>>({});
  const [deletingRefundId, setDeletingRefundId] = useState<string | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [legacyPlans, setLegacyPlans] = useState<
    Record<string, { receivable: string; absorbed: string }>
  >({});
  const [legacyAllocations, setLegacyAllocations] = useState<Record<string, Allocation>>({});
  const [legacyEvidence, setLegacyEvidence] = useState<
    Record<string, { reference: string; note: string }>
  >({});
  const [recoveryDrafts, setRecoveryDrafts] = useState<
    Record<string, { amount: string; reference: string; note: string }>
  >({});

  const mutate = async (action: () => Promise<unknown>, onSuccess?: () => void) => {
    try {
      await action();
      onSuccess?.();
      onChanged();
    } catch (error) {
      onError(getErrorMessage(error, t('Refund action could not be recorded.')));
    }
  };

  const committedRefundTotal = refunds
    .filter((refund) => refund.status === 'INITIATED' || refund.status === 'COMPLETED')
    .reduce((sum, refund) => sum + refund.amount, 0);
  const hasActiveOrCompletedRefund =
    refunds.some((refund) => refund.status === 'INITIATED' || refund.status === 'COMPLETED') ||
    Boolean(
      occurrence.refunds?.some(
        (refund) => refund.status === 'INITIATED' || refund.status === 'COMPLETED',
      ),
    );
  const remainingRefundable =
    occurrence.totalPrice != null ? Math.max(0, occurrence.totalPrice - committedRefundTotal) : null;
  const refundExceedsRemaining =
    remainingRefundable != null &&
    refundAmount !== '' &&
    amount(refundAmount) > remainingRefundable;
  const hasPendingHold =
    Boolean(occurrence.payout?.heldForRefund) ||
    Boolean(
      occurrence.refunds?.some(
        (refund) =>
          refund.status === 'INITIATED' ||
          (refund.status === 'COMPLETED' && refund.inspectorPayoutReduction == null),
      ),
    );
  const isPayoutPaid = occurrence.payout?.status === 'PAID';
  const buildAutoRequestReference = () =>
    `REF-${occurrenceId.slice(0, 6).toUpperCase()}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const updateAllocation = (
    current: Record<string, Allocation>,
    id: string,
    key: keyof Allocation,
    value: string,
  ) =>
    setLegacyAllocations({
      ...current,
      [id]: { ...(current[id] ?? emptyAllocation()), [key]: value },
    });

  const cardSx = {
    p: 2,
    borderRadius: '10px',
    border: '1px solid',
    borderColor: 'divider',
    bgcolor: isDark ? 'rgba(255, 255, 255, 0.02)' : '#FAFAFB',
  } as const;

  const twoColGridSx = {
    display: 'grid',
    gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
    gap: 1.5,
  } as const;

  return (
    <Stack spacing={2}>
      {finance.isError && (
        <Alert severity="error" sx={{ borderRadius: '8px' }}>
          {t('Refund and receivable ledger could not be loaded. Retry by refreshing the occurrence.')}
        </Alert>
      )}
      {hasPendingHold && (
        <Alert severity="warning" sx={{ borderRadius: '8px' }}>
          {t('Inspector payout is on hold until pending refunds are resolved.')}
        </Alert>
      )}

      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'text.primary' }}>
        {t('Record refund')}
      </Typography>

      {!hasActiveOrCompletedRefund && (
        <Box sx={cardSx}>
          <Stack spacing={1.5}>
            <TextField
              size="small"
              fullWidth
              type="number"
              label={t('Refund amount')}
              value={refundAmount}
              error={refundExceedsRemaining || (refundAmount !== '' && amount(refundAmount) <= 0)}
              helperText={
                refundExceedsRemaining
                  ? t(
                      'The refund amount exceeds the captured payment or the remaining refundable amount.',
                    )
                  : remainingRefundable != null
                    ? `${t('Remaining refundable')}: ${formatNumber(Math.round(remainingRefundable))} ₫`
                    : undefined
              }
              onChange={(e) => setRefundAmount(e.target.value)}
            />
            <TextField
              size="small"
              fullWidth
              multiline
              minRows={2}
              label={t('Reason')}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />

            <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
              <LoadingButton
                size="small"
                variant="contained"
                loading={initiate.isPending}
                disabled={
                  !finance.data ||
                  !refundAmount ||
                  amount(refundAmount) <= 0 ||
                  refundExceedsRemaining ||
                  !reason.trim()
                }
                onClick={() =>
                  mutate(
                    () =>
                      initiate.mutateAsync({
                        amount: amount(refundAmount),
                        requestReference: buildAutoRequestReference(),
                        reasonCode: '',
                        serviceStage: '',
                        reason: reason.trim(),
                        contractClauseReference: '',
                        evidenceReference: '',
                        inspectorReceivableAmount: 0,
                        platformAbsorbedAmount: isPayoutPaid ? amount(refundAmount) : 0,
                      }),
                    () => {
                      setRefundAmount('');
                      setReason('');
                    },
                  )
                }
                sx={{
                  textTransform: 'none',
                  fontWeight: 600,
                  borderRadius: '8px',
                  boxShadow: 'none',
                }}
              >
                {t('Initiate refund')}
              </LoadingButton>
            </Box>
          </Stack>
        </Box>
      )}

      {enabled &&
        refunds.map((refund) => (
          <Box key={refund.id} sx={cardSx}>
            <Stack spacing={1.5}>
              <Typography
                variant="body2"
                sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
              >
                {t('Refund')} · {refund.status} · {formatNumber(Math.round(refund.amount))} ₫
              </Typography>

              {refund.status === 'INITIATED' && (
                <>
                  {refund.reason && (
                    <Typography variant="caption" color="text.secondary">
                      {refund.reason}
                    </Typography>
                  )}

                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                    <TextField
                      size="small"
                      fullWidth
                      label={t('Transfer reference')}
                      placeholder="FT-REF-001"
                      value={externalReferences[refund.id] ?? ''}
                      onChange={(e) =>
                        setExternalReferences({
                          ...externalReferences,
                          [refund.id]: e.target.value,
                        })
                      }
                    />
                    <CompleteButton
                      requestId={requestId}
                      occurrenceId={occurrenceId}
                      refundId={refund.id}
                      expectedAmount={refund.amount}
                      reference={externalReferences[refund.id] ?? ''}
                      run={(action) =>
                        mutate(action, () =>
                          setExternalReferences((prev) => ({ ...prev, [refund.id]: '' })),
                        )
                      }
                      t={t}
                    />
                    <Button
                      size="small"
                      color="error"
                      variant="outlined"
                      onClick={() => {
                        setDeletingRefundId(refund.id);
                        setDeleteReason('');
                      }}
                      sx={{
                        textTransform: 'none',
                        fontWeight: 600,
                        borderRadius: '8px',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                      }}
                    >
                      {t('Delete')}
                    </Button>
                  </Stack>
                </>
              )}

              {refund.status === 'COMPLETED' && refund.inspectorPayoutReduction != null && (
                <Typography variant="caption" color="text.secondary">
                  {[refund.reference, refund.reason].filter(Boolean).join(' · ')}
                </Typography>
              )}

              {refund.status === 'CANCELLED' && refund.cancellationReason && (
                <Typography variant="caption" color="text.secondary">
                  {refund.cancellationReason}
                </Typography>
              )}

              {refund.status === 'COMPLETED' && refund.inspectorPayoutReduction == null && (
                <>
                  <Typography variant="caption" color="text.secondary">
                    {t('3. Reconcile this legacy refund only, using its own source evidence.')}
                  </Typography>
                  <Box sx={twoColGridSx}>
                    {fields.map(([key, label]) => (
                      <TextField
                        key={key}
                        size="small"
                        fullWidth
                        type="number"
                        label={t(label)}
                        value={legacyAllocations[refund.id]?.[key] ?? ''}
                        onChange={(e) =>
                          updateAllocation(legacyAllocations, refund.id, key, e.target.value)
                        }
                      />
                    ))}
                    <TextField
                      size="small"
                      fullWidth
                      type="number"
                      label={t('Inspector receivable plan')}
                      value={legacyPlans[refund.id]?.receivable ?? ''}
                      onChange={(e) =>
                        setLegacyPlans({
                          ...legacyPlans,
                          [refund.id]: {
                            receivable: e.target.value,
                            absorbed: legacyPlans[refund.id]?.absorbed ?? '',
                          },
                        })
                      }
                    />
                    <TextField
                      size="small"
                      fullWidth
                      type="number"
                      label={t('Platform absorbed plan')}
                      value={legacyPlans[refund.id]?.absorbed ?? ''}
                      onChange={(e) =>
                        setLegacyPlans({
                          ...legacyPlans,
                          [refund.id]: {
                            receivable: legacyPlans[refund.id]?.receivable ?? '',
                            absorbed: e.target.value,
                          },
                        })
                      }
                    />
                    <TextField
                      size="small"
                      fullWidth
                      label={t('Evidence reference')}
                      value={legacyEvidence[refund.id]?.reference ?? ''}
                      onChange={(e) =>
                        setLegacyEvidence({
                          ...legacyEvidence,
                          [refund.id]: {
                            reference: e.target.value,
                            note: legacyEvidence[refund.id]?.note ?? '',
                          },
                        })
                      }
                    />
                    <TextField
                      size="small"
                      fullWidth
                      label={t('Reconciliation note')}
                      value={legacyEvidence[refund.id]?.note ?? ''}
                      onChange={(e) =>
                        setLegacyEvidence({
                          ...legacyEvidence,
                          [refund.id]: {
                            reference: legacyEvidence[refund.id]?.reference ?? '',
                            note: e.target.value,
                          },
                        })
                      }
                    />
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <LegacyButton
                      requestId={requestId}
                      occurrenceId={occurrenceId}
                      refundId={refund.id}
                      expectedAmount={refund.amount}
                      allocation={legacyAllocations[refund.id] ?? emptyAllocation()}
                      plan={legacyPlans[refund.id] ?? { receivable: '', absorbed: '' }}
                      evidence={legacyEvidence[refund.id] ?? { reference: '', note: '' }}
                      run={mutate}
                      t={t}
                    />
                  </Box>
                </>
              )}
            </Stack>
          </Box>
        ))}

      {enabled &&
        receivables.map((receivable) => {
          const draft = recoveryDrafts[receivable.id] ?? {
            amount: '',
            reference: '',
            note: '',
          };
          return (
            <Box key={receivable.id} sx={cardSx}>
              <Stack spacing={1.25}>
                <Typography
                  variant="body2"
                  sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                >
                  {t('Inspector receivable')} · {t('outstanding')}{' '}
                  {formatNumber(Math.round(receivable.outstandingAmount))} ₫
                </Typography>
                <Box sx={twoColGridSx}>
                  <TextField
                    size="small"
                    fullWidth
                    type="number"
                    label={t('Recovery amount')}
                    value={draft.amount}
                    error={
                      draft.amount !== '' &&
                      (amount(draft.amount) <= 0 ||
                        amount(draft.amount) > receivable.outstandingAmount)
                    }
                    helperText={
                      draft.amount !== '' && amount(draft.amount) > receivable.outstandingAmount
                        ? t('Recovery amount cannot exceed the outstanding receivable balance.')
                        : undefined
                    }
                    onChange={(e) =>
                      setRecoveryDrafts({
                        ...recoveryDrafts,
                        [receivable.id]: { ...draft, amount: e.target.value },
                      })
                    }
                  />
                  <TextField
                    size="small"
                    fullWidth
                    label={t('Collection reference')}
                    value={draft.reference}
                    onChange={(e) =>
                      setRecoveryDrafts({
                        ...recoveryDrafts,
                        [receivable.id]: { ...draft, reference: e.target.value },
                      })
                    }
                  />
                  <Box sx={{ gridColumn: { sm: '1 / -1' } }}>
                    <TextField
                      size="small"
                      fullWidth
                      label={t('Note')}
                      value={draft.note}
                      onChange={(e) =>
                        setRecoveryDrafts({
                          ...recoveryDrafts,
                          [receivable.id]: { ...draft, note: e.target.value },
                        })
                      }
                    />
                  </Box>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <RecoveryButton
                    requestId={requestId}
                    occurrenceId={occurrenceId}
                    receivableId={receivable.id}
                    outstandingAmount={receivable.outstandingAmount}
                    draft={draft}
                    run={mutate}
                    t={t}
                  />
                </Box>
                {receivable.recoveries.map((row) => (
                  <Typography key={row.id} variant="caption" color="text.secondary">
                    {t('Recovered')} {formatNumber(Math.round(row.amount))} ₫ ·{' '}
                    {row.externalReference} · {row.recordedAt}
                  </Typography>
                ))}
              </Stack>
            </Box>
          );
        })}

      {deletingRefundId && (
        <DeleteRefundDialog
          requestId={requestId}
          occurrenceId={occurrenceId}
          refundId={deletingRefundId}
          reason={deleteReason}
          onReasonChange={setDeleteReason}
          onClose={() => {
            setDeletingRefundId(null);
            setDeleteReason('');
          }}
          run={(action) =>
            mutate(action, () => {
              setDeletingRefundId(null);
              setDeleteReason('');
            })
          }
          t={t}
        />
      )}
    </Stack>
  );
}

function CompleteButton({
  requestId,
  occurrenceId,
  refundId,
  expectedAmount,
  reference,
  run,
  t,
}: {
  requestId: string;
  occurrenceId: string;
  refundId: string;
  expectedAmount: number;
  reference: string;
  run: (action: () => Promise<unknown>) => Promise<void>;
  t: (key: string) => string;
}) {
  const complete = useCompleteOccurrenceRefund(requestId, occurrenceId, refundId);
  return (
    <LoadingButton
      size="small"
      variant="contained"
      loading={complete.isPending}
      disabled={!reference.trim()}
      onClick={() =>
        run(() =>
          complete.mutateAsync({
            inspectorPayoutReduction: 0,
            platformCommissionAdjustment: 0,
            platformAbsorbedAmount: expectedAmount,
            externalReference: reference.trim(),
          }),
        )
      }
      sx={{
        textTransform: 'none',
        fontWeight: 600,
        borderRadius: '8px',
        whiteSpace: 'nowrap',
        flexShrink: 0,
        boxShadow: 'none',
      }}
    >
      {t('Complete refund')}
    </LoadingButton>
  );
}

function DeleteRefundDialog({
  requestId,
  occurrenceId,
  refundId,
  reason,
  onReasonChange,
  onClose,
  run,
  t,
}: {
  requestId: string;
  occurrenceId: string;
  refundId: string;
  reason: string;
  onReasonChange: (value: string) => void;
  onClose: () => void;
  run: (action: () => Promise<unknown>) => Promise<void>;
  t: (key: string) => string;
}) {
  const cancel = useCancelOccurrenceRefund(requestId, occurrenceId, refundId);
  return (
    <Dialog open onClose={() => !cancel.isPending && onClose()} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 700, fontSize: '1rem' }}>
        {t('Delete refund request')}
      </DialogTitle>
      <DialogContent sx={{ pt: '8px !important' }}>
        <TextField
          autoFocus
          size="small"
          fullWidth
          multiline
          minRows={2}
          label={t('Reason for deletion')}
          value={reason}
          onChange={(e) => onReasonChange(e.target.value)}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button
          size="small"
          onClick={onClose}
          disabled={cancel.isPending}
          sx={{ textTransform: 'none', fontWeight: 600 }}
        >
          {t('Cancel')}
        </Button>
        <LoadingButton
          size="small"
          color="error"
          variant="contained"
          loading={cancel.isPending}
          disabled={!reason.trim()}
          onClick={() => run(() => cancel.mutateAsync({ reason: reason.trim() }))}
          sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px', boxShadow: 'none' }}
        >
          {t('Confirm delete')}
        </LoadingButton>
      </DialogActions>
    </Dialog>
  );
}

function LegacyButton({
  requestId,
  occurrenceId,
  refundId,
  expectedAmount,
  allocation,
  plan,
  evidence,
  run,
  t,
}: {
  requestId: string;
  occurrenceId: string;
  refundId: string;
  expectedAmount: number;
  allocation: Allocation;
  plan: { receivable: string; absorbed: string };
  evidence: { reference: string; note: string };
  run: (action: () => Promise<unknown>) => Promise<void>;
  t: (key: string) => string;
}) {
  const reconcile = useReconcileRefundAllocation(requestId, occurrenceId, refundId);
  const hasBlank = fields.some(([key]) => allocation[key] === '');
  const hasNegative =
    fields.some(([key]) => allocation[key] !== '' && amount(allocation[key]) < 0) ||
    (plan.receivable !== '' && amount(plan.receivable) < 0) ||
    (plan.absorbed !== '' && amount(plan.absorbed) < 0);
  const totalAllocated = fields.reduce((sum, [key]) => sum + amount(allocation[key]), 0);
  const sumMismatch = !hasBlank && Math.abs(totalAllocated - expectedAmount) > 0.01;
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={1.25}
      sx={{ alignItems: { sm: 'center' }, justifyContent: 'flex-end', width: '100%' }}
    >
      {(hasNegative || sumMismatch) && (
        <Typography variant="caption" color="error.main" sx={{ fontWeight: 600 }}>
          {hasNegative
            ? 'Allocation and plan amounts cannot be negative.'
            : `3-way allocation sum (${Math.round(totalAllocated).toLocaleString()} ₫) must equal refund amount (${Math.round(expectedAmount).toLocaleString()} ₫).`}
        </Typography>
      )}
      <LoadingButton
        size="small"
        variant="outlined"
        loading={reconcile.isPending}
        disabled={
          hasBlank ||
          hasNegative ||
          sumMismatch ||
          !plan.receivable ||
          !plan.absorbed ||
          !evidence.reference.trim() ||
          !evidence.note.trim()
        }
        onClick={() =>
          run(() =>
            reconcile.mutateAsync({
              ...allocationPayload(allocation),
              inspectorReceivableAmount: amount(plan.receivable),
              platformAbsorbedPlanAmount: amount(plan.absorbed),
              reconciliationReference: evidence.reference.trim(),
              note: evidence.note.trim(),
            }),
          )
        }
        sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px', whiteSpace: 'nowrap' }}
      >
        {t('Reconcile legacy allocation')}
      </LoadingButton>
    </Stack>
  );
}

function RecoveryButton({
  requestId,
  occurrenceId,
  receivableId,
  outstandingAmount,
  draft,
  run,
  t,
}: {
  requestId: string;
  occurrenceId: string;
  receivableId: string;
  outstandingAmount: number;
  draft: { amount: string; reference: string; note: string };
  run: (action: () => Promise<unknown>) => Promise<void>;
  t: (key: string) => string;
}) {
  const recovery = useRecordReceivableRecovery(requestId, occurrenceId, receivableId);
  return (
    <LoadingButton
      size="small"
      variant="outlined"
      loading={recovery.isPending}
      disabled={
        !draft.amount ||
        amount(draft.amount) <= 0 ||
        amount(draft.amount) > outstandingAmount ||
        !draft.reference.trim() ||
        !draft.note.trim()
      }
      onClick={() =>
        run(() =>
          recovery.mutateAsync({
            amount: amount(draft.amount),
            externalReference: draft.reference.trim(),
            note: draft.note.trim(),
          }),
        )
      }
      sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px', whiteSpace: 'nowrap' }}
    >
      {t('Record recovery')}
    </LoadingButton>
  );
}
