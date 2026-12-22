import { TransferReceipt, type TransferProof } from './TransferReceipt';
import { useState } from 'react';
import { Alert, Button, Divider, Stack, TextField, Typography } from '@mui/material';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { contractApi } from '../api/contractApi';
import { money } from './finance/financeFormatters';

type Props = {
  requestId: string;
  occurrenceId: string;
  customer?: boolean;
  actionsOnly?: boolean;
  onChanged?: () => void;
};

export function FullRefundPanel({ requestId, occurrenceId, customer, actionsOnly, onChanged }: Props) {
  const { locale, formatDateTime } = useLocale();
  const label = (vi: string, en: string) => locale === 'vi' ? vi : en;
  const client = useQueryClient();
  const [text, setText] = useState('');
  const [proof, setProof] = useState<TransferProof | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const review = useQuery({
    queryKey: ['refund-review', requestId, occurrenceId, customer ?? false],
    queryFn: () => contractApi.refundReview(requestId, occurrenceId),
    retry: false,
  });
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      setText('');
      setFiles([]);
      setProof(null);
      void client.invalidateQueries({ queryKey: ['finance-timeline', occurrenceId] });
      await review.refetch();
      void client.invalidateQueries({ queryKey: ['finance-history'] });
      void client.invalidateQueries({ queryKey: ['contracts'] });
      onChanged?.();
    } catch (err) {
      setError(getErrorMessage(err, label('Không thể cập nhật yêu cầu.', 'Could not update refund.')));
    } finally {
      setBusy(false);
    }
  };
  if (review.isError) return <Alert severity="error" action={<Button onClick={() => void review.refetch()}>
    {label('Thử lại', 'Retry')}</Button>}>{label('Không tải được thông tin hoàn tiền.', 'Could not load refunds.')}</Alert>;
  const data = review.data;
  if (!data) return null;
  const history = actionsOnly ? data.history.filter(row => !customer && ['REQUESTED','APPROVED'].includes(row.status)) : data.history;
  if (actionsOnly && !history.length && (!customer || (!data.eligible && data.history.length))) return null;
  const status = {
    REQUESTED: label('Chờ xét duyệt', 'Awaiting review'),
    APPROVED: label('Đã duyệt, chờ chuyển khoản', 'Approved, transfer pending'),
    REJECTED: label('Đã từ chối', 'Declined'),
    REFUNDED: label('Đã hoàn tiền', 'Refunded'),
  };
  return (
    <Stack spacing={1.5} sx={{ mt: 2, overflowWrap: 'anywhere' }}>
      <Divider />
      <Typography variant="subtitle2">{label('Hoàn toàn bộ kỳ kiểm định', 'Full refund for this inspection')}</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {history.map(row => (
        <Stack key={row.id} spacing={1.25}>
          <Typography sx={{ fontWeight: 600 }}>{status[row.status]} · {money(row.amount, locale)}</Typography>
          <Typography variant="caption">{formatDateTime(row.requestedAt)} · {row.requestReference.slice(0,13)}{row.requestReference.length>13?'…':''}</Typography>
          <Typography variant="body2">{row.reason}</Typography>
          {row.rejection && <Alert severity="warning">{row.rejection}</Alert>}
          {row.transferReference && <Typography>{label('Mã chuyển khoản', 'Transfer reference')} · {row.transferReference}</Typography>}
          {!customer && row.status === 'REQUESTED' && <>
            <Alert severity="info">{data.inspectorPaid
              ? label('Inspector đã nhận tiền. Công ty chịu toàn bộ khoản hoàn.', 'Inspector already paid. The platform covers the full refund.')
              : label('Sau khi hoàn tiền, công ty vẫn trả đủ thù lao cho Inspector.', 'The Inspector remains entitled to the full payout after the refund.')}
              {' '}{label('Xem bằng chứng nếu có trong trò chuyện hợp đồng theo mã trên.', 'Check the contract chat for evidence using the reference above.')}
            </Alert>
            <Button variant="contained" disabled={busy || !!text.trim()}
              onClick={() => void run(() => contractApi.approveRefund(requestId, occurrenceId, row.id))}>
              {label('Duyệt hoàn 100%', 'Approve full refund')}
            </Button>
            <TextField size="small" multiline label={label('Lý do nếu từ chối', 'Reason for declining')}
              value={text} onChange={e => setText(e.target.value)} slotProps={{ htmlInput: { maxLength: 2000 } }} />
            <Button color="error" disabled={busy || !text.trim()}
              onClick={() => void run(() => contractApi.cancelOccurrenceRefund(requestId, occurrenceId, row.id, text.trim()))}>
              {label('Từ chối yêu cầu', 'Decline request')}
            </Button>
          </>}
          {!customer && row.status === 'APPROVED' && <>
            <Alert severity="warning">{label('Chỉ xác nhận sau khi đã chuyển đủ tiền cho khách hàng qua ngân hàng.', 'Confirm only after transferring the full amount to the customer through your bank.')}</Alert>
            <TextField size="small" label={label('Mã chuyển khoản', 'Transfer reference')}
              value={text} onChange={e => setText(e.target.value)} slotProps={{ htmlInput: { maxLength: 255 } }} />
            <TransferReceipt refund onChange={setProof} />
            <Button variant="contained" disabled={busy || !proof || !text.trim()}
              onClick={() => void run(() => contractApi.completeOccurrenceRefund(requestId, occurrenceId, row.id, {
                inspectorPayoutReduction: 0, platformCommissionAdjustment: 0, platformAbsorbedAmount: 0,
                externalReference: text.trim(), proof: proof!,
              }))}>{label('Xác nhận đã chuyển đủ tiền', 'Confirm full transfer')}</Button>
          </>}
        </Stack>
      ))}
      {customer && data.eligible && <>
        <Typography variant="body2">{money(data.amount, locale)} · {label('Gửi trước', 'Apply before')} {data.deadline && formatDateTime(data.deadline)}</Typography>
        <TextField multiline minRows={2} required label={label('Lý do hoàn tiền', 'Refund reason')}
          value={text} onChange={e => setText(e.target.value)} slotProps={{ htmlInput: { maxLength: 2000 } }} />
        <Typography variant="caption">{label('Bằng chứng tùy chọn sẽ được gửi vào trò chuyện hợp đồng.', 'Optional evidence will be shared in the contract chat.')}</Typography>
        <input type="file" multiple disabled={busy} aria-label={label('Bằng chứng', 'Evidence')}
          onChange={e => setFiles(Array.from(e.target.files ?? []))} />
        <Button disabled={busy || !text.trim()} variant="outlined"
          onClick={() => void run(() => contractApi.requestFullRefund(requestId, occurrenceId, text.trim(), files))}>
          {label('Yêu cầu hoàn 100%', 'Request full refund')}
        </Button>
      </>}
      {!data.history.length && !data.eligible && <Typography variant="body2">
        {label('Không còn đủ điều kiện yêu cầu hoàn tiền.', 'This payment is no longer eligible for a refund request.')}
        {data.deadline && ' ' + label('Hạn gửi', 'Deadline') + ' · ' + formatDateTime(data.deadline)}
      </Typography>}
      {!customer && data.eligible && <Typography variant="body2">{label('Chưa có yêu cầu chờ duyệt.', 'No pending requests.')}</Typography>}
    </Stack>
  );
}
