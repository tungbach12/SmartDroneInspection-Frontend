import { api } from '@/shared/api/client';

export type ServiceRequestStatus =
  | 'OPEN'
  | 'QUOTED'
  | 'ACCEPTED'
  | 'CONTRACT_SIGNED'
  | 'ASSIGNED'
  | 'CANCELLED';

export type ServiceRequestType = 'ONE_TIME' | 'RECURRING';

export interface ServiceRequestMessageAttachment {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  checksumSha256: string;
  createdAt: string;
}

export interface ServiceRequestMessage {
  id: string;
  authorUserId: string;
  authorName?: string | null;
  authorRole?: string | null;
  body: string;
  createdAt: string;
  readAt?: string | null;
  attachments?: ServiceRequestMessageAttachment[];
}

export interface ServiceManagerContact {
  id: string;
  fullName: string | null;
  email: string | null;
  phoneNumber: string | null;
  avatarUrl: string | null;
}

export interface QuoteLineItem {
  id?: string;
  assetId?: string | null;
  itemLabel: string;
  unitPriceVnd: number;
  quantity: number;
  lineTotalVnd?: number;
  minPhotos?: number;
  minVideos?: number;
}

export interface AssetQuoteBreakdown {
  assetId: string;
  assetName?: string | null;
  assetCode?: string | null;
  itemsSubtotalVnd: number;
  sharedAllocatedVnd: number;
  totalVnd: number;
  itemCount: number;
}

export interface ServiceRequestAssetSummary {
  assetId: string;
  assetName?: string | null;
  assetCode?: string | null;
  assetLocationText?: string | null;
  categoryId?: string | null;
  structureHeightMeters?: number | null;
  footprintAreaSquareMeters?: number | null;
  inspectionItems?: string[];
}

export interface ServiceRequestQuote {
  id: string;
  firstOccurrenceStartAt: string;
  firstOccurrenceEndAt: string;
  inspectorId: string;
  droneId: string;
  currency?: string;
  pricePerOccurrenceVnd?: number | null;
  pricePerOccurrenceUsd: number;
  issuedByUserId: string;
  createdAt: string;
  updatedAt: string;
  updatedByUserId: string;
  rowVersion: number;
  requiredDroneFeatureCodes: string[];
  lineItems?: QuoteLineItem[];
  cycleTotalVnd?: number | null;
  perAssetPricing?: boolean;
  assetBreakdowns?: AssetQuoteBreakdown[];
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
  depositRate?: number | null;
  depositAmount?: number | null;
  balanceAmount?: number | null;
  depositStatus?: 'UNPAID' | 'PAID' | string | null;
  depositPaidAt?: string | null;
}

export interface CollectionPlan {
  plan: string;
  owner: string;
  nextReview: string;
}

export interface CollectionDetails {
  daysOverdue: number;
  planDays?: number;
  restrictionDays?: number;
  advanceDays?: number;
  manualReconciliation: boolean;
  advanceStatus: 'NONE' | 'HELD' | 'MISSING_BANK' | 'CONFLICT' | 'PENDING' | 'READY';
  orderCode: string | null;
  history: Array<{
    at: string;
    manual: boolean;
    plan: string | null;
    owner: string | null;
    nextReview: string | null;
  }>;
}

export interface InspectorPayoutAdvance {
  amount: number;
  reference: string;
  reason: string | null;
  recordedAt: string;
  recoveredAmount: number | null;
  finalTransferAmount: number | null;
  remainingToPay: number | null;
}

export interface InspectorPayoutSummary {
  inspectorId: string | null;
  status: 'PENDING' | 'ELIGIBLE' | 'PAID' | null;
  method?: string | null;
  reference: string | null;
  recordedAt: string | null;
  heldForRefund?: boolean;
  finalPayoutAmount?: number | null;
  advance?: InspectorPayoutAdvance | null;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  bankAccountHolder?: string | null;
  bankBranch?: string | null;
}

export interface InspectorReceivableRecoverySummary {
  id: string;
  amount: number;
  externalReference: string;
  note: string;
  recordedByUserId: string;
  recordedAt: string;
}

export interface InspectorReceivableSummary {
  id: string;
  refundId: string;
  assessedAmount: number;
  recoveredAmount: number;
  outstandingAmount: number;
  sourceReference: string;
  reason: string;
  recoveries: InspectorReceivableRecoverySummary[];
}

export interface ServiceRefundSummary {
  id: string;
  amount: number;
  status: 'INITIATED' | 'COMPLETED' | 'CANCELLED';
  requestReference: string | null;
  reasonCode: string | null;
  serviceStage: string | null;
  contractClauseReference: string | null;
  evidenceReference: string | null;
  caseReason: string | null;
  inspectorReceivableAmount: number | null;
  platformAbsorbedPlanAmount: number | null;
  initiatedByUserId: string | null;
  initiatedAt: string | null;
  completedByUserId: string | null;
  completedAt: string | null;
  cancelledByUserId: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  inspectorPayoutReduction: number | null;
  platformCommissionAdjustment: number | null;
  platformAbsorbedAmount: number | null;
  reference: string | null;
  reason: string | null;
  recordedByUserId: string | null;
  allocationReconciledByUserId?: string | null;
  allocationReconciliationReference?: string | null;
  allocationReconciliationNote?: string | null;
  allocationReconciledAt?: string | null;
  recordedAt: string;
}

