import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider,
  InputAdornment, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead,
  TablePagination, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import InsertDriveFileOutlined from '@mui/icons-material/InsertDriveFileOutlined';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { InlinePdfViewer } from '@/shared/ui/InlinePdfViewer';
import { PageHeader } from '@/shared/ui/PageHeader';
import { contractDocumentApi, type ContractHistoryEntry } from '../api/contractDocumentApi';
import type { ServiceRequestType } from '../api/contractApi';

const Editor = lazy(() => import('@/shared/ui/DocxEmbeddedEditor'));
const previewHeight = 'clamp(360px, 60dvh, 820px)';

function SignedScan({ blob, title }: { blob: Blob; title: string }) {
  const imageRef = useRef<HTMLImageElement>(null);
  const isImage = blob.type.startsWith('image/');
  useEffect(() => {
    const image = imageRef.current;
    if (!image) return;
    const url = URL.createObjectURL(blob);
    image.src = url;
    return () => URL.revokeObjectURL(url);
  }, [blob, isImage]);
  return isImage
    ? <Box component="img" ref={imageRef} alt={title} sx={{ width: '100%', height: previewHeight, objectFit: 'contain', display: 'block' }} />
    : <InlinePdfViewer blob={blob} title={title} height={previewHeight} compact />;
}

function ContractDocumentPane({ title, fileName, children }: {
  title: string;
  fileName: string | null | undefined;
  children: ReactNode;
}) {
  return (
    <Paper component="section" aria-label={title} variant="outlined" sx={{ minWidth: 0, overflow: 'hidden', borderRadius: 2 }}>
      <Box sx={{ px: 2, py: 1.25 }}>
        <Typography component="h2" variant="subtitle2" sx={{ fontWeight: 700 }}>{title}</Typography>
        {fileName && (
          <Typography variant="caption" color="text.secondary" component="div" noWrap title={fileName}>{fileName}</Typography>
        )}
      </Box>
      <Divider />
      <Box sx={{ minWidth: 0, overflow: 'hidden', p: 1, bgcolor: 'background.default' }}>{children}</Box>
    </Paper>
  );
}

