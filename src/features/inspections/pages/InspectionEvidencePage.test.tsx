import type { ItemEvidenceProgress } from '../api/inspectionApi';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithRouter } from '@/test/renderWithRouter';
import { useAuthStore } from '@/features/auth/store/authStore';

const mocks = vi.hoisted(() => ({
  queryEvidence: vi.fn(),
  evidenceQuery: {
    data: { items: [] as unknown[], totalCount: 0, totalPages: 0, page: 1, pageSize: 50, activeCount: 0, retiredCount: 0, latestCreatedAt: null as string | null, latestRetiredAt: null as string | null },
    isLoading: false,
    error: null as Error | null,
    refetch: vi.fn(),
  },
  workflowQuery: {
    data: { status: 'FIELD_COMPLETED' as string },
    isLoading: false,
    error: null as Error | null,
    refetch: vi.fn(),
  },
  findingsQuery: {
    data: [] as unknown[],
    isLoading: false,
    error: null as Error | null,
    refetch: vi.fn(),
  },
  sessionQuery: {
    data: [
      {
        id: 'session-1',
        inspectionId: 'inspection-1',
        status: 'FIELD_COMPLETED',
        preFlightChecklistNote: 'Drone identified; bridge accessible',
        startedAt: '2026-10-08T08:00:00Z',
        endedAt: '2026-10-08T09:00:00Z',
        postponementReason: null,
        abortReason: null,
        outcomeNotes: 'Main span surveyed',
      },
    ] as unknown[],
    isLoading: false,
    error: null as Error | null,
    refetch: vi.fn(),
  },
  upload: {
    mutateAsync: vi.fn(),
    isPending: false,
    isError: false,
    error: null as Error | null,
  },
  versions: { data: [] as unknown[], isLoading: false, error: null as Error | null, refetch: vi.fn() },
  retire: { mutate: vi.fn(), isPending: false, isError: false, error: null as Error | null },
  retryProcessing: { mutate: vi.fn(), isPending: false, isError: false, error: null as Error | null },
  bulkRetire: { mutateAsync: vi.fn(), isPending: false, isError: false, error: null as Error | null },
  inspectionData: { id: 'inspection-1' } as { id: string; inspectionItems?: string[]; itemEvidenceProgress?: ItemEvidenceProgress[] },
}));

vi.mock('../hooks/useInspections', () => ({
  useInspectionEvidenceQuery: (
    _inspectionId: string,
    filters: { status: string; mediaType: string; search: string },
  ) => {
    mocks.queryEvidence('inspection-1', filters);
    // The API filters and pages server-side; the mock emulates that contract so the UI tests
    // exercise the real request/filter relationship instead of a client-side filter.
    const all = (mocks.evidenceQuery.data?.items ?? []) as Array<{
      id: string;
      fileName: string;
      contentType: string;
      isDeleted: boolean;
    }>;
    const items = all.filter((item) => {
      const statusMatches =
        filters.status === 'ALL' ||
        (filters.status === 'ACTIVE' ? !item.isDeleted : item.isDeleted);
      const mediaTypeMatches =
        filters.mediaType === 'ALL' ||
        (filters.mediaType === 'IMAGE' && item.contentType.startsWith('image/')) ||
        (filters.mediaType === 'VIDEO' && item.contentType.startsWith('video/')) ||
        (filters.mediaType === 'DOCUMENT' &&
          !item.contentType.startsWith('image/') &&
          !item.contentType.startsWith('video/'));
      const searchMatches =
        !filters.search ||
        item.fileName.toLowerCase().includes(filters.search.toLowerCase()) ||
        item.contentType.toLowerCase().includes(filters.search.toLowerCase());
      return statusMatches && mediaTypeMatches && searchMatches;
    });
    return {
      ...mocks.evidenceQuery,
      data: { ...mocks.evidenceQuery.data, items, totalCount: items.length },
    };
  },
  useInspectionEvidence: () => mocks.evidenceQuery,
  useInspectionFindings: () => mocks.findingsQuery,
  useInspectionWorkflowState: () => mocks.workflowQuery,
  useFieldSessions: () => mocks.sessionQuery,
  useReportVersions: () => mocks.versions,
  useRetireEvidence: () => mocks.retire,
  useRetryEvidenceProcessing: () => mocks.retryProcessing,
  useBulkRetireEvidence: () => mocks.bulkRetire,
  useUpdateEvidenceCategory: () => ({ mutate: vi.fn(), isPending: false, isError: false, error: null }),
  useBulkUpdateEvidenceCategory: () => ({ mutateAsync: vi.fn(), isPending: false, isError: false, error: null }),
  useInvalidateInspectionEvidence: () => vi.fn().mockResolvedValue(undefined),
  useUploadInspectionEvidence: () => mocks.upload,
  useInspection: () => ({ data: mocks.inspectionData, isLoading: false }),
  useReinspectionVerifications: () => ({ data: [], isLoading: false, error: null }),
  useUpdateReinspectionVerification: () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false, isError: false, error: null }),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useParams: () => ({ inspectionId: 'inspection-1' }),
  };
});

vi.mock('@/shared/ui/AuthenticatedImage', () => ({
  AuthenticatedImage: ({ alt, src }: { alt: string; src: string }) => (
    <img alt={alt} data-src={src} />
  ),
}));

vi.mock('@/shared/ui/AuthenticatedMedia', () => ({
  AuthenticatedMedia: ({
    alt,
    contentType = 'image/jpeg',
    src,
    videoRef,
  }: {
    alt: string;
    contentType?: string;
    src: string;
    videoRef?: { current: HTMLVideoElement | null };
  }) =>
    contentType.startsWith('video/') ? (
      <video ref={videoRef} aria-label={alt} data-src={src} />
    ) : (
      <img alt={alt} data-src={src} />
    ),
}));

import InspectionEvidencePage from './InspectionEvidencePage';

function imageEvidence() {
  return {
    id: 'evidence-1',
    fileName: 'span.png',
    contentType: 'image/png',
    sizeBytes: 8,
    captureTime: '2026-10-08T08:15:00Z',
    isDeleted: false,
  }; 
}

