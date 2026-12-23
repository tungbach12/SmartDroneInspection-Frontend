import { contractRateLabel } from '../managerRevenueLedger';
import { Reviews, RefundTabLabel } from './RefundReviews';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Avatar,
  Box,
  Button,
  CircularProgress,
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
  Typography,
} from '@mui/material';
import { AdminTableToolbar } from '@/features/admin/components/AdminTableToolbar';
import { inspectionApi, type SepayCheckoutDetails } from '@/features/inspections/api/inspectionApi';
import { SepayPayoutQrDialog } from '@/features/reports/components/SepayPayoutQrDialog';
import { EmptyState } from '@/shared/ui/EmptyState';
import { MetricCard } from '@/shared/ui/MetricCard';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PaginationFooter } from '@/shared/ui/PaginationFooter';
import { StatusChip } from '@/shared/ui/StatusChip';
import { useToastStore } from '@/shared/ui/Toast';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import {
  contractApi,
  contractQueryKeys,
  type ContractDepositHistoryItem,
  type ManagerFinanceHistoryItem,
  type OccurrenceFinanceHistoryDetail,
  type ServiceRequest,
} from '../../api/contractApi';
import { extractContractErrorText } from '../../shared/contractStage';
import { ContractDepositDetailDialog } from '../ContractDepositDetailDialog';
import { OrderReconciliationPanel } from './OrderReconciliationPanel';
import { PlatformCommissionPanel } from './PlatformCommissionPanel';
import { PlatformFinanceDetailDialog } from './PlatformFinanceDetailDialog';
import { PlatformRevenueLedgerSection } from './PlatformRevenueLedgerSection';
import {
  buildContractStatementFileName,
  buildPaymentDocumentFileName,
  formatConciseSubtitle,
  getInitials,
  money,
  resolvePayoutChipMeta,
  summaryMoney,
  triggerBlobDownload,
} from './financeFormatters';

type PayoutFilter = 'ALL' | 'ELIGIBLE' | 'PENDING' | 'PAID' | 'ADVANCED';
type FinanceSort = 'DATE_DESC' | 'DATE_ASC' | 'AMOUNT_DESC' | 'SECONDARY_DESC';
type ManagerFinanceTab = 'LEDGER' | 'ORDERS' | 'REFUNDS' | 'COMMISSION' | 'PAYOUTS';

function isPayable(item: ManagerFinanceHistoryItem) {
  return item.payoutStatus?.toUpperCase() === 'ELIGIBLE' && (item.inspectorNetPayout ?? 0) > 0;
}

function isAdvancePayoutItem(item: ManagerFinanceHistoryItem): boolean {
  return Boolean(item.payoutAdvanced || (item.payoutAdvanceAmount ?? 0) > 0);
}

function getItemSortTimestamp(item: ManagerFinanceHistoryItem, isPayoutView: boolean): number {
  const raw = isPayoutView
    ? (item.payoutRecordedAt ?? item.paymentConfirmedAt ?? item.payoutUpdatedAt ?? null)
    : (item.paymentConfirmedAt ?? item.payoutUpdatedAt ?? null);
  return raw ? new Date(raw).getTime() : 0;
}

