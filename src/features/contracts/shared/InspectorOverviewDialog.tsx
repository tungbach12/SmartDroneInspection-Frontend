import { useEffect, useState } from 'react';
import {
  inspectorProfileApi,
  type InspectorProfile,
} from '@/features/admin/api/inspectorProfileApi';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import {
  StakeholderSummaryDialog,
  type StakeholderSummaryRow,
} from './StakeholderSummaryDialog';

interface InspectorOverviewDialogProps {
  open: boolean;
  onClose: () => void;
  inspectorId: string | null;
  fallbackName?: string | null | undefined;
  assetName?: string | null | undefined;
}

/**
 * Read-only Inspector summary modal used across contracts Overview and Step 4 dispatch rows,
 * mirroring CustomerOverviewDialog without any profile-editing or approval actions.
 */
export function InspectorOverviewDialog({
  open,
  onClose,
  inspectorId,
  fallbackName,
  assetName,
}: InspectorOverviewDialogProps) {
  const { t } = useLocale();
  const [fetched, setFetched] = useState<{
    inspectorId: string;
    profile: InspectorProfile | null;
  } | null>(null);

  useEffect(() => {
    if (!open || !inspectorId) {
      return;
    }
    let active = true;
    inspectorProfileApi
      .get(inspectorId)
      .then((result) => {
        if (active) {
          setFetched({ inspectorId, profile: result ?? null });
        }
      })
      .catch(() => {
        if (active) {
          setFetched({ inspectorId, profile: null });
        }
      });
    return () => {
      active = false;
    };
  }, [open, inspectorId]);

  const isLoading = Boolean(open && inspectorId && fetched?.inspectorId !== inspectorId);
  const profile =
    inspectorId && fetched?.inspectorId === inspectorId ? fetched.profile : null;

  const displayName =
    profile?.fullName?.trim() ||
    fallbackName?.trim() ||
    (inspectorId ? `#${inspectorId.slice(0, 8)}` : '—');
  const notProvided = t('Not provided');
  const emailValue = profile?.email?.trim() || (isLoading ? '…' : notProvided);
  const phoneValue = profile?.phoneNumber?.trim() || (isLoading ? '…' : notProvided);
  const licenseParts = [profile?.pilotLicenseNumber?.trim(), profile?.pilotLicenseClass?.trim()]
    .filter(Boolean)
    .join(' · ');
  const licenseValue = licenseParts || (isLoading ? '…' : notProvided);

  const rows: StakeholderSummaryRow[] = [
    { label: t('Full name'), value: displayName },
    { label: t('Email'), value: emailValue },
    { label: t('Phone Number'), value: phoneValue },
    { label: t('Inspector ID'), value: inspectorId || '—', monospace: true },
    { label: t('UAV Pilot License'), value: licenseValue },
    ...(profile?.totalFlightHours != null
      ? [{ label: t('Total Flight Hours'), value: `${profile.totalFlightHours} ${t('hrs')}` }]
      : []),
    ...(assetName?.trim() ? [{ label: t('Asset'), value: assetName.trim() }] : []),
  ];

  return (
    <StakeholderSummaryDialog
      open={open}
      onClose={onClose}
      displayName={displayName}
      avatarUrl={profile?.avatarUrl}
      roleLabel={t('Inspector')}
      subtitle={profile?.email?.trim() || t('Partner Drone Inspector')}
      rows={rows}
      loading={isLoading}
    />
  );
}
