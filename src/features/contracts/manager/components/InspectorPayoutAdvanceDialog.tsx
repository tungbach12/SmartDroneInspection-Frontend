import { useState, type FormEvent } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { contractApi, type InspectorPayoutAdvanceReservation } from '../../api/contractApi';

interface Props {
  requestId: string;
  occurrenceId: string;
  reservation: InspectorPayoutAdvanceReservation | null | undefined;
  onClose: () => void;
  onChanged: () => Promise<void>;
}

export function InspectorPayoutAdvanceDialog({ requestId, occurrenceId, reservation, onClose, onChanged }: Props) {
  const { t, formatNumber } = useLocale();
  const [current, setCurrent] = useState(reservation);
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = reference.trim().length > 0 && reason.trim().length > 0;

  async function run(action: 'reserve' | 'record' | 'release') {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (action === 'reserve') {
        const result = await contractApi.reserveOccurrencePayoutAdvance(requestId, occurrenceId);
        const reserved = result.payout?.advanceReservation;
        if (!reserved) {
          throw new Error(t('Advance reservation was not returned. Reload and check before transferring money.'));
        }
        setCurrent(reserved);
      } else {
        if (!current) return;
        if (action === 'release') {
          await contractApi.cancelOccurrencePayoutAdvanceReservation(requestId, occurrenceId, current.id);
        } else {
          await contractApi.recordOccurrencePayoutAdvance(requestId, occurrenceId, {
            reservationId: current.id,
            amount: current.amount,
            payoutReference: reference.trim(),
            reason: reason.trim(),
          });
        }
      }
      await onChanged();
      if (action !== 'reserve') onClose();
    } catch (err) {
      setError(getErrorMessage(err, t('Could not update advance payout.')));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (current && valid && !confirmRelease) void run('record');
  }

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <form onSubmit={submit}>
        <DialogTitle>{t(current ? 'Record advance payout' : 'Reserve advance payout')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {!current && <Alert severity="info">{t('Reserve the advance before transferring any money. This blocks ordinary payout while you make or reconcile the transfer.')}</Alert>}
            {error && <Alert severity="error">{error}</Alert>}
            {current && (confirmRelease ? (
              <Alert severity="warning">{t('Release only after confirming that the transfer was not sent. Ordinary payout may become available again.')}</Alert>
            ) : (
              <>
                <Alert severity="info">{t('Only record a transfer that has already been made. This does not transfer money or mark the Customer invoice as paid.')}</Alert>
                <TextField
                  label={t('Advance amount (VND)')}
                  value={`${formatNumber(current.amount)} ₫`}
                  slotProps={{ input: { readOnly: true } }}
                  helperText={t('Full Inspector payout after the platform fee. Partial advances are not allowed.')}
                />
                <TextField required label={t('Transfer reference')} value={reference} onChange={(e) => setReference(e.target.value)} slotProps={{ htmlInput: { maxLength: 255 } }} />
                <TextField required label={t('Reason')} multiline minRows={2} value={reason} onChange={(e) => setReason(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
              </>
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={confirmRelease ? () => setConfirmRelease(false) : onClose}>{t(current && !confirmRelease ? 'Close' : 'Cancel')}</Button>
          {!current ? (
            <Button disabled={busy} onClick={() => void run('reserve')} variant="contained">{t('Reserve advance payout')}</Button>
          ) : confirmRelease ? (
            <Button disabled={busy} onClick={() => void run('release')} color="warning" variant="contained">{t('Confirm no transfer was made')}</Button>
          ) : (
            <>
              <Button disabled={busy} onClick={() => setConfirmRelease(true)} color="warning">{t('Release reservation')}</Button>
              <Button type="submit" disabled={busy || !valid} variant="contained">{t('Save advance payout')}</Button>
            </>
          )}
        </DialogActions>
      </form>
    </Dialog>
  );
}
