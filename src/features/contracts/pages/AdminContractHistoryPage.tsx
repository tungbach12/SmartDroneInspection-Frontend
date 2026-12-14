import { lazy, Suspense, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider,
  InputAdornment, MenuItem, Paper, Stack, Tab, Tabs, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { InlinePdfViewer } from '@/shared/ui/InlinePdfViewer';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PaginationFooter } from '@/shared/ui/PaginationFooter';
import { contractDocumentApi, type ContractHistoryEntry } from '../api/contractDocumentApi';
import type { ServiceRequestType } from '../api/contractApi';

const Editor = lazy(() => import('@/shared/ui/DocxEmbeddedEditor'));
const previewHeight = 'clamp(360px, 60dvh, 820px)';
type DocumentTab = 'signed' | 'draft';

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
    : <InlinePdfViewer blob={blob} title={title} height={previewHeight} />;
}

function ContractDocumentPane({ id, tabId, active, fileName, children }: {
  id: string;
  tabId: string;
  active: boolean;
  fileName: string | null;
  children: ReactNode;
}) {
  return (
    <Box role="tabpanel" id={id} aria-labelledby={tabId} hidden={!active}>
      {active && <>
        {fileName && (
          <Typography variant="caption" color="text.secondary" component="div"
            noWrap title={fileName} sx={{ px: 2, pt: 1.25 }}>{fileName}</Typography>
        )}
        <Box sx={{ minWidth: 0, p: 1.5 }}>{children}</Box>
      </>}
    </Box>
  );
}

function ContractHistoryDetail({ entry, onClose }: { entry: ContractHistoryEntry; onClose: () => void }) {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const tabId = useId();
  const [activeDocument, setActiveDocument] = useState<DocumentTab>(entry.signedFileName ? 'signed' : 'draft');
  const [editorError, setEditorError] = useState(false);
  const draft = useQuery({
    queryKey: ['history-docx', entry.requestId],
    queryFn: () => contractDocumentApi.draftFile(entry.requestId),
    enabled: activeDocument === 'draft' && Boolean(entry.draftFileName),
    staleTime: Infinity,
    gcTime: 0,
  });
  const signed = useQuery({
    queryKey: ['history-signed', entry.requestId],
    queryFn: () => contractDocumentApi.signedFile(entry.requestId),
    enabled: activeDocument === 'signed' && Boolean(entry.signedFileName),
    staleTime: Infinity,
    gcTime: 0,
  });
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'VND' });
  const formatMoney = (amount: number | null | undefined) => amount == null ? '—' : money.format(amount);
  const scanTitle = vi ? 'Bản ký' : 'Signed copy';
  const draftTitle = vi ? 'Bản nháp Word' : 'Word draft';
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
          <Paper variant="outlined" sx={{ minWidth: 0, overflow: 'hidden', borderRadius: 2 }}>
            <Tabs value={activeDocument} onChange={(_, value: DocumentTab) => {
              setActiveDocument(value);
              setEditorError(false);
            }} aria-label={vi ? 'Tài liệu hợp đồng' : 'Contract documents'}
              sx={{ borderBottom: 1, borderColor: 'divider', px: { xs: 0, sm: 1.5 } }}>
              <Tab value="signed" label={scanTitle} id={`${tabId}-signed`} aria-controls={`${tabId}-signed-panel`} />
              <Tab value="draft" label={draftTitle} id={`${tabId}-draft`} aria-controls={`${tabId}-draft-panel`} />
            </Tabs>
            <ContractDocumentPane id={`${tabId}-signed-panel`} tabId={`${tabId}-signed`}
              active={activeDocument === 'signed'} fileName={entry.signedFileName}>
              {!entry.signedFileName && <Typography color="text.secondary">{vi ? 'Chưa có bản ký.' : 'No signed copy.'}</Typography>}
              {signed.isLoading && <CircularProgress size={24} />}
              {signed.isError && <Alert severity="error">{getErrorMessage(signed.error, vi ? 'Không thể mở bản ký.' : 'Could not open the signed copy.')}</Alert>}
              {signed.data && <SignedScan blob={signed.data} title={scanTitle} />}
            </ContractDocumentPane>
            <ContractDocumentPane id={`${tabId}-draft-panel`} tabId={`${tabId}-draft`}
              active={activeDocument === 'draft'} fileName={entry.draftFileName}>
              {!entry.draftFileName && <Typography color="text.secondary">{vi ? 'Chưa có bản nháp Word.' : 'No Word draft.'}</Typography>}
              {draft.isLoading && <CircularProgress size={24} />}
              {(draft.isError || editorError) && <Alert severity="error">{getErrorMessage(draft.error, vi ? 'Không thể mở bản nháp Word.' : 'Could not open the Word draft.')}</Alert>}
              {draft.data && <Suspense fallback={<CircularProgress size={24} />}>
                <Editor document={draft.data} mode="viewing" height={previewHeight} onError={() => setEditorError(true)} />
              </Suspense>}
            </ContractDocumentPane>
          </Paper>
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>{vi ? 'Đóng' : 'Close'}</Button></DialogActions>
    </Dialog>
  );
}

