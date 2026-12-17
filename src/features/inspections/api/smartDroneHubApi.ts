import { api } from '@/shared/api/client';
import type { EvidenceItem } from './inspectionApi';

export type SmartDroneHubMissionState =
  | 'READY'
  | 'IN_FLIGHT'
  | 'RETURNING'
  | 'LANDED'
  | 'ABORTED'
  | 'NO_FLIGHT'
  | 'UNKNOWN';
export type SmartDroneHubSource =
  | 'MISSION_PLANNER_MAVLINK'
  | 'SMARTDRONEHUB_SIMULATION'
  | 'NONE'
  | 'IMPORTED_LOG_SRT'
  | 'IMPORTED_LOG_CSV'
  | 'IMPORTED_LOG_KML'
  | 'IMPORTED_LOG_GPX'
  | 'MANUAL_DECLARATION';

export interface SmartDroneHubFlightTracePoint {
  latitude: number;
  longitude: number;
  altitudeMeters: number | null;
  groundSpeedMps: number | null;
  headingDeg: number | null;
  batteryPercent?: number | null;
  flightMode?: string | null;
  waypoint: number | null;
  recordedAt: string | null;
}

export interface SmartDroneHubAirspaceProximity {
  insideNoFlyZone: boolean;
  withinBuffer: boolean;
  insideRestrictedZone: boolean;
  distanceToNearestNoFlyMeters: number | null;
  zoneCode: string | null;
  zoneName: string | null;
  zoneType: string | null;
  authority: string | null;
}

export interface SmartDroneHubTelemetry {
  inspectionId: string;
  fieldSessionId: string;
  missionState: SmartDroneHubMissionState;
  telemetrySource: SmartDroneHubSource;
  connected: boolean;
  signalState?: 'CONNECTED' | 'DEGRADED' | 'DISCONNECTED' | string | null;
  lastUpdateAt: string | null;
  latitude: number | null;
  longitude: number | null;
  altitudeMeters: number | null;
  groundSpeedMps: number | null;
  headingDeg: number | null;
  batteryPercent: number | null;
  gpsFixType?: number | null;
  satellitesVisible?: number | null;
  flightMode: string | null;
  armed: boolean | null;
  currentWaypoint: number | null;
  distanceFlownMeters: number;
  flightTrace?: SmartDroneHubFlightTracePoint[];
  airspaceProximity?: SmartDroneHubAirspaceProximity | null;
  geofenceProximityBufferMeters?: number | null;
}

export interface SmartDroneHubFlightDebugSummary {
  minVoltageV: number | null;
  maxCurrentA: number | null;
  minHdop: number | null;
  maxHdop: number | null;
  maxVibrationX: number | null;
  maxVibrationY: number | null;
  maxVibrationZ: number | null;
  totalClipping: number | null;
  maxCompassVariance: number | null;
  maxPosHorizVariance: number | null;
  ch1Min: number | null;
  ch1Max: number | null;
  ch2Min: number | null;
  ch2Max: number | null;
  minBoardVoltageV?: number | null;
  minRadioTxBuf?: number | null;
  maxRadioRxErrors?: number | null;
}

export interface SmartDroneHubFlightDebugEvent {
  recordedAt: string;
  category: string;
  severity: string;
  message: string;
}

export interface SmartDroneHubFlightDebugSample {
  recordedAt: string;
  flightMode: string | null;
  armed: boolean | null;
  batteryVoltageV: number | null;
  batteryCurrentA: number | null;
  batteryPercent: number | null;
  gpsFixType: number | null;
  satellitesVisible: number | null;
  hdop: number | null;
  rollDeg: number | null;
  pitchDeg: number | null;
  yawDeg: number | null;
  rcCh1: number | null;
  rcCh2: number | null;
  rcCh3: number | null;
  rcCh4: number | null;
  rcCh5: number | null;
  rcCh8: number | null;
  rcRssi: number | null;
  servo3: number | null;
  servo4: number | null;
  servo5: number | null;
  servo6: number | null;
  vibrationX: number | null;
  vibrationY: number | null;
  vibrationZ: number | null;
  clippingTotal: number | null;
  ekfCompassVariance: number | null;
  ekfPosHorizVariance: number | null;
  ekfPosVertVariance: number | null;
  boardVoltageV?: number | null;
  servo1?: number | null;
  servo2?: number | null;
  radioRssi?: number | null;
  radioRemRssi?: number | null;
  radioTxBuf?: number | null;
  radioRxErrors?: number | null;
  ekfVelocityVariance?: number | null;
}

