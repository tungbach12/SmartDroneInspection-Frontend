import { api } from '@/shared/api/client';

export interface DroneRegistrationInput {
  serialNumber: string;
  model?: string;
  manufacturer?: string;
  registrationNumber: string;
  registrationFileKey: string;
  registrationExpiresAt: string;
  ownershipFileKey: string;
  inspectionFileKey?: string | undefined;
  maxWindResistanceMps?: number | undefined;
  maxAltitudeMeters?: number | undefined;
  opticalZoomLevel?: string | undefined;
  mtowKg?: number | undefined;
  maxFlightTimeMinutes?: number | undefined;
  cameraSensor?: string | undefined;
  hasThermalCamera?: boolean | undefined;
  hasRtk?: boolean | undefined;
  documentFiles?: Record<string, string> | undefined;
  imageFileKeys?: string[] | undefined;
  features?: string[] | undefined;
}

export type DroneEvidenceType = 'REGISTRATION' | 'OWNERSHIP' | 'INSPECTION' | 'TECH_SPECS' | string;

export async function uploadDroneEvidence(file: File, type: string): Promise<string> {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await api.post<{ fileKey: string } | { data: { fileKey: string } }>(
    '/drone-registration-applications/evidence',
    formData,
    { params: { type } },
  );
  const result = unwrap(data);
  if (typeof result.fileKey !== 'string' || !result.fileKey) {
    throw new Error('The server did not return an evidence file key.');
  }
  return result.fileKey;
}

export interface DroneRegistrationApplication {
  id: string;
  inspectorUserId?: string | null;
  inspectorFullName?: string | null;
  inspectorEmail?: string | null;
  serialNumber: string;
  model: string | null;
  manufacturer: string | null;
  registrationNumber: string;
  registrationFileKey?: string | null;
  registrationExpiresAt?: string | null;
  ownershipFileKey?: string | null;
  inspectionFileKey?: string | null;
  documentFiles?: Record<string, string> | null;
  maxWindResistanceMps?: number | null;
  maxAltitudeMeters?: number | null;
  opticalZoomLevel?: string | null;
  mtowKg?: number | null;
  maxFlightTimeMinutes?: number | null;
  cameraSensor?: string | null;
  legalCategory?: string | null;
  hasThermalCamera?: boolean;
  hasRtk?: boolean;
  imageFileKeys?: string[] | null;
  features?: string[] | null;
  status: string;
  reviewNote: string | null;
  droneId: string | null;
  createdAt: string;
  submittedAt?: string;
}

export interface InspectorDrone {
  id: string;
  serialNumber: string;
  model: string | null;
  manufacturer: string | null;
  serviceability: string;
  registrationNumber?: string | null;
  registrationExpiresAt?: string | null;
  inspectorOwnerId?: string | null;
  inspectorFullName?: string | null;
  inspectorEmail?: string | null;
  mtowKg?: number | null;
  legalCategory?: string | null;
  requiredLicenseClass?: string | null;
  registrationExpirationStatus?: string | null;
  registrationRemainingDays?: number | null;
  maxWindResistanceMps?: number | null;
  maxAltitudeMeters?: number | null;
  opticalZoomLevel?: string | null;
  maxFlightTimeMinutes?: number | null;
  cameraSensor?: string | null;
  hasThermalCamera?: boolean;
  hasRtk?: boolean;
  documentFiles?: Record<string, string> | null;
  imageFileKeys?: string[] | null;
  primaryImageKey?: string | null;
  features?: string[] | null;
}

export interface DroneSpecPreset {
  id: string;
  model: string;
  manufacturer: string;
  mtowKg: number;
  maxFlightTimeMinutes: number;
  maxWindResistanceMps: number;
  maxAltitudeMeters: number;
  opticalZoomLevel: string;
  cameraSensor: string;
  features: string[];
}

export interface DroneSpecExtractionResult {
  model: string | null;
  manufacturer: string | null;
  serialNumber: string | null;
  registrationNumber: string | null;
  registrationExpiresAt: string | null;
  mtowKg: number | null;
  maxFlightTimeMinutes: number | null;
  maxWindResistanceMps: number | null;
  maxAltitudeMeters: number | null;
  opticalZoomLevel: string | null;
  cameraSensor: string | null;
  features: string[];
  visionEnabled: boolean;
  extractionSource: string;
  matchedPresetModel: string | null;
  suggestedFields: string[];
  notices: string[];
  validationWarnings?: string[];
  documentExpired?: boolean;
}

function unwrap<T>(value: T | { data: T }): T {
  return typeof value === 'object' && value !== null && 'data' in value
    ? (value as { data: T }).data
    : value as T;
}

export const mf1DroneApi = {
  submit: (input: DroneRegistrationInput) =>
    api.post<DroneRegistrationApplication | { data: DroneRegistrationApplication }>('/drone-registration-applications', input).then((response) => unwrap(response.data)),
  resubmit: (id: string, input: DroneRegistrationInput) =>
    api.post<DroneRegistrationApplication | { data: DroneRegistrationApplication }>(`/drone-registration-applications/${id}/resubmit`, input).then((response) => unwrap(response.data)),
  mine: () =>
    api.get<DroneRegistrationApplication[] | { data: DroneRegistrationApplication[] }>('/drone-registration-applications/mine').then((response) => unwrap(response.data)),
  drones: () =>
    api.get<InspectorDrone[] | { data: InspectorDrone[] }>('/drone-registration-applications/mine/drones').then((response) => unwrap(response.data)),
  updateMyDroneServiceability: (droneId: string, serviceability: 'ACTIVE' | 'RETIRED' | 'MAINTENANCE') =>
    api
      .patch<InspectorDrone | { data: InspectorDrone }>(
        `/drone-registration-applications/mine/drones/${droneId}/serviceability`,
        { serviceability },
      )
      .then((response) => unwrap(response.data)),
  deleteMyDrone: (droneId: string) =>
    api.delete<void>(`/drone-registration-applications/mine/drones/${droneId}`),
  evidence: (applicationId: string, type: string) =>
    api
      .get<Blob>(`/drone-registration-applications/${applicationId}/evidence/${type}`, {
        responseType: 'blob',
      })
      .then((response) => response.data),
  presets: () =>
    api
      .get<DroneSpecPreset[] | { data: DroneSpecPreset[] }>('/drone-registration-applications/presets')
      .then((response) => unwrap(response.data)),
  extractSpecs: (file: File, ocrText?: string) => {
    const formData = new FormData();
    formData.append('file', file);
    if (ocrText && ocrText.trim()) {
      formData.append('ocrText', ocrText.trim());
    }
    return api
      .post<DroneSpecExtractionResult | { data: DroneSpecExtractionResult }>(
        '/drone-registration-applications/extract-specs',
        formData,
      )
      .then((response) => unwrap(response.data));
  },
};
