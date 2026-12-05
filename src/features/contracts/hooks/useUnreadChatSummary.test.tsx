import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { PortalId } from '@/app/permissions/accessPolicy';
import { useAuthStore, type Role } from '@/features/auth/store/authStore';
import { contractApi, inspectionChatApi, partnerChatApi, contractQueryKeys } from '../api/contractApi';
import { inspectionChatQueryKeys, partnerChatQueryKeys, useUnreadChatSummary } from './useContracts';

function signIn(id: string, role: Role) {
  useAuthStore.getState().setSession({
    accessToken: 'test-token',
    user: { id, email: `${id}@test.local`, fullName: id, roles: [role] },
  });
}

function message(authorUserId: string, body: string, readAt?: string) {
  return { authorUserId, body, readAt, createdAt: '2026-12-05T01:00:00Z' };
}

afterEach(() => {
  cleanup();
  useAuthStore.getState().clearSession();
  vi.restoreAllMocks();
});

it('keeps unread counts and previews scoped when an Inspector switches to a Customer account', () => {
  vi.spyOn(contractApi, 'listRequests').mockResolvedValue([]);
  vi.spyOn(inspectionChatApi, 'listThreads').mockResolvedValue([]);
  const listPartnerThreads = vi.spyOn(partnerChatApi, 'listThreads').mockResolvedValue([]);
  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  const partnerThread = {
    requestId: 'partner-1', inspectorId: 'inspector-1', managerId: 'manager-1',
    messages: [message('manager-1', 'Private dispatch instructions')],
  };
  queryClient.setQueryData(partnerChatQueryKeys.threads('inspector-1'), [partnerThread]);
  queryClient.setQueryData(partnerChatQueryKeys.threads('customer-1'), [partnerThread]);
  queryClient.setQueryData(inspectionChatQueryKeys.threads('inspector-1'), [{
    inspectionId: 'another-inspection', counterpartRole: 'CUSTOMER', counterpartUserId: 'another-customer',
    messages: [message('another-customer', 'Different customer conversation')],
  }]);
  queryClient.setQueryData(inspectionChatQueryKeys.threads('customer-1'), [{
    inspectionId: 'owned-inspection', counterpartRole: 'INSPECTOR', counterpartUserId: 'inspector-1',
    messages: [
      message('inspector-1', 'Customer site update'),
      message('manager-1', 'Unrelated author'),
      message('inspector-1', 'Already read', '2026-12-05T02:00:00Z'),
    ],
  }]);
  queryClient.setQueryData(contractQueryKeys.requestList('customer-1'), [{
    id: 'own-request', ownerCustomerId: 'customer-1', assignedManagerId: 'manager-1',
    messages: [message('manager-1', 'Customer quotation')],
  }, {
    id: 'someone-elses-request', ownerCustomerId: 'another-customer', assignedManagerId: 'manager-1',
    messages: [message('manager-1', 'Different customer quotation')],
  }]);

  signIn('inspector-1', 'INSPECTOR');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result, rerender } = renderHook(
    ({ portal }: { portal: PortalId }) => useUnreadChatSummary(portal),
    { wrapper, initialProps: { portal: 'operations' } },
  );
  expect(result.current.totalUnread).toBe(2);
  expect(result.current.items.map((item) => item.latestMessageBody)).toEqual([
    'Different customer conversation', 'Private dispatch instructions',
  ]);

  act(() => signIn('customer-1', 'CUSTOMER'));
  rerender({ portal: 'client' });
  expect(result.current.totalUnread).toBe(2);
  expect(result.current.items.map((item) => [item.channel, item.latestMessageBody])).toEqual([
    ['requests', 'Customer quotation'], ['inspections', 'Customer site update'],
  ]);
  expect(listPartnerThreads).not.toHaveBeenCalled();
  queryClient.clear();
});
