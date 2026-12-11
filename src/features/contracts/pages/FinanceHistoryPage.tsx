import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  MenuItem,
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
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { AdminTableToolbar } from '@/features/admin/components/AdminTableToolbar';
import type { SepayCheckoutDetails } from '@/features/inspections/api/inspectionApi';
import { SepayPayoutQrDialog } from '@/features/reports/components/SepayPayoutQrDialog';
import { formatVietQrBankDisplay } from '@/shared/constants/vietQrBanks';
import { SepayVietQrLogoMark } from '@/shared/ui/PaymentBrandLogos';
import { PageHeader } from '@/shared/ui/PageHeader';
import { EmptyState } from '@/shared/ui/EmptyState';
import { LoadingButton } from '@/shared/ui/LoadingButton';
import { MetricCard } from '@/shared/ui/MetricCard';
import { PaginationFooter } from '@/shared/ui/PaginationFooter';
import { StatusChip } from '@/shared/ui/StatusChip';
import { useToastStore } from '@/shared/ui/Toast';
import { getErrorMessage } from '@/shared/api/errorMessage';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { InspectorPayoutBankCard } from '@/features/auth/components/profile/InspectorPayoutBankCard';
import { useAuthStore } from '@/features/auth/store/authStore';
import {
  contractApi,
  contractQueryKeys,
  type ContractDepositHistoryItem,
  type ManagerFinanceHistoryItem,
  type OccurrenceFinanceHistoryDetail,
  type OccurrenceFinanceHistoryItem,
} from '../api/contractApi';
import { ContractDepositDetailDialog } from '../components/ContractDepositDetailDialog';
import {
  FinanceCashflowChart,
  FinanceLifecycleTimeline,
  GatewayVerificationLogPanel,
} from '../components/FinanceVisuals';
import {
  buildManagerRevenueLedgerRows,
  filterAndSortManagerRevenueLedgerRows,
  getLedgerMethodOptions,
  resolvePaymentMethodLabel,
  type ManagerRevenueLedgerRow,
  type RevenueStatusFilter,
  type RevenueTypeFilter,
} from '../components/managerRevenueLedger';
import { ReceiptPreviewDialog } from '../shared/ReceiptPreviewDialog';
import {
  extractContractErrorText,
  localizeAutoRequestDescription,
  localizeCadenceLabel,
} from '../shared/contractStage';

function formatConciseSubtitle(
  assetName: string | null,
  description: string | null,
  locale: string,
): string | null {
  if (!description) return null;
  const trimmed = description.trim();
  if (!trimmed) return null;
  if (assetName) {
    const assetLower = assetName.trim().toLowerCase();
    const descLower = trimmed.toLowerCase();
    if (descLower === assetLower || descLower === `${assetLower} · inspection` || descLower.startsWith(`${assetLower} ·`)) {
      const remainder = trimmed.slice(assetName.trim().length).replace(/^\s*·\s*/, '').trim();
      if (!remainder || remainder.toLowerCase() === 'inspection') return null;
      return localizeCadenceLabel(remainder, locale);
    }
  }
  return localizeAutoRequestDescription(trimmed, locale);
}

function money(value: number | null | undefined, locale: string, currency = 'VND') {
  if (value == null) return '—';
  return new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

function summaryMoney(value: number, locale: string, currency: string) {
  if (currency !== 'VND') return money(value, locale, currency);

  const amount = new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    maximumFractionDigits: 0,
  }).format(value);
  return `${amount}\u00A0₫`;
}

type PayoutFilter = 'ALL' | 'ELIGIBLE' | 'PENDING' | 'PAID';
type RevenueFilter = RevenueStatusFilter;
type FinanceSort = 'DATE_DESC' | 'DATE_ASC' | 'AMOUNT_DESC' | 'SECONDARY_DESC';

function getInitials(name: string | null | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) return '?';
  if (parts.length === 1 || !last) return first.slice(0, 2).toUpperCase();
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
}

function getItemSortTimestamp(item: ManagerFinanceHistoryItem, isPayoutView: boolean): number {
  const raw = isPayoutView
    ? (item.payoutRecordedAt ?? item.paymentConfirmedAt ?? item.payoutUpdatedAt ?? null)
    : (item.paymentConfirmedAt ?? item.payoutUpdatedAt ?? null);
  return raw ? new Date(raw).getTime() : 0;
}

function resolvePayoutChipMeta(status: string | null | undefined) {
  const normalized = (status ?? 'PENDING').toUpperCase();
  if (normalized === 'PAID' || normalized === 'SETTLED') {
    return { status: 'settled', label: 'Payout settled', tone: 'success' as const };
  }
  if (normalized === 'ELIGIBLE') {
    return { status: 'payout_pending', label: 'Payout eligible', tone: 'warning' as const };
  }
  return { status: 'payout_locked', label: 'Payout pending', tone: 'default' as const };
}

