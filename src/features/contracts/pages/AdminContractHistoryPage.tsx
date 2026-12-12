import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem,
  Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField, Typography,
} from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { InlinePdfViewer } from '@/shared/ui/InlinePdfViewer';
import { contractDocumentApi, type ContractHistoryEntry } from '../api/contractDocumentApi';
import type { ServiceRequestType } from '../api/contractApi';

const Editor = lazy(() => import('@/shared/ui/DocxEmbeddedEditor'));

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
    ? <Box component="img" ref={imageRef} alt={title} sx={{ width: '100%', maxHeight: '65vh', objectFit: 'contain' }} />
    : <InlinePdfViewer blob={blob} title={title} height="65vh" />;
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
  const scanTitle = vi ? 'Bản scan đã ký' : 'Signed scan';
  return (
    <Dialog open fullScreen onClose={onClose}>
      <DialogTitle>{entry.customerName} · {entry.assetNames || entry.requestId}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 600 }}>{vi ? 'Đối soát đặt cọc' : 'Deposit reconciliation'}</Typography>
            <Typography variant="body2">
              {entry.depositAmount == null ? '—' : money.format(entry.depositAmount)}
              {' · '}{entry.depositStatus === 'PAID' ? (vi ? 'Đã thanh toán' : 'Paid') :
                entry.depositStatus === 'PENDING' ? (vi ? 'Chờ thanh toán' : 'Pending') : '—'}
              {entry.depositReference && ` · ${entry.depositReference}`}
              {entry.depositConfirmedAt && ` · ${new Date(entry.depositConfirmedAt).toLocaleString(locale)}`}
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mt: 1 }}>
              <Typography variant="body2">{vi ? 'Tổng giá trị các đợt' : 'Occurrence total'} {entry.invoiceTotal == null ? '—' : money.format(entry.invoiceTotal)}</Typography>
              <Typography variant="body2">{vi ? 'Đã hoàn' : 'Refunded'} {entry.refundedTotal == null ? '—' : money.format(entry.refundedTotal)}</Typography>
              <Typography variant="body2">{vi ? 'Đã chi trả cho Inspector' : 'Paid to inspectors'} {entry.payoutTotal == null ? '—' : money.format(entry.payoutTotal)}</Typography>
            </Stack>
          </Paper>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, minmax(0, 1fr))' }, gap: 2 }}>
            <Box>
              <Typography component="h2" variant="subtitle1">{vi ? 'Nội dung Word' : 'Word document'}</Typography>
              {!entry.draftFileName && <Typography color="text.secondary">{vi ? 'Chưa có bản Word.' : 'No Word document.'}</Typography>}
              {draft.isLoading && <CircularProgress size={24} />}
              {(draft.isError || editorError) && <Alert severity="error">{getErrorMessage(draft.error, vi ? 'Không thể mở bản Word.' : 'Could not open the Word document.')}</Alert>}
              {draft.data && <Suspense fallback={<CircularProgress size={24} />}>
                <Editor document={draft.data} mode="viewing" onError={() => setEditorError(true)} />
              </Suspense>}
            </Box>
            <Box>
              <Typography component="h2" variant="subtitle1">{scanTitle}</Typography>
              {!entry.signedFileName && <Typography color="text.secondary">{vi ? 'Chưa có bản scan.' : 'No signed scan.'}</Typography>}
              {signed.isLoading && <CircularProgress size={24} />}
              {signed.isError && <Alert severity="error">{getErrorMessage(signed.error, vi ? 'Không thể mở bản scan.' : 'Could not open the signed scan.')}</Alert>}
              {signed.data && <SignedScan blob={signed.data} title={scanTitle} />}
            </Box>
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
    <Stack spacing={2}>
      <Typography variant="h4" component="h1">{vi ? 'Lịch sử hợp đồng' : 'Contract history'}</Typography>
      <Stack component="form" direction={{ xs: 'column', md: 'row' }} spacing={1.5}
        onSubmit={(event) => { event.preventDefault(); setSubmittedSearch(search.trim()); setPage(0); }}>
        <TextField select size="small" value={type} label={vi ? 'Loại hợp đồng' : 'Contract type'}
          sx={{ minWidth: 165 }} onChange={(event) => { setType(event.target.value as ServiceRequestType | ''); setPage(0); }}>
          <MenuItem value="">{vi ? 'Tất cả' : 'All'}</MenuItem>
          <MenuItem value="ONE_TIME">{vi ? 'Một lần' : 'One-time'}</MenuItem>
          <MenuItem value="RECURRING">{vi ? 'Định kỳ' : 'Recurring'}</MenuItem>
        </TextField>
        <TextField fullWidth size="small" label={vi ? 'Khách hàng, công trình hoặc mã đơn' : 'Customer, site, or request ID'}
          value={search} onChange={(event) => setSearch(event.target.value)} />
        <Button type="submit" variant="contained">{vi ? 'Tìm kiếm' : 'Search'}</Button>
      </Stack>
      {history.isError && <Alert severity="error">{getErrorMessage(history.error, vi ? 'Không thể tải lịch sử.' : 'Could not load contract history.')}</Alert>}
      {history.isPending && <CircularProgress size={24} />}
      {history.data?.items.length === 0 && <Typography color="text.secondary">{vi ? 'Không có hợp đồng phù hợp.' : 'No matching contracts.'}</Typography>}
      {history.data && (
        <Paper variant="outlined">
          <TableContainer>
            <Table>
              <TableHead><TableRow>
                <TableCell>{vi ? 'Khách hàng' : 'Customer'}</TableCell>
                <TableCell>{vi ? 'Công trình' : 'Sites'}</TableCell>
                <TableCell>{vi ? 'Loại hợp đồng' : 'Contract type'}</TableCell>
                <TableCell>{vi ? 'Tài liệu' : 'Documents'}</TableCell>
                <TableCell />
              </TableRow></TableHead>
              <TableBody>{history.data.items.map((entry) => (
                <TableRow key={entry.requestId}>
                  <TableCell>{entry.customerName}<Typography variant="caption" sx={{ display: 'block' }}>{entry.requestId}</Typography></TableCell>
                  <TableCell>{entry.assetNames || '—'}</TableCell>
                  <TableCell>{entry.contractType === 'RECURRING' ? (vi ? 'Định kỳ' : 'Recurring') : (vi ? 'Một lần' : 'One-time')}</TableCell>
                  <TableCell>{[entry.draftFileName, entry.signedFileName].filter(Boolean).join(' · ')}</TableCell>
                  <TableCell><Button onClick={() => setOpened(entry)}>{vi ? 'Xem chi tiết' : 'View details'}</Button></TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </TableContainer>
          <TablePagination component="div" count={history.data.total} page={page} rowsPerPage={history.data.size}
            rowsPerPageOptions={[]} onPageChange={(_, next) => setPage(next)} />
        </Paper>
      )}
      {opened && <ContractHistoryDetail key={opened.requestId} entry={opened} onClose={() => setOpened(null)} />}
    </Stack>
  );
}
