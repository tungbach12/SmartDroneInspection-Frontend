import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/features/auth/store/authStore';
import { api, setApiRequestTimeoutMs } from '@/shared/api/client';

export const DEFAULT_GEOFENCE_PROXIMITY_BUFFER_METERS = 50;
export const DEFAULT_PRE_FLIGHT_VALIDITY_HOURS = 2;
export const DEFAULT_BLOCK_EARLY_INSPECTION_START = false;
export const GEOCODING_BUFFER_QUERY_KEY = ['platform', 'airspace-safety-policy'] as const;

export interface PlatformOperationsSettings {
  assignmentAcceptanceTimeoutHours: number;
  serviceRequestLeadDays: number;
  apiRequestTimeoutSeconds: number;
  geofenceProximityBufferMeters?: number;
  preFlightValidityHours?: number;
  blockEarlyInspectionStart?: boolean;
  updatedByUserId: string | null;
  updatedAt: string | null;
}

export interface UpdatePlatformOperationsSettingsPayload {
  assignmentAcceptanceTimeoutHours: number;
  serviceRequestLeadDays: number;
  apiRequestTimeoutSeconds: number;
  geofenceProximityBufferMeters?: number;
  preFlightValidityHours?: number;
  blockEarlyInspectionStart?: boolean;
}

export interface ClientTimeoutPolicy {
  apiRequestTimeoutSeconds: number;
  geofenceProximityBufferMeters?: number;
  preFlightValidityHours?: number;
  blockEarlyInspectionStart?: boolean;
}

export const operationsSettingsApi = {
  async getSettings(): Promise<PlatformOperationsSettings> {
    const { data } = await api.get<PlatformOperationsSettings>('/platform/operations-settings');
    return data;
  },

  async getClientTimeout(): Promise<ClientTimeoutPolicy> {
    const { data } = await api.get<ClientTimeoutPolicy>('/platform/operations-settings/client-timeout');
    return data;
  },

  async updateSettings(
    payload: UpdatePlatformOperationsSettingsPayload,
  ): Promise<PlatformOperationsSettings> {
    const { data } = await api.put<PlatformOperationsSettings>(
      '/platform/operations-settings',
      payload,
    );
    if (typeof data.apiRequestTimeoutSeconds === 'number') {
      setApiRequestTimeoutMs(data.apiRequestTimeoutSeconds * 1000);
    }
    return data;
  },
};

function useOperationsClientPolicy() {
  const isAuthenticated = useAuthStore(
    (state) => state.status === 'authenticated' && Boolean(state.accessToken),
  );
  return useQuery({
    queryKey: GEOCODING_BUFFER_QUERY_KEY,
    queryFn: () => operationsSettingsApi.getClientTimeout(),
    enabled: isAuthenticated,
    staleTime: 60_000,
    retry: false,
  });
}

export function useGeofenceProximityBufferMeters(): number {
  const { data } = useOperationsClientPolicy();
  const value = data?.geofenceProximityBufferMeters;
  return typeof value === 'number' && Number.isFinite(value) && value >= 10
    ? value
    : DEFAULT_GEOFENCE_PROXIMITY_BUFFER_METERS;
}

export function usePreFlightValidityHours(): number {
  const { data } = useOperationsClientPolicy();
  const value = data?.preFlightValidityHours;
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 24
    ? value
    : DEFAULT_PRE_FLIGHT_VALIDITY_HOURS;
}

export function useBlockEarlyInspectionStart(): boolean {
  const { data } = useOperationsClientPolicy();
  return data?.blockEarlyInspectionStart === true;
}