export interface OccurrenceFinanceDetails {
  refundStatus?: string | null;
  paymentOverdue: boolean;
  payout?: InspectorPayoutSummary | null;
  refunds: ServiceRefundSummary[];
  inspectorReceivables: InspectorReceivableSummary[];
}

export interface OccurrenceFinanceHistoryItem {
  occurrenceId: string;
  requestId: string;
  inspectionId?: string | null;
  occurrenceIndex: number;
  requestDescription: string | null;
  assetId: string | null;
  assetName: string | null;
  counterpartyId: string | null;
  counterpartyName: string | null;
  currency: string;
  amount: number | null;
  status: string;
  paymentMethod: string | null;
  reference: string | null;
  confirmedAt: string | null;
}

export interface ContractDepositHistoryItem {
  requestId: string;
  requestDescription: string | null;
  assetId: string | null;
  assetName: string | null;
  customerId: string | null;
  customerName: string | null;
  currency: string;
  contractTotalAmount?: number | null;
  occurrenceCount?: number | null;
  depositRate: number | null;
  amount: number | null;
  depositMethod: string | null;
  reference: string | null;
  receiptFileName: string | null;
  confirmedAt: string | null;
}

export interface OccurrenceFinanceHistoryPage {
  content: OccurrenceFinanceHistoryItem[];
  totalElements: number;
  page: number;
  size: number;
  contractDeposits?: ContractDepositHistoryItem[];
  pendingItems?: OccurrenceFinanceHistoryItem[];
}

