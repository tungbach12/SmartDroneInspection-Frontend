import { useInvoiceLookup } from './useInvoiceLookup';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CollectionPanel } from '@/features/reports/components/CollectionPanel';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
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
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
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
  type ManagerFinanceHistoryItem,
  type OccurrenceFinanceHistoryDetail,
  type AdminInvoice,
} from '../../api/contractApi';
import { ContractDepositDetailDialog } from '../ContractDepositDetailDialog';
import { OrderReconciliationPanel } from './OrderReconciliationPanel';
import { PlatformFinanceDetailDialog } from './PlatformFinanceDetailDialog';
import { completeHistory } from './financePages';
import { CashMetrics, type LedgerFilters } from './CashMetrics';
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

type OversightTab = 'LEDGER' | 'PAYOUTS' | 'ORDERS';

export function AdminFinanceOversightPage() {
  const { locale, t, formatDate } = useLocale();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { openInvoice, orderSearch } = useInvoiceLookup();
  const page = Math.max(0, Number(params.get('page') ?? '0') || 0);
  const rawTab = params.get('tab');
  const activeTab: OversightTab =
    rawTab === 'payouts' ? 'PAYOUTS' : rawTab === 'orders' ? 'ORDERS' : 'LEDGER';

  const [ledgerFilters, setLedgerFilters] = useState<LedgerFilters>({});
  const cashView = activeTab === 'LEDGER';
  const applyFilters = (value:LedgerFilters) => {
    if (value.search && openInvoice(value.search)) {
      setLedgerFilters({ ...value, search: '' });
      return;
    }
    setLedgerFilters(value);
    setParams(current=>{const next=new URLSearchParams(current);next.delete('page');return next;},{replace:true});
  };
  const [requestError, setRequestError] = useState<string | null>(null);
  const [detail, setDetail] = useState<OccurrenceFinanceHistoryDetail | null>(null);
  const [selectedItem, setSelectedItem] = useState<ManagerFinanceHistoryItem | null>(null);
  const [selectedDeposit, setSelectedDeposit] = useState<ContractDepositHistoryItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const pageSize = 20;
  const queryScope = activeTab === 'PAYOUTS' ? 'PAYOUTS' : 'REVENUE';

  const historyQuery = useQuery({
    queryKey: ['finance-history', 'admin', 'oversight', queryScope, page, pageSize, activeTab, cashView ? ledgerFilters : null],
    placeholderData: (prev,query) => cashView && query?.queryKey.includes("LEDGER") ? prev : undefined,
    queryFn: () => activeTab === 'ORDERS'
      ? completeHistory((n)=>contractApi.listManagerFinanceHistory(n,100,'REVENUE'))
      : cashView ? contractApi.listManagerFinanceHistory(page, pageSize, 'CASH',ledgerFilters) : contractApi.listManagerFinanceHistory(page, pageSize, queryScope),
  });

  const requestsQuery = useQuery({
    queryKey: contractQueryKeys?.requests ? contractQueryKeys.requests() : ['contracts', 'requests'],
    enabled: activeTab === 'ORDERS' && typeof contractApi.listRequests === 'function',
    queryFn: async () => (await contractApi.listRequests()) ?? [],
  });

  const content = useMemo(
    () => historyQuery.data?.content ?? [],
    [historyQuery.data?.content],
  );
  const contractDeposits: ContractDepositHistoryItem[] = useMemo(
    () => historyQuery.data?.contractDeposits ?? [],
    [historyQuery.data?.contractDeposits],
  );
  const invoicesQuery = useQuery({
    queryKey: ['finance-history', 'admin', 'invoices'],
    enabled: activeTab === 'ORDERS',
    queryFn: () => contractApi.listAdminInvoices(),
  });
  const serviceRequests = useMemo(() => {
    const invoices = new Map<string, AdminInvoice[]>();
    for (const invoice of invoicesQuery.data ?? []) {
      const rows = invoices.get(invoice.requestId) ?? [];
      rows.push(invoice);
      invoices.set(invoice.requestId, rows);
    }
    return (requestsQuery.data ?? []).map(req => ({
      ...req, occurrences: invoices.get(req.id) ?? req.occurrences,
    }));
  }, [requestsQuery.data, invoicesQuery.data]);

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
  const collectionQuery = useQuery({
    queryKey: ['admin-collection', detail?.occurrenceId ?? ''],
    enabled: Boolean(detail?.requestId && detail?.occurrenceId),
    queryFn: () => contractApi.getCollection(detail!.requestId, detail!.occurrenceId),
  });
  const selectedCollection = collectionQuery.data;

  const openDetail = async (item: ManagerFinanceHistoryItem) => {
    loadedOccurrenceRef.current = item.occurrenceId;
    setDetailLoading(true);
    setDetail(null);
    setSelectedItem(item);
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
    setSelectedItem(null);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('occurrence');
        return next;
      },
      { replace: false },
    );
  };

  const summary = historyQuery.data?.summary ?? null;
  const total = historyQuery.data?.totalElements ?? 0;
  const loading = historyQuery.isLoading ||
    (activeTab === 'ORDERS' && (invoicesQuery.isLoading || requestsQuery.isLoading));
  const error =
    requestError ??
    (activeTab === 'ORDERS' && (invoicesQuery.isError || requestsQuery.isError)
      ? getErrorMessage(invoicesQuery.error ?? requestsQuery.error, t('Unable to load payment history. Please try again.'))
      : null) ??
    (historyQuery.isError
      ? getErrorMessage(historyQuery.error, t('Unable to load payment history. Please try again.'))
      : null);

  return (
    <Box className="workspace-page">
      <PageHeader
        title={t('Finance oversight')}
        subtitle={
          locale === 'vi'
            ? 'Theo dõi chỉ số dòng tiền, hoa hồng và đối soát giao dịch toàn nền tảng (chỉ đọc).'
            : 'Read-only platform cashflow, commission, and contract reconciliation oversight.'
        }
        breadcrumbs={[
          { label: t('Dashboard'), to: '/admin/dashboard' },
          { label: t('Finance oversight') },
        ]}
        actions={
          <Button
            component={Link}
            to="/admin/audit-logs?tab=gateway"
            size="small"
            variant="outlined"
            endIcon={<OpenInNewRoundedIcon fontSize="small" />}
            sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
          >
            {t('Gateway audit log')}
          </Button>
        }
      />

      <Stack spacing={2}>
        {detail && collectionQuery.isLoading && <CircularProgress size={20} />}
        {detail && collectionQuery.isError && <Alert severity="error">{t('Unable to load payment details. Please try again.')}</Alert>}
        {detail && selectedCollection && (selectedCollection.daysOverdue > 0 || selectedCollection.history.length > 0) && (
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography variant="subtitle1">
              {(selectedItem?.assetName ??
                content.find((row) => row.occurrenceId === detail.occurrenceId)?.assetName)
                ? `${
                    selectedItem?.assetName ??
                    content.find((row) => row.occurrenceId === detail.occurrenceId)?.assetName
                  } · ${t('Occurrence')} #${detail.occurrenceIndex}`
                : `${t('Occurrence')} #${detail.occurrenceIndex} · #${detail.requestId.slice(0, 8).toUpperCase()}`}
            </Typography>
            <CollectionPanel requestId={detail.requestId} occurrenceId={detail.occurrenceId}
              details={selectedCollection} canEdit={false} paid={detail.paymentStatus === 'PAID'}
              inspectorPaid={detail.payoutStatus === 'PAID'} />
          </Paper>
        )}
        {cashView && historyQuery.data?.summary && !historyQuery.isPlaceholderData && !historyQuery.isError &&
          <CashMetrics data={historyQuery.data} filters={ledgerFilters} setFilters={applyFilters} openPayouts={()=>setParams({tab:'payouts'})}/>}
        {activeTab === 'PAYOUTS' && summary && (
          <Box sx={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,220px),1fr))',gap:2}}>
            <MetricCard label={locale==='vi'?'Tổng thù lao kiểm định viên':'Inspector fees'}
              value={summaryMoney(summary.totalInspectorNetPayout, locale, summary.currency)} showTrend={false} iconType="shield"/>
            <MetricCard label={t('Settled payouts')}
              value={summaryMoney(summary.paidInspectorPayout,locale,summary.currency)}
              subtext={t('Unrecovered advances')+' · '+summaryMoney(summary.unrecoveredAdvanceTotal??0,locale,summary.currency)}
              showTrend={false} iconType="wallet"/>
            <MetricCard label={locale==='vi'?'Còn phải chi':'Outstanding'}
              value={summaryMoney(summary.pendingInspectorPayout,locale,summary.currency)} showTrend={false} iconType="clock"/>
          </Box>
        )}
        {activeTab === 'ORDERS' && summary && (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))',
              gap: 2,
            }}
          >
            {(() => {
              const depositCollected =
                summary.totalDepositCollected ??
                contractDeposits.reduce((sum, item) => sum + (item.amount ?? 0), 0);
              const settlementCollected =
                summary.totalSettlementCollected ?? summary.totalCustomerPaid;
              const cashInflow =
                summary.totalDepositCollected != null
                  ? summary.netPlatformInflow
                  : Math.max(0, depositCollected + settlementCollected - summary.totalRefunded);
              const txCount =
                summary.totalDepositCollected != null
                  ? summary.transactionCount
                  : summary.transactionCount + contractDeposits.length;
              return (
                <>
                  <MetricCard
                    label={t('Collected (Net cash)')}
                    value={summaryMoney(cashInflow, locale, summary.currency)}
                    change={`${txCount} ${t('transactions')}`}
                    showTrend={false}
                    iconType="building"
                  />
                  <MetricCard
                    label={t('Net cash after Inspector payouts')}
                    value={summaryMoney(
                      depositCollected + settlementCollected - summary.totalRefunded - summary.paidInspectorPayout,
                      locale,
                      summary.currency,
                    )}
                    showTrend={false}
                    {...((summary.unrecoveredAdvanceTotal ?? 0) > 0
                      ? {
                          subtext: `${t('Unrecovered advances')}: ${summaryMoney(
                            summary.unrecoveredAdvanceTotal ?? 0,
                            locale,
                            summary.currency,
                          )}`,
                        }
                      : {})}
                    iconType="wallet"
                  />
                  <MetricCard
                    label={t('Deposits')}
                    value={summaryMoney(depositCollected, locale, summary.currency)}
                    change={`${contractDeposits.length} ${t('records')}`}
                    showTrend={false}
                    iconType="shield"
                  />
                  <MetricCard
                    label={t('Commission earned')}
                    value={summaryMoney(summary.totalCommissionEarned, locale, summary.currency)}
                    change={locale === 'vi' ? 'Doanh thu nền tảng' : 'Platform fee'}
                    showTrend={false}
                    iconType="wallet"
                  />
                  <MetricCard
                    label={t('Refunded')}
                    value={summaryMoney(summary.totalRefunded, locale, summary.currency)}
                    change={
                      summary.pendingInspectorPayout > 0
                        ? `${t('Pending')}: ${summaryMoney(summary.pendingInspectorPayout, locale, summary.currency)}`
                        : t('Up to date')
                    }
                    showTrend={false}
                    iconType="clock"
                  />
                </>
              );
            })()}
          </Box>
        )}

        {error && (
          <Alert severity="error" onClose={() => setRequestError(null)}>
            {error}
          </Alert>
        )}

        <Tabs
          value={activeTab}
          onChange={(_, nextTab: OversightTab) => {
            setParams((current) => {
              const next = new URLSearchParams(current);
              next.delete('page');
              if (nextTab === 'LEDGER') next.delete('tab');
              else if (nextTab === 'PAYOUTS') next.set('tab', 'payouts');
              else next.set('tab', 'orders');
              return next;
            });
          }}
          sx={{ borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab value="LEDGER" label={t('Revenue & cashflow')} sx={{ textTransform: 'none', fontWeight: 600 }} />
          <Tab value="PAYOUTS" label={t('Payouts & advances')} sx={{ textTransform: 'none', fontWeight: 600 }} />
          <Tab
            value="ORDERS"
            label={locale === 'vi' ? 'Đối soát theo đơn' : 'Order reconciliation'}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          />
        </Tabs>

        {loading && (
          <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}>
            <CircularProgress />
          </Box>
        )}

        {!loading && activeTab === 'PAYOUTS' && (
          <Paper
            variant="outlined"
            sx={{
              borderRadius: '12px',
              overflow: 'hidden',
              bgcolor: 'background.paper',
              boxShadow: 'none',
            }}
          >
            {content.length === 0 ? (
              <Box sx={{ p: 4 }}>
                <EmptyState
                  title={t('No matching payout records')}
                  description={t('Inspector payouts and overdue advances will appear here.')}
                />
              </Box>
            ) : (
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="medium" sx={{ '& th, & td': { px: 1.5 }, '& th': { whiteSpace: 'nowrap' } }}>
                  <TableHead>
                    <TableRow sx={{ bgcolor: 'background.default' }}>
                      <TableCell>{t('Date')}</TableCell>
                      <TableCell>{t('Inspector')}</TableCell>
                      <TableCell>{t('Inspection')}</TableCell>
                      <TableCell align="right">{t('Inspector net payout')}</TableCell>
                      <TableCell>{t('Status')}</TableCell>
                      <TableCell />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {content.map((item) => {
                      const chipMeta = resolvePayoutChipMeta(item.payoutStatus);
                      const isAdvance = Boolean(
                        item.payoutAdvanced || (item.payoutAdvanceAmount ?? 0) > 0,
                      );
                      const isCustomerPaid = (item.paymentStatus ?? '').toUpperCase() === 'PAID';
                      const subtitle = formatConciseSubtitle(
                        item.assetName,
                        item.requestDescription,
                        locale,
                      );
                      const rawDate =
                        item.payoutRecordedAt ??
                        item.paymentConfirmedAt ??
                        item.payoutUpdatedAt ??
                        null;
                      return (
                        <TableRow
                          key={item.occurrenceId}
                          hover
                          sx={{ cursor: 'pointer' }}
                          onClick={() => void openDetail(item)}
                        >
                          <TableCell sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: 'text.secondary' }}>
                            {rawDate ? formatDate(rawDate, { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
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
                              {isAdvance && (
                                <StatusChip
                                  status={isCustomerPaid ? 'info' : 'warning'}
                                  tone={isCustomerPaid ? 'info' : 'warning'}
                                  label={
                                    isCustomerPaid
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
                              variant="outlined"
                              color="inherit"
                              sx={{
                                textTransform: 'none',
                                fontWeight: 600,
                                whiteSpace: 'nowrap',
                                borderRadius: '8px',
                                borderColor: 'divider',
                                color: 'text.secondary',
                                boxShadow: 'none',
                              }}
                            >
                              {t('Details')}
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
              pageSize={pageSize}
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
        )}

        {!loading && activeTab === 'ORDERS' && (
          <OrderReconciliationPanel {...orderSearch}
            role="ADMIN"
            requests={serviceRequests}
            deposits={contractDeposits}
            managerItems={content}
            onOpenContract={(requestId) => navigate(`/admin/contracts?requestId=${requestId}`)}
            onDownloadDepositReceipt={handleDownloadDepositReceipt}
            onDownloadOccurrenceBill={handleDownloadPaymentDocument}
            onDownloadStatement={handleDownloadStatement}
            onOpenDepositDialog={(deposit) => setSelectedDeposit(deposit)}
          />
        )}

        {!loading && activeTab === 'LEDGER' && (
          <PlatformRevenueLedgerSection
            items={content}
            deposits={contractDeposits}
            customerAvatarUrls={historyQuery.data?.customerAvatarUrls}
            page={page}
            pageSize={pageSize}
            totalElements={total}
            onPageChange={(nextPage) =>
              setParams((current) => {
                const next = new URLSearchParams(current);
                if (nextPage <= 1) next.delete('page');
                else next.set('page', String(nextPage - 1));
                return next;
              })
            }
            filters={ledgerFilters} onFilters={applyFilters} ledger={historyQuery.data} busy={historyQuery.isPlaceholderData}
            onSelectDeposit={(deposit) => setSelectedDeposit(deposit)}
            onSelectSettlement={(item) => void openDetail(item)}
            onDownloadDepositReceipt={handleDownloadDepositReceipt}
          />
        )}
      </Stack>

      <PlatformFinanceDetailDialog
        open={detailLoading || detail !== null}
        loading={detailLoading}
        detail={detail}
        selectedItem={selectedItem ?? content.find(row => row.occurrenceId === detail?.occurrenceId) ?? null}
        isPayoutView={activeTab === 'PAYOUTS'}
        readOnly
        onOpenInspection={(inspectionId) => navigate(`/admin/inspections/${inspectionId}`)}
        onDownloadInvoicePdf={
          detail?.inspectionId
            ? () =>
                handleDownloadPaymentDocument(
                  detail.inspectionId!,
                  (detail.paymentStatus ?? '').toUpperCase() === 'PAID',
                )
            : undefined
        }
        onOpenServiceRequest={(requestId) => navigate(`/admin/contracts?requestId=${requestId}`)}
        onClose={closeDetail}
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
        onOpenContract={(requestId) => navigate(`/admin/contracts?requestId=${requestId}`)}
      />
    </Box>
  );
}
