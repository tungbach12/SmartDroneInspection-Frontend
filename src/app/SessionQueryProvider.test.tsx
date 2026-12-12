import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useAuthStore } from '@/features/auth/store/authStore';
import { SessionQueryProvider } from './SessionQueryProvider';

function signIn(id: string) {
  useAuthStore.getState().setSession({
    accessToken: 'test-token',
    user: { id, email: `${id}@example.com`, fullName: id, roles: ['CUSTOMER'] },
  });
}

afterEach(() => {
  cleanup();
  useAuthStore.getState().clearSession();
});

it('does not reuse a previous account’s MF4 finance cache', () => {
  const financeKey = ['finance-history', 'customer', 0];
  let activeClient: QueryClient | undefined;
  function CacheObserver() {
    activeClient = useQueryClient();
    return null;
  }

  signIn('customer-a');
  render(
    <SessionQueryProvider>
      <CacheObserver />
    </SessionQueryProvider>,
  );
  const firstClient = activeClient!;
  firstClient.setQueryData(financeKey, { amount: 7000000 });

  act(() => signIn('customer-b'));

  expect(activeClient?.getQueryData(financeKey)).toBeUndefined();
  expect(activeClient).not.toBe(firstClient);
});
