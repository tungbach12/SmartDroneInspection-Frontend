import { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Collapse,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
  useTheme,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import BatteryChargingFullRounded from '@mui/icons-material/BatteryChargingFullRounded';
import BugReportRounded from '@mui/icons-material/BugReportRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import ExpandLessRounded from '@mui/icons-material/ExpandLessRounded';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import FlightTakeoffRounded from '@mui/icons-material/FlightTakeoffRounded';
import LayersRounded from '@mui/icons-material/LayersRounded';
import OpenInFullRounded from '@mui/icons-material/OpenInFullRounded';
import PrintRounded from '@mui/icons-material/PrintRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import RouteRounded from '@mui/icons-material/RouteRounded';
import SpeedRounded from '@mui/icons-material/SpeedRounded';
import TerrainRounded from '@mui/icons-material/TerrainRounded';
import ViewInArRounded from '@mui/icons-material/ViewInArRounded';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  smartDroneHubApi,
  type FlightAirspaceViolation,
  type SmartDroneHubFlightDebugLog,
  type SmartDroneHubFlightTracePoint,
} from '@/features/inspections/api/smartDroneHubApi';
import type {
  EvidenceItem,
  InspectionReport,
} from '@/features/inspections/api/inspectionApi';
import type { FieldSessionFlight } from '@/features/inspections/api/fieldSessionApi';
import { FlightPermitPreviewDialog } from '@/features/inspections/components/FlightPermitPreviewDialog';
import {
  hasFlightTelemetry,
  type FlightSessionSummaryCandidate,
} from '@/features/reports/utils/flightSessionSelection';
import { formatDroneLabel } from '@/features/reports/utils/formatDroneLabel';
import { getProblemCode } from '@/shared/api/problem';
import { QueryState } from '@/shared/ui/QueryState';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import { MapLibreFlightTrajectoryCanvas } from './MapLibreFlightTrajectoryCanvas';

export type AirspaceAlertKind = 'NO_FLY_BREACH' | 'RESTRICTED_ENTRY' | 'PROXIMITY';

