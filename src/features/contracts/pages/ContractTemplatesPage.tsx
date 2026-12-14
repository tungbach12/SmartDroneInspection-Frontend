import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, Box, Button, Checkbox, Chip, Divider, FormControlLabel, IconButton, Paper, Stack, Tab,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Tooltip,
  Typography, useMediaQuery, useTheme,
} from '@mui/material';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import UploadFileRounded from '@mui/icons-material/UploadFileRounded';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { PageHeader } from '@/shared/ui/PageHeader';
import { useToastStore } from '@/shared/ui/Toast';
import {
  contractDocumentApi,
  downloadContractFile,
  type ContractTemplateVersion,
} from '../api/contractDocumentApi';
import type { ServiceRequestType } from '../api/contractApi';

function titleFromDocxFileName(fileName: string): string {
  const withoutExt = fileName.replace(/\.docx$/i, '').trim();
  const normalized = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (normalized || fileName).slice(0, 200);
}

export default function ContractTemplatesPage() {
  const { locale, t } = useLocale();
  const vi = locale === 'vi';
  const theme = useTheme();
  const isCompactViewport = useMediaQuery(theme.breakpoints.down('sm'));
  const [params, setParams] = useSearchParams();
  const type = params.get('type') === 'RECURRING' ? 'RECURRING' : 'ONE_TIME';
  const editorSearch = type === 'RECURRING' ? '?type=RECURRING' : '';
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [activate, setActivate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ContractTemplateVersion | null>(null);
  const showToast = useToastStore((state) => state.showToast);
  const queryClient = useQueryClient();
  const versions = useQuery({
    queryKey: ['contract-templates', type],
    queryFn: () => contractDocumentApi.list(type),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['contract-templates'] });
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

  return (
    <>
      <PageHeader
        title={vi ? 'Mẫu hợp đồng' : 'Contract templates'}
        subtitle={
          vi
            ? 'Quản lý các phiên bản mẫu hợp đồng kiểm định và chọn bản đang áp dụng.'
            : 'Manage inspection contract template versions and choose which version is active.'
        }
        breadcrumbs={[
          { label: t('Dashboard'), to: '/admin/dashboard' },
          { label: vi ? 'Mẫu hợp đồng' : 'Contract templates' },
        ]}
      />
      <Stack spacing={2.5}>
        <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
          <Tabs
            value={type}
            onChange={(_, value: ServiceRequestType) => {
              setParams(value === 'RECURRING' ? { type: value } : {}, { replace: true });
              setError('');
            }}
            aria-label={vi ? 'Loại hợp đồng' : 'Contract type'}
            sx={{ px: { xs: 1, sm: 2 }, borderBottom: 1, borderColor: 'divider' }}
          >
            <Tab value="ONE_TIME" label={vi ? 'Một lần' : 'One-time'} disabled={busy} />
            <Tab value="RECURRING" label={vi ? 'Định kỳ' : 'Recurring'} disabled={busy} />
          </Tabs>
          <Stack spacing={1.75} sx={{ p: { xs: 2, sm: 2.5 } }}>
            <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
              {vi ? 'Tải lên phiên bản mẫu' : 'Upload a template version'}
            </Typography>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1.35fr) minmax(0, 1fr)' },
                gap: 1.5,
              }}
            >
              <TextField
                size="small"
                fullWidth
                label={vi ? 'Tên mẫu' : 'Template title'}
                placeholder={vi ? 'Để trống sẽ lấy theo tên tệp .docx' : 'Leave blank to use file name'}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                slotProps={{ htmlInput: { maxLength: 200 } }}
              />
              <TextField
                size="small"
                fullWidth
                label={vi ? 'Ghi chú (tùy chọn)' : 'Notes (optional)'}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                slotProps={{ htmlInput: { maxLength: 1000 } }}
              />
            </Box>
            <Stack direction="row" useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
              <Button
                component="label"
                variant="contained"
                disableElevation
                disabled={busy}
                startIcon={<UploadFileRounded />}
              >
                {vi ? 'Tải lên .docx' : 'Upload .docx'}
                <input
                  hidden
                  aria-label={vi ? 'Tệp mẫu .docx' : 'Template .docx file'}
                  type="file"
                  accept=".docx"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = '';
                    if (file) {
                      const resolvedTitle = title.trim() || titleFromDocxFileName(file.name);
                      void perform(async () => {
                        await contractDocumentApi.upload(
                          {
                            contractType: type,
                            title: resolvedTitle,
                            notes: notes.trim(),
                            activate,
                          },
                          file,
                          file.name,
                        );
                        setTitle('');
                        setNotes('');
                        setActivate(false);
                        await refresh();
                      });
                    }
                  }}
                />
              </Button>
              <FormControlLabel
                sx={{ m: 0 }}
                control={<Checkbox size="small" checked={activate} onChange={(event) => setActivate(event.target.checked)} />}
                label={<Typography variant="body2">{vi ? 'Kích hoạt bản tải lên' : 'Activate uploaded version'}</Typography>}
              />
            </Stack>
          </Stack>
        </Paper>
        {(error || versions.isError) && <Alert severity="error">{error || getErrorMessage(versions.error, vi ? 'Không thể tải danh sách mẫu.' : 'Could not load contract templates.')}</Alert>}
        <Paper component="section" variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
          <Stack
            direction="row"
            sx={{
              px: 2.5,
              py: 1.75,
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1.5,
            }}
          >
            <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
              {vi ? 'Phiên bản đã lưu' : 'Saved versions'}
            </Typography>
            {versions.data && versions.data.length > 0 && (
              <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                {versions.data.length} {vi ? 'phiên bản' : versions.data.length === 1 ? 'version' : 'versions'}
              </Typography>
            )}
          </Stack>
          {versions.isPending && (
            <Typography color="text.secondary" sx={{ px: 2.5, pb: 2 }}>
              {vi ? 'Đang tải mẫu…' : 'Loading templates…'}
            </Typography>
          )}
          {versions.data?.length === 0 && (
            <Typography color="text.secondary" sx={{ px: 2.5, pb: 2 }}>
              {vi ? 'Chưa có mẫu.' : 'No templates yet.'}
            </Typography>
          )}
          {versions.data && versions.data.length > 0 && (
            isCompactViewport ? (
              <Stack divider={<Divider />} sx={{ borderTop: 1, borderColor: 'divider' }}>
                {versions.data.map((version) => (
                  <Stack key={version.id} spacing={1} sx={{ px: 2, py: 1.5 }}>
                    <Stack direction="row" sx={{ alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
                          v{version.versionNo} · {version.title}
                        </Typography>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          noWrap
                          title={version.fileName}
                          sx={{ display: 'block', mt: 0.25 }}
                        >
                          {version.fileName} · {date.format(new Date(version.createdAt))}
                        </Typography>
                        {version.notes && (
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            noWrap
                            title={version.notes}
                            sx={{ display: 'block' }}
                          >
                            {version.notes}
                          </Typography>
                        )}
                      </Box>
                      {version.active && (
                        <Chip size="small" color="success" variant="outlined" label={vi ? 'Đang dùng' : 'Active'} sx={{ flexShrink: 0 }} />
                      )}
                    </Stack>
                    <Stack direction="row" useFlexGap sx={{ alignItems: 'center', justifyContent: 'flex-end', gap: 0.5 }}>
                      {!version.active && (
                        <Button
                          size="small"
                          variant="outlined"
                          disabled={busy}
                          onClick={() => void perform(async () => {
                            await contractDocumentApi.activate(version.id);
                            await refresh();
                          })}
                        >
                          {vi ? 'Đặt đang dùng' : 'Activate'}
                        </Button>
                      )}
                      <Button
                        component={Link}
                        to={`edit/${version.id}${editorSearch}`}
                        size="small"
                        disabled={busy}
                        startIcon={<EditRounded fontSize="small" />}
                      >
                        {vi ? 'Mở và sửa' : 'Open and edit'}
                      </Button>
                      <IconButton
                        size="small"
                        disabled={busy}
                        aria-label={vi ? 'Tải .docx' : 'Download .docx'}
                        onClick={() => void perform(async () =>
                          downloadContractFile(await contractDocumentApi.templateFile(version.id), version.fileName))}
                      >
                        <DownloadRounded fontSize="small" />
                      </IconButton>
                      <Tooltip
                        title={
                          version.active
                            ? vi
                              ? 'Không thể xóa phiên bản đang dùng'
                              : 'Active version cannot be deleted'
                            : vi
                              ? 'Xóa phiên bản'
                              : 'Delete version'
                        }
                      >
                        <span>
                          <IconButton
                            size="small"
                            color="error"
                            disabled={busy || version.active}
                            aria-label={vi ? 'Xóa phiên bản' : 'Delete version'}
                            onClick={() => setDeleteTarget(version)}
                          >
                            <DeleteOutlineRounded fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </Stack>
                  </Stack>
                ))}
              </Stack>
            ) : (
              <TableContainer sx={{ borderTop: 1, borderColor: 'divider' }}>
                <Table size="small" aria-label={vi ? 'Phiên bản đã lưu' : 'Saved versions'}>
                  <TableHead>
                    <TableRow sx={{ bgcolor: 'background.default' }}>
                      <TableCell sx={{ pl: 2.5, fontSize: '0.75rem', fontWeight: 600, color: 'text.secondary', textTransform: 'uppercase' }}>
                        {vi ? 'Mẫu hợp đồng' : 'Template'}
                      </TableCell>
                      <TableCell sx={{ fontSize: '0.75rem', fontWeight: 600, color: 'text.secondary', textTransform: 'uppercase', width: 132, whiteSpace: 'nowrap' }}>
                        {vi ? 'Ngày tạo' : 'Created'}
                      </TableCell>
                      <TableCell sx={{ fontSize: '0.75rem', fontWeight: 600, color: 'text.secondary', textTransform: 'uppercase', width: 112, whiteSpace: 'nowrap' }}>
                        {vi ? 'Trạng thái' : 'Status'}
                      </TableCell>
                      <TableCell align="right" sx={{ pr: 2.5, fontSize: '0.75rem', fontWeight: 600, color: 'text.secondary', textTransform: 'uppercase', width: 216, whiteSpace: 'nowrap' }}>
                        {vi ? 'Thao tác' : 'Actions'}
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {versions.data.map((version) => (
                      <TableRow key={version.id} hover>
                        <TableCell sx={{ pl: 2.5, py: 1.5, maxWidth: { sm: 320, md: 480 } }}>
                          <Typography variant="body2" noWrap title={`v${version.versionNo} · ${version.title}`} sx={{ fontWeight: 600 }}>
                            v{version.versionNo} · {version.title}
                          </Typography>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            noWrap
                            title={version.notes ? `${version.fileName} — ${version.notes}` : version.fileName}
                            sx={{ display: 'block', mt: 0.25 }}
                          >
                            {version.notes ? `${version.fileName} — ${version.notes}` : version.fileName}
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ py: 1.5, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                          <Typography variant="body2" color="text.secondary">
                            {date.format(new Date(version.createdAt))}
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ py: 1.5, whiteSpace: 'nowrap' }}>
                          {version.active ? (
                            <Chip size="small" color="success" variant="outlined" label={vi ? 'Đang dùng' : 'Active'} />
                          ) : (
                            <Typography variant="caption" color="text.secondary">
                              {vi ? 'Lưu trữ' : 'Saved'}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell align="right" sx={{ pr: 2.5, py: 1.5, whiteSpace: 'nowrap' }}>
                          <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'flex-end', alignItems: 'center' }}>
                            {!version.active && (
                              <Button
                                size="small"
                                variant="outlined"
                                disabled={busy}
                                onClick={() => void perform(async () => {
                                  await contractDocumentApi.activate(version.id);
                                  await refresh();
                                })}
                                sx={{ mr: 0.5 }}
                              >
                                {vi ? 'Đặt đang dùng' : 'Activate'}
                              </Button>
                            )}
                            <Tooltip title={vi ? 'Mở và sửa' : 'Open and edit'}>
                              <span>
                                <IconButton
                                  component={Link}
                                  to={`edit/${version.id}${editorSearch}`}
                                  size="small"
                                  disabled={busy}
                                  aria-label={vi ? 'Mở và sửa' : 'Open and edit'}
                                >
                                  <EditRounded fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                            <Tooltip title={vi ? 'Tải .docx' : 'Download .docx'}>
                              <span>
                                <IconButton
                                  size="small"
                                  disabled={busy}
                                  aria-label={vi ? 'Tải .docx' : 'Download .docx'}
                                  onClick={() => void perform(async () =>
                                    downloadContractFile(await contractDocumentApi.templateFile(version.id), version.fileName))}
                                >
                                  <DownloadRounded fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                            <Tooltip
                              title={
                                version.active
                                  ? vi
                                    ? 'Không thể xóa phiên bản đang dùng'
                                    : 'Active version cannot be deleted'
                                  : vi
                                    ? 'Xóa phiên bản'
                                    : 'Delete version'
                              }
                            >
                              <span>
                                <IconButton
                                  size="small"
                                  color="error"
                                  disabled={busy || version.active}
                                  aria-label={vi ? 'Xóa phiên bản' : 'Delete version'}
                                  onClick={() => setDeleteTarget(version)}
                                >
                                  <DeleteOutlineRounded fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                          </Stack>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )
          )}
        </Paper>
      </Stack>
      <ConfirmDialog
        open={deleteTarget !== null}
        title={vi ? 'Xóa phiên bản mẫu hợp đồng?' : 'Delete contract template version?'}
        message={
          deleteTarget
            ? vi
              ? `Ẩn phiên bản v${deleteTarget.versionNo} · ${deleteTarget.title} khỏi danh sách mẫu. Các bản nháp và hợp đồng đã tạo vẫn được giữ nguyên.`
              : `Remove v${deleteTarget.versionNo} · ${deleteTarget.title} from Saved versions. Existing contract drafts and signed agreements stay intact.`
            : ''
        }
        confirmLabel={vi ? 'Xóa phiên bản' : 'Delete version'}
        cancelLabel={vi ? 'Hủy' : 'Cancel'}
        confirmColor="error"
        loading={busy}
        onCancel={() => {
          if (!busy) setDeleteTarget(null);
        }}
        onConfirm={() => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          void perform(async () => {
            try {
              await contractDocumentApi.remove(target.id);
              await refresh();
              showToast(
                vi
                  ? `Đã xóa mẫu v${target.versionNo}`
                  : `Deleted template v${target.versionNo}`,
                'success',
              );
            } finally {
              setDeleteTarget(null);
            }
          });
        }}
      />
    </>
  );
}
