import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import PlatformAiSettingsPage from '../pages/PlatformAiSettingsPage';
import {
  inspectionApi,
  type PlatformAiAnalytics,
} from '@/features/inspections/api/inspectionApi';

const SAMPLE_ANALYTICS: PlatformAiAnalytics = {
  autoConfirmEnabled: true,
  autoConfirmThreshold: 70,
  totalAiDetections: 45,
  confirmedAiFindings: 18,
  autoConfirmedFindings: 12,
  pendingAiFindings: 6,
  rejectedAiFindings: 21,
  removedConfirmedAiFindings: 4,
  rejectedPendingFindings: 17,
  manualFindingsCount: 21,
  acceptanceRatePercent: 46.2,
  rejectionRatePercent: 53.8,
  averageConfidencePercent: 76.3,
  averageConfirmedConfidencePercent: 78.5,
  updatedAt: '2026-12-12T08:00:00Z',
  modelBreakdown: [
    {
      modelName: 'yolo11s',
      totalDetections: 28,
      confirmedCount: 18,
      pendingCount: 6,
      rejectedCount: 4,
      acceptanceRatePercent: 81.8,
      avgConfidencePercent: 76.3,
    },
  ],
  defectBreakdown: [
    {
      defectLabel: 'abscission',
      totalDetections: 12,
      confirmedCount: 8,
      pendingCount: 2,
      rejectedCount: 2,
      avgConfidencePercent: 84,
    },
    {
      defectLabel: 'crack',
      totalDetections: 8,
      confirmedCount: 4,
      pendingCount: 3,
      rejectedCount: 1,
      avgConfidencePercent: 73.3,
    },
  ],
  confidenceBuckets: [
    { bucketLabel: '< 60%', minPercent: 0, maxPercent: 60, totalCount: 2, confirmedCount: 0, pendingCount: 2, rejectedCount: 0 },
    { bucketLabel: '60% – 75%', minPercent: 60, maxPercent: 75, totalCount: 8, confirmedCount: 6, pendingCount: 1, rejectedCount: 1 },
    { bucketLabel: '75% – 85%', minPercent: 75, maxPercent: 85, totalCount: 13, confirmedCount: 9, pendingCount: 2, rejectedCount: 2 },
    { bucketLabel: '85% – 95%', minPercent: 85, maxPercent: 95, totalCount: 5, confirmedCount: 3, pendingCount: 1, rejectedCount: 1 },
    { bucketLabel: '≥ 95%', minPercent: 95, maxPercent: 100, totalCount: 0, confirmedCount: 0, pendingCount: 0, rejectedCount: 0 },
  ],
  newlyAutoConfirmedCount: 0,
};

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <PlatformAiSettingsPage embedded />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('AdminAiModelAnalyticsPanel', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders distilled threshold config, 4 KPI metrics, clean confidence bars, and model table', async () => {
    vi.spyOn(inspectionApi, 'getAiSettingsAndAnalytics').mockResolvedValue(SAMPLE_ANALYTICS);

    renderPage();

    expect(await screen.findByRole('heading', { name: 'AI Auto-Confirm Threshold' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'AI Model Performance' })).toBeTruthy();
    expect(screen.getByText('High rejection rate')).toBeTruthy();
    expect(
      screen.getByText('Rejection rate exceeds 35%. Consider raising the Auto-Confirm threshold.'),
    ).toBeTruthy();

    expect(screen.getByText('Total detections')).toBeTruthy();
    expect(screen.getByText('45')).toBeTruthy();
    expect(screen.getByText('46.2%')).toBeTruthy();
    expect(screen.getByText('53.8%')).toBeTruthy();
    expect(screen.getAllByText('76.3%')).toHaveLength(2);

    expect(screen.getByText(/9 confirmed · 2 rejected · 2 pending review/)).toBeTruthy();
    expect(screen.queryByText(/✓|✕/)).toBeNull();
    expect(screen.getByText('yolo11s')).toBeTruthy();
    expect(screen.getByText('Other / unattributed')).toBeTruthy();
    expect(screen.getByText('abscission')).toBeTruthy();
    expect(screen.getByText('crack')).toBeTruthy();
  });

  it('edits, resets, and saves updated threshold settings', async () => {
    vi.spyOn(inspectionApi, 'getAiSettingsAndAnalytics').mockResolvedValue(SAMPLE_ANALYTICS);
    const updateSpy = vi.spyOn(inspectionApi, 'updateAiSettings').mockResolvedValue({
      ...SAMPLE_ANALYTICS,
      autoConfirmThreshold: 80,
    });

    renderPage();

    const thresholdInput = (await screen.findByLabelText(/Threshold \(%\)/i)) as HTMLInputElement;
    expect(thresholdInput.value).toBe('70');

    fireEvent.change(thresholdInput, { target: { value: '82' } });
    expect(screen.getByText('Unsaved changes')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(thresholdInput.value).toBe('70');
    expect(screen.queryByText('Unsaved changes')).toBeNull();

    fireEvent.change(thresholdInput, { target: { value: '80' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save threshold' }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith({
        autoConfirmEnabled: true,
        autoConfirmThreshold: 80,
      });
    });
  });

  it('shows clean empty telemetry state when no detections exist', async () => {
    vi.spyOn(inspectionApi, 'getAiSettingsAndAnalytics').mockResolvedValue({
      ...SAMPLE_ANALYTICS,
      autoConfirmEnabled: false,
      totalAiDetections: 0,
      confirmedAiFindings: 0,
      autoConfirmedFindings: 0,
      pendingAiFindings: 0,
      rejectedAiFindings: 0,
      removedConfirmedAiFindings: 0,
      rejectedPendingFindings: 0,
      manualFindingsCount: 0,
      acceptanceRatePercent: 0,
      rejectionRatePercent: 0,
      averageConfidencePercent: 0,
      averageConfirmedConfidencePercent: 0,
      modelBreakdown: [],
      defectBreakdown: [],
      confidenceBuckets: [],
    });

    renderPage();

    expect(
      await screen.findByText('No AI detection telemetry recorded yet.'),
    ).toBeTruthy();
    expect(screen.getByText('Auto-confirm: Off')).toBeTruthy();
  });
});
