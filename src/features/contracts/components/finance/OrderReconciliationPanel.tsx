import { comparePaymentTime, type PaymentOrderKey } from '../managerRevenueLedger';
import {RequestRefund} from './RefundReviews';
import type {Transfer} from './useCustomerBilling';
import { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody, Pagination,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { AdminTableToolbar } from '@/features/admin/components/AdminTableToolbar';
import { EmptyState } from '@/shared/ui/EmptyState';
import { StatusChip } from '@/shared/ui/StatusChip';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type {
  ContractDepositHistoryItem,
  ManagerFinanceHistoryItem,
  OccurrenceFinanceHistoryItem,
  ServiceRequest,
  ServiceRequestOccurrence,
} from '../../api/contractApi';
import { resolvePaymentMethodLabel } from '../managerRevenueLedger';
import {
  buildDepositReceiptFileName,
  formatConciseSubtitle,
  money,
} from './financeFormatters';

export type OrderReconciliationRole = 'CUSTOMER' | 'MANAGER' | 'ADMIN';
type OrderStatusFilter = 'ALL' | 'ACTION_REQUIRED' | 'IN_PROGRESS' | 'FULLY_PAID' | 'CANCELLED';

interface OrderOccurrenceRow {
  occurrenceId: string;
  occurrenceIndex: number;
  inspectionId: string | null;
  assetName: string | null;
  orderAmount: number;
  depositAllocated: number;
  settlementAmount: number;
  paymentStatus: string;
  paymentMethod: string | null;
  confirmedAt: string | null;
  reportAccepted: boolean;
  commissionAmount: number;
  inspectorNetPayout: number;
  refundedAmount: number;
  rawOccurrence?: ServiceRequestOccurrence | undefined;
}

export interface ConsolidatedOrderRecord {
  requestId: string;
  assetName: string | null;
  requestDescription: string | null;
  customerName: string | null;
  requestType: string;
  currency: string;
  contractTotal: number;
  depositRate: number | null;
  depositStatus: 'PAID' | 'PENDING' | 'WAIVED';
  depositAmount: number;
  depositMethod: string | null;
  depositReference: string | null;
  depositConfirmedAt: string | null;
  depositReceiptFileName: string | null;
  settledAmount: number;
  totalPaidToDate: number;
  remainingDue: number;
  commissionTotal: number;
  payoutTotal: number;
  refundedTotal: number;
  latestPayment: PaymentOrderKey;
  createdAt: string | null;
  statusCategory: Exclude<OrderStatusFilter, 'ALL'>;
  occurrences: OrderOccurrenceRow[];
  depositItem?: ContractDepositHistoryItem | undefined;
}

interface OrderReconciliationPanelProps {
  role: OrderReconciliationRole; reviewsEnabled?:boolean;transfers?:Transfer[];
  requests?: readonly ServiceRequest[] | undefined;
  deposits: readonly ContractDepositHistoryItem[];
  customerSettlements?: readonly OccurrenceFinanceHistoryItem[] | undefined;
  customerPending?: readonly OccurrenceFinanceHistoryItem[] | undefined;
  managerItems?: readonly ManagerFinanceHistoryItem[] | undefined;
  onOpenContract: (requestId: string) => void;
  onOpenInspection?: ((inspectionId: string, paid: boolean) => void) | undefined;
  onDownloadDepositReceipt: (requestId: string, fileName: string) => void;
  onDownloadOccurrenceBill: (inspectionId: string, paid: boolean) => void;
  onDownloadStatement?: ((requestId: string) => void) | undefined;
  onOpenDepositDialog?: ((deposit: ContractDepositHistoryItem) => void) | undefined;
}

function getAllocatedDeposit(
  occ: ServiceRequestOccurrence,
  fallbackRate: number | null,
): number {
  const total = occ.totalPrice ?? 0;
  return (
    occ.depositAllocatedAmount ??
    occ.payment?.depositAmount ??
    (fallbackRate != null && fallbackRate > 0 ? Math.round((total * fallbackRate) / 100) : 0)
  );
}

function getSettlementAmount(
  occ: ServiceRequestOccurrence,
  depositPaid: boolean,
  fallbackRate: number | null,
): number {
  if (occ.payment?.balanceAmount != null) {
    return occ.payment.balanceAmount;
  }
  const total = occ.totalPrice ?? 0;
  if (!depositPaid) return total;
  return Math.max(0, total - getAllocatedDeposit(occ, fallbackRate));
}

function resolveOrderStatusMeta(category: Exclude<OrderStatusFilter, 'ALL'>, locale: string) {
  if (category === 'CANCELLED') {
    return {status: 'cancelled', tone: 'error' as const, label: locale === 'vi' ? 'Đã hủy' : 'Cancelled'};
  }
  if (category === 'FULLY_PAID') {
    return {
      status: 'paid',
      tone: 'success' as const,
      label: locale === 'vi' ? 'Đã thanh toán' : 'Fully paid',
    };
  }
  if (category === 'ACTION_REQUIRED') {
    return {
      status: 'payment_due',
      tone: 'warning' as const,
      label: locale === 'vi' ? 'Chờ thanh toán' : 'Payment due',
    };
  }
  return {
    status: 'in_progress',
    tone: 'info' as const,
    label: locale === 'vi' ? 'Đang thực hiện' : 'In progress',
  };
}

function compareOrderTime(a: ConsolidatedOrderRecord, b: ConsolidatedOrderRecord, newest = true) {
  if (!a.latestPayment.confirmedAt && !b.latestPayment.confirmedAt) {
    return comparePaymentTime(
      { id: a.requestId, confirmedAt: a.createdAt, reference: null },
      { id: b.requestId, confirmedAt: b.createdAt, reference: null },
      newest,
    );
  }
  return comparePaymentTime(a.latestPayment, b.latestPayment, newest);
}

export function buildConsolidatedOrders({
  requests = [],
  deposits,
  customerSettlements = [],
  customerPending = [],
  managerItems = [],
}: {
  requests?: readonly ServiceRequest[] | undefined;
  deposits: readonly ContractDepositHistoryItem[];
  customerSettlements?: readonly OccurrenceFinanceHistoryItem[] | undefined;
  customerPending?: readonly OccurrenceFinanceHistoryItem[] | undefined;
  managerItems?: readonly ManagerFinanceHistoryItem[] | undefined;
}): ConsolidatedOrderRecord[] {
  const byRequestId = new Map<string, ConsolidatedOrderRecord>();
  const depositByRequest = new Map(deposits.map((d) => [d.requestId, d]));
  const latest = new Map<string, PaymentOrderKey>();
  function recordPayment(requestId: string, payment: PaymentOrderKey) {
    if (!payment.confirmedAt || !Number.isFinite(Date.parse(payment.confirmedAt))) return;
    const previous = latest.get(requestId);
    if (!previous || comparePaymentTime(payment, previous, true) < 0) latest.set(requestId, payment);
  }
  const latestFor = (id: string) => latest.get(id) ?? { id, confirmedAt: null, reference: null };
  for (const d of deposits) {
    recordPayment(d.requestId, { id: 'deposit-' + d.requestId, reference: d.reference, confirmedAt: d.confirmedAt });
  }
  for (const item of customerSettlements) {
    recordPayment(item.requestId, { id: 'settlement-' + item.occurrenceId, reference: item.reference, confirmedAt: item.confirmedAt });
  }

  const customerItemsByReq = new Map<string, OccurrenceFinanceHistoryItem[]>();
  for (const item of [...customerSettlements, ...customerPending]) {
    const existing = customerItemsByReq.get(item.requestId) ?? [];
    if (!existing.some((e) => e.occurrenceId === item.occurrenceId)) {
      existing.push(item);
    }
    customerItemsByReq.set(item.requestId, existing);
  }

  const managerItemsByReq = new Map<string, ManagerFinanceHistoryItem[]>();
  for (const item of managerItems) {
    recordPayment(item.requestId, { id: 'settlement-' + item.occurrenceId, reference: item.paymentReference, confirmedAt: item.paymentConfirmedAt });
    const existing = managerItemsByReq.get(item.requestId) ?? [];
    if (!existing.some((e) => e.occurrenceId === item.occurrenceId)) {
      existing.push(item);
    }
    managerItemsByReq.set(item.requestId, existing);
  }

  // 1. Seed from rich ServiceRequest records when available
  for (const req of requests) {
    const dep = depositByRequest.get(req.id);
    const activeOccurrences = (req.occurrences ?? []).filter((o) => (req.status!=='CANCELLED'&&o.status !== 'CANCELLED') || o.paymentStatus==='PAID');
    const hasCommercialTerms = Boolean(
      req.acceptedQuoteId ||
        req.contractFileName ||
        (req.depositAmount ?? 0) > 0 ||
        req.depositStatus === 'PAID' ||
        dep ||
        activeOccurrences.some((o) => (o.totalPrice ?? 0) > 0),
    );
    if (!hasCommercialTerms) continue;

    const depositRate = req.depositRate ?? dep?.depositRate ?? 30;
    const depositStatus: ConsolidatedOrderRecord['depositStatus'] =
      req.depositStatus === 'PAID' || dep
        ? 'PAID'
        : req.status==='CANCELLED'||depositRate === 0
          ? 'WAIVED'
          : 'PENDING';
    const depositPaid = depositStatus === 'PAID';
    const occTotalSum = activeOccurrences.reduce((sum, o) => sum + (o.totalPrice ?? 0), 0);
    const contractTotal =
      (occTotalSum > 0 ? occTotalSum : null) ??
      dep?.contractTotalAmount ??
      req.currentQuote?.cycleTotalVnd ??
      req.currentQuote?.pricePerOccurrenceVnd ??
      (req.depositAmount && depositRate > 0
        ? Math.round(req.depositAmount / (depositRate / 100))
        : 0);
    const depositAmount =
      dep?.amount ??
      req.depositAmount ??
      (depositRate > 0 && contractTotal > 0 ? Math.round((contractTotal * depositRate) / 100) : 0);

    const reqManagerItems = managerItemsByReq.get(req.id) ?? [];
    const managerByOccId = new Map(reqManagerItems.map((m) => [m.occurrenceId, m]));

    const occurrences: OrderOccurrenceRow[] = activeOccurrences.map((occ) => {
      const m = managerByOccId.get(occ.id);
      const orderAmount = occ.totalPrice ?? m?.totalContractValue ?? 0;
      const allocated = depositPaid ? getAllocatedDeposit(occ, depositRate) : 0;
      const settlementAmount = getSettlementAmount(occ, depositPaid, depositRate);
      return {
        occurrenceId: occ.id,
        occurrenceIndex: occ.occurrenceIndex,
        inspectionId: occ.inspectionId,
        assetName: occ.assetName ?? req.assetName ?? dep?.assetName ?? null,
        orderAmount,
        depositAllocated: allocated,
        settlementAmount,
        paymentStatus: (occ.paymentStatus ?? 'PENDING').toUpperCase(),
        paymentMethod: occ.paymentMethod ?? occ.payment?.method ?? m?.paymentMethod ?? null,
        confirmedAt: occ.paymentConfirmedAt ?? occ.payment?.confirmedAt ?? m?.paymentConfirmedAt ?? null,
        reportAccepted: Boolean(occ.reportAcceptedAt),
        commissionAmount: m?.netCommissionAmount ?? occ.commissionAmount ?? 0,
        inspectorNetPayout: m?.inspectorNetPayout ?? occ.inspectorNetPayout ?? 0,
        refundedAmount: m?.refundedAmount ?? occ.refundedAmount ?? 0,
        rawOccurrence: occ,
      };
    });

    const settledAmount = occurrences
      .filter((o) => o.paymentStatus === 'PAID')
      .reduce((sum, o) => sum + o.settlementAmount, 0);
    const effectiveDepositPaid = depositPaid ? depositAmount : 0;
    const totalPaidToDate = effectiveDepositPaid + settledAmount;
    const remainingDue = req.status==="CANCELLED"?0:Math.max(0, contractTotal - totalPaidToDate);

    const hasDueOccurrence = occurrences.some(
      (o) => o.paymentStatus === 'PAYMENT_DUE' || o.paymentStatus === 'OVERDUE',
    );
    const needsDeposit = Boolean(req.depositStatus==='PENDING' && depositStatus === 'PENDING' && depositAmount>0);
    const allPaid =
      occurrences.length > 0
        ? occurrences.every((o) => o.paymentStatus === 'PAID') && depositStatus !== 'PENDING'
        : depositStatus === 'PAID' && remainingDue === 0;

    const statusCategory: ConsolidatedOrderRecord['statusCategory'] =
      req.status === 'CANCELLED' ? 'CANCELLED' : hasDueOccurrence || needsDeposit
        ? 'ACTION_REQUIRED'
        : allPaid
          ? 'FULLY_PAID'
          : 'IN_PROGRESS';

    // Requests can contain payments beyond the current finance history page.
    if (depositPaid && !dep?.confirmedAt) {
      recordPayment(req.id, { id: 'deposit-' + req.id, confirmedAt: req.depositConfirmedAt ?? null, reference: req.depositReference ?? null });
    }
    for (const o of activeOccurrences) {
      if (managerByOccId.get(o.id)?.paymentConfirmedAt || customerItemsByReq.get(req.id)?.some(c => c.occurrenceId === o.id && c.confirmedAt)) continue;
      recordPayment(req.id, {
        id: 'settlement-' + o.id,
        confirmedAt: o.paymentConfirmedAt ?? o.payment?.confirmedAt ?? null,
        reference: o.paymentReference ?? o.payment?.reference ?? null,
      });
    }

    const depositItemForOrder: ContractDepositHistoryItem | undefined =
      dep ??
      (depositPaid
        ? {
            requestId: req.id,
            requestDescription: req.description,
            assetId: req.assetId,
            assetName: req.assetName ?? null,
            customerId: req.ownerCustomerId,
            customerName: req.ownerCustomerName ?? null,
            currency: 'VND',
            contractTotalAmount: contractTotal,
            occurrenceCount: activeOccurrences.length || 1,
            depositRate,
            amount: depositAmount,
            depositMethod: req.depositMethod ?? null,
            reference: req.depositReference ?? null,
            receiptFileName: req.depositReceiptFileName ?? null,
            confirmedAt: req.depositConfirmedAt ?? null,
          }
        : undefined);

    byRequestId.set(req.id, {
      requestId: req.id,
      assetName: dep?.assetName ?? req.assetName ?? null,
      requestDescription: req.description ?? dep?.requestDescription ?? null,
      customerName: dep?.customerName ?? req.ownerCustomerName ?? null,
      requestType: req.requestType,
      currency: dep?.currency ?? 'VND',
      contractTotal: req.status === 'CANCELLED' ? totalPaidToDate : contractTotal,
      depositRate,
      depositStatus,
      depositAmount,
      depositMethod: dep?.depositMethod ?? req.depositMethod ?? null,
      depositReference: dep?.reference ?? req.depositReference ?? null,
      depositConfirmedAt: dep?.confirmedAt ?? req.depositConfirmedAt ?? null,
      depositReceiptFileName: dep?.receiptFileName ?? req.depositReceiptFileName ?? null,
      settledAmount,
      totalPaidToDate,
      remainingDue,
      commissionTotal: occurrences.reduce((sum, o) => sum + o.commissionAmount, 0),
      payoutTotal: occurrences.reduce((sum, o) => sum + o.inspectorNetPayout, 0),
      refundedTotal: occurrences.reduce((sum, o) => sum + o.refundedAmount, dep?.standaloneRefundedAmount ?? 0),
      latestPayment: latestFor(req.id),
      createdAt: req.createdAt ?? null,
      statusCategory,
      occurrences,
      depositItem: depositItemForOrder,
    });
  }

  // 2. Backfill any orders known only through finance-history payloads (when listRequests isn't fetched or partial)
  const remainingReqIds = new Set<string>([
    ...depositByRequest.keys(),
    ...customerItemsByReq.keys(),
    ...managerItemsByReq.keys(),
  ]);

  for (const requestId of remainingReqIds) {
    if (byRequestId.has(requestId)) continue;
    const dep = depositByRequest.get(requestId);
    const cItems = customerItemsByReq.get(requestId) ?? [];
    const mItems = managerItemsByReq.get(requestId) ?? [];

    const occurrences: OrderOccurrenceRow[] =
      mItems.length > 0
        ? mItems.map((m) => {
            const total = m.totalContractValue ?? m.customerPaidAmount ?? 0;
            const allocated = m.depositAllocatedAmount ?? 0;
            const settled = m.settlementPaidAmount ?? Math.max(0, total - allocated);
            return {
              occurrenceId: m.occurrenceId,
              occurrenceIndex: m.occurrenceIndex,
              inspectionId: null,
              assetName: m.assetName,
              orderAmount: total,
              depositAllocated: allocated,
              settlementAmount: settled,
              paymentStatus: (m.paymentStatus ?? 'PAID').toUpperCase(),
              paymentMethod: m.paymentMethod,
              confirmedAt: m.paymentConfirmedAt,
              reportAccepted: true,
              commissionAmount: m.netCommissionAmount ?? m.commissionAmount ?? 0,
              inspectorNetPayout: m.inspectorNetPayout ?? 0,
              refundedAmount: m.refundedAmount ?? 0,
            };
          })
        : cItems.map((c) => ({
            occurrenceId: c.occurrenceId,
            occurrenceIndex: c.occurrenceIndex,
            inspectionId: null,
            assetName: c.assetName,
            orderAmount: c.amount ?? 0,
            depositAllocated: 0,
            settlementAmount: c.amount ?? 0,
            paymentStatus: (c.status ?? 'PAID').toUpperCase(),
            paymentMethod: c.paymentMethod,
            confirmedAt: c.confirmedAt,
            reportAccepted: true,
            commissionAmount: 0,
            inspectorNetPayout: 0,
            refundedAmount: 0,
          }));

    const depositAmount = dep?.amount ?? 0;
    const depositRate = dep?.depositRate ?? null;
    const contractTotal =
      dep?.contractTotalAmount ??
      (occurrences.length > 0
        ? occurrences.reduce((sum, o) => sum + o.orderAmount, 0)
        : depositRate && depositRate > 0
          ? Math.round(depositAmount / (depositRate / 100))
          : depositAmount);
    const settledAmount = occurrences
      .filter((o) => o.paymentStatus === 'PAID')
      .reduce((sum, o) => sum + o.settlementAmount, 0);
    const totalPaidToDate = depositAmount + settledAmount;
    const remainingDue = Math.max(0, contractTotal - totalPaidToDate);

    const hasDue = occurrences.some(
      (o) => o.paymentStatus === 'PAYMENT_DUE' || o.paymentStatus === 'OVERDUE',
    );
    const allPaid =
      occurrences.length > 0
        ? occurrences.every((o) => o.paymentStatus === 'PAID') && remainingDue === 0
        : Boolean(dep && remainingDue === 0);

    byRequestId.set(requestId, {
      requestId,
      assetName: dep?.assetName ?? mItems[0]?.assetName ?? cItems[0]?.assetName ?? null,
      requestDescription:
        dep?.requestDescription ?? mItems[0]?.requestDescription ?? cItems[0]?.requestDescription ?? null,
      customerName: dep?.customerName ?? mItems[0]?.customerName ?? null,
      requestType:
        (dep?.occurrenceCount ?? occurrences.length) > 1 ? 'RECURRING' : 'ONE_TIME',
      currency: dep?.currency ?? mItems[0]?.currency ?? cItems[0]?.currency ?? 'VND',
      contractTotal,
      depositRate,
      depositStatus: dep ? 'PAID' : 'WAIVED',
      depositAmount,
      depositMethod: dep?.depositMethod ?? null,
      depositReference: dep?.reference ?? null,
      depositConfirmedAt: dep?.confirmedAt ?? null,
      depositReceiptFileName: dep?.receiptFileName ?? null,
      settledAmount,
      totalPaidToDate,
      remainingDue,
      commissionTotal: occurrences.reduce((sum, o) => sum + o.commissionAmount, 0),
      payoutTotal: occurrences.reduce((sum, o) => sum + o.inspectorNetPayout, 0),
      refundedTotal: occurrences.reduce((sum, o) => sum + o.refundedAmount, dep?.standaloneRefundedAmount ?? 0),
      latestPayment: latestFor(requestId),
      createdAt: null,
      statusCategory: hasDue ? 'ACTION_REQUIRED' : allPaid ? 'FULLY_PAID' : 'IN_PROGRESS',
      occurrences,
      depositItem: dep,
    });
  }

  return Array.from(byRequestId.values()).sort(compareOrderTime);
}

export function OrderReconciliationPanel({
  role,reviewsEnabled,transfers,
  requests,
  deposits,
  customerSettlements,
  customerPending,
  managerItems,
  onOpenContract,
  onOpenInspection,
  onDownloadDepositReceipt,
  onDownloadOccurrenceBill,
  onDownloadStatement,
}: OrderReconciliationPanelProps) {
  const { locale, t, formatDateTime } = useLocale();
  const [sort,setSort]=useState('NEW');
  const [page,go]=useState(1);const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>('ALL');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const orders = useMemo(
    () =>
      buildConsolidatedOrders({
        requests,
        deposits,
        customerSettlements,
        customerPending,
        managerItems,
      }),
    [customerPending, customerSettlements, deposits, managerItems, requests],
  );

  const selectedOrder = useMemo(
    () => orders.find((order) => order.requestId === selectedOrderId) ?? null,
    [orders, selectedOrderId],
  );

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'ALL' && order.statusCategory !== statusFilter) return false;
      if (!query) return true;
      return (
        (order.assetName ?? '').toLowerCase().includes(query) ||
        (order.requestDescription ?? '').toLowerCase().includes(query) ||
        (order.customerName ?? '').toLowerCase().includes(query) ||
        order.occurrences.some(o=>o.rawOccurrence?.paymentReference?.toLowerCase().includes(query)) || transfers?.some(t=>t.requestId===order.requestId&&(t.reference?.toLowerCase().includes(query)||t.id.toLowerCase().includes(query))) || (order.depositReference ?? '').toLowerCase().includes(query) ||
        order.requestId.toLowerCase().includes(query)
      );
    }).sort((a,b)=>{
      if (sort === 'VALUE') return Math.abs(b.contractTotal) - Math.abs(a.contractTotal) || compareOrderTime(a, b);
      return compareOrderTime(a, b, sort !== 'OLD');
    });
  }, [orders, search, statusFilter,transfers,sort]);

  const currentPage=Math.min(page,Math.max(1,Math.ceil(filteredOrders.length/10)));
  const showCustomerColumn = role !== 'CUSTOMER';

  return (
    <Stack spacing={1.5}>
      <AdminTableToolbar
        searchValue={search}
        onSearchChange={value=>{go(1);setSearch(value)}}
        searchPlaceholder={
          showCustomerColumn
            ? t('Search asset, customer, reference…')
            : t('Asset, contract, ref…')
        }
        searchLabel={locale === 'vi' ? 'Tìm đơn hàng' : 'Search orders'}
        visibleCount={filteredOrders.length}
        totalCount={orders.length}
        onClearAll={() => {
          go(1);setSearch('');setSort('NEW');
          setStatusFilter('ALL');
        }}
        filters={[
          {
            key: 'order-status',
            label: t('Status'),
            value: statusFilter,
            options: [
              { value: 'ALL', label: t('All statuses') },
              { value: 'CANCELLED', label: locale === 'vi' ? 'Đã hủy' : 'Cancelled' },
              {
                value: 'ACTION_REQUIRED',
                label: locale === 'vi' ? 'Chờ thanh toán' : 'Payment due',
              },
              {
                value: 'IN_PROGRESS',
                label: locale === 'vi' ? 'Đang thực hiện' : 'In progress',
              },
              {
                value: 'FULLY_PAID',
                label: locale === 'vi' ? 'Đã thanh toán' : 'Fully paid',
              },
            ],
            onChange: (value) => {go(1);setStatusFilter(value as OrderStatusFilter)},
            width: 175,
          },
          {key:'order-sort',label:'Sắp xếp',value:sort,allValue:'NEW',options:[
            {value:'NEW',label:'Mới nhất'},{value:'OLD',label:'Cũ nhất'},{value:'VALUE',label:'Số tiền cao nhất'}
          ],onChange:value=>{go(1);setSort(value)},width:170},
        ]}
      />

      {filteredOrders.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 4, borderRadius: '12px', boxShadow: 'none' }}>
          <EmptyState
            title={locale === 'vi' ? 'Chưa có đơn hàng phù hợp' : 'No matching orders'}
            description={
              orders.length > 0
                ? t('Try adjusting your search or clearing the active filters.')
                : ''
            }
          />
        </Paper>
      ) : (
        <Paper
          variant="outlined"
          sx={{ borderRadius: '12px', overflow: 'hidden', bgcolor: 'background.paper', boxShadow: 'none' }}
        >
          <TableContainer sx={{ containerType: 'inline-size' }}>
            <Table
              size="small"
              sx={{
                '@container (max-width: 1240px)': {
                  '& .MuiTableRow-root > th.MuiTableCell-head': { px: 1, whiteSpace: 'normal' },
                  '& .MuiTableRow-root > td.MuiTableCell-body': { px: 1 },
                  '& td:first-of-type': { maxWidth: '18cqi' },
                  '& td[data-customer]': { maxWidth: '13cqi' },
                },
                '@container (max-width: 980px)': {
                  '&, & tbody': { display: 'block' },
                  '& thead': { display: 'none' },
                  '& tbody tr': {
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 145px), 1fr))',
                    p: 1,
                    borderBottom: 1,
                    borderColor: 'divider',
                  },
                  '& .MuiTableRow-root > td.MuiTableCell-body': { border: 0, py: 0.5, textAlign: 'left' },
                  '& td:first-of-type, & td[data-customer], & td:last-of-type': {
                    gridColumn: '1 / -1', maxWidth: 'none',
                  },
                  '& td[data-label]::before': {
                    content: 'attr(data-label)', display: 'block', color: 'text.secondary', typography: 'caption',
                  },
                },
              }}
            >
              <TableHead>
                <TableRow sx={{ bgcolor: 'background.default' }}>
                  <TableCell>{t('Asset / Contract')}</TableCell>
                  {showCustomerColumn && <TableCell>{t('Customer')}</TableCell>}
                  <TableCell>{t('Status')}</TableCell>
                  <TableCell align="right">{t('Contract value')}</TableCell>
                  <TableCell align="right">{t('Deposit')}</TableCell>
                  <TableCell align="right">{t('Total paid')}</TableCell>
                  <TableCell align="right">{locale === 'vi' ? 'Còn lại theo hợp đồng' : t('Remaining')}</TableCell>
                  <TableCell align="right">{t('Actions')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredOrders.slice((currentPage-1)*10,currentPage*10).map((order) => {
const returned=transfers?.filter(t=>t.requestId===order.requestId).reduce((s,t)=>s+t.amount,0)??order.refundedTotal;
                  const chipMeta = resolveOrderStatusMeta(order.statusCategory, locale);
                  const subtitle = formatConciseSubtitle(
                    order.assetName,
                    order.requestDescription,
                    locale,
                  );

                  return (
                    <TableRow
                      key={order.requestId}
                      hover
                      sx={{ cursor: 'pointer' }}
                      onClick={() => setSelectedOrderId(order.requestId)}
                    >
                      <TableCell sx={{ maxWidth: 260, overflow: 'hidden' }}>
                        <Typography variant="body2" noWrap title={order.assetName ?? undefined} sx={{ fontWeight: 650 }}>
                          {order.assetName ?? t('Asset')}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                          {subtitle ??
                            (order.occurrences.length > 1
                              ? `${order.occurrences.length} ${t('occurrences')}`
                              : t('One-time'))}
                        </Typography>
                      </TableCell>
                      {showCustomerColumn && (
                        <TableCell data-customer="" sx={{ maxWidth: 160, overflow: 'hidden' }}>
                          <Typography variant="body2" noWrap title={order.customerName ?? undefined}>
                            {order.customerName ?? '—'}
                          </Typography>
                        </TableCell>
                      )}
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <StatusChip
                          status={chipMeta.status}
                          tone={chipMeta.tone}
                          label={chipMeta.label}
                        />
                      </TableCell>
                      <TableCell data-label={t('Contract value')} align="right" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        {money(order.contractTotal, locale, order.currency)}
                      </TableCell>
                      <TableCell data-label={t('Deposit')} align="right" sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {order.depositStatus === 'PAID'
                            ? money(order.depositAmount, locale, order.currency)
                            : '—'}
                        </Typography>
                        {order.depositStatus === 'PENDING' && order.depositAmount > 0 && (
                          <Typography variant="caption" color="warning.main" sx={{ display: 'block' }}>
                            {locale === 'vi' ? 'Chờ đặt cọc' : 'Due'}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell data-label={t('Total paid')} align="right" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: 'success.main' }}>
                        {money(order.totalPaidToDate, locale, order.currency)}
{returned>0&&<Typography variant="caption" sx={{display:"block"}}>{returned===order.totalPaidToDate?'Đã hoàn tiền':'Đã hoàn tiền một phần'} · {money(returned,locale,order.currency)}</Typography>}
                      </TableCell>
                      <TableCell data-label={locale === 'vi' ? 'Còn lại theo hợp đồng' : t('Remaining')} align="right" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: order.remainingDue > 0 ? 'warning.main' : 'text.secondary' }}>
                        {money(order.remainingDue, locale, order.currency)}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Stack
                          direction="row"
                          spacing={0.5}
                          sx={{ justifyContent: 'flex-end', alignItems: 'center' }}
                        >
                          <Tooltip
                            title={
                              locale === 'vi'
                                ? 'Xem chi tiết đơn hàng'
                                : 'View order details'
                            }
                          >
                            <IconButton
                              size="small"
                              aria-label={
                                locale === 'vi'
                                  ? 'Xem chi tiết đơn hàng'
                                  : 'View order details'
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedOrderId(order.requestId);
                              }}
                              sx={{ color: 'text.secondary' }}
                            >
                              <VisibilityOutlinedIcon sx={{ fontSize: 18 }} />
                            </IconButton>
                          </Tooltip>
                          {onDownloadStatement && (
                            <Tooltip
                              title={
                                locale === 'vi'
                                  ? 'Tải bảng kê hợp đồng (PDF)'
                                  : 'Download statement (PDF)'
                              }
                            >
                              <IconButton
                                size="small"
                                aria-label={
                                  locale === 'vi'
                                    ? 'Tải bảng kê hợp đồng (PDF)'
                                    : 'Download statement (PDF)'
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDownloadStatement(order.requestId);
                                }}
                                sx={{ color: 'primary.main' }}
                              >
                                <DownloadRoundedIcon sx={{ fontSize: 18 }} />
                              </IconButton>
                            </Tooltip>
                          )}
                          <Tooltip title={t('Open contract')}>
                            <IconButton
                              size="small"
                              aria-label={t('Open contract')}
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenContract(order.requestId);
                              }}
                              sx={{ color: 'text.secondary' }}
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
{filteredOrders.length>10&&<Pagination sx={{p:1}} count={Math.ceil(filteredOrders.length/10)} page={currentPage} onChange={(_,n)=>go(n)}/>}
</Paper>
      )}

      <Dialog
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrderId(null)}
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
        {selectedOrder && (() => {
          const refunded = transfers?.filter(t => t.requestId === selectedOrder.requestId)
            .reduce((sum, t) => sum + t.amount, 0) ?? selectedOrder.refundedTotal;
          const chipMeta = resolveOrderStatusMeta(selectedOrder.statusCategory, locale);
          const depositFileName = buildDepositReceiptFileName(
            selectedOrder.requestId,
            selectedOrder.depositReceiptFileName,
          );

          return (
            <>
              <DialogTitle sx={{ pr: 6, pb: 1.5 }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography variant="subtitle1" component="span" sx={{ fontWeight: 700 }}>
                    {selectedOrder.assetName ?? t('Asset')}
                  </Typography>
                  <StatusChip
                    status={chipMeta.status}
                    tone={chipMeta.tone}
                    label={chipMeta.label}
                  />
                </Stack>
                {(showCustomerColumn ? selectedOrder.customerName : formatConciseSubtitle(selectedOrder.assetName, selectedOrder.requestDescription, locale)) && (
                  <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', mt: 0.25 }}>
                    {showCustomerColumn
                      ? selectedOrder.customerName
                      : formatConciseSubtitle(
                          selectedOrder.assetName,
                          selectedOrder.requestDescription,
                          locale,
                        )}
                  </Typography>
                )}
                <IconButton
                  size="small"
                  onClick={() => setSelectedOrderId(null)}
                  aria-label={t('Close')}
                  sx={{ position: 'absolute', right: 12, top: 12 }}
                >
                  <CloseRoundedIcon fontSize="small" />
                </IconButton>
              </DialogTitle>

              <DialogContent dividers sx={{ py: 2 }}>
                <Stack spacing={1.5}>
                  {/* Vertical top-to-bottom pricing waterfall */}
                  <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 2 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {t('Contract total (100%)')}
                      {selectedOrder.occurrences.length > 1
                        ? ` · ${selectedOrder.occurrences.length} ${t('occurrences')}`
                        : ''}
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                      {money(selectedOrder.contractTotal, locale, selectedOrder.currency)}
                    </Typography>
                  </Stack>

                  {/* Deposit step */}
                  <Stack
                    direction="row"
                    sx={{
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 2,
                      pt: 1.25,
                      borderTop: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {selectedOrder.depositRate != null
                            ? `${t('Upfront deposit')} (${selectedOrder.depositRate}%)`
                            : t('Upfront deposit')}
                        </Typography>
                        <StatusChip
                          status={selectedOrder.depositStatus === 'PAID' ? 'paid' : 'pending'}
                          tone={selectedOrder.depositStatus === 'PAID' ? 'success' : 'warning'}
                          label={
                            selectedOrder.depositStatus === 'PAID'
                              ? t('Paid')
                              : selectedOrder.depositStatus === 'WAIVED'
                                ? t('Waived (0%)')
                                : locale === 'vi' ? 'Chờ đặt cọc' : t('Pending')
                          }
                        />
                      </Stack>
                      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 0.35 }}>
                        <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                          {selectedOrder.depositStatus === 'PAID'
                            ? `${resolvePaymentMethodLabel(selectedOrder.depositMethod, t)}${selectedOrder.depositConfirmedAt ? ` · ${formatDateTime(selectedOrder.depositConfirmedAt)}` : ''}`
                            : selectedOrder.depositStatus === 'WAIVED'
                              ? locale === 'vi'
                                ? 'Không cần đặt cọc'
                                : 'No deposit required'
                              : locale === 'vi'
                                ? 'Chờ đặt cọc'
                                : 'Awaiting deposit'}
                        </Typography>
                        {selectedOrder.depositStatus === 'PAID' ? (
                          <Button
                            size="small"
                            variant="text"
                            startIcon={<DownloadRoundedIcon sx={{ fontSize: 14 }} />}
                            onClick={() =>
                              onDownloadDepositReceipt(selectedOrder.requestId, depositFileName)
                            }
                            sx={{
                              minWidth: 0,
                              px: 0.5,
                              py: 0,
                              textTransform: 'none',
                              fontWeight: 600,
                              fontSize: '0.75rem',
                            }}
                          >
                            {locale === 'vi' ? 'Biên lai' : 'Receipt'}
                          </Button>
                        ) : role === 'CUSTOMER' && selectedOrder.depositStatus === 'PENDING' ? (
                          <Button
                            size="small"
                            variant="contained"
                            color="warning"
                            onClick={() => onOpenContract(selectedOrder.requestId)}
                            sx={{ borderRadius: '6px', py: 0.25, px: 1, textTransform: 'none', fontWeight: 600, fontSize: '0.75rem', boxShadow: 'none' }}
                          >
                            {requests?.find(req => req.id === selectedOrder.requestId)?.contractFileName ? t('Pay now') : t('View details')}
                          </Button>
                        ) : null}
                      </Stack>
                    </Box>
                    <Typography
                      variant="body1"
                      sx={{
                        fontWeight: 700,
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                        color: selectedOrder.depositStatus === 'PAID' ? 'success.main' : 'text.primary',
                      }}
                    >
                      {money(selectedOrder.depositAmount, locale, selectedOrder.currency)}
                    </Typography>
                  </Stack>

                  {/* Per-flight settlement steps */}
                  {selectedOrder.occurrences.map((occ) => {
                    const occPaid = occ.paymentStatus === 'PAID';
                    const occDue =
                      occ.paymentStatus === 'PAYMENT_DUE' || occ.paymentStatus === 'OVERDUE';
                    const canDownloadInvoice = Boolean(
                      occ.inspectionId && (occPaid || occ.reportAccepted),
                    );
                    const isMultiBuildingDiffAsset = Boolean(
                      occ.assetName && selectedOrder.assetName && occ.assetName !== selectedOrder.assetName,
                    );
                    const isRecurringOrMulti = selectedOrder.occurrences.length > 1;
                    const flightLabel =
                      !isRecurringOrMulti && selectedOrder.requestType === 'ONE_TIME'
                        ? t('Inspection flight')
                        : `${t('Flight')} #${occ.occurrenceIndex}`;
                    const metaParts = [
                      ...(isRecurringOrMulti
                        ? [
                            `${money(occ.orderAmount, locale, selectedOrder.currency)}${occ.depositAllocated > 0 ? ` − ${money(occ.depositAllocated, locale, selectedOrder.currency)}` : ''}`,
                          ]
                        : []),
                      ...(occ.confirmedAt
                        ? [formatDateTime(occ.confirmedAt)]
                        : []),
                    ];

                    return (
                      <Stack
                        key={occ.occurrenceId}
                        direction="row"
                        sx={{
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: 2,
                          pt: 1.25,
                          borderTop: '1px solid',
                          borderColor: 'divider',
                        }}
                      >
                        <Box sx={{ minWidth: 0 }}>
                          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                              {flightLabel}
                              {isMultiBuildingDiffAsset ? ` · ${occ.assetName}` : ''}
                            </Typography>
                            <StatusChip
                              status={occPaid ? 'paid' : occDue ? 'payment_due' : 'pending'}
                              tone={occPaid ? 'success' : occDue ? 'warning' : 'default'}
                              label={occPaid ? t('Paid') : occDue ? t('Payment Due') : locale === 'vi' ? 'Chưa cần thanh toán' : t('Pending')}
                            />
                          </Stack>
                          {(metaParts.length > 0 || canDownloadInvoice || (occ.inspectionId && onOpenInspection)) && (
                            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 0.35 }}>
                              {metaParts.length > 0 && (
                                <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                                  {metaParts.join(' · ')}
                                </Typography>
                              )}
                              {canDownloadInvoice && occ.inspectionId && (
                                <Button
                                  size="small"
                                  variant="text"
                                  startIcon={<DownloadRoundedIcon sx={{ fontSize: 14 }} />}
                                  onClick={() => onDownloadOccurrenceBill(occ.inspectionId!, occPaid)}
                                  sx={{ minWidth: 0, px: 0.5, py: 0, textTransform: 'none', fontWeight: 600, fontSize: '0.75rem' }}
                                >
                                  {occPaid ? t('Payment receipt') : t('Payment notice')}
                                </Button>
                              )}
                              {occ.inspectionId && onOpenInspection && (
                                <Button
                                  size="small"
                                  variant={occDue && role === 'CUSTOMER' ? 'contained' : 'text'}
                                  color={occDue && role === 'CUSTOMER' ? 'warning' : 'primary'}
                                  endIcon={<OpenInNewRoundedIcon sx={{ fontSize: 14 }} />}
                                  onClick={() => onOpenInspection(occ.inspectionId!, occPaid)}
                                  sx={{
                                    minWidth: 0,
                                    px: occDue && role === 'CUSTOMER' ? 1 : 0.25,
                                    py: occDue && role === 'CUSTOMER' ? 0.25 : 0,
                                    borderRadius: '6px',
                                    textTransform: 'none',
                                    fontWeight: 600,
                                    fontSize: '0.75rem',
                                    boxShadow: 'none',
                                  }}
                                >
                                  {occDue && role === 'CUSTOMER' ? t('Pay now') : t('Open inspection')}
                                </Button>
                              )}
                            </Stack>
                          )}
                        </Box>
                        <Typography
                          variant="body1"
                          sx={{
                            fontWeight: 700,
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                            color: occPaid
                              ? 'success.main'
                              : occDue
                                ? 'warning.main'
                                : 'text.primary',
                          }}
                        >
                          {money(occ.settlementAmount, locale, selectedOrder.currency)}
                        </Typography>
                      </Stack>
                    );
                  })}

                  <Divider />

                  {/* Bottom vertical reconciliation summary */}
                  <Stack spacing={0.75}>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
                        {t('Total paid')}
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'success.main' }}>
                        {money(selectedOrder.totalPaidToDate, locale, selectedOrder.currency)}
                      </Typography>
                    </Stack>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {locale === 'vi' ? 'Còn lại theo hợp đồng' : t('Remaining')}
                      </Typography>
                      <Typography
                        variant="h6"
                        sx={{
                          fontWeight: 700,
                          fontVariantNumeric: 'tabular-nums',
                          color: selectedOrder.remainingDue > 0 ? 'warning.main' : 'text.secondary',
                        }}
                      >
                        {money(selectedOrder.remainingDue, locale, selectedOrder.currency)}
                      </Typography>
                    </Stack>
                    {refunded > 0 && <>
                      <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                        <Typography>{t('Refunded amount')}</Typography>
                        <Typography>{money(refunded, locale, selectedOrder.currency)}</Typography>
                      </Stack>
                      <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                        <Typography variant="subtitle2">{t('Net paid after refunds')}</Typography>
                        <Typography variant="subtitle2">{money(selectedOrder.totalPaidToDate - refunded, locale, selectedOrder.currency)}</Typography>
                      </Stack>
                    </>}
                    {showCustomerColumn && (refunded > 0 || selectedOrder.commissionTotal > 0 || selectedOrder.payoutTotal > 0) && (
                      <Typography variant="caption" color="text.secondary" sx={{ pt: 0.25, fontVariantNumeric: 'tabular-nums' }}>
                        {t('Platform commission')}: {money(selectedOrder.commissionTotal, locale, selectedOrder.currency)} ·{' '}
                        {t('Inspector net payout')}: {money(selectedOrder.payoutTotal, locale, selectedOrder.currency)}
                      </Typography>
                    )}
                  </Stack>
                  {role === 'CUSTOMER' && reviewsEnabled && (
                    <RequestRefund
                      key={selectedOrder.requestId}
                      id={selectedOrder.requestId}
                      title={selectedOrder.assetName ?? t('Asset')}
                      paid={money(selectedOrder.totalPaidToDate, locale, selectedOrder.currency)}
                    />
                  )}
                </Stack>
              </DialogContent>

              <DialogActions sx={{ px: 3, py: 2, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                <Button
                  size="small"
                  variant="outlined"
                  endIcon={<OpenInNewRoundedIcon fontSize="small" />}
                  onClick={() => onOpenContract(selectedOrder.requestId)}
                  sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                >
                  {t('Open contract')}
                </Button>
                <Stack direction="row" spacing={1}>
                  {onDownloadStatement && (
                    <Button
                      size="small"
                      variant="contained"
                      startIcon={<DownloadRoundedIcon fontSize="small" />}
                      onClick={() => onDownloadStatement(selectedOrder.requestId)}
                      sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600, boxShadow: 'none' }}
                    >
                      {locale === 'vi'
                        ? 'Tải bảng kê hợp đồng (PDF)'
                        : 'Download statement (PDF)'}
                    </Button>
                  )}
                  <Button
                    size="small"
                    onClick={() => setSelectedOrderId(null)}
                    sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                  >
                    {t('Close')}
                  </Button>
                </Stack>
              </DialogActions>
            </>
          );
        })()}
      </Dialog>
    </Stack>
  );
}
