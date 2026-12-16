import { useMemo } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useAuthStore } from '@/features/auth/store/authStore';
import { canAccessMessageChannel, type MessageChannel, type PortalId } from '@/app/permissions/accessPolicy';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { useToastStore } from '@/shared/ui/Toast';
import {
  extractContractErrorText,
  localizeAutoRequestDescription,
  resolveRequestDisplayTitle,
} from '../shared/contractStage';
import {
  contractApi,
  contractQueryKeys,
  inspectionChatApi,
  partnerChatApi,
  type AssignOccurrenceInput,
  type CreateServiceRequestInput,
  type EvaluatePartnerCandidatesInput,
  type InspectionChatThread,
  type IssueServiceQuoteInput,
  type PartnerCandidate,
  type PartnerCapabilityOption,
  type PartnerChatThread,
  type ServiceRequest,
  type ServiceManagerOption,
} from '../api/contractApi';

export function useServiceRequestSchedulingPolicy(enabled = true) {
  return useQuery({
    queryKey: contractQueryKeys.schedulingPolicy(),
    queryFn: contractApi.getSchedulingPolicy,
    enabled,
    staleTime: 60_000,
  });
}

export function useServiceRequests(enabled = true, realtime = true) {
  const userId = useAuthStore((state) => state.userId);
  return useQuery({
    queryKey: contractQueryKeys.requestList(userId),
    queryFn: contractApi.listRequests,
    enabled,
    refetchInterval: realtime ? 3000 : false,
    refetchIntervalInBackground: false,
  });
}

export function useServiceRequest(requestId: string | undefined, realtime = true) {
  return useQuery({
    queryKey: contractQueryKeys.request(requestId ?? ''),
    queryFn: () => contractApi.getRequest(requestId as string),
    enabled: Boolean(requestId),
    refetchInterval: realtime ? 2500 : false,
    refetchIntervalInBackground: false,
  });
}

function useContractMutation<TInput, TOutput = ServiceRequest>(
  mutationFn: (input: TInput) => Promise<TOutput>,
  successMessage?: string,
  requestId?: string,
  extraInvalidateKeys?: readonly (readonly unknown[])[],
) {
  const queryClient = useQueryClient();
  const showToast = useToastStore((state) => state.showToast);
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      if (requestId) {
        await queryClient.invalidateQueries({ queryKey: contractQueryKeys.request(requestId) });
      }
      await queryClient.invalidateQueries({ queryKey: contractQueryKeys.requests() });
      if (extraInvalidateKeys?.length) {
        await Promise.all(
          extraInvalidateKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
        );
      }
      if (successMessage) {
        showToast(successMessage, 'success');
      }
    },
  });
}

export function useClaimServiceRequest() {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.userId);
  const showToast = useToastStore((state) => state.showToast);
  return useMutation({
    mutationFn: (requestId: string) => contractApi.claimRequest(requestId),
    onSuccess: async (updatedRequest) => {
      queryClient.setQueryData(contractQueryKeys.request(updatedRequest.id), updatedRequest);
      queryClient.setQueryData<ServiceRequest[]>(contractQueryKeys.requestList(userId), (old) => {
        if (!old) return old;
        return old.map((request) =>
          request.id === updatedRequest.id ? updatedRequest : request,
        );
      });
      await queryClient.invalidateQueries({ queryKey: contractQueryKeys.requests() });
      showToast('Service request assigned to you.', 'success');
    },
  });
}

export function useAdminReassignServiceRequest() {
  const queryClient = useQueryClient();
  const showToast = useToastStore((state) => state.showToast);
  return useMutation({
    mutationFn: ({ requestId, managerId }: { requestId: string; managerId: string }) =>
      contractApi.reassignRequest(requestId, managerId),
    onSuccess: async (updatedRequest) => {
      queryClient.setQueryData(contractQueryKeys.request(updatedRequest.id), updatedRequest);
      await queryClient.invalidateQueries({ queryKey: contractQueryKeys.requests() });
      showToast('Service request reassigned.', 'success');
    },
  });
}

export function useAdminUnassignServiceRequest() {
  const queryClient = useQueryClient();
  const showToast = useToastStore((state) => state.showToast);
  return useMutation({
    mutationFn: (requestId: string) => contractApi.unassignRequest(requestId),
    onSuccess: async (updatedRequest) => {
      queryClient.setQueryData(contractQueryKeys.request(updatedRequest.id), updatedRequest);
      await queryClient.invalidateQueries({ queryKey: contractQueryKeys.requests() });
      showToast('Service request unassigned.', 'success');
    },
  });
}

