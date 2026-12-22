import { useState } from 'react';
import { Alert, Button, Stack, TextField, Typography } from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { contractApi, type CollectionDetails, type CollectionPlan } from '@/features/contracts/api/contractApi';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getEffectiveNowMs } from '@/shared/utils/demoClock';

export const collectionKey = (request: string, occurrence: string) =>
  ['mf4-collection', request, occurrence] as const;

interface Props {
  requestId: string;
  occurrenceId: string;
  details: CollectionDetails;
  canEdit: boolean;
  paid: boolean;
  inspectorPaid: boolean;
}

export function CollectionPanel({ requestId, occurrenceId, details, canEdit, paid, inspectorPaid }: Props) {
  const { t, formatDateTime, locale } = useLocale();
  const client = useQueryClient();
  const [plan, setPlan] = useState('');
  const [owner, setOwner] = useState('');
  const [nextReview, setNextReview] = useState('');
  const save = useMutation({
    mutationFn: (input: CollectionPlan) => contractApi.saveCollectionPlan(requestId, occurrenceId, input),
    onSuccess: (response) => {
      client.setQueryData(collectionKey(requestId, occurrenceId), response);
      setPlan('');
      setOwner('');
      setNextReview('');
    },
  });
  const days = paid ? 0 : details.daysOverdue;
  const tomorrow = getEffectiveNowMs() + 86_400_000;
  const minDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(tomorrow);
  const hint = {
    READY: t('Inspector advance outstanding'),
    PENDING: t('Advance unconfirmed. Check the bank statement, SePay and transfer reference before proceeding.'),
    HELD: t('Advance available. Check refund reconciliation if applicable.'),
    MISSING_BANK: t('Advance blocked. Check the Inspector bank details.'),
    CONFLICT: t('Advance blocked. Check the order and payout eligibility.'),
    NONE: '',
  }[details.advanceStatus];

  const waiting = canEdit && !paid && !inspectorPaid && days < (details.advanceDays ?? 0);
  if (!days && !details.history.length && !waiting) return null;
  return (
    <Stack spacing={1.5} sx={{ my: 2 }}>
      {days > 0 && (
        <Alert severity={details.manualReconciliation ? 'error' : 'warning'}>
          <strong>{days === 1 ? t('1 day overdue') : t('{days} days overdue').replace('{days}', String(days))}</strong>
          {details.manualReconciliation && <> · {t('Long outstanding debt. Manual reconciliation required.')}</>}
        </Alert>
      )}
      {canEdit && days > 0 && !inspectorPaid && hint && (
        <Alert severity="warning">{hint} {details.orderCode && <strong>{details.orderCode}</strong>}</Alert>
      )}
      {waiting && (
        <Alert severity="info">
          {locale === 'vi' ? 'Có thể ứng cho Inspector từ ngày quá hạn thứ ' : 'Inspector advances start on overdue day '}
          {details.advanceDays}.
        </Alert>
      )}
      {canEdit && days >= (details.planDays ?? 15) && (
        <Stack component="form" spacing={1.5} onSubmit={(event) => {
          event.preventDefault();
          if (plan.trim() && owner.trim() && nextReview >= minDate && !save.isPending) {
            save.mutate({ plan: plan.trim(), owner: owner.trim(), nextReview });
          }
        }}>
          <TextField label={t('Collection plan')} multiline minRows={2} required value={plan}
            onChange={(event) => setPlan(event.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <TextField fullWidth label={t('Follow-up owner')} required value={owner}
              onChange={(event) => setOwner(event.target.value)} slotProps={{ htmlInput: { maxLength: 100 } }} />
            <TextField fullWidth label={t('Next review date')} required type="date" value={nextReview}
              onChange={(event) => setNextReview(event.target.value)}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: minDate } }} />
          </Stack>
          <Button type="submit" variant="outlined" disabled={save.isPending || !owner.trim() || !plan.trim() || nextReview < minDate}>
            {t('Save collection plan')}
          </Button>
          {save.isError && <Alert severity="error">{t('Could not save the collection plan. Refresh and check the outstanding balance.')}</Alert>}
        </Stack>
      )}
      {details.history.length > 0 && <Typography variant="subtitle2">{t('Collection history')}</Typography>}
      {details.history.map((entry, index) => (
        <Stack key={entry.at + index} spacing={0.5}>
          <Typography variant="caption" color="text.secondary">{formatDateTime(entry.at, { timeZone: 'Asia/Ho_Chi_Minh' })}</Typography>
          <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
            {entry.manual ? t('Sent for manual reconciliation') : entry.plan}
          </Typography>
          {!entry.manual && <Typography variant="body2">{entry.owner} · {t('Next review date')}: {entry.nextReview}</Typography>}
        </Stack>
      ))}
    </Stack>
  );
}
