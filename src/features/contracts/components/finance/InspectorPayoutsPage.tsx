import { refundLabels, resolvePayoutChipMeta } from './financeFormatters';
import {Impacts} from './RefundReviews';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import { InspectorPayoutBankCard } from '@/features/auth/components/profile/InspectorPayoutBankCard';
import { useAuthStore } from '@/features/auth/store/authStore';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PaginationFooter } from '@/shared/ui/PaginationFooter';
import {
  contractApi,
  type OccurrenceFinanceHistoryDetail,
  type OccurrenceFinanceHistoryItem,
} from '../../api/contractApi';
import { localizeAutoRequestDescription } from '../../shared/contractStage';
import { formatPaymentMethodLabel, money } from './financeFormatters';

export function InspectorPayoutsPage() {
  const { locale, t, formatDateTime } = useLocale();
  const currentUser = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const page = Math.max(0, Number(params.get('page') ?? '0') || 0);

  const [bankDialogOpen, setBankDialogOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState('ALL');
  const [historyMethodFilter, setHistoryMethodFilter] = useState('ALL');
  const [historyFromDate, setHistoryFromDate] = useState('');
  const [historyToDate, setHistoryToDate] = useState('');
  const [requestError, setRequestError] = useState<string | null>(null);
  const [detail, setDetail] = useState<OccurrenceFinanceHistoryDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const loadedOccurrenceRef = useRef<string | null>(null);
  const occurrenceParam = params.get('occurrence');

  const resetPageParam = () => {
    setParams((current) => {
      if (!current.has('page')) return current;
      const next = new URLSearchParams(current);
      next.delete('page');
      return next;
    });
  };

  const hasFilters = Boolean(
    historySearch.trim() ||
      historyStatusFilter !== 'ALL' ||
      historyMethodFilter !== 'ALL' ||
      historyFromDate ||
      historyToDate,
  );

  const historyQuery = useQuery({
    queryKey: [
      'finance-history',
      'inspector',
      page,
      historySearch.trim(),
      historyStatusFilter,
      historyMethodFilter,
      historyFromDate,
      historyToDate,
    ],
    queryFn: () => {
      const filters = hasFilters
        ? {
            ...(historyStatusFilter !== 'ALL' ? { status: historyStatusFilter } : {}),
            ...(historyMethodFilter !== 'ALL' ? { method: historyMethodFilter } : {}),
            ...(historySearch.trim() ? { search: historySearch.trim() } : {}),
            ...(historyFromDate ? { from: historyFromDate } : {}),
            ...(historyToDate ? { to: historyToDate } : {}),
          }
        : undefined;
      return filters
        ? contractApi.listInspectorFinanceHistory(page, 20, filters)
        : contractApi.listInspectorFinanceHistory(page, 20);
    },
  });

  const openDetail = async (item: OccurrenceFinanceHistoryItem) => {
    loadedOccurrenceRef.current = item.occurrenceId;
    setDetailLoading(true);
    setDetail(null);
    try {
      const result = await contractApi.getInspectorFinanceHistoryDetail(item.occurrenceId);
      setDetail(result);
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set('occurrence', item.occurrenceId);
          return next;
        },
        { replace: false },
      );
    } catch (err) {
      setRequestError(
        getErrorMessage(err, t('Unable to load payment details. Please try again.')),
      );
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    if (!occurrenceParam || loadedOccurrenceRef.current === occurrenceParam) {
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    setDetail(null);
    void contractApi
      .getInspectorFinanceHistoryDetail(occurrenceParam)
      .then((result) => {
        if (!cancelled) {
          loadedOccurrenceRef.current = occurrenceParam;
          setDetail(result);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRequestError(
            getErrorMessage(err, t('Unable to load payment details. Please try again.')),
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setDetailLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [occurrenceParam]);

  const closeDetail = () => {
    loadedOccurrenceRef.current = null;
    setDetail(null);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('occurrence');
        return next;
      },
      { replace: false },
    );
  };

  const formatTime = (value: string | null) => (value ? formatDateTime(value) : '—');
  const items = historyQuery.data?.content ?? null;
  const total = historyQuery.data?.totalElements ?? 0;
  const loading = historyQuery.isLoading;
  const error =
    requestError ??
    (historyQuery.isError
      ? getErrorMessage(historyQuery.error, t('Unable to load payment history. Please try again.'))
      : null);

  const hasBankSetup = Boolean(
    currentUser?.payoutBankName?.trim() &&
      currentUser?.payoutBankAccountNumber?.trim() &&
      currentUser?.payoutBankAccountHolder?.trim(),
  );

  return (
    <Box className="workspace-page">
      <PageHeader
        title={t('Payout history')}
        breadcrumbs={[
          { label: t('Operations'), to: '/operations/dashboard' },
          { label: t('Payout history') },
        ]}
      />

      <Stack spacing={2}><Impacts/>
        {hasBankSetup && currentUser ? (
          <Paper
            variant="outlined"
            sx={{
              px: 2,
              py: 1.5,
              borderRadius: '12px',
              borderColor: 'divider',
              bgcolor: 'background.paper',
            }}
          >
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.5}
              sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}
            >
              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block' }}>
                  {t('Payout bank account')}
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {currentUser.payoutBankName} ·{' '}
                  <Box component="span" sx={{ fontFamily: 'monospace' }}>
                    {currentUser.payoutBankAccountNumber}
                  </Box>{' '}
                  · {currentUser.payoutBankAccountHolder}
                  {currentUser.payoutBankBranch ? ` (${currentUser.payoutBankBranch})` : ''}
                </Typography>
              </Box>
              <Button
                size="small"
                variant="outlined"
                onClick={() => setBankDialogOpen(true)}
                sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px', flexShrink: 0 }}
              >
                {t('Edit bank account')}
              </Button>
            </Stack>
          </Paper>
        ) : (
          <Alert
            severity="warning"
            sx={{ borderRadius: '10px', alignItems: 'center' }}
            action={
              <Button
                color="inherit"
                size="small"
                onClick={() => setBankDialogOpen(true)}
                sx={{ textTransform: 'none', fontWeight: 650, whiteSpace: 'nowrap' }}
              >
                {t('Set up bank account')}
              </Button>
            }
          >
            {t('Set up your payout bank account so the Platform Manager can transfer your earnings.')}
          </Alert>
        )}

        <Paper variant="outlined" sx={{ p: 1.5, borderRadius: '10px' }}>
          <Box
            sx={{
              display: 'grid',
              gap: 1.25,
              alignItems: 'center',
              gridTemplateColumns: {
                xs: '1fr',
                sm: 'repeat(2, minmax(0, 1fr))',
                md: 'repeat(4, minmax(0, 1fr))',
                lg: hasFilters
                  ? 'minmax(200px, 1.5fr) minmax(130px, 1fr) minmax(130px, 1fr) minmax(140px, 1fr) minmax(140px, 1fr) auto'
                  : 'minmax(200px, 1.5fr) minmax(130px, 1fr) minmax(130px, 1fr) minmax(140px, 1fr) minmax(140px, 1fr)',
              },
            }}
          >
            <TextField
              size="small"
              fullWidth
              label={t('Search')}
              placeholder={t('Asset, contract, ref…')}
              value={historySearch}
              onChange={(e) => {
                setHistorySearch(e.target.value);
                resetPageParam();
              }}
              sx={{ gridColumn: { xs: '1 / -1', lg: 'auto' } }}
            />
            <TextField
              select
              size="small"
              fullWidth
              label={t('Status')}
              value={historyStatusFilter}
              onChange={(e) => {
                setHistoryStatusFilter(e.target.value);
                resetPageParam();
              }}
            >
              <MenuItem value="ALL">{t('All statuses')}</MenuItem>
              <MenuItem value="PAID">{t('PAID')}</MenuItem>
              <MenuItem value="PAYMENT_DUE">{t('PAYMENT_DUE')}</MenuItem>
              <MenuItem value="OVERDUE">{t('OVERDUE')}</MenuItem>
            </TextField>
            <TextField
              select
              size="small"
              fullWidth
              label={t('Method')}
              value={historyMethodFilter}
              onChange={(e) => {
                setHistoryMethodFilter(e.target.value);
                resetPageParam();
              }}
            >
              <MenuItem value="ALL">{t('All')}</MenuItem>
              <MenuItem value="SEPAY">Sepay (VietQR)</MenuItem>
              <MenuItem value="VNPAY">VNPay</MenuItem>
            </TextField>
            <TextField
              size="small"
              fullWidth
              type="date"
              label={t('From')}
              value={historyFromDate}
              onChange={(e) => {
                setHistoryFromDate(e.target.value);
                resetPageParam();
              }}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <TextField
              size="small"
              fullWidth
              type="date"
              label={t('To')}
              value={historyToDate}
              onChange={(e) => {
                setHistoryToDate(e.target.value);
                resetPageParam();
              }}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            {hasFilters && (
              <Button
                size="small"
                onClick={() => {
                  setHistorySearch('');
                  setHistoryStatusFilter('ALL');
                  setHistoryMethodFilter('ALL');
                  setHistoryFromDate('');
                  setHistoryToDate('');
                  resetPageParam();
                }}
                sx={{
                  textTransform: 'none',
                  fontWeight: 600,
                  gridColumn: { xs: '1 / -1', lg: 'auto' },
                  justifySelf: { xs: 'start', lg: 'end' },
                }}
              >
                {t('Clear')}
              </Button>
            )}
          </Box>
        </Paper>

        {error && (
          <Alert severity="error" onClose={() => setRequestError(null)}>
            {error}
          </Alert>
        )}
        {loading && (
          <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}>
            <CircularProgress />
          </Box>
        )}
        {!loading && items?.length === 0 && <EmptyState title={t('No payment history yet')} />}

        {!loading && Boolean(items?.length) && (
          <Paper
            variant="outlined"
            sx={{ borderRadius: '12px', overflow: 'hidden', bgcolor: 'background.paper', boxShadow: 'none' }}
          >
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="medium" sx={{ '& th': { whiteSpace: 'nowrap' } }}>
                <TableHead>
                  <TableRow sx={{ bgcolor: 'background.default' }}>
                    <TableCell>{t('Date')}</TableCell>
                    <TableCell>{t('Inspection')}</TableCell>
                    <TableCell>{t('Customer')}</TableCell>
                    <TableCell align="right">{t('Net received')}</TableCell>
                    <TableCell>{t('Method')}</TableCell>
                    <TableCell>{t('Status')}</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(items as OccurrenceFinanceHistoryItem[]).map((item) => (
                    <TableRow
                      key={item.occurrenceId}
                      hover
                      sx={{ cursor: 'pointer' }}
                      onClick={() => void openDetail(item)}
                    >
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatTime(item.confirmedAt)}</TableCell>
                      <TableCell sx={{ maxWidth: 240, overflow: 'hidden' }}>
                        <Typography noWrap title={item.assetName ?? undefined} sx={{ fontWeight: 600 }}>
                          {item.assetName ?? t('Asset')}
                        </Typography>
                        <Typography variant="caption" noWrap color="text.secondary" sx={{ display: 'block' }}>
                          {item.requestDescription
                            ? localizeAutoRequestDescription(item.requestDescription, locale)
                            : `${t('Occurrence')} #${item.occurrenceIndex}`}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ maxWidth: 180, overflow: 'hidden' }}>
                        <Typography variant="body2" noWrap>
                          {item.counterpartyName ?? '—'}
                        </Typography>
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        {money(item.amount, locale, item.currency)}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        {formatPaymentMethodLabel(item.paymentMethod, t)}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Chip size="small" color={item.status === 'ADVANCED' ? 'info' : 'success'} label={t(item.status)} />
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Button size="small" sx={{ whiteSpace: 'nowrap' }}>
                          {t('Details')}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
            <PaginationFooter
              page={page + 1}
              pageSize={20}
              totalCount={total}
              onPageChange={(nextPage) =>
                setParams((current) => {
                  const next = new URLSearchParams(current);
                  if (nextPage <= 1) {
                    next.delete('page');
                  } else {
                    next.set('page', String(nextPage - 1));
                  }
                  return next;
                })
              }
              ariaLabel={t('Payment history pagination')}
            />
          </Paper>
        )}
      </Stack>

      <Dialog open={detailLoading || detail !== null} onClose={closeDetail} fullWidth maxWidth="sm">
        <DialogTitle>{t('Payout details')}</DialogTitle>
        <DialogContent dividers>
          {detailLoading && (
            <Box sx={{ display: 'grid', placeItems: 'center', py: 4 }}>
              <CircularProgress />
            </Box>
          )}
          {detail && (
            <Stack spacing={2}>
              <Box>
                <Typography variant="overline">{t('Net received')}</Typography>
                <Typography variant="h4" sx={{ fontWeight: 700 }}>
                  {money(detail.inspectorNetPayout, locale, detail.currency)}
                </Typography>
              </Box>
              <Divider />
              <DetailRow label={t('Status')} value={locale === 'vi' ? t(resolvePayoutChipMeta(detail.payoutStatus).label) : detail.payoutStatus} />
              <DetailRow
                label={t('Payment method')}
                value={formatPaymentMethodLabel(detail.payout?.method ?? detail.payment?.method, t)}
              />
              <DetailRow label={t('Payment confirmed')} value={formatTime(detail.paymentConfirmedAt)} />
              {detail.totalPrice != null && (
                <DetailRow
                  label={t('Contract value')}
                  value={money(detail.totalPrice, locale, detail.currency)}
                />
              )}
              {detail.commissionAmount != null && (
                <DetailRow
                  label={
                    detail.commissionRate != null
                      ? `${t('Platform commission')} (${detail.commissionRate}%)`
                      : t('Platform commission')
                  }
                  value={money(detail.commissionAmount, locale, detail.currency)}
                />
              )}
              {detail.payout?.advance && (
                <>
                  <DetailRow label={t('Paid in advance')} value={money(detail.payout.advance.amount, locale, detail.currency)} />
                  <DetailRow label={t('Advance transfer reference')} value={detail.payout.advance.reference} />
                  <DetailRow label={t('Advance recorded')} value={formatTime(detail.payout.advance.recordedAt)} />
                  <DetailRow label={t('Remaining to pay Inspector')} value={money(detail.payout.advance.remainingToPay, locale, detail.currency)} />
                </>
              )}
              <DetailRow label={t('Payout reference')} value={detail.payoutReference} />
              <DetailRow label={t('Payout recorded')} value={formatTime(detail.payoutRecordedAt)} />
              {((detail.refundStatus && detail.refundStatus !== 'NONE') ||
                (detail.refundedAmount ?? 0) > 0) && (
                <>
                  <DetailRow label={t('Refund status')} value={locale === 'vi' && detail.refundStatus ? refundLabels[detail.refundStatus] ?? detail.refundStatus : detail.refundStatus} />
                  <DetailRow
                    label={t('Refunded amount')}
                    value={money(detail.refundedAmount, locale, detail.currency)}
                  />
                </>
              )}
              <DetailRow label={t('Occurrence')} value={`#${detail.occurrenceIndex}`} />
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          {detail?.inspectionId && (
            <Button
              variant="outlined"
              size="small"
              startIcon={<OpenInNewRoundedIcon fontSize="small" />}
              onClick={() => navigate(`/operations/inspections/${detail.inspectionId}`)}
              sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
            >
              {t('Open inspection')}
            </Button>
          )}
          {detail && (
            <Button
              size="small"
              startIcon={<OpenInNewRoundedIcon fontSize="small" />}
              onClick={() => navigate(`/operations/contracts?requestId=${detail.requestId}`)}
              sx={{ textTransform: 'none', fontWeight: 600 }}
            >
              {t('Open service request')}
            </Button>
          )}
          <Button startIcon={<ArrowBackRoundedIcon />} onClick={closeDetail}>
            {t('Close')}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={bankDialogOpen} onClose={() => setBankDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogContent sx={{ pt: 3 }}>
          <InspectorPayoutBankCard compact onSaved={() => setBankDialogOpen(false)} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setBankDialogOpen(false)}>{t('Close')}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

function DetailRow({ label, value }: { label: string; value: string | number | null | undefined }) {
  return (
    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
      <Typography color="text.secondary">{label}</Typography>
      <Typography sx={{ textAlign: 'right', fontWeight: 500 }}>{value ?? '—'}</Typography>
    </Stack>
  );
}