export interface SmartDroneHubFlightDebugLog {
  bridgeSource: string | null;
  framesIngested: number | null;
  summary: SmartDroneHubFlightDebugSummary | null;
  events: SmartDroneHubFlightDebugEvent[];
  samples: SmartDroneHubFlightDebugSample[];
}

export interface SmartDroneHubFlightReport {
  inspectionId: string;
  fieldSessionId: string;
  telemetrySource: SmartDroneHubSource;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  distanceFlownMeters: number | null;
  maxAltitudeMeters: number | null;
  startBatteryPercent: number | null;
  endBatteryPercent: number | null;
  finalState: SmartDroneHubMissionState;
  note: string;
  flightTrace?: SmartDroneHubFlightTracePoint[];
  flightVideoEvidenceId?: string | null;
  debugLog?: SmartDroneHubFlightDebugLog | null;
}

export interface SmartDroneHubBridgeTicket {
  ticket: string;
  expiresInSeconds: number;
  wsPath: string;
}

export interface LocalDroneHubBridgeStatus {
  installed: boolean;
  version?: string;
  mavlinkConnected: boolean;
  signalState?: 'CONNECTED' | 'DEGRADED' | 'DISCONNECTED' | string | null;
  mavlinkSource?: string | null;
  udpTarget?: string | null;
  streaming: boolean;
  flightMode?: string | null;
  armed?: boolean | null;
  batteryPercent?: number | null;
  gpsFixType?: number | null;
  satellitesVisible?: number | null;
  lastError?: string | null;
}

export interface FlightAirspaceViolation {
  id: string;
  inspectionId: string;
  fieldSessionId: string;
  flightId: string | null;
  inspectorId: string;
  droneId: string | null;
  zoneCode: string;
  zoneName: string;
  zoneType: string;
  violationSeverity: 'PROXIMITY_50M' | 'NO_FLY_BREACH' | 'RESTRICTED_ENTRY' | string;
  distanceToZoneMeters: number;
  latitude: number;
  longitude: number;
  altitudeMeters: number | null;
  detectionSource: 'LIVE_TELEMETRY' | 'IMPORTED_LOG' | string;
  detectedAt: string;
  acknowledgedAt: string | null;
  acknowledgedByUserId: string | null;
}

const LOCAL_BRIDGE_BASE_URL = 'http://127.0.0.1:18551';

export function buildTelemetryWsUrl(wsPath: string): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const normalized = wsPath.startsWith('/') ? wsPath : `/${wsPath}`;
  return `${protocol}//${window.location.host}${normalized}`;
}

export function buildLocalBridgeDeepLink(wsUrl: string, ticket: string): string {
  return `smartdronehub://connect?ticket=${encodeURIComponent(ticket)}&wsUrl=${encodeURIComponent(wsUrl)}`;
}

