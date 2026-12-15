import React, { useState } from 'react';
import { Box, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useLocale } from '@/shared/i18n/LocaleProvider';

export interface LyticPerformanceChartProps {
  headerLabel: string;
  headlineValue: string;
  trendBadge: string;
  series1Name: string;
  series1Color: string;
  series1Data: number[];
  series2Name: string;
  series2Color: string;
  series2Data: number[];
  months: string[];
  yTicks: string[];
  maxVal?: number;
  periodLabel?: string;
  headerAction?: React.ReactNode;
}

export const LyticPerformanceChart: React.FC<LyticPerformanceChartProps> = ({
  headerLabel,
  headlineValue,
  trendBadge,
  series1Name,
  series1Data,
  series2Name,
  series2Data,
  months,
  yTicks,
  maxVal = 100000,
  periodLabel,
  headerAction,
}) => {
  const { formatNumber, t } = useLocale();
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const theme = useTheme();

  // SVG Chart Dimensions
  const svgWidth = 720;
  const svgHeight = 280;
  const paddingLeft = 55;
  const paddingRight = 20;
  const paddingTop = 20;
  const paddingBottom = 40;

  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;

  const divisor = Math.max(months.length - 1, 1);
  const getX = (index: number) => paddingLeft + (index / divisor) * chartWidth;
  const getY = (val: number) => paddingTop + chartHeight - (val / (maxVal || 1)) * chartHeight;

  // Build smooth cubic bezier spline SVG path matching NextAdmin ApexCharts smooth area curve
  const buildSmoothPath = (data: number[]) => {
    if (!data.length) return '';
    const points = data.map((val, idx) => ({ x: getX(idx), y: getY(val) }));
    if (points.length === 1) {
      return `M ${points[0]!.x.toFixed(1)} ${points[0]!.y.toFixed(1)}`;
    }
    let d = `M ${points[0]!.x.toFixed(1)} ${points[0]!.y.toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i++) {
      const curr = points[i]!;
      const next = points[i + 1]!;
      const cpx1 = (curr.x + (next.x - curr.x) * 0.45).toFixed(1);
      const cpy1 = curr.y.toFixed(1);
      const cpx2 = (next.x - (next.x - curr.x) * 0.45).toFixed(1);
      const cpy2 = next.y.toFixed(1);
      d += ` C ${cpx1} ${cpy1}, ${cpx2} ${cpy2}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`;
    }
    return d;
  };

  const buildAreaPath = (data: number[]) => {
    if (!data.length) return '';
    const linePath = buildSmoothPath(data);
    const lastX = getX(data.length - 1).toFixed(1);
    const bottomY = (paddingTop + chartHeight).toFixed(1);
    const firstX = getX(0).toFixed(1);
    return `${linePath} L ${lastX} ${bottomY} L ${firstX} ${bottomY} Z`;
  };

  const series1Path = buildSmoothPath(series1Data);
  const series1Area = buildAreaPath(series1Data);
  const series2Path = buildSmoothPath(series2Data);

  const series2Total = series2Data.reduce((acc, v) => acc + v, 0);
  const secondaryHeadline = formatNumber(Math.round(series2Total * 10) / 10);

  return (
    <Box
      sx={{
        position: 'relative',
        bgcolor: 'background.paper',
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: '10px',
        p: '20px',
        boxShadow: 'none',
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
        height: '100%',
      }}
    >
      {/* Top Header Row */}
      <Box
        sx={{
          mb: 3,
          display: 'flex',
          flexDirection: { xs: 'column', sm: 'row' },
          alignItems: { xs: 'flex-start', sm: 'center' },
          justifyContent: 'space-between',
          gap: 3,
        }}
      >
        {/* Left: Two side-by-side KPI callout blocks */}
        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', sm: 'row' },
            gap: { xs: 2, sm: 4 },
          }}
        >
          {/* Block 1 */}
          <Box>
            <Box sx={{ mb: 1, display: 'flex', alignItems: 'center', gap: 1.25 }}>
              <Box
                sx={{
                  width: 8,
                  height: 8,
                  borderRadius: '2px',
                  bgcolor: '#3758F9',
                  flexShrink: 0,
                }}
              />
              <Typography
                sx={{
                  fontSize: '0.875rem',
                  fontWeight: 500,
                  color: 'text.secondary',
                }}
              >
                {t(series1Name)}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
              <Typography
                component="span"
                sx={{
                  fontSize: { xs: '1.25rem', md: '1.5rem' },
                  fontWeight: 600,
                  color: 'text.primary',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {t(headlineValue)}
              </Typography>
              <Box
                component="span"
                sx={{
                  fontSize: '0.875rem',
                  fontWeight: 500,
                  color: 'success.main',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 0.5,
                }}
              >
                <span>{t(trendBadge)}</span>
              </Box>
              <Typography
                component="span"
                sx={{
                  fontSize: '0.8125rem',
                  color: 'text.secondary',
                }}
              >
                {t(headerLabel)}
              </Typography>
            </Box>
          </Box>

          {/* Block 2 */}
          <Box>
            <Box sx={{ mb: 1, display: 'flex', alignItems: 'center', gap: 1.25 }}>
              <Box
                sx={{
                  width: 8,
                  height: 8,
                  borderRadius: '2px',
                  bgcolor: '#06B6D4',
                  flexShrink: 0,
                }}
              />
              <Typography
                sx={{
                  fontSize: '0.875rem',
                  fontWeight: 500,
                  color: 'text.secondary',
                }}
              >
                {t(series2Name)}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Typography
                component="span"
                sx={{
                  fontSize: { xs: '1.25rem', md: '1.5rem' },
                  fontWeight: 600,
                  color: 'text.primary',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {secondaryHeadline}
              </Typography>
            </Box>
          </Box>
        </Box>

        {/* Right: Custom toggle or factual static period label */}
        {headerAction ??
          (periodLabel ? (
            <Box
              sx={{
                height: 32,
                px: 1.5,
                borderRadius: '8px',
                border: '1px solid',
                borderColor: 'divider',
                bgcolor: 'background.default',
                display: 'inline-flex',
                alignItems: 'center',
                fontSize: '0.8125rem',
                fontWeight: 600,
                color: 'text.secondary',
                flexShrink: 0,
              }}
            >
              {periodLabel}
            </Box>
          ) : null)}
      </Box>

      {/* SVG Responsive Chart */}
      <Box sx={{ width: '100%', overflowX: 'auto', position: 'relative', flexGrow: 1 }}>
        <Box sx={{ minWidth: { xs: 520, sm: '100%' }, position: 'relative' }}>
          <svg
            role="img"
            aria-label={`${t(headerLabel)}: ${t(headlineValue)}`}
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            style={{ width: '100%', height: 'auto', minHeight: 220, display: 'block', overflow: 'visible' }}
          >
            <title>{t(headerLabel)}</title>
          <defs>
            <linearGradient id="nextadminAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#3758F9" stopOpacity="0.18" />
              <stop offset="95%" stopColor="#3758F9" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Horizontal Dashed Gridlines & Y-Axis Labels */}
          {yTicks.map((tick, i) => {
            const y = paddingTop + chartHeight - (i / Math.max(yTicks.length - 1, 1)) * chartHeight;
            return (
              <g key={tick}>
                <line
                  x1={paddingLeft}
                  y1={y}
                  x2={svgWidth - paddingRight}
                  y2={y}
                  stroke={theme.palette.divider}
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <text
                  x={paddingLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  fill={theme.palette.text.secondary}
                  fontSize="12"
                  fontFamily="Inter, sans-serif"
                  fontWeight="400"
                >
                  {t(tick)}
                </text>
              </g>
            );
          })}

          {/* Area Fill for Series 1 */}
          <path d={series1Area} fill="url(#nextadminAreaGrad)" />

          {/* Smooth Spline Strokes */}
          <path
            d={series1Path}
            fill="none"
            stroke="#3758F9"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={series2Path}
            fill="none"
            stroke="#06B6D4"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Active Hover Crosshair & Dots */}
          {hoverIndex !== null && (
            <g>
              <line
                x1={getX(hoverIndex)}
                y1={paddingTop}
                x2={getX(hoverIndex)}
                y2={paddingTop + chartHeight}
                stroke="#71717A"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <circle
                cx={getX(hoverIndex)}
                cy={getY(series1Data[hoverIndex] ?? 0)}
                r="4.5"
                fill="#2B84EB"
                stroke={theme.palette.background.paper}
                strokeWidth="2"
              />
              <circle
                cx={getX(hoverIndex)}
                cy={getY(series2Data[hoverIndex] ?? 0)}
                r="4.5"
                fill="#06B6D4"
                stroke={theme.palette.background.paper}
                strokeWidth="2"
              />
            </g>
          )}

          {/* X-Axis Month Labels */}
          {months.map((m, idx) => {
            const x = getX(idx);
            return (
              <text
                key={m}
                x={x}
                y={svgHeight - 12}
                textAnchor="middle"
                fill={theme.palette.text.secondary}
                fontSize="12"
                fontFamily="Inter, sans-serif"
                fontWeight="400"
              >
                {t(m)}
              </text>
            );
          })}

          {/* Transparent Hover Hit Areas */}
          {months.map((_, idx) => {
            const x = getX(idx) - (chartWidth / divisor) / 2;
            const width = chartWidth / divisor;
            return (
              <rect
                key={idx}
                x={x}
                y={paddingTop}
                width={width}
                height={chartHeight}
                fill="transparent"
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoverIndex(idx)}
                onMouseLeave={() => setHoverIndex(null)}
              />
            );
          })}
        </svg>

        {/* Floating Tooltip */}
        {hoverIndex !== null && (
          <Box
            sx={{
              position: 'absolute',
              top: 10,
              right: 15,
              bgcolor: 'text.primary',
              color: 'background.paper',
              borderRadius: '8px',
              p: 1.25,
              fontSize: '0.75rem',
              boxShadow: '0 4px 6px -1px rgba(0,0,0,0.2)',
              pointerEvents: 'none',
              zIndex: 10,
            }}
          >
            <Typography sx={{ fontWeight: 600, fontSize: '0.75rem', mb: 0.5 }}>
              {t(months[hoverIndex] ?? '')} {t('Performance')}
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box sx={{ width: 8, height: 8, borderRadius: '2px', bgcolor: '#2B84EB' }} />
              <span>{t(series1Name)}: {(series1Data[hoverIndex] == null ? undefined : formatNumber(series1Data[hoverIndex]))}</span>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.25 }}>
              <Box sx={{ width: 8, height: 8, borderRadius: '2px', bgcolor: '#06B6D4' }} />
              <span>{t(series2Name)}: {(series2Data[hoverIndex] == null ? undefined : formatNumber(series2Data[hoverIndex]))}</span>
            </Box>
          </Box>
        )}
        </Box>
      </Box>
      <Box
        sx={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: 1,
          height: 1,
          overflow: 'hidden',
          clip: 'rect(0 0 0 0)',
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
        }}
      >
        <Box component="table" aria-label={t(headerLabel)} sx={{ border: 0 }}>
          <thead>
            <tr>
              <th>{t('Period')}</th>
              <th>{t(series1Name)}</th>
              <th>{t(series2Name)}</th>
            </tr>
          </thead>
          <tbody>
            {months.map((period, idx) => (
              <tr key={`${period}-${idx}`}>
                <td>{t(period)}</td>
                <td>{series1Data[idx] ?? 0}</td>
                <td>{series2Data[idx] ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </Box>
      </Box>
    </Box>
  );
};
