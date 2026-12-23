import { TransactionDateTime } from './TransactionDateTime';
import { useMemo, useState } from 'react';
import {
  Avatar,
  Box,
  Button,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { AdminTableToolbar } from '@/features/admin/components/AdminTableToolbar';
import { EmptyState } from '@/shared/ui/EmptyState';
import { PaginationFooter } from '@/shared/ui/PaginationFooter';
import { StatusChip } from '@/shared/ui/StatusChip';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type {
  ContractDepositHistoryItem,
  ManagerFinanceHistoryItem,
} from '../../api/contractApi';
import {
  buildManagerRevenueLedgerRows,
  filterAndSortManagerRevenueLedgerRows,
  getLedgerMethodOptions,
  resolvePaymentMethodLabel,
  type RevenueStatusFilter,
  type RevenueTypeFilter,
} from '../managerRevenueLedger';
import {
  buildDepositReceiptFileName,
  getInitials,
  money,
} from './financeFormatters';

export type RevenueSortOrder = 'DATE_DESC' | 'DATE_ASC' | 'AMOUNT_DESC' | 'SECONDARY_DESC';

interface PlatformRevenueLedgerSectionProps {
  items: readonly ManagerFinanceHistoryItem[];
  deposits: readonly ContractDepositHistoryItem[];
  customerAvatarUrls?: Record<string, string> | undefined;
  page: number;
  paginateMergedRows?: boolean;
  pageSize: number;
  totalElements: number;
  onPageChange: (nextPage: number) => void;
  onFilterActiveChange: (active: boolean) => void;
  onSelectDeposit: (deposit: ContractDepositHistoryItem) => void;
  onSelectSettlement: (item: ManagerFinanceHistoryItem) => void;
  onDownloadDepositReceipt: (requestId: string, fileName: string) => void;
}

export function PlatformRevenueLedgerSection({
  items,
  deposits,
  customerAvatarUrls,
  page,
  paginateMergedRows = false,
  pageSize,
  totalElements,
  onPageChange,
  onFilterActiveChange,
  onSelectDeposit,
  onSelectSettlement,
  onDownloadDepositReceipt,
}: PlatformRevenueLedgerSectionProps) {
  const { locale, t } = useLocale();
  const [typeFilter, setTypeFilter] = useState<RevenueTypeFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<RevenueStatusFilter>('ALL');
  const [methodFilter, setMethodFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<RevenueSortOrder>('DATE_DESC');

  const ledgerRows = useMemo(
    () => buildManagerRevenueLedgerRows(items, deposits),
    [deposits, items],
  );

  const typeCounts = useMemo(() => {
    let deposit = 0;
    let settlement = 0;
    for (const row of ledgerRows) {
      if (row.kind === 'DEPOSIT') deposit += 1;
      else settlement += 1;
    }
    return { all: ledgerRows.length, deposit, settlement };
  }, [ledgerRows]);

  const methodOptions = useMemo(
    () => getLedgerMethodOptions(ledgerRows, t),
    [ledgerRows, t],
  );

  const filteredRows = useMemo(
    () =>
      filterAndSortManagerRevenueLedgerRows(ledgerRows, {
        typeFilter,
        statusFilter,
        methodFilter,
        search,
        sortOrder,
      }),
    [ledgerRows, methodFilter, search, sortOrder, statusFilter, typeFilter],
  );

  const hasActiveFilter = Boolean(
    typeFilter !== 'ALL' ||
      statusFilter !== 'ALL' ||
      methodFilter !== 'ALL' ||
      search.trim().length > 0 ||
      sortOrder !== 'DATE_DESC',
  );

  const syncFilterState = (next: {
    type?: RevenueTypeFilter;
    status?: RevenueStatusFilter;
    method?: string;
    searchValue?: string;
    sort?: RevenueSortOrder;
  }) => {
    const nextType = next.type ?? typeFilter;
    const nextStatus = next.status ?? statusFilter;
    const nextMethod = next.method ?? methodFilter;
    const nextSearch = next.searchValue ?? search;
    const nextSort = next.sort ?? sortOrder;
    onFilterActiveChange(
      Boolean(
        nextType !== 'ALL' ||
          nextStatus !== 'ALL' ||
          nextMethod !== 'ALL' ||
          nextSearch.trim().length > 0 ||
          nextSort !== 'DATE_DESC',
      ),
    );
  };

  const clearAll = () => {
    setSearch('');
    setTypeFilter('ALL');
    setStatusFilter('ALL');
    setMethodFilter('ALL');
    setSortOrder('DATE_DESC');
    onFilterActiveChange(false);
    onPageChange(1);
  };

  const visibleRows = paginateMergedRows
    ? filteredRows.slice(page * pageSize, (page + 1) * pageSize)
    : filteredRows;

  if (ledgerRows.length === 0) {
    return <EmptyState title={t('No revenue records yet')} />;
  }

  return (
    <Stack spacing={0}>
      <AdminTableToolbar
        searchValue={search}
        onSearchChange={(value) => {
          setSearch(value);
          syncFilterState({ searchValue: value });
          onPageChange(1);
        }}
        searchPlaceholder={t('Search asset, customer, reference…')}
        searchLabel={t('Search revenue')}
        visibleCount={filteredRows.length}
        totalCount={ledgerRows.length}
        onClearAll={clearAll}
        filters={[
          {
            key: 'type',
            label: t('Type'),
            value: typeFilter,
            options: [
              {
                value: 'ALL',
                label:
                  typeCounts.all > 0
                    ? `${t('All types')} (${typeCounts.all})`
                    : t('All types'),
              },
              {
                value: 'DEPOSIT',
                label: `${t('Contract deposits (30%)')} (${typeCounts.deposit})`,
              },
              {
                value: 'SETTLEMENT',
                label: `${t('Remaining settlements')} (${typeCounts.settlement})`,
              },
            ],
            onChange: (value) => {
              const nextType = value as RevenueTypeFilter;
              setTypeFilter(nextType);
              syncFilterState({ type: nextType });
              onPageChange(1);
            },
            width: 160,
          },
          {
            key: 'status',
            label: t('Status'),
            value: statusFilter,
            options: [
              { value: 'ALL', label: t('All statuses') },
              { value: 'PAID_ONLY', label: t('Paid only') },
              { value: 'REFUNDED', label: t('Refunded') },
            ],
            onChange: (value) => {
              const nextStatus = value as RevenueStatusFilter;
              setStatusFilter(nextStatus);
              syncFilterState({ status: nextStatus });
              onPageChange(1);
            },
            width: 118,
          },
          {
            key: 'method',
            label: t('Method'),
            value: methodFilter,
            options: methodOptions,
            onChange: (value) => {
              setMethodFilter(value);
              syncFilterState({ method: value });
              onPageChange(1);
            },
            width: 122,
          },
          {
            key: 'sort',
            label: t('Sort'),
            value: sortOrder,
            allValue: 'DATE_DESC',
            options: [
              { value: 'DATE_DESC', label: t('Newest first') },
              { value: 'DATE_ASC', label: t('Oldest first') },
              { value: 'AMOUNT_DESC', label: t('Highest inflow') },
              { value: 'SECONDARY_DESC', label: t('Highest commission') },
            ],
            onChange: (value) => {
              const nextSort = value as RevenueSortOrder;
              setSortOrder(nextSort);
              syncFilterState({ sort: nextSort });
            },
            width: 134,
          },
        ]}
      />

      <Paper
        variant="outlined"
        sx={{
          borderRadius: '12px',
          overflow: 'hidden',
          bgcolor: 'background.paper',
          boxShadow: 'none',
        }}
      >
        {filteredRows.length === 0 ? (
          <Box sx={{ p: 4 }}>
            <EmptyState
              title={t('No matching revenue records')}
              description={t('Try adjusting your search or clearing the active filters.')}
              action={
                hasActiveFilter ? (
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={clearAll}
                    sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                  >
                    {t('Clear filters')}
                  </Button>
                ) : undefined
              }
            />
          </Box>
        ) : (
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table
              size="small"
              sx={{
                '&& .MuiTableHead-root .MuiTableCell-root, && .MuiTableBody-root .MuiTableCell-root': {
                  px: { xs: 0.75, xl: 1.25 },
                  py: 1.25,
                },
                '&& .MuiTableHead-root .MuiTableCell-root': { whiteSpace: 'nowrap' },
                '&& .MuiTableHead-root .MuiTableCell-root:first-of-type, && .MuiTableBody-root .MuiTableCell-root:first-of-type': {
                  pl: { xs: 1.25, xl: 2 },
                },
                '&& .MuiTableHead-root .MuiTableCell-root:last-of-type, && .MuiTableBody-root .MuiTableCell-root:last-of-type': {
                  pr: { xs: 1.25, xl: 1.5 },
                },
              }}
            >
              <TableHead>
                <TableRow sx={{ bgcolor: 'background.default' }}>
                  <TableCell>{t('Date')}</TableCell>
                  <TableCell>{t('Asset / Contract')}</TableCell>
                  <TableCell>{t('Customer')}</TableCell>
                  <TableCell>{t('Payment type')}</TableCell>
                  <TableCell>{t('Method & Reference')}</TableCell>
                  <TableCell align="right">{t('Collected')}</TableCell>
                  <TableCell align="right">
                    <Box
                      component="span"
                      sx={{
                        display: 'inline-block',
                        whiteSpace: 'normal',
                        lineHeight: 1.2,
                        textAlign: 'right',
                        maxWidth: 92,
                      }}
                    >
                      {t('Platform commission')}
                    </Box>
                  </TableCell>
                  <TableCell align="right">{t('Actions')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {visibleRows.map((row) => {
                  const customerAvatar = row.customerId
                    ? customerAvatarUrls?.[row.customerId]
                    : undefined;
                  const methodLabel = resolvePaymentMethodLabel(row.method, t);
                  const isDeposit = row.kind === 'DEPOSIT';
                  const balanceSharePct =
                    !isDeposit && row.totalContractValue > 0 && row.depositAllocatedAmount > 0
                      ? Math.round(
                          ((row.totalContractValue - row.depositAllocatedAmount) /
                            row.totalContractValue) *
                            100,
                        )
                      : null;
                  const receiptFileName = isDeposit
                    ? buildDepositReceiptFileName(row.requestId, row.deposit.receiptFileName)
                    : '';

                  return (
                    <TableRow
                      key={row.id}
                      hover
                      sx={{ cursor: 'pointer' }}
                      onClick={() =>
                        isDeposit
                          ? onSelectDeposit(row.deposit)
                          : onSelectSettlement(row.item)
                      }
                    >
                      <TableCell>
                        <TransactionDateTime value={row.confirmedAt} />
                      </TableCell>
                      <TableCell sx={{ maxWidth: { md: 128, xl: 185 }, overflow: 'hidden' }}>
                        <Typography variant="body2" noWrap title={row.assetName ?? undefined} sx={{ fontWeight: 600 }}>
                          {row.assetName ?? t('Asset')}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                          {isDeposit
                            ? row.occurrenceCount > 1
                              ? `${row.occurrenceCount} ${t('occurrences')}`
                              : t('One-time')
                            : `${t('Occurrence')} #${row.occurrenceIndex}`}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ maxWidth: { md: 116, xl: 165 }, overflow: 'hidden' }}>
                        <Stack direction="row" spacing={0.875} sx={{ alignItems: 'center', minWidth: 0 }}>
                          <Avatar
                            src={customerAvatar}
                            aria-hidden="true"
                            sx={{
                              width: 24,
                              height: 24,
                              flexShrink: 0,
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              bgcolor: 'action.selected',
                              color: 'text.primary',
                            }}
                          >
                            {getInitials(row.customerName)}
                          </Avatar>
                          <Typography variant="body2" noWrap title={row.customerName ?? undefined} sx={{ fontWeight: 500, minWidth: 0 }}>
                            {row.customerName ?? '—'}
                          </Typography>
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                          <StatusChip
                            status="paid"
                            tone={isDeposit ? 'info' : 'success'}
                            label={
                              isDeposit
                                ? row.depositRate != null
                                  ? `${t('Deposit')} (${row.depositRate}%)`
                                  : t('Deposit')
                                : balanceSharePct != null
                                  ? `${t('Remaining')} (${balanceSharePct}%)`
                                  : t('Full settlement')
                            }
                          />
                          {!isDeposit &&
                            (row.item.payoutAdvanced || (row.item.payoutAdvanceAmount ?? 0) > 0) && (
                              <StatusChip
                                status="info"
                                tone="info"
                                label={t('Advance recovered')}
                              />
                            )}
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ maxWidth: { md: 115, xl: 155 }, overflow: 'hidden' }}>
                        <Typography variant="body2" noWrap sx={{ fontWeight: 500 }}>
                          {methodLabel}
                        </Typography>
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          noWrap
                          title={row.reference ?? undefined}
                          sx={{ fontFamily: 'monospace', fontSize: '0.75rem', display: 'block' }}
                        >
                          {row.reference ?? '—'}
                        </Typography>
                      </TableCell>
                      <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                          {money(isDeposit ? row.collectedAmount : row.netInflowAmount, locale, row.currency)}
                        </Typography>
                        {!isDeposit && row.refundedAmount > 0 && (
                          <Typography variant="caption" color="error.main" sx={{ display: 'block' }}>
                            -{money(row.refundedAmount, locale, row.currency)}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        {isDeposit ? (
                          <Typography variant="body2" color="text.disabled">
                            —
                          </Typography>
                        ) : (
                          <>
                            <Typography variant="body2" sx={{ fontWeight: 700, color: 'success.main' }}>
                              {money(row.commissionAmount, locale, row.currency)}
                            </Typography>
                            {row.commissionRate != null && (
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                {row.commissionRate}%
                              </Typography>
                            )}
                          </>
                        )}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        {isDeposit ? (
                          <Stack direction="row" spacing={0.25} sx={{ justifyContent: 'flex-end', alignItems: 'center' }}>
                            <Tooltip title={t('View details')}>
                              <IconButton
                                size="small"
                                aria-label={t('View details')}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onSelectDeposit(row.deposit);
                                }}
                                sx={{ color: 'text.secondary' }}
                              >
                                <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title={t('Download')}>
                              <IconButton
                                size="small"
                                aria-label={t('Download')}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onDownloadDepositReceipt(row.requestId, receiptFileName);
                                }}
                                sx={{ color: 'text.secondary' }}
                              >
                                <DownloadRoundedIcon sx={{ fontSize: 18 }} />
                              </IconButton>
                            </Tooltip>
                          </Stack>
                        ) : (
                          <Tooltip title={t('View details')}>
                            <IconButton
                              size="small"
                              aria-label={t('View details')}
                              onClick={(event) => {
                                event.stopPropagation();
                                onSelectSettlement(row.item);
                              }}
                              sx={{ color: 'text.secondary' }}
                            >
                              <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />
                            </IconButton>
                          </Tooltip>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        <PaginationFooter
          page={page + 1}
          pageSize={pageSize}
          totalCount={
            hasActiveFilter ? filteredRows.length : totalElements + deposits.length
          }
          onPageChange={onPageChange}
          ariaLabel={t('Payment history pagination')}
        />
      </Paper>
    </Stack>
  );
}