export const smartDroneHubApi = {
  start: (
    inspectionId: string,
    sessionId: string,
    telemetrySource: 'AUTO' | 'MAVLINK' | 'SIMULATION' = 'AUTO',
    flightId?: string,
  ) =>
    api
      .post<SmartDroneHubTelemetry>(
        `/inspections/${inspectionId}/field-sessions/${sessionId}/drone-hub/start`,
        undefined,
        { params: { telemetrySource, ...(flightId ? { flightId } : {}) } },
      )
      .then((response) => response.data),
  issueBridgeTicket: (inspectionId: string, sessionId: string, flightId?: string) =>
    api
      .post<SmartDroneHubBridgeTicket>(
        `/inspections/${inspectionId}/field-sessions/${sessionId}/drone-hub/bridge-ticket`,
        undefined,
        flightId ? { params: { flightId } } : undefined,
      )
      .then((response) => response.data),
  probeLocalBridge: async (): Promise<LocalDroneHubBridgeStatus | null> => {
    if (import.meta.env.MODE === 'test' || typeof fetch !== 'function') {
      return null;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1200);
    try {
      const response = await fetch(`${LOCAL_BRIDGE_BASE_URL}/status`, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!response.ok) return null;
      const data = (await response.json()) as Partial<LocalDroneHubBridgeStatus>;
      return data.installed ? (data as LocalDroneHubBridgeStatus) : null;
    } catch {
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  },
  pairLocalBridge: async (wsUrl: string, ticket: string): Promise<boolean> => {
    if (import.meta.env.MODE === 'test' || typeof fetch !== 'function') {
      return false;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2500);
    try {
      const response = await fetch(`${LOCAL_BRIDGE_BASE_URL}/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wsUrl, ticket }),
        signal: controller.signal,
      });
      return response.ok;
    } catch {
      return false;
    } finally {
      window.clearTimeout(timer);
    }
  },
  launchBridgeDeepLink: (deepLinkUrl: string): void => {
    const link = document.createElement('a');
    link.href = deepLinkUrl;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  },
  complete: (inspectionId: string, sessionId: string, flightId?: string) =>
    api
      .post<SmartDroneHubFlightReport>(
        `/inspections/${inspectionId}/field-sessions/${sessionId}/drone-hub/complete`,
        undefined,
        flightId ? { params: { flightId } } : undefined,
      )
      .then((response) => response.data),
  abortFlight: (
    inspectionId: string,
    sessionId: string,
    flightId: string,
    reason: string,
  ) =>
    api
      .post<SmartDroneHubFlightReport>(
        `/inspections/${inspectionId}/field-sessions/${sessionId}/flights/${flightId}/abort`,
        { reason },
      )
      .then((response) => response.data),
  telemetry: (inspectionId: string, sessionId: string, flightId?: string) =>
    api
      .get<SmartDroneHubTelemetry>(
        `/inspections/${inspectionId}/field-sessions/${sessionId}/drone-hub/telemetry`,
        flightId ? { params: { flightId } } : undefined,
      )
      .then((response) => response.data),
  importFlightLog: (
    inspectionId: string,
    sessionId: string,
    file: File,
    options?: { flightId?: string; flightDate?: string; flightLabel?: string },
  ) => {
    const form = new FormData();
    form.append('file', file);
    const params: Record<string, string> = {};
    if (options?.flightId) params.flightId = options.flightId;
    if (options?.flightDate) params.flightDate = options.flightDate;
    if (options?.flightLabel) params.flightLabel = options.flightLabel;
    return api
      .post<SmartDroneHubFlightReport>(
        `/inspections/${inspectionId}/field-sessions/${sessionId}/drone-hub/import-log`,
        form,
        Object.keys(params).length > 0 ? { params } : undefined,
      )
      .then((response) => response.data);
  },
  declareManualFlight: (
    inspectionId: string,
    sessionId: string,
    payload: {
      reasonCode: string;
      estimatedDurationMinutes: number;
      maxAltitudeMeters?: number | null;
      notes: string;
      flightDate?: string | null;
      flightLabel?: string | null;
    },
    flightId?: string,
  ) =>
    api
      .post<SmartDroneHubFlightReport>(
        `/inspections/${inspectionId}/field-sessions/${sessionId}/drone-hub/manual-declaration`,
        payload,
        flightId ? { params: { flightId } } : undefined,
      )
      .then((response) => response.data),
  flightReport: (inspectionId: string, sessionId: string, flightId?: string) =>
    api
      .get<SmartDroneHubFlightReport>(
        `/inspections/${inspectionId}/field-sessions/${sessionId}/drone-hub/flight-report`,
        flightId ? { params: { flightId } } : undefined,
      )
      .then((response) => response.data),
  listAirspaceViolations: (inspectionId: string, sessionId: string) =>
    api
      .get<FlightAirspaceViolation[]>(
        `/inspections/${inspectionId}/field-sessions/${sessionId}/violations`,
      )
      .then((response) => response.data),
  acknowledgeAirspaceViolation: (inspectionId: string, sessionId: string, violationId: string) =>
    api
      .post<FlightAirspaceViolation>(
        `/inspections/${inspectionId}/field-sessions/${sessionId}/violations/${violationId}/acknowledge`,
      )
      .then((response) => response.data),
  syncVideo: (inspectionId: string, sessionId: string, flightId?: string) =>
    api
      .post<EvidenceItem>(
        `/inspections/${inspectionId}/field-sessions/${sessionId}/drone-hub/sync-video`,
        undefined,
        flightId ? { params: { flightId } } : undefined,
      )
      .then((response) => response.data),
  captureFrame: (inspectionId: string, sessionId: string) =>
    api
      .post<EvidenceItem>(
        `/inspections/${inspectionId}/field-sessions/${sessionId}/drone-hub/capture`,
      )
      .then((response) => response.data),
};
