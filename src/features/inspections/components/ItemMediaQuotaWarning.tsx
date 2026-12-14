import { Alert } from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { ItemEvidenceProgress } from '../api/inspectionApi';
import { formatItemMediaQuotaMessage } from './itemMediaQuota';

export function ItemMediaQuotaWarning({ progress }: { progress?: ItemEvidenceProgress[] | undefined }) {
  const { locale } = useLocale();
  const message = formatItemMediaQuotaMessage(progress, locale);
  if (!message) return null;

  return (
    <Alert severity="warning" sx={{ borderRadius: '10px' }}>
      {message}
    </Alert>
  );
}
