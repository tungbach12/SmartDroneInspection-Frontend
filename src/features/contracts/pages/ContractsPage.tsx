import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, CircularProgress } from '@mui/material';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '@/features/auth/store/authStore';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { CustomerContractsView } from '../customer/CustomerContractsView';
import { useServiceRequest, useServiceRequests } from '../hooks/useContracts';
import { ManagerContractsView } from '../manager/ManagerContractsView';
import {
  extractContractErrorText,
  isContractDepositSatisfied,
} from '../shared/contractStage';

export default function ContractsPage() {
  const { t } = useLocale();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  const roles = useAuthStore((state) => state.roles);
  const isCustomer = roles.includes('CUSTOMER');
  const isManager = roles.includes('MANAGER');
  const isAdmin = roles.includes('ADMIN') || pathname.startsWith('/admin');

  const requests = useServiceRequests();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedRequestId = searchParams.get('requestId') ?? '';
  const depositParam = searchParams.get('deposit');
  const selectedRequest = useServiceRequest(selectedRequestId || undefined);
  const [error, setError] = useState('');
  const [dismissedDepositNotice, setDismissedDepositNotice] = useState(false);

  const activeDepositRequest =
    selectedRequest.data ??
    (requests.data ?? []).find((item) => item.id === selectedRequestId);
  const depositPaid = activeDepositRequest
    ? isContractDepositSatisfied(activeDepositRequest)
    : false;
  const isDepositConfirming = depositParam === 'success' && !depositPaid;
  const isDepositCancelled =
    depositParam === 'cancelled' || depositParam === 'failed' || depositParam === 'error';

  useEffect(() => {
    if (depositParam !== 'success' || depositPaid || !selectedRequestId) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      void selectedRequest.refetch?.();
      void requests.refetch?.();
    }, 1500);
    return () => window.clearInterval(timer);
  }, [depositParam, depositPaid, selectedRequestId, selectedRequest, requests]);

  useEffect(() => {
    if (depositParam === 'success' && depositPaid) {
      void queryClient.invalidateQueries({ queryKey: ['finance-history'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    }
  }, [depositParam, depositPaid, queryClient]);

  const clearDepositParams = useCallback(() => {
    setDismissedDepositNotice(true);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('deposit');
        next.delete('gateway');
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  const selectRequest = useCallback(
    (requestId: string) => {
      setError('');
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (requestId) {
            next.set('requestId', requestId);
          } else {
            next.delete('requestId');
            next.delete('step');
            next.delete('occurrenceId');
            next.delete('inspectorId');
            next.delete('droneId');
          }
          return next;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const refreshSelectedRequest = () => {
    setError('');
    void requests.refetch();
    if (selectedRequestId) void selectedRequest.refetch();
  };

  if (!isCustomer && !isManager && !isAdmin) {
    return (
      <Box sx={{ p: 3, maxWidth: 800, mx: 'auto' }}>
        <Alert severity="error">
          {t('Service requests are available to Customer and Manager accounts.')}
        </Alert>
      </Box>
    );
  }

  if (requests.isPending) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 320 }}>
        <CircularProgress aria-label="Loading requests" />
      </Box>
    );
  }

  if (requests.isError) {
    return (
      <Box sx={{ p: 3, maxWidth: 800, mx: 'auto' }}>
        <Alert severity="error">{extractContractErrorText(requests.error)}</Alert>
      </Box>
    );
  }

  const requestItems = requests.data ?? [];
  const currentRequest =
    selectedRequest.data || requestItems.find((item) => item.id === selectedRequestId);

  const sharedProps = {
    requests: requestItems,
    selectedRequestId,
    currentRequest,
    isSyncingSelected: selectedRequest.isFetching,
    onSelectRequest: selectRequest,
    onRefresh: refreshSelectedRequest,
    onError: setError,
  };

  return (
    <Box sx={{ maxWidth: 1440, mx: 'auto', p: { xs: 2, md: 3.5 }, pb: { xs: 11, md: 12 } }}>
      {error && (
        <Alert severity="error" onClose={() => setError('')} sx={{ mb: 2.5, borderRadius: '8px' }}>
          {error}
        </Alert>
      )}
      {!dismissedDepositNotice && depositParam === 'success' && (
        <Alert
          severity={isDepositConfirming ? 'info' : 'success'}
          onClose={clearDepositParams}
          sx={{ mb: 2, borderRadius: '8px' }}
        >
          {isDepositConfirming
            ? t('Deposit payment received — syncing status…')
            : t('Deposit 30% settled.')}
        </Alert>
      )}
      {!dismissedDepositNotice && isDepositCancelled && (
        <Alert severity="warning" onClose={clearDepositParams} sx={{ mb: 2, borderRadius: '8px' }}>
          {t('Deposit payment cancelled or incomplete.')}
        </Alert>
      )}
      {isCustomer ? (
        <CustomerContractsView {...sharedProps} />
      ) : (
        <ManagerContractsView
          {...sharedProps}
          isAdmin={isAdmin}
        />
      )}
    </Box>
  );
}
