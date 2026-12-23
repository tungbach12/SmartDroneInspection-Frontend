import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Box,
  Button,
  Chip,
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
  useMediaQuery,
  useTheme,
} from '@mui/material';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PaginationFooter } from '@/shared/ui/PaginationFooter';
import { QueryState } from '@/shared/ui/QueryState';
import { StatusChip } from '@/shared/ui/StatusChip';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { contractApi } from '../api/contractApi';

/**
 * Filterable inbound Sepay / VNPay gateway webhook audit log for the Admin Audit & logs hub.
 */
export function GatewayVerificationLogPanel({
  portal,
  hideRefresh = false,
}: {
  portal: 'admin';
  hideRefresh?: boolean;
}) {
  const { locale, formatDateTime, t } = useLocale();
  const isMobile = useMediaQuery(useTheme().breakpoints.down('sm'));
  const isVi = locale === 'vi';
  const [page, setPage] = useState(0);
  const [gatewayFilter, setGatewayFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const query = useQuery({
    queryKey: [
      'gateway-transactions',
      page,
      gatewayFilter,
      statusFilter,
      search.trim(),
      fromDate,
      toDate,
    ],
    queryFn: () =>
      contractApi.listGatewayTransactions({
        page,
        size: 25,
        ...(gatewayFilter !== 'ALL' ? { gateway: gatewayFilter } : {}),
        ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(fromDate ? { from: fromDate } : {}),
        ...(toDate ? { to: toDate } : {}),
      }),
  });

  const data = query.data;
  const items = data?.items ?? [];
  const totalPages = data?.totalPages ?? 0;

  return (
    <Stack spacing={1.75} data-testid="gateway-verification-panel">
      {data && (
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
          <Chip
            size="small"
            variant="outlined"
            color={data.appliedCount > 0 ? 'success' : 'default'}
            label={`APPLIED: ${data.appliedCount}`}
            sx={{ fontWeight: data.appliedCount > 0 ? 700 : 500 }}
          />
          <Chip
            size="small"
            variant="outlined"
            color={data.mismatchCount > 0 ? 'warning' : 'default'}
            label={`MISMATCH: ${data.mismatchCount}`}
            sx={{ fontWeight: data.mismatchCount > 0 ? 700 : 500 }}
          />
          <Chip
            size="small"
            variant="outlined"
            color="default"
            label={`NOT FOUND: ${data.orderNotFoundCount}`}
          />
          <Chip
            size="small"
            variant="outlined"
            color={data.rejectedCount > 0 ? 'error' : 'default'}
            label={`REJECTED: ${data.rejectedCount}`}
            sx={{ fontWeight: data.rejectedCount > 0 ? 700 : 500 }}
          />
          <Chip
            size="small"
            variant="outlined"
            color={data.errorCount > 0 ? 'error' : 'default'}
            label={`ERROR: ${data.errorCount}`}
            sx={{ fontWeight: data.errorCount > 0 ? 700 : 500 }}
          />
        </Stack>
      )}

      <Paper variant="outlined" sx={{ p: 1.5, borderRadius: '10px' }}>
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={1.25}
          sx={{ alignItems: { md: 'center' }, flexWrap: 'wrap', gap: 1.25 }}
        >
          <TextField
            size="small"
            label={isVi ? 'Mã đơn / External ID' : 'Order / External ID'}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            sx={{ minWidth: 200, flex: 1 }}
          />
          <TextField
            select
            size="small"
            label={isVi ? 'Cổng' : 'Gateway'}
            value={gatewayFilter}
            onChange={(e) => {
              setGatewayFilter(e.target.value);
              setPage(0);
            }}
            sx={{ minWidth: 130 }}
          >
            <MenuItem value="ALL">{t('All')}</MenuItem>
            <MenuItem value="SEPAY">Sepay</MenuItem>
            <MenuItem value="VNPAY">VNPay</MenuItem>
          </TextField>
          <TextField
            select
            size="small"
            label={t('Status')}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(0);
            }}
            sx={{ minWidth: 165 }}
          >
            <MenuItem value="ALL">{t('All statuses')}</MenuItem>
            <MenuItem value="APPLIED">APPLIED</MenuItem>
            <MenuItem value="AMOUNT_MISMATCH">AMOUNT_MISMATCH</MenuItem>
            <MenuItem value="ORDER_NOT_FOUND">ORDER_NOT_FOUND</MenuItem>
            <MenuItem value="REJECTED">REJECTED</MenuItem>
            <MenuItem value="ERROR">ERROR</MenuItem>
          </TextField>
          <TextField
            size="small"
            type="date"
            label={isVi ? 'Từ' : 'From'}
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(0);
            }}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{ width: 145 }}
          />
          <TextField
            size="small"
            type="date"
            label={isVi ? 'Đến' : 'To'}
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setPage(0);
            }}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{ width: 145 }}
          />
          {!hideRefresh && (
            <Button
              size="small"
              startIcon={<RefreshRounded />}
              onClick={() => void query.refetch()}
              disabled={query.isFetching}
              sx={{ textTransform: 'none', fontWeight: 600 }}
            >
              {t('Refresh')}
            </Button>
          )}
        </Stack>
      </Paper>

      <QueryState
        isLoading={query.isLoading}
        error={query.error}
        onRetry={() => void query.refetch()}
        isEmpty={!query.isLoading && items.length === 0}
        empty={<EmptyState title={isVi ? 'Chưa có log đối soát cổng thanh toán' : 'No gateway logs'} />}
      >
        <Paper variant="outlined" sx={{ borderRadius: '10px', overflow: 'hidden' }}>
          {isMobile ? (
            <Stack divider={<Divider />}>
              {items.map((row) => (
                <Box key={row.id} sx={{ p: 2 }}>
                  <Stack spacing={0.75}>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                      <Chip size="small" variant="outlined" label={row.gateway} sx={{ fontWeight: 700 }} />
                      <StatusChip
                        status={row.status}
                        tone={
                          row.status === 'APPLIED'
                            ? 'success'
                            : row.status === 'AMOUNT_MISMATCH'
                              ? 'warning'
                              : 'error'
                        }
                        label={row.status}
                      />
                    </Stack>
                    <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                      {row.amount != null
                        ? `${new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US').format(row.amount)} ₫`
                        : '—'}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}>
                      {row.orderCode ?? '—'} · {row.externalId ?? '—'}
                    </Typography>
                    {row.detail && (
                      <Typography variant="caption" color="text.secondary">
                        {row.detail}
                      </Typography>
                    )}
                    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                      <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                        {row.receivedAt ? formatDateTime(row.receivedAt) : '—'}
                      </Typography>
                      {row.matchedRequestId && (
                        <Button
                          component={Link}
                          to={`/${portal}/contracts?requestId=${row.matchedRequestId}`}
                          size="small"
                          endIcon={<OpenInNewRoundedIcon fontSize="small" />}
                          sx={{ textTransform: 'none', fontWeight: 600 }}
                        >
                          {row.matchedTargetKind ?? 'Request'}
                        </Button>
                      )}
                    </Stack>
                  </Stack>
                </Box>
              ))}
            </Stack>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>{isVi ? 'Thời gian' : 'Received'}</TableCell>
                    <TableCell>{isVi ? 'Cổng' : 'Gateway'}</TableCell>
                    <TableCell>{isVi ? 'Mã lệnh' : 'Order code'}</TableCell>
                    <TableCell>{isVi ? 'Mã GD ngoài' : 'External ID'}</TableCell>
                    <TableCell align="right">{t('Amount')}</TableCell>
                    <TableCell>{t('Status')}</TableCell>
                    <TableCell>{isVi ? 'Chi tiết' : 'Detail'}</TableCell>
                    <TableCell align="right" />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.map((row) => (
                    <TableRow key={row.id} hover>
                      <TableCell sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                        {row.receivedAt ? formatDateTime(row.receivedAt) : '—'}
                      </TableCell>
                      <TableCell>
                        <Chip size="small" variant="outlined" label={row.gateway} sx={{ fontWeight: 700 }} />
                      </TableCell>
                      <TableCell sx={{ fontFamily: 'monospace', fontVariantNumeric: 'tabular-nums' }}>
                        {row.orderCode ?? '—'}
                      </TableCell>
                      <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.78rem' }}>
                        {row.externalId ?? '—'}
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        {row.amount != null
                          ? `${new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US').format(row.amount)} ₫`
                          : '—'}
                      </TableCell>
                      <TableCell>
                        <StatusChip
                          status={row.status}
                          tone={
                            row.status === 'APPLIED'
                              ? 'success'
                              : row.status === 'AMOUNT_MISMATCH'
                                ? 'warning'
                                : 'error'
                          }
                          label={row.status}
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" color="text.secondary">
                          {row.detail ?? '—'}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">
                        {row.matchedRequestId && (
                          <Button
                            component={Link}
                            to={`/${portal}/contracts?requestId=${row.matchedRequestId}`}
                            size="small"
                            endIcon={<OpenInNewRoundedIcon fontSize="small" />}
                            sx={{ textTransform: 'none', fontWeight: 600, whiteSpace: 'nowrap' }}
                          >
                            {row.matchedTargetKind ?? 'Request'}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>

        {totalPages > 1 && (
          <PaginationFooter
            page={page + 1}
            pageSize={data?.size ?? 25}
            totalCount={data?.totalElements ?? items.length}
            onPageChange={(nextPage) => setPage(nextPage - 1)}
            ariaLabel={isVi ? 'Phân trang nhật ký cổng thanh toán' : 'Gateway audit pagination'}
          />
        )}
      </QueryState>
    </Stack>
  );
}
