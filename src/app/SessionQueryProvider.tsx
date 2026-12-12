import { useState, type PropsWithChildren } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from '@/features/auth/store/authStore';

export function SessionQueryProvider({ children }: PropsWithChildren) {
  const scope = useAuthStore(({ status, userId, roles }) =>
    status === 'authenticated' && userId ? `${userId}:${roles.join(',')}` : 'anonymous',
  );

  return <SessionCache key={scope}>{children}</SessionCache>;
}

function SessionCache({ children }: PropsWithChildren) {
  const [queryClient] = useState(
    () => new QueryClient({
      defaultOptions: {
        queries: { staleTime: 30_000, refetchOnWindowFocus: false },
      },
    }),
  );

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