function signInAs(role: 'INSPECTOR' | 'CUSTOMER') {
  useAuthStore.getState().setSession({
    accessToken: 'test-token',
    user: {
      id: role === 'CUSTOMER' ? 'org-admin-1' : 'inspector-1',
      email: 'user@example.test',
      fullName: role === 'CUSTOMER' ? 'Organization Manager' : 'Inspector',
      roles: [role],
    },
  });
}

describe('InspectionEvidencePage', () => {
  beforeEach(() => {
    cleanup();
    signInAs('INSPECTOR');
    mocks.queryEvidence.mockReset();
    mocks.evidenceQuery = { data: { items: [], totalCount: 0, totalPages: 0, page: 1, pageSize: 50, activeCount: 0, retiredCount: 0, latestCreatedAt: null as string | null, latestRetiredAt: null as string | null }, isLoading: false, error: null, refetch: vi.fn() };
    mocks.findingsQuery = { data: [], isLoading: false, error: null, refetch: vi.fn() };
    mocks.workflowQuery = { data: { status: 'FIELD_COMPLETED' }, isLoading: false, error: null, refetch: vi.fn() };
    mocks.versions = { data: [], isLoading: false, error: null, refetch: vi.fn() };
    mocks.inspectionData = { id: 'inspection-1' };
    mocks.retire.mutate.mockReset();
    mocks.bulkRetire.mutateAsync.mockReset();
    mocks.upload.mutateAsync.mockReset();
    mocks.upload.mutateAsync.mockResolvedValue({ id: 'evidence-1' });
  });

  afterEach(() => {
    cleanup();
    useAuthStore.getState().clearSession();
  });

  it('keeps evidence editable during report drafting and locks it while submitted', () => {
    mocks.workflowQuery = { data: { status: 'FIELD_COMPLETED' }, isLoading: false, error: null, refetch: vi.fn() };
    mocks.evidenceQuery = {
      data: { items: [imageEvidence()], page: 1, pageSize: 50, totalCount: 1, totalPages: 1, activeCount: 1, retiredCount: 0, latestCreatedAt: null, latestRetiredAt: null },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    const { rerender } = renderWithRouter(<InspectionEvidencePage />);
    expect(screen.getByRole('button', { name: 'Choose files' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete evidence' })).toBeTruthy();
    expect(screen.queryByText(/Reopen Findings/)).toBeNull();

    mocks.versions = {
      data: [{ id: 'version-1', versionNo: 1, status: 'SUBMITTED' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.workflowQuery = { data: { status: 'FIELD_COMPLETED' }, isLoading: false, error: null, refetch: vi.fn() };
    rerender(<InspectionEvidencePage />);
    expect(screen.queryByRole('button', { name: /Choose files/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete evidence' })).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('Withdraw the unreviewed submission or ask the reviewer to return it');

    mocks.versions = {
      data: [{ id: 'version-1', versionNo: 1, status: 'PUBLISHED' }],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    rerender(<InspectionEvidencePage />);
    expect(screen.getByRole('alert').textContent).toContain('report is approved or published');
    expect(screen.getByRole('alert').textContent).not.toContain('Withdraw');
  });

  it('gives Organization Manager a read-only evidence register instead of Inspector intake controls', () => {
    signInAs('CUSTOMER');
    mocks.evidenceQuery = {
      data: { items: [imageEvidence()], page: 1, pageSize: 50, totalCount: 1, totalPages: 1, activeCount: 1, retiredCount: 0, latestCreatedAt: '2026-10-08T08:15:00Z', latestRetiredAt: null },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    renderWithRouter(<InspectionEvidencePage />);

    expect(screen.queryByRole('heading', { name: 'Evidence intake' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Accept evidence set' })).toBeNull();
    expect(screen.queryByLabelText(/shot-list comparison/i)).toBeNull();
    expect(screen.getByRole('heading', { name: 'Evidence register' })).toBeTruthy();
    expect(screen.getAllByText('span.png').length).toBeGreaterThan(0);
  });

  it('does not expose an evidence quality accept action', () => {
    renderWithRouter(<InspectionEvidencePage />);

    expect(screen.queryByRole('button', { name: 'Accept evidence set' })).toBeNull();
    expect(screen.queryByLabelText(/shot-list comparison/i)).toBeNull();
  });

  it('leaves coverage authoring to the report instead of adding an evidence comparison input', () => {
    mocks.evidenceQuery = {
      data: { items: [imageEvidence()], page: 1, pageSize: 50, totalCount: 1, totalPages: 1, activeCount: 1, retiredCount: 0, latestCreatedAt: '2026-10-08T08:15:00Z', latestRetiredAt: null },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    renderWithRouter(<InspectionEvidencePage />);

    expect(screen.queryByLabelText(/shot-list comparison/i)).toBeNull();
  });

  it('does not create or send an evidence quality decision', () => {
    mocks.evidenceQuery = {
      data: { items: [imageEvidence()], page: 1, pageSize: 50, totalCount: 1, totalPages: 1, activeCount: 1, retiredCount: 0, latestCreatedAt: '2026-10-08T08:15:00Z', latestRetiredAt: null },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    renderWithRouter(<InspectionEvidencePage />);

    expect(screen.queryByRole('button', { name: 'Accept evidence set' })).toBeNull();
  });

  it('keeps additional-session requests out of the MF3 Evidence page', () => {
    renderWithRouter(<InspectionEvidencePage />);

    expect(screen.queryByRole('button', { name: 'Additional session needed' })).toBeNull();
    expect(screen.queryByLabelText(/why is another field session needed/i)).toBeNull();
  });

  it('omits the redundant evidence coverage card and checkpoints link', () => {
    mocks.evidenceQuery = {
      data: { items: [imageEvidence()], page: 1, pageSize: 50, totalCount: 1, totalPages: 1, activeCount: 1, retiredCount: 0, latestCreatedAt: '2026-10-08T08:15:00Z', latestRetiredAt: null },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    renderWithRouter(<InspectionEvidencePage />);

    expect(screen.queryByRole('heading', { name: 'Evidence coverage' })).toBeNull();
    expect(screen.queryByRole('link', { name: /checkpoints in field session/i })).toBeNull();
    expect(screen.queryByLabelText(/why is another field session needed/i)).toBeNull();
  });







  it('hides retired captures by default and shows them in the retired audit filter', () => {
    mocks.evidenceQuery = {
      data: { items: [imageEvidence()], page: 1, pageSize: 50, totalCount: 1, totalPages: 1, activeCount: 1, retiredCount: 1, latestCreatedAt: '2026-10-08T08:15:00Z', latestRetiredAt: null },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    renderWithRouter(<InspectionEvidencePage />);

    expect(screen.getAllByText('span.png').length).toBeGreaterThan(0);
    expect(screen.queryByText('retired-span.png')).toBeNull();

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Evidence status' }));
    fireEvent.click(screen.getByRole('option', { name: /Deleted \(1\)/ }));
    expect(mocks.queryEvidence).toHaveBeenCalledWith(
      'inspection-1',
      expect.objectContaining({ status: 'RETIRED', page: 1 }),
    );
  });

  it('filters evidence by filename and file type', () => {
    mocks.evidenceQuery = {
      data: { items: [imageEvidence(), { ...imageEvidence(), id: 'evidence-2', fileName: 'inspection.pdf', contentType: 'application/pdf' }], page: 1, pageSize: 50, totalCount: 2, totalPages: 1, activeCount: 2, retiredCount: 0, latestCreatedAt: '2026-10-08T08:15:00Z', latestRetiredAt: null },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    renderWithRouter(<InspectionEvidencePage />);

    fireEvent.change(screen.getByLabelText('Search evidence'), { target: { value: 'inspection' } });
    expect(mocks.queryEvidence).toHaveBeenCalledWith(
      'inspection-1',
      expect.objectContaining({ search: 'inspection', page: 1 }),
    );

    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'File type' }));
    fireEvent.click(screen.getByRole('option', { name: 'Images' }));
    expect(mocks.queryEvidence).toHaveBeenCalledWith(
      'inspection-1',
      expect.objectContaining({ mediaType: 'IMAGE', page: 1 }),
    );
  });

  it('shows the retired original through the retired filter without a quality-decision gate', () => {
    mocks.evidenceQuery = {
      data: { items: [{ ...imageEvidence(), isDeleted: true }], page: 1, pageSize: 50, totalCount: 1, totalPages: 1, activeCount: 0, retiredCount: 1, latestCreatedAt: '2026-10-08T08:15:00Z', latestRetiredAt: '2026-10-17T10:00:00Z' },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    renderWithRouter(<InspectionEvidencePage />);

    expect(screen.queryByText('Deleted')).toBeNull();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Evidence status' }));
    fireEvent.click(screen.getByRole('option', { name: /Deleted \(1\)/ }));

    expect(mocks.queryEvidence).toHaveBeenCalledWith(
      'inspection-1',
      expect.objectContaining({ status: 'RETIRED' }),
    );
    expect(screen.getByText(/original bytes remain available for audit/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Accept evidence set' })).toBeNull();
  });

  it('offers a delete action while the report is editable', async () => {
    mocks.evidenceQuery = { data: { items: [imageEvidence()], page: 1, pageSize: 50, totalCount: 1, totalPages: 1, activeCount: 1, retiredCount: 0, latestCreatedAt: '2026-10-08T08:15:00Z', latestRetiredAt: null }, isLoading: false, error: null, refetch: vi.fn() };
    renderWithRouter(<InspectionEvidencePage />);

    fireEvent.click(screen.getByRole('button', { name: 'Delete evidence' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm delete' }));

    expect(mocks.retire.mutate).toHaveBeenCalledWith('evidence-1');
  });

  it('allows bulk deleting active captures without a UI-only reason', async () => {
    mocks.evidenceQuery = {
      data: { items: [imageEvidence(), { ...imageEvidence(), id: 'evidence-2', fileName: 'span2.png' }], page: 1, pageSize: 50, totalCount: 2, totalPages: 1, activeCount: 2, retiredCount: 0, latestCreatedAt: '2026-10-08T08:15:00Z', latestRetiredAt: null },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    renderWithRouter(<InspectionEvidencePage />);

    fireEvent.click(screen.getByRole('button', { name: /Select all/ }));
    fireEvent.click(screen.getByRole('button', { name: /Delete all/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));

    expect(mocks.bulkRetire.mutateAsync).toHaveBeenCalledWith(['evidence-1', 'evidence-2']);
  });



  it('picker admits exactly the backend allowlist', () => {
    renderWithRouter(<InspectionEvidencePage />);

    expect(document.querySelector('input[type="file"]')?.getAttribute('accept')).toBe(
      'image/png,image/jpeg,image/webp,image/tiff,video/mp4,application/pdf',
    );
  });

  it('uploads each queued file with its own mutation and keeps a failed file retryable', async () => {
    const first = new File(['one'], 'span-a.png', { type: 'image/png' });
    const second = new File(['two'], 'span-b.png', { type: 'image/png' });
    mocks.upload.mutateAsync
      .mockResolvedValueOnce({ id: 'evidence-1' })
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce({ id: 'evidence-2' });
    renderWithRouter(<InspectionEvidencePage />);

    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [first, second] },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));

    await waitFor(() => expect(mocks.upload.mutateAsync).toHaveBeenCalledTimes(2));
    // The failed file stays in the queue with its error while the success leaves.
    expect(await screen.findByText(/network down/)).toBeTruthy();
    expect(screen.queryByText('span-a.png')).toBeNull();
    expect(screen.getByText('span-b.png')).toBeTruthy();

    // Retry uploads the remaining file with a third mutation and clears the queue.
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));
    await waitFor(() => expect(mocks.upload.mutateAsync).toHaveBeenCalledTimes(3));
    expect(screen.queryByText('span-b.png')).toBeNull();
  });

  it('does not offer the MF2 additional-session action from Evidence', () => {
    renderWithRouter(<InspectionEvidencePage />);

    expect(screen.queryByRole('button', { name: 'Additional session needed' })).toBeNull();
  });

  it('allows uploading evidence when a completed field session exists even if workflow status is READY_FOR_FLIGHT', () => {
    mocks.workflowQuery = { data: { status: 'READY_FOR_FLIGHT' }, isLoading: false, error: null, refetch: vi.fn() };
    renderWithRouter(<InspectionEvidencePage />);

    expect(screen.getByRole('button', { name: 'Choose files' })).toBeTruthy();
  });

  it('renders the stored evidence register without non-persisted checksum/source fields', () => {
    mocks.evidenceQuery = {
      data: { items: [imageEvidence()], page: 1, pageSize: 50, totalCount: 1, totalPages: 1, activeCount: 1, retiredCount: 0, latestCreatedAt: '2026-10-08T08:15:00Z', latestRetiredAt: null },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    renderWithRouter(<InspectionEvidencePage />);

    expect(screen.getByText('Evidence register')).toBeTruthy();
    expect(screen.getByText('1–1 of 1')).toBeTruthy();
    expect(screen.getAllByText('span.png').length).toBeGreaterThan(0);
    expect(screen.queryByText(/abcdef1234567890/)).toBeNull();
    expect(screen.queryByText(/WEB_UPLOAD/)).toBeNull();
    const primary = '/api/v1/inspections/inspection-1/evidence/evidence-1/content';
    expect(document.querySelector(`img[data-src="${primary}"]`)).toBeNull();
    expect(screen.getByAltText('span.png').getAttribute('data-src')).toBe(`${primary}?variant=thumb`);
    fireEvent.click(screen.getByRole('button', { name: /Zoom in span.png/ }));
    expect(screen.getByRole('dialog').querySelector('img')?.getAttribute('data-src')).toBe(primary);
  });

  it('reports an empty evidence register rather than a blank panel', () => {
    renderWithRouter(<InspectionEvidencePage />);

    expect(screen.getByText(/no evidence recorded/i)).toBeTruthy();
    expect(screen.queryByText(/Upload captures above/i)).toBeNull();
  });

  it('shows concise video tools when an active video is selected', () => {
    mocks.evidenceQuery = {
      data: {
        items: [
          {
            id: 'video-1',
            fileName: 'flight.mp4',
            contentType: 'video/mp4',
            sizeBytes: 1024,
            captureTime: '2026-10-08T08:15:00Z',
            isDeleted: false,
          },
        ],
        page: 1,
        pageSize: 50,
        totalCount: 1,
        totalPages: 1,
        activeCount: 1,
        retiredCount: 0,
        latestCreatedAt: '2026-10-08T08:15:00Z',
        latestRetiredAt: null,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    renderWithRouter(<InspectionEvidencePage />);

    expect(screen.getByText('Video tools')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '-1s' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '-0.1s' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '+0.1s' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '+1s' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Capture frame' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Scan video for defects/i })).toBeNull();

    // Fine-stepping updates the video timecode readout cleanly.
    fireEvent.click(screen.getByRole('button', { name: '+1s' }));
    expect(screen.getByText('00:01.0')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '-0.1s' }));
    expect(screen.getByText('00:00.9')).toBeTruthy();
  });

  it('rejects oversized >2 GB video files and renders FAILED retry / resumable chunked uploads', async () => {
    const { inspectionApi } = await import('../api/inspectionApi');
    const beginSpy = vi.spyOn(inspectionApi, 'beginEvidenceUpload').mockResolvedValue({
      sessionId: 'sess-1',
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      fileName: 'long-flight.mp4',
      contentType: 'video/mp4',
      declaredSizeBytes: 12,
      chunkSizeBytes: 5,
      totalParts: 3,
      uploadedPartNumbers: [],
      status: 'OPEN',
      evidenceId: null,
      errorMessage: null,
      expiresAt: '2026-11-16T00:00:00Z',
      createdAt: '2026-11-15T00:00:00Z',
      completedAt: null,
    });
    const partSpy = vi
      .spyOn(inspectionApi, 'uploadEvidencePart')
      .mockRejectedValueOnce(new Error('transient timeout'))
      .mockImplementation(async (_inspId, _sessId, partNo) => ({
        sessionId: 'sess-1',
        inspectionId: 'inspection-1',
        fieldSessionId: 'session-1',
        fileName: 'long-flight.mp4',
        contentType: 'video/mp4',
        declaredSizeBytes: 12,
        chunkSizeBytes: 5,
        totalParts: 3,
        uploadedPartNumbers: Array.from({ length: partNo }, (_, i) => i + 1),
        status: 'OPEN',
        evidenceId: null,
        errorMessage: null,
        expiresAt: '2026-11-16T00:00:00Z',
        createdAt: '2026-11-15T00:00:00Z',
        completedAt: null,
      }));
    const completeSpy = vi.spyOn(inspectionApi, 'completeEvidenceUpload').mockResolvedValue({
      sessionId: 'sess-1',
      inspectionId: 'inspection-1',
      fieldSessionId: 'session-1',
      fileName: 'long-flight.mp4',
      contentType: 'video/mp4',
      declaredSizeBytes: 12,
      chunkSizeBytes: 5,
      totalParts: 3,
      uploadedPartNumbers: [1, 2, 3],
      status: 'PROCESSING',
      evidenceId: 'ev-video-1',
      errorMessage: null,
      expiresAt: '2026-11-16T00:00:00Z',
      createdAt: '2026-11-15T00:00:00Z',
      completedAt: null,
    });

    mocks.evidenceQuery = {
      data: {
        items: [
          {
            id: 'video-failed',
            fileName: 'failed.mp4',
            contentType: 'video/mp4',
            sizeBytes: 1024,
            processingStatus: 'FAILED',
            processingError: 'FFmpeg timed out',
            captureTime: '2026-10-08T08:15:00Z',
            isDeleted: false,
          },
        ],
        page: 1,
        pageSize: 50,
        totalCount: 1,
        totalPages: 1,
        activeCount: 1,
        retiredCount: 0,
        latestCreatedAt: '2026-10-08T08:15:00Z',
        latestRetiredAt: null,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    window.sessionStorage.clear();
    renderWithRouter(<InspectionEvidencePage />);

    // Failed video disables tools and exposes retry processing.
    expect(screen.getByText('FFmpeg timed out')).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Capture frame' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Retry processing' }));
    expect(mocks.retryProcessing.mutate).toHaveBeenCalledWith('video-failed');

    // Oversized > 2 GB file is rejected client-side.
    const hugeFile = { name: 'huge.mp4', type: 'video/mp4', size: 2 * 1024 * 1024 * 1024 + 1 } as File;
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [hugeFile] },
    });
    expect(await screen.findByText(/Video uploads cannot exceed 2 GB/)).toBeTruthy();

    // Valid MP4 uses resumable chunk upload with transient chunk retry.
    const validVideo = new File(['0123456789AB'], 'long-flight.mp4', { type: 'video/mp4' });
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [validVideo] },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));

    await waitFor(() => expect(completeSpy).toHaveBeenCalledWith('inspection-1', 'sess-1'));
    expect(beginSpy).toHaveBeenCalledTimes(1);
    expect(partSpy).toHaveBeenCalledTimes(4); // 1 failed + 3 succeeded
  });

  it('keeps manual video Capture frame and Watch in video traceback without AI video scan', async () => {
    mocks.evidenceQuery = {
      data: {
        items: [
          {
            id: 'video-1',
            fileName: 'commercial_tower_orbit_mission.mp4',
            contentType: 'video/mp4',
            sizeBytes: 4096,
            captureTime: '2026-10-08T08:15:00Z',
            isDeleted: false,
          },
          {
            id: 'frame-child',
            fileName: 'orbit_frame_08s.jpg',
            contentType: 'image/jpeg',
            sizeBytes: 1024,
            captureTime: '2026-10-08T08:16:00Z',
            sourceVideoEvidenceId: 'video-1',
            sourceTimestampSeconds: 8,
            isDeleted: false,
          },
        ],
        page: 1,
        pageSize: 50,
        totalCount: 2,
        totalPages: 1,
        activeCount: 2,
        retiredCount: 0,
        latestCreatedAt: '2026-10-08T08:16:00Z',
        latestRetiredAt: null,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderWithRouter(<InspectionEvidencePage />);

    expect(screen.getByRole('button', { name: 'Capture frame' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Scan video for defects/i })).toBeNull();

    // Selecting the extracted child frame displays the clickable video traceback action
    fireEvent.click(screen.getByText('orbit_frame_08s.jpg'));
    expect(await screen.findByRole('button', { name: /Watch in video @ 00:08/i }, { timeout: 3000 })).toBeTruthy();
  });

  it('keeps the source video selected after capturing a frame so timeline tracking can continue', async () => {
    const { inspectionApi } = await import('../api/inspectionApi');
    const updateLocSpy = vi
      .spyOn(inspectionApi, 'updateEvidenceLocation')
      .mockResolvedValue({} as never);

    const videoItem = {
      id: 'video-1',
      fileName: 'commercial_tower_orbit_mission.mp4',
      contentType: 'video/mp4',
      sizeBytes: 4096,
      captureTime: '2026-10-08T08:15:00Z',
      isDeleted: false,
    };
    const savedFrame = {
      id: 'frame-12s',
      fileName: 'video_crop_00m12s_1234.jpg',
      contentType: 'image/jpeg',
      sizeBytes: 1024,
      captureTime: '2026-10-08T08:16:00Z',
      sourceVideoEvidenceId: 'video-1',
      sourceTimestampSeconds: 12,
      isDeleted: false,
    };

    mocks.upload.mutateAsync.mockResolvedValue(savedFrame);
    const refetchMock = vi.fn().mockImplementation(async () => {
      // Simulate newest-first ordering where the newly captured frame lands at index 0.
      mocks.evidenceQuery.data.items = [savedFrame, videoItem];
      mocks.evidenceQuery.data.totalCount = 2;
      mocks.evidenceQuery.data.activeCount = 2;
    });

    mocks.evidenceQuery = {
      data: {
        items: [videoItem],
        page: 1,
        pageSize: 50,
        totalCount: 1,
        totalPages: 1,
        activeCount: 1,
        retiredCount: 0,
        latestCreatedAt: '2026-10-08T08:15:00Z',
        latestRetiredAt: null,
      },
      isLoading: false,
      error: null,
      refetch: refetchMock,
    };

    const OriginalImage = globalThis.Image;
    class MockImage {
      naturalWidth = 640;
      naturalHeight = 360;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('Image', MockImage);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,ZmFrZQ==');
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
      cb(new Blob(['jpeg'], { type: 'image/jpeg' }));
    });

    try {
      const view = renderWithRouter(<InspectionEvidencePage />);
      const videoEl = view.container.querySelector('video') as HTMLVideoElement;
      expect(videoEl).toBeTruthy();

      Object.defineProperty(videoEl, 'readyState', { value: 2, configurable: true });
      Object.defineProperty(videoEl, 'videoWidth', { value: 640, configurable: true });
      Object.defineProperty(videoEl, 'videoHeight', { value: 360, configurable: true });
      Object.defineProperty(videoEl, 'currentTime', { value: 12, writable: true, configurable: true });
      videoEl.pause = vi.fn();

      fireEvent.click(screen.getByRole('button', { name: 'Capture frame' }));
      const saveBtn = await screen.findByRole('button', { name: /Save cropped image to Evidence/i });
      expect(screen.getByText('Crop preview')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Center 50%' })).toBeTruthy();
      expect((screen.getByLabelText('Evidence file name') as HTMLInputElement).value).toBe(
        'video_crop_00m12s.jpg',
      );
      fireEvent.click(saveBtn);

      await waitFor(() => expect(refetchMock).toHaveBeenCalledTimes(1));
      view.rerender(<InspectionEvidencePage />);

      // Viewer must stay on the video with timeline intact instead of switching to the new frame.
      expect(view.container.querySelector('video[aria-label="commercial_tower_orbit_mission.mp4"]')).toBeTruthy();
      expect(screen.getByText('Video tools')).toBeTruthy();
      expect(screen.getByText(/Saved captured frame video_crop_00m12s_1234\.jpg \(00:12\)\./)).toBeTruthy();
      expect(screen.queryByRole('button', { name: /Watch in video/i })).toBeNull();
      expect(updateLocSpy).toHaveBeenCalled();
    } finally {
      vi.stubGlobal('Image', OriginalImage);
      vi.restoreAllMocks();
    }
  });

  it('warns when selected captures cite active findings and removes them before deleting if accepted', async () => {
    const { inspectionApi } = await import('../api/inspectionApi');
    const deleteFindingSpy = vi
      .spyOn(inspectionApi, 'deleteFinding')
      .mockResolvedValue(undefined as never);

    mocks.evidenceQuery = {
      data: {
        items: [
          imageEvidence(),
          { ...imageEvidence(), id: 'evidence-2', fileName: 'abscission_frame.jpg' },
        ],
        page: 1,
        pageSize: 50,
        totalCount: 2,
        totalPages: 1,
        activeCount: 2,
        retiredCount: 0,
        latestCreatedAt: '2026-10-08T08:15:00Z',
        latestRetiredAt: null,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.findingsQuery = {
      data: [
        {
          id: 'finding-1',
          inspectionId: 'inspection-1',
          evidenceId: 'evidence-2',
          status: 'CONFIRMED',
          findingCode: 'FND-001',
          defectLabel: 'abscission',
          severity: 'MEDIUM',
          technicalNotes: '',
          boundingBox: null,
          modelName: 'yolo11',
          confidence: 0.9,
          isDeleted: false,
        },
        {
          id: 'finding-2',
          inspectionId: 'inspection-1',
          evidenceId: 'evidence-1',
          status: 'AI_CANDIDATE',
          findingCode: 'FND-002',
          defectLabel: 'crack',
          severity: 'HIGH',
          technicalNotes: '',
          boundingBox: null,
          modelName: 'yolo11',
          confidence: 0.85,
          isDeleted: false,
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    mocks.bulkRetire.mutateAsync.mockResolvedValue([]);

    try {
      renderWithRouter(<InspectionEvidencePage />);

      // Select both items via batch select-all and open confirmation dialog.
      fireEvent.click(screen.getByRole('button', { name: /Select all/ }));
      fireEvent.click(screen.getByRole('button', { name: /Delete all \(2\)/i }));

      expect(await screen.findByText('Confirm Deletion with Linked Findings')).toBeTruthy();
      expect(screen.getByText(/2 active finding\(s\) cite the selected capture\(s\)\./)).toBeTruthy();
      expect(screen.getByText('FND-001')).toBeTruthy();
      expect(screen.getByText(/abscission \(MEDIUM\) — abscission_frame\.jpg/)).toBeTruthy();
      expect(screen.getByText('FND-002')).toBeTruthy();
      expect(screen.getByText(/crack \(HIGH\) — span\.png/)).toBeTruthy();

      // Cancelling leaves findings and captures untouched.
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(deleteFindingSpy).not.toHaveBeenCalled();
      expect(mocks.bulkRetire.mutateAsync).not.toHaveBeenCalled();

      // Re-open and accept warning: deletes linked findings first, then retires captures.
      fireEvent.click(screen.getByRole('button', { name: /Delete all \(2\)/i }));
      fireEvent.click(await screen.findByRole('button', { name: 'Delete findings & captures' }));

      await waitFor(() => expect(mocks.bulkRetire.mutateAsync).toHaveBeenCalledWith(['evidence-1', 'evidence-2']));
      expect(deleteFindingSpy).toHaveBeenNthCalledWith(1, 'inspection-1', 'finding-1');
      expect(deleteFindingSpy).toHaveBeenNthCalledWith(2, 'inspection-1', 'finding-2');
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('notifies about duplicate filenames, predicts (1) (2) suffixes, and uploads without blocking', async () => {
    mocks.evidenceQuery = {
      data: {
        items: [{ ...imageEvidence(), isDeleted: true }],
        page: 1,
        pageSize: 50,
        totalCount: 0,
        totalPages: 1,
        activeCount: 0,
        retiredCount: 1,
        latestCreatedAt: '2026-10-08T08:15:00Z',
        latestRetiredAt: '2026-10-17T10:00:00Z',
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    const first = new File(['one'], 'span.png', { type: 'image/png' });
    const second = new File(['two'], 'span.png', { type: 'image/png' });
    mocks.upload.mutateAsync
      .mockResolvedValueOnce({ id: 'evidence-2', fileName: 'span (1).png' })
      .mockResolvedValueOnce({ id: 'evidence-3', fileName: 'span (2).png' });

    renderWithRouter(<InspectionEvidencePage />);

    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [first, second] },
    });

    // Duplicate filename prediction renders cleanly inline without an extra banner, and Upload stays enabled.
    expect(screen.queryByText(/Duplicate filename detected/i)).toBeNull();
    expect(screen.getAllByText(/span \(1\)\.png/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/span \(2\)\.png/).length).toBeGreaterThan(0);
    const uploadButton = screen.getByRole('button', { name: /^Upload$/i }) as HTMLButtonElement;
    expect(uploadButton.disabled).toBe(false);

    fireEvent.click(uploadButton);

    await waitFor(() => expect(mocks.upload.mutateAsync).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(/Duplicate filename notice/i)).toBeNull();
  });

  it('displays a clickable View on map action instead of raw GPS coordinates and opens the map dialog', async () => {
    mocks.evidenceQuery = {
      data: {
        items: [
          {
            ...imageEvidence(),
            fileName: 'photo-01-defect-north-crown-spalling.jpg',
            contentType: 'image/jpeg',
            latitude: 10.875333,
            longitude: 106.800525,
          },
        ],
        page: 1,
        pageSize: 50,
        totalCount: 1,
        totalPages: 1,
        activeCount: 1,
        retiredCount: 0,
        latestCreatedAt: '2026-10-08T08:15:00Z',
        latestRetiredAt: null,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderWithRouter(<InspectionEvidencePage />);

    // Raw GPS text must not be rendered inline on the cards.
    expect(screen.queryByText(/10\.875333/)).toBeNull();
    const viewOnMapButtons = screen.getAllByRole('button', { name: /View on map/i });
    expect(viewOnMapButtons).toHaveLength(1);

    fireEvent.click(viewOnMapButtons[0]!);

    expect(await screen.findByText('Capture location on map')).toBeTruthy();
    expect(screen.getByText(/10\.875333° N, 106\.800525° E/)).toBeTruthy();
    const mapSurface = screen.getByTitle(
      'Map location for photo-01-defect-north-crown-spalling.jpg',
    );
    expect(
      screen.getByRole('button', { name: 'Capture pin photo-01-defect-north-crown-spalling.jpg' }),
    ).toBeTruthy();
    const initialTile = mapSurface.querySelector('img') as HTMLImageElement;
    expect(initialTile.src).toContain('lyrs=s');

    fireEvent.click(screen.getByRole('button', { name: 'Street map' }));
    const streetTile = mapSurface.querySelector('img') as HTMLImageElement;
    expect(streetTile.src).toContain('lyrs=m');
    expect(streetTile.src).toContain('apistyle=s.t:2%7Cs.e:a%7Cp.v:off');

    const externalLink = screen.getByRole('link', { name: /Open in Google Maps/i }) as HTMLAnchorElement;
    expect(externalLink.href).toContain('https://www.google.com/maps?q=10.875333,106.800525');
  });

  it('groups category captures into master-detail item buckets and uploads directly to the active bucket', async () => {
    mocks.inspectionData.itemEvidenceProgress = [
      { itemLabel: 'Curtain Wall', minPhotos: 4, minVideos: 1, uploadedPhotos: 1, uploadedVideos: 0, met: false },
    ];
    const file = new File(['abc'], 'east-facade.png', { type: 'image/png' });
    mocks.upload.mutateAsync.mockResolvedValueOnce({
      id: 'ev-cat-2',
      fileName: 'east-facade.png',
      contentType: 'image/png',
      inspectionItem: 'Curtain Wall',
    });
    mocks.evidenceQuery = {
      data: {
        items: [
          { ...imageEvidence(), id: 'ev-uncat', fileName: 'overview.png', inspectionItem: null },
          { ...imageEvidence(), id: 'ev-cat-1', fileName: 'east-facade.png', inspectionItem: 'Curtain Wall' },
        ],
        page: 1,
        pageSize: 50,
        totalCount: 2,
        totalPages: 1,
        activeCount: 2,
        retiredCount: 0,
        latestCreatedAt: '2026-10-08T08:15:00Z',
        latestRetiredAt: null,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    const { container } = renderWithRouter(<InspectionEvidencePage />);

    const curtainBucketBtn = screen.getByRole('button', { name: /Curtain Wall/i });
    expect(curtainBucketBtn.textContent).toContain('Photos 1/4 · Video 0/1');
    const othersBucketBtn = screen.getByRole('button', { name: /Others \/ General Site Context/i });
    expect(
      curtainBucketBtn.compareDocumentPosition(othersBucketBtn) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(curtainBucketBtn.textContent).toContain('1');
    expect(curtainBucketBtn.textContent).not.toContain('saved');
    expect(othersBucketBtn.textContent).toContain('1');
    expect(othersBucketBtn.textContent).not.toContain('saved');
    expect(screen.getByText('1/1 items covered')).toBeTruthy();

    // Curtain Wall is auto-focused with east-facade.png visible inside its stage; clicking Others switches captures.
    expect(curtainBucketBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByText('east-facade.png').length).toBeGreaterThan(0);

    fireEvent.click(othersBucketBtn);
    expect(othersBucketBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByText('overview.png').length).toBeGreaterThan(0);

    // Switch back to Curtain Wall and stage/upload directly into that bucket without a category dropdown.
    fireEvent.click(curtainBucketBtn);
    expect(screen.queryByRole('combobox', { name: 'Upload category' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Inspection items' })).toBeNull();

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [file] } });
    expect(curtainBucketBtn.textContent).toContain('1 staged');

    fireEvent.click(screen.getByRole('button', { name: 'Upload' }));

    await waitFor(() =>
      expect(mocks.upload.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          file,
          inspectionItem: 'Curtain Wall',
        }),
      ),
    );
  });

  it('renders 6 item bucket cards for 5 inspection items and supports dropping files onto a target card', async () => {
    const gutterFile = new File(['gutter-bytes'], 'gutter-joint.jpg', { type: 'image/jpeg' });
    mocks.inspectionData = {
      id: 'inspection-1',
      inspectionItems: [
        'Metal Roofing',
        'Rainwater Gutters',
        'Steel Trusses',
        'Solar PV Arrays',
        'Utility Chimneys',
      ],
    };
    mocks.upload.mutateAsync.mockResolvedValueOnce({
      id: 'ev-gutter-1',
      fileName: 'gutter-joint.jpg',
      contentType: 'image/jpeg',
      inspectionItem: 'Rainwater Gutters',
    });

    renderWithRouter(<InspectionEvidencePage />);

    expect(screen.getByText('0/5 items covered')).toBeTruthy();
    expect(screen.getByText('No evidence recorded')).toBeTruthy();
    expect(screen.getByRole('button', { name: /01.*Metal Roofing/i })).toBeTruthy();
    const guttersCard = screen.getByRole('button', { name: /02.*Rainwater Gutters/i });
    expect(screen.getByRole('button', { name: /03.*Steel Trusses/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /04.*Solar PV Arrays/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /05.*Utility Chimneys/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Others \/ General Site Context/i })).toBeTruthy();

    fireEvent.drop(guttersCard, {
      dataTransfer: { files: [gutterFile] },
    });

    expect(guttersCard.getAttribute('aria-pressed')).toBe('true');
    expect(guttersCard.textContent).toContain('1 staged');
    expect(screen.getAllByText('1 staged').length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole('button', { name: 'Upload' }));

    await waitFor(() =>
      expect(mocks.upload.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          file: gutterFile,
          inspectionItem: 'Rainwater Gutters',
        }),
      ),
    );
  });

  it('supports All captures, clean thumbnail filmstrip stepping, and multi-page footer pagination', () => {
    mocks.inspectionData = {
      id: 'inspection-1',
      inspectionItems: ['Metal Roofing', 'Rainwater Gutters', 'Solar PV Arrays'],
    };
    const items = [
      { ...imageEvidence(), id: 'ev-r1', fileName: 'roof-01.jpg', inspectionItem: 'Metal Roofing' },
      ...Array.from({ length: 8 }, (_, idx) => ({
        ...imageEvidence(),
        id: `ev-g-${idx + 1}`,
        fileName: `gutter-0${idx + 1}.jpg`,
        inspectionItem: 'Rainwater Gutters',
      })),
      ...Array.from({ length: 3 }, (_, idx) => ({
        ...imageEvidence(),
        id: `ev-s-${idx + 1}`,
        fileName: `solar-0${idx + 1}.jpg`,
        inspectionItem: 'Solar PV Arrays',
      })),
    ];
    mocks.evidenceQuery = {
      data: {
        items,
        page: 1,
        pageSize: 200,
        totalCount: 12,
        totalPages: 1,
        activeCount: 12,
        retiredCount: 0,
        latestCreatedAt: '2026-10-08T08:15:00Z',
        latestRetiredAt: null,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderWithRouter(<InspectionEvidencePage />);

    // Open bucket 02 (8 captures): filmstrip shows 1 / 8 without #1 overlays or redundant single-page footer.
    const guttersCard = screen.getByRole('button', { name: /02.*Rainwater Gutters/i });
    fireEvent.click(guttersCard);
    expect(screen.getByRole('button', { name: 'Select all' })).toBeTruthy();
    expect(screen.getByText('1 / 8')).toBeTruthy();
    expect(screen.queryByText('#1')).toBeNull();
    expect(screen.queryByText('1–8 of 8')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next page' })).toBeNull();

    // Clicking Select all enters focused batch mode (hides redundant single-item Move and Choose files).
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }));
    expect(screen.getByRole('button', { name: 'Deselect all' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Assign category' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Delete all \(8\)/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Move to category' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Choose files' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Deselect all' }));

    fireEvent.click(screen.getByRole('button', { name: 'Next capture' }));
    expect(screen.getByText('2 / 8')).toBeTruthy();
    expect(screen.getAllByText('gutter-02.jpg').length).toBeGreaterThan(0);

    // Switch to All captures: keeps the active capture focused (3 / 12) and renders scoped pagination 1–8 of 12 -> 9–12 of 12.
    const viewAllBtn = screen.getByRole('button', { name: /All captures/i });
    fireEvent.click(viewAllBtn);
    expect(viewAllBtn.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('3 / 12')).toBeTruthy();
    expect(screen.getByText('1–8 of 12')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'solar-01.jpg' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('9–12 of 12')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'solar-01.jpg' })).toBeTruthy();

    // Switching back to Bucket 01 (single capture) hides both filmstrip and footer pagination.
    fireEvent.click(screen.getByRole('button', { name: /01.*Metal Roofing/i }));
    expect(screen.queryByText('1–1 of 1')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next capture' })).toBeNull();
  });

  it('renders compact per-item quota labels hiding zero quotas and blocks Continue until allRequirementsMet is true', () => {
    mocks.inspectionData = {
      id: 'inspection-1',
      inspectionItems: [
        'Bridge Abutments & Piers',
        'Bridge Expansion Joints & Bearings',
        'Stay Cables & Hanger Assemblies',
        'Bridge Deck Surface & Safety Railings',
      ],
      allRequirementsMet: false,
      itemEvidenceProgress: [
        {
          itemLabel: 'Bridge Abutments & Piers',
          minPhotos: 4,
          minVideos: 1,
          uploadedPhotos: 1,
          uploadedVideos: 0,
          met: false,
        },
        {
          itemLabel: 'Bridge Expansion Joints & Bearings',
          minPhotos: 1,
          minVideos: 0,
          uploadedPhotos: 0,
          uploadedVideos: 0,
          met: false,
        },
        {
          itemLabel: 'Stay Cables & Hanger Assemblies',
          minPhotos: 0,
          minVideos: 2,
          uploadedPhotos: 0,
          uploadedVideos: 0,
          met: false,
        },
        {
          itemLabel: 'Bridge Deck Surface & Safety Railings',
          minPhotos: 0,
          minVideos: 0,
          uploadedPhotos: 0,
          uploadedVideos: 0,
          met: true,
        },
      ],
    } as typeof mocks.inspectionData & { allRequirementsMet?: boolean };
    mocks.evidenceQuery = {
      data: {
        items: [
          {
            ...imageEvidence(),
            id: 'ev-1',
            fileName: 'abutment-01.jpg',
            inspectionItem: 'Bridge Abutments & Piers',
          },
        ],
        page: 1,
        pageSize: 50,
        totalCount: 1,
        totalPages: 1,
        activeCount: 1,
        retiredCount: 0,
        latestCreatedAt: '2026-10-08T08:15:00Z',
        latestRetiredAt: null,
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    const { unmount } = renderWithRouter(<InspectionEvidencePage />);

    expect(screen.queryByText('Upload the missing evidence for these inspection items.')).toBeNull();
    expect(screen.getByRole('button', { name: /Bridge Abutments & Piers/i }).textContent).toContain('Photos 1/4 · Video 0/1');
    const jointsBtn = screen.getByRole('button', { name: /Bridge Expansion Joints & Bearings/i });
    expect(jointsBtn.textContent).toContain('Photos 0/1');
    expect(jointsBtn.textContent).not.toContain('Video 0/0');
    const cablesBtn = screen.getByRole('button', { name: /Stay Cables & Hanger Assemblies/i });
    expect(cablesBtn.textContent).toContain('Video 0/2');
    expect(cablesBtn.textContent).not.toContain('Photos 0/0');
    const deckBtn = screen.getByRole('button', { name: /Bridge Deck Surface & Safety Railings/i });
    expect(deckBtn.textContent).not.toContain('0/0');
    const blockedButton = screen.getByRole('button', { name: 'Continue to Defect Findings' }) as HTMLButtonElement;
    expect(blockedButton.disabled).toBe(true);
    expect(
      screen.getByText('3 inspection items are missing required evidence (4 photos, 3 videos remaining).'),
    ).toBeTruthy();
    unmount();

    mocks.inspectionData = {
      id: 'inspection-1',
      inspectionItems: ['Bridge Abutments & Piers'],
      allRequirementsMet: true,
      itemEvidenceProgress: [
        {
          itemLabel: 'Bridge Abutments & Piers',
          minPhotos: 4,
          minVideos: 1,
          uploadedPhotos: 4,
          uploadedVideos: 1,
          met: true,
        },
      ],
    } as typeof mocks.inspectionData & { allRequirementsMet?: boolean };

    renderWithRouter(<InspectionEvidencePage />);

    const continueLink = screen.getByRole('link', { name: 'Continue to Defect Findings' });
    expect(continueLink.getAttribute('href')).toContain('findings');
  });
});