export function useCreateServiceRequest() {
  return useContractMutation<CreateServiceRequestInput>(
    contractApi.createRequest,
    'Inspection request submitted.',
  );
}

export function usePostRequestMessage(requestId: string) {
  return useContractMutation<string | { body: string; files: File[] }>(
    (input) =>
      typeof input === 'string'
        ? contractApi.postMessage(requestId, input)
        : contractApi.postMessage(requestId, input.body, input.files),
    undefined,
    requestId,
  );
}

export function useMarkMessagesRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (targetRequestId: string) => contractApi.markMessagesRead(targetRequestId),
    onMutate: () => useAuthStore.getState().userId,
    onSuccess: async (updatedRequest, _targetRequestId, userId) => {
      if (!userId || useAuthStore.getState().userId !== userId) return;
      const detailKey = contractQueryKeys.request(updatedRequest.id);
      const listKey = contractQueryKeys.requestList(userId);
      await Promise.all([
        queryClient.cancelQueries({ queryKey: detailKey }),
        queryClient.cancelQueries({ queryKey: listKey }),
      ]);
      if (useAuthStore.getState().userId !== userId) return;

      queryClient.setQueryData(detailKey, updatedRequest);
      queryClient.setQueryData<ServiceRequest[]>(listKey, (old) => {
        if (!old) return old;
        return old.map((r) => (r.id === updatedRequest.id ? updatedRequest : r));
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: detailKey }),
        queryClient.invalidateQueries({ queryKey: listKey }),
      ]);
    },
  });
}

export function usePartnerCapabilities() {
  return useQuery<PartnerCapabilityOption[]>({
    queryKey: [...contractQueryKeys.partners(), 'capabilities'],
    queryFn: contractApi.listPartnerCapabilities,
  });
}

export function useEvaluatePartnerCandidates(requestId: string) {
  return useMutation<PartnerCandidate[], Error, EvaluatePartnerCandidatesInput>({
    mutationFn: (input) => contractApi.evaluatePartnerCandidates(requestId, input),
  });
}

export function useUpdateServiceRequestInspectionItems(requestId: string) {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.userId);
  const showToast = useToastStore((state) => state.showToast);
  return useMutation({
    mutationFn: (inspectionItems: string[]) =>
      contractApi.updateInspectionItems(requestId, inspectionItems),
    onSuccess: async (updatedRequest) => {
      queryClient.setQueryData(contractQueryKeys.request(requestId), updatedRequest);
      queryClient.setQueryData<ServiceRequest[]>(contractQueryKeys.requestList(userId), (old) => {
        if (!old) return old;
        return old.map((item) => (item.id === updatedRequest.id ? updatedRequest : item));
      });
      await queryClient.invalidateQueries({ queryKey: contractQueryKeys.request(requestId) });
      await queryClient.invalidateQueries({ queryKey: contractQueryKeys.requests() });
      showToast('Inspection items saved.', 'success');
    },
  });
}

export function useIssueServiceQuote(requestId: string) {
  return useContractMutation<IssueServiceQuoteInput>(
    (input) => contractApi.saveQuote(requestId, input),
    'Quote saved.',
  );
}

export function useAcceptServiceQuote(requestId: string) {
  return useContractMutation<number>(
    (quoteRowVersion) => contractApi.acceptQuote(requestId, quoteRowVersion),
    'Quote accepted.',
    requestId,
  );
}

export function useUploadSignedContract(requestId: string) {
  return useContractMutation<File>(
    (file) => contractApi.uploadSignedContract(requestId, file),
    'Signed contract uploaded.',
  );
}

export function useDownloadSignedContract() {
  const showToast = useToastStore((state) => state.showToast);
  return useMutation({
    mutationFn: (requestId: string) => contractApi.downloadSignedContract(requestId),
    onError: () => showToast('Signed contract could not be downloaded.', 'error'),
  });
}

export function useContractDepositPolicy() {
  return useQuery({
    queryKey: [...contractQueryKeys.all, 'deposit-policy'],
    queryFn: () => contractApi.getDepositPolicy(),
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  });
}

export function useCreateDepositSepayLink(requestId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => contractApi.createDepositSepayLink(requestId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: contractQueryKeys.request(requestId) });
    },
  });
}

