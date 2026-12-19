import { api } from '@/shared/api/client';

export interface DemoClockStatus {
  enabled: boolean;
  serverNow: string;
  effectiveNow: string;
  overridden: boolean;
  globalOffsetMs: number;
}

export interface UpdateGlobalDemoClockPayload {
  offsetMs?: number;
  targetNow?: string;
}

export const demoClockApi = {
  getStatus: () => api.get<DemoClockStatus>('/demo-clock').then((r) => r.data),
  updateGlobal: (payload: UpdateGlobalDemoClockPayload) =>
    api.put<DemoClockStatus>('/demo-clock/global', payload).then((r) => r.data),
  resetGlobal: () => api.delete<DemoClockStatus>('/demo-clock/global').then((r) => r.data),
};
