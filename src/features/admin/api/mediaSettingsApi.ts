import { api } from '@/shared/api/client';

export interface PlatformMediaSettings {
  imageCompressionEnabled: boolean;
  imageMaxLongEdge: number;
  imageJpegQuality: number;
  imageReencodeThresholdKb: number;
  thumbnailLongEdge: number;
  thumbnailJpegQuality: number;
  pdfImageMaxLongEdge: number;
  pdfImageJpegQuality: number;
  videoCompressionEnabled: boolean;
  videoMaxWidth: number;
  videoMaxHeight: number;
  videoCrf: number;
  videoPreset: string;
  videoAudioBitrateKbps: number;
  updatedByUserId: string | null;
  updatedAt: string | null;
}

export interface UpdatePlatformMediaSettingsPayload {
  imageCompressionEnabled: boolean;
  imageMaxLongEdge: number;
  imageJpegQuality: number;
  imageReencodeThresholdKb: number;
  thumbnailLongEdge: number;
  thumbnailJpegQuality: number;
  pdfImageMaxLongEdge: number;
  pdfImageJpegQuality: number;
  videoCompressionEnabled: boolean;
  videoMaxWidth: number;
  videoMaxHeight: number;
  videoCrf: number;
  videoPreset: string;
  videoAudioBitrateKbps: number;
}

export interface ClientMediaPolicy {
  imageCompressionEnabled: boolean;
  imageMaxLongEdge: number;
  imageJpegQuality: number;
  videoCompressionEnabled: boolean;
  videoMaxWidth: number;
  videoMaxHeight: number;
}

export const DEFAULT_CLIENT_MEDIA_POLICY: ClientMediaPolicy = {
  imageCompressionEnabled: true,
  imageMaxLongEdge: 1920,
  imageJpegQuality: 85,
  videoCompressionEnabled: true,
  videoMaxWidth: 1920,
  videoMaxHeight: 1080,
};

let currentClientMediaPolicy: ClientMediaPolicy = { ...DEFAULT_CLIENT_MEDIA_POLICY };

export function getClientMediaPolicy(): ClientMediaPolicy {
  return currentClientMediaPolicy;
}

export function setClientMediaPolicy(next: Partial<ClientMediaPolicy> | null | undefined): void {
  if (!next) return;
  currentClientMediaPolicy = {
    imageCompressionEnabled:
      typeof next.imageCompressionEnabled === 'boolean'
        ? next.imageCompressionEnabled
        : currentClientMediaPolicy.imageCompressionEnabled,
    imageMaxLongEdge:
      typeof next.imageMaxLongEdge === 'number' && Number.isFinite(next.imageMaxLongEdge)
        ? next.imageMaxLongEdge
        : currentClientMediaPolicy.imageMaxLongEdge,
    imageJpegQuality:
      typeof next.imageJpegQuality === 'number' && Number.isFinite(next.imageJpegQuality)
        ? next.imageJpegQuality
        : currentClientMediaPolicy.imageJpegQuality,
    videoCompressionEnabled:
      typeof next.videoCompressionEnabled === 'boolean'
        ? next.videoCompressionEnabled
        : currentClientMediaPolicy.videoCompressionEnabled,
    videoMaxWidth:
      typeof next.videoMaxWidth === 'number' && Number.isFinite(next.videoMaxWidth)
        ? next.videoMaxWidth
        : currentClientMediaPolicy.videoMaxWidth,
    videoMaxHeight:
      typeof next.videoMaxHeight === 'number' && Number.isFinite(next.videoMaxHeight)
        ? next.videoMaxHeight
        : currentClientMediaPolicy.videoMaxHeight,
  };
}

export const mediaSettingsApi = {
  async getSettings(): Promise<PlatformMediaSettings> {
    const { data } = await api.get<PlatformMediaSettings>('/platform/media-settings');
    return data;
  },

  async getClientPolicy(): Promise<ClientMediaPolicy> {
    const { data } = await api.get<ClientMediaPolicy>('/platform/media-settings/client-policy');
    setClientMediaPolicy(data);
    return data;
  },

  async updateSettings(
    payload: UpdatePlatformMediaSettingsPayload,
  ): Promise<PlatformMediaSettings> {
    const { data } = await api.put<PlatformMediaSettings>('/platform/media-settings', payload);
    setClientMediaPolicy(data);
    return data;
  },
};
