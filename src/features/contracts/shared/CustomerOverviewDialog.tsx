import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { ServiceRequest } from '../api/contractApi';
import {
  StakeholderSummaryDialog,
  type StakeholderSummaryRow,
} from './StakeholderSummaryDialog';

interface CustomerOverviewDialogProps {
  open: boolean;
  onClose: () => void;
  request: ServiceRequest;
  assetName: string;
}

/**
 * Clean read-only Customer summary modal launched from the Request Overview card so
 * assigned Managers can inspect scoped customer contact details without leaving the workflow.
 */
export function CustomerOverviewDialog({
  open,
  onClose,
  request,
  assetName,
}: CustomerOverviewDialogProps) {
  const { t } = useLocale();
  const displayName =
    request.ownerCustomerName?.trim() ||
    (request.ownerCustomerId ? `#${request.ownerCustomerId.slice(0, 8)}` : '—');
  const notProvided = t('Not provided');

  const rows: StakeholderSummaryRow[] = [
    { label: t('Representative Name'), value: displayName },
    { label: t('Email'), value: request.ownerCustomerEmail?.trim() || notProvided },
    { label: t('Phone Number'), value: request.ownerCustomerPhone?.trim() || notProvided },
    { label: t('Customer ID'), value: request.ownerCustomerId || '—', monospace: true },
    { label: t('Asset'), value: assetName || '—' },
  ];

  return (
    <StakeholderSummaryDialog
      open={open}
      onClose={onClose}
      displayName={displayName}
      avatarUrl={request.ownerCustomerAvatarUrl}
      roleLabel={t('Customer')}
      subtitle={request.ownerCustomerEmail?.trim() || t('Customer Representative')}
      rows={rows}
    />
  );
}
