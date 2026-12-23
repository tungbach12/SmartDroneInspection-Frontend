import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/features/auth/store/authStore';
import { api } from '@/shared/api/client';

type Impact = {
  id: string;
  occurrence_id: string;
  occurrence_index: number;
  customer: string;
  project: string;
  decided_at: string;
  closed_at?: string;
  inspector_share: number;
  recovery: number;
  assessed: boolean;
  status: string;
};

export function useInspectorImpacts(enabled = true) {
  const userId = useAuthStore((state) => state.userId);
  return useQuery({
    queryKey: ['refund-impacts', userId],
    queryFn: async () => (await api.get<Impact[]>('/refund-requests/impacts')).data,
    enabled: enabled && !!userId,
    refetchInterval: enabled ? 15000 : false,
    staleTime: 5000,
  });
}
