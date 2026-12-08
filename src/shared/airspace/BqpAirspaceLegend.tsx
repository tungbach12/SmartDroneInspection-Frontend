import { Box, Typography } from '@mui/material';

export interface AirspaceLegendItem {
  label: string;
  color: string;
  variant?: 'dot' | 'dashed' | 'line';
}

export interface BqpAirspaceLegendProps {
  items?: AirspaceLegendItem[] | undefined;
  showBqpDefaultItems?: boolean | undefined;
  darkSurface?: boolean | undefined;
}

const DEFAULT_BQP_ITEMS: AirspaceLegendItem[] = [
  { label: 'Cấm bay (BQP)', color: '#dc2626', variant: 'dot' },
  { label: 'Hạn chế bay (BQP)', color: '#d97706', variant: 'dot' },
];

export function BqpAirspaceLegend({
  items = [],
  showBqpDefaultItems = true,
  darkSurface = true,
}: BqpAirspaceLegendProps) {
  const entries = showBqpDefaultItems ? [...DEFAULT_BQP_ITEMS, ...items] : items;
  if (entries.length === 0) return null;

  return (
    <Box
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: darkSurface ? 1.25 : 1,
        px: darkSurface ? 1.25 : 1,
        py: darkSurface ? 0.65 : 0.45,
        borderRadius: 1.5,
        bgcolor: darkSurface ? 'rgba(15, 23, 42, 0.86)' : 'rgba(255, 255, 255, 0.90)',
        color: darkSurface ? '#f8fafc' : '#18181b',
        border: darkSurface
          ? '1px solid rgba(255,255,255,0.14)'
          : '1px solid rgba(15, 23, 42, 0.10)',
        backdropFilter: 'blur(8px)',
        boxShadow: darkSurface
          ? '0 4px 12px rgba(0, 0, 0, 0.22)'
          : '0 2px 8px rgba(15, 23, 42, 0.12)',
      }}
    >
      {entries.map((entry) => (
        <Box
          key={entry.label}
          sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.6 }}
        >
          {entry.variant === 'line' ? (
            <Box
              sx={{
                width: 14,
                height: 3,
                borderRadius: 1,
                bgcolor: entry.color,
              }}
            />
          ) : (
            <Box
              sx={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                bgcolor: entry.variant === 'dashed' ? 'transparent' : entry.color,
                border:
                  entry.variant === 'dashed'
                    ? `1.5px dashed ${entry.color}`
                    : '1px solid rgba(255,255,255,0.85)',
              }}
            />
          )}
          <Typography
            variant="caption"
            sx={{ fontWeight: 600, fontSize: '0.7rem', lineHeight: 1.2, color: 'inherit' }}
          >
            {entry.label}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
