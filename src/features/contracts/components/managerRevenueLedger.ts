import type {
  ContractDepositHistoryItem,
  ManagerFinanceHistoryItem,
} from '../api/contractApi';

export type RevenueTypeFilter = 'ALL' | 'DEPOSIT' | 'SETTLEMENT';
export type RevenueStatusFilter = 'ALL' | 'PAID_ONLY' | 'REFUNDED';
export type RevenueLedgerSortOrder = 'DATE_DESC' | 'DATE_ASC' | 'AMOUNT_DESC' | 'SECONDARY_DESC';

interface LedgerRowBase {
  id: string;
  kind: 'DEPOSIT' | 'SETTLEMENT';
  requestId: string;
  confirmedAt: string | null;
  assetName: string | null;
  requestDescription: string | null;
  customerId: string | null;
  customerName: string | null;
  currency: string;
  method: string | null;
  reference: string | null;
  collectedAmount: number;
  refundedAmount: number;
  netInflowAmount: number;
  commissionAmount: number;
  commissionRate: number | null;
}

export interface ManagerDepositLedgerRow extends LedgerRowBase {
  kind: 'DEPOSIT';
  depositRate: number | null;
  contractTotalAmount: number | null;
  occurrenceCount: number;
  deposit: ContractDepositHistoryItem;
}

export interface ManagerSettlementLedgerRow extends LedgerRowBase {
  kind: 'SETTLEMENT';
  occurrenceId: string;
  occurrenceIndex: number;
  totalContractValue: number;
  depositAllocatedAmount: number;
  item: ManagerFinanceHistoryItem;
}

export type ManagerRevenueLedgerRow = ManagerDepositLedgerRow | ManagerSettlementLedgerRow;

export function resolvePaymentMethodLabel(
  method: string | null | undefined,
  t: (key: string) => string,
): string {
  const normalized = (method ?? '').trim().toUpperCase();
  if (normalized === 'SEPAY') return 'Sepay (VietQR)';
  if (normalized === 'VNPAY') return 'VNPay';
  if (normalized === 'MANUAL_WIRE') return t('Bank transfer');
  if (normalized === 'NONE') return t('Waived (0%)');
  return method?.trim() || '—';
}

export function contractRateLabel(items: readonly ManagerFinanceHistoryItem[], locale: string) {
  const rates = items.flatMap(item => item.commissionRate == null ? [] : [item.commissionRate]);
  if (!rates.length) return null;
  const format = (rate: number) => rate.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US') + '%';
  const low = Math.min(...rates);
  const high = Math.max(...rates);
  return low === high ? format(low) : format(low) + '–' + format(high);
}

// Mirror the server allocation: return the balance first, then the allocated deposit.
function splitRefund(item: ManagerFinanceHistoryItem) {
  const collectedAmount = item.settlementPaidAmount ??
    Math.max(0, (item.totalContractValue ?? item.customerPaidAmount ?? 0) - (item.depositAllocatedAmount ?? 0));
  const refund = item.refundedAmount ?? 0;
  const refundedAmount = Math.min(collectedAmount, refund);
  return { collectedAmount, refundedAmount, depositRefund: refund - refundedAmount };
}

export function buildManagerRevenueLedgerRows(
  items: readonly ManagerFinanceHistoryItem[],
  deposits: readonly ContractDepositHistoryItem[],
): ManagerRevenueLedgerRow[] {
  const depositRefunds = new Map<string, number>();
  for (const item of items) {
    const { depositRefund } = splitRefund(item);
    depositRefunds.set(item.requestId, (depositRefunds.get(item.requestId) ?? 0) + depositRefund);
  }
  const depositRows: ManagerDepositLedgerRow[] = deposits
    .filter((deposit) => (deposit.amount ?? 0) > 0)
    .map((deposit) => {
      const amount = deposit.amount ?? 0;
      const refundedAmount = (depositRefunds.get(deposit.requestId) ?? 0) + (deposit.standaloneRefundedAmount ?? 0);
      const inferredTotal =
        deposit.contractTotalAmount ??
        (deposit.depositRate != null && deposit.depositRate > 0
          ? Math.round(amount / (deposit.depositRate / 100))
          : null);
      return {
        id: `deposit-${deposit.requestId}`,
        kind: 'DEPOSIT',
        requestId: deposit.requestId,
        confirmedAt: deposit.confirmedAt,
        assetName: deposit.assetName,
        requestDescription: deposit.requestDescription,
        customerId: deposit.customerId,
        customerName: deposit.customerName,
        currency: deposit.currency || 'VND',
        method: deposit.depositMethod,
        reference: deposit.reference,
        collectedAmount: amount,
        refundedAmount,
        netInflowAmount: amount - refundedAmount,
        commissionAmount: 0,
        commissionRate: null,
        depositRate: deposit.depositRate,
        contractTotalAmount: inferredTotal,
        occurrenceCount: Math.max(1, deposit.occurrenceCount ?? 1),
        deposit,
      };
    });

  const settlementRows: ManagerSettlementLedgerRow[] = items.map((item) => {
    const totalContractValue = item.totalContractValue ?? item.customerPaidAmount ?? 0;
    const depositAllocatedAmount = item.depositAllocatedAmount ?? 0;
    const { collectedAmount, refundedAmount } = splitRefund(item);
    const netInflowAmount = Math.max(0, collectedAmount - refundedAmount);

    return {
      id: `settlement-${item.occurrenceId}`,
      kind: 'SETTLEMENT',
      requestId: item.requestId,
      occurrenceId: item.occurrenceId,
      occurrenceIndex: item.occurrenceIndex,
      confirmedAt: item.paymentConfirmedAt ?? null,
      assetName: item.assetName,
      requestDescription: item.requestDescription,
      customerId: item.customerId,
      customerName: item.customerName,
      currency: item.currency || 'VND',
      method: item.paymentMethod,
      reference: item.paymentReference,
      collectedAmount,
      refundedAmount,
      netInflowAmount,
      totalContractValue,
      depositAllocatedAmount,
      commissionAmount: item.netCommissionAmount ?? 0,
      commissionRate: item.commissionRate,
      item,
    };
  });

  return [...depositRows, ...settlementRows];
}

