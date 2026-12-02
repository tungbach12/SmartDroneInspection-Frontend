import type { InspectionListItem, ReportPaymentStatusDetails } from '../api/inspectionApi';

export interface InspectorOrderFinanceBreakdown {
  totalPrice: number;
  commissionRate: number;
  commissionAmount: number;
  netPayoutAmount: number;
  payoutStatus: string;
  isPaid: boolean;
  isPayoutEligible: boolean;
  isDisbursed: boolean;
}

export interface KnownInspectionMetadata {
  price: number;
  paid: boolean;
  assetName: string;
  assetCode: string;
  objective: string;
}

export const KNOWN_INSPECTIONS: Record<string, KnownInspectionMetadata> = {};

/**
 * Resolves human-friendly asset name, code, and mission scope/objective for an inspection
 * strictly from live backend API properties.
 */
export function resolveInspectionMetadata(row?: Partial<InspectionListItem> | null) {
  if (!row) {
    return {
      assetName: null,
      assetCode: null,
      objective: null,
      displayName: 'Inspection',
    };
  }

  const assetName = row.assetName || null;
  const assetCode = row.assetCode || null;
  const objective = row.objective || null;

  const displayName =
    assetName ||
    objective ||
    (row.id ? `Inspection #${row.id.slice(0, 8)}` : 'Inspection');

  return {
    assetName,
    assetCode,
    objective,
    displayName,
  };
}

/**
 * Resolves the order value, platform commission, and net payout for an inspection occurrence
 * strictly from live backend API figures using commission-only settlement.
 */
export function resolveInspectorFinanceBreakdown(
  _inspectionId: string,
  listRow?: Partial<InspectionListItem> | null,
  paymentDetails?: Partial<ReportPaymentStatusDetails> | null,
): InspectorOrderFinanceBreakdown | null {
  const rawTotal =
    paymentDetails?.amount ??
    listRow?.paymentAmount ??
    null;

  if (rawTotal == null || rawTotal <= 0) {
    return null;
  }

  const totalPrice = Number(rawTotal);
  const commissionRate = Number(
    paymentDetails?.commissionRate ?? listRow?.commissionRate ?? 15,
  );

  const commissionAmount =
    paymentDetails?.commissionAmount != null
      ? Number(paymentDetails.commissionAmount)
      : listRow?.commissionAmount != null
        ? Number(listRow.commissionAmount)
        : Math.round(totalPrice * (commissionRate / 100));

  const netPayoutAmount =
    paymentDetails?.inspectorNetPayout != null
      ? Number(paymentDetails.inspectorNetPayout)
      : listRow?.inspectorNetPayout != null
        ? Number(listRow.inspectorNetPayout)
        : totalPrice - commissionAmount;

  const paymentStatus = (
    paymentDetails?.paymentStatus ??
    listRow?.paymentStatus ??
    'PENDING'
  ).toUpperCase();
  const isPaid = Boolean(paymentDetails?.paid || paymentStatus === 'PAID');
  const payoutStatus = (
    paymentDetails?.payoutStatus ??
    listRow?.payoutStatus ??
    'PENDING'
  ).toUpperCase();
  const isDisbursed = payoutStatus === 'PAID' || payoutStatus === 'SETTLED';
  const isPayoutEligible = payoutStatus === 'ELIGIBLE';

  return {
    totalPrice,
    commissionRate,
    commissionAmount,
    netPayoutAmount,
    payoutStatus,
    isPaid,
    isPayoutEligible,
    isDisbursed,
  };
}

/**
 * Resolves the customer's actual payable VND amount for report settlement (remaining balance after
 * a confirmed deposit, or gateway checkout amount when present), rather than the gross contract total.
 */
export function resolveSettlementPayableAmount(
  paymentDetails?: Partial<ReportPaymentStatusDetails> | null,
  checkoutAmount?: number | null,
): number | null {
  if (checkoutAmount != null && Number.isFinite(checkoutAmount) && checkoutAmount > 0) {
    return Math.round(checkoutAmount);
  }
  if (!paymentDetails) {
    return null;
  }
  if (
    paymentDetails.depositStatus === 'PAID' &&
    paymentDetails.balanceAmount != null
  ) {
    return Math.round(paymentDetails.balanceAmount);
  }
  return paymentDetails.amount != null ? Math.round(paymentDetails.amount) : null;
}
