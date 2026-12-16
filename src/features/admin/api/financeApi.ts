import { api } from '@/shared/api/client';

export interface InspectionFinanceSettings {
  commissionRate: number | null;
  depositRate?: number | null;
  paymentDueDays?: number;
  configured: boolean;
  updatedByUserId: string | null;
  updatedAt: string | null;
}

export interface UpdateInspectionFinanceSettingsPayload {
  commissionRate: number;
  depositRate?: number;
  paymentDueDays?: number;
}

export interface ServiceInvoiceSummary {
  totalPrice: number | null;
  commissionRate: number | null;
  reportAcceptedAt: string | null;
}

export interface ServicePaymentSummary {
  status: 'PENDING' | 'PAYMENT_DUE' | 'PAID' | null;
  gatewayOrderCode: number | null;
  method: string | null;
  reference: string | null;
  confirmedAt: string | null;
}

export interface InspectorPayoutSummary {
  status: 'PENDING' | 'ELIGIBLE' | 'PAID' | null;
  reference: string | null;
  recordedAt: string | null;
  heldForRefund?: boolean;
  finalPayoutAmount?: number | null;
  refundReconciliationReference?: string | null;
}

export interface OccurrenceFinanceProjection {
  currency: string;
  totalPrice: number | null;
  commissionRate: number | null;
  commissionAmount: number | null;
  inspectorNetPayout: number | null;
  paymentStatus: 'PENDING' | 'PAYMENT_DUE' | 'PAID' | null;
  payoutStatus: 'PENDING' | 'ELIGIBLE' | 'PAID' | null;
  paymentMethod?: string | null;
  paymentReference?: string | null;
  gatewayOrderCode?: number | null;
  payoutReference?: string | null;
  invoice?: ServiceInvoiceSummary | null;
  payment?: ServicePaymentSummary | null;
  payout?: InspectorPayoutSummary | null;
}

export interface ConfirmOccurrencePaymentPayload {
  paymentReference: string;
  amount: number;
  note?: string;
}

export interface RecordOccurrencePayoutPayload {
  payoutReference: string;
  note?: string;
}

export interface SepayPaymentLinkResponse {
  orderCode: number;
  amount: number;
  description: string;
  paymentLinkId: string;
  checkoutUrl: string;
  qrCode: string;
}

export const financeApi = {
  getAdminSettings: () =>
    api
      .get<InspectionFinanceSettings>('/contracts/admin/finance-settings')
      .then((res) => res.data),

  updateAdminSettings: (payload: UpdateInspectionFinanceSettingsPayload) =>
    api
      .put<InspectionFinanceSettings>('/contracts/admin/finance-settings', payload)
      .then((res) => res.data),

  getOccurrenceFinance: (requestId: string, occurrenceId: string) =>
    api
      .get<OccurrenceFinanceProjection>(
        `/contracts/requests/${requestId}/occurrences/${occurrenceId}/finance`,
      )
      .then((res) => res.data),

  confirmOccurrencePayment: (
    requestId: string,
    occurrenceId: string,
    payload: ConfirmOccurrencePaymentPayload,
  ) =>
    api
      .post(
        `/contracts/requests/${requestId}/occurrences/${occurrenceId}/confirm-payment`,
        payload,
      )
      .then((res) => res.data),

  recordOccurrencePayout: (
    requestId: string,
    occurrenceId: string,
    payload: RecordOccurrencePayoutPayload,
  ) =>
    api
      .post(
        `/contracts/requests/${requestId}/occurrences/${occurrenceId}/record-payout`,
        payload,
      )
      .then((res) => res.data),

  createSepayPaymentLink: (requestId: string, occurrenceId: string) =>
    api
      .post<SepayPaymentLinkResponse>(
        `/contracts/requests/${requestId}/occurrences/${occurrenceId}/sepay/create-payment-link`,
      )
      .then((res) => res.data),
};
