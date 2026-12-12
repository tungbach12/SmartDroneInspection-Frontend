import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Box, Button, Checkbox, Chip, Divider, FormControlLabel, Paper, Stack, Tab, Tabs,
  TextField, Typography,
} from '@mui/material';
import CheckRounded from '@mui/icons-material/CheckRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import EditNoteRounded from '@mui/icons-material/EditNoteRounded';
import UploadFileRounded from '@mui/icons-material/UploadFileRounded';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { PageHeader } from '@/shared/ui/PageHeader';
import { contractDocumentApi, downloadContractFile, type ContractTemplateVersion } from '../api/contractDocumentApi';
import type { ServiceRequestType } from '../api/contractApi';
import { ContractWordDialog } from '../shared/ContractWordDialog';
import oneTimeStarter from '../templates/hop-dong-kiem-dinh-mot-lan.docx?url';
import recurringStarter from '../templates/hop-dong-kiem-dinh-dinh-ky.docx?url';

const starters = {
  ONE_TIME: {
    url: oneTimeStarter,
    fileName: 'hop-dong-kiem-dinh-mot-lan.docx',
    vi: 'Hợp đồng kiểm định một lần',
    en: 'One-time inspection contract',
  },
  RECURRING: {
    url: recurringStarter,
    fileName: 'hop-dong-kiem-dinh-dinh-ky.docx',
    vi: 'Hợp đồng kiểm định định kỳ',
    en: 'Recurring inspection contract',
  },
};

const variableGroups = [
  {
    vi: 'Khách hàng', en: 'Customer',
    fields: [
      ['customerName', 'Tên khách hàng', 'Customer name'],
      ['customerEmail', 'Email', 'Email address'],
      ['customerPhone', 'Số điện thoại', 'Phone number'],
    ],
  },
  {
    vi: 'Công trình và phạm vi', en: 'Sites and scope',
    fields: [
      ['assetsAddress', 'Công trình và địa chỉ', 'Sites and addresses'],
      ['scope', 'Phạm vi báo giá', 'Quoted scope'],
      ['inspectionItems', 'Hạng mục và định mức ảnh/video', 'Items and media quotas'],
    ],
  },
  {
    vi: 'Báo giá và đặt cọc', en: 'Pricing and deposit',
    fields: [
      ['quoteBreakdown', 'Bảng giá chi tiết', 'Quote breakdown'],
      ['depositRate', 'Tỷ lệ đặt cọc', 'Deposit rate'],
      ['depositAmount', 'Số tiền đặt cọc', 'Deposit amount'],
    ],
  },
  {
    vi: 'Lịch và mã đơn', en: 'Schedule and request',
    fields: [
      ['firstOccurrence', 'Lịch bay đầu tiên', 'First flight window'],
      ['recurrenceSchedule', 'Lịch kiểm định', 'Inspection schedule'],
      ['requestId', 'Mã đơn', 'Request ID'],
    ],
  },
] as const;

type TemplateInput = Parameters<typeof contractDocumentApi.upload>[0];