export function useMockConfirmDepositSepay(requestId: string) {
  return useContractMutation<void>(
    () => contractApi.mockConfirmDepositSepayPayment(requestId),
    'Contract deposit confirmed.',
    requestId,
    [['finance-history'], ['dashboard']],
  );
}

export function useCreateDepositVnPayUrl(requestId: string) {
  return useMutation({
    mutationFn: () => contractApi.createDepositVnPayUrl(requestId),
  });
}

export function useCancelUnpaidDepositOrder(requestId: string) {
  return useContractMutation<void>(
    () => contractApi.cancelUnpaidDepositOrder(requestId),
    'Pending deposit order cleared.',
    requestId,
  );
}

export function useDownloadDepositReceipt() {
  const showToast = useToastStore((state) => state.showToast);
  return useMutation({
    mutationFn: (requestId: string) => contractApi.downloadDepositReceipt(requestId),
    onError: () => showToast('Deposit receipt could not be downloaded.', 'error'),
  });
}

export function useAssignServiceOccurrence(requestId: string, occurrenceId: string) {
  return useContractMutation<AssignOccurrenceInput>(
    (input) => contractApi.assignOccurrence(requestId, occurrenceId, input),
    'Occurrence assigned.',
    requestId,
  );
}

export function useUnassignServiceOccurrence(requestId: string, occurrenceId: string) {
  return useContractMutation<void>(
    () => contractApi.unassignOccurrence(requestId, occurrenceId),
    'Assignment cancelled.',
    requestId,
    [['inspections']],
  );
}

/**
 * Reuses one already-confirmed Inspector/drone pair for the remaining unassigned occurrences.
 * Sequential on purpose: each occurrence is a separate dispatch with its own schedule-conflict
 * check, so failures must be reported per occurrence instead of being rolled back silently.
 */
export function useAssignRemainingOccurrences(requestId: string) {
  return useContractMutation<
    {
      occurrences: Array<{ id: string; plannedStartAt: string; plannedEndAt: string }>;
      inspectorId: string;
      droneId: string;
    },
    { assigned: number; failed: number; errors: string[] }
  >(
    async ({ occurrences, inspectorId, droneId }) => {
      let assigned = 0;
      let failed = 0;
      const errors: string[] = [];
      for (const occurrence of occurrences) {
        try {
          await contractApi.assignOccurrence(requestId, occurrence.id, {
            plannedStartAt: occurrence.plannedStartAt,
            plannedEndAt: occurrence.plannedEndAt,
            inspectorId,
            droneId,
          });
          assigned += 1;
        } catch (error) {
          failed += 1;
          errors.push(extractContractErrorText(error, 'Unable to assign occurrence.'));
        }
      }
      return { assigned, failed, errors };
    },
    undefined,
    requestId,
  );
}

export function useOccurrenceFinance(requestId: string, occurrenceId: string, enabled = true) {
  return useQuery({
    queryKey: [...contractQueryKeys.request(requestId), 'occurrences', occurrenceId, 'finance'],
    queryFn: () => contractApi.getOccurrenceFinance(requestId, occurrenceId),
    enabled: enabled && Boolean(requestId && occurrenceId),
    refetchInterval: enabled ? 3000 : false,
    refetchIntervalInBackground: false,
  });
}

export function useConfirmOccurrencePayment(requestId: string, occurrenceId: string) {
  return useContractMutation<{ paymentReference: string; amount: number }>(
    (input) => contractApi.confirmOccurrencePayment(requestId, occurrenceId, input),
    'Customer payment confirmed.',
    requestId,
  );
}

export function useCancelUnpaidPaymentOrder(requestId: string, occurrenceId: string) {
  return useContractMutation<void>(
    () => contractApi.cancelUnpaidPaymentOrder(requestId, occurrenceId),
    'Unpaid payment order cleared.',
    requestId,
  );
}

export function useCancelServiceRequest(requestId: string) {
  return useContractMutation<{ reason?: string }>(
    (input) => contractApi.cancelRequest(requestId, input.reason),
    'Service request cancelled.',
    requestId,
  );
}

export function useCancelServiceOccurrence(requestId: string, occurrenceId: string) {
  return useContractMutation<{ reason?: string }>(
    (input) => contractApi.cancelOccurrence(requestId, occurrenceId, input.reason),
    'Scheduled flight cancelled.',
    requestId,
  );
}

