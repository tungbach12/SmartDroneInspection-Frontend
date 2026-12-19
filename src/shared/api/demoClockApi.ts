import { api } from '@/shared/api/client';

export interface DemoClockStatus {
  enabled: boolean;
  serverNow: string;
  effectiveNow: string;
  overridden: boolean;
}

export const demoClockApi = {
  getStatus: () => api.get<DemoClockStatus>('/demo-clock').then((r) => r.data),
};
