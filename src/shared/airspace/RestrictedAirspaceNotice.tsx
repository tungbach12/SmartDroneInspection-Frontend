import { Alert, Box, Stack, Typography, type SxProps, type Theme } from '@mui/material';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { GlassRestrictedZoneIcon } from '@/shared/ui/GradientGlassIcons';
import {
  evaluateAirspacePolygon,
  evaluateFootprintNoFlyOverlap,
  getRestrictedAirspaceSummary,
  toLatLonPoints,
  type GeoPointDto,
} from './airspaceZones';

interface RestrictedAirspaceChipProps {
  latitude?: number | null | undefined;
  longitude?: number | null | undefined;
  compact?: boolean;
  sx?: SxProps<Theme>;
}

export function RestrictedAirspaceChip({
  latitude,
  longitude,
  compact = false,
  sx,
}: RestrictedAirspaceChipProps) {
  const { locale } = useLocale();
  const restricted = getRestrictedAirspaceSummary(latitude, longitude);
  if (!restricted) return null;

  const label = locale === 'vi' ? 'Vùng hạn chế bay' : 'Restricted Zone';

  return (
    <Box
      component="span"
      title={restricted.advisoryMessage}
      sx={[
        (theme) => ({
          display: 'inline-flex',
          alignItems: 'center',
          gap: compact ? 0.45 : 0.55,
          px: compact ? 0.7 : 0.85,
          py: compact ? 0.2 : 0.25,
          borderRadius: '6px',
          bgcolor:
            theme.palette.mode === 'dark'
              ? 'rgba(251, 191, 36, 0.14)'
              : 'rgba(217, 119, 6, 0.09)',
          color: theme.palette.mode === 'dark' ? '#FCD34D' : '#B45309',
          fontSize: compact ? '0.6875rem' : '0.75rem',
          fontWeight: 650,
          lineHeight: 1.25,
          whiteSpace: 'nowrap',
          width: 'fit-content',
        }),
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    >
      <GlassRestrictedZoneIcon size={compact ? 13 : 14} style={{ flexShrink: 0 }} />
      <Box component="span">{label}</Box>
    </Box>
  );
}

interface NoFlyFootprintAlertProps {
  latitude?: number | null | undefined;
  longitude?: number | null | undefined;
  footprintAreaSquareMeters: number | null | undefined;
  boundaryPolygon?: GeoPointDto[] | null | undefined;
  sx?: SxProps<Theme>;
}

export function NoFlyFootprintAlert({
  latitude,
  longitude,
  footprintAreaSquareMeters,
  boundaryPolygon,
  sx,
}: NoFlyFootprintAlertProps) {
  const { locale } = useLocale();
  const polyPoints = toLatLonPoints(boundaryPolygon);
  if (polyPoints.length >= 3) {
    const polygonEvaluation = evaluateAirspacePolygon(polyPoints);
    if (polygonEvaluation.classification !== 'NO_FLY_ZONE') return null;
    const noFlyZone = polygonEvaluation.matchingZones.find((z) => z.zoneType === 'NO_FLY_ZONE');
    const zoneName = noFlyZone?.name ?? (locale === 'vi' ? 'Vùng cấm bay' : 'No-Fly Zone');
    const headline =
      locale === 'vi'
        ? `Cảnh báo phạm vi giao vùng cấm bay: ${zoneName}`
        : `Boundary overlaps No-Fly Zone: ${zoneName}`;
    const message =
      locale === 'vi'
        ? `Ranh giới công trình (polygon) cắt vào "${zoneName}". Phần nằm trong vùng cấm tuyệt đối không được phép bay.`
        : `The declared asset boundary polygon overlaps "${zoneName}". Portions inside the No-Fly Zone cannot be flown.`;
    return (
      <Alert
        severity="error"
        sx={[{ borderRadius: '10px' }, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}
      >
        <Stack spacing={0.5}>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            {headline}
          </Typography>
          <Typography variant="caption" sx={{ fontWeight: 700, color: 'error.dark' }}>
            {message}
          </Typography>
        </Stack>
      </Alert>
    );
  }
  const overlap = evaluateFootprintNoFlyOverlap(latitude, longitude, footprintAreaSquareMeters);
  if (!overlap) return null;

  const headline =
    locale === 'vi'
      ? `Cảnh báo phạm vi giáp vùng cấm bay: ${overlap.zoneName}`
      : `Perimeter overlap warning: ${overlap.zoneName}`;
  const message =
    locale === 'vi'
      ? `Cảnh báo giao cắt vùng cấm: Điểm ghim chỉ cách ranh giới "${overlap.zoneName}" ${overlap.edgeDistanceMeters} m, nên rìa công trình (bán kính ~${overlap.footprintRadiusMeters} m) chạm khoảng ~${overlap.overlapMeters} m vào vùng cấm bay. Phần lấn vùng cấm tuyệt đối không được phép bay.`
      : `No-Fly overlap warning: Pinned point is ${overlap.edgeDistanceMeters} m from "${overlap.zoneName}", so the perimeter (est. radius ~${overlap.footprintRadiusMeters} m) overlaps ~${overlap.overlapMeters} m into the No-Fly Zone. Only portions outside the No-Fly boundary can be flown.`;

  return (
    <Alert
      severity="error"
      sx={[{ borderRadius: '10px' }, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}
    >
      <Stack spacing={0.5}>
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {headline}
        </Typography>
        <Typography variant="caption" sx={{ fontWeight: 700, color: 'error.dark' }}>
          {message}
        </Typography>
      </Stack>
    </Alert>
  );
}
