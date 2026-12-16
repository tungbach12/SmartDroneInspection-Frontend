import { Box, Typography } from '@mui/material';

function formatMapMetric(value: number): string {
  const normalized = Math.abs(value) < 0.05 ? 0 : value;
  return normalized.toFixed(1);
}

export interface DroneTelemetryBadgeProps {
  altitudeMeters?: number | null | undefined;
  groundSpeedMps?: number | null | undefined;
  headingDeg?: number | null | undefined;
  droneAccent: string;
  droneGlow: string;
  hasGeofenceAlert: boolean;
}

/** Top-down quadcopter UAV marker rotated by heading with compact altitude/speed readout. */
export function DroneTelemetryMarker({
  altitudeMeters,
  groundSpeedMps,
  headingDeg,
  droneAccent,
  droneGlow,
  hasGeofenceAlert,
}: DroneTelemetryBadgeProps) {
  const heading = typeof headingDeg === 'number' && Number.isFinite(headingDeg) ? headingDeg : 0;

  return (
    <>
      <Box
        sx={{
          width: 38,
          height: 38,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transform: `rotate(${heading}deg)`,
          transition: 'transform 0.25s ease',
          filter: `drop-shadow(0 2px 5px rgba(15, 23, 42, 0.42)) drop-shadow(0 0 6px ${droneGlow})`,
        }}
      >
        <svg width="38" height="38" viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <path
            d="M9.5 9.5L30.5 30.5M30.5 9.5L9.5 30.5"
            stroke="#1e293b"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M9.5 9.5L30.5 30.5M30.5 9.5L9.5 30.5"
            stroke="#f8fafc"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <circle cx="9" cy="9" r="5.6" fill="rgba(255,255,255,0.38)" stroke="#1e293b" strokeWidth="1.25" />
          <circle cx="31" cy="9" r="5.6" fill="rgba(255,255,255,0.38)" stroke="#1e293b" strokeWidth="1.25" />
          <circle cx="9" cy="31" r="5.6" fill="rgba(255,255,255,0.38)" stroke="#1e293b" strokeWidth="1.25" />
          <circle cx="31" cy="31" r="5.6" fill="rgba(255,255,255,0.38)" stroke="#1e293b" strokeWidth="1.25" />
          <circle cx="9" cy="9" r="1.7" fill={droneAccent} stroke="#ffffff" strokeWidth="0.9" />
          <circle cx="31" cy="9" r="1.7" fill={droneAccent} stroke="#ffffff" strokeWidth="0.9" />
          <circle cx="9" cy="31" r="1.7" fill="#334155" stroke="#ffffff" strokeWidth="0.9" />
          <circle cx="31" cy="31" r="1.7" fill="#334155" stroke="#ffffff" strokeWidth="0.9" />
          <path
            d="M20 9.5C22.4 9.5 24 12.2 24 16.5V25.5C24 28.1 22.2 29.8 20 29.8C17.8 29.8 16 28.1 16 25.5V16.5C16 12.2 17.6 9.5 20 9.5Z"
            fill="#ffffff"
            stroke="#1e293b"
            strokeWidth="1.4"
          />
          <path
            d="M20 7.2L22.9 13.8H17.1L20 7.2Z"
            fill={droneAccent}
            stroke="#ffffff"
            strokeWidth="1"
            strokeLinejoin="round"
          />
          <rect x="18.2" y="18.2" width="3.6" height="6.2" rx="1.6" fill="#334155" />
        </svg>
      </Box>
      <Typography
        variant="caption"
        sx={{
          mt: 0.2,
          px: 0.65,
          py: 0.1,
          borderRadius: 1,
          bgcolor: 'rgba(255, 255, 255, 0.92)',
          color: '#18181b',
          fontSize: '0.67rem',
          fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
          border: `1px solid ${hasGeofenceAlert ? droneAccent : 'rgba(15, 23, 42, 0.14)'}`,
          boxShadow: '0 1px 4px rgba(15, 23, 42, 0.16)',
          whiteSpace: 'nowrap',
        }}
      >
        {altitudeMeters != null && Number.isFinite(altitudeMeters)
          ? `${formatMapMetric(altitudeMeters)}m`
          : 'UAV'}
        {typeof groundSpeedMps === 'number' && Number.isFinite(groundSpeedMps)
          ? ` · ${formatMapMetric(groundSpeedMps)} m/s`
          : ''}
      </Typography>
    </>
  );
}