export function useInitiateOccurrenceRefund(requestId: string, occurrenceId: string) {
  return useContractMutation<{ amount: number; requestReference: string; reasonCode: string; serviceStage: string; reason: string; contractClauseReference: string; evidenceReference: string; inspectorReceivableAmount: number; platformAbsorbedAmount: number }>(
    (input) => contractApi.initiateOccurrenceRefund(requestId, occurrenceId, input),
    'Refund initiated; payout is held until the external transfer is confirmed.', requestId);
}

export function useCompleteOccurrenceRefund(requestId: string, occurrenceId: string, refundId: string) {
  return useContractMutation<{ inspectorPayoutReduction: number; platformCommissionAdjustment: number; platformAbsorbedAmount: number; externalReference: string }>(
    (input) => contractApi.completeOccurrenceRefund(requestId, occurrenceId, refundId, input),
    'External refund transfer recorded.', requestId);
}

export function useCancelOccurrenceRefund(requestId: string, occurrenceId: string, refundId: string) {
  return useContractMutation<{ reason: string }>(
    (input) => contractApi.cancelOccurrenceRefund(requestId, occurrenceId, refundId, input.reason),
    'Pending refund cancelled; payout hold recalculated.', requestId);
}

export function useReconcileRefundAllocation(requestId: string, occurrenceId: string, refundId: string) {
  return useContractMutation<{
    inspectorReceivableAmount: number; platformAbsorbedPlanAmount: number;
    inspectorPayoutReduction: number; platformCommissionAdjustment: number;
    platformAbsorbedAmount: number;
    reconciliationReference: string; note: string;
  }>((input) => contractApi.reconcileRefundAllocation(requestId, occurrenceId, refundId, input),
    'Legacy refund allocation reconciled.', requestId);
}

export function useRecordReceivableRecovery(requestId: string, occurrenceId: string, receivableId: string) {
  return useContractMutation<{ amount: number; externalReference: string; note: string }>(
    (input) => contractApi.recordReceivableRecovery(requestId, occurrenceId, receivableId, input),
    'Inspector receivable recovery recorded.', requestId);
}

export function useRecordOccurrencePayout(requestId: string, occurrenceId: string) {
  return useContractMutation<{ payoutReference: string }>(
    (input) => contractApi.recordOccurrencePayout(requestId, occurrenceId, input),
    'Inspector partner payout settled.',
    requestId,
  );
}

export function usePartnerInspectors(enabled = true) {
  return useQuery({
    queryKey: [...contractQueryKeys.partners(), 'inspectors'],
    queryFn: contractApi.listPartnerInspectors,
    enabled,
  });
}

export function useServiceManagers(enabled = true) {
  return useQuery<ServiceManagerOption[]>({
    queryKey: contractQueryKeys.serviceManagers(),
    queryFn: contractApi.listServiceManagers,
    enabled,
  });
}

export function usePartnerDrones(enabled = true) {
  return useQuery({
    queryKey: [...contractQueryKeys.partners(), 'drones'],
    queryFn: contractApi.listPartnerDrones,
    enabled,
  });
}

export function useRegisterPartnerInspector() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: contractApi.registerPartnerInspector,
    onSuccess: async () =>
      queryClient.invalidateQueries({ queryKey: [...contractQueryKeys.partners(), 'inspectors'] }),
  });
}

export function useRegisterPartnerDrone() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: contractApi.registerPartnerDrone,
    onSuccess: async () =>
      queryClient.invalidateQueries({ queryKey: [...contractQueryKeys.partners(), 'drones'] }),
  });
}

export interface UnreadChatNotification {
  channel: MessageChannel;
  requestId: string;
  inspectionId?: string;
  inspectorId?: string;
  requestDescription: string;
  unreadCount: number;
  latestMessageBody: string;
  latestMessageAuthor: string;
  latestMessageTime: string;
}

export const inspectionChatQueryKeys = {
  threads: (userId: string | null) => ['inspections', 'messages', userId, 'threads'] as const,
  thread: (userId: string | null, inspectionId: string) =>
    ['inspections', 'messages', userId, 'thread', inspectionId] as const,
};

export const partnerChatQueryKeys = {
  threads: (userId: string | null) => ['contracts', 'partner-messages', userId, 'threads'] as const,
  thread: (userId: string | null, requestId: string, inspectorId: string) =>
    ['contracts', 'partner-messages', userId, 'thread', requestId, inspectorId] as const,
};

