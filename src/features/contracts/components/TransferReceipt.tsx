import { useEffect, useState } from 'react';
import { Alert, Stack, TextField, Typography } from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';

export interface TransferProof {
  bank?: string;
  accountNumber?: string;
  holder?: string;
  transferredAt: string;
  mediaType: string;
  content: string;
}

export function TransferReceipt({ refund, onChange }: {
  refund?: boolean;
  onChange: (value: TransferProof | null) => void;
}) {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const [bank, setBank] = useState('');
  const [holder, setHolder] = useState('');
  const [accountNumber, setNumber] = useState('');
  const [time, setTime] = useState('');
  const [file, setFile] = useState<File>();
  const [content, setContent] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!file) return;
    if (file.size > 5242880 || !file.size || !['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(file.type)) {
      setError(true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setContent(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => setError(true);
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);
  useEffect(() => {
    if (!file || !content || !time || (refund && (!bank.trim() || !holder.trim() || !accountNumber.trim()))) {
      onChange(null);
      return;
    }
    onChange({ content, mediaType: file.type, transferredAt: new Date(time).toISOString(),
      ...(refund ? { bank: bank.trim(), accountNumber: accountNumber.trim(), holder: holder.trim() } : {}) });
  }, [file, content, time, bank, holder, accountNumber, refund, onChange]);
  return (
    <Stack spacing={1.5}>
      {refund && <>
        <TextField size="small" required label={vi ? 'Ngân hàng nhận' : 'Recipient bank'} value={bank} onChange={e => setBank(e.target.value)} />
        <TextField size="small" required label={vi ? 'Số tài khoản nhận' : 'Recipient account'} value={accountNumber} onChange={e => setNumber(e.target.value)} />
        <TextField size="small" required label={vi ? 'Tên chủ tài khoản' : 'Account holder'} value={holder} onChange={e => setHolder(e.target.value)} />
      </>}
      <TextField size="small" required type="datetime-local" slotProps={{ inputLabel: { shrink: true } }}
        label={vi ? 'Thời điểm chuyển khoản' : 'Transfer time'} value={time} onChange={e => setTime(e.target.value)} />
      <Typography variant="caption">{vi ? 'Biên lai bắt buộc, ảnh hoặc PDF tối đa 5 MB' : 'Receipt required, image or PDF up to 5 MB'}</Typography>
      <input type="file" required aria-label={vi ? 'Biên lai' : 'Transfer receipt'} accept="image/jpeg,image/png,image/webp,application/pdf"
        onChange={e => { setContent(''); setError(false); setFile(e.target.files?.[0]); }} />
      {error && <Alert severity="error">{vi ? 'Kiểm tra loại và dung lượng tệp.' : 'Check file type and size.'}</Alert>}
    </Stack>
  );
}
