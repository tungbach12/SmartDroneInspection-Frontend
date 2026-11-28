import { useState } from 'react';
import { Alert, Box, Button, Stack, TextField, Typography } from '@mui/material';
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
  ['vatAdjustment', 'VAT adjustment'],
  ['tncnAdjustment', 'TNCN adjustment'],
  ['platformAbsorbedAmount', 'Platform absorbed amount'],
] as const;
type Allocation = Record<(typeof fields)[number][0], string>;
const emptyAllocation = (): Allocation => ({
  inspectorPayoutReduction: '',
  platformCommissionAdjustment: '',
  vatAdjustment: '',
  tncnAdjustment: '',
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
  const [requestReference, setRequestReference] = useState('');
  const [reason, setReason] = useState('');
  const [reasonCode, setReasonCode] = useState('');
  const [serviceStage, setServiceStage] = useState('');
  const [contractClauseReference, setContractClauseReference] = useState('');
  const [evidenceReference, setEvidenceReference] = useState('');
  const [receivablePlan, setReceivablePlan] = useState('');
  const [absorbedPlan, setAbsorbedPlan] = useState('');
  const [completionAllocations, setCompletionAllocations] = useState<Record<string, Allocation>>(
    {},
  );
  const [externalReferences, setExternalReferences] = useState<Record<string, string>>({});
  const [cancelReasons, setCancelReasons] = useState<Record<string, string>>({});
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

  const mutate = async (action: () => Promise<unknown>) => {
    try {
      await action();
      onChanged();
    } catch (error) {
      onError(getErrorMessage(error, 'Refund action could not be recorded.'));
    }
  };
  const committedRefundTotal = refunds
    .filter((refund) => refund.status === 'INITIATED' || refund.status === 'COMPLETED')
    .reduce((sum, refund) => sum + refund.amount, 0);
  const remainingRefundable =
    occurrence.totalPrice != null ? Math.max(0, occurrence.totalPrice - committedRefundTotal) : null;
  const refundExceedsRemaining =
    remainingRefundable != null &&
    refundAmount !== '' &&
    amount(refundAmount) > remainingRefundable;
  const paidPayoutPlanInvalid =
    occurrence.payout?.status === 'PAID' &&
    (receivablePlan === '' ||
      absorbedPlan === '' ||
      amount(receivablePlan) < 0 ||
      amount(absorbedPlan) < 0 ||
      Math.abs(amount(receivablePlan) + amount(absorbedPlan) - amount(refundAmount)) > 0.01);
  const updateAllocation = (
    setter: typeof setCompletionAllocations,
    current: Record<string, Allocation>,
    id: string,
    key: keyof Allocation,
    value: string,
  ) => setter({ ...current, [id]: { ...(current[id] ?? emptyAllocation()), [key]: value } });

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
          Refund and receivable ledger could not be loaded. Retry by refreshing the occurrence.
        </Alert>
      )}
      {(occurrence.payout?.heldForRefund ||
        occurrence.refunds?.some(
          (refund) =>
            refund.status === 'INITIATED' ||
            (refund.status === 'COMPLETED' && refund.inspectorPayoutReduction == null),
        )) && (
        <Alert severity="warning" sx={{ borderRadius: '8px' }}>
          Inspector payout is on hold until all pending transfers are completed/cancelled and legacy
          allocations are reconciled.
        </Alert>
      )}

      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'text.primary' }}>
        {t('Refund workflow (external transfers are manual)')}
      </Typography>

      <Box sx={cardSx}>
        <Stack spacing={1.75}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary' }}>
              {t('1. Initiate refund — creates the payout hold before transfer')}
            </Typography>
            <Button
              size="small"
              variant="text"
              onClick={() => {
                const maxAmt = remainingRefundable ?? occurrence.totalPrice ?? 500000;
                const sampleAmt = Math.max(
                  1000,
                  Math.min(maxAmt, Math.round((maxAmt * 0.1) / 1000) * 1000 || Math.round(maxAmt)),
                );
                const suffix = String(Date.now()).slice(-6);
                setRefundAmount(String(sampleAmt));
                setRequestReference(`REF-REQ-${suffix}`);
                setReasonCode('SERVICE_NOT_CONFORMING');
                setServiceStage('AFTER_CUSTOMER_ACCEPTANCE');
                setContractClauseReference('Clause 7.2');
                setEvidenceReference(`EV-REF-${suffix}`);
                setReason('Partial service adjustment verified against inspection deliverable.');
                if (occurrence.payout?.status === 'PAID') {
                  setReceivablePlan('0');
                  setAbsorbedPlan(String(sampleAmt));
                }
              }}
              sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.75rem', minWidth: 0, px: 1 }}
            >
              {t('Quick fill')}
            </Button>
          </Stack>
          <Alert severity="info" sx={{ borderRadius: '8px' }}>
            The amount is entered from the signed service contract and supporting records. This
            screen does not calculate a statutory refund rate, tax adjustment, or legal entitlement.
          </Alert>

          <Box sx={twoColGridSx}>
            <TextField
              size="small"
              fullWidth
              type="number"
              label="Refund amount (per contract)"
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
              label="Request reference"
              value={requestReference}
              onChange={(e) => setRequestReference(e.target.value)}
            />
            <TextField
              select
              size="small"
              fullWidth
              label="Reason code"
              value={reasonCode}
              onChange={(e) => setReasonCode(e.target.value)}
              slotProps={{ inputLabel: { shrink: true }, select: { native: true } }}
            >
              <option value="">{t('Select reason...')}</option>
              <option value="CUSTOMER_CANCELLATION">Customer cancellation</option>
              <option value="PROVIDER_UNABLE_TO_PERFORM">Provider unable to perform</option>
              <option value="WEATHER_OR_SAFETY">Weather or safety</option>
              <option value="SERVICE_NOT_CONFORMING">Service not conforming</option>
              <option value="CUSTOMER_DISPUTE">Customer dispute</option>
              <option value="DUPLICATE_OR_OVERCHARGE">Duplicate or overcharge</option>
              <option value="OTHER">Other</option>
            </TextField>
            <TextField
              select
              size="small"
              fullWidth
              label="Service stage"
              value={serviceStage}
              onChange={(e) => setServiceStage(e.target.value)}
              slotProps={{ inputLabel: { shrink: true }, select: { native: true } }}
            >
              <option value="">{t('Select stage...')}</option>
              <option value="BEFORE_DISPATCH">Before dispatch</option>
              <option value="AFTER_DISPATCH_BEFORE_FIELDWORK">Dispatched, before fieldwork</option>
              <option value="FIELDWORK_IN_PROGRESS">Fieldwork in progress</option>
              <option value="FIELDWORK_COMPLETED">Fieldwork completed</option>
              <option value="REPORT_PUBLISHED">Report published</option>
              <option value="AFTER_CUSTOMER_ACCEPTANCE">After customer acceptance</option>
              <option value="OTHER">Other</option>
            </TextField>
            <TextField
              size="small"
              fullWidth
              label="Contract clause/reference"
              value={contractClauseReference}
              onChange={(e) => setContractClauseReference(e.target.value)}
            />
            <TextField
              size="small"
              fullWidth
              label="Supporting evidence reference"
              value={evidenceReference}
              onChange={(e) => setEvidenceReference(e.target.value)}
            />
            <Box sx={{ gridColumn: { sm: '1 / -1' } }}>
              <TextField
                size="small"
                fullWidth
                multiline
                minRows={2}
                label="Case details / reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </Box>
            {occurrence.payout?.status === 'PAID' && (
              <>
                <TextField
                  size="small"
                  fullWidth
                  type="number"
                  label="Inspector receivable plan"
                  value={receivablePlan}
                  error={receivablePlan !== '' && amount(receivablePlan) < 0}
                  onChange={(e) => setReceivablePlan(e.target.value)}
                />
                <TextField
                  size="small"
                  fullWidth
                  type="number"
                  label="Platform absorbed plan"
                  value={absorbedPlan}
                  error={
                    (absorbedPlan !== '' && amount(absorbedPlan) < 0) ||
                    (receivablePlan !== '' && absorbedPlan !== '' && paidPayoutPlanInvalid)
                  }
                  helperText={
                    receivablePlan !== '' && absorbedPlan !== '' && paidPayoutPlanInvalid
                      ? t(
                          'Receivable plan plus platform absorbed plan must be non-negative and equal the refund amount.',
                        )
                      : undefined
                  }
                  onChange={(e) => setAbsorbedPlan(e.target.value)}
                />
              </>
            )}
          </Box>

          <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
            <LoadingButton
              size="small"
              variant="outlined"
              loading={initiate.isPending}
              disabled={
                !finance.data ||
                !refundAmount ||
                amount(refundAmount) <= 0 ||
                refundExceedsRemaining ||
                !requestReference.trim() ||
                !reasonCode ||
                !serviceStage ||
                !contractClauseReference.trim() ||
                !evidenceReference.trim() ||
                !reason.trim() ||
                paidPayoutPlanInvalid
              }
              onClick={() =>
                mutate(() =>
                  initiate.mutateAsync({
                    amount: amount(refundAmount),
                    requestReference: requestReference.trim(),
                    reasonCode,
                    serviceStage,
                    reason: reason.trim(),
                    contractClauseReference: contractClauseReference.trim(),
                    evidenceReference: evidenceReference.trim(),
                    inspectorReceivableAmount:
                      occurrence.payout?.status === 'PAID' ? amount(receivablePlan) : 0,
                    platformAbsorbedAmount:
                      occurrence.payout?.status === 'PAID' ? amount(absorbedPlan) : 0,
                  }),
                )
              }
              sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
            >
              {t('Initiate refund')}
            </LoadingButton>
          </Box>
        </Stack>
      </Box>

      {enabled &&
        refunds.map((refund) => (
          <Box key={refund.id} sx={cardSx}>
            <Stack spacing={1.5}>
              <Typography
                variant="body2"
                sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
              >
                Refund {refund.requestReference ?? refund.id} · {refund.status} ·{' '}
                {formatNumber(Math.round(refund.amount))} ₫ · {refund.reasonCode ?? 'Legacy'} /{' '}
                {refund.serviceStage ?? '—'}
              </Typography>
              {refund.status === 'INITIATED' && (
                <>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                    <Typography variant="caption" color="text.secondary">
                      2. Transfer externally, then record the transfer evidence and accounting
                      allocation.
                    </Typography>
                    <Button
                      size="small"
                      variant="text"
                      onClick={() => {
                        const suffix = String(Date.now()).slice(-6);
                        setCompletionAllocations({
                          ...completionAllocations,
                          [refund.id]: {
                            inspectorPayoutReduction: '0',
                            platformCommissionAdjustment: '0',
                            vatAdjustment: '0',
                            tncnAdjustment: '0',
                            platformAbsorbedAmount: String(refund.amount),
                          },
                        });
                        setExternalReferences({
                          ...externalReferences,
                          [refund.id]: `FT-REF-${suffix}`,
                        });
                      }}
                      sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.75rem', minWidth: 0, px: 1 }}
                    >
                      {t('Quick fill')}
                    </Button>
                  </Stack>
                  <Box sx={twoColGridSx}>
                    {fields.map(([key, label]) => (
                      <TextField
                        key={key}
                        size="small"
                        fullWidth
                        type="number"
                        label={label}
                        value={completionAllocations[refund.id]?.[key] ?? ''}
                        onChange={(e) =>
                          updateAllocation(
                            setCompletionAllocations,
                            completionAllocations,
                            refund.id,
                            key,
                            e.target.value,
                          )
                        }
                      />
                    ))}
                    <TextField
                      size="small"
                      fullWidth
                      label="External transfer reference"
                      value={externalReferences[refund.id] ?? ''}
                      onChange={(e) =>
                        setExternalReferences({
                          ...externalReferences,
                          [refund.id]: e.target.value,
                        })
                      }
                    />
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <CompleteButton
                      requestId={requestId}
                      occurrenceId={occurrenceId}
                      refundId={refund.id}
                      expectedAmount={refund.amount}
                      allocation={completionAllocations[refund.id] ?? emptyAllocation()}
                      reference={externalReferences[refund.id] ?? ''}
                      run={mutate}
                    />
                  </Box>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                    <TextField
                      size="small"
                      fullWidth
                      label="Cancellation reason (only if not transferred)"
                      value={cancelReasons[refund.id] ?? ''}
                      onChange={(e) =>
                        setCancelReasons({ ...cancelReasons, [refund.id]: e.target.value })
                      }
                    />
                    <CancelButton
                      requestId={requestId}
                      occurrenceId={occurrenceId}
                      refundId={refund.id}
                      reason={cancelReasons[refund.id] ?? ''}
                      run={mutate}
                    />
                  </Stack>
                </>
              )}
              {enabled && refund.status === 'COMPLETED' && refund.inspectorPayoutReduction == null && (
                <>
                  <Typography variant="caption" color="text.secondary">
                    3. Reconcile this legacy refund only, using its own source evidence.
                  </Typography>
                  <Box sx={twoColGridSx}>
                    {fields.map(([key, label]) => (
                      <TextField
                        key={key}
                        size="small"
                        fullWidth
                        type="number"
                        label={label}
                        value={legacyAllocations[refund.id]?.[key] ?? ''}
                        onChange={(e) =>
                          updateAllocation(
                            setLegacyAllocations,
                            legacyAllocations,
                            refund.id,
                            key,
                            e.target.value,
                          )
                        }
                      />
                    ))}
                    <TextField
                      size="small"
                      fullWidth
                      type="number"
                      label="Inspector receivable plan"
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
                      label="Platform absorbed plan"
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
                      label="Evidence reference"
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
                      label="Reconciliation note"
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
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                  <Typography
                    variant="body2"
                    sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                  >
                    Inspector receivable · outstanding{' '}
                    {formatNumber(Math.round(receivable.outstandingAmount))} ₫
                  </Typography>
                  <Button
                    size="small"
                    variant="text"
                    onClick={() => {
                      const suffix = String(Date.now()).slice(-6);
                      setRecoveryDrafts({
                        ...recoveryDrafts,
                        [receivable.id]: {
                          amount: String(receivable.outstandingAmount),
                          reference: `REC-${suffix}`,
                          note: 'Inspector transferred recovery balance via bank wire.',
                        },
                      });
                    }}
                    sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.75rem', minWidth: 0, px: 1 }}
                  >
                    {t('Quick fill')}
                  </Button>
                </Stack>
                <Box sx={twoColGridSx}>
                  <TextField
                    size="small"
                    fullWidth
                    type="number"
                    label="Recovery amount"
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
                    label="Collection reference"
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
                      label="Note"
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
                  />
                </Box>
                {receivable.recoveries.map((row) => (
                  <Typography key={row.id} variant="caption" color="text.secondary">
                    Recovered {formatNumber(Math.round(row.amount))} ₫ · {row.externalReference} ·{' '}
                    {row.recordedAt}
                  </Typography>
                ))}
              </Stack>
            </Box>
          );
        })}
    </Stack>
  );
}

