import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Divider, FormControlLabel, MenuItem,
  Stack, Switch, TextField, Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getErrorMessage } from '@/shared/api/errorMessage';

const path = '/contracts/admin/finance-settings/payment-policy';
const key = ['admin', 'payment-policy'];
const roles = ['CUSTOMER', 'MANAGER', 'ADMIN'] as const;
type Role = typeof roles[number];
type Reminder = { offset: number; enabled: boolean; roles: Role[] };
type Policy = { advanceDays: number; planDays: number; restrictionDays: number; reminders: Reminder[] };
type Settings = {
  current: Policy;
  defaults: Policy;
  history: { id: string; actor: string; changedAt: string; policy: Policy }[];
};
type Draft = { value: Policy; revision: string | undefined };
const validDays = (n: number, min: number) => Number.isInteger(n) && n >= min && n <= 365;
const sorted = (value: Policy) => ({
  ...value, reminders: [...value.reminders].sort((a, b) => a.offset - b.offset),
});

export function PaymentPolicySettings({ onDirty }: { onDirty: (dirty: boolean) => void }) {
  const { locale, formatDateTime } = useLocale();
  const tr = (vi: string, en: string) => locale === 'vi' ? vi : en;
  const names = { CUSTOMER: tr('Khách hàng', 'Customer'), MANAGER: tr('Quản lý', 'Manager'), ADMIN: tr('Quản trị viên', 'Admin') };
  const client = useQueryClient();
  const [draft, setDraft] = useState<Draft>();
  const query = useQuery({
    queryKey: key, queryFn: async () => (await api.get<Settings>(path)).data, retry: false,
  });
  const save = useMutation({
    mutationFn: async ({ value, revision }: Draft) =>
      (await api.put<Settings>(path, sorted(value), { params: { revision } })).data,
    onSuccess(data) {
      client.setQueryData(key, data);
      void client.invalidateQueries({ queryKey: ['mf4-collection'] });
      setDraft(undefined);
    },
  });
  useEffect(() => { onDirty(Boolean(draft)); }, [draft, onDirty]);
  const data = query.data;
  if (!data) return query.isError ? (
    <Alert severity="error" action={<Button onClick={() => void query.refetch()}>{tr('Thử lại', 'Retry')}</Button>}>
      {tr('Không tải được chính sách công nợ.', 'Could not load payment policy.')}
    </Alert>
  ) : null;
  const value = draft?.value ?? data.current;
  const { reminders, advanceDays, planDays, restrictionDays } = value;
  const changed = !!draft && draft.revision !== data.history[0]?.id;
  function edit(patch: Partial<Policy>) {
    save.reset();
    setDraft({ revision: draft ? draft.revision : data?.history[0]?.id, value: { ...value, ...patch } });
  }
  const update = (index: number, patch: Partial<Reminder>) =>
    edit({ reminders: reminders.map((r, i) => i === index ? { ...r, ...patch } : r) });
  const duplicate = (offset: number) => reminders.filter(r => r.offset === offset).length > 1;
  const invalid = reminders.some(r => !validDays(Math.abs(r.offset), 0) || duplicate(r.offset) || !r.roles.length);
  const invalidTerms = !validDays(advanceDays, 0) || !validDays(planDays, 1)
    || !validDays(restrictionDays, 1) || planDays > restrictionDays;
  const dateLabel = (offset: number) => offset === 0 ? tr('Đến hạn', 'Due date') :
    (offset < 0 ? tr('Trước hạn', 'Before due') : tr('Quá hạn', 'Overdue')) + ' ' +
    Math.abs(offset) + tr(' ngày', 'd');
  const add = () => {
    const used = new Set(reminders.map(r => r.offset));
    const offsets = Array.from({ length: 365 }, (_, i) => i + 1);
    const offset = [...offsets, 0, ...offsets.map(n => -n)].find(n => !used.has(n));
    if (offset !== undefined) edit({ reminders: [...reminders, { offset, enabled: true, roles: ['CUSTOMER'] }] });
  };
  const terms = [
    ['advanceDays', tr('Cho phép ứng cho Inspector', 'Allow Inspector advance'), 0],
    ['planDays', tr('Lập kế hoạch thu hồi', 'Collection plan'), 1],
    ['restrictionDays', tr('Chặn yêu cầu mới và đối soát', 'Restrict new requests and reconcile'), 1],
  ] as const;
  return (
    <Stack spacing={2} sx={{ p: { xs: 2, md: 3 }, border: 1, borderColor: 'divider', borderRadius: '10px' }}>
      <Typography variant="h6">{tr('Chính sách nhắc thanh toán', 'Payment reminders')}</Typography>
      <Typography variant="body2" color="text.secondary">
        {tr('Chọn người nhận cho từng mốc. Quản lý là người phụ trách hợp đồng. Các mốc tính theo ngày lịch Việt Nam.',
          'Choose recipients for each date. Manager means the assigned manager. Dates use the Vietnam calendar.')}
      </Typography>
      <Box component="fieldset" disabled={save.isPending} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
        <Stack spacing={1.5} divider={<Divider />}>
          {reminders.map((r, i) => {
            const sign = r.offset === 0 ? 0 : r.offset < 0 ? -1 : 1;
            return (
              <Box key={i} sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                <TextField select size="small" label={tr('Thời điểm', 'Timing')} sx={{ width: 142 }}
                  value={sign} onChange={e => update(i, { offset: Number(e.target.value) * (Number.isFinite(r.offset) && r.offset ? Math.abs(r.offset) : 1) })}>
                  <MenuItem value={-1}>{tr('Trước hạn', 'Before due')}</MenuItem>
                  <MenuItem value={0}>{tr('Đến hạn', 'Due date')}</MenuItem>
                  <MenuItem value={1}>{tr('Quá hạn', 'Overdue')}</MenuItem>
                </TextField>
                <TextField label={tr('Số ngày', 'Days')} type="number" size="small" sx={{ width: 98 }}
                  disabled={sign === 0} value={Number.isFinite(r.offset) ? Math.abs(r.offset) : ''}
                  error={duplicate(r.offset) || !validDays(Math.abs(r.offset), 0)}
                  slotProps={{ htmlInput: { min: 1, max: 365, step: 1 } }}
                  onChange={e => update(i, { offset: sign * (Number(e.target.value) > 0 ? Number(e.target.value) : Infinity) })} />
                <Box sx={{ display: 'flex', flexWrap: 'wrap', flex: '1 1 290px' }}>
                  {roles.map(role => (
                    <FormControlLabel key={role} label={names[role]} sx={{ mr: 1.25, ml: 0 }}
                      control={<Checkbox size="small" checked={r.roles.includes(role)}
                        onChange={e => update(i, { roles: e.target.checked ? [...r.roles, role] : r.roles.filter(a => a !== role) })} />} />
                  ))}
                  {!r.roles.length && <Typography color="error" variant="caption">{tr('Chọn người nhận', 'Select a recipient')}</Typography>}
                </Box>
                <FormControlLabel label={r.enabled ? tr('Bật', 'On') : tr('Tắt', 'Off')}
                  control={<Switch size="small" checked={r.enabled} onChange={e => update(i, { enabled: e.target.checked })} />} />
                <Button color="error" size="small" onClick={() => edit({ reminders: reminders.filter((_, j) => i !== j) })}>
                  {tr('Xóa', 'Delete')}
                </Button>
              </Box>
            );
          })}
        </Stack>
        <Button sx={{ mt: 1 }} onClick={add} disabled={reminders.length >= 731}>{tr('+ Thêm mốc cảnh báo', '+ Add reminder')}</Button>
        {invalid && <Alert severity="error">{tr('Không trùng mốc. Chọn ít nhất một người nhận và nhập số ngày nguyên từ 1 đến 365 cho mốc trước hoặc sau hạn.',
          'Use distinct dates, select recipients and enter 1–365 whole days before or after the deadline.')}</Alert>}
        {!reminders.some(r => r.enabled) && <Alert severity="warning">{tr('Không có thông báo nào đang bật.', 'All reminders are off.')}</Alert>}
        <Divider sx={{ my: 2 }} />
        <Typography variant="h6">{tr('Chính sách xử lý công nợ', 'Overdue payment rules')}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 2 }}>
          {tr('Nhập số ngày quá hạn. 0 cho phép ứng ngay sau hạn. Các quy tắc áp dụng cả cho dư nợ hiện tại, kể cả khi tắt hoặc xóa thông báo.',
            'Enter days overdue. Zero allows advances immediately after the deadline. Rules apply to outstanding balances even if reminders are disabled or deleted.')}
        </Typography>
        <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2}>
          {terms.map(([field, label, min]) => (
            <TextField key={field} type="number" fullWidth size="small" label={label}
              slotProps={{ htmlInput: { min, max: 365, step: 1 }, inputLabel: { shrink: true } }}
              value={Number.isNaN(value[field]) ? '' : value[field]}
              error={!validDays(value[field], min)} helperText={min + tr('–365 ngày', '–365 days')}
              onChange={e => edit({ [field]: e.target.value === '' ? NaN : Number(e.target.value) })} />
          ))}
        </Stack>
        {planDays > restrictionDays && <Alert severity="error">{tr('Mốc lập kế hoạch không được sau mốc chặn yêu cầu.', 'The plan cannot start after the restriction.')}</Alert>}
      </Box>
      {changed && <Alert severity="warning">{tr('Cấu hình đã thay đổi. Hãy bỏ bản nháp và kiểm tra lại.', 'Settings changed. Discard the draft and review the latest version.')}</Alert>}
      {save.isError && <Alert severity="error">{getErrorMessage(save.error, tr('Không thể lưu chính sách.', 'Could not save policy.'))}</Alert>}
      {save.isSuccess && <Alert severity="success">{tr('Đã lưu chính sách.', 'Policy saved.')}</Alert>}
      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }}>
        <Button variant="contained" disabled={!draft || changed || invalid || invalidTerms || save.isPending}
          onClick={() => draft && save.mutate(draft)}>{tr('Lưu chính sách', 'Save policy')}</Button>
        <Button disabled={save.isPending} onClick={() => edit(data.defaults)}>{tr('Khôi phục mặc định', 'Restore defaults')}</Button>
        {draft && <Button disabled={save.isPending} onClick={() => { setDraft(undefined); save.reset(); void query.refetch(); }}>
          {tr('Bỏ thay đổi', 'Discard changes')}
        </Button>}
      </Stack>
      <Box component="details">
        <summary style={{ cursor: 'pointer' }}>{tr('Lịch sử thay đổi (50 lần gần nhất)', 'Change history (last 50 saves)')}</summary>
        {!data.history.length && <Typography variant="body2">{tr('Chưa có thay đổi.', 'No changes yet.')}</Typography>}
        {data.history.map(row => (
          <Box component="details" key={row.id} sx={{ mt: 1, overflowWrap: 'anywhere' }}>
            <summary style={{ cursor: 'pointer' }}>{formatDateTime(row.changedAt)} · Admin {row.actor}</summary>
            {terms.map(([field, label]) => <Typography key={field} variant="body2">{label} · {row.policy[field]} {tr('ngày', 'days')}</Typography>)}
            {row.policy.reminders.map(r => <Typography key={r.offset} variant="body2">
              {dateLabel(r.offset)} · {r.roles.map(role => names[role]).join(', ')} · {r.enabled ? tr('Bật', 'On') : tr('Tắt', 'Off')}
            </Typography>)}
          </Box>
        ))}
      </Box>
    </Stack>
  );
}