export function getLedgerMethodOptions(
  rows: readonly ManagerRevenueLedgerRow[],
  t: (key: string) => string,
): Array<{ value: string; label: string }> {
  const methods = new Set<string>(['SEPAY', 'VNPAY']);
  rows.forEach((row) => {
    const normalized = row.method?.trim().toUpperCase();
    if (normalized) {
      methods.add(normalized);
    }
  });
  return [
    { value: 'ALL', label: t('All methods') },
    ...Array.from(methods)
      .sort()
      .map((value) => ({
        value,
        label: resolvePaymentMethodLabel(value, t),
      })),
  ];
}

const referenceOrder = new Intl.Collator('en', { numeric: true });

export type PaymentOrderKey = Pick<ManagerRevenueLedgerRow, 'id' | 'confirmedAt' | 'reference'>;

export function comparePaymentTime(left: PaymentOrderKey, right: PaymentOrderKey, newest: boolean) {
  const a = Date.parse(left.confirmedAt ?? '');
  const b = Date.parse(right.confirmedAt ?? '');
  if (Number.isNaN(a) !== Number.isNaN(b)) return Number.isNaN(a) ? 1 : -1;

  // Date.parse loses the microseconds from PostgreSQL payment confirmations.
  const fraction = (value: string | null) =>
    (value?.match(/\.(\d+)/)?.[1] ?? '').padEnd(9, '0');
  const delta = a - b || fraction(left.confirmedAt).localeCompare(fraction(right.confirmedAt))
    || referenceOrder.compare(left.reference ?? '', right.reference ?? '')
    || left.id.localeCompare(right.id);
  return newest ? -delta : delta;
}

export function filterAndSortManagerRevenueLedgerRows(
  rows: readonly ManagerRevenueLedgerRow[],
  filters: {
    typeFilter: RevenueTypeFilter;
    statusFilter: RevenueStatusFilter;
    methodFilter: string;
    search: string;
    sortOrder: RevenueLedgerSortOrder;
  },
): ManagerRevenueLedgerRow[] {
  const query = filters.search.trim().toLowerCase();
  const filtered = rows.filter((row) => {
    if (filters.typeFilter !== 'ALL' && row.kind !== filters.typeFilter) {
      return false;
    }
    if (filters.statusFilter === 'REFUNDED' && !(row.refundedAmount > 0)) {
      return false;
    }
    if (filters.statusFilter === 'PAID_ONLY' && row.refundedAmount > 0) {
      return false;
    }
    if (
      filters.methodFilter !== 'ALL' &&
      (row.method ?? '').trim().toUpperCase() !== filters.methodFilter
    ) {
      return false;
    }
    if (!query) return true;
    const occurrenceTag =
      row.kind === 'SETTLEMENT' ? `#${row.occurrenceIndex} occurrence ${row.occurrenceIndex}` : '';
    const receiptName = row.kind === 'DEPOSIT' ? (row.deposit.receiptFileName ?? '') : '';
    return (
      (row.assetName ?? '').toLowerCase().includes(query) ||
      (row.requestDescription ?? '').toLowerCase().includes(query) ||
      (row.customerName ?? '').toLowerCase().includes(query) ||
      (row.reference ?? '').toLowerCase().includes(query) ||
      (row.method ?? '').toLowerCase().includes(query) ||
      receiptName.toLowerCase().includes(query) ||
      occurrenceTag.toLowerCase().includes(query)
    );
  });

  return [...filtered].sort((left, right) => {
    if (filters.sortOrder === 'DATE_ASC') {
      return comparePaymentTime(left, right, false);
    }
    if (filters.sortOrder === 'AMOUNT_DESC') {
      return right.netInflowAmount - left.netInflowAmount;
    }
    if (filters.sortOrder === 'SECONDARY_DESC') {
      return right.commissionAmount - left.commissionAmount;
    }
    return comparePaymentTime(left, right, true);
  });
}