interface TemplateEditor {
  input: TemplateInput;
  fileName: string;
  file: Blob;
  dialogTitle: string;
}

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
  const [editor, setEditor] = useState<TemplateEditor | null>(null);
  const queryClient = useQueryClient();
  const versions = useQuery({
    queryKey: ['contract-templates', type],
    queryFn: () => contractDocumentApi.list(type),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['contract-templates'] });
  const input: TemplateInput = { contractType: type, title: title.trim(), notes: notes.trim(), activate };
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });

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
    setEditor({
      input: { contractType: version.contractType, title: version.title, notes: version.notes ?? '', activate: false },
      fileName: version.fileName,
      file: await contractDocumentApi.templateFile(version.id),
      dialogTitle: `v${version.versionNo} · ${version.title}`,
    });
  };

  const openStarter = async () => {
    const starter = starters[type];
    const response = await fetch(starter.url);
    if (!response.ok) throw new Error(vi ? 'Không thể mở mẫu có sẵn.' : 'Could not open the starter template.');
    const templateTitle = input.title || starter[locale];
    setEditor({
      input: { ...input, title: templateTitle, activate: false },
      fileName: starter.fileName,
      file: await response.blob(),
      dialogTitle: templateTitle,
    });
  };

  return (
    <>
      <PageHeader title={vi ? 'Mẫu hợp đồng' : 'Contract templates'} />
      <Stack spacing={2.5}>
        <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
          <Tabs
            value={type}
            onChange={(_, value: ServiceRequestType) => { setType(value); setError(''); }}
            aria-label={vi ? 'Loại hợp đồng' : 'Contract type'}
            sx={{ px: { xs: 1, sm: 2 }, borderBottom: 1, borderColor: 'divider' }}
          >
            <Tab value="ONE_TIME" label={vi ? 'Một lần' : 'One-time'} disabled={busy} />
            <Tab value="RECURRING" label={vi ? 'Định kỳ' : 'Recurring'} disabled={busy} />
          </Tabs>
          <Stack spacing={1.75} sx={{ p: { xs: 2, sm: 2.5 } }}>
            <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>{vi ? 'Tạo phiên bản mẫu' : 'Create a template version'}</Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              <TextField size="small" fullWidth label={vi ? 'Tên mẫu' : 'Template title'} value={title}
                onChange={(event) => setTitle(event.target.value)} slotProps={{ htmlInput: { maxLength: 200 } }} />
              <TextField size="small" fullWidth label={vi ? 'Ghi chú' : 'Notes'} value={notes}
                onChange={(event) => setNotes(event.target.value)} slotProps={{ htmlInput: { maxLength: 1000 } }} />
            </Stack>
            <Stack direction="row" useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
              <Button variant="contained" disableElevation disabled={busy} startIcon={<EditNoteRounded />}
                onClick={() => void perform(openStarter)}>{vi ? 'Dùng mẫu có sẵn' : 'Use starter template'}</Button>
              <Button variant="outlined" disabled={busy || !input.title} onClick={() => void perform(async () => {
                const version = await contractDocumentApi.blank({ ...input, activate: false });
                await refresh();
                await openEditor(version);
              })}>{vi ? 'Tạo bản trắng' : 'Create blank'}</Button>
              <Button component="label" variant="outlined" disabled={busy || !input.title} startIcon={<UploadFileRounded />}>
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
              <FormControlLabel sx={{ m: 0 }} control={<Checkbox size="small" checked={activate} onChange={(event) => setActivate(event.target.checked)} />}
                label={<Typography variant="body2">{vi ? 'Kích hoạt bản tải lên' : 'Activate uploaded version'}</Typography>} />
            </Stack>
          </Stack>
        </Paper>
        {(error || versions.isError) && <Alert severity="error">{error || getErrorMessage(versions.error, vi ? 'Không thể tải danh sách mẫu.' : 'Could not load contract templates.')}</Alert>}
        <Paper component="section" variant="outlined" sx={{ borderRadius: 2 }}>
          <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700, px: 2.5, py: 1.75 }}>
            {vi ? 'Phiên bản đã lưu' : 'Saved versions'}
          </Typography>
          {versions.isPending && <Typography color="text.secondary" sx={{ px: 2.5, pb: 2 }}>{vi ? 'Đang tải mẫu…' : 'Loading templates…'}</Typography>}
          {versions.data?.length === 0 && <Typography color="text.secondary" sx={{ px: 2.5, pb: 2 }}>{vi ? 'Chưa có mẫu.' : 'No templates yet.'}</Typography>}
          {versions.data?.map((version) => (
            <Box key={version.id}>
              <Divider />
              <Stack direction={{ xs: 'column', lg: 'row' }} sx={{ px: 2.5, py: 1.5, alignItems: { lg: 'center' }, justifyContent: 'space-between', gap: 1.25 }}>
                <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  <Stack direction="row" useFlexGap sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>v{version.versionNo} · {version.title}</Typography>
                    {version.active && <Chip size="small" color="success" variant="outlined" label={vi ? 'Đang dùng' : 'Active'} />}
                  </Stack>
                  <Typography variant="caption" color="text.secondary">{version.fileName} · {date.format(new Date(version.createdAt))}</Typography>
                  {version.notes && <Typography variant="body2" color="text.secondary">{version.notes}</Typography>}
                </Box>
                <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', flexShrink: 0, gap: 0.25 }}>
                  <Button size="small" disabled={busy} onClick={() => void perform(() => openEditor(version))}>{vi ? 'Mở và sửa' : 'Open and edit'}</Button>
                  <Button size="small" startIcon={<DownloadRounded />} disabled={busy} onClick={() => void perform(async () =>
                    downloadContractFile(await contractDocumentApi.templateFile(version.id), version.fileName))}>{vi ? 'Tải .docx' : 'Download .docx'}</Button>
                  {!version.active && <Button size="small" disabled={busy} variant="outlined" onClick={() => void perform(async () => {
                    await contractDocumentApi.activate(version.id);
                    await refresh();
                  })}>{vi ? 'Đặt đang dùng' : 'Activate'}</Button>}
                </Stack>
              </Stack>
            </Box>
          ))}
        </Paper>
        <Box component="section">
          <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700, mb: 1.25 }}>
            {vi ? 'Biến dữ liệu của hợp đồng' : 'Contract data placeholders'}
          </Typography>
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { sm: 'repeat(2, minmax(0, 1fr))' } }}>
            {variableGroups.map((group) => (
              <Paper key={group.en} component="section" aria-label={group[locale]} variant="outlined" sx={{ borderRadius: 2, minWidth: 0 }}>
                <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700, px: 2, py: 1.25, bgcolor: 'action.hover' }}>{group[locale]}</Typography>
                <Stack divider={<Divider />}>
                  {group.fields.map(([key, vietnamese, english]) => {
                    const token = `{{${key}}}`;
                    return (
                      <Button key={key} size="small" aria-label={vi ? `Sao chép ${token}` : `Copy ${token}`} disabled={busy}
                        onClick={() => void perform(async () => {
                          await navigator.clipboard.writeText(token);
                          setCopied(key);
                        })}
                        sx={{ justifyContent: 'flex-start', textAlign: 'left', borderRadius: 0, gap: 1, px: 2, py: 1, minWidth: 0, textTransform: 'none' }}>
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Typography component="code" variant="body2" sx={{ display: 'block', fontFamily: 'monospace', overflowWrap: 'anywhere' }}>{token}</Typography>
                          <Typography component="span" variant="caption" color="text.secondary">{vi ? vietnamese : english}</Typography>
                        </Box>
                        {copied === key
                          ? <CheckRounded fontSize="small" color="success" />
                          : <ContentCopyRounded fontSize="small" color="action" />}
                      </Button>
                    );
                  })}
                </Stack>
              </Paper>
            ))}
          </Box>
        </Box>
        {editor && (
          <ContractWordDialog file={editor.file} title={editor.dialogTitle}
            saveLabel={vi ? 'Lưu thành phiên bản mới' : 'Save as new version'} onClose={() => setEditor(null)}
            onSave={async (file) => {
              await contractDocumentApi.upload(editor.input, file, editor.fileName);
              await refresh();
            }} />
        )}
      </Stack>
    </>
  );
}
