import { useAuthStore } from '@/features/auth/store/authStore';
import { AdminFinanceOversightPage } from '../components/finance/AdminFinanceOversightPage';
import { CustomerBillingPage } from '../components/finance/CustomerBillingPage';
import { InspectorPayoutsPage } from '../components/finance/InspectorPayoutsPage';
import { ManagerFinanceHubPage } from '../components/finance/ManagerFinanceHubPage';

export default function FinanceHistoryPage({
  mode = 'revenue',
}: {
  mode?: 'revenue' | 'payouts' | undefined;
} = {}) {
  const roles = useAuthStore((state) => state.roles);

  if (roles.includes('INSPECTOR')) {
    return <InspectorPayoutsPage />;
  }

  if (roles.includes('MANAGER')) {
    return <ManagerFinanceHubPage mode={mode} />;
  }

  if (roles.includes('ADMIN')) {
    return <AdminFinanceOversightPage />;
  }

  return <CustomerBillingPage />;
}
