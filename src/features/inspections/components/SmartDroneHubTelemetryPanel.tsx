import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  LinearProgress,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import CheckRounded from '@mui/icons-material/CheckRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import ExpandLessRounded from '@mui/icons-material/ExpandLessRounded';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useGeofenceProximityBufferMeters } from '@/features/admin/api/operationsSettingsApi';
import { useAuthStore } from '@/features/auth/store/authStore';
import {
  evaluateTelemetryAirspaceProximity,
  type GeoPointDto,
} from '@/shared/airspace/airspaceZones';
import { ensureCambayTilesForPoint } from '@/shared/airspace/cambayTilesClient';
import { MutationProblemAlert } from '@/shared/ui/MutationProblemAlert';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import {
  fieldSessionKeys,
  type FieldSessionFlight,
} from '../api/fieldSessionApi';
import {
  buildLocalBridgeDeepLink,
  buildTelemetryWsUrl,
  smartDroneHubApi,
  type FlightAirspaceViolation,
  type SmartDroneHubFlightReport,
  type SmartDroneHubFlightTracePoint,
  type SmartDroneHubTelemetry,
} from '../api/smartDroneHubApi';
import { useGeofenceAudioAlert } from '../hooks/useGeofenceAudioAlert';
import { useInspectionRealtime } from '../hooks/useInspectionRealtime';
import { LiveDroneTelemetryMap } from './LiveDroneTelemetryMap';

interface Props {
  inspectionId: string;
  fieldSessionId: string;
  flightId?: string | null | undefined;
  flightMeta?: FieldSessionFlight | null | undefined;
  hasFlightTarget?: boolean | undefined;
  sessionActive: boolean;
  allowFlightLogImport?: boolean | undefined;
  hasFlightReport?: boolean | undefined;
  telemetrySource?: string | null | undefined;
  assetName?: string | null | undefined;
  assetLatitude?: number | null | undefined;
  assetLongitude?: number | null | undefined;
  assetBoundaryPolygon?: GeoPointDto[] | null | undefined;
  onTelemetryChange?: ((telemetry: SmartDroneHubTelemetry | null) => void) | undefined;
  onFlightCompleted?: ((report: SmartDroneHubFlightReport) => void) | undefined;
}

function format(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const threshold = 0.5 / 10 ** digits;
  const normalized = Math.abs(value) < threshold ? 0 : value;
  return normalized.toFixed(digits);
}

function isFallbackSource(source: string | null | undefined): boolean {
  return Boolean(source?.startsWith('IMPORTED_LOG_') || source === 'MANUAL_DECLARATION');
}

function flightLogSourceLabel(source: string | null | undefined, t: (value: string) => string): string {
  if (source === 'MANUAL_DECLARATION') return t('Manual declaration');
  const formatName = source?.startsWith('IMPORTED_LOG_') ? source.slice('IMPORTED_LOG_'.length) : null;
  if (!formatName) return '—';
  return formatName === 'SRT'
    ? t('SRT subtitle log')
    : `${t('Imported log')} · ${formatName}`;
}

function FlightReportSummary({
  sourceLabel,
  isManual,
  selectedFile,
}: {
  sourceLabel: string;
  isManual: boolean;
  selectedFile?: File | null;
}) {
  const { t } = useLocale();
  const detail = isManual ? t('Inspector estimates') : selectedFile?.name ?? sourceLabel;

  return (
    <Alert severity="success" role="status">
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {isManual ? t('Manual declaration saved') : t('Flight log saved')}
      </Typography>
      <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
        {detail}
      </Typography>
    </Alert>
  );
}

