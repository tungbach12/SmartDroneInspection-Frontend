import { api } from '@/shared/api/client';
export type Transfer = {
  id: string;
  requestId: string;
  amount: number;
  reference: string;
  confirmedAt: string;
};
type Summary = {
  enabled: boolean;
  totalValue: number;
  totalPaid: number;
  totalDue: number;
  future: number;
  refunded: number;
  net: number;
  difference: number;
  orderCount: number;
  transfers: Transfer[];
};
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  contractApi,
  contractQueryKeys,
  type ContractDepositHistoryItem,
  type OccurrenceFinanceHistoryItem,
  type ServiceRequest,
} from '../../api/contractApi';
import { buildConsolidatedOrders } from './OrderReconciliationPanel';

export function useCustomerBilling(enabled = true) {
  const summaryQuery = useQuery({
    queryKey: ['finance-history', 'customer', 'summary'],
    enabled,
    queryFn: async () => (await api.get<Summary>('/customer/billing/summary')).data,
    refetchInterval: 60000,
  });
  const historyQuery = useQuery({
    queryKey: ['finance-history', 'customer', 'unified'],
    enabled,
    queryFn: async () => {
      const first = await contractApi.listCustomerFinanceHistory(0, 100);
      const content = [...(first.content ?? [])];
      for (let page = 1; page * 100 < first.totalElements; page++)
        content.push(...(await contractApi.listCustomerFinanceHistory(page, 100)).content);
      return { ...first, content };
    },
  });

  const requestsQuery = useQuery({
    queryKey: contractQueryKeys?.requests ? contractQueryKeys.requests() : ['contracts', 'requests'],
    enabled: enabled && typeof contractApi.listRequests === 'function',
    queryFn: async () => (await contractApi.listRequests()) ?? [],
  });

  const items = historyQuery.data?.content ?? null;
  const contractDeposits: ContractDepositHistoryItem[] = useMemo(
    () => historyQuery.data?.contractDeposits ?? [],
    [historyQuery.data?.contractDeposits],
  );
  const pendingItems: OccurrenceFinanceHistoryItem[] = useMemo(
    () => historyQuery.data?.pendingItems ?? [],
    [historyQuery.data?.pendingItems],
  );
  const serviceRequests: ServiceRequest[] = useMemo(
    () => (Array.isArray(requestsQuery.data) ? requestsQuery.data : []),
    [requestsQuery.data],
  );

  const consolidatedOrders = useMemo(
    () =>
      buildConsolidatedOrders({
        requests: serviceRequests,
        deposits: contractDeposits,
        customerSettlements: items ?? [],
        customerPending: pendingItems,
      }),
    [contractDeposits, items, pendingItems, serviceRequests],
  );

  const inspectionIdByOccurrenceId = useMemo(() => {
    const map = new Map<string, string>();
    for (const req of serviceRequests) {
      for (const occ of req.occurrences ?? []) {
        if (occ.id && occ.inspectionId) {
          map.set(occ.id, occ.inspectionId);
        }
      }
    }
    return map;
  }, [serviceRequests]);

  const pendingDepositRequests = useMemo(() => {
    const orders = new Map(consolidatedOrders.map((order) => [order.requestId, order]));
    return serviceRequests.flatMap((req) => {
      const order = orders.get(req.id);
      if (
        req.status === 'CANCELLED' ||
        req.depositStatus !== 'PENDING' ||
        order?.depositStatus !== 'PENDING' ||
        order.depositAmount <= 0
      ) {
        return [];
      }
      return [{ ...req, depositAmount: order.depositAmount }];
    });
  }, [consolidatedOrders, serviceRequests]);

  const kpiMetrics = useMemo(() => {
    const totalDue =
      pendingItems.reduce((sum, item) => sum + (item.amount ?? 0), 0) +
      pendingDepositRequests.reduce((sum, req) => sum + req.depositAmount, 0);
    if (consolidatedOrders.length > 0) {
      const totalValue = consolidatedOrders.reduce((s, o) => s + o.contractTotal, 0);
      const totalPaid = consolidatedOrders.reduce((s, o) => s + o.totalPaidToDate, 0);
      return { totalValue, totalPaid, totalDue, orderCount: consolidatedOrders.length };
    }
    const depPaid = contractDeposits.reduce((s, d) => s + (d.amount ?? 0), 0);
    const settledPaid = (items ?? []).reduce((s, i) => s + (i.amount ?? 0), 0);
    return {
      totalValue: depPaid + settledPaid + totalDue,
      totalPaid: depPaid + settledPaid,
      totalDue,
      orderCount: contractDeposits.length,
    };
  }, [consolidatedOrders, contractDeposits, items, pendingDepositRequests, pendingItems]);

  const pendingBalances = useMemo(
    () =>
      pendingItems.map((item) => {
        const inspectionId = item.inspectionId ?? inspectionIdByOccurrenceId.get(item.occurrenceId);
        return {
          ...item,
          inspectionId,
          overdue: Boolean(item.paymentOverdue || item.status === 'OVERDUE'),
          checkoutTarget: inspectionId
            ? `/client/inspections/${inspectionId}/settlement`
            : `/client/contracts?requestId=${item.requestId}`,
        };
      }),
    [pendingItems, inspectionIdByOccurrenceId],
  );

  return {
    items,
    contractDeposits,
    pendingItems,
    pendingBalances,
    serviceRequests,
    pendingDepositRequests,
    inspectionIdByOccurrenceId,
    summary: summaryQuery.data,
    summaryUnavailable: summaryQuery.isError,
    kpiMetrics: summaryQuery.data ?? kpiMetrics,
    loading: historyQuery.isLoading || requestsQuery.isLoading,
    billingError: historyQuery.error ?? requestsQuery.error,
    refetchBilling: () =>
      Promise.all([summaryQuery.refetch(), historyQuery.refetch(), requestsQuery.refetch()]),
  };
}