export function useInspectionChatThreads(enabled = true, realtime = true) {
  const userId = useAuthStore((state) => state.userId);
  return useQuery({
    queryKey: inspectionChatQueryKeys.threads(userId),
    queryFn: inspectionChatApi.listThreads,
    enabled,
    refetchInterval: realtime ? 3000 : false,
    refetchIntervalInBackground: false,
  });
}

export function usePostInspectionMessage(inspectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { body: string; files?: File[] }) =>
      inspectionChatApi.postMessage(inspectionId, input),
    onMutate: () => useAuthStore.getState().userId,
    onSuccess: async (updatedThread: InspectionChatThread, _input, userId) => {
      if (!userId) return;
      queryClient.setQueryData(inspectionChatQueryKeys.thread(userId, updatedThread.inspectionId), updatedThread);
      await queryClient.invalidateQueries({ queryKey: inspectionChatQueryKeys.threads(userId) });
    },
  });
}

export function useMarkInspectionMessagesRead(inspectionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (targetId?: string) =>
      inspectionChatApi.markMessagesRead(targetId ?? inspectionId),
    onMutate: () => useAuthStore.getState().userId,
    onSuccess: async (updatedThread: InspectionChatThread, _target, userId) => {
      if (!userId) return;
      const listKey = inspectionChatQueryKeys.threads(userId);
      await queryClient.cancelQueries({ queryKey: listKey });
      queryClient.setQueryData(inspectionChatQueryKeys.thread(userId, updatedThread.inspectionId), updatedThread);
      queryClient.setQueryData<InspectionChatThread[]>(
        listKey,
        (prev) =>
          prev?.map((item) =>
            item.inspectionId === updatedThread.inspectionId ? updatedThread : item,
          ) ?? prev,
      );
    },
  });
}

export function usePartnerChatThreads(enabled = true, realtime = true) {
  const userId = useAuthStore((state) => state.userId);
  return useQuery({
    queryKey: partnerChatQueryKeys.threads(userId),
    queryFn: partnerChatApi.listThreads,
    enabled,
    refetchInterval: realtime ? 3000 : false,
    refetchIntervalInBackground: false,
  });
}

export function usePostPartnerMessage(requestId: string, inspectorId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { body: string; files?: File[] }) =>
      partnerChatApi.postMessage(requestId, inspectorId, input),
    onMutate: () => useAuthStore.getState().userId,
    onSuccess: async (updatedThread: PartnerChatThread, _input, userId) => {
      if (!userId) return;
      queryClient.setQueryData(
        partnerChatQueryKeys.thread(userId, updatedThread.requestId, updatedThread.inspectorId),
        updatedThread,
      );
      await queryClient.invalidateQueries({ queryKey: partnerChatQueryKeys.threads(userId) });
    },
  });
}

export function useMarkPartnerMessagesRead(requestId: string, inspectorId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (target?: { requestId: string; inspectorId: string }) =>
      partnerChatApi.markMessagesRead(
        target?.requestId ?? requestId,
        target?.inspectorId ?? inspectorId,
      ),
    onMutate: () => useAuthStore.getState().userId,
    onSuccess: async (updatedThread: PartnerChatThread, _target, userId) => {
      if (!userId) return;
      const listKey = partnerChatQueryKeys.threads(userId);
      await queryClient.cancelQueries({ queryKey: listKey });
      queryClient.setQueryData(
        partnerChatQueryKeys.thread(userId, updatedThread.requestId, updatedThread.inspectorId),
        updatedThread,
      );
      queryClient.setQueryData<PartnerChatThread[]>(
        listKey,
        (prev) =>
          prev?.map((item) =>
            item.requestId === updatedThread.requestId &&
            item.inspectorId === updatedThread.inspectorId
              ? updatedThread
              : item,
          ) ?? prev,
      );
    },
  });
}