export default function FinanceHistoryPage({
  mode = 'revenue',
}: {
  mode?: 'revenue' | 'payouts' | undefined;
} = {}) {
  const { locale, t, formatDate, formatDateTime } = useLocale();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
  const roles = useAuthStore((state) => state.roles);
  const currentUser = useAuthStore((state) => state.user);
  const inspector = roles.includes('INSPECTOR');
  const readOnlyAdmin =
    !inspector && !roles.includes('MANAGER') && roles.includes('ADMIN');
  const manager = !inspector && (roles.includes('MANAGER') || readOnlyAdmin);
  const isPayoutView = manager && !readOnlyAdmin && mode === 'payouts';
  const [managerTab, setManagerTab] = useState<'LEDGER' | 'GATEWAY_AUDIT'>('LEDGER');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const showToast = useToastStore((state) => state.showToast);
  const [bankDialogOpen, setBankDialogOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const page = Math.max(0, Number(params.get('page') ?? '0') || 0);
  const [depositPage, setDepositPage] = useState(1);
  const DEPOSIT_PAGE_SIZE = 10;
  const [payoutFilter, setPayoutFilter] = useState<PayoutFilter>('ALL');
  const [revenueTypeFilter, setRevenueTypeFilter] = useState<RevenueTypeFilter>('ALL');
  const [revenueFilter, setRevenueFilter] = useState<RevenueFilter>('ALL');
  const [revenueMethodFilter, setRevenueMethodFilter] = useState<string>('ALL');
  const [payoutInspectorFilter, setPayoutInspectorFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<FinanceSort>('DATE_DESC');
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState('ALL');
  const [historyMethodFilter, setHistoryMethodFilter] = useState('ALL');
  const [historyFromDate, setHistoryFromDate] = useState('');
  const [historyToDate, setHistoryToDate] = useState('');
  const [requestError, setRequestError] = useState<string | null>(null);

  const resetPageParam = () => {
    setDepositPage(1);
    setParams((current) => {
      if (!current.has('page')) return current;
      const next = new URLSearchParams(current);
      next.delete('page');
      return next;
    });
  };

  const hasCustomerInspectorFilter = Boolean(
    historySearch.trim() ||
      historyStatusFilter !== 'ALL' ||
      historyMethodFilter !== 'ALL' ||
      historyFromDate ||
      historyToDate,
  );

  const historyQuery = useQuery({
    queryKey: [
      'finance-history',
      inspector ? 'inspector' : 'customer',
      page,
      historySearch.trim(),
      historyStatusFilter,
      historyMethodFilter,
      historyFromDate,
      historyToDate,
    ],
    enabled: !manager,
    queryFn: () => {
      const filters = hasCustomerInspectorFilter
        ? {
            ...(historyStatusFilter !== 'ALL' ? { status: historyStatusFilter } : {}),
            ...(historyMethodFilter !== 'ALL' ? { method: historyMethodFilter } : {}),
            ...(historySearch.trim() ? { search: historySearch.trim() } : {}),
            ...(historyFromDate ? { from: historyFromDate } : {}),
            ...(historyToDate ? { to: historyToDate } : {}),
          }
        : undefined;
      if (inspector) {
        return filters
          ? contractApi.listInspectorFinanceHistory(page, 20, filters)
          : contractApi.listInspectorFinanceHistory(page, 20);
      }
      return filters
        ? contractApi.listCustomerFinanceHistory(page, 20, filters)
        : contractApi.listCustomerFinanceHistory(page, 20);
    },
  });

  const hasActiveFilter = isPayoutView
    ? payoutFilter !== 'ALL' ||
      payoutInspectorFilter !== 'ALL' ||
      search.trim().length > 0 ||
      sortOrder !== 'DATE_DESC'
    : revenueTypeFilter !== 'ALL' ||
      revenueFilter !== 'ALL' ||
      revenueMethodFilter !== 'ALL' ||
      search.trim().length > 0 ||
      sortOrder !== 'DATE_DESC';
  const managerPageSize = hasActiveFilter ? 100 : 20;
  const managerScope = isPayoutView ? 'PAYOUTS' : 'REVENUE';
  const managerHistoryQuery = useQuery({
    queryKey: ['finance-history', 'manager', isPayoutView ? 'payouts' : 'revenue', page, managerPageSize],
    enabled: manager,
    placeholderData: (previousData) => previousData,
    queryFn: () => contractApi.listManagerFinanceHistory(page, managerPageSize, managerScope),
  });

  const activeQuery = manager ? managerHistoryQuery : historyQuery;
  const items = manager
    ? (managerHistoryQuery.data?.content ?? null)
    : (historyQuery.data?.content ?? null);

  const managerContent = useMemo(
    () => managerHistoryQuery.data?.content ?? [],
    [managerHistoryQuery.data?.content],
  );

  const contractDeposits: ContractDepositHistoryItem[] = useMemo(() => {
    if (inspector || isPayoutView) return [];
    return manager
      ? (managerHistoryQuery.data?.contractDeposits ?? [])
      : (historyQuery.data?.contractDeposits ?? []);
  }, [
    historyQuery.data?.contractDeposits,
    inspector,
    isPayoutView,
    manager,
    managerHistoryQuery.data?.contractDeposits,
  ]);

  const managerRevenueLedgerRows: ManagerRevenueLedgerRow[] = useMemo(() => {
    if (!manager || isPayoutView) return [];
    return buildManagerRevenueLedgerRows(managerContent, contractDeposits);
  }, [contractDeposits, isPayoutView, manager, managerContent]);

  const revenueTypeCounts = useMemo(() => {
    let deposit = 0;
    let settlement = 0;
    for (const row of managerRevenueLedgerRows) {
      if (row.kind === 'DEPOSIT') deposit += 1;
      else settlement += 1;
    }
    return {
      all: managerRevenueLedgerRows.length,
      deposit,
      settlement,
    };
  }, [managerRevenueLedgerRows]);

  const revenueMethodOptions = useMemo(
    () => getLedgerMethodOptions(managerRevenueLedgerRows, t),
    [managerRevenueLedgerRows, t],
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

  const clearAllManagerControls = () => {
    setSearch('');
    setPayoutFilter('ALL');
    setRevenueTypeFilter('ALL');
    setRevenueFilter('ALL');
    setRevenueMethodFilter('ALL');
    setPayoutInspectorFilter('ALL');
    setSortOrder('DATE_DESC');
    resetPageParam();
  };

  const filteredManagerRevenueRows = useMemo(() => {
    if (!manager || isPayoutView) return [];
    return filterAndSortManagerRevenueLedgerRows(managerRevenueLedgerRows, {
      typeFilter: revenueTypeFilter,
      statusFilter: revenueFilter,
      methodFilter: revenueMethodFilter,
      search,
      sortOrder,
    });
  }, [
    isPayoutView,
    manager,
    managerRevenueLedgerRows,
    revenueFilter,
    revenueMethodFilter,
    revenueTypeFilter,
    search,
    sortOrder,
  ]);

  const filteredManagerItems = useMemo(() => {
    if (!isPayoutView) return managerContent;
    const query = search.trim().toLowerCase();
    const filtered = managerContent.filter((item) => {
      if (payoutFilter !== 'ALL' && (item.payoutStatus ?? 'PENDING').toUpperCase() !== payoutFilter) {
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
    for (const item of managerContent) {
      const status = (item.payoutStatus ?? 'PENDING').toUpperCase();
      if (status === 'ELIGIBLE') eligible += 1;
      else if (status === 'PAID' || status === 'SETTLED') paid += 1;
      else pending += 1;
    }
    return { all: managerContent.length, eligible, pending, paid };
  }, [managerContent]);

  const eligibleItemsInPage = useMemo(
    () =>
      managerContent.filter(
        (item) => (item.payoutStatus ?? '').toUpperCase() === 'ELIGIBLE',
      ),
    [managerContent],
  );
  const eligibleCountInPage = eligibleItemsInPage.length;
  const eligibleTotalInPage = useMemo(
    () => eligibleItemsInPage.reduce((sum, item) => sum + (item.inspectorNetPayout || 0), 0),
    [eligibleItemsInPage],
  );
  const total = activeQuery.data?.totalElements ?? 0;
  const loading = activeQuery.isLoading;
  const pageSize = manager ? managerPageSize : 20;
  const error =
    requestError ??
    (activeQuery.isError
      ? getErrorMessage(activeQuery.error, t('Unable to load payment history. Please try again.'))
      : null);

  const [detail, setDetail] = useState<OccurrenceFinanceHistoryDetail | null>(null);
  const [selectedManagerItem, setSelectedManagerItem] = useState<ManagerFinanceHistoryItem | null>(null);
  const [selectedDeposit, setSelectedDeposit] = useState<ContractDepositHistoryItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [payoutQrDetails, setPayoutQrDetails] = useState<SepayCheckoutDetails | undefined>(undefined);
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [payoutChecking, setPayoutChecking] = useState(false);
  const [payoutError, setPayoutError] = useState<string | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<{
    title: string;
    fileName: string;
    fetchBlob: () => Promise<Blob>;
  } | null>(null);

  const filteredCustomerDeposits = useMemo(() => {
    if (manager || inspector) return [];
    return [...contractDeposits].sort((left, right) => {
      const leftTs = left.confirmedAt ? Date.parse(left.confirmedAt) : 0;
      const rightTs = right.confirmedAt ? Date.parse(right.confirmedAt) : 0;
      return rightTs - leftTs;
    });
  }, [contractDeposits, inspector, manager]);
  const depositTotalPages = Math.max(
    1,
    Math.ceil(filteredCustomerDeposits.length / DEPOSIT_PAGE_SIZE),
  );
  const safeDepositPage = Math.min(Math.max(1, depositPage), depositTotalPages);
  const paginatedCustomerDeposits = useMemo(
    () =>
      filteredCustomerDeposits.slice(
        (safeDepositPage - 1) * DEPOSIT_PAGE_SIZE,
        safeDepositPage * DEPOSIT_PAGE_SIZE,
      ),
    [filteredCustomerDeposits, safeDepositPage],
  );

  const triggerDepositReceiptDownload = async (requestId: string, fileName: string) => {
    try {
      const blob = await contractApi.downloadDepositReceipt(requestId);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setRequestError(extractContractErrorText(err, t('Unable to download receipt.')));
    }
  };

  const openDetail = async (item: OccurrenceFinanceHistoryItem | ManagerFinanceHistoryItem) => {
    setDetailLoading(true);
    setDetail(null);
    setPayoutError(null);
    setPayoutQrDetails(undefined);
    setSelectedManagerItem(manager ? (item as ManagerFinanceHistoryItem) : null);
    try {
      const result = manager
        ? await contractApi.getManagerFinanceHistoryDetail(item.occurrenceId)
        : inspector
          ? await contractApi.getInspectorFinanceHistoryDetail(item.occurrenceId)
          : await contractApi.getCustomerFinanceHistoryDetail(item.occurrenceId);
      setDetail(result);
      setParams((current) => {
        const next = new URLSearchParams(current);
        next.set('occurrence', item.occurrenceId);
        return next;
      }, { replace: false });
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
    setSelectedManagerItem(null);
    setPayoutQrDetails(undefined);
    setPayoutError(null);
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('occurrence');
      return next;
    }, { replace: false });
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

  const handleOpenSepayPayoutQr = async () => {
    if (!detail) return;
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

  const title = manager
    ? isPayoutView
      ? t('Inspector payouts')
      : t('Revenue & payments')
    : inspector
      ? t('Payout history')
      : t('Payment history');
  const amountLabel = inspector ? t('Net received') : t('Amount paid');
  const formatTime = (value: string | null) => value ? formatDateTime(value) : '—';
  const formatShortDate = (value: string | null) =>
    value ? formatDate(value, { dateStyle: 'medium' }) : '—';
  const formatShortTimeOnly = (value: string | null) =>
    value ? formatDate(value, { timeStyle: 'short' }) : '';
  const dashboardPath = readOnlyAdmin
    ? '/admin/dashboard'
    : manager
      ? '/manager/dashboard'
      : inspector
        ? '/operations/dashboard'
        : '/client/dashboard';
  const pendingCustomerItems: OccurrenceFinanceHistoryItem[] = useMemo(
    () => (manager || inspector ? [] : (historyQuery.data?.pendingItems ?? [])),
    [historyQuery.data?.pendingItems, inspector, manager],
  );
  const managerSummary = managerHistoryQuery.data?.summary ?? null;

  const detailPayoutStatus = (detail?.payout?.status ?? detail?.payoutStatus ?? 'PENDING').toUpperCase();
  const detailHasCompleteBankDetails = Boolean(
    detail?.payout?.bankName?.trim() &&
      detail?.payout?.bankAccountNumber?.trim() &&
      detail?.payout?.bankAccountHolder?.trim(),
  );
  const detailCanSettlePayout = Boolean(
    isPayoutView &&
      !readOnlyAdmin &&
      detail &&
      !detail.payout?.heldForRefund &&
      (detailPayoutStatus === 'ELIGIBLE' ||
        Boolean(detail.payout?.reference?.startsWith('AUTO-DISBURSE')) ||
        Boolean(detail.payoutReference?.startsWith('AUTO-DISBURSE'))),
  );
  const managerDialogOpen = Boolean(manager && (detailLoading || detail !== null));

  return (
    <Box className="workspace-page">
      <PageHeader title={title} breadcrumbs={[{ label: readOnlyAdmin ? t('Administration') : t('Operations'), to: dashboardPath }, { label: title }]} />
      <Stack spacing={2}>
        {manager && !isPayoutView && (
          <Tabs
            value={managerTab}
            onChange={(_, v: 'LEDGER' | 'GATEWAY_AUDIT') => setManagerTab(v)}
            sx={{ borderBottom: 1, borderColor: 'divider' }}
          >
            <Tab value="LEDGER" label={t('Revenue & cashflow')} sx={{ textTransform: 'none', fontWeight: 600 }} />
            <Tab value="GATEWAY_AUDIT" label={t('Gateway audit log')} sx={{ textTransform: 'none', fontWeight: 600 }} />
          </Tabs>
        )}
        {manager && managerTab === 'GATEWAY_AUDIT' && (
          <GatewayVerificationLogPanel portal={readOnlyAdmin ? 'admin' : 'manager'} />
        )}
        {(!manager || managerTab === 'LEDGER') && (
          <>
        {inspector && (
          currentUser?.payoutBankName?.trim() &&
          currentUser?.payoutBankAccountNumber?.trim() &&
          currentUser?.payoutBankAccountHolder?.trim() ? (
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
                    {currentUser.payoutBankName} · <Box component="span" sx={{ fontFamily: 'monospace' }}>{currentUser.payoutBankAccountNumber}</Box> · {currentUser.payoutBankAccountHolder}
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
          )
        )}
        {manager && managerSummary && (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
              gap: 2,
            }}
          >
            {isPayoutView ? (
              (() => {
                const onHoldAmount = Math.max(0, managerSummary.pendingInspectorPayout - eligibleTotalInPage);
                const settledRatio =
                  managerSummary.totalInspectorNetPayout > 0
                    ? Math.round((managerSummary.paidInspectorPayout / managerSummary.totalInspectorNetPayout) * 100)
                    : 0;
                return (
                  <>
                    <MetricCard
                      label={t('Eligible for payout')}
                      value={summaryMoney(eligibleTotalInPage, locale, managerSummary.currency)}
                      change={eligibleCountInPage > 0 ? `${eligibleCountInPage} ${t('ready')}` : t('Up to date')}
                      showTrend={false}
                      iconType="shield"
                    />
                    <MetricCard
                      label={t('Settled payouts')}
                      value={summaryMoney(managerSummary.paidInspectorPayout, locale, managerSummary.currency)}
                      change={t('Disbursed')}
                      showTrend={false}
                      iconType="wallet"
                    />
                    <MetricCard
                      label={t('Total net payout')}
                      value={summaryMoney(managerSummary.totalInspectorNetPayout, locale, managerSummary.currency)}
                      change={`${settledRatio}% ${t('settled')}`}
                      showTrend={false}
                      {...(onHoldAmount > 0
                        ? { subtext: `${t('On hold')}: ${summaryMoney(onHoldAmount, locale, managerSummary.currency)}` }
                        : {})}
                      iconType="building"
                    />
                  </>
                );
              })()
            ) : (() => {
              const depositCollected =
                managerSummary.totalDepositCollected ??
                contractDeposits.reduce((sum, item) => sum + (item.amount ?? 0), 0);
              const settlementCollected =
                managerSummary.totalSettlementCollected ?? managerSummary.totalCustomerPaid;
              const cashInflow =
                managerSummary.totalDepositCollected != null
                  ? managerSummary.netPlatformInflow
                  : Math.max(0, depositCollected + settlementCollected - managerSummary.totalRefunded);
              const txCount =
                managerSummary.totalDepositCollected != null
                  ? managerSummary.transactionCount
                  : managerSummary.transactionCount + contractDeposits.length;
              const commissionRatio =
                settlementCollected > 0 && managerSummary.totalCommissionEarned > 0
                  ? ((managerSummary.totalCommissionEarned / settlementCollected) * 100).toFixed(1)
                  : null;
              const payoutSettledPct =
                managerSummary.totalInspectorNetPayout > 0
                  ? Math.round((managerSummary.paidInspectorPayout / managerSummary.totalInspectorNetPayout) * 100)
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
                          subtext: `${t('Refunded')}: -${summaryMoney(managerSummary.totalRefunded, locale, managerSummary.currency)}`,
                        }
                      : {})}
                    iconType="building"
                  />
                  <MetricCard
                    label={t('Commission earned')}
                    value={summaryMoney(managerSummary.totalCommissionEarned, locale, managerSummary.currency)}
                    change={commissionRatio ? `${commissionRatio}% ${t('of settled')}` : undefined}
                    showTrend={managerSummary.totalCommissionEarned > 0}
                    positive
                    iconType="wallet"
                  />
                  <MetricCard
                    label={t('Total net payout')}
                    value={summaryMoney(managerSummary.totalInspectorNetPayout, locale, managerSummary.currency)}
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
            })()}
          </Box>
        )}

        {manager && managerSummary && (
          <FinanceCashflowChart
            summary={managerSummary}
            managerItems={managerContent}
            deposits={contractDeposits}
          />
        )}

        {!manager && (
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
                  lg: hasCustomerInspectorFilter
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
              {hasCustomerInspectorFilter && (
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
        )}

        {!manager && ((items?.length ?? 0) > 0 || filteredCustomerDeposits.length > 0 || pendingCustomerItems.length > 0) && (
          <FinanceCashflowChart
            deposits={filteredCustomerDeposits}
            customerItems={[
              ...((items ?? []) as OccurrenceFinanceHistoryItem[]),
              ...pendingCustomerItems,
            ]}
          />
        )}

        {!loading && !manager && !inspector && pendingCustomerItems.length > 0 && (
          <Paper
            variant="outlined"
            data-testid="customer-pending-payments"
            sx={{ borderRadius: '10px', borderColor: 'warning.main', overflow: 'hidden' }}
          >
            <Stack
              direction="row"
              sx={{
                justifyContent: 'space-between',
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
              <Chip size="small" color="warning" label={pendingCustomerItems.length} />
            </Stack>
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableBody>
                  {pendingCustomerItems.map((pItem) => (
                    <TableRow key={pItem.occurrenceId} hover>
                      <TableCell>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {pItem.assetName ?? t('Asset')} · #{pItem.occurrenceIndex}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <StatusChip
                          status={pItem.status}
                          tone={pItem.status === 'OVERDUE' ? 'error' : 'warning'}
                          label={pItem.status}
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
                          onClick={() => navigate(`/client/contracts?requestId=${pItem.requestId}`)}
                          sx={{ textTransform: 'none', fontWeight: 600, whiteSpace: 'nowrap' }}
                        >
                          {t('Pay now')}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        )}

        {error && <Alert severity="error" onClose={() => setRequestError(null)}>{error}</Alert>}
        {loading && <Box sx={{ display: 'grid', placeItems: 'center', py: 6 }}><CircularProgress /></Box>}

        {!loading &&
          (manager && !isPayoutView
            ? managerRevenueLedgerRows.length === 0
            : items?.length === 0 && filteredCustomerDeposits.length === 0) && (
          <EmptyState
            title={
              manager
                ? isPayoutView
                  ? t('No payout records yet')
                  : t('No revenue records yet')
                : t('No payment history yet')
            }
          />
        )}

        {!loading && !manager && !inspector && filteredCustomerDeposits.length > 0 && (
          <Paper
            variant="outlined"
            sx={{
              borderRadius: '8px',
              overflow: 'hidden',
              bgcolor: 'background.paper',
              boxShadow: 'none',
            }}
          >
            <Stack
              direction="row"
              sx={{
                justifyContent: 'space-between',
                alignItems: 'center',
                px: 2.5,
                py: 1.5,
                borderBottom: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                {t('Contract deposits (upfront)')}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                {filteredCustomerDeposits.length} {t('records')}
              </Typography>
            </Stack>
            {isMobile ? (
              <Stack spacing={1.25} sx={{ p: 1.5 }}>
                {paginatedCustomerDeposits.map((deposit) => {
                  const methodLabel = resolvePaymentMethodLabel(deposit.depositMethod, t);
                  const receiptFileName =
                    deposit.receiptFileName ??
                    `contract-deposit-receipt-${deposit.requestId.slice(0, 8)}.pdf`;
                  return (
                    <Paper
                      key={deposit.requestId}
                      variant="outlined"
                      sx={{ p: 1.5, borderRadius: '8px', bgcolor: 'background.default', boxShadow: 'none' }}
                    >
                      <Stack spacing={1}>
                        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" noWrap sx={{ fontWeight: 700 }}>
                              {deposit.assetName ?? t('Asset')}
                            </Typography>
                            {deposit.requestDescription && (
                              <Typography variant="caption" noWrap color="text.secondary" sx={{ display: 'block' }}>
                                {formatConciseSubtitle(deposit.assetName, deposit.requestDescription, locale) ??
                                  localizeAutoRequestDescription(deposit.requestDescription, locale)}
                              </Typography>
                            )}
                          </Box>
                          <Typography variant="body2" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                            {money(deposit.amount, locale, deposit.currency)}
                          </Typography>
                        </Stack>
                        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                          <StatusChip
                            status="paid"
                            tone="info"
                            label={
                              deposit.depositRate != null
                                ? `${t('Contract deposit')} (${deposit.depositRate}%)`
                                : t('Contract deposit')
                            }
                          />
                          <Typography variant="caption" color="text.secondary">
                            {methodLabel} · {formatTime(deposit.confirmedAt)}
                          </Typography>
                        </Stack>
                        <Typography variant="caption" color="text.secondary" noWrap sx={{ fontFamily: 'monospace' }}>
                          {deposit.reference ?? '—'} · {receiptFileName}
                        </Typography>
                        <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap', pt: 0.25 }}>
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                            onClick={() =>
                              setReceiptPreview({
                                title: t('Contract deposit receipt'),
                                fileName: receiptFileName,
                                fetchBlob: () => contractApi.downloadDepositReceipt(deposit.requestId),
                              })
                            }
                            sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.75rem', borderRadius: '8px' }}
                          >
                            {t('View receipt')}
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<DownloadRoundedIcon fontSize="small" />}
                            onClick={() =>
                              void triggerDepositReceiptDownload(deposit.requestId, receiptFileName)
                            }
                            sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.75rem', borderRadius: '8px' }}
                          >
                            {t('Download')}
                          </Button>
                          <Button
                            size="small"
                            endIcon={<OpenInNewRoundedIcon fontSize="small" />}
                            onClick={() =>
                              navigate(`/client/contracts?requestId=${deposit.requestId}`)
                            }
                            sx={{ textTransform: 'none', fontWeight: 600, fontSize: '0.75rem', borderRadius: '8px' }}
                          >
                            {t('Open contract')}
                          </Button>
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
                      <TableCell>{t('Method & Reference')}</TableCell>
                      <TableCell align="right">{t('Amount')}</TableCell>
                      <TableCell align="right">{t('Actions')}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {paginatedCustomerDeposits.map((deposit) => {
                      const methodLabel = resolvePaymentMethodLabel(deposit.depositMethod, t);
                      const receiptFileName =
                        deposit.receiptFileName ??
                        `contract-deposit-receipt-${deposit.requestId.slice(0, 8)}.pdf`;
                      return (
                        <TableRow key={deposit.requestId} hover>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>
                            <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                              {formatShortDate(deposit.confirmedAt)}
                            </Typography>
                            {deposit.confirmedAt && (
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', whiteSpace: 'nowrap' }}>
                                {formatShortTimeOnly(deposit.confirmedAt)}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell sx={{ maxWidth: 150, overflow: 'hidden' }}>
                            <Typography variant="body2" noWrap title={deposit.assetName ?? undefined} sx={{ fontWeight: 600 }}>
                              {deposit.assetName ?? t('Asset')}
                            </Typography>
                            {deposit.requestDescription && (
                              <Typography variant="caption" noWrap color="text.secondary" sx={{ display: 'block' }}>
                                {formatConciseSubtitle(deposit.assetName, deposit.requestDescription, locale) ??
                                  localizeAutoRequestDescription(deposit.requestDescription, locale)}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell sx={{ maxWidth: 190, overflow: 'hidden' }}>
                            <Stack direction="row" spacing={0.75} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                              <Typography variant="body2" sx={{ fontWeight: 500, whiteSpace: 'nowrap' }}>
                                {methodLabel}
                              </Typography>
                              <StatusChip
                                status="paid"
                                tone="info"
                                label={
                                  deposit.depositRate != null
                                    ? `${t('Deposit')} (${deposit.depositRate}%)`
                                    : t('Deposit')
                                }
                              />
                            </Stack>
                            <Typography variant="caption" noWrap title={deposit.reference ?? receiptFileName} color="text.secondary" sx={{ fontFamily: 'monospace', display: 'block' }}>
                              {deposit.reference ?? receiptFileName}
                            </Typography>
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                            {money(deposit.amount, locale, deposit.currency)}
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            <Stack direction="row" spacing={0.25} sx={{ justifyContent: 'flex-end', alignItems: 'center' }}>
                              <Tooltip title={t('View receipt')}>
                                <IconButton
                                  size="small"
                                  aria-label={t('View receipt')}
                                  onClick={() =>
                                    setReceiptPreview({
                                      title: t('Contract deposit receipt'),
                                      fileName: receiptFileName,
                                      fetchBlob: () => contractApi.downloadDepositReceipt(deposit.requestId),
                                    })
                                  }
                                  sx={{ color: 'primary.main' }}
                                >
                                  <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title={t('Download')}>
                                <IconButton
                                  size="small"
                                  aria-label={t('Download')}
                                  onClick={() =>
                                    void triggerDepositReceiptDownload(deposit.requestId, receiptFileName)
                                  }
                                  sx={{ color: 'primary.main' }}
                                >
                                  <DownloadRoundedIcon sx={{ fontSize: 18 }} />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title={t('Open contract')}>
                                <IconButton
                                  size="small"
                                  aria-label={t('Open contract')}
                                  onClick={() =>
                                    navigate(`/client/contracts?requestId=${deposit.requestId}`)
                                  }
                                  sx={{ color: 'primary.main' }}
                                >
                                  <OpenInNewRoundedIcon sx={{ fontSize: 18 }} />
                                </IconButton>
                              </Tooltip>
                            </Stack>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
            <PaginationFooter
              page={safeDepositPage}
              pageSize={DEPOSIT_PAGE_SIZE}
              totalCount={filteredCustomerDeposits.length}
              onPageChange={setDepositPage}
              ariaLabel={t('Contract deposits pagination')}
            />
          </Paper>
        )}

        {!loading && !manager && Boolean(items?.length) && filteredCustomerDeposits.length > 0 && (
          <Typography variant="subtitle2" sx={{ fontWeight: 700, pt: 0.5 }}>
            {t('Flight settlements')}
          </Typography>
        )}

        {!loading &&
          (manager && !isPayoutView
            ? managerRevenueLedgerRows.length > 0
            : Boolean(items?.length)) && (
          <Stack spacing={0}>
            {manager && (
              <AdminTableToolbar
                searchValue={search}
                onSearchChange={(value) => {
                  setSearch(value);
                  resetPageParam();
                }}
                searchPlaceholder={
                  isPayoutView
                    ? t('Search inspector, asset, payout ref…')
                    : t('Search asset, customer, reference…')
                }
                searchLabel={isPayoutView ? t('Search payouts') : t('Search revenue')}
                visibleCount={
                  isPayoutView ? filteredManagerItems.length : filteredManagerRevenueRows.length
                }
                totalCount={
                  isPayoutView ? managerContent.length : managerRevenueLedgerRows.length
                }
                onClearAll={clearAllManagerControls}
                filters={
                  isPayoutView
                    ? [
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
                          ],
                          onChange: (value) => {
                            setPayoutFilter(value as PayoutFilter);
                            resetPageParam();
                          },
                          width: 195,
                        },
                        {
                          key: 'inspector',
                          label: t('Inspector'),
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
                      ]
                    : [
                        {
                          key: 'type',
                          label: t('Type'),
                          value: revenueTypeFilter,
                          options: [
                            {
                              value: 'ALL',
                              label:
                                revenueTypeCounts.all > 0
                                  ? `${t('All types')} (${revenueTypeCounts.all})`
                                  : t('All types'),
                            },
                            {
                              value: 'DEPOSIT',
                              label: `${t('Contract deposits (30%)')} (${revenueTypeCounts.deposit})`,
                            },
                            {
                              value: 'SETTLEMENT',
                              label: `${t('Remaining settlements')} (${revenueTypeCounts.settlement})`,
                            },
                          ],
                          onChange: (value) => {
                            setRevenueTypeFilter(value as RevenueTypeFilter);
                            resetPageParam();
                          },
                          width: 160,
                        },
                        {
                          key: 'status',
                          label: t('Status'),
                          value: revenueFilter,
                          options: [
                            { value: 'ALL', label: t('All statuses') },
                            { value: 'PAID_ONLY', label: t('Paid only') },
                            { value: 'REFUNDED', label: t('Refunded') },
                          ],
                          onChange: (value) => {
                            setRevenueFilter(value as RevenueFilter);
                            resetPageParam();
                          },
                          width: 118,
                        },
                        {
                          key: 'method',
                          label: t('Method'),
                          value: revenueMethodFilter,
                          options: revenueMethodOptions,
                          onChange: (value) => {
                            setRevenueMethodFilter(value);
                            resetPageParam();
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
                          onChange: (value) => setSortOrder(value as FinanceSort),
                          width: 134,
                        },
                      ]
                }
              />
            )}

            <Paper variant="outlined" sx={{ borderRadius: '12px', overflow: 'hidden', bgcolor: 'background.paper', boxShadow: 'none' }}>
            {manager && !isPayoutView ? (
              <>
                {filteredManagerRevenueRows.length === 0 ? (
                  <Box sx={{ p: 4 }}>
                    <EmptyState
                      title={t('No matching revenue records')}
                      description={t('Try adjusting your search or clearing the active filters.')}
                      action={
                        hasActiveFilter ? (
                          <Button
                            size="small"
                            variant="outlined"
                            onClick={clearAllManagerControls}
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
                          px: 1.25,
                          py: 1.25,
                        },
                        '&& .MuiTableHead-root .MuiTableCell-root': { whiteSpace: 'nowrap' },
                        '&& .MuiTableHead-root .MuiTableCell-root:first-of-type, && .MuiTableBody-root .MuiTableCell-root:first-of-type': {
                          pl: 2,
                        },
                        '&& .MuiTableHead-root .MuiTableCell-root:last-of-type, && .MuiTableBody-root .MuiTableCell-root:last-of-type': {
                          pr: 1.5,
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
                          <TableCell align="right" sx={{ whiteSpace: 'normal', minWidth: 115, lineHeight: 1.2 }}>{t('Platform commission')}</TableCell>
                          <TableCell align="right">{t('Actions')}</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {filteredManagerRevenueRows.map((row) => {
                          const customerAvatar = row.customerId
                            ? managerHistoryQuery.data?.customerAvatarUrls?.[row.customerId]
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
                            ? (row.deposit.receiptFileName ??
                              `contract-deposit-receipt-${row.requestId.slice(0, 8)}.pdf`)
                            : '';

                          return (
                            <TableRow
                              key={row.id}
                              hover
                              sx={{ cursor: 'pointer' }}
                              onClick={() =>
                                isDeposit
                                  ? setSelectedDeposit(row.deposit)
                                  : void openDetail(row.item)
                              }
                            >
                              <TableCell sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: 'text.secondary', fontSize: '0.8125rem' }}>
                                {formatShortDate(row.confirmedAt)}
                              </TableCell>
                              <TableCell sx={{ maxWidth: 185, overflow: 'hidden' }}>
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
                              <TableCell sx={{ maxWidth: 165, overflow: 'hidden' }}>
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
                              </TableCell>
                              <TableCell sx={{ maxWidth: 155, overflow: 'hidden' }}>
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
                                    <Tooltip title={t('View receipt')}>
                                      <IconButton
                                        size="small"
                                        aria-label={t('View receipt')}
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          setReceiptPreview({
                                            title: t('Contract deposit receipt'),
                                            fileName: receiptFileName,
                                            fetchBlob: () => contractApi.downloadDepositReceipt(row.requestId),
                                          });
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
                                          void triggerDepositReceiptDownload(row.requestId, receiptFileName);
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
                                        void openDetail(row.item);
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
              </>
            ) : manager ? (
              <>
                {filteredManagerItems.length === 0 ? (
                  <Box sx={{ p: 4 }}>
                    <EmptyState
                      title={t('No matching payout records')}
                      description={t('Try adjusting your search or clearing the active filters.')}
                      action={
                        hasActiveFilter ? (
                          <Button
                            size="small"
                            variant="outlined"
                            onClick={clearAllManagerControls}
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
                      size="medium"
                      sx={{
                        '& th, & td': { px: 1.5 },
                        '& th': { whiteSpace: 'nowrap' },
                      }}
                    >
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
                        {filteredManagerItems.map((item) => {
                          const chipMeta = resolvePayoutChipMeta(item.payoutStatus);
                          const isEligible = (item.payoutStatus ?? '').toUpperCase() === 'ELIGIBLE';
                          const subtitle = formatConciseSubtitle(item.assetName, item.requestDescription, locale);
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
                                  {item.payoutReference && (
                                    <Typography
                                      variant="caption"
                                      color="text.secondary"
                                      sx={{ fontFamily: 'monospace' }}
                                    >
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
              </>
            ) : (
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table
                  size="medium"
                  sx={{
                    '& th': { whiteSpace: 'nowrap' },
                  }}
                >
                  <TableHead><TableRow sx={{ bgcolor: 'background.default' }}>
                    <TableCell>{t('Date')}</TableCell>
                    <TableCell>{t('Inspection')}</TableCell>
                    {inspector && <TableCell>{t('Customer')}</TableCell>}
                    <TableCell align="right">{amountLabel}</TableCell>
                    <TableCell>{t('Method')}</TableCell>
                    <TableCell>{t('Status')}</TableCell>
                    <TableCell />
                  </TableRow></TableHead>
                  <TableBody>{(items as OccurrenceFinanceHistoryItem[]).map((item) => (
                    <TableRow key={item.occurrenceId} hover sx={{ cursor: 'pointer' }} onClick={() => void openDetail(item)}>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatTime(item.confirmedAt)}</TableCell>
                      <TableCell sx={{ maxWidth: 240, overflow: 'hidden' }}>
                        <Typography noWrap title={item.assetName ?? undefined} sx={{ fontWeight: 600 }}>{item.assetName ?? t('Asset')}</Typography>
                        <Typography variant="caption" noWrap color="text.secondary" sx={{ display: 'block' }}>
                          {item.requestDescription
                            ? localizeAutoRequestDescription(item.requestDescription, locale)
                            : `${t('Occurrence')} #${item.occurrenceIndex}`}
                        </Typography>
                      </TableCell>
                      {inspector && <TableCell sx={{ maxWidth: 180, overflow: 'hidden' }}><Typography variant="body2" noWrap>{item.counterpartyName ?? '—'}</Typography></TableCell>}
                      <TableCell align="right" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{money(item.amount, locale, item.currency)}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{item.paymentMethod ?? '—'}</TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}><Chip size="small" color="success" label={t(item.status)} /></TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}><Button size="small" sx={{ whiteSpace: 'nowrap' }}>{t('Details')}</Button></TableCell>
                    </TableRow>
                  ))}</TableBody>
                </Table>
              </TableContainer>
            )}
            <PaginationFooter
              page={page + 1}
              pageSize={pageSize}
              totalCount={
                manager && !isPayoutView
                  ? hasActiveFilter
                    ? filteredManagerRevenueRows.length
                    : total + contractDeposits.length
                  : total
              }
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
          </Stack>
        )}
          </>
        )}
      </Stack>

      <Dialog
        open={managerDialogOpen}
        onClose={closeDetail}
        fullWidth
        maxWidth="sm"
        slotProps={{
          paper: {
            sx: {
              borderRadius: '12px',
              bgcolor: 'background.paper',
            },
          },
        }}
      >
        <DialogTitle sx={{ pr: 6 }}>
          <Typography variant="subtitle1" component="span" sx={{ fontWeight: 700, display: 'block' }}>
            {t('Platform finance details')}
          </Typography>
          {selectedManagerItem && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25 }}>
              {selectedManagerItem.assetName ?? t('Asset')}
              {isPayoutView && selectedManagerItem.inspectorName
                ? ` · ${selectedManagerItem.inspectorName}`
                : !isPayoutView && selectedManagerItem.customerName
                  ? ` · ${selectedManagerItem.customerName}`
                  : ''}
            </Typography>
          )}
          <IconButton
            size="small"
            onClick={closeDetail}
            aria-label={t('Close')}
            sx={{ position: 'absolute', right: 12, top: 12 }}
          >
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {detailLoading && <Box sx={{ display: 'grid', placeItems: 'center', py: 5 }}><CircularProgress /></Box>}
          {detail && (
            <Stack spacing={2}>
              <FinanceLifecycleTimeline detail={detail} />
              <Box
                sx={{
                  p: 1.75,
                  borderRadius: '10px',
                  border: '1px solid',
                  borderColor: 'divider',
                  bgcolor: 'background.default',
                }}
              >
                {isPayoutView ? (
                  <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                        {t('Inspector net payout')}
                      </Typography>
                      <Typography variant="h5" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                        {money(detail.inspectorNetPayout, locale, detail.currency)}
                      </Typography>
                    </Box>
                    <StatusChip
                      status={resolvePayoutChipMeta(detailPayoutStatus).status}
                      label={resolvePayoutChipMeta(detailPayoutStatus).label}
                      tone={resolvePayoutChipMeta(detailPayoutStatus).tone}
                    />
                  </Stack>
                ) : (() => {
                  const detailDepositApplied =
                    detail.payment?.depositStatus === 'PAID' &&
                    detail.payment.depositAmount != null &&
                    detail.payment.depositAmount > 0;
                  const detailSettlementAmount =
                    detailDepositApplied && detail.payment.balanceAmount != null
                      ? detail.payment.balanceAmount
                      : (detail.paymentAmount ?? detail.totalPrice);
                  return (
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between' }}>
                      <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                          {detailDepositApplied ? t('Final balance settled') : t('Total collected')}
                        </Typography>
                        <Typography variant="h5" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                          {money(detailSettlementAmount, locale, detail.currency)}
                        </Typography>
                      </Box>
                      <Box sx={{ textAlign: { sm: 'right' } }}>
                        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                          {t('Platform commission')}
                        </Typography>
                        <Typography variant="h5" sx={{ fontWeight: 700, color: 'success.main', fontVariantNumeric: 'tabular-nums' }}>
                          {money(detail.commissionAmount, locale, detail.currency)}
                        </Typography>
                      </Box>
                    </Stack>
                  );
                })()}
              </Box>

              {isPayoutView && detail.payout?.heldForRefund && (
                <Alert severity="warning" sx={{ borderRadius: '8px' }}>
                  {t('Inspector payout is held while a customer refund is recorded and reconciled.')}
                </Alert>
              )}

              {detailCanSettlePayout && (
                <Box
                  sx={{
                    borderRadius: '10px',
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'background.default',
                    overflow: 'hidden',
                  }}
                >
                  <Box
                    sx={{
                      px: 2,
                      py: 1.5,
                      borderBottom: '1px solid',
                      borderColor: 'divider',
                      bgcolor: 'background.paper',
                    }}
                  >
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                      {t('Recipient bank account')}
                    </Typography>
                  </Box>

                  <Stack spacing={1.5} sx={{ p: 2 }}>
                    {detailHasCompleteBankDetails ? (
                      <Stack spacing={0.75}>
                        <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
                          <Typography variant="body2" color="text.secondary">{t('Bank name')}</Typography>
                          <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'right' }}>
                            {formatVietQrBankDisplay(detail.payout?.bankName)}
                          </Typography>
                        </Stack>
                        <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
                          <Typography variant="body2" color="text.secondary">{t('Bank account number')}</Typography>
                          <Typography variant="body2" sx={{ fontFamily: 'monospace', fontWeight: 650 }}>
                            {detail.payout?.bankAccountNumber}
                          </Typography>
                        </Stack>
                        <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
                          <Typography variant="body2" color="text.secondary">{t('Account holder name')}</Typography>
                          <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'right' }}>
                            {detail.payout?.bankAccountHolder}
                            {detail.payout?.bankBranch ? ` · ${detail.payout.bankBranch}` : ''}
                          </Typography>
                        </Stack>
                      </Stack>
                    ) : (
                      <Alert severity="warning" sx={{ borderRadius: '8px' }}>
                        {t('Inspector has not entered payout bank details yet.')}
                      </Alert>
                    )}

                    {payoutError && (
                      <Alert severity="error" onClose={() => setPayoutError(null)} sx={{ borderRadius: '8px' }}>
                        {payoutError}
                      </Alert>
                    )}

                    <Divider sx={{ borderStyle: 'dashed' }} />

                    <Stack
                      direction="row"
                      spacing={1.25}
                      sx={{ alignItems: 'center', justifyContent: 'flex-end' }}
                    >
                      <LoadingButton
                        size="small"
                        variant="outlined"
                        loading={payoutBusy}
                        disabled={!detailHasCompleteBankDetails}
                        onClick={() => void handleOpenSepayPayoutQr()}
                        sx={{
                          justifyContent: 'flex-start',
                          alignItems: 'center',
                          minHeight: 50,
                          textTransform: 'none',
                          fontWeight: 650,
                          whiteSpace: 'nowrap',
                          borderRadius: '10px',
                          boxShadow: 'none',
                          px: 1.75,
                          py: 0.75,
                          borderColor: 'divider',
                          bgcolor: 'background.paper',
                          color: 'text.primary',
                          '&:hover': {
                            borderColor: 'primary.main',
                            bgcolor: 'action.hover',
                          },
                        }}
                      >
                        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                          <SepayVietQrLogoMark />
                          <Typography variant="body2" sx={{ fontWeight: 650, color: 'inherit' }}>
                            {t('Pay Inspector via SePay (VietQR)')}
                          </Typography>
                        </Stack>
                      </LoadingButton>
                    </Stack>
                  </Stack>
                </Box>
              )}

              {isPayoutView ? (
                <Stack spacing={0.9}>
                  <Detail label={t('Inspector net payout')} value={money(detail.inspectorNetPayout, locale, detail.currency)} />
                  <Detail label={t('Payout status')} value={detail.payout?.status ?? detail.payoutStatus} />
                  <Detail label={t('Payout reference')} value={detail.payout?.reference ?? detail.payoutReference} />
                  <Detail label={t('Payout recorded')} value={formatTime(detail.payoutRecordedAt)} />
                  <Detail label={t('Customer payment')} value={detail.paymentStatus} />
                  <Detail label={t('Payment confirmed')} value={formatTime(detail.paymentConfirmedAt)} />
                </Stack>
              ) : (
                <Stack spacing={0.9}>
                  <Detail label={t('Status')} value={detail.paymentStatus} />
                  <Detail label={t('Payment method')} value={resolvePaymentMethodLabel(detail.payment?.method, t)} />
                  <Detail label={t('Payment confirmed')} value={formatTime(detail.paymentConfirmedAt)} />
                  <Detail label={t('Payment reference')} value={detail.payment?.reference} />
                  <Detail label={t('Contract value')} value={money(detail.totalPrice, locale, detail.currency)} />
                  {detail.payment?.depositStatus === 'PAID' &&
                    detail.payment.depositAmount != null &&
                    detail.payment.depositAmount > 0 && (
                      <>
                        <Detail
                          label={
                            detail.payment.depositRate != null
                              ? `${t('Deposit deducted')} (${detail.payment.depositRate}%)`
                              : t('Deposit deducted')
                          }
                          value={`-${money(detail.payment.depositAmount, locale, detail.currency)}`}
                        />
                        <Detail
                          label={t('Final balance settled')}
                          value={money(detail.payment.balanceAmount, locale, detail.currency)}
                        />
                      </>
                    )}
                  <Detail
                    label={detail.commissionRate != null ? `${t('Platform commission')} (${detail.commissionRate}%)` : t('Platform commission')}
                    value={money(detail.commissionAmount, locale, detail.currency)}
                  />
                  <Detail label={t('Inspector net payout')} value={money(detail.inspectorNetPayout, locale, detail.currency)} />
                  {((detail.refundStatus && detail.refundStatus !== 'NONE') || (detail.refundedAmount ?? 0) > 0) && (
                    <>
                      <Detail label={t('Refund status')} value={detail.refundStatus} />
                      <Detail label={t('Refunded amount')} value={money(detail.refundedAmount, locale, detail.currency)} />
                    </>
                  )}
                </Stack>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 1.75, justifyContent: 'space-between' }}>
          {detail ? (
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              startIcon={<OpenInNewRoundedIcon fontSize="small" />}
              onClick={() => navigate(`/${readOnlyAdmin ? 'admin' : 'manager'}/contracts?requestId=${detail.requestId}`)}
              sx={{
                borderRadius: '8px',
                borderColor: 'divider',
                color: 'text.secondary',
                textTransform: 'none',
                fontWeight: 600,
              }}
            >
              {t('Open service request')}
            </Button>
          ) : (
            <Box />
          )}
          <Button size="small" onClick={closeDetail} sx={{ textTransform: 'none', fontWeight: 600 }}>
            {t('Close')}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!manager && (detailLoading || detail !== null)} onClose={closeDetail} fullWidth maxWidth="sm">
        <DialogTitle>
          {inspector ? t('Payout details') : t('Payment details')}
        </DialogTitle>
        <DialogContent dividers>
          {detailLoading && <Box sx={{ display: 'grid', placeItems: 'center', py: 4 }}><CircularProgress /></Box>}
          {detail && <Stack spacing={2}>
            <FinanceLifecycleTimeline detail={detail} />
            <Box>
              <Typography variant="overline">{inspector ? t('Net received') : t('Amount paid')}</Typography>
              <Typography variant="h4" sx={{ fontWeight: 700 }}>
                {money(inspector ? detail.inspectorNetPayout : detail.paymentAmount, locale, detail.currency)}
              </Typography>
            </Box>
            <Divider />
            <Detail label={t('Status')} value={inspector ? detail.payoutStatus : detail.paymentStatus} />
            <Detail label={t('Payment method')} value={detail.payment?.method} />
            <Detail label={t('Payment confirmed')} value={formatTime(detail.paymentConfirmedAt)} />
            {inspector && <>
              {detail.totalPrice != null && (
                <Detail label={t('Contract value')} value={money(detail.totalPrice, locale, detail.currency)} />
              )}
              {detail.commissionAmount != null && (
                <Detail
                  label={detail.commissionRate != null ? `${t('Platform commission')} (${detail.commissionRate}%)` : t('Platform commission')}
                  value={money(detail.commissionAmount, locale, detail.currency)}
                />
              )}
              <Detail label={t('Payout reference')} value={detail.payoutReference} />
              <Detail label={t('Payout recorded')} value={formatTime(detail.payoutRecordedAt)} />
              {((detail.refundStatus && detail.refundStatus !== 'NONE') || (detail.refundedAmount ?? 0) > 0) && <>
                <Detail label={t('Refund status')} value={detail.refundStatus} />
                <Detail label={t('Refunded amount')} value={money(detail.refundedAmount, locale, detail.currency)} />
              </>}
            </>}
            {!inspector && <>
              {detail.totalPrice != null && (
                <Detail label={t('Contract value')} value={money(detail.totalPrice, locale, detail.currency)} />
              )}
              {((detail.refundStatus && detail.refundStatus !== 'NONE') || (detail.refundedAmount ?? 0) > 0) && <>
                <Detail label={t('Refund status')} value={detail.refundStatus} />
                <Detail label={t('Refunded amount')} value={money(detail.refundedAmount, locale, detail.currency)} />
              </>}
            </>}
            <Detail label={t('Occurrence')} value={`#${detail.occurrenceIndex}`} />
          </Stack>}
        </DialogContent>
        <DialogActions>
          {detail && (
            <Button
              startIcon={<OpenInNewRoundedIcon />}
              onClick={() => navigate(`${inspector ? '/operations' : '/client'}/contracts`)}
            >
              {t('Open service request')}
            </Button>
          )}
          <Button startIcon={<ArrowBackRoundedIcon />} onClick={closeDetail}>{t('Close')}</Button>
        </DialogActions>
      </Dialog>

      {inspector && (
        <Dialog
          open={bankDialogOpen}
          onClose={() => setBankDialogOpen(false)}
          maxWidth="sm"
          fullWidth
        >
          <DialogContent sx={{ pt: 3 }}>
            <InspectorPayoutBankCard compact onSaved={() => setBankDialogOpen(false)} />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setBankDialogOpen(false)}>{t('Close')}</Button>
          </DialogActions>
        </Dialog>
      )}

      <SepayPayoutQrDialog
        details={payoutQrDetails}
        amountVnd={
          detail && detail.inspectorNetPayout != null
            ? money(Math.round(detail.inspectorNetPayout), locale, detail.currency)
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
          manager && detail && payoutQrDetails
            ? async () => {
                try {
                  await contractApi.recordOccurrencePayout(
                    detail.requestId,
                    detail.occurrenceId,
                    { payoutReference: `SEPAY-MOCK-${payoutQrDetails.orderCode}` },
                  );
                  await refreshDetailPayoutStatus(detail.occurrenceId);
                } catch (err) {
                  setPayoutError(
                    extractContractErrorText(err, 'Could not settle payout.'),
                  );
                }
              }
            : undefined
        }
        onClose={() => setPayoutQrDetails(undefined)}
      />

      {receiptPreview && (
        <ReceiptPreviewDialog
          open
          title={receiptPreview.title}
          fileName={receiptPreview.fileName}
          fetchBlob={receiptPreview.fetchBlob}
          onClose={() => setReceiptPreview(null)}
        />
      )}

      <ContractDepositDetailDialog
        deposit={selectedDeposit}
        onClose={() => setSelectedDeposit(null)}
        onViewReceipt={(deposit, fileName) =>
          setReceiptPreview({
            title: t('Contract deposit receipt'),
            fileName,
            fetchBlob: () => contractApi.downloadDepositReceipt(deposit.requestId),
          })
        }
        onDownloadReceipt={(requestId, fileName) =>
          void triggerDepositReceiptDownload(requestId, fileName)
        }
        onOpenContract={(requestId) => navigate(`/${readOnlyAdmin ? 'admin' : 'manager'}/contracts?requestId=${requestId}`)}
      />
    </Box>
  );
}

function Detail({ label, value }: { label: string; value: string | number | null | undefined }) {
  return <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}><Typography color="text.secondary">{label}</Typography><Typography sx={{ textAlign: 'right', fontWeight: 500 }}>{value ?? '—'}</Typography></Stack>;
}
