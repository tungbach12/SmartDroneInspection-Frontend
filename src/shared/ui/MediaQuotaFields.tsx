import { Stack, TextField } from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';

import { isMediaQuotaValid, type MediaQuotaValues } from './mediaQuotaValues';

interface Props {
  value: MediaQuotaValues;
  onChange: (value: MediaQuotaValues) => void;
  suggested?: boolean;
}

export function MediaQuotaFields({ value, onChange, suggested }: Props) {
  const { locale } = useLocale();
  const vi = locale === 'vi';
  const labels = vi
    ? [suggested ? 'Ảnh tối thiểu gợi ý' : 'Ảnh tối thiểu', suggested ? 'Video tối thiểu gợi ý' : 'Video tối thiểu']
    : [suggested ? 'Suggested minimum photos' : 'Minimum photos', suggested ? 'Suggested minimum videos' : 'Minimum videos'];

  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1 }}>
      {(['minPhotos', 'minVideos'] as const).map((key, index) => (
        <TextField key={key} fullWidth size="small" type="number" label={labels[index]} placeholder="0"
          value={value[key] ?? ''} error={!isMediaQuotaValid(value[key])}
          slotProps={{ htmlInput: { min: 0, step: 1, max: 2_147_483_647 } }}
          onChange={(event) => onChange({ ...value, [key]: event.target.value })} />
      ))}
    </Stack>
  );
}