function CompleteButton({
  requestId,
  occurrenceId,
  refundId,
  expectedAmount,
  allocation,
  reference,
  run,
}: {
  requestId: string;
  occurrenceId: string;
  refundId: string;
  expectedAmount: number;
  allocation: Allocation;
  reference: string;
  run: (action: () => Promise<unknown>) => Promise<void>;
}) {
  const complete = useCompleteOccurrenceRefund(requestId, occurrenceId, refundId);
  const hasBlank = fields.some(([key]) => allocation[key] === '');
  const hasNegative = fields.some(([key]) => allocation[key] !== '' && amount(allocation[key]) < 0);
  const totalAllocated = fields.reduce((sum, [key]) => sum + amount(allocation[key]), 0);
  const sumMismatch = !hasBlank && Math.abs(totalAllocated - expectedAmount) > 0.01;
  const disabled = hasBlank || hasNegative || sumMismatch || !reference.trim();
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ alignItems: { sm: 'center' }, justifyContent: 'flex-end', width: '100%' }}>
      {(hasNegative || sumMismatch) && (
        <Typography variant="caption" color="error.main" sx={{ fontWeight: 600 }}>
          {hasNegative
            ? 'Allocation amounts cannot be negative.'
            : `5-way allocation sum (${Math.round(totalAllocated).toLocaleString()} ₫) must equal refund amount (${Math.round(expectedAmount).toLocaleString()} ₫).`}
        </Typography>
      )}
      <LoadingButton
        size="small"
        variant="outlined"
        loading={complete.isPending}
        disabled={disabled}
        onClick={() =>
          run(() =>
            complete.mutateAsync({
              ...allocationPayload(allocation),
              externalReference: reference.trim(),
            }),
          )
        }
        sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px', whiteSpace: 'nowrap' }}
      >
        Record completed transfer
      </LoadingButton>
    </Stack>
  );
}