export interface FinanceHistoryFilters {
  status?: string | undefined;
  kind?: string | undefined;
  method?: string | undefined;
  search?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

export interface GatewayTransactionAuditItem {
  id: string;
  gateway: string;
  externalId: string | null;
  orderCode: number | null;
  amount: number | null;
  accountNumber: string | null;
  status: string;
  detail: string | null;
  receivedAt: string | null;
  updatedAt: string | null;
  matchedTargetKind: string | null;
  matchedRequestId: string | null;
  matchedOccurrenceId: string | null;
}

export interface GatewayTransactionPage {
  items: GatewayTransactionAuditItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  appliedCount: number;
  mismatchCount: number;
  orderNotFoundCount: number;
  rejectedCount: number;
  errorCount: number;
}

export interface OccurrenceFinanceHistoryDetail {
  settlementStatus?: string | null;
  occurrenceId: string;
  requestId: string;
  inspectionId?: string | null;
  occurrenceIndex: number;
  currency: string;
  totalPrice: number | null;
  commissionRate?: number | null;
  commissionAmount: number | null;
  inspectorNetPayout: number | null;
  paymentStatus: string | null;
  paymentOverdue?: boolean;
  paymentAmount: number | null;
  refundedAmount: number | null;
  refundStatus: string | null;
  refunds: Array<{ id: string; amount: number; status: string; recordedAt: string }>;
  paymentConfirmedAt: string | null;
  payoutStatus: string | null;
  payoutReference: string | null;
  payoutRecordedAt: string | null;
  payment: ServicePaymentSummary | null;
  payout: InspectorPayoutSummary | null;
}

export interface ManagerFinanceSummary {
  currency: string;
  transactionCount: number;
  totalCustomerPaid: number;
  totalRefunded: number;
  netPlatformInflow: number;
  totalCommissionEarned: number;
  totalInspectorNetPayout: number;
  paidInspectorPayout: number;
  pendingInspectorPayout: number;
  totalDepositCollected?: number | null;
  totalSettlementCollected?: number | null;
  unrecoveredAdvanceTotal?: number | null;
}

export interface ManagerFinanceHistoryItem {
  occurrenceId: string;
  requestId: string;
  occurrenceIndex: number;
  requestDescription: string | null;
  assetId: string | null;
  assetName: string | null;
  customerId: string | null;
  customerName: string | null;
  inspectorId: string | null;
  inspectorName: string | null;
  currency: string;
  customerPaidAmount: number;
  totalContractValue?: number | null;
  depositAllocatedAmount?: number | null;
  settlementPaidAmount?: number | null;
  commissionRate: number | null;
  commissionAmount: number;
  netCommissionAmount: number;
  inspectorNetPayout: number;
  refundedAmount: number;
  netPlatformInflow: number;
  paymentStatus: string;
  paymentMethod: string | null;
  paymentReference: string | null;
  paymentConfirmedAt: string | null;
  payoutStatus: string;
  payoutReference: string | null;
  payoutRecordedAt: string | null;
  payoutUpdatedAt?: string | null;
  payoutAdvanceAmount?: number | null;
  payoutAdvanceRecoveredAmount?: number | null;
  payoutAdvanced?: boolean | null;
}

export interface CashMovement {
  kind: 'DEPOSIT' | 'SETTLEMENT' | 'PAYOUT' | 'ADVANCE' | 'REFUND';
  amount: number;
  reference: string | null;
  at: string | null;
  method: string | null;
  item: ManagerFinanceHistoryItem | null;
  deposit: ContractDepositHistoryItem | null;
  hasProof: boolean;
}
export interface ManagerFinanceHistoryPage {
  movements?: CashMovement[];
  commissionBase?: number;
  counts?: Record<string, number>;
  methods?: string[];
  summary: ManagerFinanceSummary;
  content: ManagerFinanceHistoryItem[];
  customerAvatarUrls?: Record<string, string>;
  totalElements: number;
  page: number;
  size: number;
  contractDeposits?: ContractDepositHistoryItem[];
}


export type AdminInvoice = Pick<ServiceRequestOccurrence,
  'id' | 'occurrenceIndex' | 'inspectionId' | 'status' | 'totalPrice' | 'depositAllocatedAmount' |
  'reportAcceptedAt' | 'paymentStatus' | 'paymentMethod' | 'paymentConfirmedAt' | 'refundedAmount'
> & { requestId: string };

export interface ServiceRequestOccurrence {
  id: string;
  occurrenceIndex: number;
  plannedStartAt: string;
  plannedEndAt: string;
  status: 'PENDING_ASSIGNMENT' | 'ASSIGNED' | 'CANCELLED';
  inspectorId: string | null;
  droneId: string | null;
  inspectionId: string | null;
  assignedAt: string | null;
  contractFileName?: string | null;
  contractContentType?: string | null;
  contractSizeBytes?: number | null;
  contractUploadedAt?: string | null;
  currency?: string | null;
  totalPrice?: number | null;
  depositAllocatedAmount?: number | null;
  commissionRate?: number | null;
  commissionAmount?: number | null;
  inspectorNetPayout?: number | null;
  remainingInspectorNetPayout?: number | null;
  paymentStatus?: 'PENDING' | 'PAYMENT_DUE' | 'PAID' | string | null;
  paymentConfirmedAt?: string | null;
  refundedAmount?: number | null;
  refundStatus?: string | null;
  refunds?: ServiceRefundSummary[];
  inspectorReceivables?: InspectorReceivableSummary[];
  paymentMethod?: string | null;
  paymentReference?: string | null;
  gatewayOrderCode?: number | null;
  payoutStatus?: string | null;
  payoutReference?: string | null;
  reportAcceptedAt?: string | null;
  /** The assigned Inspector's answer to the dispatch: PENDING_ACCEPTANCE, ACCEPTED, or DECLINED. */
  assignmentStatus?: 'PENDING_ACCEPTANCE' | 'ACCEPTED' | 'DECLINED' | string | null;
  reassignmentRequired?: boolean | null;
  declineReason?: string | null;
  acceptanceDeadlineAt?: string | null;
  lastTimeoutCancelledAt?: string | null;
  lastTimeoutInspectorId?: string | null;
  lastTimeoutInspectorName?: string | null;
  inspectorName?: string | null;
  droneLabel?: string | null;
  assetId?: string | null;
  assetName?: string | null;
  assetCode?: string | null;
  invoice?: ServiceInvoiceSummary | null;
  payment?: ServicePaymentSummary | null;
  payout?: InspectorPayoutSummary | null;
}

export interface ServiceRequest {
  id: string;
  ownerCustomerId: string | null;
  ownerCustomerName?: string | null;
  ownerCustomerAvatarUrl?: string | null;
  ownerCustomerEmail?: string | null;
  ownerCustomerPhone?: string | null;
  assetId: string;
  assetIds?: string[];
  requestAssets?: ServiceRequestAssetSummary[];
  assetName?: string | null;
  assetCode?: string | null;
  assetLocationText?: string | null;
  description: string;
  requestedFrom: string;
  requestedUntil: string;
  timezone: string;
  windowStart: string;
  windowEnd: string;
  requestType: ServiceRequestType;
  recurrenceUnit: string | null;
  recurrenceInterval: number | null;
  occurrenceCount: number | null;
  recurrenceEndDate: string | null;
  sourceInspectionId?: string | null;
  inspectionItems?: string[];
  status: ServiceRequestStatus;
  acceptedQuoteId: string | null;
  acceptedAt: string | null;
  acceptedByUserId: string | null;
  acceptedTermsSnapshot: Record<string, unknown> | null;
  contractFileName: string | null;
  contractContentType: string | null;
  contractSizeBytes: number | null;
  contractUploadedAt: string | null;
  depositRate?: number | null;
  depositStatus?: 'PENDING' | 'PAID' | null;
  depositAmount?: number | null;
  depositMethod?: string | null;
  depositOrderCode?: number | null;
  depositReference?: string | null;
  depositNote?: string | null;
  depositReceiptFileName?: string | null;
  depositConfirmedAt?: string | null;
  createdAt: string;
  currentQuote: ServiceRequestQuote | null;
  assignedManagerId?: string | null;
  managerAssignedAt?: string | null;
  managerAssignedByUserId?: string | null;
  serviceManager?: ServiceManagerContact | null;
  canClaim?: boolean;
  occurrences: ServiceRequestOccurrence[];
  messages: ServiceRequestMessage[];
}

export interface CreateServiceRequestInput {
  assetId: string;
  assetIds?: string[];
  description?: string;
  requestedFrom: string;
  requestedUntil?: string;
  timezone: string;
  windowStart?: string;
  windowEnd?: string;
  requestType: ServiceRequestType;
  recurrenceUnit?: string;
  recurrenceInterval?: number;
  occurrenceCount?: number;
  recurrenceEndDate?: string;
  sourceInspectionId?: string;
}

export interface PartnerCapabilityOption {
  code: string;
  nameVi: string;
  nameEn: string;
  displayOrder: number;
  isActive: boolean;
  category: string;
}

export interface PartnerCandidateCheck {
  code: string;
  status: 'PASS' | 'FAIL' | 'UNKNOWN' | 'MATCH' | 'MISMATCH';
  explanation: string;
}

export interface PartnerCandidate {
  inspectorId: string;
  droneId: string;
  inspectorName: string;
  inspectorAvatarUrl: string | null;
  droneSerialNumber: string;
  droneModel: string | null;
  /** Optional while older backend instances omit the image-presence field. */
  droneHasImage?: boolean;
  droneFeatureCodes: string[];
  eligibility: 'PASS' | 'FAIL' | 'UNKNOWN';
  capabilityFit: 'MATCH' | 'MISMATCH' | 'UNKNOWN';
  droneMaxAltitudeMeters: number | null;
  structureHeightMeters: number | null;
  footprintAreaSquareMeters: number | null;
  hardGates: PartnerCandidateCheck[];
  capabilityChecks: PartnerCandidateCheck[];
  disclaimer: string;
  declineCount?: number;
  noShowCount?: number;
  abortCount?: number;
  averageRating?: number | null;
  ratingCount?: number;
  customerAverageRating?: number | null;
  managerAverageRating?: number | null;
}

export interface EvaluatePartnerCandidatesInput {
  plannedStartAt: string;
  plannedEndAt: string;
  requiredDroneFeatureCodes: string[];
}

export interface EvaluatePartnerCandidatesPageFilters extends EvaluatePartnerCandidatesInput {
  page?: number;
  pageSize?: number;
  search?: string | undefined;
  eligibility?: 'ELIGIBLE_ONLY' | 'ALL_EVALUATED' | 'UNAVAILABLE_ONLY';
  altitude?: 'ALL' | 'COVERS_STRUCTURE' | 'MINIMUM_CEILING';
  minimumCeilingMeters?: number | undefined;
  capabilityCode?: string | undefined;
}

export interface PartnerCandidatePage {
  items: PartnerCandidate[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  eligibleCount: number;
  unavailableCount: number;
  allEvaluatedCount: number;
}

export interface PartnerDronePage {
  items: PartnerDrone[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface IssueServiceQuoteInput {
  firstOccurrenceStartAt: string;
  firstOccurrenceEndAt: string;
  pricePerOccurrenceVnd: number;
  requiredDroneFeatureCodes: string[];
  inspectionItems?: string[];
  lineItems?: QuoteLineItem[];
}

export interface AssignOccurrenceInput {
  plannedStartAt: string;
  plannedEndAt: string;
  inspectorId: string;
  droneId: string;
}

export interface PartnerInspector {
  id: string;
  fullName: string;
  licenseExpiresAt: string | null;
  avatarUrl: string | null;
}

export interface ServiceManagerOption {
  id: string;
  fullName: string;
  email: string;
}

export interface PartnerDrone {
  id: string;
  inspectorOwnerId: string;
  serialNumber: string;
  model: string;
  hasImage: boolean;
}

export interface ServiceRequestSchedulingPolicy {
  minimumLeadDays: number;
}

export const contractQueryKeys = {
  all: ['contracts'] as const,
  requests: () => [...contractQueryKeys.all, 'requests'] as const,
  requestList: (userId: string | null) => [...contractQueryKeys.requests(), 'list', userId] as const,
  request: (id: string) => [...contractQueryKeys.requests(), id] as const,
  schedulingPolicy: () => [...contractQueryKeys.all, 'scheduling-policy'] as const,
  partners: () => [...contractQueryKeys.all, 'partners'] as const,
  serviceManagers: () => [...contractQueryKeys.all, 'service-managers'] as const,
};

export const contractApi = {
  async getSchedulingPolicy(): Promise<ServiceRequestSchedulingPolicy> {
    const { data } = await api.get<ServiceRequestSchedulingPolicy>(
      '/contracts/requests/scheduling-policy',
    );
    return data;
  },

  async listRequests(): Promise<ServiceRequest[]> {
    const { data } = await api.get<ServiceRequest[]>('/contracts/requests');
    return data;
  },

  async createRequest(input: CreateServiceRequestInput): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>('/contracts/requests', input);
    return data;
  },

  async getRequest(requestId: string): Promise<ServiceRequest> {
    const { data } = await api.get<ServiceRequest>(`/contracts/requests/${requestId}`);
    return data;
  },

  async claimRequest(requestId: string): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>(`/contracts/requests/${requestId}/claim`);
    return data;
  },

