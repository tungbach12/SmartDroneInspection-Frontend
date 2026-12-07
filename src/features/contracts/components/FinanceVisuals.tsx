import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Box,
  Button,
  Chip,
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
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import RadioButtonUncheckedRounded from '@mui/icons-material/RadioButtonUncheckedRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import { EmptyState } from '@/shared/ui/EmptyState';
import { QueryState } from '@/shared/ui/QueryState';
import { StatusChip } from '@/shared/ui/StatusChip';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import {
  contractApi,
  type ContractDepositHistoryItem,
  type ManagerFinanceHistoryItem,
  type ManagerFinanceSummary,
  type OccurrenceFinanceHistoryDetail,
  type OccurrenceFinanceHistoryItem,
} from '../api/contractApi';

function moneyCompact(val: number, locale: string, currency = 'VND'): string {
  if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)}B ${currency === 'VND' ? '₫' : currency}`;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M ${currency === 'VND' ? '₫' : currency}`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(0)}K ${currency === 'VND' ? '₫' : currency}`;
  return new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    maximumFractionDigits: 0,
  }).format(val);
}

/**
 * Pure-SVG cashflow breakdown & trend visualization with zero charting-library overhead.
 */
export function FinanceCashflowChart({
  summary,
  managerItems = [],
  deposits = [],
  customerItems = [],
}: {
  summary?: ManagerFinanceSummary | null;
  managerItems?: ManagerFinanceHistoryItem[];
  deposits?: ContractDepositHistoryItem[];
  customerItems?: OccurrenceFinanceHistoryItem[];
}) {
  const { locale } = useLocale();
  const isVi = locale === 'vi';
  const currency = summary?.currency ?? 'VND';

  const bars = useMemo(() => {
    if (summary) {
      return [
        {
          label: isVi ? 'Đặt cọc (30%)' : 'Deposits',
          value: Math.max(0, summary.totalDepositCollected ?? deposits.reduce((s, d) => s + (d.amount ?? 0), 0)),
          color: '#2563EB',
        },
        {
          label: isVi ? 'Tất toán' : 'Settlements',
          value: Math.max(0, summary.totalSettlementCollected ?? summary.netPlatformInflow),
          color: '#16A34A',
        },
        {
          label: isVi ? 'Hoa hồng' : 'Commission',
          value: Math.max(0, summary.totalCommissionEarned),
          color: '#0D9488',
        },
        {
          label: isVi ? 'Chi trả KĐV' : 'Payouts',
          value: Math.max(0, summary.paidInspectorPayout),
          color: '#F59E0B',
        },
        {
          label: isVi ? 'Hoàn tiền' : 'Refunds',
          value: Math.max(0, summary.totalRefunded),
          color: '#DC2626',
        },
      ];
    }

    const depSum = deposits.reduce((s, d) => s + (d.amount ?? 0), 0);
    const settledSum = customerItems
      .filter((i) => i.status?.toUpperCase() === 'PAID')
      .reduce((s, i) => s + (i.amount ?? 0), 0);
    const pendingSum = customerItems
      .filter((i) => i.status?.toUpperCase() !== 'PAID')
      .reduce((s, i) => s + (i.amount ?? 0), 0);
    return [
      { label: isVi ? 'Đặt cọc' : 'Deposits', value: depSum, color: '#2563EB' },
      { label: isVi ? 'Đã thanh toán' : 'Settled', value: settledSum, color: '#16A34A' },
      { label: isVi ? 'Chờ thanh toán' : 'Pending', value: pendingSum, color: '#F59E0B' },
    ];
  }, [customerItems, deposits, isVi, summary]);

  const maxVal = Math.max(1, ...bars.map((b) => b.value));
  const totalNonZero = bars.some((b) => b.value > 0);
  if (!totalNonZero && managerItems.length === 0) return null;

  return (
    <Paper
      variant="outlined"
      data-testid="finance-cashflow-chart"
      sx={{ p: 2, borderRadius: '10px', bgcolor: 'background.paper' }}
    >
      <Stack spacing={1.25}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            {isVi ? 'Phân bổ dòng tiền' : 'Cashflow distribution'}
          </Typography>
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 0.75 }}>
            {bars.map((b) => (
              <Stack key={b.label} direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                <Box sx={{ width: 8, height: 8, borderRadius: '999px', bgcolor: b.color }} />
                <Typography variant="caption" color="text.secondary">
                  {b.label}
                </Typography>
              </Stack>
            ))}
          </Stack>
        </Stack>

        <Box sx={{ width: '100%', overflowX: 'auto' }}>
          <svg
            viewBox={`0 0 600 ${bars.length * 34 + 8}`}
            role="img"
            aria-label={isVi ? 'Biểu đồ dòng tiền' : 'Cashflow bar chart'}
            style={{ width: '100%', maxHeight: 200, display: 'block' }}
          >
            {bars.map((bar, idx) => {
              const y = idx * 34 + 6;
              const widthPx = Math.max(bar.value > 0 ? 6 : 0, Math.round((bar.value / maxVal) * 330));
              return (
                <g key={bar.label} transform={`translate(0, ${y})`}>
                  <text
                    x="0"
                    y="16"
                    fontSize="12"
                    fontWeight="600"
                    fill="currentColor"
                    opacity="0.78"
                  >
                    {bar.label}
                  </text>
                  <rect x="135" y="4" width="330" height="16" rx="8" fill="rgba(148,163,184,0.16)" />
                  {widthPx > 0 && (
                    <rect x="135" y="4" width={widthPx} height="16" rx="8" fill={bar.color} />
                  )}
                  <text
                    x="478"
                    y="16"
                    fontSize="12"
                    fontWeight="700"
                    fill="currentColor"
                  >
                    {moneyCompact(bar.value, locale, currency)}
                  </text>
                </g>
              );
            })}
          </svg>
        </Box>
      </Stack>
    </Paper>
  );
}

/**
 * Compact 5-step commercial settlement & payout lifecycle timeline shown inside occurrence finance dialogs.
 */
export function FinanceLifecycleTimeline({
  detail,
}: {
  detail: OccurrenceFinanceHistoryDetail | null;
}) {
  const { locale, formatDate } = useLocale();
  const isVi = locale === 'vi';
  if (!detail) return null;

  const depositPaid = (detail.payment?.depositStatus ?? '').toUpperCase() === 'PAID';
  const balancePaid = (detail.paymentStatus ?? '').toUpperCase() === 'PAID';
  const payoutStatus = (detail.payout?.status ?? detail.payoutStatus ?? 'PENDING').toUpperCase();
  const payoutPaid = payoutStatus === 'PAID' || payoutStatus === 'SETTLED';
  const payoutEligible = payoutStatus === 'ELIGIBLE' || payoutPaid;
  const refunded =
    (detail.refundedAmount ?? 0) > 0 ||
    (detail.refundStatus != null && detail.refundStatus !== 'NONE');

  const steps = [
    {
      label: isVi ? 'Cọc 30%' : 'Deposit',
      done: depositPaid,
      meta: detail.payment?.method ?? null,
    },
    {
      label: isVi ? 'Nghiệm thu' : 'Report OK',
      done: balancePaid || payoutEligible || detail.paymentStatus === 'PAYMENT_DUE',
      meta: null,
    },
    {
      label: isVi ? 'Tất toán' : 'Settled',
      done: balancePaid,
      meta: detail.paymentConfirmedAt ? formatDate(detail.paymentConfirmedAt, { dateStyle: 'short' }) : null,
    },
    {
      label: isVi ? 'Đủ ĐK chi' : 'Payout Ready',
      done: payoutEligible,
      meta: null,
    },
    {
      label: refunded ? (isVi ? 'Hoàn tiền' : 'Refund') : (isVi ? 'Đã chi KĐV' : 'Disbursed'),
      done: payoutPaid || refunded,
      warn: refunded,
      meta: detail.payoutRecordedAt ? formatDate(detail.payoutRecordedAt, { dateStyle: 'short' }) : null,
    },
  ];

  return (
    <Box
      data-testid="finance-lifecycle-timeline"
      sx={{ p: 1.5, borderRadius: '10px', bgcolor: 'action.hover' }}
    >
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 1 }}>
        {isVi ? 'Tiến trình đối soát' : 'Settlement lifecycle'}
      </Typography>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
          gap: 1,
        }}
      >
        {steps.map((step) => (
          <Stack key={step.label} spacing={0.25} sx={{ alignItems: 'center', textAlign: 'center' }}>
            {step.warn ? (
              <WarningAmberRounded fontSize="small" color="warning" />
            ) : step.done ? (
              <CheckCircleRounded fontSize="small" color="success" />
            ) : (
              <RadioButtonUncheckedRounded fontSize="small" color="disabled" />
            )}
            <Typography
              variant="caption"
              sx={{
                fontWeight: step.done ? 700 : 500,
                color: step.done ? 'text.primary' : 'text.secondary',
                lineHeight: 1.2,
              }}
            >
              {step.label}
            </Typography>
            {step.meta && (
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.68rem' }} noWrap>
                {step.meta}
              </Typography>
            )}
          </Stack>
        ))}
      </Box>
    </Box>
  );
}

/**
 * Filterable inbound Sepay / VNPay gateway webhook audit log for Manager & Admin portals.
 */
export function GatewayVerificationLogPanel({ portal }: { portal: 'admin' | 'manager' }) {
  const { locale, formatDateTime, t } = useLocale();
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
          <Chip size="small" color="success" label={`APPLIED: ${data.appliedCount}`} sx={{ fontWeight: 700 }} />
          <Chip size="small" color="warning" variant="outlined" label={`MISMATCH: ${data.mismatchCount}`} />
          <Chip size="small" color="default" variant="outlined" label={`NOT FOUND: ${data.orderNotFoundCount}`} />
          <Chip size="small" color="error" variant="outlined" label={`REJECTED: ${data.rejectedCount}`} />
          <Chip size="small" color="error" label={`ERROR: ${data.errorCount}`} />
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
          <Button
            size="small"
            startIcon={<RefreshRounded />}
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            {t('Refresh')}
          </Button>
        </Stack>
      </Paper>

      <QueryState
        isLoading={query.isLoading}
        error={query.error}
        onRetry={() => void query.refetch()}
        isEmpty={!query.isLoading && items.length === 0}
        empty={<EmptyState title={isVi ? 'Chưa có log đối soát cổng thanh toán' : 'No gateway logs'} />}
      >
        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: '10px' }}>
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

        {totalPages > 1 && (
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', alignItems: 'center' }}>
            <Button size="small" variant="outlined" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
              {t('Previous')}
            </Button>
            <Typography variant="caption">{page + 1} / {totalPages}</Typography>
            <Button
              size="small"
              variant="outlined"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              {t('Next')}
            </Button>
          </Stack>
        )}
      </QueryState>
    </Stack>
  );
}
