import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/features/auth/store/authStore';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { dashboardApi, type DashboardAnalytics } from '../api/dashboardApi';

export const dashboardKeys = {
  all: ['dashboard'] as const,
  analytics: (userId?: string | null, role?: string, locale?: string) =>
    [...dashboardKeys.all, 'analytics', userId ?? 'anonymous', role ?? 'default', locale ?? 'en'] as const,
};

export function useDashboardAnalytics(role?: string) {
  const userId = useAuthStore((s) => s.userId);
  const { locale } = useLocale();
  return useQuery<DashboardAnalytics>({
    queryKey: dashboardKeys.analytics(userId, role, locale),
    queryFn: () => dashboardApi.getAnalytics(role),
    staleTime: 5_000,
  });
}