  async reassignRequest(requestId: string, managerId: string): Promise<ServiceRequest> {
    const { data } = await api.put<ServiceRequest>(
      `/contracts/requests/${requestId}/manager-assignment`,
      { managerId },
    );
    return data;
  },

  async unassignRequest(requestId: string): Promise<ServiceRequest> {
    const { data } = await api.delete<ServiceRequest>(
      `/contracts/requests/${requestId}/manager-assignment`,
    );
    return data;
  },

  async cancelRequest(requestId: string, reason?: string): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/cancel`,
      reason?.trim() ? { reason: reason.trim() } : {},
    );
    return data;
  },

  async cancelOccurrence(
    requestId: string,
    occurrenceId: string,
    reason?: string,
  ): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/occurrences/${occurrenceId}/cancel`,
      reason?.trim() ? { reason: reason.trim() } : {},
    );
    return data;
  },

  async postMessage(requestId: string, body: string, files: File[] = []): Promise<ServiceRequest> {
    const form = new FormData();
    if (body.trim()) form.append('body', body.trim());
    files.forEach((file) => form.append('files', file));
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/messages`,
      form,
    );
    return data;
  },

  async downloadMessageAttachment(
    requestId: string,
    messageId: string,
    attachmentId: string,
  ): Promise<Blob> {
    const { data } = await api.get<Blob>(
      `/contracts/requests/${requestId}/messages/${messageId}/attachments/${attachmentId}`,
      { responseType: 'blob' },
    );
    return data;
  },

  async markMessagesRead(requestId: string): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/messages/read`,
    );
    return data;
  },

  async listPartnerCapabilities(): Promise<PartnerCapabilityOption[]> {
    const { data } = await api.get<PartnerCapabilityOption[]>('/contracts/requests/partner-capabilities');
    return data.filter((option) => option.isActive && option.category.toUpperCase() === 'CAPABILITY');
  },

  async evaluatePartnerCandidates(
    requestId: string,
    input: EvaluatePartnerCandidatesInput,
  ): Promise<PartnerCandidate[]> {
    const { data } = await api.post<PartnerCandidate[]>(
      `/contracts/requests/${requestId}/partner-candidates`,
      input,
    );
    return data;
  },

  async evaluatePartnerCandidatesPaged(
    requestId: string,
    filters: EvaluatePartnerCandidatesPageFilters,
  ): Promise<PartnerCandidatePage> {
    const {
      plannedStartAt,
      plannedEndAt,
      requiredDroneFeatureCodes,
      ...params
    } = filters;
    const { data } = await api.post<PartnerCandidatePage>(
      `/contracts/requests/${requestId}/partner-candidates/paged`,
      { plannedStartAt, plannedEndAt, requiredDroneFeatureCodes },
      { params },
    );
    return data;
  },

  async updateInspectionItems(
    requestId: string,
    inspectionItems: string[],
  ): Promise<ServiceRequest> {
    const { data } = await api.put<ServiceRequest>(
      `/contracts/requests/${requestId}/inspection-items`,
      { inspectionItems },
    );
    return data;
  },

  async saveQuote(
    requestId: string,
    input: IssueServiceQuoteInput,
  ): Promise<ServiceRequest> {
    const { data } = await api.put<ServiceRequest>(
      `/contracts/requests/${requestId}/quote`,
      input,
    );
    return data;
  },

  async acceptQuote(requestId: string, quoteRowVersion: number): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/accept`,
      { quoteRowVersion },
    );
    return data;
  },

  async uploadSignedContract(requestId: string, file: File): Promise<ServiceRequest> {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/signed-contract`,
      formData,
    );
    return data;
  },

  async downloadSignedContract(requestId: string): Promise<Blob> {
    const { data } = await api.get<Blob>(
      `/contracts/requests/${requestId}/signed-contract`,
      { responseType: 'blob' },
    );
    return data;
  },

  async getDepositPolicy(): Promise<{ depositRate: number }> {
    const { data } = await api.get<{ depositRate: number }>('/contracts/requests/deposit-policy');
    return data;
  },

  async createDepositSepayLink(requestId: string): Promise<{
    orderCode: number;
    amount: number;
    paymentLinkId: string;
    checkoutUrl: string | null;
    qrCode: string;
  }> {
    const { data } = await api.post<{
      orderCode: number;
      amount: number;
      paymentLinkId: string;
      checkoutUrl: string | null;
      qrCode: string;
    }>(`/contracts/requests/${requestId}/deposit/sepay-link`);
    return data;
  },

  async mockConfirmDepositSepayPayment(requestId: string): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/deposit/sepay/mock-pay`,
    );
    return data;
  },

  async createDepositVnPayUrl(requestId: string): Promise<{
    orderCode: number;
    checkoutUrl: string | null;
    amount: number;
    txnRef: string;
  }> {
    const { data } = await api.post<{
      orderCode: number;
      checkoutUrl: string | null;
      amount: number;
      txnRef: string;
    }>(`/contracts/requests/${requestId}/deposit/vnpay-url`);
    return data;
  },

  async cancelUnpaidDepositOrder(requestId: string): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/deposit/cancel-order`,
    );
    return data;
  },

  async downloadDepositReceipt(requestId: string): Promise<Blob> {
    const { data } = await api.get<Blob>(`/contracts/requests/${requestId}/deposit/receipt`, {
      responseType: 'blob',
    });
    return data;
  },

  async downloadContractStatement(requestId: string): Promise<Blob> {
    const { data } = await api.get<Blob>(`/contracts/requests/${requestId}/statement-document`, {
      responseType: 'blob',
    });
    return data;
  },

  async assignOccurrence(
    requestId: string,
    occurrenceId: string,
    input: AssignOccurrenceInput,
  ): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/occurrences/${occurrenceId}/assign`,
      input,
    );
    return data;
  },

  async unassignOccurrence(requestId: string, occurrenceId: string): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/occurrences/${occurrenceId}/unassign`,
    );
    return data;
  },

  async listCustomerFinanceHistory(
    page = 0,
    size = 20,
    filters?: FinanceHistoryFilters,
  ): Promise<OccurrenceFinanceHistoryPage> {
    const q = new URLSearchParams({ page: String(page), size: String(size) });
    if (filters?.status && filters.status !== 'ALL') q.set('status', filters.status);
    if (filters?.kind && filters.kind !== 'ALL') q.set('kind', filters.kind);
    if (filters?.method && filters.method !== 'ALL') q.set('method', filters.method);
    if (filters?.search?.trim()) q.set('search', filters.search.trim());
    if (filters?.from) q.set('from', filters.from);
    if (filters?.to) q.set('to', filters.to);
    const { data } = await api.get<OccurrenceFinanceHistoryPage>(
      `/contracts/requests/finance-history/customer?${q.toString()}`,
    );
    return data;
  },

  async listInspectorFinanceHistory(
    page = 0,
    size = 20,
    filters?: FinanceHistoryFilters,
  ): Promise<OccurrenceFinanceHistoryPage> {
    const q = new URLSearchParams({ page: String(page), size: String(size) });
    if (filters?.status && filters.status !== 'ALL') q.set('status', filters.status);
    if (filters?.kind && filters.kind !== 'ALL') q.set('kind', filters.kind);
    if (filters?.method && filters.method !== 'ALL') q.set('method', filters.method);
    if (filters?.search?.trim()) q.set('search', filters.search.trim());
    if (filters?.from) q.set('from', filters.from);
    if (filters?.to) q.set('to', filters.to);
    const { data } = await api.get<OccurrenceFinanceHistoryPage>(
      `/contracts/requests/finance-history/inspector?${q.toString()}`,
    );
    return data;
  },

  async getCustomerFinanceHistoryDetail(occurrenceId: string): Promise<OccurrenceFinanceHistoryDetail> {
    const { data } = await api.get<OccurrenceFinanceHistoryDetail>(
      `/contracts/requests/finance-history/customer/${occurrenceId}`,
    );
    return data;
  },

  async getInspectorFinanceHistoryDetail(occurrenceId: string): Promise<OccurrenceFinanceHistoryDetail> {
    const { data } = await api.get<OccurrenceFinanceHistoryDetail>(
      `/contracts/requests/finance-history/inspector/${occurrenceId}`,
    );
    return data;
  },

  async listAdminInvoices(): Promise<AdminInvoice[]> {
    const { data } = await api.get<AdminInvoice[]>('/contracts/requests/finance-history/admin/invoices');
    return data;
  },

  async listManagerFinanceHistory(
    page = 0,
    size = 20,
    scope?: 'REVENUE' | 'PAYOUTS' | 'CASH',
    filters?: FinanceHistoryFilters & {sort?:string; min?:string; max?:string; proof?:string},
  ): Promise<ManagerFinanceHistoryPage> {
    const q = new URLSearchParams({ page: String(page), size: String(size) });
    if (scope === 'CASH') {
      for(const [key,value] of Object.entries(filters ?? {})) if(value && value!=='ALL') q.set(key,value);
      const {data}=await api.get<ManagerFinanceHistoryPage>(`/contracts/requests/finance-history/ledger?${q}`);
      const entries=data.movements ?? [];
      return {...data,content:entries.flatMap(e=>e.item?[e.item]:[]),contractDeposits:entries.flatMap(e=>e.deposit?[e.deposit]:[])};
    }
    if (scope) q.set('scope', scope);
    if (filters?.status && filters.status !== 'ALL') q.set('status', filters.status);
    if (filters?.kind && filters.kind !== 'ALL') q.set('kind', filters.kind);
    if (filters?.method && filters.method !== 'ALL') q.set('method', filters.method);
    if (filters?.search?.trim()) q.set('search', filters.search.trim());
    if (filters?.from) q.set('from', filters.from);
    if (filters?.to) q.set('to', filters.to);
    const { data } = await api.get<ManagerFinanceHistoryPage>(
      `/contracts/requests/finance-history/manager?${q.toString()}`,
    );
    return data;
  },

  async listGatewayTransactions(params: {
    page?: number;
    size?: number;
    gateway?: string;
    status?: string;
    orderCode?: number;
    from?: string;
    to?: string;
    search?: string;
  } = {}): Promise<GatewayTransactionPage> {
    const q = new URLSearchParams({
      page: String(params.page ?? 0),
      size: String(params.size ?? 25),
    });
    if (params.gateway && params.gateway !== 'ALL') q.set('gateway', params.gateway);
    if (params.status && params.status !== 'ALL') q.set('status', params.status);
    if (params.orderCode != null) q.set('orderCode', String(params.orderCode));
    if (params.from) q.set('from', params.from);
    if (params.to) q.set('to', params.to);
    if (params.search?.trim()) q.set('search', params.search.trim());
    const { data } = await api.get<GatewayTransactionPage>(
      `/finance/gateway-transactions?${q.toString()}`,
    );
    return data;
  },

  async getManagerFinanceHistoryDetail(occurrenceId: string): Promise<OccurrenceFinanceHistoryDetail> {
    const { data } = await api.get<OccurrenceFinanceHistoryDetail>(
      `/contracts/requests/finance-history/manager/${occurrenceId}`,
    );
    return data;
  },

  async getCollection(requestId: string, occurrenceId: string): Promise<CollectionDetails> {
    const { data } = await api.get<CollectionDetails>(
      `/contracts/requests/${requestId}/occurrences/${occurrenceId}/collection`,
    );
    return data;
  },

  async saveCollectionPlan(requestId: string, occurrenceId: string, plan: CollectionPlan): Promise<CollectionDetails> {
    const { data } = await api.post<CollectionDetails>(
      `/contracts/requests/${requestId}/occurrences/${occurrenceId}/collection`, plan,
    );
    return data;
  },

  async getOccurrenceFinance(requestId: string, occurrenceId: string): Promise<OccurrenceFinanceDetails> {
    const { data } = await api.get<OccurrenceFinanceDetails>(
      `/contracts/requests/${requestId}/occurrences/${occurrenceId}/finance`,
    );
    return data;
  },

  async confirmOccurrencePayment(
    requestId: string,
    occurrenceId: string,
    input: { paymentReference: string; amount: number },
  ): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/occurrences/${occurrenceId}/confirm-payment`,
      input,
    );
    return data;
  },

  async cancelUnpaidPaymentOrder(
    requestId: string,
    occurrenceId: string,
  ): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/occurrences/${occurrenceId}/cancel-unpaid-order`,
    );
    return data;
  },

  async refundReview(requestId: string, occurrenceId: string) {
    const { data } = await api.get<{
      days: number;
      deadline: string | null;
      amount: number;
      eligible: boolean;
      inspectorPaid: boolean | null;
      history: Array<{
        id: string;
        status: 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'REFUNDED';
        amount: number;
        requestReference: string;
        requestedAt: string;
        reason: string;
        rejection: string | null;
        transferReference: string | null;
      }>;
    }>(`/contracts/requests/${requestId}/occurrences/${occurrenceId}/refunds`);
    return data;
  },

  async requestFullRefund(requestId: string, occurrenceId: string, reason: string, files: File[]) {
    const body = new FormData();
    body.append('reason', reason);
    files.forEach(file => body.append('files', file));
    return api.post<string>(`/contracts/requests/${requestId}/occurrences/${occurrenceId}/refunds/request`, body);
  },

  async approveRefund(requestId: string, occurrenceId: string, refundId: string) {
    return api.post<string>(`/contracts/requests/${requestId}/occurrences/${occurrenceId}/refunds/${refundId}/approve`);
  },

  async completeOccurrenceRefund(requestId: string, occurrenceId: string, refundId: string, input: {
    proof: import('../components/TransferReceipt').TransferProof; inspectorPayoutReduction: number; platformCommissionAdjustment: number;
    platformAbsorbedAmount: number;
    externalReference: string;
  }): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/occurrences/${occurrenceId}/refunds/${refundId}/complete`, input);
    return data;
  },

  async cancelOccurrenceRefund(requestId: string, occurrenceId: string, refundId: string, reason: string): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/occurrences/${occurrenceId}/refunds/${refundId}/cancel`, { reason });
    return data;
  },

  async reconcileRefundAllocation(requestId: string, occurrenceId: string, refundId: string, input: {
    inspectorReceivableAmount: number; platformAbsorbedPlanAmount: number;
    inspectorPayoutReduction: number; platformCommissionAdjustment: number;
    platformAbsorbedAmount: number;
    reconciliationReference: string; note: string;
  }): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/occurrences/${occurrenceId}/refunds/${refundId}/reconcile-allocation`, input);
    return data;
  },

  async recordReceivableRecovery(requestId: string, occurrenceId: string, receivableId: string, input: {
    amount: number; externalReference: string; note: string;
  }): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/occurrences/${occurrenceId}/receivables/${receivableId}/recover`, input);
    return data;
  },

  async recordOccurrencePayoutAdvance(
    requestId: string,
    occurrenceId: string,
    input: { proof: import('../components/TransferReceipt').TransferProof; amount: number; payoutReference: string; reason: string },
  ): Promise<OccurrenceFinanceDetails> {
    const { data } = await api.post<OccurrenceFinanceDetails>(
      `/contracts/requests/${requestId}/occurrences/${occurrenceId}/payout-advance`,
      input,
    );
    return data;
  },

  async recordOccurrencePayout(
    requestId: string,
    occurrenceId: string,
    input: { proof?: import('../components/TransferReceipt').TransferProof; payoutReference: string },
  ): Promise<ServiceRequest> {
    const { data } = await api.post<ServiceRequest>(
      `/contracts/requests/${requestId}/occurrences/${occurrenceId}/record-payout`,
      input,
    );
    return data;
  },

  async createOccurrenceSepayPayoutLink(
    requestId: string,
    occurrenceId: string,
  ): Promise<{
    orderCode: number;
    amount: number;
    paymentLinkId: string;
    checkoutUrl: string;
    qrCode: string;
  }> {
    const { data } = await api.post<{
      orderCode: number;
      amount: number;
      paymentLinkId: string;
      checkoutUrl: string;
      qrCode: string;
    }>(`/contracts/requests/${requestId}/occurrences/${occurrenceId}/sepay/create-payout-link`);
    return data;
  },

  async listPartnerInspectors(): Promise<PartnerInspector[]> {
    const { data } = await api.get<PartnerInspector[]>('/contracts/partners/inspectors');
    return data;
  },

  async listServiceManagers(): Promise<ServiceManagerOption[]> {
    const { data } = await api.get<ServiceManagerOption[]>('/contracts/requests/managers');
    return data;
  },

  async registerPartnerInspector(inspectorUserId: string): Promise<PartnerInspector> {
    const { data } = await api.post<PartnerInspector>('/contracts/partners/inspectors', {
      inspectorUserId,
    });
    return data;
  },

  async listPartnerDrones(): Promise<PartnerDrone[]> {
    const { data } = await api.get<PartnerDrone[]>('/contracts/partners/drones');
    return data;
  },

  async listPartnerDronesPaged(params: {
    page?: number;
    pageSize?: number;
    search?: string | undefined;
  }): Promise<PartnerDronePage> {
    const { data } = await api.get<PartnerDronePage>('/contracts/partners/drones/paged', {
      params,
    });
    return data;
  },

  async registerPartnerDrone(droneId: string): Promise<PartnerDrone> {
    const { data } = await api.post<PartnerDrone>('/contracts/partners/drones', { droneId });
    return data;
  },
};