function ContractHistoryDetail({ entry, onClose }: { entry: ContractHistoryEntry; onClose: () => void }) {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const [editorError, setEditorError] = useState(false);
  const draft = useQuery({
    queryKey: ['history-docx', entry.requestId],
    queryFn: () => contractDocumentApi.draftFile(entry.requestId),
    enabled: Boolean(entry.draftFileName),
    staleTime: 0,
    gcTime: 0,
  });
  const signed = useQuery({
    queryKey: ['history-signed', entry.requestId],
    queryFn: () => contractDocumentApi.signedFile(entry.requestId),
    enabled: Boolean(entry.signedFileName),
    staleTime: 0,
    gcTime: 0,
  });
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND' });
  const formatMoney = (amount: number | null | undefined) => amount == null ? '—' : money.format(amount);
  const scanTitle = vi ? 'Bản scan đã ký' : 'Signed scan';
  const draftTitle = vi ? 'Nội dung Word' : 'Word document';
  const depositStatus = entry.depositStatus === 'PAID' ? (vi ? 'Đã thanh toán' : 'Paid') :
    entry.depositStatus === 'PENDING' ? (vi ? 'Chờ thanh toán' : 'Pending') : null;
  const totals = [
    [vi ? 'Tổng giá trị các đợt' : 'Occurrence total', entry.invoiceTotal],
    [vi ? 'Đã hoàn' : 'Refunded', entry.refundedTotal],
    [vi ? 'Đã chi trả cho Inspector' : 'Paid to inspectors', entry.payoutTotal],
  ] as const;
  return (
    <Dialog open fullScreen onClose={onClose}>
      <DialogTitle sx={{ overflowWrap: 'anywhere' }}>
        {entry.customerName}{entry.assetNames && ` · ${entry.assetNames}`}
        <Typography component="div" variant="caption" color="text.secondary">{entry.requestId}</Typography>
      </DialogTitle>
      <DialogContent dividers sx={{ px: { xs: 2, sm: 3 }, py: 2 }}>
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Typography component="h2" variant="subtitle2" sx={{ fontWeight: 700, mb: 1.25 }}>{vi ? 'Đối soát đặt cọc' : 'Deposit reconciliation'}</Typography>
            <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' }, gap: 2, m: 0 }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography component="dt" variant="caption" color="text.secondary">{vi ? 'Tiền đặt cọc' : 'Deposit amount'}</Typography>
                <Stack component="dd" direction="row" useFlexGap sx={{ m: 0, gap: 0.75, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatMoney(entry.depositAmount)}</Typography>
                  {depositStatus && <Chip size="small" color={entry.depositStatus === 'PAID' ? 'success' : 'warning'} label={depositStatus} />}
                </Stack>
              </Box>
              {totals.map(([label, amount]) => (
                <Box key={label} sx={{ minWidth: 0 }}>
                  <Typography component="dt" variant="caption" color="text.secondary">{label}</Typography>
                  <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 600 }}>{formatMoney(amount)}</Typography>
                </Box>
              ))}
            </Box>
            {(entry.depositReference || entry.depositConfirmedAt) && (
              <Stack direction="row" useFlexGap sx={{ mt: 1, gap: 1.5, flexWrap: 'wrap', overflowWrap: 'anywhere' }}>
                {entry.depositReference && <Typography variant="caption" color="text.secondary">{entry.depositReference}</Typography>}
                {entry.depositConfirmedAt && <Typography variant="caption" color="text.secondary">{new Date(entry.depositConfirmedAt).toLocaleString(locale)}</Typography>}
              </Stack>
            )}
          </Paper>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' }, alignItems: 'start', gap: 2 }}>
            <ContractDocumentPane title={draftTitle} fileName={entry.draftFileName}>
              {!entry.draftFileName && <Typography color="text.secondary">{vi ? 'Chưa có bản Word.' : 'No Word document.'}</Typography>}
              {draft.isLoading && <CircularProgress size={24} />}
              {(draft.isError || editorError) && <Alert severity="error">{getErrorMessage(draft.error, vi ? 'Không thể mở bản Word.' : 'Could not open the Word document.')}</Alert>}
              {draft.data && <Suspense fallback={<CircularProgress size={24} />}>
                <Editor document={draft.data} mode="viewing" height={previewHeight} onError={() => setEditorError(true)} />
              </Suspense>}
            </ContractDocumentPane>
            <ContractDocumentPane title={scanTitle} fileName={entry.signedFileName}>
              {!entry.signedFileName && <Typography color="text.secondary">{vi ? 'Chưa có bản scan.' : 'No signed scan.'}</Typography>}
              {signed.isLoading && <CircularProgress size={24} />}
              {signed.isError && <Alert severity="error">{getErrorMessage(signed.error, vi ? 'Không thể mở bản scan.' : 'Could not open the signed scan.')}</Alert>}
              {signed.data && <SignedScan blob={signed.data} title={scanTitle} />}
            </ContractDocumentPane>
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>{vi ? 'Đóng' : 'Close'}</Button></DialogActions>
    </Dialog>
  );
}

