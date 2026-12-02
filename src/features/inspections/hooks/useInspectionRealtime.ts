import { useContext, useEffect, useRef } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { useAuthStore } from '@/features/auth/store/authStore';
import { inspectionApi } from '../api/inspectionApi';
import { inspectionKeys } from './useInspections';

export type InspectionRealtimeEventName =
  | 'REPORT_ACCEPTED'
  | 'PAYMENT_SETTLED'
  | 'PAYOUT_SETTLED'
  | 'REPORT_PUBLISHED'
  | 'REPORT_SUBMITTED'
  | 'REPORT_RETURNED'
  | string;

export interface InspectionRealtimeEventPayload {
  type: 'INSPECTION_EVENT';
  event: InspectionRealtimeEventName;
  inspectionId: string;
  timestamp?: string;
  paymentMethod?: string;
  paymentReference?: string;
  amount?: number;
  payoutMethod?: string;
  payoutReference?: string;
  netPayoutAmount?: number;
  paymentDueAt?: string;
}

export interface UseInspectionRealtimeOptions {
  inspectionId?: string | null | undefined;
  managerFeed?: boolean;
  enabled?: boolean;
  onEvent?: ((payload: InspectionRealtimeEventPayload) => void) | undefined;
}

function buildWebSocketUrl(ticket: string): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/api/v1/ws/inspections?ticket=${encodeURIComponent(ticket)}`;
}

/**
 * Maintains an authenticated native WebSocket subscription to inspection settlement and workflow
 * updates so Customer payment transitions immediately refresh Manager and Customer views without
 * waiting on polling or manual reloads.
 */
export function useInspectionRealtime({
  inspectionId,
  managerFeed = false,
  enabled = true,
  onEvent,
}: UseInspectionRealtimeOptions) {
  const queryClient = useContext(QueryClientContext);
  const isAuthenticated = useAuthStore(
    (state) => state.status === 'authenticated' && Boolean(state.accessToken),
  );
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    const wantsInspection = Boolean(inspectionId);
    if (!enabled || !isAuthenticated || (!wantsInspection && !managerFeed)) {
      return undefined;
    }
    if (
      typeof window === 'undefined' ||
      typeof WebSocket === 'undefined' ||
      typeof inspectionApi?.issueRealtimeWsTicket !== 'function'
    ) {
      return undefined;
    }

    let disposed = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let retryAttempt = 0;

    const clearTimers = () => {
      if (reconnectTimer != null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (pingTimer != null) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
    };

    const scheduleReconnect = () => {
      if (disposed) return;
      clearTimers();
      const delayMs = Math.min(1000 * 2 ** retryAttempt, 10_000);
      retryAttempt = Math.min(retryAttempt + 1, 4);
      reconnectTimer = window.setTimeout(() => {
        void connect();
      }, delayMs);
    };

    const connect = async () => {
      if (disposed) return;
      try {
        const ticketRes = await inspectionApi.issueRealtimeWsTicket();
        if (disposed || !ticketRes?.ticket) {
          return;
        }
        const ws = new WebSocket(buildWebSocketUrl(ticketRes.ticket));
        socket = ws;

        ws.addEventListener('open', () => {
          if (disposed) {
            ws.close();
            return;
          }
          retryAttempt = 0;
          if (wantsInspection && inspectionId) {
            ws.send(JSON.stringify({ type: 'SUBSCRIBE_INSPECTION', inspectionId }));
          }
          if (managerFeed) {
            ws.send(JSON.stringify({ type: 'SUBSCRIBE_MANAGER_FEED' }));
          }
          pingTimer = window.setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'PING' }));
            }
          }, 25_000);
        });

        ws.addEventListener('message', (event) => {
          if (disposed || typeof event.data !== 'string') return;
          let parsed: unknown;
          try {
            parsed = JSON.parse(event.data);
          } catch {
            return;
          }
          if (
            !parsed ||
            typeof parsed !== 'object' ||
            (parsed as { type?: string }).type !== 'INSPECTION_EVENT'
          ) {
            return;
          }
          const payload = parsed as InspectionRealtimeEventPayload;
          const targetId = payload.inspectionId || inspectionId || '';
          if (queryClient) {
            if (targetId) {
              void queryClient.invalidateQueries({
                queryKey: ['inspections', targetId],
              });
              void queryClient.invalidateQueries({
                queryKey: inspectionKeys.detail(targetId),
              });
            }
            void queryClient.invalidateQueries({ queryKey: ['inspections', 'list'] });
            void queryClient.invalidateQueries({ queryKey: ['inspections', 'list-with-reports'] });
            void queryClient.invalidateQueries({ queryKey: ['contracts', 'requests'] });
            void queryClient.invalidateQueries({ queryKey: ['finance-history'] });
            void queryClient.invalidateQueries({ queryKey: ['notifications'] });
          }
          onEventRef.current?.(payload);
        });

        ws.addEventListener('close', () => {
          if (socket === ws) {
            socket = null;
          }
          scheduleReconnect();
        });

        ws.addEventListener('error', () => {
          if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
            ws.close();
          }
        });
      } catch {
        scheduleReconnect();
      }
    };

    void connect();

    return () => {
      disposed = true;
      clearTimers();
      if (socket) {
        if (
          socket.readyState === WebSocket.OPEN ||
          socket.readyState === WebSocket.CONNECTING
        ) {
          socket.close();
        }
        socket = null;
      }
    };
  }, [enabled, isAuthenticated, inspectionId, managerFeed, queryClient]);
}
