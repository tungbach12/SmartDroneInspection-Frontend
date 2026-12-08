import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';

export interface AirspaceLegendItem {
  label: string;
  color: string;
  variant?: 'dot' | 'dashed' | 'line';
  activeTone?: 'error' | 'warning' | undefined;
  tooltip?: string | undefined;
}

export interface BqpAirspaceLegendProps {
  items?: AirspaceLegendItem[] | undefined;
  showBqpDefaultItems?: boolean | undefined;
  darkSurface?: boolean | undefined;
  leadingNode?: ReactNode;
  borderTone?: 'error' | 'warning' | 'none' | undefined;
}

const DEFAULT_BQP_ITEMS: AirspaceLegendItem[] = [
  { label: 'Cấm bay (BQP)', color: '#dc2626', variant: 'dot' },
  { label: 'Hạn chế bay (BQP)', color: '#d97706', variant: 'dot' },
];

export function BqpAirspaceLegend({
  items = [],
  showBqpDefaultItems = true,
  darkSurface = true,
  leadingNode,
  borderTone = 'none',
}: BqpAirspaceLegendProps) {
  const entries = showBqpDefaultItems ? [...DEFAULT_BQP_ITEMS, ...items] : items;
  if (entries.length === 0 && !leadingNode) return null;

  const containerBorderColor = darkSurface
    ? 'rgba(255,255,255,0.14)'
    : borderTone === 'error'
      ? 'rgba(220, 38, 38, 0.28)'
      : borderTone === 'warning'
        ? 'rgba(217, 119, 6, 0.28)'
        : 'rgba(15, 23, 42, 0.12)';

  return (
    <Box
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: darkSurface ? 1.25 : 0.9,
        px: darkSurface ? 1.25 : 1,
        py: darkSurface ? 0.65 : 0.45,
        borderRadius: darkSurface ? 1.5 : '8px',
        bgcolor: darkSurface ? 'rgba(15, 23, 42, 0.86)' : 'rgba(255, 255, 255, 0.92)',
        color: darkSurface ? '#f8fafc' : '#18181b',
        border: '1px solid',
        borderColor: containerBorderColor,
        backdropFilter: 'blur(8px)',
        boxShadow: darkSurface
          ? '0 4px 12px rgba(0, 0, 0, 0.22)'
          : '0 2px 8px rgba(15, 23, 42, 0.12)',
      }}
    >
      {leadingNode}
      {entries.map((entry) => {
        const isHighlighted = !darkSurface && entry.activeTone != null;
        const highlightBg =
          entry.activeTone === 'error'
            ? 'rgba(254, 226, 226, 0.96)'
            : 'rgba(254, 243, 199, 0.96)';
        const highlightBorder =
          entry.activeTone === 'error'
            ? '1px solid rgba(220, 38, 38, 0.34)'
            : '1px solid rgba(217, 119, 6, 0.34)';
        const highlightText = entry.activeTone === 'error' ? '#b91c1c' : '#b45309';

        return (
          <Box
            key={entry.label}
            title={entry.tooltip}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.55,
              ...(isHighlighted
                ? {
                    px: 0.7,
                    py: 0.15,
                    borderRadius: '6px',
                    bgcolor: highlightBg,
                    border: highlightBorder,
                    color: highlightText,
                  }
                : null),
            }}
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
                  width: 9,
                  height: 9,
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
              sx={{
                fontWeight: isHighlighted ? 700 : 600,
                fontSize: '0.72rem',
                lineHeight: 1.2,
                color: 'inherit',
              }}
            >
              {entry.label}
            </Typography>
          </Box>
        );
      })}
    </Box>
  );
}
