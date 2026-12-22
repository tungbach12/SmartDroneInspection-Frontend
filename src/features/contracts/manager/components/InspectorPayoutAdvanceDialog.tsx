import { TransferReceipt, type TransferProof } from '../../components/TransferReceipt';
import { useState, type FormEvent } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { contractApi } from '../../api/contractApi';

interface Props {
  requestId: string;
  occurrenceId: string;
  fullAmount: number;
  onClose: () => void;
  onRecorded: () => Promise<void>;
}

export function InspectorPayoutAdvanceDialog({ requestId, occurrenceId, fullAmount, onClose, onRecorded }: Props) {
  const { t, formatNumber } = useLocale();
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proof, setProof] = useState<TransferProof | null>(null);
  const valid = Number.isSafeInteger(fullAmount) && fullAmount > 0
    && reference.trim().length > 0 && reason.trim().length > 0;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !valid || !proof) return;
    setBusy(true);
    setError(null);
    try {
      await contractApi.recordOccurrencePayoutAdvance(requestId, occurrenceId, {
        proof, amount: fullAmount, payoutReference: reference.trim(), reason: reason.trim(),
      });
    } catch (err) {
      setError(getErrorMessage(err, t('Could not record advance payout.')));
      setBusy(false);
      return;
    }
    await onRecorded();
  }

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <form onSubmit={(event) => void submit(event)}>
        <DialogTitle>{t('Record advance payout')}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Alert severity="info">{t('Only record a transfer that has already been made. This does not transfer money or mark the Customer invoice as paid.')}</Alert>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              label={t('Advance amount (VND)')}
              value={`${formatNumber(fullAmount)} ₫`}
              slotProps={{ input: { readOnly: true } }}
              helperText={t('Full Inspector payout after the platform fee. Partial advances are not allowed.')}
            />
            <TextField required label={t('Transfer reference')} value={reference} onChange={(e) => setReference(e.target.value)} slotProps={{ htmlInput: { maxLength: 255 } }} />
            <TextField required label={t('Reason')} multiline minRows={2} value={reason} onChange={(e) => setReason(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
            <TransferReceipt onChange={setProof} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={onClose}>{t('Cancel')}</Button>
          <Button type="submit" disabled={busy || !valid || !proof} variant="contained">{t('Save advance payout')}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
