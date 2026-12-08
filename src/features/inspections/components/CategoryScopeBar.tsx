import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';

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
}

/**
 * Flush underline folder-tab selector shared by Step 5 (Evidence) and Step 6 (Findings).
 * Avoids bordered chip rectangles so category navigation reads distinctly from status filters.
 */
export function CategoryScopeBar({
  value,
  onChange,
  options,
  ariaLabel,
}: CategoryScopeBarProps) {
  if (options.length === 0) return null;

  return (
    <Stack
      direction="row"
      useFlexGap
      spacing={0.5}
      role="group"
      aria-label={ariaLabel}
      sx={{
        flexWrap: 'nowrap',
        overflowX: 'auto',
        alignItems: 'flex-end',
        scrollbarWidth: 'none',
        '&::-webkit-scrollbar': { display: 'none' },
      }}
    >
      {options.map((option) => {
        const selected = value === option.key;
        return (
          <ButtonBase
            key={option.key}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.key)}
            sx={(theme) => ({
              position: 'relative',
              flexShrink: 0,
              whiteSpace: 'nowrap',
              px: 1.5,
              py: 1,
              minHeight: 38,
              borderRadius: '6px 6px 0 0',
              borderBottom: '2px solid',
              borderBottomColor: selected ? theme.palette.primary.main : 'transparent',
              color: selected ? theme.palette.primary.main : theme.palette.text.secondary,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.75,
              transition: 'color 140ms ease, background-color 140ms ease, border-color 140ms ease',
              '&:hover': {
                color: selected ? theme.palette.primary.main : theme.palette.text.primary,
                bgcolor: alpha(theme.palette.primary.main, selected ? 0.06 : 0.04),
              },
            })}
          >
            <Typography
              component="span"
              variant="body2"
              sx={{
                fontSize: '0.8125rem',
                fontWeight: selected ? 700 : 500,
                lineHeight: 1.25,
                color: 'inherit',
              }}
            >
              {option.label}
            </Typography>
            <Box
              component="span"
              sx={(theme) => ({
                fontSize: '0.75rem',
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
                lineHeight: 1.2,
                color: selected ? theme.palette.primary.main : theme.palette.text.secondary,
                opacity: selected ? 1 : 0.75,
              })}
            >
              {option.count}
            </Box>
          </ButtonBase>
        );
      })}
    </Stack>
  );
}
