import { Alert, Box } from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import type { ItemEvidenceProgress } from '../api/inspectionApi';

export function ItemMediaQuotaWarning({ progress }: { progress?: ItemEvidenceProgress[] | undefined }) {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const missing = progress?.filter((item) => !item.met);
  if (!missing?.length) return null;
  return (
    <Alert severity="warning">
      {vi ? 'Bổ sung bằng chứng cho các hạng mục còn thiếu.' : 'Upload the missing evidence for these inspection items.'}
      <Box component="ul" sx={{ m: 0, pl: 3 }}>
        {missing.map((item) => <li key={item.itemLabel}>
          {item.itemLabel} · {vi ? 'Ảnh' : 'Photos'} {item.uploadedPhotos}/{item.minPhotos} · Video {item.uploadedVideos}/{item.minVideos}
        </li>)}
      </Box>
    </Alert>
  );
}
