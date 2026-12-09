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
 * Wrapping inspection-item selector shared by Step 5 (Evidence) and Step 6 (Findings)
 * so multi-word item titles remain readable without horizontal clipping.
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
      spacing={0.75}
      role="group"
      aria-label={ariaLabel}
      sx={{
        flexWrap: 'wrap',
        alignItems: 'center',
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
              maxWidth: '100%',
              px: 1.25,
              py: 0.625,
              minHeight: 34,
              borderRadius: '8px',
              border: '1px solid',
              borderColor: selected
                ? alpha(theme.palette.primary.main, 0.38)
                : theme.palette.divider,
              bgcolor: selected
                ? alpha(theme.palette.primary.main, 0.08)
                : theme.palette.background.paper,
              color: selected ? theme.palette.primary.main : theme.palette.text.secondary,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.75,
              textAlign: 'left',
              transition: 'color 140ms ease, background-color 140ms ease, border-color 140ms ease',
              '&:hover': {
                color: selected ? theme.palette.primary.main : theme.palette.text.primary,
                borderColor: selected
                  ? alpha(theme.palette.primary.main, 0.5)
                  : theme.palette.text.disabled,
                bgcolor: selected
                  ? alpha(theme.palette.primary.main, 0.12)
                  : theme.palette.action.hover,
              },
            })}
          >
            <Typography
              component="span"
              variant="body2"
              sx={{
                fontSize: '0.8rem',
                fontWeight: selected ? 650 : 500,
                lineHeight: 1.3,
                color: 'inherit',
                whiteSpace: 'normal',
                overflowWrap: 'anywhere',
              }}
            >
              {option.label}
            </Typography>
            <Box
              component="span"
              sx={(theme) => ({
                px: 0.65,
                py: 0.1,
                borderRadius: '5px',
                flexShrink: 0,
                fontSize: '0.7rem',
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums',
                lineHeight: 1.35,
                bgcolor: selected
                  ? alpha(theme.palette.primary.main, 0.14)
                  : alpha(theme.palette.text.primary, 0.06),
                color: selected ? theme.palette.primary.main : theme.palette.text.secondary,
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