export interface InspectionChatMessage {
  id: string;
  inspectionId: string;
  authorUserId: string;
  authorName?: string | null;
  authorRole?: string | null;
  body: string;
  readAt?: string | null;
  createdAt: string;
  attachments?: ServiceRequestMessageAttachment[];
}

export interface InspectionChatThread {
  inspectionId: string;
  assetId: string;
  assetName: string;
  status: string;
  assignmentStatus: string;
  plannedStartAt: string | null;
  plannedEndAt: string | null;
  counterpartUserId: string | null;
  counterpartName: string;
  counterpartRole: string;
  counterpartAvatarUrl: string | null;
  messages: InspectionChatMessage[];
}

export const inspectionChatApi = {
  async listThreads(): Promise<InspectionChatThread[]> {
    const { data } = await api.get<InspectionChatThread[]>('/inspections/messages/threads');
    return data;
  },

  async getThread(inspectionId: string): Promise<InspectionChatThread> {
    const { data } = await api.get<InspectionChatThread>(`/inspections/${inspectionId}/messages`);
    return data;
  },

  async postMessage(
    inspectionId: string,
    input: { body: string; files?: File[] },
  ): Promise<InspectionChatThread> {
    const formData = new FormData();
    if (input.body.trim()) {
      formData.append('body', input.body.trim());
    }
    for (const file of input.files ?? []) {
      formData.append('files', file);
    }
    const { data } = await api.post<InspectionChatThread>(
      `/inspections/${inspectionId}/messages`,
      formData,
    );
    return data;
  },

  async markMessagesRead(inspectionId: string): Promise<InspectionChatThread> {
    const { data } = await api.post<InspectionChatThread>(
      `/inspections/${inspectionId}/messages/read`,
    );
    return data;
  },
};

