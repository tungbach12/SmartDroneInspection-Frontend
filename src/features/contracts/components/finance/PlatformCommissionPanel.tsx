import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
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
import { contractApi } from '../../api/contractApi';
import { formatConciseSubtitle, money } from './financeFormatters';

interface CommissionOrder {
  requestId: string;
  assetName: string | null;
  requestDescription: string | null;
  customerName: string | null;
  currency: string;
  grossCommission: number;
  netCommission: number;
}

const expandedColumn = { display: { xs: 'none', md: 'table-cell' } } as const;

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
    const order = orders.get(item.requestId) ?? {
      requestId: item.requestId,
      assetName: item.assetName,
      requestDescription: item.requestDescription,
      customerName: item.customerName,
      currency: item.currency,
      grossCommission: 0,
      netCommission: 0,
    };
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
  const term = search.trim().toLocaleLowerCase(locale);
  const matches = orders.filter((order) =>
    [order.assetName, order.requestDescription, order.customerName, order.requestId].some(
      (value) => value?.toLocaleLowerCase(locale).includes(term),
    ),
  );
  const result = paginateItems(matches, page);

  return (
    <Stack spacing={2} role="tabpanel" aria-label={t('Platform commission')}>
      <Box sx={{ width: { xs: '100%', sm: 360 } }}>
        <MetricCard
          label={t('Total platform commission')}
          value={money(totalCommissionEarned, locale, currency)}
          subtext={t('From settled inspections, after completed refund adjustments')}
          showTrend={false}
          iconType="wallet"
        />
      </Box>

      <Paper variant="outlined" sx={{ borderRadius: '10px', overflow: 'hidden' }}>
        <Stack spacing={1.5} sx={{ p: 2 }}>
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
            <TableContainer>
              <Table size="small" aria-label={t('Commission by service request')}>
                <TableHead>
                  <TableRow>
                    <TableCell>{t('Asset / Contract')}</TableCell>
                    <TableCell sx={expandedColumn}>{t('Customer')}</TableCell>
                    <TableCell align="right" sx={expandedColumn}>{t('Gross commission')}</TableCell>
                    <TableCell align="right" sx={expandedColumn}>{t('Refund deductions')}</TableCell>
                    <TableCell align="right">{t('Net commission')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {result.items.map((order) => {
                    const gross = money(order.grossCommission, locale, order.currency);
                    const deductions = money(order.grossCommission - order.netCommission, locale, order.currency);
                    return (
                      <TableRow key={order.requestId} hover>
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
                            <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'block', md: 'none' } }}>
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
                          <Typography variant="body2" sx={{ whiteSpace: 'nowrap', fontWeight: 700 }}>
                            {money(order.netCommission, locale, order.currency)}
                          </Typography>
                          <Box sx={{ display: { xs: 'block', md: 'none' }, color: 'text.secondary' }}>
                            <Typography variant="caption" sx={{ display: 'block' }}>
                              {t('Gross commission')} {gross}
                            </Typography>
                            <Typography variant="caption" sx={{ display: 'block' }}>
                              {t('Refund deductions')} {deductions}
                            </Typography>
                          </Box>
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
    </Stack>
  );
}
