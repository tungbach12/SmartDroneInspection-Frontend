import type { ReactNode } from 'react';
import {
  InputAdornment,
  MenuItem,
  TextField,
  type SxProps,
  type Theme,
} from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import {
  UNCATEGORIZED_CATEGORY,
  formatEvidenceCategoryLabel,
  normalizeEvidenceCategory,
} from '../utils/evidenceCategory';

interface CategorySelectFieldProps {
  label?: string | undefined;
  ariaLabel?: string | undefined;
  startIcon?: ReactNode | undefined;
  value: string | null | undefined;
  categoryOptions: string[];
  extraOptions?: Array<string | null | undefined> | undefined;
  disabled?: boolean | undefined;
  helperText?: string | undefined;
  fullWidth?: boolean | undefined;
  sx?: SxProps<Theme> | undefined;
  onChange: (nextCategory: string | null) => void;
}

/** Shared non-editable inspection category dropdown with explicit Others (Uncategorized) fallback. */
export function CategorySelectField({
  label,
  ariaLabel,
  startIcon,
  value,
  categoryOptions,
  extraOptions = [],
  disabled = false,
  helperText,
  fullWidth = false,
  sx,
  onChange,
}: CategorySelectFieldProps) {
  const { t, locale } = useLocale();
  const normalizedValue = normalizeEvidenceCategory(value);
  const options = Array.from(
    new Set([
      ...categoryOptions,
      ...(normalizedValue ? [normalizedValue] : []),
      ...extraOptions
        .map((item) => normalizeEvidenceCategory(item))
        .filter((item): item is string => Boolean(item)),
    ]),
  );

  return (
    <TextField
      select
      size="small"
      fullWidth={fullWidth}
      disabled={disabled}
      label={label}
      aria-label={ariaLabel}
      helperText={helperText}
      value={normalizedValue ?? UNCATEGORIZED_CATEGORY}
      onChange={(event) => onChange(normalizeEvidenceCategory(event.target.value))}
      slotProps={
        startIcon
          ? {
              input: {
                startAdornment: (
                  <InputAdornment position="start" sx={{ mr: 0.25, color: 'text.secondary' }}>
                    {startIcon}
                  </InputAdornment>
                ),
              },
            }
          : undefined
      }
      sx={sx}
    >
      {options.map((option) => (
        <MenuItem key={option} value={option}>
          {formatEvidenceCategoryLabel(option, locale, t)}
        </MenuItem>
      ))}
      <MenuItem value={UNCATEGORIZED_CATEGORY}>{t('Others (Uncategorized)')}</MenuItem>
    </TextField>
  );
}