/** Strips internal BQP authority catalog identifiers (e.g. `Vùng Cấm Bay BQP #44238`) while keeping real named places. */
function formatReadableAirspaceZoneName(
  zoneName: string | null | undefined,
  zoneCode: string | null | undefined,
): string | null {
  const raw = (zoneName ?? '').trim();
  if (!raw) return null;
  if (/^(?:Vùng\s+(?:Cấm|Hạn\s*Chế)\s+Bay\s+)?BQP\b/i.test(raw)) return null;
  if (/^BQP[-_ ]?(?:CB|HCB)?[-_ ]?\d+$/i.test(raw)) return null;
  if (zoneCode && /^BQP[-_ ]/i.test(zoneCode) && /BQP\s*#?\d+/i.test(raw)) return null;
  const cleaned = raw
    .replace(/\s*\(cambay\.mod\.gov\.vn\)\s*/gi, ' ')
    .replace(/\s*\(?BQP(?:\s*#\d+)?\)?\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || null;
}

interface FlightOperationsReportViewProps {
  inspectionId: string;
  fieldSessionId: string | null | undefined;
  flightId?: string | null | undefined;
  flights?: FieldSessionFlight[] | undefined;
  sessions?: readonly FlightSessionSummaryCandidate[] | undefined;
  version?: InspectionReport | null | undefined;
  evidenceList?: EvidenceItem[] | undefined;
  assetName?: string | null | undefined;
  droneSummary?: string | null | undefined;
  flightPermitFileName?: string | null | undefined;
  collapsible?: boolean;
  defaultExpanded?: boolean;
}

// Validated dataviz categorical & status palette (light & dark mode)
const VIZ_PALETTE = {
  light: {
    surface: '#fcfcfb',
    grid: '#eae9e4',
    axisText: '#686762',
    textPrimary: '#0b0b0b',
    textSecondary: '#52514e',
    series1: '#2a78d6', // Blue (Altitude / Primary trajectory)
    series2: '#eb6834', // Orange (Speed / Landing)
    series3: '#1baf7a', // Aqua (Takeoff / Hover)
    series4: '#eda100', // Yellow (Battery / RTL)
    series5: '#6250d6', // Violet (Loiter / Evidence)
    danger: '#c93b3b',
  },
  dark: {
    surface: '#1a1a19',
    grid: '#2e2e2b',
    axisText: '#9c9b92',
    textPrimary: '#f0efec',
    textSecondary: '#c3c2b7',
    series1: '#3987e5',
    series2: '#d95926',
    series3: '#199e70',
    series4: '#c98500',
    series5: '#9085e9',
    danger: '#e66767',
  },
};

function fmtNum(val: number | null | undefined, digits = 1): string {
  return val == null || !Number.isFinite(val) ? '—' : val.toFixed(digits);
}

function fmtDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

function fmtOffsetSec(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec)) return '—';
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

interface ParsedFlightNote {
  importedFileName: string | null;
  conciseNote: string | null;
}

const REDUNDANT_FLIGHT_NOTE_PATTERNS = [
  /^Telemetry is live MAVLink data\.?$/i,
  /^Generated in SmartDroneHub simulation mode\.?$/i,
  /^Recorded from MAVLink stream\.?$/i,
  /^No MAVLink flight telemetry was recorded for this field session\.?$/i,
];

function parseFlightReportNote(
  rawNote: string | null | undefined,
  t: (key: string) => string,
): ParsedFlightNote {
  if (!rawNote || !rawNote.trim()) {
    return { importedFileName: null, conciseNote: null };
  }
  let text = rawNote.trim();
  const warnMatch = text.match(
    /\[WARN:\s*First GPS point is\s+([\d.]+)\s*km\s+from registered asset coordinates\.\]/i,
  );
  if (warnMatch) {
    text = text.replace(warnMatch[0], '').trim();
  }

  let importedFileName: string | null = null;
  const importedMatch = text.match(
    /^Imported flight log:\s*([^\n]+?)\.(?:\s+Flight trace parsed from the uploaded [A-Z0-9]+ file; unavailable telemetry fields are not inferred\.)?\s*$/i,
  );
  if (importedMatch) {
    importedFileName = importedMatch[1]?.trim() ?? null;
    return { importedFileName, conciseNote: null };
  }

  if (REDUNDANT_FLIGHT_NOTE_PATTERNS.some((pattern) => pattern.test(text))) {
    return { importedFileName: null, conciseNote: null };
  }

  const manualMatch = text.match(/^Manual flight declaration \(no telemetry\)\.\s*(.+)$/i);
  if (manualMatch) {
    const body = manualMatch[1] ?? '';
    const notePartMatch = body.match(/Inspector note=(.+)$/i);
    const reasonMatch = body.match(/Reason=([A-Z_]+)/i);
    const reasonLabel = reasonMatch?.[1] ? t(reasonMatch[1]) : null;
    const noteText = notePartMatch?.[1]?.trim() ?? '';
    const summaryParts = [reasonLabel, noteText].filter(Boolean);
    return {
      importedFileName: null,
      conciseNote: summaryParts.length > 0 ? summaryParts.join(' · ') : t(text),
    };
  }

  return {
    importedFileName: null,
    conciseNote: text ? t(text) : null,
  };
}

export function FlightOperationsReportView({
  inspectionId,
  fieldSessionId,
  flightId: propFlightId,
  flights: propFlights,
  sessions: propSessions,
  version,
  evidenceList = [],
  assetName,
  droneSummary,
  flightPermitFileName,
  collapsible = false,
  defaultExpanded = false,
}: FlightOperationsReportViewProps) {
  const { locale, t, formatDateTime } = useLocale();
  const queryClient = useQueryClient();
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';
  const pal = isDark ? VIZ_PALETTE.dark : VIZ_PALETTE.light;

  // Synchronized crosshair index across telemetry timeline charts
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [permitDialogOpen, setPermitDialogOpen] = useState(false);
  const [expanded, setExpanded] = useState(!collapsible || defaultExpanded);
  const [selectedFlightId, setSelectedFlightId] = useState<string | null>(null);
  const [debugLogOpen, setDebugLogOpen] = useState(false);

  const allFlights = useMemo(() => {
    const source =
      propFlights && propFlights.length > 0
        ? propFlights
        : version?.reportContext?.flights ?? [];
    return source.filter(hasFlightTelemetry);
  }, [propFlights, version?.reportContext?.flights]);

  const activeFlight = useMemo(() => {
    if (propFlightId) return allFlights.find((item) => item.id === propFlightId) ?? null;
    return allFlights.find((item) => item.id === selectedFlightId) ?? allFlights.at(-1) ?? null;
  }, [allFlights, propFlightId, selectedFlightId]);

  const effectiveSessionId = activeFlight?.fieldSessionId ?? fieldSessionId ?? null;
  const effectiveFlightId = activeFlight?.id ?? propFlightId ?? null;

  const resolvedSessions = useMemo<readonly FlightSessionSummaryCandidate[]>(() => {
    if (propSessions && propSessions.length > 0) return propSessions;
    return version?.reportContext?.fieldSessions ?? [];
  }, [propSessions, version?.reportContext?.fieldSessions]);

  const activeSession = useMemo(
    () => resolvedSessions.find((session) => session.id === effectiveSessionId) ?? null,
    [resolvedSessions, effectiveSessionId],
  );

  const isSessionOpenStatus =
    activeSession?.status === 'IN_PROGRESS' ||
    activeSession?.status === 'PLANNED' ||
    activeSession?.status === 'POSTPONED';

  const sessionHasRecordedReport = Boolean(
    activeFlight ||
      activeSession?.hasFlightReport ||
      (activeSession?.telemetrySource && activeSession.telemetrySource !== 'NONE') ||
      activeSession?.flights?.some(hasFlightTelemetry),
  );

  const isSessionInProgressWithoutReport = Boolean(isSessionOpenStatus && !sessionHasRecordedReport);

  const multiFlightTotals = useMemo(() => {
    if (propFlightId || allFlights.length <= 1) return null;
    const uniqueDays = new Set(allFlights.map((f) => f.flightDate).filter(Boolean)).size;
    const totalDurationSeconds = allFlights.reduce(
      (sum, f) => sum + (f.flightDurationSeconds ?? 0),
      0,
    );
    const totalDistanceMeters = allFlights.reduce(
      (sum, f) => sum + (f.distanceFlownMeters ?? 0),
      0,
    );
    const maxAltitudeMeters = allFlights.reduce(
      (max, f) => Math.max(max, f.maxAltitudeMeters ?? 0),
      0,
    );
    return {
      count: allFlights.length,
      days: Math.max(1, uniqueDays),
      totalDurationSeconds,
      totalDistanceMeters,
      maxAltitudeMeters,
    };
  }, [allFlights, propFlightId]);

  const flightReportQuery = useQuery({
    queryKey: [
      'smartdronehub',
      'flight-report',
      inspectionId,
      effectiveSessionId,
      effectiveFlightId ?? 'session',
    ],
    queryFn: () =>
      smartDroneHubApi.flightReport(
        inspectionId,
        effectiveSessionId!,
        effectiveFlightId ?? undefined,
      ),
    enabled: Boolean(inspectionId && effectiveSessionId) && expanded && !isSessionInProgressWithoutReport,
    retry: false,
  });

  const isAwaitingSessionCompletion =
    isSessionInProgressWithoutReport ||
    getProblemCode(flightReportQuery.error) === 'FIELD_SESSION_NOT_COMPLETED';

  const report = flightReportQuery.data;
  const violationsQuery = useQuery({
    queryKey: ['smartdronehub', 'violations', inspectionId, effectiveSessionId],
    queryFn: () => smartDroneHubApi.listAirspaceViolations(inspectionId, effectiveSessionId!),
    enabled: Boolean(
      inspectionId &&
        effectiveSessionId &&
        expanded &&
        typeof smartDroneHubApi.listAirspaceViolations === 'function',
    ),
    retry: false,
  });
  const violations: FlightAirspaceViolation[] = useMemo(() => {
    const raw = violationsQuery.data ?? [];
    if (!effectiveFlightId) return raw;
    return raw.filter((v) => !v.flightId || v.flightId === effectiveFlightId);
  }, [violationsQuery.data, effectiveFlightId]);
  const summarizedViolations = useMemo(() => {
    const byBucket = new Map<
      string,
      {
        key: string;
        kind: AirspaceAlertKind;
        zoneLabel: string | null;
        minDistanceMeters: number;
        count: number;
      }
    >();
    for (const v of violations) {
      const kind: AirspaceAlertKind =
        v.violationSeverity === 'NO_FLY_BREACH'
          ? 'NO_FLY_BREACH'
          : v.violationSeverity === 'RESTRICTED_ENTRY'
            ? 'RESTRICTED_ENTRY'
            : 'PROXIMITY';
      const zoneLabel = formatReadableAirspaceZoneName(v.zoneName, v.zoneCode);
      const key = `${kind}::${(zoneLabel ?? '__generic__').toLowerCase()}`;
      const dist = Number.isFinite(Number(v.distanceToZoneMeters))
        ? Math.max(0, Math.round(Number(v.distanceToZoneMeters)))
        : 0;
      const prev = byBucket.get(key);
      if (!prev) {
        byBucket.set(key, { key, kind, zoneLabel, minDistanceMeters: dist, count: 1 });
      } else {
        prev.minDistanceMeters = Math.min(prev.minDistanceMeters, dist);
        prev.count += 1;
      }
    }
    const rank = (kind: AirspaceAlertKind) =>
      kind === 'NO_FLY_BREACH' ? 0 : kind === 'RESTRICTED_ENTRY' ? 1 : 2;
    return Array.from(byBucket.values()).sort(
      (a, b) =>
        rank(a.kind) - rank(b.kind) ||
        a.minDistanceMeters - b.minDistanceMeters ||
        b.count - a.count,
    );
  }, [violations]);
  const trace: SmartDroneHubFlightTracePoint[] = useMemo(
    () => report?.flightTrace ?? [],
    [report?.flightTrace],
  );

  const enrichedSamples = useMemo(() => {
    const firstRecordedAt = trace
      .map((point) => point.recordedAt)
      .find((value) => value != null && Number.isFinite(Date.parse(value)));
    const firstRecordedAtMs = firstRecordedAt ? Date.parse(firstRecordedAt) : null;

    return trace.map((point, idx) => {
      const recordedAtMs = point.recordedAt ? Date.parse(point.recordedAt) : Number.NaN;
      const elapsedSec =
        firstRecordedAtMs != null && Number.isFinite(recordedAtMs) && recordedAtMs >= firstRecordedAtMs
          ? Math.round((recordedAtMs - firstRecordedAtMs) / 1000)
          : null;
      const battery = point.batteryPercent ?? null;
      return {
        ...point,
        idx,
        elapsedSec,
        altitude: point.altitudeMeters,
        speed: point.groundSpeedMps,
        battery,
        batteryAvailable: battery != null,
        mode: point.flightMode?.trim() ? point.flightMode.trim().toUpperCase() : '—',
      };
    });
  }, [trace]);

  const gpsSamples = useMemo(
    () =>
      enrichedSamples.filter(
        (point) =>
          Number.isFinite(point.latitude) &&
          Number.isFinite(point.longitude) &&
          !(Math.abs(point.latitude) < 1e-6 && Math.abs(point.longitude) < 1e-6),
      ),
    [enrichedSamples],
  );
  const hasAltitudeSamples = useMemo(
    () => enrichedSamples.some((point) => point.altitude != null && Number.isFinite(point.altitude)),
    [enrichedSamples],
  );
  const hasSpeedSamples = useMemo(
    () => enrichedSamples.some((point) => point.speed != null && Number.isFinite(point.speed)),
    [enrichedSamples],
  );

  const metrics = useMemo(() => {
    const altitudes = enrichedSamples
      .map((point) => point.altitudeMeters)
      .filter((value): value is number => value != null && Number.isFinite(value));
    const speeds = enrichedSamples
      .map((point) => point.groundSpeedMps)
      .filter((value): value is number => value != null && Number.isFinite(value));
    const maxAlt =
      report?.maxAltitudeMeters ?? (altitudes.length > 0 ? Math.max(...altitudes) : null);
    const avgAlt =
      altitudes.length > 0
        ? altitudes.reduce((total, value) => total + value, 0) / altitudes.length
        : null;
    const maxSpeed = speeds.length > 0 ? Math.max(...speeds) : null;
    // Exclude ground-idle 0 m/s samples (e.g. waiting after Start session or before Complete)
    // so cruise average speed reflects actual flight movement.
    const activeSpeeds = speeds.filter((value) => value > 0.1);
    const speedDenominator = activeSpeeds.length > 0 ? activeSpeeds : speeds;
    const avgSpeed =
      speedDenominator.length > 0
        ? speedDenominator.reduce((total, value) => total + value, 0) / speedDenominator.length
        : null;

    const firstBattery = enrichedSamples.find((sample) => sample.batteryAvailable)?.battery ?? null;
    const lastBattery = [...enrichedSamples].reverse().find((sample) => sample.batteryAvailable)?.battery ?? null;
    const startBat = report?.startBatteryPercent ?? firstBattery;
    const endBat = report?.endBatteryPercent ?? lastBattery;
    const batUsed = startBat == null || endBat == null ? null : Math.max(0, startBat - endBat);
    const durationMin =
      report?.durationSeconds != null && report.durationSeconds > 0
        ? report.durationSeconds / 60
        : null;
    const drainRatePerMin =
      batUsed == null || durationMin == null ? null : batUsed / durationMin;

    return {
      maxAlt,
      avgAlt,
      maxSpeed,
      avgSpeed,
      startBat,
      endBat,
      batUsed,
      drainRatePerMin,
    };
  }, [report, enrichedSamples]);

  const context = version?.reportContext;
  const sessionDrone = context?.fieldSessions?.at(-1);
  const resolvedAsset =
    assetName ??
    ([context?.assetName, context?.assetCode].filter(Boolean).join(' · ') || '—');
  const resolvedDrone =
    droneSummary ||
    formatDroneLabel(
      context?.assignedDrone?.manufacturer ?? sessionDrone?.droneManufacturer,
      context?.assignedDrone?.model ?? sessionDrone?.droneModel,
      context?.assignedDrone?.serialNumber ?? sessionDrone?.droneSerialNumber,
    ) ||
    '—';
  const resolvedPermit = flightPermitFileName ?? context?.flightPermitFileName ?? null;
  const telemetrySourceLabel =
    report?.telemetrySource === 'MISSION_PLANNER_MAVLINK'
      ? t('MAVLink telemetry')
      : report?.telemetrySource === 'SMARTDRONEHUB_SIMULATION'
        ? t('Simulation telemetry')
        : report?.telemetrySource === 'MANUAL_DECLARATION'
          ? t('Manual declaration')
          : report?.telemetrySource.startsWith('IMPORTED_LOG_')
            ? `${t('Imported flight log')} (${report.telemetrySource.replace('IMPORTED_LOG_', '')})`
            : t('Telemetry source unavailable');
  const isSimulationSource = report?.telemetrySource === 'SMARTDRONEHUB_SIMULATION';
  const isImportedSource = Boolean(report?.telemetrySource.startsWith('IMPORTED_LOG_'));
  const isLiveMavlink = report?.telemetrySource === 'MISSION_PLANNER_MAVLINK';
  const isStaleActiveState = Boolean(
    report?.endedAt &&
      (report.finalState === 'IN_FLIGHT' ||
        report.finalState === 'READY' ||
        report.finalState === 'RETURNING'),
  );
  const reportedFinalState =
    report?.finalState &&
    report.finalState !== 'UNKNOWN' &&
    !isStaleActiveState
      ? report.finalState
      : null;
  const hasFlightTrace = trace.length > 0;
  const isManualDeclaration = report?.telemetrySource === 'MANUAL_DECLARATION';
  const parsedNote = useMemo(
    () => parseFlightReportNote(report?.note, t),
    [report?.note, t],
  );
  const acquisitionMethodLabel = isLiveMavlink
    ? t('Live stream during flight')
    : isImportedSource
      ? t('Uploaded file after flight')
      : isSimulationSource
        ? t('Simulated telemetry')
        : isManualDeclaration
          ? t('Manual declaration')
          : t('Telemetry source unavailable');
  const hasAnyReportData = Boolean(
    report &&
      (hasFlightTrace ||
        (report.durationSeconds != null && report.durationSeconds > 0) ||
        (report.distanceFlownMeters != null && report.distanceFlownMeters > 0) ||
        report.maxAltitudeMeters != null ||
        report.startBatteryPercent != null ||
        report.endBatteryPercent != null ||
        report.note),
  );

  if (!effectiveSessionId) {
    return (
      <Alert severity="info" sx={{ borderRadius: '10px' }}>
        {t('No completed field session was found for this inspection.')}
      </Alert>
    );
  }

  const multiFlightSwitcher = multiFlightTotals ? (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        mb: 2,
        borderRadius: '10px',
        bgcolor: 'background.paper',
        borderColor: 'divider',
      }}
    >
      <Stack spacing={1.25}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1}
          sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between', flexWrap: 'wrap' }}
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            {locale === 'vi'
              ? multiFlightTotals.days > 1
                ? `Nhật ký nhiều ngày (${multiFlightTotals.count} chuyến · ${multiFlightTotals.days} ngày)`
                : `Các chuyến bay (${multiFlightTotals.count} chuyến)`
              : multiFlightTotals.days > 1
                ? `Multi-day Flight Log (${multiFlightTotals.count} flights · ${multiFlightTotals.days} days)`
                : `Flights (${multiFlightTotals.count} flights · 1 day)`}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
            {[
              `${t('Total')}: ${fmtDuration(multiFlightTotals.totalDurationSeconds)}`,
              `${fmtNum(multiFlightTotals.totalDistanceMeters, 0)} m`,
              multiFlightTotals.maxAltitudeMeters > 0
                ? `${t('Max altitude')} ${fmtNum(multiFlightTotals.maxAltitudeMeters, 1)} m`
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Typography>
        </Stack>

        <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', rowGap: 0.75 }}>
          {allFlights.map((flight) => {
            const selected = flight.id === effectiveFlightId;
            const rawLabel = flight.flightLabel?.trim();
            const cleanedLabel = rawLabel ? rawLabel.replace(/^#\s*/, '').replace(/\b(Flight|Chuyến)\s*#\s*/gi, '$1 ') : '';
            const primaryLabel = cleanedLabel || `${t('Flight')} ${flight.flightNumber}`;
            const labelParts = [
              multiFlightTotals.days > 1 ? flight.flightDate : null,
              primaryLabel,
            ].filter(Boolean);
            const chipText = `${labelParts.join(' · ')}${flight.flightDurationSeconds ? ` (${fmtDuration(flight.flightDurationSeconds)})` : ''}`;
            return (
              <Chip
                key={flight.id}
                size="small"
                clickable
                color={selected ? 'primary' : 'default'}
                variant={selected ? 'filled' : 'outlined'}
                onClick={() => {
                  setHoverIdx(null);
                  setSelectedFlightId(flight.id);
                }}
                label={chipText}
                sx={{ fontWeight: selected ? 700 : 500 }}
              />
            );
          })}
        </Stack>
      </Stack>
    </Paper>
  ) : null;

  const hasBreachViolation = summarizedViolations.some((v) => v.kind === 'NO_FLY_BREACH');
  const airspaceAlertsBanner =
    summarizedViolations.length > 0 ? (
      <Alert severity={hasBreachViolation ? 'error' : 'warning'} sx={{ borderRadius: '10px', py: 0.75 }}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          useFlexGap
          spacing={1}
          sx={{ alignItems: { sm: 'center' }, flexWrap: 'wrap' }}
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
            {locale === 'vi' ? 'Cảnh báo không phận' : 'Airspace Geofence Alerts'}
          </Typography>
          <Stack direction="row" useFlexGap spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            {summarizedViolations.slice(0, 6).map((v) => {
              const kindLabel =
                v.kind === 'NO_FLY_BREACH'
                  ? locale === 'vi'
                    ? 'Vào vùng cấm bay'
                    : 'Entered No-Fly Zone'
                  : v.kind === 'RESTRICTED_ENTRY'
                    ? locale === 'vi'
                      ? 'Vào vùng hạn chế bay'
                      : 'Entered Restricted Zone'
                    : locale === 'vi'
                      ? 'Gần vùng cấm bay'
                      : 'Near No-Fly Zone';
              const isBreach = v.kind === 'NO_FLY_BREACH';
              const labelParts = [
                kindLabel,
                v.zoneLabel,
                v.kind === 'PROXIMITY' && v.minDistanceMeters > 0
                  ? `${v.minDistanceMeters}m`
                  : null,
                v.count > 1 ? `${v.count}×` : null,
              ].filter(Boolean);
              return (
                <Chip
                  key={v.key}
                  size="small"
                  label={labelParts.join(' · ')}
                  sx={(theme) => ({
                    height: 24,
                    borderRadius: '6px',
                    fontWeight: 600,
                    fontSize: '0.75rem',
                    bgcolor: alpha(
                      isBreach ? theme.palette.error.main : theme.palette.warning.main,
                      0.09,
                    ),
                    color: isBreach ? theme.palette.error.dark : theme.palette.warning.dark,
                  })}
                />
              );
            })}
            {summarizedViolations.length > 6 && (
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {`+${summarizedViolations.length - 6}`}
              </Typography>
            )}
          </Stack>
        </Stack>
      </Alert>
    ) : null;

  const handleRefreshPendingReport = () => {
    void queryClient.invalidateQueries({
      queryKey: ['inspections', inspectionId, 'field-sessions'],
    });
    void violationsQuery.refetch();
    if (!isSessionInProgressWithoutReport) {
      void flightReportQuery.refetch();
    }
  };

  const content = (
    <Box>
      {multiFlightSwitcher}
      {isAwaitingSessionCompletion ? (
        <Stack spacing={1.5}>
          <Alert
            severity="info"
            sx={{ borderRadius: '10px', alignItems: { sm: 'center' } }}
            action={
              <Button
                size="small"
                color="inherit"
                startIcon={<RefreshRounded fontSize="small" />}
                onClick={handleRefreshPendingReport}
                sx={{ textTransform: 'none', fontWeight: 600, whiteSpace: 'nowrap' }}
              >
                {locale === 'vi' ? 'Kiểm tra lại' : 'Refresh'}
              </Button>
            }
          >
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              {locale === 'vi'
                ? 'Phiên bay hiện trường đang diễn ra'
                : 'Field session in progress'}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {locale === 'vi'
                ? 'Báo cáo chuyến bay sẽ hiển thị sau khi Inspector hoàn tất hoặc nhập nhật ký chuyến bay.'
                : 'The flight report will appear once a flight log is recorded or the active field session is completed.'}
            </Typography>
          </Alert>
          {airspaceAlertsBanner}
        </Stack>
      ) : (
        <QueryState
          isLoading={flightReportQuery.isLoading}
          error={flightReportQuery.error}
          onRetry={() => void flightReportQuery.refetch()}
          loadingLabel={t('Loading recorded flight data…')}
        >
      {report && isManualDeclaration ? (
        <Stack spacing={1.5}>
          <Alert severity="warning" sx={{ borderRadius: '10px' }}>
            {t('This flight summary is an Inspector declaration; no telemetry trace was imported or recorded.')}
          </Alert>
          <Paper variant="outlined" sx={{ p: 2, borderRadius: '10px' }}>
            <Stack spacing={1}>
              <Chip
                color="warning"
                variant="outlined"
                label={t('Manual declaration · no telemetry')}
                sx={{ alignSelf: 'flex-start' }}
              />
              {reportedFinalState && (
                <MetaItem label={t('Reported state')} value={reportedFinalState} />
              )}
              <MetaItem
                label={t('Estimated flight duration')}
                value={fmtDuration(report.durationSeconds)}
              />
              <MetaItem
                label={t('Estimated maximum altitude')}
                value={report.maxAltitudeMeters == null ? '—' : `${fmtNum(report.maxAltitudeMeters, 1)} m`}
              />
              <MetaItem
                label={t('Inspector field note')}
                value={parsedNote.conciseNote ?? report.note ?? '—'}
              />
            </Stack>
          </Paper>
        </Stack>
      ) : report?.telemetrySource === 'NONE' ? (
        <Alert severity="info" sx={{ borderRadius: '10px' }}>
          {t('No flight telemetry or imported flight log was recorded for this field session.')}
        </Alert>
      ) : report && hasAnyReportData ? (
        <Stack spacing={2.5}>
          {/* 1. Flight Sortie & Compliance Header */}
          <Paper
            variant="outlined"
            sx={{
              p: 2,
              borderRadius: '10px',
              bgcolor: 'background.paper',
              borderColor: 'divider',
            }}
          >
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.5}
              sx={{
                alignItems: { sm: 'center' },
                justifyContent: 'space-between',
                mb: 2,
                pb: 1.5,
                borderBottom: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Stack
                direction="row"
                spacing={1.25}
                sx={{ alignItems: 'center', flexWrap: 'wrap' }}
              >
                <FlightTakeoffRounded color="primary" />
                <Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                    {isImportedSource
                      ? t('Imported flight log summary')
                      : isSimulationSource
                        ? t('Simulated flight telemetry')
                        : t('Flight report')}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {`REF: SDI-FLT-${(effectiveFlightId ?? effectiveSessionId).slice(0, 8).toUpperCase()} · ${telemetrySourceLabel}`}
                  </Typography>
                </Box>
              </Stack>
              <Stack
                direction="row"
                spacing={1}
                sx={{ alignItems: 'center', flexWrap: 'wrap' }}
              >
                <Chip
                  size="small"
                  color="default"
                  variant="outlined"
                  label={`${t('Data source')}: ${acquisitionMethodLabel}`}
                  sx={{ fontWeight: 600 }}
                />
                {reportedFinalState && (
                  <Chip
                    size="small"
                    variant="outlined"
                    label={`${t('Reported state')}: ${t(reportedFinalState)}`}
                    sx={{ fontWeight: 700 }}
                  />
                )}
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<PrintRounded fontSize="small" />}
                  onClick={() => window.print()}
                  sx={{ textTransform: 'none', fontWeight: 600 }}
                >
                  {t('Print / Export PDF')}
                </Button>
              </Stack>
            </Stack>

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: '1fr',
                  sm: 'repeat(2, minmax(0, 1fr))',
                  md: parsedNote.importedFileName
                    ? 'minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, 1.3fr) minmax(0, 0.9fr)'
                    : 'minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, 1.45fr)',
                },
                gap: 2,
              }}
            >
              <MetaItem
                label={t('Flight time')}
                noWrap={false}
                value={
                  report.startedAt && report.endedAt
                    ? `${formatDateTime(report.startedAt)} – ${formatDateTime(report.endedAt)}`
                    : report.startedAt
                      ? formatDateTime(report.startedAt)
                      : '—'
                }
              />
              <MetaItem label={t('Assigned Drone')} value={resolvedDrone} noWrap={false} />
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  variant="caption"
                  sx={{ color: 'text.secondary', fontWeight: 600, display: 'block', mb: 0.25 }}
                >
                  {t('Flight permit')}
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
                  <Tooltip title={resolvedPermit ?? ''}>
                    <Typography
                      variant="body2"
                      noWrap
                      sx={{ fontWeight: 600, color: 'text.primary', minWidth: 0 }}
                    >
                      {resolvedPermit ?? t('No permit document details available')}
                    </Typography>
                  </Tooltip>
                  {resolvedPermit && (
                    <Button
                      size="small"
                      variant="text"
                      startIcon={<VisibilityOutlined sx={{ fontSize: 14 }} />}
                      onClick={() => setPermitDialogOpen(true)}
                      sx={{
                        minWidth: 0,
                        minHeight: 20,
                        py: 0,
                        px: 0.5,
                        flexShrink: 0,
                        whiteSpace: 'nowrap',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        textTransform: 'none',
                      }}
                    >
                      {t('View permit')}
                    </Button>
                  )}
                </Box>
              </Box>
              {parsedNote.importedFileName && (
                <MetaItem label={t('Log file')} value={parsedNote.importedFileName} />
              )}
              {parsedNote.conciseNote && (
                <Box sx={{ gridColumn: '1 / -1', minWidth: 0 }}>
                  <MetaItem
                    label={t('Flight data note')}
                    value={parsedNote.conciseNote}
                    noWrap={false}
                  />
                </Box>
              )}
            </Box>
          </Paper>

          <FlightPermitPreviewDialog
            open={permitDialogOpen}
            onClose={() => setPermitDialogOpen(false)}
            inspectionId={inspectionId}
            fileName={resolvedPermit ?? undefined}
            uploadedAt={context?.flightPermitUploadedAt}
            assetName={resolvedAsset !== '—' ? resolvedAsset : null}
            droneSummary={resolvedDrone !== '—' ? resolvedDrone : null}
          />

          {isSimulationSource && (
            <Alert severity="info" sx={{ borderRadius: '10px' }}>
              {t('This view shows simulated telemetry from SmartDroneHub rather than aircraft hardware sensors.')}
            </Alert>
          )}
          {/* 2. Core 5 KPI Stat Tiles */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: 'repeat(2, 1fr)',
                md: 'repeat(3, 1fr)',
                lg: 'repeat(5, 1fr)',
              },
              gap: 1.5,
            }}
          >
            <StatTile
              label={t('Duration')}
              value={fmtDuration(report.durationSeconds)}
            />
            <StatTile
              label={t('GPS distance')}
              value={report.distanceFlownMeters == null ? '—' : `${fmtNum(report.distanceFlownMeters, 1)} m`}
            />
            <StatTile
              label={t('Max altitude')}
              value={metrics.maxAlt == null ? '—' : `${fmtNum(metrics.maxAlt, 1)} m`}
              sub={metrics.avgAlt == null ? null : `${t('Avg')}: ${fmtNum(metrics.avgAlt, 1)} m`}
            />
            <StatTile
              label={t('Peak speed')}
              value={trace.some((point) => point.groundSpeedMps != null) ? `${fmtNum(metrics.maxSpeed, 1)} m/s` : '—'}
              sub={trace.some((point) => point.groundSpeedMps != null) ? `${t('Avg')}: ${fmtNum(metrics.avgSpeed, 1)} m/s` : null}
            />
            <StatTile
              label={t('Battery')}
              value={metrics.startBat == null || metrics.endBat == null ? '—' : `${metrics.startBat}% → ${metrics.endBat}%`}
              sub={metrics.batUsed == null ? null : `-${metrics.batUsed}%`}
            />
          </Box>

          {airspaceAlertsBanner}

          {/* 3. Synchronized 4-Panel Telemetry Charts */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' },
              gap: 2,
            }}
          >
            {gpsSamples.length > 0 ? (
              <GpsTrajectoryMapCard
                samples={gpsSamples}
                evidenceList={evidenceList}
                pal={pal}
                hoverIdx={hoverIdx}
                onHoverIdx={setHoverIdx}
              />
            ) : (
              <Alert severity="info" sx={{ borderRadius: '10px', alignSelf: 'start' }}>
                {t('No GPS trajectory points were supplied in this source.')}
              </Alert>
            )}

            {hasAltitudeSamples && metrics.maxAlt != null && metrics.avgAlt != null ? (
              <SingleSeriesTimelineCard
                icon={<TerrainRounded fontSize="small" color="primary" />}
                title={t('Altitude Profile (m)')}
                unit="m"
                color={pal.series1}
                samples={enrichedSamples}
                getValue={(s) => s.altitude}
                maxValue={Math.max(10, Math.ceil(metrics.maxAlt * 1.15))}
                pal={pal}
                hoverIdx={hoverIdx}
                onHoverIdx={setHoverIdx}
              />
            ) : (
              <Alert severity="info" sx={{ borderRadius: '10px', alignSelf: 'start' }}>
                {t('Altitude data not included in this log')}
              </Alert>
            )}

            {hasSpeedSamples && metrics.maxSpeed != null && metrics.avgSpeed != null ? (
              <SingleSeriesTimelineCard
                icon={<SpeedRounded fontSize="small" color="primary" />}
                title={t('Ground Speed (m/s)')}
                unit="m/s"
                color={pal.series2}
                samples={enrichedSamples}
                getValue={(s) => s.speed}
                maxValue={Math.max(5, Math.ceil(metrics.maxSpeed * 1.2))}
                pal={pal}
                hoverIdx={hoverIdx}
                onHoverIdx={setHoverIdx}
              />
            ) : (
              <Alert severity="info" sx={{ borderRadius: '10px', alignSelf: 'start' }}>
                {t('Speed data not included in this log')}
              </Alert>
            )}

            {metrics.startBat == null || metrics.endBat == null ? (
              <Alert severity="info" sx={{ borderRadius: '10px', alignSelf: 'start' }}>
                {t('Battery data not included in this log')}
              </Alert>
            ) : (
              <BatterySummaryCard
                samples={enrichedSamples}
                pal={pal}
                hoverIdx={hoverIdx}
                onHoverIdx={setHoverIdx}
              />
            )}
          </Box>

          {report.debugLog && (
            <FlightDebugLogSection
              debugLog={report.debugLog}
              fieldSessionId={report.fieldSessionId}
              open={debugLogOpen}
              onToggle={() => setDebugLogOpen((prev) => !prev)}
              formatDateTime={formatDateTime}
              t={t}
            />
          )}
        </Stack>
        ) : (
          <Alert severity="info" sx={{ borderRadius: '10px' }}>
            {t('No flight telemetry or imported flight log was recorded for this field session.')}
          </Alert>
        )
      }
        </QueryState>
      )}
    </Box>
  );

  if (!collapsible) {
    return content;
  }

  return (
    <Paper
      variant="outlined"
      sx={{
        borderRadius: '10px',
        borderColor: 'divider',
        bgcolor: 'background.paper',
        overflow: 'hidden',
      }}
    >
      <Box
        component="button"
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        sx={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
          py: 1.5,
          border: 0,
          bgcolor: 'transparent',
          cursor: 'pointer',
          textAlign: 'left',
          '&:hover': { bgcolor: 'action.hover' },
        }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <FlightTakeoffRounded color="primary" fontSize="small" />
          <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'text.primary' }}>
            {t('Flight report')}
          </Typography>
          {isAwaitingSessionCompletion && (
            <Chip
              size="small"
              color="info"
              variant="outlined"
              label={locale === 'vi' ? 'Đang bay hiện trường' : 'Session in progress'}
              sx={{ fontWeight: 600 }}
            />
          )}
        </Stack>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'primary.main' }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {expanded ? t('Hide flight report') : t('Show flight report')}
          </Typography>
          {expanded ? <ExpandLessRounded fontSize="small" /> : <ExpandMoreRounded fontSize="small" />}
        </Stack>
      </Box>

      <Collapse in={expanded} unmountOnExit>
        <Box sx={{ p: 2, pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
          {content}
        </Box>
      </Collapse>
    </Paper>
  );
}

