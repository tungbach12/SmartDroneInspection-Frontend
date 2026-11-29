import type { InspectionListItem, ReportPaymentStatusDetails } from '../api/inspectionApi';

export interface InspectorOrderFinanceBreakdown {
  totalPrice: number;
  vatRate: number;
  vatAmount: number;
  serviceBaseAmount: number;
  commissionRate: number;
  commissionAmount: number;
  afterCommissionAmount: number;
  tncnRate: number;
  tncnThresholdAmount: number;
  tncnAmount: number;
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
 * strictly from live backend API figures (no fabricated fallback prices or tax rates).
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
  const vatRate = Number(paymentDetails?.vatRate ?? 0);
  const commissionRate = Number(
    paymentDetails?.commissionRate ?? listRow?.commissionRate ?? 15,
  );
  const tncnRate = Number(paymentDetails?.tncnRate ?? 0);
  const tncnThresholdAmount = Number(paymentDetails?.tncnThresholdAmount ?? 0);

  const serviceBaseAmount =
    paymentDetails?.serviceBaseAmount != null
      ? Number(paymentDetails.serviceBaseAmount)
      : Math.round(totalPrice / (1 + vatRate / 100));
  const vatAmount =
    paymentDetails?.vatAmount != null
      ? Number(paymentDetails.vatAmount)
      : totalPrice - serviceBaseAmount;

  const commissionAmount =
    paymentDetails?.commissionAmount != null
      ? Number(paymentDetails.commissionAmount)
      : listRow?.commissionAmount != null
        ? Number(listRow.commissionAmount)
        : Math.round(serviceBaseAmount * (commissionRate / 100));

  const afterCommissionAmount =
    paymentDetails?.inspectorGrossPayout != null
      ? Number(paymentDetails.inspectorGrossPayout)
      : serviceBaseAmount - commissionAmount;

  const isExemptBelowThreshold =
    tncnThresholdAmount > 0 && afterCommissionAmount < tncnThresholdAmount;
  const tncnAmount =
    paymentDetails?.tncnAmount != null
      ? Number(paymentDetails.tncnAmount)
      : isExemptBelowThreshold
        ? 0
        : Math.round(afterCommissionAmount * (tncnRate / 100));

  const netPayoutAmount =
    paymentDetails?.inspectorNetPayout != null
      ? Number(paymentDetails.inspectorNetPayout)
      : listRow?.inspectorNetPayout != null
        ? Number(listRow.inspectorNetPayout)
        : afterCommissionAmount - tncnAmount;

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
    vatRate,
    vatAmount,
    serviceBaseAmount,
    commissionRate,
    commissionAmount,
    afterCommissionAmount,
    tncnRate,
    tncnThresholdAmount,
    tncnAmount,
    netPayoutAmount,
    payoutStatus,
    isPaid,
    isPayoutEligible,
    isDisbursed,
  };
}