export function useUnreadChatSummary(portal: PortalId) {
  const { locale, t } = useLocale();
  const currentUser = useAuthStore((state) => state.user);
  const status = useAuthStore((state) => state.status);
  const roles = useAuthStore((state) => state.roles);
  const isAuth = status === 'authenticated' && Boolean(currentUser);
  const canAccessContracts = isAuth && canAccessMessageChannel(portal, 'requests', roles);
  const canAccessInspectionChat = isAuth && canAccessMessageChannel(portal, 'inspections', roles);
  const canAccessPartnerChat = isAuth && canAccessMessageChannel(portal, 'partners', roles);
  const { data: requests = [] } = useServiceRequests(canAccessContracts, canAccessContracts);
  const { data: inspectionThreads = [] } = useInspectionChatThreads(
    canAccessInspectionChat,
    canAccessInspectionChat,
  );
  const { data: partnerThreads = [] } = usePartnerChatThreads(
    canAccessPartnerChat,
    canAccessPartnerChat,
  );

  return useMemo(() => {
    if (!isAuth || !currentUser) {
      return { totalUnread: 0, items: [] as UnreadChatNotification[] };
    }
    try {
      const items: UnreadChatNotification[] = [];
      let totalUnread = 0;

      (canAccessContracts ? requests : []).forEach((req) => {
        const managerId = req.assignedManagerId ?? req.serviceManager?.id;
        const isCustomer = portal === 'client';
        if ((isCustomer ? req.ownerCustomerId : managerId) !== currentUser.id) return;
        const counterpartId = isCustomer ? managerId : req.ownerCustomerId;
        const unreadIncoming = (req.messages || []).filter(
          (message) => message.authorUserId === counterpartId && !message.readAt,
        );
        const unreadForThis = unreadIncoming.length;

        if (unreadForThis > 0) {
          totalUnread += unreadForThis;
          const latestIncoming = unreadIncoming.at(-1);
          items.push({
            channel: 'requests',
            requestId: req.id,
            requestDescription: req.description
              ? resolveRequestDisplayTitle(req, locale)
              : req.assetName || t('Service request'),
            unreadCount: unreadForThis,
            latestMessageBody: latestIncoming?.body || '',
            latestMessageAuthor: latestIncoming?.authorName || 'Partner',
            latestMessageTime: latestIncoming?.createdAt || '',
          });
        }
      });

      (canAccessInspectionChat ? inspectionThreads : []).forEach((thread) => {
        const counterpartRole = portal === 'client' ? 'INSPECTOR' : 'CUSTOMER';
        if (thread.counterpartRole !== counterpartRole) return;
        const unreadIncoming = (thread.messages || []).filter(
          (message) => message.authorUserId === thread.counterpartUserId && !message.readAt,
        );
        const unreadForThis = unreadIncoming.length;

        if (unreadForThis > 0) {
          totalUnread += unreadForThis;
          const latestIncoming = unreadIncoming.at(-1);
          items.push({
            channel: 'inspections',
            requestId: thread.inspectionId,
            inspectionId: thread.inspectionId,
            requestDescription: thread.assetName || 'Inspection',
            unreadCount: unreadForThis,
            latestMessageBody: latestIncoming?.body || '',
            latestMessageAuthor: latestIncoming?.authorName || thread.counterpartName || 'Partner',
            latestMessageTime: latestIncoming?.createdAt || '',
          });
        }
      });

      (canAccessPartnerChat ? partnerThreads : []).forEach((thread) => {
        const isManager = portal === 'manager';
        if ((isManager ? thread.managerId : thread.inspectorId) !== currentUser.id) return;
        const counterpartId = isManager ? thread.inspectorId : thread.managerId;
        const unreadIncoming = (thread.messages || []).filter(
          (message) => message.authorUserId === counterpartId && !message.readAt,
        );
        const unreadForThis = unreadIncoming.length;

        if (unreadForThis > 0) {
          totalUnread += unreadForThis;
          const latestIncoming = unreadIncoming.at(-1);
          items.push({
            channel: 'partners',
            requestId: thread.requestId,
            inspectorId: thread.inspectorId,
            requestDescription:
              localizeAutoRequestDescription(thread.requestDescription, locale) ||
              thread.assetName ||
              t('Partner dispatch'),
            unreadCount: unreadForThis,
            latestMessageBody: latestIncoming?.body || '',
            latestMessageAuthor: latestIncoming?.authorName || thread.counterpartName || 'Partner',
            latestMessageTime: latestIncoming?.createdAt || '',
          });
        }
      });

      return { totalUnread, items };
    } catch {
      return { totalUnread: 0, items: [] as UnreadChatNotification[] };
    }
  }, [requests, inspectionThreads, partnerThreads, currentUser, isAuth, portal,
    canAccessContracts, canAccessInspectionChat, canAccessPartnerChat, locale, t]);
}
