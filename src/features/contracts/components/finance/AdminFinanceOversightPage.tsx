import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Stack,
  Tab,
  Tabs,
} from '@mui/material';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import { inspectionApi } from '@/features/inspections/api/inspectionApi';
import { MetricCard } from '@/shared/ui/MetricCard';
import { PageHeader } from '@/shared/ui/PageHeader';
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
import { ContractDepositDetailDialog } from '../ContractDepositDetailDialog';
import { OrderReconciliationPanel } from './OrderReconciliationPanel';
import { PlatformFinanceDetailDialog } from './PlatformFinanceDetailDialog';
import { PlatformRevenueLedgerSection } from './PlatformRevenueLedgerSection';
import {
  buildContractStatementFileName,
  buildPaymentDocumentFileName,
  summaryMoney,
  triggerBlobDownload,
} from './financeFormatters';

type OversightTab = 'LEDGER' | 'ORDERS';

export function AdminFinanceOversightPage() {
  const { locale, t } = useLocale();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const page = Math.max(0, Number(params.get('page') ?? '0') || 0);
  const rawTab = params.get('tab');
  const activeTab: OversightTab = rawTab === 'orders' ? 'ORDERS' : 'LEDGER';

  const [hasLedgerFilter, setHasLedgerFilter] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [detail, setDetail] = useState<OccurrenceFinanceHistoryDetail | null>(null);
  const [selectedItem, setSelectedItem] = useState<ManagerFinanceHistoryItem | null>(null);
  const [selectedDeposit, setSelectedDeposit] = useState<ContractDepositHistoryItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const pageSize = hasLedgerFilter ? 100 : 20;

  const historyQuery = useQuery({
    queryKey: ['finance-history', 'admin', 'oversight', page, pageSize],
    placeholderData: (prev) => prev,
    queryFn: () => contractApi.listManagerFinanceHistory(page, pageSize, 'REVENUE'),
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
  const serviceRequests: ServiceRequest[] = useMemo(
    () => (Array.isArray(requestsQuery.data) ? requestsQuery.data : []),
    [requestsQuery.data],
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

  const openDetail = async (item: ManagerFinanceHistoryItem) => {
    setDetailLoading(true);
    setDetail(null);
    setSelectedItem(item);
    try {
      const result = await contractApi.getManagerFinanceHistoryDetail(item.occurrenceId);
      setDetail(result);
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
    setSelectedItem(null);
  };

  const summary = historyQuery.data?.summary ?? null;
  const total = historyQuery.data?.totalElements ?? 0;
  const loading = historyQuery.isLoading;
  const error =
    requestError ??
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
          { label: t('Administration'), to: '/admin/dashboard' },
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
        {summary && (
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
                    showTrend={summary.totalCommissionEarned > 0}
                    positive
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
              else next.set('tab', 'orders');
              return next;
            });
          }}
          sx={{ borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab value="LEDGER" label={t('Revenue & cashflow')} sx={{ textTransform: 'none', fontWeight: 600 }} />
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

        {!loading && activeTab === 'ORDERS' && (
          <OrderReconciliationPanel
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
            onFilterActiveChange={setHasLedgerFilter}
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
        selectedItem={selectedItem}
        readOnly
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