function MetaItem({
  label,
  value,
  noWrap = true,
}: {
  label: string;
  value: string;
  noWrap?: boolean;
}) {
  const display = value || '—';
  const valueNode = (
    <Typography
      variant="body2"
      noWrap={noWrap}
      sx={{ fontWeight: 600, color: 'text.primary' }}
    >
      {display}
    </Typography>
  );
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography
        variant="caption"
        sx={{ color: 'text.secondary', fontWeight: 600, display: 'block', mb: 0.25 }}
      >
        {label}
      </Typography>
      {noWrap ? <Tooltip title={display}>{valueNode}</Tooltip> : valueNode}
    </Box>
  );
}

function StatTile({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string | null | undefined;
}) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 1.75,
        borderRadius: '10px',
        bgcolor: 'background.paper',
        borderColor: 'divider',
      }}
    >
      <Typography
        variant="caption"
        sx={{
          color: 'text.secondary',
          fontWeight: 600,
          display: 'block',
          mb: 0.5,
        }}
      >
        {label}
      </Typography>
      <Typography
        sx={{
          fontSize: '1rem',
          fontWeight: 700,
          color: 'text.primary',
          lineHeight: 1.2,
        }}
      >
        {value}
      </Typography>
      {sub && (
        <Typography
          variant="caption"
          sx={{ color: 'text.secondary', display: 'block', mt: 0.5 }}
        >
          {sub}
        </Typography>
      )}
    </Paper>
  );
}

