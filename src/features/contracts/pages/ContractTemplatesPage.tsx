import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Box, Button, Checkbox, Chip, FormControlLabel, Paper, Stack, Tab, Tabs, TextField, Typography,
} from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { contractDocumentApi, downloadContractFile, type ContractTemplateVersion } from '../api/contractDocumentApi';
import type { ServiceRequestType } from '../api/contractApi';
import { ContractWordDialog } from '../shared/ContractWordDialog';

const variables = [
  ['customerName', 'Tên khách hàng', 'Customer name'],
  ['customerEmail', 'Email khách hàng', 'Customer email'],
  ['customerPhone', 'Số điện thoại khách hàng', 'Customer phone'],
  ['assetsAddress', 'Công trình và địa chỉ', 'Sites and addresses'],
  ['inspectionItems', 'Hạng mục và định mức ảnh/video', 'Inspection items and media quotas'],
  ['quoteBreakdown', 'Bảng giá chi tiết', 'Quote breakdown'],
  ['depositAmount', 'Số tiền đặt cọc', 'Deposit amount'],
  ['depositRate', 'Tỷ lệ đặt cọc', 'Deposit rate'],
  ['firstOccurrence', 'Lịch bay đầu tiên', 'First flight window'],
  ['recurrenceSchedule', 'Lịch kiểm tra', 'Inspection schedule'],
  ['requestId', 'Mã đơn', 'Request ID'],
  ['scope', 'Phạm vi báo giá', 'Quoted scope'],
] as const;

