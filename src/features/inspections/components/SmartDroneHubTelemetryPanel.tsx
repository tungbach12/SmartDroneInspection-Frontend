import { useEffect, useState, type ChangeEvent } from 'react';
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
import ExpandLessRounded from '@mui/icons-material/ExpandLessRounded';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/features/auth/store/authStore';
import { MutationProblemAlert } from '@/shared/ui/MutationProblemAlert';
import { useLocale } from '@/shared/i18n/LocaleProvider';
import {
  fieldSessionKeys,
  type FieldSessionFlight,
} from '../api/fieldSessionApi';
import {
  buildTelemetryWsUrl,
  smartDroneHubApi,
  type SmartDroneHubFlightReport,
  type SmartDroneHubTelemetry,
} from '../api/smartDroneHubApi';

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
  onTelemetryChange?: ((telemetry: SmartDroneHubTelemetry | null) => void) | undefined;
  onFlightCompleted?: ((report: SmartDroneHubFlightReport) => void) | undefined;
}

function format(value: number | null, digits = 1): string {
  return value == null || !Number.isFinite(value) ? '—' : value.toFixed(digits);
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
    <Alert
      severity="success"
      variant="outlined"
      icon={false}
      role="status"
      sx={{ borderColor: 'divider', borderRadius: '8px', color: 'text.primary', py: 0.5, alignItems: 'center' }}
    >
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
  onTelemetryChange,
  onFlightCompleted,
}: Props) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const isInspector = useAuthStore((state) => state.roles.includes('INSPECTOR'));
  const activeFlightKey = flightId ?? 'session';
  const flightReportQueryKey = flightId
    ? ['smartdronehub', 'flight-report', inspectionId, fieldSessionId, flightId]
    : ['smartdronehub', 'flight-report', inspectionId, fieldSessionId];
  const [startedByKey, setStartedByKey] = useState<Record<string, boolean>>({});
  const [completedByKey, setCompletedByKey] = useState<Record<string, boolean>>({});
  const [connectingByKey, setConnectingByKey] = useState<Record<string, boolean>>({});
  const [hadLiveSignalByKey, setHadLiveSignalByKey] = useState<Record<string, boolean>>({});
  const started = Boolean(startedByKey[activeFlightKey]);
  const flightCompleted = Boolean(completedByKey[activeFlightKey]);
  const handshakePending = Boolean(connectingByKey[activeFlightKey]);
  const hadLiveSignal = Boolean(hadLiveSignalByKey[activeFlightKey]);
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
    refetchInterval:
      sessionActive && isInspector && !isLiveTelemetryCompleted && hasFlightTarget ? 5000 : false,
    refetchIntervalInBackground: false,
    retry: false,
  });
  const localBridge = localBridgeQuery.data ?? null;

  const connectViaLocalBridge = async (): Promise<SmartDroneHubTelemetry> => {
    const ticketRes = await smartDroneHubApi.issueBridgeTicket(
      inspectionId,
      fieldSessionId,
      flightId ?? undefined,
    );
    const wsUrl = buildTelemetryWsUrl(ticketRes.wsPath);
    await smartDroneHubApi.pairLocalBridge(wsUrl, ticketRes.ticket);
    return smartDroneHubApi.telemetry(inspectionId, fieldSessionId, flightId ?? undefined);
  };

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
    onSuccess: (res) => {
      setFlightCompleted(false);
      setStarted(true);
      const alreadyConnected = Boolean(res?.connected);
      setConnectingByKey((prev) => ({ ...prev, [activeFlightKey]: !alreadyConnected }));
      setHadLiveSignalByKey((prev) => ({ ...prev, [activeFlightKey]: alreadyConnected }));
      queryClient.setQueryData(
        ['smartdronehub', 'telemetry', inspectionId, fieldSessionId, activeFlightKey],
        res,
      );
    },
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
      return res;
    },
    enabled: sessionActive && isInspector && !hasSavedFlightRecord && hasFlightTarget,
    refetchInterval: (query) =>
      !hasSavedFlightRecord &&
      hasFlightTarget &&
      (started || Boolean(query.state.data)) &&
      sessionActive
        ? 1500
        : false,
    refetchIntervalInBackground: false,
    retry: false,
  });

  const data: SmartDroneHubTelemetry | undefined = hasFlightTarget
    ? telemetry.data ?? startMission.data
    : undefined;
  const isMissionStarted =
    hasFlightTarget && !isLiveTelemetryCompleted && (started || Boolean(data));
  const isConnected = Boolean(data?.connected);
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
          <Alert severity="info" icon={false}>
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
            {!isConnected && showConnectingFeedback && (
              <Stack spacing={1}>
                <Alert severity="info" icon={false}>
                  {t('Connecting to drone… Keep your flight app open.')}
                </Alert>
                <LinearProgress sx={{ borderRadius: 1 }} />
              </Stack>
            )}
            {!isConnected && !showConnectingFeedback && (
              <Alert severity="warning" icon={false}>
                {t('No drone signal detected. Open your flight app.')}
              </Alert>
            )}
            <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
              <Chip
                size="small"
                color={isConnected ? 'default' : showConnectingFeedback ? 'info' : 'warning'}
                variant={isConnected ? 'filled' : 'outlined'}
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
              />
              <Chip
                size="small"
                label={`${t('Mode')}: ${isConnected ? (data?.flightMode ?? '—') : '—'}`}
              />
              <Chip
                size="small"
                label={`${t('Armed')}: ${!isConnected || data?.armed == null ? '—' : data.armed ? t('Yes') : t('No')}`}
              />
              {isConnected && data?.distanceFlownMeters != null && (
                <Chip
                  size="small"
                  color={data.distanceFlownMeters > 0 ? 'success' : 'default'}
                  variant="outlined"
                  label={`${t('Distance')}: ${format(data.distanceFlownMeters, 1)} m`}
                />
              )}
            </Stack>
            {telemetry.isError && (
              <Alert severity="warning" icon={false}>
                {t('Flight data unavailable. Check your flight connection.')}
              </Alert>
            )}
            <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="body2">
                GPS: {!isConnected || data?.latitude == null || data.longitude == null ? '—' : `${format(data.latitude, 6)}, ${format(data.longitude, 6)}`}
              </Typography>
              <Typography variant="body2">
                {t('Altitude')}: {isConnected ? format(data?.altitudeMeters ?? null) : '—'} m
              </Typography>
              <Typography variant="body2">
                {t('Speed')}: {isConnected ? format(data?.groundSpeedMps ?? null) : '—'} m/s
              </Typography>
              <Typography variant="body2">
                {t('Heading')}: {isConnected ? format(data?.headingDeg ?? null, 0) : '—'}°
              </Typography>
              <Typography variant="body2">
                {t('Battery')}: {!isConnected || data?.batteryPercent == null ? '—' : `${data.batteryPercent}%`}
              </Typography>
              <Typography variant="body2">
                {t('Waypoint')}: {isConnected ? (data?.currentWaypoint ?? '—') : '—'}
              </Typography>
            </Stack>
            <Box sx={{ p: 2, borderRadius: '10px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider' }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.primary' }}>
                  {t('Live camera & flight feed')}
                </Typography>
                <Chip
                  size="small"
                  color={isConnected ? 'success' : showConnectingFeedback ? 'info' : 'default'}
                  variant="outlined"
                  icon={
                    !isConnected && showConnectingFeedback ? (
                      <CircularProgress size={11} color="info" />
                    ) : undefined
                  }
                  label={
                    isConnected
                      ? t('Gimbal Active')
                      : showConnectingFeedback
                        ? t('Connecting…')
                        : t('Disconnected')
                  }
                  sx={{ height: 22, fontSize: '0.75rem' }}
                />
              </Stack>
            </Box>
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
                    {uploadError && <Alert severity="error" icon={false} role="alert">{uploadError}</Alert>}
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
                        <Alert severity="info" icon={false}>{t('Saved as your estimate only (no flight trace).')}</Alert>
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
