import { useState } from 'react';
import { Link } from 'react-router-dom';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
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
import { useAuthStore } from '@/features/auth/store/authStore';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { EmptyState } from '@/shared/ui/EmptyState';
import { MetricCard } from '@/shared/ui/MetricCard';
import { PaginationFooter } from '@/shared/ui/PaginationFooter';
import { paginateItems } from '@/shared/ui/pagination';
import { contractApi, type ManagerFinanceHistoryItem } from '../../api/contractApi';
import { formatConciseSubtitle, money } from './financeFormatters';

interface CommissionOrder {
  requestId: string;
  assetName: string | null;
  requestDescription: string | null;
  customerName: string | null;
  currency: string;
  grossCommission: number;
  netCommission: number;
  inspections: ManagerFinanceHistoryItem[];
}

const expandedColumn = { '@container (max-width: 780px)': { display: 'none' } } as const;
const compactDetail = { display: 'none', '@container (max-width: 780px)': { display: 'block' } } as const;

async function loadPlatformCommission(signal: AbortSignal) {
  const batchSize = 100;
  const first = await contractApi.listManagerFinanceHistory(0, batchSize, 'REVENUE');
  const items = [...first.content];
  const pageCount = Math.ceil(first.totalElements / first.size);
  for (let page = 1; page < pageCount; page++) {
    signal.throwIfAborted();
    const response = await contractApi.listManagerFinanceHistory(page, batchSize, 'REVENUE');
    items.push(...response.content);
  }

  const orders = new Map<string, CommissionOrder>();
  const seen = new Set<string>();
  let netTotal = 0;
  for (const item of items) {
    if (item.paymentStatus !== 'PAID' || seen.has(item.occurrenceId)) continue;
    seen.add(item.occurrenceId);
    const order: CommissionOrder = orders.get(item.requestId) ?? {
      requestId: item.requestId,
      assetName: item.assetName,
      requestDescription: item.requestDescription,
      customerName: item.customerName,
      currency: item.currency,
      grossCommission: 0,
      netCommission: 0,
      inspections: [],
    };
    order.inspections.push(item);
    order.grossCommission += item.commissionAmount;
    order.netCommission += item.netCommissionAmount;
    netTotal += item.netCommissionAmount;
    orders.set(item.requestId, order);
  }

  const { totalCommissionEarned, currency } = first.summary;
  if (
    seen.size !== first.totalElements ||
    Math.round(netTotal * 100) !== Math.round(totalCommissionEarned * 100)
  ) {
    throw new Error('Commission details do not match the financial summary');
  }

  return {
    totalCommissionEarned,
    currency,
    orders: [...orders.values()].sort((left, right) => right.netCommission - left.netCommission),
  };
}