export interface PartnerChatMessage {
  id: string;
  requestId: string;
  inspectorId: string;
  authorUserId: string;
  authorName?: string | null;
  authorRole?: string | null;
  body: string;
  readAt?: string | null;
  createdAt: string;
  attachments?: ServiceRequestMessageAttachment[];
}

export interface PartnerChatThread {
  requestId: string;
  inspectorId: string;
  managerId: string | null;
  ownerCustomerId: string;
  customerName?: string | null;
  assetId: string;
  assetName: string;
  assetCode?: string | null;
  requestDescription: string;
  requestStatus: string;
  counterpartUserId: string | null;
  counterpartName: string;
  counterpartRole: string;
  counterpartAvatarUrl: string | null;
  occurrenceCount: number;
  nextPlannedStartAt: string | null;
  nextPlannedEndAt: string | null;
  messages: PartnerChatMessage[];
}

export const partnerChatApi = {
  async listThreads(): Promise<PartnerChatThread[]> {
    const { data } = await api.get<PartnerChatThread[]>('/contracts/partner-messages/threads');
    return data;
  },

  async getThread(requestId: string, inspectorId: string): Promise<PartnerChatThread> {
    const { data } = await api.get<PartnerChatThread>(
      `/contracts/partner-messages/${requestId}/inspectors/${inspectorId}`,
    );
    return data;
  },

  async postMessage(
    requestId: string,
    inspectorId: string,
    input: { body: string; files?: File[] },
  ): Promise<PartnerChatThread> {
    const formData = new FormData();
    if (input.body.trim()) {
      formData.append('body', input.body.trim());
    }
    for (const file of input.files ?? []) {
      formData.append('files', file);
    }
    const { data } = await api.post<PartnerChatThread>(
      `/contracts/partner-messages/${requestId}/inspectors/${inspectorId}`,
      formData,
    );
    return data;
  },

  async markMessagesRead(requestId: string, inspectorId: string): Promise<PartnerChatThread> {
    const { data } = await api.post<PartnerChatThread>(
      `/contracts/partner-messages/${requestId}/inspectors/${inspectorId}/read`,
    );
    return data;
  },
};