interface EnrichedSample extends SmartDroneHubFlightTracePoint {
  idx: number;
  elapsedSec: number | null;
  altitude: number | null;
  speed: number | null;
  battery: number | null;
  batteryAvailable: boolean;
  mode: string;
}

function GpsTrajectoryMapCard({
  samples,
  evidenceList,
  pal,
  hoverIdx,
  onHoverIdx,
}: {
  samples: EnrichedSample[];
  evidenceList: EvidenceItem[];
  pal: typeof VIZ_PALETTE.light;
  hoverIdx: number | null;
  onHoverIdx: (idx: number | null) => void;
}) {
  const { t } = useLocale();
  const hasAltitudeFor3d = useMemo(
    () => samples.some((sample) => sample.altitude != null && Number.isFinite(sample.altitude)),
    [samples],
  );
  const [expanded, setExpanded] = useState(false);
  const [viewDimension, setViewDimension] = useState<'2d' | '3d'>(hasAltitudeFor3d ? '3d' : '2d');
  const [mapStyle, setMapStyle] = useState<'street' | 'satellite'>('street');
  const [lockedIdx, setLockedIdx] = useState<number | null>(null);
  const effectiveDimension = hasAltitudeFor3d ? viewDimension : '2d';

  const geoEvidence = useMemo(
    () =>
      evidenceList.filter(
        (e) => e.latitude != null && e.longitude != null && !e.isDeleted,
      ),
    [evidenceList],
  );

  const activeIdx = hoverIdx ?? lockedIdx;
  const activeSample =
    activeIdx != null && samples[activeIdx] ? samples[activeIdx] : null;

  return (
    <>
      <Paper
        variant="outlined"
        sx={{
          p: 2,
          borderRadius: '10px',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Stack
          direction="row"
          spacing={1}
          sx={{
            minHeight: 28,
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            rowGap: 0.75,
            mb: 1.25,
          }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <RouteRounded fontSize="small" color="primary" />
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              {t('Flight Path Map')}
            </Typography>
            <LegendSwatch color={pal.series3} label={t('Start')} />
            <LegendSwatch color={pal.series2} label={t('End')} />
          </Stack>

          <Stack
            direction="row"
            spacing={0.75}
            sx={{ alignItems: 'center', flexShrink: 0 }}
          >
            {activeSample && (
              <Chip
                size="small"
                label={`${fmtOffsetSec(activeSample.elapsedSec)} · ${activeSample.altitude == null ? '—' : `${activeSample.altitude.toFixed(1)} m`}`}
                sx={{ height: 22, fontSize: '0.75rem', fontWeight: 600 }}
              />
            )}
            <Button
              size="small"
              variant={effectiveDimension === '3d' ? 'contained' : 'outlined'}
              disabled={!hasAltitudeFor3d}
              onClick={() =>
                setViewDimension((d) => (d === '2d' ? '3d' : '2d'))
              }
              sx={{
                minWidth: 38,
                height: 24,
                px: 1,
                fontSize: '0.75rem',
                fontWeight: 700,
                textTransform: 'none',
              }}
            >
              {effectiveDimension === '3d' ? '3D' : '2D'}
            </Button>
            <Button
              size="small"
              variant={mapStyle === 'satellite' ? 'contained' : 'outlined'}
              onClick={() =>
                setMapStyle((s) => (s === 'street' ? 'satellite' : 'street'))
              }
              sx={{
                height: 24,
                px: 1,
                fontSize: '0.75rem',
                fontWeight: 600,
                textTransform: 'none',
              }}
            >
              {mapStyle === 'satellite' ? t('Satellite') : t('Map')}
            </Button>
            <IconButton
              size="small"
              onClick={() => setExpanded(true)}
              title={t('Expand Map')}
              sx={{
                width: 24,
                height: 24,
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: '8px',
              }}
            >
              <OpenInFullRounded sx={{ fontSize: 14 }} />
            </IconButton>
          </Stack>
        </Stack>

        <MapLibreFlightTrajectoryCanvas
          samples={samples}
          geoEvidence={geoEvidence}
          height={235}
          viewDimension={effectiveDimension}
          mapStyle={mapStyle}
          activeIdx={activeIdx}
          onSelectIdx={setLockedIdx}
          onHoverIdx={onHoverIdx}
        />
      </Paper>

      <Dialog
        open={expanded}
        onClose={() => setExpanded(false)}
        maxWidth="lg"
        fullWidth
      >
        <DialogTitle
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            rowGap: 1,
            py: 1.5,
          }}
        >
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
            <RouteRounded color="primary" />
            <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
              {t('Flight Path Map')}
            </Typography>
            <LegendSwatch color={pal.series3} label={t('Start')} />
            <LegendSwatch color={pal.series2} label={t('End')} />
          </Stack>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
            {activeSample && (
              <Chip
                size="small"
                label={`${fmtOffsetSec(activeSample.elapsedSec)} · ${activeSample.altitude == null ? '—' : `${activeSample.altitude.toFixed(1)} m`}`}
                sx={{ height: 24, fontSize: '0.75rem', fontWeight: 600 }}
              />
            )}
            <Button
              size="small"
              variant={effectiveDimension === '3d' ? 'contained' : 'outlined'}
              disabled={!hasAltitudeFor3d}
              startIcon={<ViewInArRounded fontSize="small" />}
              onClick={() =>
                setViewDimension((d) => (d === '2d' ? '3d' : '2d'))
              }
              sx={{ textTransform: 'none', fontWeight: 600 }}
            >
              {effectiveDimension === '3d' ? t('3D View') : t('2D View')}
            </Button>
            <Button
              size="small"
              variant="outlined"
              startIcon={<LayersRounded fontSize="small" />}
              onClick={() =>
                setMapStyle((s) => (s === 'street' ? 'satellite' : 'street'))
              }
              sx={{ textTransform: 'none', fontWeight: 600 }}
            >
              {mapStyle === 'street' ? t('Satellite') : t('Street Map')}
            </Button>
            <IconButton size="small" aria-label={t('Close')} onClick={() => setExpanded(false)}>
              <CloseRounded />
            </IconButton>
          </Stack>
        </DialogTitle>
        <DialogContent dividers sx={{ p: 2 }}>
          <MapLibreFlightTrajectoryCanvas
            samples={samples}
            geoEvidence={geoEvidence}
            height={560}
            isDialog
            viewDimension={effectiveDimension}
            mapStyle={mapStyle}
            activeIdx={activeIdx}
            onSelectIdx={setLockedIdx}
            onHoverIdx={onHoverIdx}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

function SingleSeriesTimelineCard({
  icon,
  title,
  unit,
  color,
  samples,
  getValue,
  maxValue,
  pal,
  hoverIdx,
  onHoverIdx,
}: {
  icon: React.ReactNode;
  title: string;
  unit: string;
  color: string;
  samples: EnrichedSample[];
  getValue: (s: EnrichedSample) => number | null;
  maxValue: number;
  pal: typeof VIZ_PALETTE.light;
  hoverIdx: number | null;
  onHoverIdx: (idx: number | null) => void;
}) {
  const w = 480;
  const h = 235;
  const padL = 44;
  const padR = 24;
  const padT = 22;
  const padB = 30;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const coords = useMemo(() => {
    const validSamples = samples
      .map((sample) => {
        const raw = getValue(sample);
        if (raw == null || !Number.isFinite(raw)) return null;
        return { sample, val: Math.max(0, raw) };
      })
      .filter((entry): entry is { sample: EnrichedSample; val: number } => entry != null);

    if (validSamples.length === 0) return [];
    return validSamples.map(({ sample, val }, idx) => {
      const x =
        padL + (idx / Math.max(1, validSamples.length - 1)) * plotW;
      const y = padT + plotH - (Math.min(val, maxValue) / maxValue) * plotH;
      return {
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        val,
        sample,
      };
    });
  }, [samples, getValue, maxValue, plotW, plotH]);

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
    .join(' ');

  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords.at(-1)!.x} ${padT + plotH} L ${coords[0]!.x} ${padT + plotH} Z`
      : '';

  const peakCoord = useMemo(() => {
    if (coords.length === 0) return null;
    return coords.reduce((best, cur) => (cur.val > best.val ? cur : best), coords[0]!);
  }, [coords]);

  const hoveredCoord =
    hoverIdx != null ? coords.find((coord) => coord.sample.idx === hoverIdx) ?? null : null;

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        borderRadius: '10px',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Stack
        direction="row"
        spacing={1}
        sx={{
          minHeight: 28,
          alignItems: 'center',
          justifyContent: 'space-between',
          mb: 1.25,
        }}
      >
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
          {icon}
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            {title}
          </Typography>
        </Stack>

        {hoveredCoord && (
          <Chip
            size="small"
            variant="outlined"
            label={`${fmtOffsetSec(hoveredCoord.sample.elapsedSec)} · ${hoveredCoord.val.toFixed(1)} ${unit}`}
            sx={{ fontWeight: 600, height: 22, fontSize: '0.75rem' }}
          />
        )}
      </Stack>

      <Box
        sx={{
          flex: 1,
          minHeight: 235,
          borderRadius: '8px',
          bgcolor: pal.surface,
          border: '1px solid',
          borderColor: 'divider',
          p: 0.5,
          display: 'flex',
          alignItems: 'center',
        }}
      >
        <Box
          component="svg"
          viewBox={`0 0 ${w} ${h}`}
          sx={{ width: '100%', height: 225, display: 'block' }}
          onMouseLeave={() => onHoverIdx(null)}
        >
          {/* Single Y-axis with solid 1px hairline gridlines */}
          {[0, 0.5, 1].map((r) => {
            const y = padT + plotH - r * plotH;
            const tickVal = (r * maxValue).toFixed(maxValue >= 10 ? 0 : 1);
            return (
              <g key={r}>
                <line
                  x1={padL}
                  y1={y}
                  x2={w - padR}
                  y2={y}
                  stroke={pal.grid}
                  strokeWidth="1"
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill={pal.axisText}
                  fontSize="10"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {tickVal} {unit}
                </text>
              </g>
            );
          })}

          {/* X-axis time ticks (Start, Mid, End) */}
          {coords.length > 1 &&
            [...new Set([0, Math.floor((coords.length - 1) / 2), coords.length - 1])].map(
              (idx) => {
                const c = coords[idx]!;
                return (
                  <text
                    key={`xtick-${idx}`}
                    x={c.x}
                    y={h - 8}
                    textAnchor={
                      idx === 0
                        ? 'start'
                        : idx === coords.length - 1
                          ? 'end'
                          : 'middle'
                    }
                    fill={pal.axisText}
                    fontSize="10"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {fmtOffsetSec(c.sample.elapsedSec)}
                  </text>
                );
              },
            )}

          {/* 10% opacity area wash + 2px solid line */}
          {areaPath && (
            <path d={areaPath} fill={color} fillOpacity={0.1} />
          )}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={color}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Synchronized vertical hover crosshair */}
          {hoveredCoord && (
            <line
              x1={hoveredCoord.x}
              y1={padT}
              x2={hoveredCoord.x}
              y2={padT + plotH}
              stroke={pal.axisText}
              strokeWidth="1"
            />
          )}

          {/* Selective direct labels: only Peak and End (never a number on every point) */}
          {peakCoord && (
            <text
              x={peakCoord.x}
              y={Math.max(14, peakCoord.y - 8)}
              textAnchor="middle"
              fill={pal.textPrimary}
              fontSize="10"
              fontWeight="700"
            >
              {`${peakCoord.val.toFixed(1)} ${unit}`}
            </text>
          )}

          {/* Data markers with 2px surface ring & wide hit targets */}
          {coords.map((c, idx) => {
            const isHovered = hoverIdx === c.sample.idx;
            const isEndpoint = idx === 0 || idx === coords.length - 1;
            const isPeak = peakCoord?.sample.idx === c.sample.idx;
            return (
              <g
                key={`pt-${c.sample.idx}`}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => onHoverIdx(c.sample.idx)}
              >
                {(isHovered || isEndpoint || isPeak) && (
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={isHovered ? 5.5 : 4}
                    fill={color}
                    stroke={pal.surface}
                    strokeWidth="2"
                  />
                )}
                <rect
                  x={c.x - plotW / Math.max(2, coords.length * 2)}
                  y={padT}
                  width={plotW / Math.max(1, coords.length)}
                  height={plotH}
                  fill="transparent"
                />
              </g>
            );
          })}
        </Box>
      </Box>
    </Paper>
  );
}

function BatterySummaryCard({
  samples,
  pal,
  hoverIdx,
  onHoverIdx,
}: {
  samples: EnrichedSample[];
  pal: typeof VIZ_PALETTE.light;
  hoverIdx: number | null;
  onHoverIdx: (idx: number | null) => void;
}) {
  const { t } = useLocale();
  const w = 480;
  const h = 235;
  const padL = 44;
  const padR = 24;
  const padT = 16;
  const padB = 22;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const coords = useMemo(() => {
    const validSamples = samples.filter(
      (sample): sample is EnrichedSample & { battery: number } =>
        sample.batteryAvailable && sample.battery != null && Number.isFinite(sample.battery),
    );
    if (validSamples.length === 0) return [];
    return validSamples.map((s, idx) => {
      const clampedBattery = Math.max(0, Math.min(100, s.battery));
      const x = padL + (idx / Math.max(1, validSamples.length - 1)) * plotW;
      const y = padT + plotH - (clampedBattery / 100) * plotH;
      return {
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        bat: clampedBattery,
        sample: s,
      };
    });
  }, [samples, plotW, plotH]);

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
    .join(' ');
  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords.at(-1)!.x} ${padT + plotH} L ${coords[0]!.x} ${padT + plotH} Z`
      : '';
  const hovered =
    hoverIdx != null ? coords.find((coord) => coord.sample.idx === hoverIdx) ?? null : null;

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        borderRadius: '10px',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Stack
        direction="row"
        spacing={1}
        sx={{
          minHeight: 28,
          alignItems: 'center',
          justifyContent: 'space-between',
          mb: 1.25,
        }}
      >
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
          <BatteryChargingFullRounded fontSize="small" color="primary" />
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            {t('Battery Profile (%)')}
          </Typography>
        </Stack>
        {hovered && (
          <Chip
            size="small"
            variant="outlined"
            label={`${fmtOffsetSec(hovered.sample.elapsedSec)} · ${hovered.sample.batteryAvailable ? `${hovered.bat}%` : '—'}${hovered.sample.mode !== '—' ? ` · ${hovered.sample.mode}` : ''}`}
            sx={{ fontWeight: 600, height: 22, fontSize: '0.75rem' }}
          />
        )}
      </Stack>

      <Box
        sx={{
          flex: 1,
          minHeight: 235,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <Box
          sx={{
            flex: 1,
            borderRadius: '8px',
            bgcolor: pal.surface,
            border: '1px solid',
            borderColor: 'divider',
            p: 0.5,
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <Box
            component="svg"
            viewBox={`0 0 ${w} ${h}`}
            sx={{
              width: '100%',
              height: 225,
              display: 'block',
            }}
            onMouseLeave={() => onHoverIdx(null)}
          >
            {[0, 0.5, 1].map((r) => {
              const y = padT + plotH - r * plotH;
              return (
                <g key={r}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={w - padR}
                    y2={y}
                    stroke={pal.grid}
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fill={pal.axisText}
                    fontSize="9.5"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {Math.round(r * 100)}%
                  </text>
                </g>
              );
            })}

            {areaPath && (
              <path d={areaPath} fill={pal.series3} fillOpacity={0.1} />
            )}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke={pal.series3}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            )}

            {coords.map((c, idx) => {
              const isEndpoint = idx === 0 || idx === coords.length - 1;
              const isHovered = hoverIdx === c.sample.idx;
              return (
                <g
                  key={`bat-pt-${c.sample.idx}`}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => onHoverIdx(c.sample.idx)}
                >
                  {(isEndpoint || isHovered) && (
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={isHovered ? 5 : 4}
                      fill={pal.series3}
                      stroke={pal.surface}
                      strokeWidth="2"
                    />
                  )}
                </g>
              );
            })}
          </Box>
        </Box>
      </Box>
    </Paper>
  );
}

function LegendSwatch({ color, label }: { color: string; label: string }) {
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
      <Box
        sx={{
          width: 10,
          height: 10,
          borderRadius: '6px',
          bgcolor: color,
          flexShrink: 0,
        }}
      />
      <Typography
        variant="caption"
        sx={{ color: 'text.secondary', fontWeight: 600, lineHeight: 1.2 }}
      >
        {label}
      </Typography>
    </Stack>
  );
}

function fmtDebugNum(value: number | null | undefined, digits = 2): string {
  return value != null && Number.isFinite(value) ? value.toFixed(digits) : '—';
}

function fmtDebugInt(value: number | null | undefined): string {
  return value != null && Number.isFinite(value) ? String(Math.round(value)) : '—';
}

function FlightDebugLogSection({
  debugLog,
  fieldSessionId,
  open,
  onToggle,
  formatDateTime,
  t,
}: {
  debugLog: SmartDroneHubFlightDebugLog;
  fieldSessionId: string;
  open: boolean;
  onToggle: () => void;
  formatDateTime: (iso: string) => string;
  t: (key: string) => string;
}) {
  const events = debugLog.events ?? [];
  const samples = debugLog.samples ?? [];
  const summary = debugLog.summary ?? null;
  const warnCount = events.filter((ev) => {
    const sev = (ev.severity ?? '').toUpperCase();
    return sev === 'WARN' || sev === 'WARNING' || sev === 'ERROR' || sev === 'CRITICAL';
  }).length;

  const handleDownloadJson = () => {
    if (typeof window === 'undefined' || typeof Blob === 'undefined') {
      return;
    }
    const blob = new Blob([JSON.stringify(debugLog, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `flight-debug-${fieldSessionId || 'session'}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <Paper
      variant="outlined"
      sx={{
        borderRadius: '10px',
        borderStyle: 'dashed',
        bgcolor: 'background.default',
        overflow: 'hidden',
      }}
    >
      <Button
        fullWidth
        onClick={onToggle}
        aria-expanded={open}
        sx={{
          justifyContent: 'space-between',
          textTransform: 'none',
          px: 2,
          py: 1.15,
          color: 'text.secondary',
          borderRadius: 0,
        }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0, flexWrap: 'wrap' }}>
          <BugReportRounded fontSize="small" color="action" />
          <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.primary' }}>
            {t('Technical MAVLink debug log')}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {t('Collapsed by default — detailed telemetry diagnostics for troubleshooting')}
          </Typography>
        </Stack>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexShrink: 0, ml: 1 }}>
          {debugLog.bridgeSource && (
            <Chip size="small" variant="outlined" label={debugLog.bridgeSource} />
          )}
          <Chip
            size="small"
            variant="outlined"
            label={`${events.length} ev · ${samples.length} smp`}
          />
          {warnCount > 0 && (
            <Chip size="small" color="warning" variant="outlined" label={`${warnCount} warn`} />
          )}
          {open ? <ExpandLessRounded fontSize="small" /> : <ExpandMoreRounded fontSize="small" />}
        </Stack>
      </Button>

      <Collapse in={open} unmountOnExit>
        <Stack spacing={2} sx={{ px: 2, pb: 2, pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
          <Stack
            direction="row"
            spacing={1}
            sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}
          >
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
              <Chip
                size="small"
                variant="outlined"
                label={`${t('Source')}: ${debugLog.bridgeSource ?? 'MAVLink'}`}
              />
              <Chip
                size="small"
                variant="outlined"
                label={`${t('Frames ingested')}: ${debugLog.framesIngested ?? 0}`}
              />
              <Chip
                size="small"
                variant="outlined"
                color={warnCount > 0 ? 'warning' : 'default'}
                label={`${t('Warnings / Errors')}: ${warnCount}`}
              />
            </Stack>
            <Button
              size="small"
              variant="outlined"
              startIcon={<DownloadRounded fontSize="small" />}
              onClick={handleDownloadJson}
              sx={{ textTransform: 'none', fontWeight: 600, borderRadius: '8px' }}
            >
              {t('Download debug JSON')}
            </Button>
          </Stack>

          {summary && (
            <Box>
              <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary', display: 'block', mb: 1 }}>
                {t('Diagnostics summary')}
              </Typography>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)', lg: 'repeat(5, 1fr)' },
                  gap: 1.25,
                }}
              >
                <StatTile
                  label={t('Voltage / Peak current')}
                  value={`${fmtDebugNum(summary.minVoltageV, 2)} V`}
                  sub={`Peak: ${fmtDebugNum(summary.maxCurrentA, 1)} A`}
                />
                <StatTile
                  label={t('GPS HDOP range')}
                  value={`${fmtDebugNum(summary.minHdop, 2)} – ${fmtDebugNum(summary.maxHdop, 2)}`}
                />
                <StatTile
                  label={t('Peak vibration (X/Y/Z) & clipping')}
                  value={`${fmtDebugNum(summary.maxVibrationX, 1)} / ${fmtDebugNum(summary.maxVibrationY, 1)} / ${fmtDebugNum(summary.maxVibrationZ, 1)}`}
                  sub={`Clip: ${summary.totalClipping ?? 0}`}
                />
                <StatTile
                  label={t('EKF max variance (Mag / PosH)')}
                  value={`${fmtDebugNum(summary.maxCompassVariance, 3)} / ${fmtDebugNum(summary.maxPosHorizVariance, 3)}`}
                />
                <StatTile
                  label={t('RC trim range (CH1 / CH2 PWM)')}
                  value={`CH1 ${fmtDebugInt(summary.ch1Min)}–${fmtDebugInt(summary.ch1Max)}`}
                  sub={`CH2 ${fmtDebugInt(summary.ch2Min)}–${fmtDebugInt(summary.ch2Max)}`}
                />
                {(summary.minBoardVoltageV != null ||
                  summary.minRadioTxBuf != null ||
                  summary.maxRadioRxErrors != null) && (
                  <StatTile
                    label={t('FC 5V rail / Radio link')}
                    value={`${summary.minBoardVoltageV != null ? `${fmtDebugNum(summary.minBoardVoltageV, 2)} V` : '—'} · TxBuf ${summary.minRadioTxBuf != null ? `${fmtDebugInt(summary.minRadioTxBuf)}%` : '—'}`}
                    sub={`RxErr: ${summary.maxRadioRxErrors ?? 0}`}
                  />
                )}
              </Box>
            </Box>
          )}

          <Box>
            <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary', display: 'block', mb: 0.75 }}>
              {t('Controller & bridge events')} ({events.length})
            </Typography>
            {events.length === 0 ? (
              <Typography variant="caption" color="text.secondary">
                {t('No diagnostic events recorded during this flight.')}
              </Typography>
            ) : (
              <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 220, borderRadius: '8px' }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>{t('Time')}</TableCell>
                      <TableCell>{t('Severity')}</TableCell>
                      <TableCell>{t('Category')}</TableCell>
                      <TableCell>{t('Event details')}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {events.map((ev, idx) => {
                      const sev = (ev.severity ?? 'INFO').toUpperCase();
                      const color =
                        sev === 'ERROR' || sev === 'CRITICAL'
                          ? 'error'
                          : sev === 'WARN' || sev === 'WARNING'
                            ? 'warning'
                            : 'default';
                      return (
                        <TableRow key={`dbg-ev-${idx}`}>
                          <TableCell sx={{ whiteSpace: 'nowrap', fontSize: '0.75rem' }}>
                            {ev.recordedAt ? formatDateTime(ev.recordedAt) : '—'}
                          </TableCell>
                          <TableCell>
                            <Chip size="small" color={color} variant="outlined" label={sev} />
                          </TableCell>
                          <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                            {ev.category}
                          </TableCell>
                          <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.75rem' }}>
                            {ev.message}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Box>

          <Box>
            <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary', display: 'block', mb: 0.75 }}>
              {t('Sampled MAVLink telemetry (1 Hz)')} ({samples.length})
            </Typography>
            {samples.length === 0 ? (
              <Typography variant="caption" color="text.secondary">
                {t('No sampled debug frames were persisted for this flight.')}
              </Typography>
            ) : (
              <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 320, borderRadius: '8px' }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>{t('Time')}</TableCell>
                      <TableCell>{t('Mode')} / {t('Arm state')}</TableCell>
                      <TableCell>{t('Battery')}</TableCell>
                      <TableCell>{t('GPS')}</TableCell>
                      <TableCell>{t('Attitude (R/P/Y)')}</TableCell>
                      <TableCell>{t('RC CH1–CH4 / CH5 · RSSI')}</TableCell>
                      <TableCell>{t('Radio (RSSI/Rem/TxBuf/Err)')}</TableCell>
                      <TableCell>{t('Servos (PWM)')}</TableCell>
                      <TableCell>{t('Vibration & Clip')}</TableCell>
                      <TableCell>{t('EKF (Mag / PosH / PosV)')}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {samples.map((smp, idx) => (
                      <TableRow key={`dbg-smp-${idx}`}>
                        <TableCell sx={{ whiteSpace: 'nowrap', fontSize: '0.75rem' }}>
                          {smp.recordedAt ? formatDateTime(smp.recordedAt) : '—'}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap', fontSize: '0.75rem' }}>
                          {(smp.flightMode ?? '—')}{' · '}
                          {smp.armed === true ? t('Armed') : smp.armed === false ? t('Disarmed') : '—'}
                        </TableCell>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                          {fmtDebugNum(smp.batteryVoltageV, 2)}V / {fmtDebugNum(smp.batteryCurrentA, 1)}A / {fmtDebugInt(smp.batteryPercent)}%
                          {smp.boardVoltageV != null ? ` · 5V:${fmtDebugNum(smp.boardVoltageV, 2)}V` : ''}
                        </TableCell>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                          F{fmtDebugInt(smp.gpsFixType)} · {fmtDebugInt(smp.satellitesVisible)}sat · {fmtDebugNum(smp.hdop, 2)}
                        </TableCell>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                          {fmtDebugNum(smp.rollDeg, 1)}° / {fmtDebugNum(smp.pitchDeg, 1)}° / {fmtDebugNum(smp.yawDeg, 0)}°
                        </TableCell>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                          {fmtDebugInt(smp.rcCh1)}/{fmtDebugInt(smp.rcCh2)}/{fmtDebugInt(smp.rcCh3)}/{fmtDebugInt(smp.rcCh4)} · c5:{fmtDebugInt(smp.rcCh5)} · rssi:{fmtDebugInt(smp.rcRssi)}
                        </TableCell>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                          {fmtDebugInt(smp.radioRssi)}/{fmtDebugInt(smp.radioRemRssi)} · buf:{smp.radioTxBuf != null ? `${fmtDebugInt(smp.radioTxBuf)}%` : '—'} · err:{smp.radioRxErrors ?? '—'}
                        </TableCell>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                          {(smp.servo1 != null || smp.servo2 != null) ? `${fmtDebugInt(smp.servo1)}/${fmtDebugInt(smp.servo2)}/` : ''}
                          {fmtDebugInt(smp.servo3)}/{fmtDebugInt(smp.servo4)}/{fmtDebugInt(smp.servo5)}/{fmtDebugInt(smp.servo6)}
                        </TableCell>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                          {fmtDebugNum(smp.vibrationX, 1)}/{fmtDebugNum(smp.vibrationY, 1)}/{fmtDebugNum(smp.vibrationZ, 1)} · c:{smp.clippingTotal ?? 0}
                        </TableCell>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                          {fmtDebugNum(smp.ekfCompassVariance, 3)} / {fmtDebugNum(smp.ekfPosHorizVariance, 3)} / {fmtDebugNum(smp.ekfPosVertVariance, 3)}
                          {smp.ekfVelocityVariance != null ? ` / v:${fmtDebugNum(smp.ekfVelocityVariance, 3)}` : ''}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Box>
        </Stack>
      </Collapse>
    </Paper>
  );
}