export function PlatformCommissionPanel() {
  const { locale, t } = useLocale();
  const userId = useAuthStore((state) => state.userId);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ['finance-history', 'manager', 'commission', userId],
    queryFn: ({ signal }) => loadPlatformCommission(signal),
    staleTime: 30_000,
  });

  if (query.isError) {
    return (
      <Alert
        severity="error"
        action={
          <Button disabled={query.isFetching} onClick={() => void query.refetch()}>
            {t('Try again')}
          </Button>
        }
      >
        {t('Unable to load platform commission.')}
      </Alert>
    );
  }

  if (!query.data) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}>
        <CircularProgress aria-label={t('Loading…')} />
      </Box>
    );
  }

  const { totalCommissionEarned, currency, orders } = query.data;
  const selected = orders.find((order) => order.requestId === selectedId);
  const grossTotal = orders.reduce((sum, order) => sum + order.grossCommission, 0);
  const detailsLabel = locale === 'vi' ? 'Chi tiết hoa hồng' : 'Commission details';
  const term = search.trim().toLocaleLowerCase(locale);
  const matches = orders.filter((order) =>
    [order.assetName, order.requestDescription, order.customerName, order.requestId].some(
      (value) => value?.toLocaleLowerCase(locale).includes(term),
    ),
  );
  const result = paginateItems(matches, page);

  return (
    <Stack spacing={2} role="tabpanel" aria-label={t('Platform commission')}>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', gap: 2 }}>
        <MetricCard
          label={t('Gross commission')}
          value={money(grossTotal, locale, currency)}
          subtext={`${orders.length} ${locale === 'vi' ? 'đơn dịch vụ' : 'service requests'}`}
          showTrend={false}
          iconType="building"
        />
        <MetricCard
          label={t('Refund deductions')}
          value={money(grossTotal - totalCommissionEarned, locale, currency)}
          subtext={locale === 'vi' ? 'Hoa hồng trừ do hoàn tiền' : 'Commission reversed on completed refunds'}
          showTrend={false}
          iconType="alert"
        />
        <MetricCard
          label={t('Total platform commission')}
          value={money(totalCommissionEarned, locale, currency)}
          subtext={t('From settled inspections, after completed refund adjustments')}
          showTrend={false}
          iconType="wallet"
        />
      </Box>

      <Paper variant="outlined" sx={{ borderRadius: '10px', overflow: 'hidden' }}>
        <Stack direction="row" sx={{ p: 2, gap: 1.5, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
            {t('Commission by service request')}
          </Typography>
          {orders.length > 0 && (
            <TextField
              size="small"
              label={t('Search by asset, request, or customer')}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              sx={{ width: { xs: '100%', sm: 360 } }}
            />
          )}
        </Stack>
        {result.totalCount === 0 ? (
          <Box sx={{ px: 2, pb: 2 }}>
            <EmptyState title={t(orders.length > 0 ? 'No matching orders' : 'No settled inspections yet')} />
          </Box>
        ) : (
          <>
            <TableContainer sx={{ containerType: 'inline-size' }}>
              <Table size="small" aria-label={t('Commission by service request')} sx={{
                '& .MuiTableRow-root > .MuiTableCell-root.MuiTableCell-sizeSmall': { px: 1.5, fontVariantNumeric: 'tabular-nums' },
                '& .MuiTableRow-root > th.MuiTableCell-head': { whiteSpace: 'normal' },
              }}>
                <TableHead>
                  <TableRow>
                    <TableCell>{t('Asset / Contract')}</TableCell>
                    <TableCell sx={expandedColumn}>{t('Customer')}</TableCell>
                    <TableCell align="right" sx={expandedColumn}>{t('Gross commission')}</TableCell>
                    <TableCell align="right" sx={expandedColumn}>{t('Refund deductions')}</TableCell>
                    <TableCell align="right">{t('Net commission')}</TableCell>
                    <TableCell aria-label={t('Actions')} sx={{ width: 48 }} />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {result.items.map((order) => {
                    const gross = money(order.grossCommission, locale, order.currency);
                    const deductions = money(order.grossCommission - order.netCommission, locale, order.currency);
                    return (
                      <TableRow key={order.requestId} hover sx={{ cursor: 'pointer' }} onClick={() => setSelectedId(order.requestId)}>
                        <TableCell sx={{ overflowWrap: 'anywhere', verticalAlign: 'top' }}>
                          <Typography variant="body2" sx={{ fontWeight: 650 }}>
                            {order.assetName ?? order.requestDescription ?? order.requestId}
                          </Typography>
                          {order.assetName && (
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                              {formatConciseSubtitle(order.assetName, order.requestDescription, locale)}
                            </Typography>
                          )}
                          {order.customerName && (
                            <Typography variant="caption" color="text.secondary" sx={compactDetail}>
                              {order.customerName}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell sx={expandedColumn}>{order.customerName ?? '—'}</TableCell>
                        <TableCell align="right" sx={{ ...expandedColumn, whiteSpace: 'nowrap' }}>
                          {gross}
                        </TableCell>
                        <TableCell align="right" sx={{ ...expandedColumn, whiteSpace: 'nowrap' }}>
                          {deductions}
                        </TableCell>
                        <TableCell align="right" sx={{ verticalAlign: 'top' }}>
                          <Typography variant="body2" color="success.main" sx={{ whiteSpace: 'nowrap', fontWeight: 700 }}>
                            {money(order.netCommission, locale, order.currency)}
                          </Typography>
                          <Box sx={{ ...compactDetail, color: 'text.secondary' }}>
                            <Typography variant="caption" sx={{ display: 'block' }}>
                              {t('Gross commission')} {gross}
                            </Typography>
                            <Typography variant="caption" sx={{ display: 'block' }}>
                              {t('Refund deductions')} {deductions}
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell>
                          <IconButton color="primary" aria-label={`${detailsLabel}: ${order.assetName ?? order.requestId}`}>
                            <VisibilityOutlinedIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
            {result.totalPages > 1 && (
              <PaginationFooter
                page={result.page}
                pageSize={result.pageSize}
                totalCount={result.totalCount}
                onPageChange={setPage}
              />
            )}
          </>
        )}
      </Paper>
      <Dialog open={!!selected} onClose={() => setSelectedId(null)} fullWidth maxWidth="sm" aria-labelledby="commission-title">
        {selected && (
          <>
            <DialogTitle id="commission-title">{detailsLabel}</DialogTitle>
            <DialogContent dividers sx={{ overflowWrap: 'anywhere' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{selected.assetName ?? selected.requestId}</Typography>
              <Typography variant="body2" color="text.secondary">{selected.customerName}</Typography>
              <Typography variant="body2" sx={{ mt: 1 }}>{selected.requestDescription}</Typography>
              {selected.inspections.map((item) => (
                <Box key={item.occurrenceId} sx={{ borderTop: 1, borderColor: 'divider', mt: 2, pt: 2 }}>
                  <Typography variant="subtitle2">
                    {locale === 'vi' ? 'Đợt kiểm định' : 'Inspection'} #{item.occurrenceIndex} · {item.inspectorName ?? '—'}
                  </Typography>
                  <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 1, mb: 0, typography: 'body2', '& dd': { m: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' } }}>
                    <dt>{t('Gross commission')}</dt>
                    <dd>{money(item.commissionAmount, locale, item.currency)}</dd>
                    <dt>{t('Refund deductions')}</dt>
                    <dd>{money(item.commissionAmount - item.netCommissionAmount, locale, item.currency)}</dd>
                    <dt>{t('Net commission')}</dt>
                    <dd><strong>{money(item.netCommissionAmount, locale, item.currency)}</strong></dd>
                  </Box>
                </Box>
              ))}
              <Stack direction="row" sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: 'divider', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <Typography sx={{ fontWeight: 700 }}>{t('Total platform commission')}</Typography>
                <Typography sx={{ fontWeight: 700 }} color="success.main">{money(selected.netCommission, locale, selected.currency)}</Typography>
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setSelectedId(null)}>{t('Close')}</Button>
              <Button component={Link} to={`/manager/contracts?requestId=${selected.requestId}`} variant="contained">{t('Open contract')}</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Stack>
  );
}
