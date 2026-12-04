import { Box, Button } from '@mui/material';
import { keyframes } from '@mui/material/styles';

const penWrite = keyframes`
  0%, 100% { transform: rotate(0deg) translate(0, 0); }
  35% { transform: rotate(-10deg) translate(1px, -1px); }
  70% { transform: rotate(6deg) translate(2px, 0); }
`;

const radarSpin = keyframes`
  to { transform: rotate(360deg); }
`;

const radarPulse = keyframes`
  0%, 100% { transform: scale(0.85); opacity: 0.7; }
  50% { transform: scale(1.2); opacity: 1; }
`;

const shimmerSlide = keyframes`
  0% { transform: translateX(-120%); }
  100% { transform: translateX(140%); }
`;

export interface BatchProgressButtonProps {
  /** Selects the animated glyph: writing pen for notes, radar sweep for image analysis. */
  kind: 'draft' | 'analyze';
  variant: 'outlined' | 'contained';
  busy: boolean;
  done: boolean;
  completed: number;
  total: number;
  disabled: boolean;
  label: string;
  onClick: () => void;
}

function ProgressGlyph({
  kind,
  busy,
  done,
}: {
  kind: 'draft' | 'analyze';
  busy: boolean;
  done: boolean;
}) {
  if (done) {
    return (
      <Box
        component="svg"
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        sx={{ width: 16, height: 16, flexShrink: 0 }}
      >
        <path d="M5 13l4 4L19 7" />
      </Box>
    );
  }

  if (kind === 'draft') {
    return (
      <Box
        component="svg"
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        sx={{ width: 16, height: 16, flexShrink: 0 }}
      >
        <path d="M12 20h9" />
        <Box
          component="path"
          d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"
          {...(busy
            ? {
                sx: {
                  transformOrigin: '4px 19px',
                  animation: `${penWrite} 0.9s ease-in-out infinite`,
                  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
                },
              }
            : {})}
        />
      </Box>
    );
  }

  if (busy) {
    return (
      <Box
        component="svg"
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        sx={{ width: 16, height: 16, flexShrink: 0 }}
      >
        <Box
          component="circle"
          cx="12"
          cy="12"
          r="9"
          strokeDasharray="4 4"
          sx={{
            transformOrigin: '12px 12px',
            animation: `${radarSpin} 1.6s linear infinite`,
            '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
          }}
        />
        <Box
          component="circle"
          cx="12"
          cy="12"
          r="3"
          fill="currentColor"
          sx={{
            transformOrigin: '12px 12px',
            animation: `${radarPulse} 1.1s ease-in-out infinite`,
            '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
          }}
        />
      </Box>
    );
  }

  return (
    <Box
      component="svg"
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      sx={{ width: 16, height: 16, flexShrink: 0 }}
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.3-4.3" />
    </Box>
  );
}

/**
 * Toolbar batch action button with an inline background progress fill, shimmer sweep, and
 * animated status glyph while requests are running — keeping the existing toolbar footprint intact.
 */
export function BatchProgressButton({
  kind,
  variant,
  busy,
  done,
  completed,
  total,
  disabled,
  label,
  onClick,
}: BatchProgressButtonProps) {
  const pct = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;
  const fillWidth = done ? 100 : busy ? Math.max(12, pct) : 0;
  const isContained = variant === 'contained';

  const fillBackground = done
    ? isContained
      ? 'var(--mui-palette-success-main)'
      : 'color-mix(in srgb, var(--mui-palette-success-main) 14%, transparent)'
    : isContained
      ? 'linear-gradient(90deg, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.3))'
      : 'linear-gradient(90deg, color-mix(in srgb, var(--mui-palette-primary-main) 11%, transparent), color-mix(in srgb, var(--mui-palette-primary-main) 22%, transparent))';

  return (
    <Button
      variant={variant}
      disabled={disabled}
      {...(busy ? { 'aria-busy': true } : {})}
      onClick={onClick}
      sx={{
        position: 'relative',
        overflow: 'hidden',
        textTransform: 'none',
        fontWeight: 600,
        borderRadius: '10px',
        boxShadow: 'none',
        px: isContained ? 2.25 : 2,
        py: 0.875,
        whiteSpace: 'nowrap',
        flexShrink: 0,
        '&:hover': { boxShadow: 'none' },
        ...(done &&
          (isContained
            ? {
                bgcolor: 'success.main',
                borderColor: 'success.main',
                color: '#fff',
                '&:hover': { bgcolor: 'success.main', boxShadow: 'none' },
                '&.Mui-disabled': {
                  bgcolor: 'success.main',
                  borderColor: 'success.main',
                  color: '#fff',
                },
              }
            : {
                borderColor: 'success.main',
                color: 'success.main',
                '&.Mui-disabled': {
                  borderColor: 'success.main',
                  color: 'success.main',
                },
              })),
        ...(busy &&
          !done &&
          (isContained
            ? {
                '&.Mui-disabled': {
                  bgcolor: 'primary.main',
                  borderColor: 'primary.main',
                  color: 'primary.contrastText',
                  opacity: 1,
                },
              }
            : {
                '&.Mui-disabled': {
                  borderColor: 'color-mix(in srgb, var(--mui-palette-primary-main) 45%, transparent)',
                  color: 'primary.main',
                  opacity: 1,
                },
              })),
      }}
    >
      <Box
        aria-hidden="true"
        data-testid={`batch-progress-fill-${kind}`}
        style={{ width: `${fillWidth}%` }}
        sx={{
          position: 'absolute',
          inset: 0,
          right: 'auto',
          zIndex: 0,
          pointerEvents: 'none',
          background: fillBackground,
          transition: 'width 360ms cubic-bezier(0.16, 1, 0.3, 1)',
          '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
          ...(busy && {
            '&::after': {
              content: '""',
              position: 'absolute',
              inset: 0,
              background:
                'linear-gradient(105deg, transparent 30%, rgba(255, 255, 255, 0.45) 50%, transparent 70%)',
              animation: `${shimmerSlide} 1.15s ease-in-out infinite`,
              '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
            },
          }),
        }}
      />
      <Box
        component="span"
        sx={{
          position: 'relative',
          zIndex: 1,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.875,
        }}
      >
        <ProgressGlyph kind={kind} busy={busy} done={done} />
        <span>{label}</span>
      </Box>
    </Button>
  );
}
