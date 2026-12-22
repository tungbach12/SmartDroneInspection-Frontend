import { useState } from 'react';
import { Alert, Button, Stack, TextField } from '@mui/material';
import { useQueryClient } from '@tanstack/react-query';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { contractApi, type OccurrenceFinanceHistoryDetail } from '../api/contractApi';
import { TransferReceipt, type TransferProof } from './TransferReceipt';
import { money } from './finance/financeFormatters';

export function ManualPayout({ detail, refresh }: { detail: OccurrenceFinanceHistoryDetail; refresh: () => void }) {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const client = useQueryClient();
  const [proof,setProof] = useState<TransferProof | null>(null);
  const [reference,setReference] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const submit = async () => {
    if (!proof || busy || !reference.trim()) return;
    setBusy(true);
    try {
      await contractApi.recordOccurrencePayout(detail.requestId,detail.occurrenceId,{ payoutReference: reference.trim(), proof });
      void client.invalidateQueries({queryKey:['finance-timeline', detail.occurrenceId]});
      refresh();
    } catch (e) {
      setBusy(false);
      setError(getErrorMessage(e, vi ? 'Không thể ghi nhận khoản chi.' : 'Could not record payout.'));
    }
  };
  return <details><summary>{vi ? 'Ghi nhận đã chuyển khoản ngoài hệ thống' : 'Record external transfer'}</summary>
    <Stack spacing={2} sx={{mt:2}}>
      <Alert severity="warning">{vi ? 'Chỉ xác nhận khi đã chuyển đủ' : 'Confirm only after transferring'} {money(detail.inspectorNetPayout,locale,detail.currency)}</Alert>
      <TextField label={vi ? 'Mã chuyển khoản' : 'Transfer reference'} value={reference} onChange={e=>setReference(e.target.value)} />
      <TransferReceipt onChange={setProof} />
      {error && <Alert severity="error">{error}</Alert>}
      <Button disabled={!proof || !reference.trim() || busy} onClick={()=>void submit()}>{vi ? 'Xác nhận đã chi' : 'Record payout'}</Button>
    </Stack></details>;
}
