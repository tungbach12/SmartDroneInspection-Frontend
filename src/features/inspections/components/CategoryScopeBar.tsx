import { Box, MenuItem, Stack, TextField, type SxProps, type Theme } from '@mui/material';

export interface CategoryScopeOption {
  key: string;
  label: string;
  count: number;
}

interface CategoryScopeBarProps {
  value: string;
  onChange: (key: string) => void;
  options: CategoryScopeOption[];
  ariaLabel: string;
  sx?: SxProps<Theme> | undefined;
}

/**
 * Compact inspection-item dropdown filter shared by Step 5 (Evidence) and Step 6 (Findings).
 */
export function CategoryScopeBar({
  value,
  onChange,
  options,
  ariaLabel,
  sx,
}: CategoryScopeBarProps) {
  if (options.length === 0) return null;

  const hasSelected = options.some((option) => option.key === value);
  const selectedValue = hasSelected ? value : options[0]!.key;

  return (
    <TextField
      select
      size="small"
      label={ariaLabel}
      value={selectedValue}
      onChange={(event) => onChange(event.target.value)}
      slotProps={{
        select: {
          renderValue: (raw) => {
            const matched = options.find((opt) => opt.key === raw);
            return matched ? `${matched.label} (${matched.count})` : String(raw ?? '');
          },
          MenuProps: {
            slotProps: {
              paper: {
                sx: { maxWidth: 480 },
              },
            },
          },
        },
      }}
      sx={[
        {
          minWidth: { xs: '100%', sm: 210 },
          maxWidth: { xs: '100%', sm: 280 },
          '& .MuiSelect-select': {
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          },
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    >
      {options.map((option) => (
        <MenuItem
          key={option.key}
          value={option.key}
          sx={{ whiteSpace: 'normal', alignItems: 'center', py: 0.875 }}
        >
          <Stack
            direction="row"
            spacing={1.25}
            sx={{ alignItems: 'center', justifyContent: 'space-between', width: '100%', minWidth: 0 }}
          >
            <Box component="span" sx={{ fontSize: '0.84rem', lineHeight: 1.35 }}>
              {option.label}
            </Box>
            <Box
              component="span"
              sx={{
                fontSize: '0.75rem',
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
                color: 'text.secondary',
                flexShrink: 0,
              }}
            >
              ({option.count})
            </Box>
          </Stack>
        </MenuItem>
      ))}
    </TextField>
  );
}