export default function AdminContractHistoryPage() {
  const { locale, t } = useLocale();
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
      <PageHeader
        title={vi ? 'Lịch sử hợp đồng' : 'Contract history'}
        subtitle={
          vi
            ? 'Tra cứu và xem lại các hợp đồng kiểm định đã ký theo từng yêu cầu.'
            : 'Browse and inspect signed service contracts across requests.'
        }
        breadcrumbs={[
          { label: t('Dashboard'), to: '/admin/dashboard' },
          { label: vi ? 'Lịch sử hợp đồng' : 'Contract history' },
        ]}
      />
      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Stack component="form" direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ p: 2 }}
          onSubmit={(event) => {
            event.preventDefault();
            setSubmittedSearch(search.trim().replace(/^#([0-9a-f]{8})$/i, '$1'));
            setPage(0);
          }}>
          <TextField select size="small" value={type || 'ALL'} label={vi ? 'Loại hợp đồng' : 'Contract type'}
            sx={{ minWidth: { md: 165 } }} onChange={(event) => { setType(event.target.value === 'ALL' ? '' : event.target.value as ServiceRequestType); setPage(0); }}>
            <MenuItem value="ALL">{vi ? 'Tất cả' : 'All'}</MenuItem>
            <MenuItem value="ONE_TIME">{vi ? 'Một lần' : 'One-time'}</MenuItem>
            <MenuItem value="RECURRING">{vi ? 'Định kỳ' : 'Recurring'}</MenuItem>
          </TextField>
          <TextField fullWidth size="small"
            label={vi ? 'Tên khách hàng, tên/mã công trình hoặc mã yêu cầu' : 'Customer name, site name/code, or request ID'}
            value={search} onChange={(event) => {
              const value = event.target.value;
              setSearch(value);
              if (!value.trim() && submittedSearch) {
                setSubmittedSearch('');
                setPage(0);
              }
            }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> } }} />
          <Button type="submit" variant="contained" disableElevation sx={{ px: 2.5, whiteSpace: 'nowrap' }}>{vi ? 'Tìm kiếm' : 'Search'}</Button>
        </Stack>
        <Divider />
        {history.isError && <Alert severity="error" sx={{ m: 2 }}>{getErrorMessage(history.error, vi ? 'Không thể tải lịch sử.' : 'Could not load contract history.')}</Alert>}
        {history.isLoading && <Box sx={{ p: 3, textAlign: 'center' }}><CircularProgress size={24} /></Box>}
        {history.data && (
          <>
            <TableContainer>
              <Table size="small" sx={{ minWidth: 640, tableLayout: 'fixed' }}>
                <TableHead sx={{ bgcolor: 'action.hover' }}><TableRow>
                  <TableCell sx={{ width: '40%' }}>{vi ? 'Hợp đồng' : 'Contract'}</TableCell>
                  <TableCell sx={{ width: '19%' }}>{vi ? 'Loại hợp đồng' : 'Contract type'}</TableCell>
                  <TableCell>{vi ? 'Hồ sơ hợp đồng' : 'Contract file'}</TableCell>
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
                      <Chip size="small" variant="outlined" color={entry.signedFileName ? 'success' : 'default'}
                        label={entry.signedFileName ? (vi ? 'Bản ký' : 'Signed copy') : (vi ? 'Bản nháp' : 'Draft')} />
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
            <PaginationFooter
              page={page + 1}
              pageSize={history.data.size}
              totalCount={history.data.total}
              onPageChange={(nextPage) => setPage(nextPage - 1)}
              ariaLabel={vi ? 'Phân trang lịch sử hợp đồng' : 'Contract history pagination'}
            />
          </>
        )}
      </Paper>
      {opened && <ContractHistoryDetail key={opened.requestId} entry={opened} onClose={() => setOpened(null)} />}
    </>
  );
}
