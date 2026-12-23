import { refundLabels, paymentLabels } from './financeFormatters';
import { TransactionDateTime } from './TransactionDateTime';
import { comparePaymentTime } from '../managerRevenueLedger';
import { Reviews, RefundTabLabel } from './RefundReviews';
import type {Transfer} from './useCustomerBilling';
import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
  Divider,
  IconButton,
  Paper,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { AdminTableToolbar } from '@/features/admin/components/AdminTableToolbar';
import { inspectionApi } from '@/features/inspections/api/inspectionApi';
import { EmptyState } from '@/shared/ui/EmptyState';
import { MetricCard } from '@/shared/ui/MetricCard';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PaginationFooter } from '@/shared/ui/PaginationFooter';
import { StatusChip } from '@/shared/ui/StatusChip';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import {
  contractApi,
  contractQueryKeys,
  type ContractDepositHistoryItem,
  type OccurrenceFinanceHistoryDetail,
  type OccurrenceFinanceHistoryItem,
} from '../../api/contractApi';
import { localizeAutoRequestDescription } from '../../shared/contractStage';
import { ContractDepositDetailDialog } from '../ContractDepositDetailDialog';
import { resolvePaymentMethodLabel, type RevenueTypeFilter } from '../managerRevenueLedger';
import { OrderReconciliationPanel } from './OrderReconciliationPanel';
import { useCustomerBilling } from './useCustomerBilling';
import {
  buildContractStatementFileName,
  buildDepositReceiptFileName,
  buildPaymentDocumentFileName,
  formatConciseSubtitle,
  money,
  summaryMoney,
  triggerBlobDownload,
} from './financeFormatters';

type BillingTab = 'orders' | 'transactions' | 'refunds';
type TransactionSortOrder = 'DATE_DESC' | 'DATE_ASC' | 'AMOUNT_DESC';
const TRANSACTIONS_PAGE_SIZE = 10;

type CustomerTransactionRow = (Transfer & {kind:'REFUND';assetName:string|null;subtitle:string;ratePct:null;method:string;currency:string})
  | {
      id: string;
      kind: 'DEPOSIT';
      requestId: string;
      confirmedAt: string | null;
      assetName: string | null;
      subtitle: string | null;
      ratePct: number | null;
      method: string | null;
      reference: string | null;
      amount: number;
      currency: string;
      deposit: ContractDepositHistoryItem;
    }
  | {
      id: string;
      kind: 'SETTLEMENT';
      requestId: string;
      occurrenceId: string;
      confirmedAt: string | null;
      assetName: string | null;
      subtitle: string | null;
      ratePct: number | null;
      method: string | null;
      reference: string | null;
      amount: number;
      currency: string;
      item: OccurrenceFinanceHistoryItem;
    };