export function ManagerFinanceHubPage({
  mode = 'revenue',
}: {
  mode?: 'revenue' | 'payouts' | undefined;
}) {
  const { locale, t, formatDate } = useLocale();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const showToast = useToastStore((state) => state.showToast);
  const [params, setParams] = useSearchParams();
  const page = Math.max(0, Number(params.get('page') ?? '0') || 0);

  const tabParam = params.get('tab');
  const resolvedTab: ManagerFinanceTab =
    params.get('review') || tabParam === 'refunds' ? 'REFUNDS' : mode === 'payouts' || tabParam === 'payouts'
      ? 'PAYOUTS'
      : tabParam === 'orders'
        ? 'ORDERS'
        : tabParam === 'commission'
          ? 'COMMISSION'
          : 'LEDGER';
  const [activeTab, setActiveTab] = useState<ManagerFinanceTab>(resolvedTab);

  useEffect(() => {
    setActiveTab(resolvedTab);
  }, [resolvedTab]);

  const isPayoutView = activeTab === 'PAYOUTS';
  const isCommissionView = activeTab === 'COMMISSION';
  const [hasLedgerFilter, setHasLedgerFilter] = useState(false);
  const [payoutFilter, setPayoutFilter] = useState<PayoutFilter>('ALL');
  const [payoutInspectorFilter, setPayoutInspectorFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<FinanceSort>('DATE_DESC');
  const [requestError, setRequestError] = useState<string | null>(null);

  const [detail, setDetail] = useState<OccurrenceFinanceHistoryDetail | null>(null);
  const [selectedManagerItem, setSelectedManagerItem] = useState<ManagerFinanceHistoryItem | null>(null);
  const [selectedDeposit, setSelectedDeposit] = useState<ContractDepositHistoryItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [payoutQrDetails, setPayoutQrDetails] = useState<SepayCheckoutDetails | undefined>(undefined);
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [payoutChecking, setPayoutChecking] = useState(false);
  const [payoutError, setPayoutError] = useState<string | null>(null);

  const resetPageParam = () => {
    setParams((current) => {
      if (!current.has('page')) return current;
      const next = new URLSearchParams(current);
      next.delete('page');
      return next;
    });
  };

  const handleTabChange = (nextTab: ManagerFinanceTab) => {
    setActiveTab(nextTab);
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('page');
      next.delete('review');
      if (nextTab === 'LEDGER') next.delete('tab');
      else next.set('tab', nextTab.toLowerCase());
      return next;
    });
  };

  const hasPayoutFilter = Boolean(
    payoutFilter !== 'ALL' ||
      payoutInspectorFilter !== 'ALL' ||
      search.trim().length > 0 ||
      sortOrder !== 'DATE_DESC',
  );
  const managerPageSize = (isPayoutView ? hasPayoutFilter : hasLedgerFilter) ? 100 : 20;
  const isLedger = activeTab === 'LEDGER';

  const managerHistoryQuery = useQuery({
    queryKey: ['finance-history', 'manager', activeTab, page, managerPageSize],
    placeholderData: (previousData) => previousData,
    queryFn: async () => {
      if (isPayoutView) {
        return contractApi.listManagerFinanceHistory(page, managerPageSize, 'PAYOUTS');
      }
      // The API pages settlements separately and repeats the full deposit list on every page.
      const first = await contractApi.listManagerFinanceHistory(0, managerPageSize, 'REVENUE');
      const content = [...first.content];
      const customerAvatarUrls = { ...first.customerAvatarUrls };
      const needed = first.totalElements; // Deposits can span multiple pages of settlements.
      for (let index = 1; index * managerPageSize < needed; index++) {
        const batch = await contractApi.listManagerFinanceHistory(index, managerPageSize, 'REVENUE');
        content.push(...batch.content);
        Object.assign(customerAvatarUrls, batch.customerAvatarUrls);
      }
      return { ...first, content, customerAvatarUrls };
    },
    refetchInterval: isLedger && page === 0 && !hasLedgerFilter ? 10000 : false,
    refetchOnWindowFocus: isLedger ? 'always' : true,
    enabled: !isCommissionView && activeTab !== 'REFUNDS',
  });

  const requestsQuery = useQuery({
    queryKey: contractQueryKeys?.requests ? contractQueryKeys.requests() : ['contracts', 'requests'],
    enabled: (activeTab === 'ORDERS' || activeTab === 'REFUNDS') && typeof contractApi.listRequests === 'function',
    queryFn: async () => (await contractApi.listRequests()) ?? [],
  });

  const managerContent = useMemo(
    () => managerHistoryQuery.data?.content ?? [],
    [managerHistoryQuery.data?.content],
  );
  const contractDeposits: ContractDepositHistoryItem[] = useMemo(
    () => (isPayoutView ? [] : (managerHistoryQuery.data?.contractDeposits ?? [])),
    [isPayoutView, managerHistoryQuery.data?.contractDeposits],
  );
  const serviceRequests: ServiceRequest[] = useMemo(
    () => (Array.isArray(requestsQuery.data) ? requestsQuery.data : []),
    [requestsQuery.data],
  );

  const payoutInspectorOptions = useMemo(() => {
    const byKey = new Map<string, string>();
    managerContent.forEach((item) => {
      const label = item.inspectorName?.trim();
      const key = item.inspectorId ?? label;
      if (key && label && !byKey.has(key)) {
        byKey.set(key, label);
      }
    });
    return [
      { value: 'ALL', label: t('All inspectors') },
      ...Array.from(byKey.entries())
        .sort((a, b) => a[1].localeCompare(b[1], locale, { sensitivity: 'base' }))
        .map(([value, label]) => ({ value, label })),
    ];
  }, [locale, managerContent, t]);

  const clearPayoutControls = () => {
    setSearch('');
    setPayoutFilter('ALL');
    setPayoutInspectorFilter('ALL');
    setSortOrder('DATE_DESC');
    resetPageParam();
  };

  const filteredManagerItems = useMemo(() => {
    if (!isPayoutView) return managerContent;
    const query = search.trim().toLowerCase();
    const filtered = managerContent.filter((item) => {
      if (payoutFilter === 'ELIGIBLE' && !isPayable(item)) return false;
      if (payoutFilter === 'ADVANCED') {
        if (!isAdvancePayoutItem(item)) return false;
      } else if (
        payoutFilter !== 'ALL' &&
        (item.payoutStatus ?? 'PENDING').toUpperCase() !== payoutFilter
      ) {
        return false;
      }
      if (payoutInspectorFilter !== 'ALL') {
        const itemInspectorKey = item.inspectorId ?? item.inspectorName?.trim() ?? '';
        if (itemInspectorKey !== payoutInspectorFilter) return false;
      }
      if (!query) return true;
      return (
        (item.assetName ?? '').toLowerCase().includes(query) ||
        (item.requestDescription ?? '').toLowerCase().includes(query) ||
        (item.customerName ?? '').toLowerCase().includes(query) ||
        (item.inspectorName ?? '').toLowerCase().includes(query) ||
        (item.paymentReference ?? '').toLowerCase().includes(query) ||
        (item.payoutReference ?? '').toLowerCase().includes(query) ||
        (item.paymentMethod ?? '').toLowerCase().includes(query)
      );
    });

    return [...filtered].sort((left, right) => {
      if (sortOrder === 'DATE_ASC') {
        return getItemSortTimestamp(left, true) - getItemSortTimestamp(right, true);
      }
      if (sortOrder === 'AMOUNT_DESC') {
        return (right.inspectorNetPayout ?? 0) - (left.inspectorNetPayout ?? 0);
      }
      if (sortOrder === 'SECONDARY_DESC') {
        return (left.inspectorName ?? '').localeCompare(right.inspectorName ?? '', locale, {
          sensitivity: 'base',
        });
      }
      return getItemSortTimestamp(right, true) - getItemSortTimestamp(left, true);
    });
  }, [
    isPayoutView,
    locale,
    managerContent,
    payoutFilter,
    payoutInspectorFilter,
    search,
    sortOrder,
  ]);

  const payoutStatusCounts = useMemo(() => {
    let eligible = 0;
    let pending = 0;
    let paid = 0;
    let advanced = 0;
    for (const item of managerContent) {
      const status = (item.payoutStatus ?? 'PENDING').toUpperCase();
      if (isPayable(item)) eligible += 1;
      else if (status === 'PAID' || status === 'SETTLED') paid += 1;
      else pending += 1;
      if (isAdvancePayoutItem(item)) advanced += 1;
    }
    return { all: managerContent.length, eligible, pending, paid, advanced };
  }, [managerContent]);

  const eligibleItemsInPage = useMemo(
    () => managerContent.filter(isPayable),
    [managerContent],
  );
  const eligibleCountInPage = eligibleItemsInPage.length;
  const eligibleTotalInPage = useMemo(
    () => eligibleItemsInPage.reduce((sum, item) => sum + (item.inspectorNetPayout || 0), 0),
    [eligibleItemsInPage],
  );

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

  const loadedOccurrenceRef = useRef<string | null>(null);
  const occurrenceParam = params.get('occurrence');

  const openDetail = async (item: ManagerFinanceHistoryItem) => {
    loadedOccurrenceRef.current = item.occurrenceId;
    setDetailLoading(true);
    setDetail(null);
    setPayoutError(null);
    setPayoutQrDetails(undefined);
    setSelectedManagerItem(item);
    try {
      const result = await contractApi.getManagerFinanceHistoryDetail(item.occurrenceId);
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
    setPayoutError(null);
    setPayoutQrDetails(undefined);
    void contractApi
      .getManagerFinanceHistoryDetail(occurrenceParam)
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
    setSelectedManagerItem(null);
    setPayoutQrDetails(undefined);
    setPayoutError(null);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('occurrence');
        return next;
      },
      { replace: false },
    );
  };

  const refreshDetailPayoutStatus = async (occurrenceId: string) => {
    setPayoutChecking(true);
    try {
      const refreshedDetail = await contractApi.getManagerFinanceHistoryDetail(occurrenceId);
      setDetail(refreshedDetail);
      const nextStatus = (
        refreshedDetail.payout?.status ??
        refreshedDetail.payoutStatus ??
        ''
      ).toUpperCase();
      if (nextStatus === 'PAID' || nextStatus === 'SETTLED') {
        setPayoutQrDetails(undefined);
        showToast(t('Inspector payout confirmed via SePay.'), 'success');
        await Promise.all([
          managerHistoryQuery.refetch(),
          queryClient.invalidateQueries({ queryKey: contractQueryKeys.requests() }),
          queryClient.invalidateQueries({ queryKey: ['inspections'] }),
        ]);
      }
    } catch {
      // Keep polling quietly when transient background check fails
    } finally {
      setPayoutChecking(false);
    }
  };

  const currentItem = managerContent.find(item => item.occurrenceId === detail?.occurrenceId)
    ?? (selectedManagerItem?.occurrenceId === detail?.occurrenceId ? selectedManagerItem : null);
  const handleOpenSepayPayoutQr = async () => {
    if (!detail || currentItem?.inspectorNetPayout === 0) return;
    setPayoutBusy(true);
    setPayoutError(null);
    try {
      const details = await contractApi.createOccurrenceSepayPayoutLink(
        detail.requestId,
        detail.occurrenceId,
      );
      if (details?.checkoutUrl) {
        setPayoutQrDetails(details);
      } else {
        setPayoutError(t('The VietQR code could not be generated.'));
      }
    } catch (err) {
      setPayoutError(extractContractErrorText(err, 'Could not create SePay payout QR link.'));
    } finally {
      setPayoutBusy(false);
    }
  };

  useEffect(() => {
    if (!payoutQrDetails || !detail?.occurrenceId) return;
    const intervalId = window.setInterval(() => {
      void refreshDetailPayoutStatus(detail.occurrenceId);
    }, 3000);
    return () => window.clearInterval(intervalId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payoutQrDetails, detail?.occurrenceId]);

  const title = isPayoutView ? t('Inspector payouts') : t('Finance & payouts');
  const formatShortDate = (value: string | null) =>
    value ? formatDate(value, { dateStyle: 'medium' }) : '—';
  const managerSummary = managerHistoryQuery.data?.summary ?? null;
  const total = managerHistoryQuery.data?.totalElements ?? 0;
  const loading = managerHistoryQuery.isLoading;
  const error =
    requestError ??
    (managerHistoryQuery.isError
      ? getErrorMessage(
          managerHistoryQuery.error,
          t('Unable to load payment history. Please try again.'),
        )
      : null);

  return (
    <Box className="workspace-page">
      <PageHeader
        title={title}
        breadcrumbs={[
          { label: t('Operations'), to: '/manager/dashboard' },
          { label: title },
        ]}
      />

      <Stack spacing={2}>
        <Tabs
          value={isCommissionView ? 'LEDGER' : activeTab}
          onChange={(_, v: ManagerFinanceTab) => handleTabChange(v)}
          variant="scrollable"
          scrollButtons="auto"
          sx={(theme) => ({
            borderBottom: 1, borderColor: 'divider',
            [theme.breakpoints.down('sm')]: {
              '& .MuiTabs-list': { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
              '& .MuiTab-root': { minWidth: 0, maxWidth: '100%', p: 0.5, fontSize: 12, whiteSpace: 'normal' },
              '& .MuiTab-root.Mui-selected': { backgroundColor: 'action.selected', borderRadius: 1 },
              '& .MuiTabs-indicator, & .MuiTabs-scrollButtons': { display: 'none' },
            },
          })}
        >
          <Tab value="LEDGER" label={t('Revenue & cashflow')} sx={{ textTransform: 'none', fontWeight: 600 }} />
          <Tab
            value="ORDERS"
            label={locale === 'vi' ? 'Đối soát theo đơn' : 'Order reconciliation'}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          />
          <Tab value="REFUNDS" label={<RefundTabLabel manager={true} label={locale === 'vi' ? 'Hoàn tiền' : 'Refunds'} />} sx={{textTransform:'none', fontWeight:600}} />
          <Tab value="PAYOUTS" label={t('Inspector payouts')} sx={{ textTransform: 'none', fontWeight: 600 }} />
        </Tabs>

        <Reviews manager active={activeTab === 'REFUNDS'} requests={serviceRequests} onInvoice={handleDownloadPaymentDocument} onStatement={handleDownloadStatement} onDeposit={handleDownloadDepositReceipt}
 selected={params.get('review')} onSelect={(id) => setParams(current => {
   const next=new URLSearchParams(current);
   next.set('tab','refunds');
   if(id) next.set('review',id); else next.delete('review');
   return next;
 },{replace:true})} />
        {(isLedger || isCommissionView) && (
          <Stack direction="row" spacing={0.5} sx={{alignSelf:'flex-start', bgcolor:'action.hover',p:0.5,borderRadius:2}}>
            <Button size="small" aria-pressed={isLedger} variant={isLedger?'contained':'text'} onClick={()=>handleTabChange('LEDGER')}>{locale==='vi'?'Giao dịch':'Transactions'}</Button>
            <Button size="small" aria-pressed={isCommissionView} variant={isCommissionView?'contained':'text'} onClick={()=>handleTabChange('COMMISSION')}>{t('Platform commission')}</Button>
          </Stack>
        )}
        {!isCommissionView && activeTab !== 'REFUNDS' && managerSummary && (
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
                  gap: 2,
                }}
              >
                {isPayoutView ? (
                  (() => {
                    const onHoldAmount = Math.max(
                      0,
                      managerSummary.pendingInspectorPayout - eligibleTotalInPage,
                    );
                    const settledRatio =
                      managerSummary.totalInspectorNetPayout > 0
                        ? Math.round(
                            (managerSummary.paidInspectorPayout /
                              managerSummary.totalInspectorNetPayout) *
                              100,
                          )
                        : 0;
                    return (
                      <>
                        <MetricCard
                          label={t('Eligible for payout')}
                          value={summaryMoney(eligibleTotalInPage, locale, managerSummary.currency)}
                          change={
                            eligibleCountInPage > 0
                              ? `${eligibleCountInPage} ${t('ready')}`
                              : t('Up to date')
                          }
                          showTrend={false}
                          iconType="shield"
                        />
                        <MetricCard
                          label={t('Settled payouts')}
                          value={summaryMoney(
                            managerSummary.paidInspectorPayout,
                            locale,
                            managerSummary.currency,
                          )}
                          change={t('Disbursed')}
                          showTrend={false}
                          {...((managerSummary.unrecoveredAdvanceTotal ?? 0) > 0
                            ? {
                                subtext: `${t('Unrecovered advances')}: ${summaryMoney(
                                  managerSummary.unrecoveredAdvanceTotal ?? 0,
                                  locale,
                                  managerSummary.currency,
                                )}`,
                              }
                            : {})}
                          iconType="wallet"
                        />
                        <MetricCard
                          label={t('Total net payout')}
                          value={summaryMoney(
                            managerSummary.totalInspectorNetPayout,
                            locale,
                            managerSummary.currency,
                          )}
                          change={`${settledRatio}% ${t('settled')}`}
                          showTrend={false}
                          {...(onHoldAmount > 0
                            ? {
                                subtext: `${t('On hold')}: ${summaryMoney(
                                  onHoldAmount,
                                  locale,
                                  managerSummary.currency,
                                )}`,
                              }
                            : {})}
                          iconType="building"
                        />
                      </>
                    );
                  })()
                ) : (
                  (() => {
                    const depositCollected =
                      managerSummary.totalDepositCollected ??
                      contractDeposits.reduce((sum, item) => sum + (item.amount ?? 0), 0);
                    const settlementCollected =
                      managerSummary.totalSettlementCollected ?? managerSummary.totalCustomerPaid;
                    const cashInflow =
                      managerSummary.totalDepositCollected != null
                        ? managerSummary.netPlatformInflow
                        : Math.max(
                            0,
                            depositCollected + settlementCollected - managerSummary.totalRefunded,
                          );
                    const txCount =
                      managerSummary.totalDepositCollected != null
                        ? managerSummary.transactionCount
                        : managerSummary.transactionCount + contractDeposits.length;
                    const commissionRatio = contractRateLabel(managerContent, locale);
                    const payoutSettledPct =
                      managerSummary.totalInspectorNetPayout > 0
                        ? Math.round(
                            (managerSummary.paidInspectorPayout /
                              managerSummary.totalInspectorNetPayout) *
                              100,
                          )
                        : null;
                    return (
                      <>
                        <MetricCard
                          label={t('Collected (Net cash)')}
                          value={summaryMoney(cashInflow, locale, managerSummary.currency)}
                          change={`${txCount} ${t('transactions')}`}
                          showTrend={false}
                          {...(managerSummary.totalRefunded > 0
                            ? {
                                subtext: `${t('Refunded')}: -${summaryMoney(
                                  managerSummary.totalRefunded,
                                  locale,
                                  managerSummary.currency,
                                )}`,
                              }
                            : {})}
                          iconType="building"
                        />
                        <MetricCard
                          label={t('Net cash after Inspector payouts')}
                          value={summaryMoney(
                            depositCollected + settlementCollected - managerSummary.totalRefunded - managerSummary.paidInspectorPayout,
                            locale,
                            managerSummary.currency,
                          )}
                          showTrend={false}
                          {...((managerSummary.unrecoveredAdvanceTotal ?? 0) > 0
                            ? {
                                subtext: `${t('Unrecovered advances')}: ${summaryMoney(
                                  managerSummary.unrecoveredAdvanceTotal ?? 0,
                                  locale,
                                  managerSummary.currency,
                                )}`,
                              }
                            : {})}
                          iconType="wallet"
                        />
                        <MetricCard
                          label={t('Commission earned')}
                          value={summaryMoney(
                            managerSummary.totalCommissionEarned,
                            locale,
                            managerSummary.currency,
                          )}
                          change={commissionRatio ? `${commissionRatio} ${t('contract rate')}` : undefined}
                          showTrend={managerSummary.totalCommissionEarned > 0}
                          positive
                          iconType="wallet"
                        />
                        <MetricCard
                          label={t('Total net payout')}
                          value={summaryMoney(
                            managerSummary.totalInspectorNetPayout,
                            locale,
                            managerSummary.currency,
                          )}
                          change={
                            payoutSettledPct != null
                              ? `${payoutSettledPct}% ${t('settled')}`
                              : t('Pending')
                          }
                          showTrend={false}
                          iconType="shield"
                        />
                      </>
                    );
                  })()
                )}
              </Box>
            )}

            {!isCommissionView && activeTab !== 'REFUNDS' && error && (
              <Alert severity="error" onClose={() => setRequestError(null)}>
                {error}
              </Alert>
            )}

            {activeTab === 'ORDERS' && (
              <OrderReconciliationPanel
                role="MANAGER"
                requests={serviceRequests}
                deposits={contractDeposits}
                managerItems={managerContent}
                onOpenContract={(requestId) => navigate(`/manager/contracts?requestId=${requestId}`)}
                onOpenInspection={(inspectionId) =>
                  navigate(`/manager/inspections/${inspectionId}/settlement`)
                }
                onDownloadDepositReceipt={handleDownloadDepositReceipt}
                onDownloadOccurrenceBill={handleDownloadPaymentDocument}
                onDownloadStatement={handleDownloadStatement}
                onOpenDepositDialog={(deposit) => setSelectedDeposit(deposit)}
              />
            )}

            {isCommissionView && <PlatformCommissionPanel />}

            {(activeTab === 'LEDGER' || isPayoutView) && (
              <>
                {loading && (
                  <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}>
                    <CircularProgress />
                  </Box>
                )}

                {!loading && !isPayoutView && (
                  <PlatformRevenueLedgerSection
                    paginateMergedRows
                    items={managerContent}
                    deposits={contractDeposits}
                    customerAvatarUrls={managerHistoryQuery.data?.customerAvatarUrls}
                    page={page}
                    pageSize={managerPageSize}
                    totalElements={total}
                    onPageChange={(nextPage) =>
                      setParams((current) => {
                        const next = new URLSearchParams(current);
                        if (nextPage <= 1) next.delete('page');
                        else next.set('page', String(nextPage - 1));
                        return next;
                      })
                    }
                    onFilterActiveChange={setHasLedgerFilter}
                    onSelectDeposit={(deposit) => setSelectedDeposit(deposit)}
                    onSelectSettlement={(item) => void openDetail(item)}
                    onDownloadDepositReceipt={handleDownloadDepositReceipt}
                  />
                )}

                {!loading && isPayoutView && managerContent.length === 0 && (
                  <EmptyState title={t('No payout records yet')} />
                )}

                {!loading && isPayoutView && managerContent.length > 0 && (
                  <Stack spacing={0}>
                    <AdminTableToolbar
                      searchValue={search}
                      onSearchChange={(value) => {
                        setSearch(value);
                        resetPageParam();
                      }}
                      searchPlaceholder={t('Search inspector, asset, payout ref…')}
                      searchLabel={t('Search payouts')}
                      visibleCount={filteredManagerItems.length}
                      totalCount={managerContent.length}
                      onClearAll={clearPayoutControls}
                      filters={[
                        {
                          key: 'status',
                          label: t('Status'),
                          value: payoutFilter,
                          options: [
                            {
                              value: 'ALL',
                              label:
                                payoutStatusCounts.all > 0
                                  ? `${t('All statuses')} (${payoutStatusCounts.all})`
                                  : t('All statuses'),
                            },
                            {
                              value: 'ELIGIBLE',
                              label:
                                eligibleCountInPage > 0
                                  ? `${t('Payout eligible')} (${eligibleCountInPage})`
                                  : t('Payout eligible'),
                            },
                            {
                              value: 'PENDING',
                              label:
                                payoutStatusCounts.pending > 0
                                  ? `${t('Pending / On hold')} (${payoutStatusCounts.pending})`
                                  : t('Pending / On hold'),
                            },
                            {
                              value: 'PAID',
                              label:
                                payoutStatusCounts.paid > 0
                                  ? `${t('Payout settled')} (${payoutStatusCounts.paid})`
                                  : t('Payout settled'),
                            },
                            {
                              value: 'ADVANCED',
                              label:
                                payoutStatusCounts.advanced > 0
                                  ? `${t('Advance payouts')} (${payoutStatusCounts.advanced})`
                                  : t('Advance payouts'),
                            },
                          ],
                          onChange: (value) => {
                            setPayoutFilter(value as PayoutFilter);
                            resetPageParam();
                          },
                          width: 195,
                        },
                        {
                          key: 'inspector',
                          label: locale === 'vi' ? t('Payout inspector') : t('Inspector'),
                          value: payoutInspectorFilter,
                          options: payoutInspectorOptions,
                          onChange: (value) => {
                            setPayoutInspectorFilter(value);
                            resetPageParam();
                          },
                          width: 170,
                        },
                        {
                          key: 'sort',
                          label: t('Sort'),
                          value: sortOrder,
                          allValue: 'DATE_DESC',
                          options: [
                            { value: 'DATE_DESC', label: t('Newest first') },
                            { value: 'DATE_ASC', label: t('Oldest first') },
                            { value: 'AMOUNT_DESC', label: t('Highest payout') },
                            { value: 'SECONDARY_DESC', label: t('Inspector A–Z') },
                          ],
                          onChange: (value) => setSortOrder(value as FinanceSort),
                          width: 150,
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
                      {filteredManagerItems.length === 0 ? (
                        <Box sx={{ p: 4 }}>
                          <EmptyState
                            title={t('No matching payout records')}
                            description={t('Try adjusting your search or clearing the active filters.')}
                            action={
                              hasPayoutFilter ? (
                                <Button
                                  size="small"
                                  variant="outlined"
                                  onClick={clearPayoutControls}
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
                          <Table size="medium" sx={{ '& th, & td': { px: 1.5 }, '& th': { whiteSpace: 'nowrap' } }}>
                            <TableHead>
                              <TableRow sx={{ bgcolor: 'background.default' }}>
                                <TableCell>{t('Date')}</TableCell>
                                <TableCell>{locale === 'vi' ? t('Payout inspector') : t('Inspector')}</TableCell>
                                <TableCell>{t('Inspection')}</TableCell>
                                <TableCell align="right">{t('Inspector net payout')}</TableCell>
                                <TableCell>{t('Status')}</TableCell>
                                <TableCell />
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {filteredManagerItems.map((item) => {
                                const chipMeta = resolvePayoutChipMeta(item.inspectorNetPayout === 0 && item.payoutStatus !== 'PAID' ? 'NO_PAYOUT' : item.payoutStatus);
                                const isEligible = isPayable(item);
                                const subtitle = formatConciseSubtitle(
                                  item.assetName,
                                  item.requestDescription,
                                  locale,
                                );
                                return (
                                  <TableRow
                                    key={item.occurrenceId}
                                    hover
                                    sx={{ cursor: 'pointer' }}
                                    onClick={() => void openDetail(item)}
                                  >
                                    <TableCell sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: 'text.secondary' }}>
                                      {formatShortDate(
                                        item.payoutRecordedAt ??
                                          item.paymentConfirmedAt ??
                                          item.payoutUpdatedAt ??
                                          null,
                                      )}
                                    </TableCell>
                                    <TableCell sx={{ maxWidth: 195, overflow: 'hidden' }}>
                                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
                                        <Avatar
                                          sx={{
                                            width: 28,
                                            height: 28,
                                            flexShrink: 0,
                                            fontSize: '0.75rem',
                                            fontWeight: 700,
                                            bgcolor: 'primary.main',
                                            color: 'primary.contrastText',
                                          }}
                                        >
                                          {getInitials(item.inspectorName)}
                                        </Avatar>
                                        <Typography
                                          variant="body2"
                                          noWrap
                                          title={item.inspectorName ?? undefined}
                                          sx={{ fontWeight: 600, color: 'text.primary', minWidth: 0 }}
                                        >
                                          {item.inspectorName ?? '—'}
                                        </Typography>
                                      </Stack>
                                    </TableCell>
                                    <TableCell sx={{ maxWidth: 210, overflow: 'hidden' }}>
                                      <Typography variant="body2" noWrap title={item.assetName ?? undefined} sx={{ fontWeight: 500 }}>
                                        {item.assetName ?? t('Asset')}
                                      </Typography>
                                      {subtitle && (
                                        <Typography variant="caption" color="text.secondary" noWrap title={subtitle} sx={{ display: 'block' }}>
                                          {subtitle}
                                        </Typography>
                                      )}
                                    </TableCell>
                                    <TableCell align="right" sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                                      <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary' }}>
                                        {money(item.inspectorNetPayout, locale, item.currency)}
                                      </Typography>
                                    </TableCell>
                                    <TableCell>
                                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                                        <StatusChip
                                          status={chipMeta.status}
                                          label={chipMeta.label}
                                          tone={chipMeta.tone}
                                        />
                                        {isAdvancePayoutItem(item) && (
                                          <StatusChip
                                            status={
                                              (item.paymentStatus ?? '').toUpperCase() === 'PAID'
                                                ? 'info'
                                                : 'warning'
                                            }
                                            tone={
                                              (item.paymentStatus ?? '').toUpperCase() === 'PAID'
                                                ? 'info'
                                                : 'warning'
                                            }
                                            label={
                                              (item.paymentStatus ?? '').toUpperCase() === 'PAID'
                                                ? t('Advance (recovered)')
                                                : t('Advance (unrecovered)')
                                            }
                                          />
                                        )}
                                        {item.payoutReference && (
                                          <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }}>
                                            {item.payoutReference}
                                          </Typography>
                                        )}
                                      </Stack>
                                    </TableCell>
                                    <TableCell align="right">
                                      <Button
                                        size="small"
                                        variant={isEligible ? 'contained' : 'outlined'}
                                        color={isEligible ? 'primary' : 'inherit'}
                                        sx={{
                                          textTransform: 'none',
                                          fontWeight: 600,
                                          whiteSpace: 'nowrap',
                                          borderRadius: '8px',
                                          borderColor: isEligible ? undefined : 'divider',
                                          color: isEligible ? undefined : 'text.secondary',
                                          boxShadow: 'none',
                                        }}
                                      >
                                        {isEligible ? t('Settle payout') : t('Details')}
                                      </Button>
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
                        pageSize={managerPageSize}
                        totalCount={total}
                        onPageChange={(nextPage) =>
                          setParams((current) => {
                            const next = new URLSearchParams(current);
                            if (nextPage <= 1) next.delete('page');
                            else next.set('page', String(nextPage - 1));
                            return next;
                          })
                        }
                        ariaLabel={t('Payment history pagination')}
                      />
                    </Paper>
                  </Stack>
                )}
              </>
            )}
      </Stack>

      <PlatformFinanceDetailDialog
        open={detailLoading || detail !== null}
        loading={detailLoading}
        detail={detail}
        selectedItem={currentItem}
        isPayoutView={isPayoutView}
        payoutBusy={payoutBusy}
        payoutError={payoutError}
        onClearPayoutError={() => setPayoutError(null)}
        onOpenSepayPayoutQr={() => void handleOpenSepayPayoutQr()}
        onOpenInspection={(inspectionId) =>
          navigate(
            isPayoutView
              ? `/manager/inspections/${inspectionId}/payout`
              : `/manager/inspections/${inspectionId}/settlement`,
          )
        }
        onDownloadInvoicePdf={
          detail?.inspectionId
            ? () =>
                handleDownloadPaymentDocument(
                  detail.inspectionId!,
                  (detail.paymentStatus ?? '').toUpperCase() === 'PAID',
                )
            : undefined
        }
        onOpenServiceRequest={(requestId) => navigate(`/manager/contracts?requestId=${requestId}`)}
        onClose={closeDetail}
      />

      <SepayPayoutQrDialog
        details={payoutQrDetails}
        amountVnd={
          detail && payoutQrDetails
            ? money(payoutQrDetails.amount, locale, detail.currency)
            : undefined
        }
        inspectorName={selectedManagerItem?.inspectorName}
        bankName={detail?.payout?.bankName}
        bankAccountNumber={detail?.payout?.bankAccountNumber}
        bankAccountHolder={detail?.payout?.bankAccountHolder}
        checking={payoutChecking}
        onCheckNow={() => {
          if (detail?.occurrenceId) {
            void refreshDetailPayoutStatus(detail.occurrenceId);
          }
        }}
        onMockPay={
          detail && payoutQrDetails
            ? async () => {
                try {
                  await contractApi.recordOccurrencePayout(detail.requestId, detail.occurrenceId, {
                    payoutReference: `SEPAY-${payoutQrDetails.orderCode}`,
                  });
                  await refreshDetailPayoutStatus(detail.occurrenceId);
                } catch (err) {
                  setPayoutError(extractContractErrorText(err, 'Could not settle payout.'));
                }
              }
            : undefined
        }
        onClose={() => setPayoutQrDetails(undefined)}
      />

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
          navigate(`/manager/inspections/${inspectionId}/settlement`)
        }
        onOpenContract={(requestId) => navigate(`/manager/contracts?requestId=${requestId}`)}
      />
    </Box>
  );
}