export function SmartDroneHubTelemetryPanel({
  inspectionId,
  fieldSessionId,
  flightId,
  flightMeta,
  hasFlightTarget = true,
  sessionActive,
  allowFlightLogImport = false,
  hasFlightReport = false,
  telemetrySource,
  assetName,
  assetLatitude,
  assetLongitude,
  assetBoundaryPolygon,
  onTelemetryChange,
  onFlightCompleted,
}: Props) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const isInspector = useAuthStore((state) => state.roles.includes('INSPECTOR'));
  const configuredProximityBufferMeters = useGeofenceProximityBufferMeters();
  const activeFlightKey = flightId ?? 'session';
  const flightReportQueryKey = flightId
    ? ['smartdronehub', 'flight-report', inspectionId, fieldSessionId, flightId]
    : ['smartdronehub', 'flight-report', inspectionId, fieldSessionId];
  const [startedByKey, setStartedByKey] = useState<Record<string, boolean>>({});
  const [completedByKey, setCompletedByKey] = useState<Record<string, boolean>>({});
  const [connectingByKey, setConnectingByKey] = useState<Record<string, boolean>>({});
  const [hadLiveSignalByKey, setHadLiveSignalByKey] = useState<Record<string, boolean>>({});
  const [manualBridgeLinkByKey, setManualBridgeLinkByKey] = useState<Record<string, string | null>>({});
  const [copiedBridgeAction, setCopiedBridgeAction] = useState<'cmd' | 'link' | null>(null);
  const started = Boolean(startedByKey[activeFlightKey]);
  const flightCompleted = Boolean(completedByKey[activeFlightKey]);
  const handshakePending = Boolean(connectingByKey[activeFlightKey]);
  const hadLiveSignal = Boolean(hadLiveSignalByKey[activeFlightKey]);
  const manualBridgeLink = manualBridgeLinkByKey[activeFlightKey] ?? null;
  const setStarted = (value: boolean) =>
    setStartedByKey((prev) => ({ ...prev, [activeFlightKey]: value }));
  const setFlightCompleted = (value: boolean) =>
    setCompletedByKey((prev) => ({ ...prev, [activeFlightKey]: value }));
  const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false);
  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false);
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [reasonCode, setReasonCode] = useState('NO_MAVLINK_SUPPORT');
  const [estimatedDurationMinutes, setEstimatedDurationMinutes] = useState('');
  const [maxAltitudeMeters, setMaxAltitudeMeters] = useState('');
  const [notes, setNotes] = useState('');
  const [confirmedDeclaration, setConfirmedDeclaration] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [savedReportsByKey, setSavedReportsByKey] = useState<Record<string, SmartDroneHubFlightReport | null>>({});
  const [selectedFilesByKey, setSelectedFilesByKey] = useState<Record<string, File | null>>({});
  const savedReport = savedReportsByKey[activeFlightKey] ?? null;
  const selectedFile = selectedFilesByKey[activeFlightKey] ?? null;
  const setSelectedFile = (file: File | null) =>
    setSelectedFilesByKey((prev) => ({ ...prev, [activeFlightKey]: file }));
  const duration = Number(estimatedDurationMinutes);
  const altitude = Number(maxAltitudeMeters);
  const validDuration = estimatedDurationMinutes.trim() !== '' && Number.isInteger(duration) && duration >= 1 && duration <= 720;
  const validAltitude = maxAltitudeMeters.trim() === '' || (Number.isFinite(altitude) && altitude >= 0 && altitude <= 10000);
  const canDeclare = validDuration && validAltitude && notes.trim().length > 0 && notes.length <= 900 && confirmedDeclaration;

  const saveReport = (report: SmartDroneHubFlightReport) => {
    setSavedReportsByKey((prev) => ({ ...prev, [activeFlightKey]: report }));
    setUploadError(null);
    queryClient.setQueryData(flightReportQueryKey, report);
    void queryClient.invalidateQueries({ queryKey: fieldSessionKeys.forInspection(inspectionId) });
    void queryClient.invalidateQueries({ queryKey: fieldSessionKeys.flightsForInspection(inspectionId) });
  };

  const effectiveHasReport = Boolean(flightMeta ? flightMeta.hasFlightReport : hasFlightReport);
  const effectiveSource = flightMeta ? flightMeta.telemetrySource : telemetrySource;

  const canImportFallbackLog = (sessionActive || allowFlightLogImport) && isInspector && hasFlightTarget;
  const persistedReport = useQuery({
    queryKey: flightReportQueryKey,
    queryFn: () =>
      flightId
        ? smartDroneHubApi.flightReport(inspectionId, fieldSessionId, flightId)
        : smartDroneHubApi.flightReport(inspectionId, fieldSessionId),
    enabled:
      (!sessionActive || Boolean(flightMeta?.hasFlightReport)) &&
      effectiveHasReport &&
      !savedReport &&
      typeof smartDroneHubApi.flightReport === 'function',
    retry: false,
  });

  const effectiveReport = savedReport ?? persistedReport.data ?? null;
  const reportSource = effectiveReport?.telemetrySource ?? (effectiveHasReport ? effectiveSource : null);
  const hasFallbackReport = isFallbackSource(reportSource);
  const isManualReport = reportSource === 'MANUAL_DECLARATION';
  const isLiveTelemetryCompleted =
    (flightCompleted || (effectiveHasReport && !hasFallbackReport)) && !started;
  const hasSavedFlightRecord = (flightCompleted || effectiveHasReport) && !started;

  const localBridgeQuery = useQuery({
    queryKey: ['smartdronehub', 'local-bridge'],
    queryFn: () => smartDroneHubApi.probeLocalBridge(),
    enabled: sessionActive && isInspector && !isLiveTelemetryCompleted && hasFlightTarget,
    refetchInterval: (query) =>
      sessionActive && isInspector && !isLiveTelemetryCompleted && hasFlightTarget && Boolean(query.state.data)
        ? 5000
        : false,
    refetchIntervalInBackground: false,
    retry: false,
  });
  const localBridge = localBridgeQuery.data ?? null;

  const copyBridgeText = useCallback(async (text: string, kind: 'cmd' | 'link') => {
    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied && typeof document !== 'undefined') {
      const el = document.createElement('textarea');
      el.value = text;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
      document.body.removeChild(el);
    }
    if (copied) {
      setCopiedBridgeAction(kind);
      window.setTimeout(() => {
        setCopiedBridgeAction((cur) => (cur === kind ? null : cur));
      }, 2000);
    }
  }, []);

  const connectViaLocalBridge = useCallback(async (): Promise<SmartDroneHubTelemetry> => {
    const ticketRes = await smartDroneHubApi.issueBridgeTicket(
      inspectionId,
      fieldSessionId,
      flightId ?? undefined,
    );
    const wsUrl = buildTelemetryWsUrl(ticketRes.wsPath);
    const pairedOverHttp = await smartDroneHubApi.pairLocalBridge(wsUrl, ticketRes.ticket);
    const deepLink = buildLocalBridgeDeepLink(wsUrl, ticketRes.ticket);
    if (!pairedOverHttp) {
      setManualBridgeLinkByKey((prev) => ({ ...prev, [activeFlightKey]: deepLink }));
      setCopiedBridgeAction(null);
      smartDroneHubApi.launchBridgeDeepLink(deepLink);
    } else {
      setManualBridgeLinkByKey((prev) => ({ ...prev, [activeFlightKey]: null }));
    }
    return smartDroneHubApi.telemetry(inspectionId, fieldSessionId, flightId ?? undefined);
  }, [activeFlightKey, fieldSessionId, flightId, inspectionId]);

  const applyConnectedMissionState = useCallback(
    (res: SmartDroneHubTelemetry) => {
      setCompletedByKey((prev) => ({ ...prev, [activeFlightKey]: false }));
      setStartedByKey((prev) => ({ ...prev, [activeFlightKey]: true }));
      const alreadyConnected = Boolean(res?.connected);
      setConnectingByKey((prev) => ({ ...prev, [activeFlightKey]: !alreadyConnected }));
      setHadLiveSignalByKey((prev) => ({ ...prev, [activeFlightKey]: alreadyConnected }));
      queryClient.setQueryData(
        ['smartdronehub', 'telemetry', inspectionId, fieldSessionId, activeFlightKey],
        res,
      );
    },
    [activeFlightKey, fieldSessionId, inspectionId, queryClient],
  );

  const pairLocalBridgeMutation = useMutation({
    mutationFn: () => connectViaLocalBridge(),
    onSuccess: (res) => {
      applyConnectedMissionState(res);
      void queryClient.invalidateQueries({
        queryKey: ['smartdronehub', 'telemetry', inspectionId, fieldSessionId, activeFlightKey],
      });
    },
  });

  const startMission = useMutation({
    mutationFn: async (source: 'AUTO' | 'MAVLINK' | 'SIMULATION' = 'AUTO') => {
      if (source === 'AUTO') {
        const activeBridge = localBridge ?? (await smartDroneHubApi.probeLocalBridge());
        if (activeBridge?.installed) {
          return connectViaLocalBridge();
        }
      }
      return flightId
        ? smartDroneHubApi.start(inspectionId, fieldSessionId, source, flightId)
        : smartDroneHubApi.start(inspectionId, fieldSessionId, source);
    },
    onSuccess: applyConnectedMissionState,
    onSettled: () => setConfirmRestartOpen(false),
  });

  const completeFlight = useMutation({
    mutationFn: () =>
      flightId
        ? smartDroneHubApi.complete(inspectionId, fieldSessionId, flightId)
        : smartDroneHubApi.complete(inspectionId, fieldSessionId),
    onSuccess: (report) => {
      saveReport(report);
      setStarted(false);
      setFlightCompleted(true);
      startMission.reset();
      pairLocalBridgeMutation.reset();
      setConnectingByKey((prev) => ({ ...prev, [activeFlightKey]: false }));
      setHadLiveSignalByKey((prev) => ({ ...prev, [activeFlightKey]: false }));
      setManualBridgeLinkByKey((prev) => ({ ...prev, [activeFlightKey]: null }));
      queryClient.removeQueries({
        queryKey: ['smartdronehub', 'telemetry', inspectionId, fieldSessionId, activeFlightKey],
        exact: true,
      });
      onFlightCompleted?.(report);
      window.dispatchEvent(new Event('sdi-flight-session-updated'));
    },
    onSettled: () => setConfirmCompleteOpen(false),
  });

  const importFlightLog = useMutation({
    mutationFn: (file: File) =>
      smartDroneHubApi.importFlightLog(inspectionId, fieldSessionId, file, {
        ...(flightId ? { flightId } : {}),
        ...(flightMeta?.flightDate ? { flightDate: flightMeta.flightDate } : {}),
        ...(flightMeta?.flightLabel ? { flightLabel: flightMeta.flightLabel } : {}),
      }),
    onSuccess: (report, file) => {
      saveReport(report);
      setSelectedFile(file);
    },
  });
  const declareManualFlight = useMutation({
    mutationFn: () => {
      const payload = {
        reasonCode,
        estimatedDurationMinutes: duration,
        maxAltitudeMeters: maxAltitudeMeters.trim() ? altitude : null,
        notes: notes.trim(),
        ...(flightMeta?.flightDate ? { flightDate: flightMeta.flightDate } : {}),
        ...(flightMeta?.flightLabel ? { flightLabel: flightMeta.flightLabel } : {}),
      };
      return flightId
        ? smartDroneHubApi.declareManualFlight(inspectionId, fieldSessionId, payload, flightId)
        : smartDroneHubApi.declareManualFlight(inspectionId, fieldSessionId, payload);
    },
    onSuccess: (report) => {
      saveReport(report);
      setSelectedFile(null);
      setManualOpen(false);
      setConfirmedDeclaration(false);
    },
  });

  const [geofenceMuted, setGeofenceMuted] = useState(false);
  const [bqpTileTick, setBqpTileTick] = useState(0);
  const [liveTraceByKey, setLiveTraceByKey] = useState<
    Record<string, SmartDroneHubFlightTracePoint[]>
  >({});

  const appendTracePoint = useCallback(
    (point: SmartDroneHubFlightTracePoint) => {
      setLiveTraceByKey((prev) => {
        const existing = prev[activeFlightKey] ?? [];
        const last = existing[existing.length - 1];
        if (
          last &&
          Math.abs(last.latitude - point.latitude) < 1e-6 &&
          Math.abs(last.longitude - point.longitude) < 1e-6 &&
          last.recordedAt === point.recordedAt
        ) {
          return prev;
        }
        return {
          ...prev,
          [activeFlightKey]: [...existing.slice(-499), point],
        };
      });
    },
    [activeFlightKey],
  );

  const { connected: wsConnected } = useInspectionRealtime({
    inspectionId,
    enabled: Boolean(sessionActive && isInspector && !hasSavedFlightRecord && hasFlightTarget),
    onEvent: (event) => {
      if (event.event !== 'TELEMETRY_UPDATED') return;
      if (flightId ? event.flightId !== flightId : Boolean(event.flightId)) {
        return;
      }
      if (event.fieldSessionId && event.fieldSessionId !== fieldSessionId) return;

      const updatedTelemetry: SmartDroneHubTelemetry = {
        inspectionId,
        fieldSessionId: event.fieldSessionId ?? fieldSessionId,
        missionState: event.missionState ?? 'IN_FLIGHT',
        telemetrySource: event.telemetrySource ?? 'SMARTDRONEHUB_SIMULATION',
        connected: Boolean(event.connected),
        signalState: event.signalState ?? (event.connected ? 'CONNECTED' : 'DISCONNECTED'),
        lastUpdateAt: event.lastUpdateAt ?? event.timestamp ?? new Date().toISOString(),
        latitude: event.latitude ?? null,
        longitude: event.longitude ?? null,
        altitudeMeters: event.altitudeMeters ?? null,
        groundSpeedMps: event.groundSpeedMps ?? null,
        headingDeg: event.headingDeg ?? null,
        batteryPercent: event.batteryPercent ?? null,
        gpsFixType: event.gpsFixType ?? null,
        satellitesVisible: event.satellitesVisible ?? null,
        flightMode: event.flightMode ?? null,
        armed: event.armed ?? null,
        currentWaypoint: event.currentWaypoint ?? null,
        distanceFlownMeters: event.distanceFlownMeters ?? 0,
        airspaceProximity: event.airspaceProximity ?? null,
        geofenceProximityBufferMeters: event.geofenceProximityBufferMeters ?? null,
      };

      if (updatedTelemetry.connected) {
        setHadLiveSignalByKey((prev) =>
          prev[activeFlightKey] ? prev : { ...prev, [activeFlightKey]: true },
        );
        setConnectingByKey((prev) =>
          prev[activeFlightKey] ? { ...prev, [activeFlightKey]: false } : prev,
        );
      }

      queryClient.setQueryData<SmartDroneHubTelemetry>(
        ['smartdronehub', 'telemetry', inspectionId, fieldSessionId, activeFlightKey],
        (prev) => ({
          ...(prev ?? {}),
          ...updatedTelemetry,
          ...(prev?.flightTrace !== undefined ? { flightTrace: prev.flightTrace } : {}),
        }),
      );

      if (updatedTelemetry.latitude != null && updatedTelemetry.longitude != null) {
        appendTracePoint({
          latitude: updatedTelemetry.latitude,
          longitude: updatedTelemetry.longitude,
          altitudeMeters: updatedTelemetry.altitudeMeters,
          groundSpeedMps: updatedTelemetry.groundSpeedMps,
          headingDeg: updatedTelemetry.headingDeg,
          batteryPercent: updatedTelemetry.batteryPercent ?? null,
          flightMode: updatedTelemetry.flightMode,
          waypoint: updatedTelemetry.currentWaypoint,
          recordedAt: updatedTelemetry.lastUpdateAt,
        });
      }
    },
  });

  const telemetry = useQuery({
    queryKey: ['smartdronehub', 'telemetry', inspectionId, fieldSessionId, activeFlightKey],
    queryFn: async () => {
      const res = await smartDroneHubApi.telemetry(
        inspectionId,
        fieldSessionId,
        flightId ?? undefined,
      );
      if (res?.connected) {
        setHadLiveSignalByKey((prev) =>
          prev[activeFlightKey] ? prev : { ...prev, [activeFlightKey]: true },
        );
        setConnectingByKey((prev) =>
          prev[activeFlightKey] ? { ...prev, [activeFlightKey]: false } : prev,
        );
      }
      if (Array.isArray(res?.flightTrace) && res.flightTrace.length > 0) {
        setLiveTraceByKey((prev) => {
          const existing = prev[activeFlightKey] ?? [];
          if (res.flightTrace!.length >= existing.length) {
            return { ...prev, [activeFlightKey]: res.flightTrace!.slice(-500) };
          }
          return prev;
        });
      }
      return res;
    },
    enabled: sessionActive && isInspector && !hasSavedFlightRecord && hasFlightTarget,
    refetchInterval: (query) =>
      !hasSavedFlightRecord &&
      hasFlightTarget &&
      (started || Boolean(query.state.data)) &&
      sessionActive
        ? wsConnected && Boolean(query.state.data?.connected)
          ? 4000
          : 1500
        : false,
    refetchIntervalInBackground: false,
    retry: false,
  });

  const data: SmartDroneHubTelemetry | undefined = hasFlightTarget
    ? telemetry.data ?? startMission.data
    : undefined;
  const isMissionStarted =
    hasFlightTarget && !isLiveTelemetryCompleted && (started || Boolean(data));
  const isConnected = Boolean(
    sessionActive && isMissionStarted && data?.connected && data?.missionState !== 'ABORTED',
  );
  const isDegradedSignal = isConnected && data?.signalState === 'DEGRADED';

  const proximityBufferMeters =
    typeof data?.geofenceProximityBufferMeters === 'number' &&
    Number.isFinite(data.geofenceProximityBufferMeters) &&
    data.geofenceProximityBufferMeters >= 10
      ? data.geofenceProximityBufferMeters
      : configuredProximityBufferMeters;

  useEffect(() => {
    if (!isConnected || data?.latitude == null || data?.longitude == null) return;
    let active = true;
    void ensureCambayTilesForPoint(
      data.latitude,
      data.longitude,
      Math.max(500, proximityBufferMeters),
    ).then(() => {
      if (active) setBqpTileTick((n) => n + 1);
    });
    return () => {
      active = false;
    };
  }, [isConnected, data?.latitude, data?.longitude, proximityBufferMeters]);

  const localProximity = useMemo(
    () =>
      isConnected && data?.latitude != null && data?.longitude != null
        ? evaluateTelemetryAirspaceProximity(
            data.latitude,
            data.longitude,
            proximityBufferMeters,
          )
        : null,
    // bqpTileTick triggers recompute right after new PMTiles decode into cache
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isConnected, data?.latitude, data?.longitude, proximityBufferMeters, bqpTileTick],
  );

  const backendProximity = isConnected ? (data?.airspaceProximity ?? null) : null;
  const proximityAlert = useMemo(() => {
    if (!localProximity && !backendProximity) return null;
    const insideNoFlyZone = Boolean(
      backendProximity?.insideNoFlyZone || localProximity?.insideNoFlyZone,
    );
    const withinBuffer = Boolean(backendProximity?.withinBuffer || localProximity?.withinBuffer);
    const insideRestrictedZone = Boolean(
      backendProximity?.insideRestrictedZone || localProximity?.insideRestrictedZone,
    );
    const backendDist =
      backendProximity?.distanceToNearestNoFlyMeters != null &&
      Number.isFinite(backendProximity.distanceToNearestNoFlyMeters)
        ? backendProximity.distanceToNearestNoFlyMeters
        : Infinity;
    const localDist =
      localProximity && Number.isFinite(localProximity.distanceMeters)
        ? localProximity.distanceMeters
        : Infinity;
    const minDist = Math.min(backendDist, localDist);
    return {
      insideNoFlyZone,
      withinBuffer,
      insideRestrictedZone,
      distanceMeters: Number.isFinite(minDist) ? Math.round(minDist * 10) / 10 : null,
      zoneName: backendProximity?.zoneName ?? localProximity?.zone?.name ?? null,
    };
  }, [backendProximity, localProximity]);

  const activeFlightTrace = useMemo(() => {
    const accumulated = liveTraceByKey[activeFlightKey] ?? [];
    const snapshotTrace = data?.flightTrace ?? [];
    return snapshotTrace.length > accumulated.length ? snapshotTrace : accumulated;
  }, [activeFlightKey, data?.flightTrace, liveTraceByKey]);

  const hasLiveProximityWarning = Boolean(
    isConnected && (proximityAlert?.insideNoFlyZone || proximityAlert?.withinBuffer),
  );

  // Isolate live telemetry violation polling from FlightOperationsReportView's historical session cache.
  const violationsQuery = useQuery({
    queryKey: ['smartdronehub', 'violations', inspectionId, fieldSessionId, 'live', activeFlightKey],
    queryFn: () => smartDroneHubApi.listAirspaceViolations(inspectionId, fieldSessionId),
    enabled: Boolean(
      hasFlightTarget &&
        hasLiveProximityWarning &&
        typeof smartDroneHubApi.listAirspaceViolations === 'function',
    ),
    refetchInterval: 4000,
    retry: false,
  });

  const latestUnackedViolation: FlightAirspaceViolation | undefined = hasLiveProximityWarning
    ? (violationsQuery.data ?? []).find(
        (v) => !v.acknowledgedAt && (!flightId || v.flightId === flightId),
      )
    : undefined;

  const geofenceSeverity = !isConnected
    ? 'NONE'
    : proximityAlert?.insideNoFlyZone
      ? 'NO_FLY_BREACH'
      : proximityAlert?.withinBuffer
        ? 'PROXIMITY_50M'
        : latestUnackedViolation?.violationSeverity === 'NO_FLY_BREACH'
          ? 'NO_FLY_BREACH'
          : latestUnackedViolation?.violationSeverity === 'PROXIMITY_50M'
            ? 'PROXIMITY_50M'
            : 'NONE';

  useGeofenceAudioAlert({
    severity: geofenceSeverity,
    muted: geofenceMuted || !isConnected,
  });
  const showConnectingFeedback =
    isMissionStarted && sessionActive && !isConnected && handshakePending && !hadLiveSignal;

  useEffect(() => {
    if (!showConnectingFeedback) return;
    const timer = window.setTimeout(() => {
      setConnectingByKey((prev) =>
        prev[activeFlightKey] ? { ...prev, [activeFlightKey]: false } : prev,
      );
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [activeFlightKey, showConnectingFeedback]);
  const sourceLabel = flightLogSourceLabel(reportSource, t);
  const isSaving = importFlightLog.isPending || declareManualFlight.isPending;

  const autoPairedFlightRef = useRef<Record<string, boolean>>({});
  const wasBridgeStreamingRef = useRef<Record<string, boolean>>({});
  const { mutate: triggerBridgePair, isPending: isPairingBridge } = pairLocalBridgeMutation;

  useEffect(() => {
    if (localBridge?.streaming) {
      wasBridgeStreamingRef.current[activeFlightKey] = true;
      return;
    }
    if (
      !localBridge?.installed ||
      !localBridge.mavlinkConnected ||
      isLiveTelemetryCompleted ||
      (wasBridgeStreamingRef.current[activeFlightKey] && !localBridge.lastError)
    ) {
      delete autoPairedFlightRef.current[activeFlightKey];
      delete wasBridgeStreamingRef.current[activeFlightKey];
    }
  }, [
    activeFlightKey,
    isLiveTelemetryCompleted,
    localBridge?.installed,
    localBridge?.lastError,
    localBridge?.mavlinkConnected,
    localBridge?.streaming,
  ]);

  useEffect(() => {
    if (
      !isMissionStarted ||
      !sessionActive ||
      !isInspector ||
      isConnected ||
      !localBridge?.installed ||
      !localBridge.mavlinkConnected ||
      localBridge.streaming ||
      Boolean(localBridge.lastError) ||
      data?.telemetrySource === 'SMARTDRONEHUB_SIMULATION' ||
      startMission.isPending ||
      isPairingBridge ||
      autoPairedFlightRef.current[activeFlightKey]
    ) {
      return;
    }
    autoPairedFlightRef.current[activeFlightKey] = true;
    triggerBridgePair();
  }, [
    activeFlightKey,
    data?.telemetrySource,
    isConnected,
    isInspector,
    isMissionStarted,
    isPairingBridge,
    localBridge?.installed,
    localBridge?.lastError,
    localBridge?.mavlinkConnected,
    localBridge?.streaming,
    sessionActive,
    startMission.isPending,
    triggerBridgePair,
  ]);

  useEffect(() => {
    onTelemetryChange?.(data ?? null);
  }, [data, onTelemetryChange]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    setUploadError(null);
    importFlightLog.reset();
    if (file.size === 0 || file.size > 15 * 1024 * 1024) {
      setUploadError(t('Select a non-empty flight log no larger than 15 MB.'));
      return;
    }
    importFlightLog.mutate(file);
  };

  return (
    <Box
      sx={{
        p: { xs: 2, sm: 2.5 },
        borderRadius: '12px',
        bgcolor: 'background.default',
        border: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Stack spacing={2}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <Typography variant="subtitle1" sx={{ fontSize: '0.9375rem', fontWeight: 600, color: 'text.primary' }}>
            {t('SmartDroneHub telemetry')}
          </Typography>
          {sessionActive && isInspector && isMissionStarted && (
            <Button
              variant="contained"
              color="primary"
              size="small"
              onClick={() => setConfirmCompleteOpen(true)}
              disabled={completeFlight.isPending}
              sx={{
                borderRadius: '8px',
                textTransform: 'none',
                fontWeight: 600,
                px: 1.75,
              }}
            >
              {completeFlight.isPending ? t('Completing flight…') : t('Complete flight')}
            </Button>
          )}
        </Stack>

        {!sessionActive && !canImportFallbackLog && hasFallbackReport ? (
          <FlightReportSummary sourceLabel={sourceLabel} isManual={isManualReport} />
        ) : null}

        {!sessionActive ? (
          <Alert severity="info">
            {t('Field session closed.')}
          </Alert>
        ) : null}

        {sessionActive && isInspector && !hasFlightTarget ? (
          <Box sx={{ py: 3, px: 2, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
              {t('No flights yet')}
            </Typography>
          </Box>
        ) : sessionActive && isInspector && !isMissionStarted ? (
          <Stack spacing={1.25}>
            <Box
              sx={{
                p: 2,
                borderRadius: '10px',
                bgcolor: 'background.paper',
                border: '1px dashed',
                borderColor: 'divider',
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                alignItems: { xs: 'flex-start', sm: 'center' },
                justifyContent: isLiveTelemetryCompleted || localBridge?.installed ? 'space-between' : 'flex-start',
                gap: 2,
              }}
            >
              {(isLiveTelemetryCompleted || localBridge?.installed) && (
                <Stack spacing={0.75}>
                  {isLiveTelemetryCompleted && (
                    <Typography variant="body2" color="text.secondary">
                      {t('Flight recorded.')}
                    </Typography>
                  )}
                  {localBridge?.installed && (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                      <Chip
                        size="small"
                        color={localBridge.mavlinkConnected ? 'success' : 'warning'}
                        variant="outlined"
                        label={
                          localBridge.mavlinkConnected
                            ? t('Drone signal ready')
                            : t('Waiting for drone signal')
                        }
                      />
                    </Box>
                  )}
                </Stack>
              )}
              <Button
                variant={isLiveTelemetryCompleted ? 'outlined' : 'contained'}
                size="medium"
                startIcon={
                  startMission.isPending ? (
                    <CircularProgress size={16} color="inherit" />
                  ) : undefined
                }
                onClick={() =>
                  isLiveTelemetryCompleted
                    ? setConfirmRestartOpen(true)
                    : startMission.mutate('AUTO')
                }
                disabled={startMission.isPending}
                sx={{
                  borderRadius: '8px',
                  px: 2.5,
                  py: 1,
                  textTransform: 'none',
                  fontWeight: 600,
                  flexShrink: 0,
                }}
              >
                {startMission.isPending
                  ? t('Connecting…')
                  : isLiveTelemetryCompleted
                    ? t('Reconnect flight telemetry')
                    : t('Connect Flight Operations')}
              </Button>
            </Box>
            {startMission.isPending && <LinearProgress sx={{ borderRadius: 1 }} />}
          </Stack>
        ) : isMissionStarted && sessionActive ? (
          <>
            {!isConnected && (
              <Stack spacing={1}>
                {showConnectingFeedback ? (
                  <Stack spacing={1}>
                    <Alert severity="info">
                      {t('Connecting to drone… Keep your flight app open.')}
                    </Alert>
                    <LinearProgress sx={{ borderRadius: 1 }} />
                  </Stack>
                ) : (
                  <Alert severity="warning">
                    {t('No drone signal detected. Open your flight app.')}
                  </Alert>
                )}
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={1}
                  sx={{
                    alignItems: { xs: 'flex-start', sm: 'center' },
                    justifyContent: 'space-between',
                    px: 1.5,
                    py: 1,
                    borderRadius: '8px',
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'background.paper',
                  }}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.8125rem', display: 'block' }}>
                      {localBridge?.installed
                        ? localBridge.mavlinkConnected
                          ? t('Companion bridge ready with drone signal.')
                          : t('Companion bridge detected. Open your flight app or pair again.')
                        : t('Using the Windows bridge (.exe)? Connect it directly or download it below.')}
                    </Typography>
                    {localBridge?.installed && !handshakePending && localBridge.lastError && (
                      <Typography
                        variant="caption"
                        color="error.main"
                        sx={{ fontSize: '0.75rem', display: 'block', mt: 0.25, overflowWrap: 'anywhere' }}
                      >
                        {localBridge.lastError}
                      </Typography>
                    )}
                  </Box>
                  <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', flexShrink: 0 }}>
                    <Button
                      variant="outlined"
                      size="small"
                      startIcon={
                        isPairingBridge ? (
                          <CircularProgress size={14} color="inherit" />
                        ) : (
                          <OpenInNewRounded fontSize="small" />
                        )
                      }
                      disabled={isPairingBridge}
                      onClick={() => triggerBridgePair()}
                      sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                    >
                      {localBridge?.installed ? t('Pair Bridge (.exe)') : t('Open Bridge (.exe)')}
                    </Button>
                    {!localBridge?.installed && (
                      <Button
                        component="a"
                        href="/downloads/SmartDroneHubBridge.exe"
                        download="SmartDroneHubBridge.exe"
                        variant="text"
                        size="small"
                        startIcon={<DownloadRounded fontSize="small" />}
                        sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                      >
                        {t('Download Bridge (.exe)')}
                      </Button>
                    )}
                  </Stack>
                </Stack>
                <MutationProblemAlert
                  error={pairLocalBridgeMutation.error}
                  isError={pairLocalBridgeMutation.isError}
                  fallbackMessage={t('Could not connect to SmartDroneHub.')}
                />
                {!localBridge?.installed && manualBridgeLink && (
                  <Stack
                    spacing={1}
                    sx={{
                      px: 1.5,
                      py: 1.25,
                      borderRadius: '8px',
                      border: '1px dashed',
                      borderColor: 'divider',
                      bgcolor: 'background.paper',
                    }}
                  >
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.8125rem' }}>
                      {t(
                        'If the bridge did not connect automatically (for example inside Orca or a tunneled browser), open this page in Windows Chrome/Edge for 1-click pairing or run in PowerShell (expires in 120s):',
                      )}
                    </Typography>
                    <Box
                      component="code"
                      sx={{
                        display: 'block',
                        px: 1.25,
                        py: 0.75,
                        borderRadius: '6px',
                        bgcolor: 'action.hover',
                        color: 'text.primary',
                        fontSize: '0.75rem',
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                        overflowX: 'auto',
                        whiteSpace: 'nowrap',
                        userSelect: 'all',
                      }}
                    >
                      {`Start-Process '${manualBridgeLink.replace(/'/g, "''")}'`}
                    </Box>
                    <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={
                          copiedBridgeAction === 'cmd' ? (
                            <CheckRounded fontSize="small" />
                          ) : (
                            <ContentCopyRounded fontSize="small" />
                          )
                        }
                        onClick={() =>
                          void copyBridgeText(
                            `Start-Process '${manualBridgeLink.replace(/'/g, "''")}'`,
                            'cmd',
                          )
                        }
                        sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                      >
                        {copiedBridgeAction === 'cmd'
                          ? t('Copied!')
                          : t('Copy PowerShell command')}
                      </Button>
                      <Button
                        size="small"
                        variant="text"
                        startIcon={
                          copiedBridgeAction === 'link' ? (
                            <CheckRounded fontSize="small" />
                          ) : (
                            <ContentCopyRounded fontSize="small" />
                          )
                        }
                        onClick={() => void copyBridgeText(manualBridgeLink, 'link')}
                        sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
                      >
                        {copiedBridgeAction === 'link' ? t('Copied!') : t('Copy link')}
                      </Button>
                    </Stack>
                  </Stack>
                )}
              </Stack>
            )}
            <Stack
              direction="row"
              spacing={1}
              sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.75 }}>
                <Chip
                  size="small"
                  color={isConnected ? 'success' : showConnectingFeedback ? 'info' : 'warning'}
                  variant={isConnected ? 'outlined' : 'outlined'}
                  icon={
                    !isConnected ? (
                      <CircularProgress
                        size={12}
                        color={showConnectingFeedback ? 'info' : 'warning'}
                      />
                    ) : undefined
                  }
                  label={`${t('State')}: ${
                    isConnected
                      ? (data?.missionState ?? '—')
                      : showConnectingFeedback
                        ? t('Connecting…')
                        : t('NOT CONNECTED')
                  }`}
                  sx={{ fontWeight: 600 }}
                />
                {isConnected && (
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ fontSize: '0.8125rem', fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}
                  >
                    {`${t('Mode')}: ${data?.flightMode ?? '—'} · ${t('Armed')}: ${
                      data?.armed == null ? '—' : data.armed ? t('Yes') : t('No')
                    }`}
                  </Typography>
                )}
              </Stack>
              {isDegradedSignal && (
                <Chip
                  size="small"
                  color="warning"
                  variant="filled"
                  label={t('Weak telemetry signal — holding last position')}
                />
              )}
            </Stack>
            {telemetry.isError && !isConnected && (
              <Alert severity="warning">
                {t('Flight data unavailable. Check your flight connection.')}
              </Alert>
            )}
            {isConnected && (
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: 'repeat(3, minmax(0, 1fr))', sm: 'repeat(6, minmax(0, 1fr))' },
                  gap: '1px',
                  bgcolor: 'divider',
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: '10px',
                  overflow: 'hidden',
                }}
              >
                {[
                  { label: t('Altitude'), value: `${format(data?.altitudeMeters)} m` },
                  { label: t('Speed'), value: `${format(data?.groundSpeedMps)} m/s` },
                  { label: t('Heading'), value: `${format(data?.headingDeg, 0)}°` },
                  {
                    label: t('Battery'),
                    value: data?.batteryPercent != null ? `${data.batteryPercent}%` : '—',
                  },
                  { label: t('Distance'), value: `${format(data?.distanceFlownMeters)} m` },
                  {
                    label: t('Waypoint'),
                    value: data?.currentWaypoint != null ? String(data.currentWaypoint) : '—',
                  },
                ].map((metric) => (
                  <Box
                    key={metric.label}
                    sx={{
                      px: 1.5,
                      py: 1,
                      bgcolor: 'background.paper',
                      minWidth: 0,
                    }}
                  >
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{
                        display: 'block',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        lineHeight: 1.2,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {metric.label}
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{
                        mt: 0.25,
                        fontWeight: 700,
                        fontSize: '0.875rem',
                        fontVariantNumeric: 'tabular-nums',
                        color: 'text.primary',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {metric.value}
                    </Typography>
                  </Box>
                ))}
              </Box>
            )}
            <LiveDroneTelemetryMap
              latitude={data?.latitude ?? null}
              longitude={data?.longitude ?? null}
              headingDeg={data?.headingDeg ?? null}
              altitudeMeters={data?.altitudeMeters ?? null}
              groundSpeedMps={data?.groundSpeedMps ?? null}
              batteryPercent={data?.batteryPercent ?? null}
              connected={isConnected}
              signalState={data?.signalState ?? null}
              flightTrace={activeFlightTrace}
              assetName={assetName}
              assetLatitude={assetLatitude}
              assetLongitude={assetLongitude}
              assetBoundaryPolygon={assetBoundaryPolygon}
              proximityBufferMeters={proximityBufferMeters}
              geofenceSeverity={geofenceSeverity}
              insideRestrictedZone={Boolean(proximityAlert?.insideRestrictedZone)}
              distanceToNoFlyMeters={proximityAlert?.distanceMeters ?? null}
              nearestZoneName={proximityAlert?.zoneName ?? latestUnackedViolation?.zoneName ?? null}
              realtimeConnected={wsConnected}
              geofenceMuted={geofenceMuted}
              onToggleGeofenceMute={() => setGeofenceMuted((m) => !m)}
            />
          </>
        ) : null}

        {canImportFallbackLog && (
          <Stack spacing={1.25}>
            {hasFallbackReport && (
              <FlightReportSummary
                sourceLabel={sourceLabel}
                isManual={isManualReport}
                selectedFile={selectedFile}
              />
            )}
            <Box
              sx={{
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: '10px',
                bgcolor: 'background.paper',
                overflow: 'hidden',
              }}
            >
              <Box
                component="button"
                type="button"
                aria-expanded={moreOptionsOpen}
                onClick={() => setMoreOptionsOpen((value) => !value)}
                sx={{
                  width: '100%',
                  minHeight: 44,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1.5,
                  px: 2,
                  py: 1.25,
                  border: 0,
                  bgcolor: 'transparent',
                  cursor: 'pointer',
                  textAlign: 'left',
                  '&:hover': { bgcolor: 'action.hover' },
                  '&:focus-visible': {
                    outline: '2px solid',
                    outlineColor: 'primary.main',
                    outlineOffset: -2,
                  },
                }}
              >
                <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.primary' }}>
                  {t('Unable to connect? Import a flight log')}
                </Typography>
                <Box
                  component="span"
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    color: 'text.secondary',
                    flexShrink: 0,
                  }}
                >
                  {moreOptionsOpen ? <ExpandLessRounded fontSize="small" /> : <ExpandMoreRounded fontSize="small" />}
                </Box>
              </Box>
              {moreOptionsOpen && (
                <Box sx={{ px: 2, pb: 1.75, pt: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
                  <Stack spacing={1.25}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1.25, alignItems: { sm: 'center' }, flexWrap: 'wrap' }}>
                      <Button component="label" variant="outlined" size="small" disabled={isSaving} sx={{ alignSelf: 'flex-start', borderRadius: '8px', textTransform: 'none' }}>
                        {importFlightLog.isPending ? t('Parsing flight log…') : hasFallbackReport ? t('Upload another log') : t('Choose log')}
                        <input hidden type="file" aria-label={t('Choose log')} accept=".srt,.csv,.kml,.gpx" onChange={handleFileChange} />
                      </Button>
                      <Typography variant="caption" color="text.secondary">
                        {t('SRT, CSV, KML or GPX · Max 15 MB')}
                      </Typography>
                    </Stack>
                    {uploadError && <Alert severity="error" role="alert">{uploadError}</Alert>}
                    <MutationProblemAlert error={importFlightLog.error} isError={importFlightLog.isError} fallbackMessage={t('The flight log could not be parsed. Check the format and GPS data, then try again.')} />
                    <Button
                      variant="text"
                      size="small"
                      onClick={() => setManualOpen((value) => !value)}
                      sx={{ alignSelf: 'flex-start', px: 0.5, textTransform: 'none' }}
                    >
                      {manualOpen ? t('Hide manual declaration') : t('Declare flight manually')}
                    </Button>
                    {manualOpen && (
                      <Stack spacing={1.5}>
                        <Alert severity="info">{t('Saved as your estimate only (no flight trace).')}</Alert>
                        <TextField select label={t('Reason for no live tracking')} value={reasonCode} onChange={(event) => setReasonCode(event.target.value)} slotProps={{ select: { native: true } }}>
                          <option value="NO_MAVLINK_SUPPORT">{t('Drone does not support live tracking')}</option>
                          <option value="PROPRIETARY_APP">{t('Manufacturer app does not export a supported log')}</option>
                          <option value="TELEMETRY_FAILURE">{t('Live tracking failed at the site')}</option>
                        </TextField>
                        <TextField type="number" label={t('Estimated flight duration (minutes)')} slotProps={{ htmlInput: { min: 1, max: 720 } }} value={estimatedDurationMinutes} onChange={(event) => setEstimatedDurationMinutes(event.target.value)} />
                        <TextField type="number" label={t('Estimated maximum altitude (meters, optional)')} slotProps={{ htmlInput: { min: 0, max: 10000 } }} value={maxAltitudeMeters} onChange={(event) => setMaxAltitudeMeters(event.target.value)} />
                        <TextField multiline minRows={2} label={t('Field note')} slotProps={{ htmlInput: { maxLength: 900 } }} value={notes} onChange={(event) => setNotes(event.target.value)} helperText={`${notes.length}/900`} />
                        <FormControlLabel
                          control={<Checkbox checked={confirmedDeclaration} onChange={(event) => setConfirmedDeclaration(event.target.checked)} />}
                          label={t('I confirm this is my field declaration, and any measurements above are estimates.')}
                        />
                        <Button variant="contained" onClick={() => declareManualFlight.mutate()} disabled={isSaving || !canDeclare} sx={{ alignSelf: 'flex-start', borderRadius: '8px', textTransform: 'none' }}>
                          {declareManualFlight.isPending ? t('Saving declaration…') : t('Save manual declaration')}
                        </Button>
                        <MutationProblemAlert error={declareManualFlight.error} isError={declareManualFlight.isError} fallbackMessage={t('Could not save the manual flight declaration.')} />
                      </Stack>
                    )}
                  </Stack>
                </Box>
              )}
            </Box>
          </Stack>
        )}

        <MutationProblemAlert error={startMission.error} isError={startMission.isError} fallbackMessage={t('Could not connect to SmartDroneHub.')} />
        <MutationProblemAlert error={completeFlight.error} isError={completeFlight.isError} fallbackMessage={t('Could not complete flight telemetry.')} />
      </Stack>

      <Dialog open={confirmCompleteOpen} onClose={() => !completeFlight.isPending && setConfirmCompleteOpen(false)}>
        <DialogTitle>{t('Complete flight telemetry?')}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {t('Save the current flight record for this session. You can still reconnect or upload a log before finishing Post-flight.')}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmCompleteOpen(false)} disabled={completeFlight.isPending} sx={{ textTransform: 'none' }}>
            {t('Cancel')}
          </Button>
          <Button
            variant="contained"
            onClick={() => completeFlight.mutate()}
            disabled={completeFlight.isPending}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            {completeFlight.isPending ? t('Completing flight…') : t('Confirm complete flight')}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={confirmRestartOpen} onClose={() => !startMission.isPending && setConfirmRestartOpen(false)}>
        <DialogTitle>{t('Reconnect flight telemetry?')}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {t('Starting a new connection will replace the saved flight record once you complete the flight again.')}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmRestartOpen(false)} disabled={startMission.isPending} sx={{ textTransform: 'none' }}>
            {t('Cancel')}
          </Button>
          <Button
            variant="contained"
            onClick={() => startMission.mutate('AUTO')}
            disabled={startMission.isPending}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            {startMission.isPending ? t('Connecting…') : t('Start telemetry again')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
