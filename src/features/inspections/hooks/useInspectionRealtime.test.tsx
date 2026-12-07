import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { useAuthStore } from '@/features/auth/store/authStore';
import { inspectionApi } from '../api/inspectionApi';
import { useInspectionRealtime } from './useInspectionRealtime';

class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static instances: MockWebSocket[] = [];

  readonly url: string;
  readyState = MockWebSocket.CONNECTING;
  sentMessages: string[] = [];
  private listeners = new Map<string, Array<(event: any) => void>>();

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }

  addEventListener(type: string, listener: (event: any) => void) {
    const existing = this.listeners.get(type) ?? [];
    existing.push(listener);
    this.listeners.set(type, existing);
  }

  send(data: string) {
    this.sentMessages.push(data);
  }

  close() {
    this.readyState = MockWebSocket.CLOSED;
  }

  emitOpen() {
    this.readyState = MockWebSocket.OPEN;
    for (const cb of this.listeners.get('open') ?? []) cb({});
  }

  emitMessage(data: unknown) {
    const raw = typeof data === 'string' ? data : JSON.stringify(data);
    for (const cb of this.listeners.get('message') ?? []) cb({ data: raw });
  }
}

describe('useInspectionRealtime', () => {
  const OriginalWebSocket = globalThis.WebSocket;

  beforeEach(() => {
    MockWebSocket.instances = [];
    vi.stubGlobal('WebSocket', MockWebSocket as unknown as typeof WebSocket);
    useAuthStore.getState().setSession({
      accessToken: 'jwt-test-token',
      user: {
        id: 'mgr-1',
        email: 'primary+manager1@test.com',
        fullName: 'Manager',
        roles: ['MANAGER'],
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    globalThis.WebSocket = OriginalWebSocket;
    vi.restoreAllMocks();
    useAuthStore.getState().clearSession();
  });

  it('requests a handshake ticket, subscribes, and invalidates queries on PAYMENT_SETTLED', async () => {
    const issueSpy = vi
      .spyOn(inspectionApi, 'issueRealtimeWsTicket')
      .mockResolvedValue({ ticket: 'ticket-abc-123', expiresInSeconds: 30 });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const onEvent = vi.fn();

    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    renderHook(
      () =>
        useInspectionRealtime({
          inspectionId: 'insp-42',
          managerFeed: true,
          onEvent,
        }),
      { wrapper },
    );

    await waitFor(() => {
      expect(issueSpy).toHaveBeenCalledTimes(1);
      expect(MockWebSocket.instances).toHaveLength(1);
    });

    const socket = MockWebSocket.instances[0]!;
    expect(socket.url).toContain('/api/v1/ws/inspections?ticket=ticket-abc-123');

    act(() => {
      socket.emitOpen();
    });

    expect(socket.sentMessages.map((m) => JSON.parse(m))).toEqual([
      { type: 'SUBSCRIBE_INSPECTION', inspectionId: 'insp-42' },
      { type: 'SUBSCRIBE_MANAGER_FEED' },
    ]);

    act(() => {
      socket.emitMessage({
        type: 'INSPECTION_EVENT',
        event: 'PAYMENT_SETTLED',
        inspectionId: 'insp-42',
        paymentMethod: 'SEPAY',
        amount: 8400000,
      });
    });

    expect(onEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'PAYMENT_SETTLED',
        inspectionId: 'insp-42',
      }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['inspections', 'insp-42'] });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['inspections', 'detail', 'insp-42'],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['inspections', 'list'] });
  });

  it('forwards TELEMETRY_UPDATED without invalidating inspection or finance queries', async () => {
    vi.spyOn(inspectionApi, 'issueRealtimeWsTicket').mockResolvedValue({
      ticket: 'ticket-tel-1',
      expiresInSeconds: 30,
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const onEvent = vi.fn();

    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(
      () =>
        useInspectionRealtime({
          inspectionId: 'insp-99',
          onEvent,
        }),
      { wrapper },
    );

    await waitFor(() => {
      expect(MockWebSocket.instances).toHaveLength(1);
    });

    const socket = MockWebSocket.instances[0]!;
    act(() => {
      socket.emitOpen();
    });
    expect(result.current.connected).toBe(true);

    act(() => {
      socket.emitMessage({
        type: 'INSPECTION_EVENT',
        event: 'TELEMETRY_UPDATED',
        inspectionId: 'insp-99',
        fieldSessionId: 'sess-1',
        connected: true,
        latitude: 10.7789,
        longitude: 106.7082,
        geofenceProximityBufferMeters: 75,
        airspaceProximity: {
          insideNoFlyZone: false,
          withinBuffer: false,
          insideRestrictedZone: false,
          distanceToNearestNoFlyMeters: 210,
          zoneCode: null,
          zoneName: null,
          zoneType: null,
          authority: null,
        },
      });
    });

    expect(onEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'TELEMETRY_UPDATED',
        latitude: 10.7789,
        geofenceProximityBufferMeters: 75,
      }),
    );
    expect(invalidateSpy).not.toHaveBeenCalled();
  });
});
