import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import PlatformMediaSettingsPage from './PlatformMediaSettingsPage';
import { mediaSettingsApi } from '../api/mediaSettingsApi';

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <PlatformMediaSettingsPage embedded />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('PlatformMediaSettingsPage', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('loads Full HD defaults and saves custom image and video compression settings', async () => {
    vi.spyOn(mediaSettingsApi, 'getSettings').mockResolvedValue({
      imageCompressionEnabled: true,
      imageMaxLongEdge: 1920,
      imageJpegQuality: 85,
      imageReencodeThresholdKb: 500,
      thumbnailLongEdge: 480,
      thumbnailJpegQuality: 80,
      pdfImageMaxLongEdge: 1024,
      pdfImageJpegQuality: 80,
      videoCompressionEnabled: true,
      videoMaxWidth: 1920,
      videoMaxHeight: 1080,
      videoCrf: 23,
      videoPreset: 'veryfast',
      videoAudioBitrateKbps: 128,
      updatedByUserId: null,
      updatedAt: null,
    });

    const updateSpy = vi.spyOn(mediaSettingsApi, 'updateSettings').mockResolvedValue({
      imageCompressionEnabled: true,
      imageMaxLongEdge: 1280,
      imageJpegQuality: 80,
      imageReencodeThresholdKb: 500,
      thumbnailLongEdge: 480,
      thumbnailJpegQuality: 80,
      pdfImageMaxLongEdge: 1024,
      pdfImageJpegQuality: 80,
      videoCompressionEnabled: true,
      videoMaxWidth: 1280,
      videoMaxHeight: 720,
      videoCrf: 26,
      videoPreset: 'veryfast',
      videoAudioBitrateKbps: 128,
      updatedByUserId: 'admin-1',
      updatedAt: '2026-12-07T05:30:00Z',
    });

    renderPage();

    const imageEdgeInput = (await screen.findByLabelText(
      /Primary image max long edge \(px\)/i,
    )) as HTMLInputElement;
    expect(imageEdgeInput.value).toBe('1920');

    fireEvent.click(screen.getByRole('button', { name: /HD \(1280 px\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /HD 720p \(1280×720\)/i }));

    const qualityInput = screen.getByLabelText(/Primary JPEG quality \(%\)/i) as HTMLInputElement;
    const crfInput = screen.getByLabelText(/Video quality factor \(CRF\)/i) as HTMLInputElement;
    fireEvent.change(qualityInput, { target: { value: '80' } });
    fireEvent.change(crfInput, { target: { value: '26' } });
    expect(screen.getByText('Unsaved changes')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Save settings/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Confirm save/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith({
        imageCompressionEnabled: true,
        imageMaxLongEdge: 1280,
        imageJpegQuality: 80,
        imageReencodeThresholdKb: 500,
        thumbnailLongEdge: 480,
        thumbnailJpegQuality: 80,
        pdfImageMaxLongEdge: 1024,
        pdfImageJpegQuality: 80,
        videoCompressionEnabled: true,
        videoMaxWidth: 1280,
        videoMaxHeight: 720,
        videoCrf: 26,
        videoPreset: 'veryfast',
        videoAudioBitrateKbps: 128,
      });
    });

    expect(
      await screen.findByText(/Media optimization settings updated successfully\./i),
    ).toBeTruthy();
  });

  it('keeps cleared numeric inputs blank cleanly and blocks thumbnail edge above primary limit', async () => {
    vi.spyOn(mediaSettingsApi, 'getSettings').mockResolvedValue({
      imageCompressionEnabled: true,
      imageMaxLongEdge: 1920,
      imageJpegQuality: 85,
      imageReencodeThresholdKb: 500,
      thumbnailLongEdge: 480,
      thumbnailJpegQuality: 80,
      pdfImageMaxLongEdge: 1024,
      pdfImageJpegQuality: 80,
      videoCompressionEnabled: true,
      videoMaxWidth: 1920,
      videoMaxHeight: 1080,
      videoCrf: 23,
      videoPreset: 'veryfast',
      videoAudioBitrateKbps: 128,
      updatedByUserId: null,
      updatedAt: null,
    });
    const updateSpy = vi.spyOn(mediaSettingsApi, 'updateSettings');

    renderPage();

    const qualityInput = (await screen.findByLabelText(
      /Primary JPEG quality \(%\)/i,
    )) as HTMLInputElement;
    fireEvent.change(qualityInput, { target: { value: '' } });
    expect(qualityInput.value).toBe('');

    fireEvent.click(screen.getByRole('button', { name: /Save settings/i }));
    expect(
      await screen.findByText(/Please check that all image and video compression values/i),
    ).toBeTruthy();
    expect(updateSpy).not.toHaveBeenCalled();

    fireEvent.change(qualityInput, { target: { value: '82' } });
    const primaryEdgeInput = screen.getByLabelText(
      /Primary image max long edge \(px\)/i,
    ) as HTMLInputElement;
    const thumbEdgeInput = screen.getByLabelText(
      /Thumbnail max long edge \(px\)/i,
    ) as HTMLInputElement;
    fireEvent.change(primaryEdgeInput, { target: { value: '720' } });
    fireEvent.change(thumbEdgeInput, { target: { value: '900' } });

    expect(screen.getByText(/Must be ≤ primary image max long edge/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Save settings/i }));
    expect(
      await screen.findByText(
        /Thumbnail max long edge must be less than or equal to the primary image max long edge\./i,
      ),
    ).toBeTruthy();
    expect(updateSpy).not.toHaveBeenCalled();
  });
});