function CancelButton({
  requestId,
  occurrenceId,
  refundId,
  reason,
  run,
}: {
  requestId: string;
  occurrenceId: string;
  refundId: string;
  reason: string;
  run: (action: () => Promise<unknown>) => Promise<void>;
}) {
  const cancel = useCancelOccurrenceRefund(requestId, occurrenceId, refundId);
  return (
    <LoadingButton
      size="small"
      color="error"
      variant="outlined"
      loading={cancel.isPending}
      disabled={!reason.trim()}
      onClick={() => run(() => cancel.mutateAsync({ reason: reason.trim() }))}
      sx={{
        textTransform: 'none',
        fontWeight: 600,
        borderRadius: '8px',
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}
    >
      Cancel untransferred refund
    </LoadingButton>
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
}: {
  requestId: string;
  occurrenceId: string;
  refundId: string;
  expectedAmount: number;
  allocation: Allocation;
  plan: { receivable: string; absorbed: string };
  evidence: { reference: string; note: string };
  run: (action: () => Promise<unknown>) => Promise<void>;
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
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ alignItems: { sm: 'center' }, justifyContent: 'flex-end', width: '100%' }}>
      {(hasNegative || sumMismatch) && (
        <Typography variant="caption" color="error.main" sx={{ fontWeight: 600 }}>
          {hasNegative
            ? 'Allocation and plan amounts cannot be negative.'
            : `5-way allocation sum (${Math.round(totalAllocated).toLocaleString()} ₫) must equal refund amount (${Math.round(expectedAmount).toLocaleString()} ₫).`}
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
        Reconcile legacy allocation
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
}: {
  requestId: string;
  occurrenceId: string;
  receivableId: string;
  outstandingAmount: number;
  draft: { amount: string; reference: string; note: string };
  run: (action: () => Promise<unknown>) => Promise<void>;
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
      Record recovery
    </LoadingButton>
  );
}