export default function AdminContractHistoryPage() {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const [type, setType] = useState<ServiceRequestType | ''>('');
  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [page, setPage] = useState(0);
  const [opened, setOpened] = useState<ContractHistoryEntry | null>(null);
  const history = useQuery({
    queryKey: ['admin-contract-history', type, submittedSearch, page],
    queryFn: () => contractDocumentApi.history(type, submittedSearch, page),
  });
  return (
    <>
      <PageHeader title={vi ? 'Lịch sử hợp đồng' : 'Contract history'} />
      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Stack component="form" direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ p: 2 }}
          onSubmit={(event) => { event.preventDefault(); setSubmittedSearch(search.trim()); setPage(0); }}>
          <TextField select size="small" value={type || 'ALL'} label={vi ? 'Loại hợp đồng' : 'Contract type'}
            sx={{ minWidth: { md: 165 } }} onChange={(event) => { setType(event.target.value === 'ALL' ? '' : event.target.value as ServiceRequestType); setPage(0); }}>
            <MenuItem value="ALL">{vi ? 'Tất cả' : 'All'}</MenuItem>
            <MenuItem value="ONE_TIME">{vi ? 'Một lần' : 'One-time'}</MenuItem>
            <MenuItem value="RECURRING">{vi ? 'Định kỳ' : 'Recurring'}</MenuItem>
          </TextField>
          <TextField fullWidth size="small" label={vi ? 'Khách hàng, công trình hoặc mã đơn' : 'Customer, site, or request ID'}
            value={search} onChange={(event) => setSearch(event.target.value)}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> } }} />
          <Button type="submit" variant="contained" disableElevation sx={{ px: 2.5, whiteSpace: 'nowrap' }}>{vi ? 'Tìm kiếm' : 'Search'}</Button>
        </Stack>
        <Divider />
        {history.isError && <Alert severity="error" sx={{ m: 2 }}>{getErrorMessage(history.error, vi ? 'Không thể tải lịch sử.' : 'Could not load contract history.')}</Alert>}
        {history.isPending && <Box sx={{ p: 3, textAlign: 'center' }}><CircularProgress size={24} /></Box>}
        {history.data && (
          <>
            <TableContainer>
              <Table size="small" sx={{ minWidth: 640, tableLayout: 'fixed' }}>
                <TableHead sx={{ bgcolor: 'action.hover' }}><TableRow>
                  <TableCell sx={{ width: '40%' }}>{vi ? 'Hợp đồng' : 'Contract'}</TableCell>
                  <TableCell sx={{ width: '19%' }}>{vi ? 'Loại hợp đồng' : 'Contract type'}</TableCell>
                  <TableCell>{vi ? 'Tài liệu' : 'Documents'}</TableCell>
                  <TableCell align="right" sx={{ width: 132 }}>{vi ? 'Thao tác' : 'Action'}</TableCell>
                </TableRow></TableHead>
                <TableBody>
                  {history.data.items.length === 0 && (
                    <TableRow><TableCell colSpan={4} align="center" sx={{ py: 5, color: 'text.secondary' }}>
                      {vi ? 'Không có hợp đồng phù hợp.' : 'No matching contracts.'}
                    </TableCell></TableRow>
                  )}
                  {history.data.items.map((entry) => (
                  <TableRow key={entry.requestId} hover sx={{ '& > td': { py: 1.5 } }}>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{entry.assetNames || entry.customerName}</Typography>
                      <Stack direction="row" useFlexGap sx={{ alignItems: 'baseline', flexWrap: 'wrap', columnGap: 1 }}>
                        {entry.assetNames && <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{entry.customerName}</Typography>}
                        <Typography component="code" variant="caption" title={entry.requestId} color="text.secondary" sx={{ fontFamily: 'monospace' }}>#{entry.requestId.slice(0, 8)}</Typography>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Chip size="small" variant="outlined" color={entry.contractType === 'RECURRING' ? 'primary' : 'default'}
                        label={entry.contractType === 'RECURRING' ? (vi ? 'Định kỳ' : 'Recurring') : (vi ? 'Một lần' : 'One-time')} />
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" useFlexGap sx={{ gap: 0.75, flexWrap: 'wrap' }}>
                        {entry.draftFileName && <Tooltip title={entry.draftFileName}>
                          <Chip size="small" icon={<DescriptionOutlined />} label="Word" />
                        </Tooltip>}
                        {entry.signedFileName && <Tooltip title={entry.signedFileName}>
                          <Chip size="small" icon={<InsertDriveFileOutlined />} label={vi ? 'Bản scan' : 'Signed scan'} />
                        </Tooltip>}
                      </Stack>
                    </TableCell>
                    <TableCell align="right">
                      <Button size="small" endIcon={<ArrowForwardRounded />} sx={{ whiteSpace: 'nowrap' }} onClick={() => setOpened(entry)}>
                        {vi ? 'Xem chi tiết' : 'View details'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}</TableBody>
              </Table>
            </TableContainer>
            <TablePagination component="div" count={history.data.total} page={page} rowsPerPage={history.data.size}
              rowsPerPageOptions={[]} onPageChange={(_, next) => setPage(next)} />
          </>
        )}
      </Paper>
      {opened && <ContractHistoryDetail key={opened.requestId} entry={opened} onClose={() => setOpened(null)} />}
    </>
  );
}