export default function ContractTemplatesPage() {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const [type, setType] = useState<ServiceRequestType>('ONE_TIME');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [activate, setActivate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const [editor, setEditor] = useState<{ version: ContractTemplateVersion; file: Blob } | null>(null);
  const queryClient = useQueryClient();
  const versions = useQuery({
    queryKey: ['contract-templates', type],
    queryFn: () => contractDocumentApi.list(type),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['contract-templates'] });
  const input = { contractType: type, title: title.trim(), notes: notes.trim(), activate };
  const perform = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      setError(getErrorMessage(cause, vi ? 'Không thể cập nhật mẫu hợp đồng.' : 'Could not update the contract templates.'));
    } finally {
      setBusy(false);
    }
  };
  const openEditor = async (version: ContractTemplateVersion) => {
    setEditor({ version, file: await contractDocumentApi.templateFile(version.id) });
  };

  return (
    <Stack spacing={2.5}>
      <Typography variant="h4" component="h1">{vi ? 'Mẫu hợp đồng' : 'Contract templates'}</Typography>
      <Tabs value={type} onChange={(_, value: ServiceRequestType) => { setType(value); setError(''); }} aria-label={vi ? 'Loại hợp đồng' : 'Contract type'}>
        <Tab value="ONE_TIME" label={vi ? 'Một lần' : 'One-time'} disabled={busy} />
        <Tab value="RECURRING" label={vi ? 'Định kỳ' : 'Recurring'} disabled={busy} />
      </Tabs>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack spacing={1.5}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <TextField size="small" fullWidth label={vi ? 'Tên mẫu' : 'Template title'} value={title}
              onChange={(event) => setTitle(event.target.value)} slotProps={{ htmlInput: { maxLength: 200 } }} />
            <TextField size="small" fullWidth label={vi ? 'Ghi chú' : 'Notes'} value={notes}
              onChange={(event) => setNotes(event.target.value)} slotProps={{ htmlInput: { maxLength: 1000 } }} />
          </Stack>
          <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
            <FormControlLabel control={<Checkbox checked={activate} onChange={(event) => setActivate(event.target.checked)} />}
              label={vi ? 'Đặt bản tải lên làm mẫu đang dùng' : 'Activate uploaded version'} />
            <Button variant="outlined" disabled={busy || !input.title} onClick={() => void perform(async () => {
              const version = await contractDocumentApi.blank({ ...input, activate: false });
              await refresh();
              await openEditor(version);
            })}>{vi ? 'Tạo bản trắng' : 'Create blank'}</Button>
            <Button component="label" variant="contained" disabled={busy || !input.title}>
              {vi ? 'Tải lên .docx' : 'Upload .docx'}
              <input hidden aria-label={vi ? 'Tệp mẫu .docx' : 'Template .docx file'} type="file" accept=".docx"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = '';
                  if (file) void perform(async () => {
                    await contractDocumentApi.upload(input, file, file.name);
                    await refresh();
                  });
                }} />
            </Button>
          </Stack>
        </Stack>
      </Paper>
      {(error || versions.isError) && <Alert severity="error">{error || getErrorMessage(versions.error, vi ? 'Không thể tải danh sách mẫu.' : 'Could not load contract templates.')}</Alert>}
      {versions.isPending && <Typography>{vi ? 'Đang tải mẫu…' : 'Loading templates…'}</Typography>}
      {versions.data?.length === 0 && <Typography color="text.secondary">{vi ? 'Chưa có mẫu.' : 'No templates yet.'}</Typography>}
      {versions.data?.map((version) => (
        <Paper key={version.id} variant="outlined" sx={{ p: 2 }}>
          <Stack direction={{ xs: 'column', md: 'row' }} sx={{ alignItems: { md: 'center' }, justifyContent: 'space-between', gap: 1 }}>
            <Box>
              <Stack direction="row" sx={{ gap: 1, alignItems: 'center' }}>
                <Typography sx={{ fontWeight: 600 }}>v{version.versionNo} · {version.title}</Typography>
                {version.active && <Chip size="small" color="success" label={vi ? 'Đang dùng' : 'Active'} />}
              </Stack>
              <Typography variant="body2" color="text.secondary">{version.fileName} · {new Date(version.createdAt).toLocaleDateString(locale)}</Typography>
              {version.notes && <Typography variant="body2">{version.notes}</Typography>}
            </Box>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
              <Button disabled={busy} onClick={() => void perform(() => openEditor(version))}>{vi ? 'Mở và sửa' : 'Open and edit'}</Button>
              <Button disabled={busy} onClick={() => void perform(async () =>
                downloadContractFile(await contractDocumentApi.templateFile(version.id), version.fileName))}>{vi ? 'Tải .docx' : 'Download .docx'}</Button>
              {!version.active && <Button disabled={busy} variant="outlined" onClick={() => void perform(async () => {
                await contractDocumentApi.activate(version.id);
                await refresh();
              })}>{vi ? 'Đặt đang dùng' : 'Activate'}</Button>}
            </Stack>
          </Stack>
        </Paper>
      ))}
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography component="h2" variant="h6" sx={{ mb: 1 }}>{vi ? 'Biến dữ liệu của hợp đồng' : 'Contract data placeholders'}</Typography>
        <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: 2, m: 0, alignItems: 'center' }}>
          {variables.map(([key, vietnamese, english]) => (
            <Box key={key} sx={{ display: 'contents' }}>
              <Box component="dt">
                <Button size="small" sx={{ textTransform: 'none', fontFamily: 'monospace' }} onClick={() => void perform(async () => {
                  await navigator.clipboard.writeText(`{{${key}}}`);
                  setCopied(key);
                })}>{`{{${key}}}`}</Button>
              </Box>
              <Typography component="dd" variant="body2" sx={{ m: 0 }}>{vi ? vietnamese : english}{copied === key && (vi ? ' · Đã sao chép' : ' · Copied')}</Typography>
            </Box>
          ))}
        </Box>
      </Paper>
      {editor && (
        <ContractWordDialog file={editor.file} title={`v${editor.version.versionNo} · ${editor.version.title}`}
          saveLabel={vi ? 'Lưu thành phiên bản mới' : 'Save as new version'} onClose={() => setEditor(null)}
          onSave={async (file) => {
            await contractDocumentApi.upload({
              contractType: editor.version.contractType, title: editor.version.title,
              notes: editor.version.notes ?? '', activate: false,
            }, file, editor.version.fileName);
            await refresh();
          }} />
      )}
    </Stack>
  );
}
