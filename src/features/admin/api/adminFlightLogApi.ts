import { api } from '@/shared/api/client';

export interface AdminFlightLogItem {
  flightId: string;
  fieldSessionId: string;
  inspectionId: string;
  inspectorId: string | null;
  inspectorName: string | null;
  inspectorEmail: string | null;
  droneId: string | null;
  droneSerialNumber: string | null;
  droneModel: string | null;
  assetId: string | null;
  assetName: string | null;
  flightNumber: number;
  flightDate: string | null;
  flightLabel: string | null;
  telemetrySource: string | null;
  startedAt: string | null;
  endedAt: string | null;
  flightDurationSeconds: number | null;
  distanceFlownMeters: number | null;
  maxAltitudeMeters: number | null;
  startBatteryPercent: number | null;
  endBatteryPercent: number | null;
  flightFinalState: string | null;
  hasFlightReport: boolean;
  airspaceViolationsCount: number;
  createdAt: string | null;
}

export interface AdminFlightLogPage {
  items: AdminFlightLogItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface AdminFlightLogQuery {
  page?: number;
  size?: number;
  inspectorId?: string;
  inspectionId?: string;
  status?: string;
  telemetrySource?: string;
  from?: string;
  to?: string;
  query?: string;
}

export const adminFlightLogApi = {
  async list(params: AdminFlightLogQuery = {}): Promise<AdminFlightLogPage> {
    const searchParams = new URLSearchParams();
    searchParams.set('page', String(params.page ?? 0));
    searchParams.set('size', String(params.size ?? 25));
    if (params.inspectorId) searchParams.set('inspectorId', params.inspectorId);
    if (params.inspectionId) searchParams.set('inspectionId', params.inspectionId);
    if (params.status) searchParams.set('status', params.status);
    if (params.telemetrySource) searchParams.set('telemetrySource', params.telemetrySource);
    if (params.from) searchParams.set('from', params.from);
    if (params.to) searchParams.set('to', params.to);
    if (params.query) searchParams.set('query', params.query);
    const { data } = await api.get<AdminFlightLogPage>(
      `/admin/flight-logs?${searchParams.toString()}`,
    );
    return data;
  },
};
