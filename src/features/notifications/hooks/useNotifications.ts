import { useInspectorImpacts } from '@/features/contracts/api/useInspectorImpacts';
﻿import { useEffect, useRef } from 'react';
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useAuthStore } from '@/features/auth/store/authStore';
import { api } from '@/shared/api/client';
import { resolveSafeNotificationRoute } from '../utils/targetPath';
import {
  notificationApi,
  type NotificationFilters,
  type NotificationItem,
  type NotificationPageResponse,
} from '../api/notificationApi';

export const notificationKeys = {
  all: ['notifications'] as const,
  user: (userId: string | null) => ['notifications', userId] as const,
  lists: (userId: string | null) => ['notifications', userId, 'list'] as const,
  list: (userId: string | null, filters?: NotificationFilters) =>
    ['notifications', userId, 'list', filters ?? {}] as const,
  unreadCount: (userId: string | null) => ['notifications', userId, 'unread-count'] as const,
};

export function clearNotificationCache(queryClient: QueryClient): void {
  queryClient.removeQueries({ queryKey: notificationKeys.all });
}

export function useNotifications(
  filters?: NotificationFilters,
  options?: { enabled?: boolean },
) {
  const userId = useAuthStore((state) => state.userId);
  const status = useAuthStore((state) => state.status);
  const isEnabled =
    (options?.enabled ?? true) && status === 'authenticated' && Boolean(userId);

  const roles = useAuthStore((state) => state.roles);
  const userName = useAuthStore((state) => state.userName);
  const query = useQuery({
    queryKey: notificationKeys.list(userId, filters),
    queryFn: () => notificationApi.list(filters),
    enabled: isEnabled,
  });
  // Older refund notifications contain only the amount and a link to the review.
  const impactIds = new Map<string,string>();
  const byItem = new Map<string, string>();
  for (const item of query.data?.items ?? []) {
    if (!item.eventType.startsWith('REFUND_')) continue;
    const route = resolveSafeNotificationRoute(item.targetPath, null, roles);
    if (route?.startsWith('/operations/finance-history?')) {
      const review = new URLSearchParams(route.split('?')[1]).get('review');
      if (review) impactIds.set(item.id, review);
      continue;
    }
    if (!route || !/^\/(manager|client|admin)\/finance-history\?/.test(route)) continue;
    const review = new URLSearchParams(route.split('?')[1]).get('review');
    if (review) byItem.set(item.id, review);
  }
  const ids = [...new Set(byItem.values())];
  const contexts = useQueries({
    queries: ids.map((id) => ({
      queryKey: [...notificationKeys.user(userId), 'refund-context', id],
      enabled: isEnabled,
      staleTime: 300_000,
      retry: false,
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        const { data: review } = await api.get<{ request_id: string; description: string }>(
          '/refund-requests/' + id, { signal },
        );
        const { data: order } = await api.get<{ ownerCustomerName?: string; assetName?: string }>(
          '/contracts/requests/' + encodeURIComponent(review.request_id), { signal },
        );
        return {
          project: order.assetName?.trim() || review.description,
          customer: order.ownerCustomerName?.trim() || (roles.includes('CUSTOMER') ? userName : '') || '',
        };
      },
    })),
  });
  const impacts = useInspectorImpacts(isEnabled && impactIds.size > 0);
  if (!query.data || (!ids.length && !impactIds.size)) return query;
  const items = query.data.items.map((item) => {
    const impactId = impactIds.get(item.id);
    const impact = impactId && impacts.data?.find((row) => row.id === impactId);
    if (impact) return { ...item, refundContext: { project: impact.project, customer: impact.customer } };
    const id = byItem.get(item.id);
    const refundContext = id && contexts[ids.indexOf(id)]?.data;
    return refundContext ? { ...item, refundContext } : item;
  });
  return { ...query, data: { ...query.data, items } };
}

export function useNotificationUnreadCount(options?: {
  enabled?: boolean;
  refetchInterval?: number;
}) {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.userId);
  const status = useAuthStore((state) => state.status);
  const isEnabled =
    (options?.enabled ?? true) && status === 'authenticated' && Boolean(userId);

  const query = useQuery({
    queryKey: notificationKeys.unreadCount(userId),
    queryFn: () => notificationApi.getUnreadCount(),
    enabled: isEnabled,
    refetchInterval: options?.refetchInterval ?? 30_000,
  });

  const previousCountRef = useRef<number | undefined>(undefined);
  const currentCount = query.data?.unreadCount;
  useEffect(() => {
    if (currentCount === undefined) {
      previousCountRef.current = undefined;
      return;
    }
    if (previousCountRef.current !== undefined && previousCountRef.current !== currentCount) {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.lists(userId) });
    }
    previousCountRef.current = currentCount;
  }, [currentCount, queryClient, userId]);

  return query;
}

export function useMarkNotificationAsRead() {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.userId);

  return useMutation({
    mutationFn: (id: string) => notificationApi.markAsRead(id),
    onSuccess: (updated: NotificationItem) => {
      // Invalidate unread count so badge updates
      void queryClient.invalidateQueries({
        queryKey: notificationKeys.unreadCount(userId),
      });

      // Update matching item in all list queries for this user
      queryClient.setQueriesData<NotificationPageResponse>(
        { queryKey: notificationKeys.lists(userId) },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            items: old.items.map((item) =>
              item.id === updated.id
                ? {
                    ...item,
                    status: 'READ',
                    read: true,
                    readAt: updated.readAt ?? new Date().toISOString(),
                  }
                : item,
            ),
          };
        },
      );
    },
  });
}

export function useMarkAllNotificationsAsRead() {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.userId);

  return useMutation({
    mutationFn: () => notificationApi.markAllAsRead(),
    onSuccess: () => {
      const nowIso = new Date().toISOString();
      queryClient.setQueryData(notificationKeys.unreadCount(userId), { unreadCount: 0 });
      void queryClient.invalidateQueries({
        queryKey: notificationKeys.unreadCount(userId),
      });
      queryClient.setQueriesData<NotificationPageResponse>(
        { queryKey: notificationKeys.lists(userId) },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            items: old.items.map((item) =>
              item.read && item.status === 'READ'
                ? item
                : {
                    ...item,
                    status: 'READ',
                    read: true,
                    readAt: item.readAt ?? nowIso,
                  },
            ),
          };
        },
      );
      void queryClient.invalidateQueries({
        queryKey: notificationKeys.lists(userId),
      });
    },
  });
}

/**
 * Automatically clears notification query cache when the auth session changes or ends.
 */
export function useNotificationSessionSync(): void {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.userId);
  const status = useAuthStore((state) => state.status);

  useEffect(() => {
    if (status === 'anonymous' || !userId) {
      clearNotificationCache(queryClient);
    }
  }, [queryClient, status, userId]);
}