export function CustomerBillingPage() {
  const { locale, t, formatDateTime } = useLocale();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const rawTab = params.get('tab');
  const activeTab: BillingTab = params.get('review') || rawTab === 'refunds' ? 'refunds' : rawTab === 'transactions' ? 'transactions' : 'orders';

  const [historySearch, setHistorySearch] = useState('');
  const [historyTypeFilter, setHistoryTypeFilter] = useState<RevenueTypeFilter|'REFUND'>('ALL');
  const [historyMethodFilter, setHistoryMethodFilter] = useState('ALL');
  const [historySortOrder, setHistorySortOrder] = useState<TransactionSortOrder>('DATE_DESC');
  const [requestError, setRequestError] = useState<string | null>(null);

  const [selectedDetail, setDetail] = useState<OccurrenceFinanceHistoryDetail | null>(null);
  const { data: refreshedDetail } = useQuery({
    queryKey: ['finance-history', 'customer', 'detail', selectedDetail?.occurrenceId],
    enabled: !!selectedDetail,
    queryFn: () => contractApi.getCustomerFinanceHistoryDetail(selectedDetail!.occurrenceId),
    initialData: selectedDetail ?? undefined,
    staleTime: Infinity,
    gcTime: 0,
  });
  const detail = selectedDetail ? refreshedDetail ?? selectedDetail : null;
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDeposit, setSelectedDeposit] = useState<ContractDepositHistoryItem | null>(null);

  const setTxPage = (nextPage: number) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (nextPage <= 1) {
        next.delete('page');
      } else {
        next.set('page', String(nextPage));
      }
      return next;
    });
  };

  const resetPageParam = () => {
    if (!params.has('page')) return;
    setParams((current) => {
      if (!current.has('page')) return current;
      const next = new URLSearchParams(current);
      next.delete('page');
      return next;
    });
  };

  const {
    items, contractDeposits, pendingItems, pendingBalances, serviceRequests,
    pendingDepositRequests, inspectionIdByOccurrenceId, kpiMetrics, summary, summaryUnavailable, loading, billingError,
  } = useCustomerBilling();

  const occurrenceRateById = useMemo(() => {
    const map = new Map<string, number>();
    for (const req of serviceRequests) {
      for (const occ of req.occurrences ?? []) {
        if (occ.id && (occ.totalPrice ?? 0) > 0 && (occ.depositAllocatedAmount ?? 0) > 0) {
          const share = Math.round(
            ((occ.totalPrice! - occ.depositAllocatedAmount!) / occ.totalPrice!) * 100,
          );
          if (share > 0 && share < 100) {
            map.set(occ.id, share);
          }
        }
      }
    }
    return map;
  }, [serviceRequests]);

  const unifiedRows = useMemo<CustomerTransactionRow[]>(() => {
    const depositRows: CustomerTransactionRow[] = contractDeposits
      .filter((d) => (d.amount ?? 0) > 0)
      .map((deposit) => ({
        id: `dep-${deposit.requestId}`,
        kind: 'DEPOSIT',
        requestId: deposit.requestId,
        confirmedAt: deposit.confirmedAt,
        assetName: deposit.assetName,
        subtitle:
          formatConciseSubtitle(deposit.assetName, deposit.requestDescription, locale) ??
          (deposit.requestDescription
            ? localizeAutoRequestDescription(deposit.requestDescription, locale)
            : t('One-time')),
        ratePct: deposit.depositRate ?? null,
        method: deposit.depositMethod,
        reference: deposit.reference,
        amount: deposit.amount ?? 0,
        currency: deposit.currency || 'VND',
        deposit,
      }));

    const settlementRows: CustomerTransactionRow[] = (items ?? []).map((item) => ({
      id: `set-${item.occurrenceId}`,
      kind: 'SETTLEMENT',
      requestId: item.requestId,
      occurrenceId: item.occurrenceId,
      confirmedAt: item.confirmedAt,
      assetName: item.assetName,
      subtitle: item.requestDescription
        ? formatConciseSubtitle(item.assetName, item.requestDescription, locale) ??
          localizeAutoRequestDescription(item.requestDescription, locale)
        : `${t('Occurrence')} #${item.occurrenceIndex}`,
      ratePct: occurrenceRateById.get(item.occurrenceId) ?? null,
      method: item.paymentMethod,
      reference: item.reference,
      amount: item.amount ?? 0,
      currency: item.currency || 'VND',
      item,
    }));

    return [...depositRows,...settlementRows,...(summary?.transfers??[]).map(t=>({...t,kind:'REFUND' as const,assetName:serviceRequests.find(r=>r.id===t.requestId)?.assetName??null,subtitle:'Đã hoàn tiền',ratePct:null,method:'MANUAL_WIRE',currency:'VND',amount:-t.amount}))];
  }, [contractDeposits, items, locale, occurrenceRateById, t,summary,serviceRequests]);

  const typeCounts = useMemo(() => {
    let deposit = 0;
    let settlement = 0;
    for (const row of unifiedRows) {
      if (row.kind === 'DEPOSIT') deposit += 1;
      else if(row.kind==='SETTLEMENT') settlement += 1;
    }
    return { all: unifiedRows.length, deposit, settlement };
  }, [unifiedRows]);

  const methodOptions = useMemo(() => {
    const methods = new Set<string>(['SEPAY', 'VNPAY']);
    for (const row of unifiedRows) {
      const normalized = row.method?.trim().toUpperCase();
      if (normalized) methods.add(normalized);
    }
    return [
      { value: 'ALL', label: t('All methods') },
      ...Array.from(methods)
        .sort()
        .map((value) => ({ value, label: resolvePaymentMethodLabel(value, t) })),
    ];
  }, [t, unifiedRows]);

  const filteredRows = useMemo(() => {
    const query = historySearch.trim().toLowerCase();
    const list = unifiedRows.filter((row) => {
      if (historyTypeFilter !== 'ALL' && row.kind !== historyTypeFilter) return false;
      if (
        historyMethodFilter !== 'ALL' &&
        (row.method ?? '').trim().toUpperCase() !== historyMethodFilter.toUpperCase()
      ) {
        return false;
      }
      if (!query) return true;
      return (
        (row.assetName ?? '').toLowerCase().includes(query) ||
        (row.subtitle ?? '').toLowerCase().includes(query) ||
        (row.reference ?? '').toLowerCase().includes(query) ||
        row.requestId.toLowerCase().includes(query)||row.id.toLowerCase().includes(query)
      );
    });

    return [...list].sort((a, b) => {
      if (historySortOrder === 'AMOUNT_DESC') {
        return Math.abs(b.amount)-Math.abs(a.amount)||a.id.localeCompare(b.id);
      }
      return comparePaymentTime(a, b, historySortOrder !== 'DATE_ASC');
    });
  }, [historyMethodFilter, historySearch, historySortOrder, historyTypeFilter, unifiedRows]);

  const totalFiltered = filteredRows.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / TRANSACTIONS_PAGE_SIZE));
  const safeTxPage = Math.min(page, totalPages);
  const paginatedRows = useMemo(
    () =>
      filteredRows.slice(
        (safeTxPage - 1) * TRANSACTIONS_PAGE_SIZE,
        safeTxPage * TRANSACTIONS_PAGE_SIZE,
      ),
    [filteredRows, safeTxPage],
  );
  const hasActiveTxFilters = Boolean(
    historySearch.trim() ||
      historyTypeFilter !== 'ALL' ||
      historyMethodFilter !== 'ALL' ||
      historySortOrder !== 'DATE_DESC',
  );

  const detailRequestQuery = useQuery({
    queryKey: contractQueryKeys?.request
      ? contractQueryKeys.request(detail?.requestId ?? '')
      : ['contracts', 'request', detail?.requestId ?? ''],
    enabled: Boolean(detail?.requestId && typeof contractApi.getRequest === 'function'),
    queryFn: async () => (await contractApi.getRequest(detail!.requestId)) ?? null,
  });

  const matchedDetailInspectionId = useMemo(() => {
    if (!detail) return null;
    const fromList = inspectionIdByOccurrenceId.get(detail.occurrenceId);
    if (fromList) return fromList;
    const match = detailRequestQuery.data?.occurrences?.find(
      (occ) => occ.id === detail.occurrenceId || occ.occurrenceIndex === detail.occurrenceIndex,
    );
    return match?.inspectionId ?? null;
  }, [detail, detailRequestQuery.data, inspectionIdByOccurrenceId]);

  const handleDownloadDepositReceipt = (requestId: string, fileName: string) =>
    void triggerBlobDownload(
      () => contractApi.downloadDepositReceipt(requestId),
      fileName,
      setRequestError,
      t('Unable to download receipt.'),
    );

  const handleDownloadPaymentDocument = (inspectionId: string, paid: boolean) =>
    void triggerBlobDownload(
      () => inspectionApi.downloadPaymentDocument(inspectionId),
      buildPaymentDocumentFileName(inspectionId, paid),
      setRequestError,
      t('Unable to download receipt.'),
    );

  const handleDownloadStatement = (requestId: string) =>
    void triggerBlobDownload(
      () => contractApi.downloadContractStatement(requestId),
      buildContractStatementFileName(requestId),
      setRequestError,
      t('Unable to download receipt.'),
    );

  const openDetail = async (item: OccurrenceFinanceHistoryItem) => {
    setDetailLoading(true);
    setDetail(null);
    try {
      const result = await contractApi.getCustomerFinanceHistoryDetail(item.occurrenceId);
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

  const closeDetail = () => {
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

  const error =
    requestError ??
    (billingError
      ? getErrorMessage(billingError, t('Unable to load payment history. Please try again.'))
      : null);
  const [pendingFilter,changePending]=useState('ALL');
const actionCount = pendingItems.length + pendingDepositRequests.length;

  return (
    <Box className="workspace-page">
      <PageHeader
        title={t('Billing & Payments')}
        breadcrumbs={[
          { label: t('Operations'), to: '/client/dashboard' },
          { label: t('Billing & Payments') },
        ]}
      />

      <Stack spacing={2}>
        <Tabs variant="scrollable" scrollButtons="auto"
          value={activeTab}
          onChange={(_, nextTab: BillingTab) => {
            setParams((current) => {
              const next = new URLSearchParams(current);
              next.delete('page');
              next.delete('review');
              if (nextTab === 'orders') {
                next.delete('tab');
              } else {
                next.set('tab', nextTab);
              }
              return next;
            });
          }}
          sx={(theme) => ({
            borderBottom: 1, borderColor: 'divider',
            [theme.breakpoints.down('sm')]: {
              '& .MuiTabs-list': { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' },
              '& .MuiTab-root': { minWidth: 0, maxWidth: '100%', p: 0.5, fontSize: 12, whiteSpace: 'normal' },
              '& .MuiTab-root.Mui-selected': { backgroundColor: 'action.selected', borderRadius: 1 },
              '& .MuiTabs-indicator, & .MuiTabs-scrollButtons': { display: 'none' },
            },
          })}
        >
          <Tab
            value="orders"
            label={locale === 'vi' ? 'Theo hợp đồng' : 'By Order'}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          />
          <Tab
            value="transactions"
            label={locale === 'vi' ? 'Lịch sử giao dịch' : 'Transactions'}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          />
        <Tab value="refunds" label={<RefundTabLabel manager={false} label={locale === 'vi' ? 'Hoàn tiền' : 'Refunds'} />} sx={{textTransform:'none', fontWeight:600}} />
        </Tabs>
        <Reviews customer active={activeTab === 'refunds'} requests={serviceRequests} onInvoice={handleDownloadPaymentDocument} onStatement={handleDownloadStatement} onDeposit={handleDownloadDepositReceipt}
 selected={params.get('review')} onSelect={(id) => setParams(current => {
   const next=new URLSearchParams(current);
   next.set('tab','refunds');
   if(id) next.set('review',id); else next.delete('review');
   return next;
 },{replace:true})} />
        {activeTab !== 'refunds' && <>
{summaryUnavailable&&<Typography color="warning.main">Không tải được tổng đối soát. Số tạm tính từ lịch sử có thể chưa bao gồm các khoản hoàn.</Typography>}
<Typography variant="body2">Tổng toàn bộ hợp đồng{summary?.refunded ? ' · Đã hoàn '+money(summary.refunded,locale,'VND')+' · Thực trả sau hoàn '+money(summary.net,locale,'VND'):''}{summary?.difference?' · Chênh lệch cần đối soát '+money(summary.difference,locale,'VND'):''}</Typography>
        {!loading && !billingError && (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
              gap: 2,
            }}
          >
            <MetricCard
              label={t('Contract value')}
              value={summaryMoney(kpiMetrics.totalValue, locale, 'VND')}
              change={
                kpiMetrics.orderCount > 0
                  ? `${kpiMetrics.orderCount} ${locale === 'vi' ? 'đơn hàng' : 'orders'}`
                  : undefined
              }
              showTrend={false}
              iconType="building"
            />
            <MetricCard
              label={t('Total paid')}
              value={summaryMoney(kpiMetrics.totalPaid, locale, 'VND')}
              change={locale === 'vi' ? 'Bao gồm tiền đặt cọc' : 'Deposits + Settlements'}
              showTrend={false}
              positive
              iconType="wallet"
            />
            <MetricCard
              label={locale === 'vi' ? 'Số tiền cần thanh toán' : 'Amount due'}
              value={summaryMoney(kpiMetrics.totalDue, locale, 'VND')}
              change={
                actionCount > 0
                  ? `${actionCount} ${locale === 'vi' ? 'khoản chờ thanh toán' : 'due items'}`
                  : locale === 'vi'
                    ? 'Không có khoản nào cần thanh toán'
                    : 'All caught up'
              }
              showTrend={false}
              iconType="shield"
            />
            <MetricCard
              label={t('Not yet payable')}
              value={summaryMoney(
                summary?.future??Math.max(0, kpiMetrics.totalValue - kpiMetrics.totalPaid - kpiMetrics.totalDue),
                locale,
                'VND',
              )}
              showTrend={false}
              iconType="clock"
            />
          </Box>
        )}

        {!loading && !billingError && actionCount > 0 && (
          <Paper
            variant="outlined"
            data-testid="customer-pending-payments"
            sx={{ borderRadius: '10px', borderColor: 'warning.main', overflow: 'hidden' }}
          >
            <Stack
              direction="row"
              sx={{
                justifyContent: 'space-between', flexWrap:'wrap',gap:1,
                alignItems: 'center',
                px: 2,
                py: 1.25,
                borderBottom: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'warning.main' }}>
                {t('Pending & overdue payments')}
              </Typography>
              <select style={{maxWidth:"100%",font:"inherit",color:"inherit",backgroundColor:"inherit",padding:6,borderRadius:6}} aria-label="Lọc khoản chờ" value={pendingFilter} onChange={e=>changePending(e.target.value)}><option value="ALL">Tất cả ({actionCount})</option><option value="DEP">Chờ cọc ({pendingDepositRequests.length})</option><option value="BAL">Chờ trả phần còn lại ({pendingBalances.filter(x=>!x.overdue).length})</option><option value="LATE">Quá hạn ({pendingBalances.filter(x=>x.overdue).length})</option></select>
            </Stack>
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table
                size="small"
                sx={{
                  '@media (max-width: 599px)': {
                    display: 'block',
                    '& tbody': { display: 'block' },
                    '& tr': {
                      display: 'grid',
                      gridTemplateColumns: 'minmax(0, 1fr) auto',
                      alignItems: 'center',
                      gap: 1,
                      p: 1.5,
                      borderBottom: 1,
                      borderColor: 'divider',
                    },
                    '& tr:last-child': { borderBottom: 0 },
                    '& td': { display: 'block', p: 0, border: 0, overflowWrap: 'anywhere' },
                    '& td:nth-of-type(2)': { textAlign: 'right' },
                    '& td:nth-of-type(3)': { textAlign: 'left' },
                    '& td:last-child': { pr: 0 },
                  },
                }}
              >
                <TableBody>
                  {['ALL','DEP'].includes(pendingFilter)&&pendingDepositRequests.map((req) => (
                    <TableRow key={`dep-${req.id}`} hover>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {req.assetName ?? t('Asset')}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {req.depositRate != null
                            ? `${t('Contract deposit')} (${req.depositRate}%)`
                            : t('Contract deposit')}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <StatusChip
                          status="pending"
                          tone="warning"
                          label={t('Deposit required')}
                        />
                      </TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        {money(req.depositAmount, locale, 'VND')}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Button
                          size="small"
                          variant="contained"
                          color="warning"
                          onClick={() => navigate(`/client/contracts?requestId=${req.id}`)}
                          sx={{ textTransform: 'none', fontWeight: 600, whiteSpace: 'nowrap', boxShadow: 'none' }}
                        >
                          {req.contractFileName ? t('Pay now') : t('View details')}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {pendingBalances.filter(x=>pendingFilter==='ALL'||pendingFilter===(x.overdue?'LATE':'BAL')).map((pItem) => {
                    const { overdue, checkoutTarget } = pItem;
                    return (
                      <TableRow key={pItem.occurrenceId} hover>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {pItem.assetName ?? t('Asset')} · #{pItem.occurrenceIndex}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {t('Balance payment')}
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <StatusChip
                            status={overdue ? 'OVERDUE' : pItem.status}
                            tone={overdue ? 'error' : 'warning'}
                            label={overdue ? t('Overdue') : t('Awaiting payment')}
                          />
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                          {money(pItem.amount, locale, pItem.currency)}
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <Button
                            size="small"
                            variant="contained"
                            color="warning"
                            onClick={() => navigate(checkoutTarget)}
                            sx={{ textTransform: 'none', fontWeight: 600, whiteSpace: 'nowrap', boxShadow: 'none' }}
                          >
                            {t('Pay now')}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        )}

        </>}
        {error && (
          <Alert severity="error" onClose={() => setRequestError(null)}>
            {error}
          </Alert>
        )}



        {activeTab !== 'refunds' && loading && (
          <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}>
            <CircularProgress />
          </Box>
        )}

        {!loading && !billingError && activeTab === 'orders' && (
          <OrderReconciliationPanel reviewsEnabled={!!summary?.enabled} transfers={summary?.transfers??[]}
            role="CUSTOMER"
            requests={serviceRequests}
            deposits={contractDeposits}
            customerSettlements={items ?? []}
            customerPending={pendingItems}
            onOpenContract={(requestId) => navigate(`/client/contracts?requestId=${requestId}`)}
            onOpenInspection={(inspectionId) =>
              navigate(`/client/inspections/${inspectionId}/settlement`)
            }
            onDownloadDepositReceipt={handleDownloadDepositReceipt}
            onDownloadOccurrenceBill={handleDownloadPaymentDocument}
            onDownloadStatement={handleDownloadStatement}
            onOpenDepositDialog={(deposit) => setSelectedDeposit(deposit)}
          />
        )}

        {!loading && !billingError && activeTab === 'transactions' && (
          <Stack spacing={0}>
            <AdminTableToolbar
              searchValue={historySearch}
              onSearchChange={(value) => {
                setHistorySearch(value);
                resetPageParam();
              }}
              searchPlaceholder={t('Asset, contract, ref…')}
              searchLabel={locale === 'vi' ? 'Tìm giao dịch' : 'Search transactions'}
              visibleCount={totalFiltered}
              totalCount={unifiedRows.length}
              onClearAll={() => {
                setHistorySearch('');
                setHistoryTypeFilter('ALL');
                setHistoryMethodFilter('ALL');
                setHistorySortOrder('DATE_DESC');
                resetPageParam();
              }}
              filters={[
                {
                  key: 'type',
                  label: t('Type'),
                  value: historyTypeFilter,
                  options: [
                    {
                      value: 'ALL',
                      label:
                        typeCounts.all > 0
                          ? `${(locale === 'vi' ? 'Tất cả giao dịch' : t('All types'))} (${typeCounts.all})`
                          : (locale === 'vi' ? 'Tất cả giao dịch' : t('All types')),
                    },
                    {
                      value: 'DEPOSIT',
                      label: `${t('Contract deposits (30%)')} (${typeCounts.deposit})`,
                    },
                    {
                      value:'REFUND',label:'Đã hoàn tiền ('+(summary?.transfers?.length??0)+')'},{value: 'SETTLEMENT',
                      label: `${t('Remaining settlements')} (${typeCounts.settlement})`,
                    },
                  ],
                  onChange: (value) => {
                    setHistoryTypeFilter(value as RevenueTypeFilter);
                    resetPageParam();
                  },
                  width: 175,
                },
                {
                  key: 'method',
                  label: locale === 'vi' ? t('Payment method') : t('Method'),
                  value: historyMethodFilter,
                  options: methodOptions,
                  onChange: (value) => {
                    setHistoryMethodFilter(value);
                    resetPageParam();
                  },
                  width: 140,
                },
                {
                  key: 'sort',
                  label: t('Sort'),
                  value: historySortOrder,
                  allValue: 'DATE_DESC',
                  options: [
                    { value: 'DATE_DESC', label: t('Newest first') },
                    { value: 'DATE_ASC', label: t('Oldest first') },
                    {
                      value: 'AMOUNT_DESC',
                      label: locale === 'vi' ? 'Số tiền cao nhất' : 'Highest amount',
                    },
                  ],
                  onChange: (value) => {
                    setHistorySortOrder(value as TransactionSortOrder);
                    resetPageParam();
                  },
                  width: 145,
                },
              ]}
            />

            {unifiedRows.length === 0 ? (
              <EmptyState title={t('No payment history yet')} />
            ) : filteredRows.length === 0 ? (
              <Paper variant="outlined" sx={{ p: 4, borderRadius: '12px', boxShadow: 'none' }}>
                <EmptyState
                  title={locale === 'vi' ? 'Chưa có giao dịch phù hợp' : 'No matching transactions'}
                  description={t('Try adjusting your search or clearing the active filters.')}
                  action={
                    hasActiveTxFilters ? (
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => {
                          setHistorySearch('');
                          setHistoryTypeFilter('ALL');
                          setHistoryMethodFilter('ALL');
                          setHistorySortOrder('DATE_DESC');
                          resetPageParam();
                        }}
                        sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                      >
                        {t('Clear filters')}
                      </Button>
                    ) : undefined
                  }
                />
              </Paper>
            ) : (
              <Paper
                variant="outlined"
                sx={{
                  borderRadius: '12px',
                  overflow: 'hidden',
                  bgcolor: 'background.paper',
                  boxShadow: 'none',
                }}
              >
                {isMobile ? (
                  <Stack spacing={1.25} sx={{ p: 1.5 }}>
                    {paginatedRows.map((row) => {
                      if(row.kind==='REFUND')return <Paper key={row.id} variant="outlined" sx={{p:2,overflowWrap:'anywhere'}}>Đã hoàn tiền · {row.assetName} · {money(row.amount,locale,'VND')}<br/>{row.reference}<TransactionDateTime value={row.confirmedAt} /></Paper>;
const methodLabel = resolvePaymentMethodLabel(row.method, t);
                      const isDeposit = row.kind === 'DEPOSIT';
                      const receiptFileName = isDeposit
                        ? buildDepositReceiptFileName(row.requestId, row.deposit.receiptFileName)
                        : null;
                      const matchedInspId = !isDeposit
                        ? inspectionIdByOccurrenceId.get(row.occurrenceId)
                        : undefined;
                      return (
                        <Paper
                          key={row.id}
                          variant="outlined"
                          sx={{ p: 1.5, borderRadius: '8px', bgcolor: 'background.default', boxShadow: 'none' }}
                        >
                          <Stack spacing={1}>
                            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                              <Box sx={{ minWidth: 0 }}>
                                <Typography variant="body2" noWrap sx={{ fontWeight: 700 }}>
                                  {row.assetName ?? t('Asset')}
                                </Typography>
                                {row.subtitle && (
                                  <Typography variant="caption" noWrap color="text.secondary" sx={{ display: 'block' }}>
                                    {row.subtitle}
                                  </Typography>
                                )}
                              </Box>
                              <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                                {money(row.amount, locale, row.currency)}
                              </Typography>
                            </Stack>
                            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                              <StatusChip
                                status="paid"
                                tone={isDeposit ? 'info' : 'success'}
                                label={
                                  isDeposit
                                    ? row.ratePct != null
                                      ? `${t('Deposit')} (${row.ratePct}%)`
                                      : t('Deposit')
                                    : row.ratePct != null
                                      ? `${locale === 'vi' ? t('Final balance settled') : t('Remaining')} (${row.ratePct}%)`
                                      : locale === 'vi'
                                        ? t('Final balance settled')
                                        : 'Settlement'
                                }
                              />
                              <Typography variant="caption" color="text.secondary">
                                {methodLabel}
                              </Typography>
                            </Stack>
                            <TransactionDateTime value={row.confirmedAt} />
                            {row.reference && (
                              <Typography variant="caption" color="text.secondary" noWrap sx={{ fontFamily: 'monospace' }}>
                                {row.reference}
                              </Typography>
                            )}
                            <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap', pt: 0.25 }}>
                              {isDeposit ? (
                                <>
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<ReceiptLongOutlinedIcon fontSize="small" />}
                                    onClick={() => setSelectedDeposit(row.deposit)}
                                    sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.75rem', borderRadius: '8px' }}
                                  >
                                    {t('Contract deposit & reconciliation')}
                                  </Button>
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<DownloadRoundedIcon fontSize="small" />}
                                    onClick={() =>
                                      handleDownloadDepositReceipt(row.requestId, receiptFileName!)
                                    }
                                    sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.75rem', borderRadius: '8px' }}
                                  >
                                    {t('Download')}
                                  </Button>
                                  <Button
                                    size="small"
                                    endIcon={<OpenInNewRoundedIcon fontSize="small" />}
                                    onClick={() => navigate(`/client/contracts?requestId=${row.requestId}`)}
                                    sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.75rem', borderRadius: '8px' }}
                                  >
                                    {t('Open contract')}
                                  </Button>
                                </>
                              ) : (
                                <>
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                                    onClick={() => void openDetail(row.item)}
                                    sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.75rem', borderRadius: '8px' }}
                                  >
                                    {t('Details')}
                                  </Button>
                                  {matchedInspId && (
                                    <Button
                                      size="small"
                                      variant="outlined"
                                      startIcon={<DownloadRoundedIcon fontSize="small" />}
                                      onClick={() =>
                                        handleDownloadPaymentDocument(
                                          matchedInspId,
                                          row.item.status?.toUpperCase() === 'PAID',
                                        )
                                      }
                                      sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.75rem', borderRadius: '8px' }}
                                    >
                                      {t('Download')}
                                    </Button>
                                  )}
                                </>
                              )}
                            </Stack>
                          </Stack>
                        </Paper>
                      );
                    })}
                  </Stack>
                ) : (
                  <TableContainer sx={{ overflowX: 'auto' }}>
                    <Table
                      size="small"
                      sx={{
                        '&& .MuiTableHead-root .MuiTableCell-root, && .MuiTableBody-root .MuiTableCell-root': {
                          px: 1.25,
                          py: 1.25,
                        },
                        '&& .MuiTableHead-root .MuiTableCell-root': { whiteSpace: 'nowrap' },
                        '&& .MuiTableHead-root .MuiTableCell-root:first-of-type, && .MuiTableBody-root .MuiTableCell-root:first-of-type': {
                          pl: 2,
                        },
                        '&& .MuiTableHead-root .MuiTableCell-root:last-of-type, && .MuiTableBody-root .MuiTableCell-root:last-of-type': {
                          pr: 1.75,
                        },
                      }}
                    >
                      <TableHead>
                        <TableRow sx={{ bgcolor: 'background.default' }}>
                          <TableCell>{t('Date')}</TableCell>
                          <TableCell>{t('Asset / Contract')}</TableCell>
                          <TableCell>{t('Payment type')}</TableCell>
                          <TableCell>{t('Method & Reference')}</TableCell>
                          <TableCell align="right">{t('Amount')}</TableCell>
                          <TableCell align="right">{t('Actions')}</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {paginatedRows.map((row) => {
                          if(row.kind==='REFUND')return <TableRow key={row.id}><TableCell><TransactionDateTime value={row.confirmedAt} /></TableCell><TableCell>{row.assetName||row.requestId}</TableCell><TableCell>Đã hoàn tiền</TableCell><TableCell>Chuyển khoản · {row.reference}</TableCell><TableCell align="right">{money(row.amount,locale,'VND')}</TableCell><TableCell/></TableRow>;
const methodLabel = resolvePaymentMethodLabel(row.method, t);
                          const isDeposit = row.kind === 'DEPOSIT';
                          const receiptFileName = isDeposit
                            ? buildDepositReceiptFileName(row.requestId, row.deposit.receiptFileName)
                            : null;
                          const matchedInspId = !isDeposit
                            ? inspectionIdByOccurrenceId.get(row.occurrenceId)
                            : undefined;

                          return (
                            <TableRow
                              key={row.id}
                              hover
                              sx={{ cursor: 'pointer' }}
                              onClick={() =>
                                isDeposit ? setSelectedDeposit(row.deposit) : void openDetail(row.item)
                              }
                            >
                              <TableCell>
                                <TransactionDateTime value={row.confirmedAt} />
                              </TableCell>
                              <TableCell sx={{ maxWidth: 220, overflow: 'hidden' }}>
                                <Typography variant="body2" noWrap title={row.assetName ?? undefined} sx={{ fontWeight: 650 }}>
                                  {row.assetName ?? t('Asset')}
                                </Typography>
                                {row.subtitle && (
                                  <Typography variant="caption" noWrap color="text.secondary" sx={{ display: 'block' }}>
                                    {row.subtitle}
                                  </Typography>
                                )}
                              </TableCell>
                              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                                <StatusChip
                                  status="paid"
                                  tone={isDeposit ? 'info' : 'success'}
                                  label={
                                    isDeposit
                                      ? row.ratePct != null
                                        ? `${t('Deposit')} (${row.ratePct}%)`
                                        : t('Deposit')
                                      : row.ratePct != null
                                        ? `${locale === 'vi' ? t('Final balance settled') : t('Remaining')} (${row.ratePct}%)`
                                        : locale === 'vi'
                                          ? t('Final balance settled')
                                          : 'Settlement'
                                  }
                                />
                              </TableCell>
                              <TableCell sx={{ maxWidth: 190, overflow: 'hidden' }}>
                                <Typography variant="body2" noWrap sx={{ fontWeight: 500 }}>
                                  {methodLabel}
                                </Typography>
                                <Typography
                                  variant="caption"
                                  noWrap
                                  title={row.reference ?? undefined}
                                  color="text.secondary"
                                  sx={{ fontFamily: 'monospace', display: 'block' }}
                                >
                                  {row.reference ?? '—'}
                                </Typography>
                              </TableCell>
                              <TableCell align="right" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                                {money(row.amount, locale, row.currency)}
                              </TableCell>
                              <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                                {isDeposit ? (
                                  <Stack direction="row" spacing={0.25} sx={{ justifyContent: 'flex-end', alignItems: 'center' }}>
                                    <Tooltip title={t('Contract deposit & reconciliation')}>
                                      <IconButton
                                        size="small"
                                        aria-label={t('Contract deposit & reconciliation')}
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          setSelectedDeposit(row.deposit);
                                        }}
                                        sx={{ color: 'text.secondary' }}
                                      >
                                        <ReceiptLongOutlinedIcon sx={{ fontSize: 18 }} />
                                      </IconButton>
                                    </Tooltip>
                                    <Tooltip title={t('Download')}>
                                      <IconButton
                                        size="small"
                                        aria-label={t('Download')}
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          handleDownloadDepositReceipt(row.requestId, receiptFileName!);
                                        }}
                                        sx={{ color: 'primary.main' }}
                                      >
                                        <DownloadRoundedIcon sx={{ fontSize: 18 }} />
                                      </IconButton>
                                    </Tooltip>
                                    <Tooltip title={t('Open contract')}>
                                      <IconButton
                                        size="small"
                                        aria-label={t('Open contract')}
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          navigate(`/client/contracts?requestId=${row.requestId}`);
                                        }}
                                        sx={{ color: 'text.secondary' }}
                                      >
                                        <OpenInNewRoundedIcon sx={{ fontSize: 18 }} />
                                      </IconButton>
                                    </Tooltip>
                                  </Stack>
                                ) : (
                                  <Stack direction="row" spacing={0.25} sx={{ justifyContent: 'flex-end', alignItems: 'center' }}>
                                    <Tooltip title={t('Details')}>
                                      <IconButton
                                        size="small"
                                        aria-label={t('Details')}
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          void openDetail(row.item);
                                        }}
                                        sx={{ color: 'text.secondary' }}
                                      >
                                        <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />
                                      </IconButton>
                                    </Tooltip>
                                    {matchedInspId && (
                                      <Tooltip title={t('Download receipt (PDF)')}>
                                        <IconButton
                                          size="small"
                                          aria-label={t('Download')}
                                          onClick={(event) => {
                                            event.stopPropagation();
                                            handleDownloadPaymentDocument(
                                              matchedInspId,
                                              row.item.status?.toUpperCase() === 'PAID',
                                            );
                                          }}
                                          sx={{ color: 'primary.main' }}
                                        >
                                          <DownloadRoundedIcon sx={{ fontSize: 18 }} />
                                        </IconButton>
                                      </Tooltip>
                                    )}
                                  </Stack>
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
                  page={safeTxPage}
                  pageSize={TRANSACTIONS_PAGE_SIZE}
                  totalCount={totalFiltered}
                  onPageChange={setTxPage}
                  ariaLabel={t('Payment history pagination')}
                />
              </Paper>
            )}
          </Stack>
        )}
      </Stack>

      <Dialog open={detailLoading || detail !== null} onClose={closeDetail} fullWidth maxWidth="sm">
        <DialogTitle>{t('Payment details')}</DialogTitle>
        <DialogContent dividers>
          {detailLoading && (
            <Box sx={{ display: 'grid', placeItems: 'center', py: 4 }}>
              <CircularProgress />
            </Box>
          )}
          {detail &&
            (() => {
              const depositApplied = Boolean(
                detail.payment?.depositStatus === 'PAID' &&
                  detail.payment.depositAmount != null &&
                  detail.payment.depositAmount > 0,
              );
              const balanceSettled =
                depositApplied && detail.payment?.balanceAmount != null
                  ? detail.payment.balanceAmount
                  : detail.paymentAmount;
              return (
                <Stack spacing={2}>
                  {depositApplied ? (
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between' }}>
                      <Box>
                        <Typography variant="overline">{t('Total paid')}</Typography>
                        <Typography variant="h4" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                          {money(detail.totalPrice ?? detail.paymentAmount, locale, detail.currency)}
                        </Typography>
                      </Box>
                      <Box sx={{ textAlign: { sm: 'right' } }}>
                        <Typography variant="overline">{t('Final balance settled')}</Typography>
                        <Typography variant="h5" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                          {money(balanceSettled, locale, detail.currency)}
                        </Typography>
                      </Box>
                    </Stack>
                  ) : (
                    <Box>
                      <Typography variant="overline">{t('Amount paid')}</Typography>
                      <Typography variant="h4" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                        {money(detail.paymentAmount, locale, detail.currency)}
                      </Typography>
                    </Box>
                  )}
                  <Divider />
                  <DetailRow label={t('Status')} value={locale === 'vi' ? paymentLabels[detail.paymentStatus] ?? detail.paymentStatus : detail.paymentStatus} />
                  <DetailRow
                    label={t('Payment method')}
                    value={resolvePaymentMethodLabel(detail.payment?.method, t)}
                  />
                  <DetailRow label={t('Payment confirmed')} value={formatTime(detail.paymentConfirmedAt)} />
                  {detail.totalPrice != null && (
                    <DetailRow
                      label={t('Contract value')}
                      value={money(detail.totalPrice, locale, detail.currency)}
                    />
                  )}
                  {depositApplied && detail.payment?.depositAmount != null && (
                    <>
                      <DetailRow
                        label={
                          detail.payment.depositRate != null
                            ? `${t('Deposit deducted')} (${detail.payment.depositRate}%)`
                            : t('Deposit deducted')
                        }
                        value={`−${money(detail.payment.depositAmount, locale, detail.currency)}`}
                      />
                      <DetailRow
                        label={t('Final balance settled')}
                        value={money(balanceSettled, locale, detail.currency)}
                      />
                    </>
                  )}
                  {((detail.refundStatus && detail.refundStatus !== 'NONE') ||
                    (detail.refundedAmount ?? 0) > 0) && (
                    <>
                      <DetailRow label={t('Refund status')} value={locale === 'vi' && detail.refundStatus
                        ? refundLabels[detail.refundStatus] ?? detail.refundStatus
                        : detail.refundStatus} />
                      <DetailRow
                        label={t('Refunded amount')}
                        value={money(detail.refundedAmount, locale, detail.currency)}
                      />
                    </>
                  )}
                  <DetailRow label={t('Occurrence')} value={`#${detail.occurrenceIndex}`} />
                </Stack>
              );
            })()}
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap', gap: 1, px: 3, py: 1.75 }}>
          {matchedDetailInspectionId && (
            <>
              <Button
                size="small"
                variant="outlined"
                startIcon={<DownloadRoundedIcon fontSize="small" />}
                onClick={() =>
                  handleDownloadPaymentDocument(
                    matchedDetailInspectionId,
                    detail?.paymentStatus === 'PAID',
                  )
                }
                sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
              >
                {t('Download receipt (PDF)')}
              </Button>
              <Button
                size="small"
                endIcon={<OpenInNewRoundedIcon fontSize="small" />}
                onClick={() =>
                  navigate(`/client/inspections/${matchedDetailInspectionId}/settlement`)
                }
                sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
              >
                {t('Open inspection')}
              </Button>
            </>
          )}
          {detail && (
            <Button
              size="small"
              startIcon={<OpenInNewRoundedIcon fontSize="small" />}
              onClick={() => navigate(`/client/contracts?requestId=${detail.requestId}`)}
              sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
            >
              {t('Open service request')}
            </Button>
          )}
          <Button
            size="small"
            startIcon={<ArrowBackRoundedIcon fontSize="small" />}
            onClick={closeDetail}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            {t('Close')}
          </Button>
        </DialogActions>
      </Dialog>

      <ContractDepositDetailDialog
        deposit={selectedDeposit}
        onClose={() => setSelectedDeposit(null)}
        onDownloadReceipt={handleDownloadDepositReceipt}
        onDownloadOccurrenceBill={(occ) => {
          if (!occ.inspectionId) return;
          handleDownloadPaymentDocument(
            occ.inspectionId,
            (occ.paymentStatus ?? '').toUpperCase() === 'PAID',
          );
        }}
        onDownloadStatement={handleDownloadStatement}
        onOpenOccurrenceSettlement={(inspectionId) =>
          navigate(`/client/inspections/${inspectionId}/settlement`)
        }
        onOpenContract={(requestId) => navigate(`/client/contracts?requestId=${requestId}`)}
      />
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
