import { useState } from 'react';
import { Alert, Button, Stack, TextField, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import { useLocale } from '@/shared/i18n/LocaleProvider';

const path = '/contracts/requests/refund-window';

export function RefundWindowSetting() {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const [draft, setDraft] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  const policy = useQuery({
    queryKey: ['refund-window'],
    queryFn: async () => (await api.get<number>(path)).data,
    retry: false,
  });
  const value = draft ?? String(policy.data ?? '');
  const days = Number(value);
  const valid = Number.isInteger(days) && days >= 1 && days <= 365;
  const save = async () => {
    setSaving(true);
    setFailed(false);
    setSaved(false);
    try {
      await api.post(path, null, { params: { days } });
      await policy.refetch();
      setDraft(undefined);
      setSaved(true);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Stack spacing={2} sx={{ p: 3, borderRadius: '10px', border: 1, borderColor: 'divider' }}>
      <Typography variant="subtitle1">{vi ? 'Thời hạn yêu cầu hoàn tiền' : 'Refund request window'}</Typography>
      <Typography variant="body2" color="text.secondary">
        {vi ? 'Tính từ lúc xác nhận thanh toán. Thay đổi áp dụng cả cho các kỳ đã thanh toán và không ảnh hưởng yêu cầu đã gửi.'
          : 'Counted from payment confirmation. Changes also apply to past payments and leave submitted requests unchanged.'}
      </Typography>
      <TextField type="number" size="small" label={vi ? 'Số ngày (1–365)' : 'Days (1–365)'}
        value={value} disabled={saving || policy.isLoading} error={draft !== undefined && !valid}
        onChange={e => { setDraft(e.target.value); setSaved(false); }} />
      {(failed || policy.isError) && <Alert severity="error">{vi ? 'Không thể cập nhật thời hạn.' : 'Unable to load or save the window.'}</Alert>}
      {saved && <Alert severity="success">{vi ? 'Đã lưu thời hạn.' : 'Refund window saved.'}</Alert>}
      <Button sx={{ alignSelf: 'flex-start' }} variant="outlined" onClick={() => void save()}
        disabled={saving || !valid || policy.data == null || days === policy.data}>
        {vi ? 'Lưu thời hạn hoàn tiền' : 'Save refund window'}
      </Button>
    </Stack>
  );
}
