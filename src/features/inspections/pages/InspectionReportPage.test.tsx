import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithRouter } from '@/test/renderWithRouter';
import type { ItemEvidenceProgress } from '../api/inspectionApi';
import { useAuthStore } from '@/features/auth/store/authStore';
import { useToastStore } from '@/shared/ui/Toast';

const mocks = vi.hoisted(() => ({
  versionsQuery: {
    data: [] as unknown[] | undefined,
    isLoading: false,
    error: null as Error | null,
    refetch: vi.fn(),
  },
  workflowQuery: {
    data: {
      status: 'FIELD_COMPLETED' as string,
      findingsConfirmedAt: null as string | null,
    },
    isLoading: false,
    error: null as Error | null,
  },
  findingsQuery: {
    data: [] as unknown[],
    isLoading: false,
    error: null as Error | null,
  },
  evidenceQuery: {
    data: [] as unknown[],
    isLoading: false,
    error: null as Error | null,
  },
  inspectionQuery: {
    data: undefined as
      | {
          inspectionType?: 'INITIAL' | 'RE_INSPECTION';
          allRequirementsMet?: boolean;
          itemEvidenceProgress?: ItemEvidenceProgress[];
        }
      | undefined,
  },
  createDraft: {
    mutate: vi.fn(),
    isPending: false,
    isSuccess: false,
    isError: false,
    error: null as Error | null,
  },
  authorManualDraft: {
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    error: null as Error | null,
  },
  verifyVersion: {
    mutate: vi.fn(),
    mutateAsync: vi.fn().mockResolvedValue(undefined),
    isPending: false,
    isError: false,
    error: null as Error | null,
  },
  submitVersion: {
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    error: null as Error | null,
  },
  withdrawVersion: {
    mutate: vi.fn(),
    isPending: false,
    isError: false,
    error: null as Error | null,
  },
}));

vi.mock('../hooks/useInspections', () => ({
  useInspectionWorkflowState: () => mocks.workflowQuery,
  useReportVersions: () => mocks.versionsQuery,
  useInspectionFindings: () => mocks.findingsQuery,
  useInspectionEvidence: () => mocks.evidenceQuery,
  useGenerateReportDraft: () => mocks.createDraft,
  useAuthorManualDraft: () => mocks.authorManualDraft,
  useVerifyReportVersion: () => mocks.verifyVersion,
  useSubmitReportVersion: () => mocks.submitVersion,
  useWithdrawReportVersion: () => mocks.withdrawVersion,
  useInspection: () => mocks.inspectionQuery,
  useFieldSessions: () => ({ data: [] }),
  useReinspectionVerifications: () => ({ data: [], isLoading: false, error: null }),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useParams: () => ({ inspectionId: 'inspection-1' }),
  };
});

import InspectionReportPage from './InspectionReportPage';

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

describe('InspectionReportPage', () => {
  beforeEach(() => {
    cleanup();
    signInAs('INSPECTOR');
    mocks.versionsQuery = { data: [], isLoading: false, error: null, refetch: vi.fn() };
    mocks.workflowQuery = {
      data: { status: 'FIELD_COMPLETED', findingsConfirmedAt: null },
      isLoading: false,
      error: null,
    };
    mocks.findingsQuery = { data: [], isLoading: false, error: null };
    mocks.evidenceQuery = { data: [], isLoading: false, error: null };
    mocks.inspectionQuery.data = undefined;
    mocks.createDraft.mutate.mockReset();
    mocks.createDraft.isPending = false;
    mocks.createDraft.isSuccess = false;
    mocks.authorManualDraft.mutate.mockReset();
    mocks.verifyVersion.mutate.mockReset();
    mocks.submitVersion.mutate.mockReset();
    mocks.withdrawVersion.mutate.mockReset();
    useToastStore.getState().hideToast();
  });

  afterEach(() => {
    cleanup();
    useAuthStore.getState().clearSession();
  });

  it('keeps draft submission blocked until findings have been confirmed', () => {
    renderWithRouter(<InspectionReportPage />);

    expect(mocks.createDraft.mutate).not.toHaveBeenCalled();
    expect(screen.queryByText(/Accept the evidence set/)).toBeNull();
  });

  it('keeps report draft submission disabled until findings have been confirmed', () => {
    renderWithRouter(<InspectionReportPage />);

    expect(mocks.createDraft.mutate).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Go to Findings' })).toBeTruthy();
  });

  it('shows submit button once findings are confirmed and submits on confirmation', () => {
    mocks.workflowQuery = {
      data: {
        status: 'FIELD_COMPLETED',
        findingsConfirmedAt: '2026-10-14T12:00:00Z',
      },
      isLoading: false,
      error: null,
    };
    renderWithRouter(<InspectionReportPage />);

    const submitBtn = screen.getByRole('button', { name: 'Submit for review' });
    expect(submitBtn).toBeTruthy();

    fireEvent.click(submitBtn);
    expect(
      screen.getByText(
        /By submitting, I confirm I reviewed both reports and take responsibility for their contents\. Reports and source records are locked during Manager review\./,
      ),
    ).toBeTruthy();
    expect(screen.queryByText('Audit & Review Notice')).toBeNull();
    const confirmBtn = screen.getByRole('button', { name: 'Confirm and Submit' });
    fireEvent.click(confirmBtn);

    expect(mocks.createDraft.mutate).toHaveBeenCalledOnce();
  });

  it('shows truthful pending copy without simulated drafting stages or percentages', () => {
    mocks.createDraft.isPending = true;
    renderWithRouter(<InspectionReportPage />);

    expect(screen.getByText('Preparing report')).toBeTruthy();
    expect(screen.queryByText(/Progress stages are not available/)).toBeNull();
    expect(screen.queryByText(/Data Collection|% estimated|Typical time/)).toBeNull();
  });

  it('animates the draft wait state without implying a stage or an estimate', () => {
    mocks.createDraft.isPending = true;
    renderWithRouter(<InspectionReportPage />);

    const figures = screen.getAllByRole('img', { name: 'Compiling report in progress' });
    expect(figures.length).toBeGreaterThan(0);
    for (const figure of figures) {
      expect(figure.getAttribute('src')).toContain('/images/ai-motion/');
    }

    const waitState = screen.getByText('Preparing report').closest('.MuiCard-root');
    expect(waitState?.textContent ?? '').not.toMatch(/\d+\s*%|%|\b\d+\s*(s|sec|seconds|min|minutes)\b/i);
  });

  it('keeps the draft motion still until generation is requested', () => {
    renderWithRouter(<InspectionReportPage />);

    expect(screen.queryByRole('img', { name: 'Compiling report in progress' })).toBeNull();
  });

  it('shows the empty report state until a version exists', () => {
    renderWithRouter(<InspectionReportPage />);

    expect(screen.getByText('Report not ready')).toBeTruthy();
  });

  it('renders report details and allows resubmitting when a version was returned', () => {
    mocks.workflowQuery = {
      data: {
        status: 'FIELD_COMPLETED',
        findingsConfirmedAt: '2026-10-14T11:00:00Z',
      },
      isLoading: false,
      error: null,
    };
    mocks.versionsQuery = {
      data: [
        {
          id: 'version-1',
          inspectionReportId: 'inspection-1',
          versionNo: 1,
          status: 'RETURNED',
          authorUserId: 'inspector-1',
          createdAt: '2026-10-14T12:00:00Z',
          returnReason: 'Clarify findings',
          summary: 'Main span inspected.',
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
    renderWithRouter(<InspectionReportPage />);

    expect(screen.getByText('Report details')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open report editor' })).toBeTruthy();
    expect(screen.getAllByText(/Clarify findings/).length).toBeGreaterThan(0);

    // In-place submit action opens ConfirmDialog
    fireEvent.click(screen.getByRole('button', { name: 'Submit for review' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and Submit' }));
    expect(mocks.submitVersion.mutate).toHaveBeenCalledWith('version-1', expect.anything());
  });

  it.each([
    { step: 'Field Evidence', destination: 'Field Evidence', route: 'evidence', isReinspection: false },
    { step: 'Defect Findings', destination: 'Defect Findings', route: 'findings', isReinspection: false },
    { step: 'Field Evidence', destination: 'Defect Verification', route: 'findings', isReinspection: true },
  ])('shows the return reason and opens $destination when findings are unlocked', ({ step, destination, route, isReinspection }) => {
    if (isReinspection) mocks.inspectionQuery.data = { inspectionType: 'RE_INSPECTION' };
    mocks.versionsQuery.data = [{
      id: 'version-1',
      versionNo: 1,
      status: 'RETURNED',
      authorUserId: 'inspector-1',
      returnReason: `[${step}]\nDEMO-01 needs a clearer image and location.`,
    }];

    renderWithRouter(<InspectionReportPage />);

    expect(screen.getByRole('link', { name: `Open ${destination}` }).getAttribute('href')).toMatch(
      new RegExp(`/${route}$`),
    );
    expect(screen.getAllByText(/DEMO-01 needs a clearer image and location/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Open report editor' })).toBeNull();
  });

  it('opens the summary editor and submits its changes as a new report version', () => {
    mocks.workflowQuery.data.findingsConfirmedAt = '2026-10-14T11:00:00Z';
    mocks.versionsQuery.data = [{
      id: 'version-1',
      versionNo: 1,
      status: 'RETURNED',
      authorUserId: 'inspector-1',
      createdAt: '2026-10-14T12:00:00Z',
      returnReason: '[Review & Submit]\nSpecify the observed coverage.',
      summary: 'Main span inspected.',
    }];

    renderWithRouter(<InspectionReportPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Open report editor' }));
    const summary = screen.getByRole('textbox', { name: 'Report summary' });
    expect(document.activeElement).toBe(summary);
    fireEvent.change(summary, { target: { value: '   ' } });
    const submit = screen.getByRole('button', { name: 'Compile & submit new version' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(summary, { target: { value: 'Main span and east facade inspected.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Compile & submit new version' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and Submit' }));

    expect(mocks.createDraft.mutate).toHaveBeenCalledWith(
      'Main span and east facade inspected.',
      expect.anything(),
    );
    expect(mocks.submitVersion.mutate).not.toHaveBeenCalled();
  });

  it('MF4-UT-01 shows the return reason on a historical version and prevents another submission', () => {
    mocks.versionsQuery.data = [
      { id: 'version-2', versionNo: 2, status: 'SUBMITTED', authorUserId: 'inspector-1' },
      {
        id: 'version-1',
        versionNo: 1,
        status: 'RETURNED',
        authorUserId: 'inspector-1',
        returnReason: '[Defect Findings]\nVerify the crack on pier P2.',
      },
    ];

    renderWithRouter(<InspectionReportPage />);
    fireEvent.click(screen.getByText('v1 · RETURNED'));

    expect(screen.getAllByText(/Verify the crack on pier P2/).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'Open Defect Findings' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Submit for review' })).toBeNull();
    expect(mocks.submitVersion.mutate).not.toHaveBeenCalled();
  });

  it('allows the Inspector to withdraw a submitted version in-place before reviewer action', () => {
    mocks.workflowQuery = {
      data: {
        status: 'FIELD_COMPLETED',
        findingsConfirmedAt: '2026-10-14T11:00:00Z',
      },
      isLoading: false,
      error: null,
    };
    mocks.versionsQuery = {
      data: [
        {
          id: 'version-1',
          inspectionReportId: 'inspection-1',
          versionNo: 1,
          status: 'SUBMITTED',
          authorUserId: 'inspector-1',
          reviewerUserId: null,
          reviewedAt: null,
          createdAt: '2026-10-14T12:00:00Z',
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderWithRouter(<InspectionReportPage />);

    const withdrawBtn = screen.getByRole('button', { name: 'Withdraw submission and revise' });
    fireEvent.click(withdrawBtn);
    expect(mocks.withdrawVersion.mutate).toHaveBeenCalledWith({ versionId: 'version-1' });
  });

  it('does not ask an already published inspection to confirm findings again', () => {
    mocks.workflowQuery = {
      data: {
        status: 'COMPLETED',
        findingsConfirmedAt: '2026-10-15T09:00:00Z',
      },
      isLoading: false,
      error: null,
    };
    mocks.versionsQuery = {
      data: [
        {
          id: 'version-1',
          inspectionReportId: 'inspection-1',
          versionNo: 1,
          status: 'PUBLISHED',
          authorUserId: 'inspector-1',
          createdAt: '2026-10-15T10:00:00Z',
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };

    renderWithRouter(<InspectionReportPage />);

    expect(screen.getByText(/The report has been published/)).toBeTruthy();
  });

  it('shows compilation success as a toast instead of an inline banner on submit', () => {
    mocks.workflowQuery = {
      data: {
        status: 'FIELD_COMPLETED',
        findingsConfirmedAt: '2026-10-14T12:00:00Z',
      },
      isLoading: false,
      error: null,
    };
    mocks.createDraft.isSuccess = true;
    mocks.createDraft.mutate.mockImplementation(
      (_summary: unknown, options?: { onSuccess?: (version: { id: string }) => void }) => {
        options?.onSuccess?.({ id: 'submitted-version' });
      },
    );

    renderWithRouter(<InspectionReportPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Submit for review' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and Submit' }));

    expect(screen.queryByText('Report compiled successfully. Review the sections below.')).toBeNull();
    expect(useToastStore.getState().open).toBe(true);
    expect(useToastStore.getState().message).toBe(
      'Report compiled successfully. Review the sections below.',
    );
  });

  it('shows a single-line media quota summary and Go to Evidence when quotas are unmet', () => {
    mocks.inspectionQuery = {
      data: {
        inspectionType: 'INITIAL',
        allRequirementsMet: false,
        itemEvidenceProgress: [
          {
            itemLabel: 'Mố cầu & Trụ đỡ (Abutments & Piers)',
            minPhotos: 4,
            minVideos: 1,
            uploadedPhotos: 4,
            uploadedVideos: 0,
            met: false,
          },
          {
            itemLabel: 'Dầm chính & Dầm biên (Girders & Beams)',
            minPhotos: 6,
            minVideos: 2,
            uploadedPhotos: 6,
            uploadedVideos: 0,
            met: false,
          },
          {
            itemLabel: 'Khe co giãn & Khớp nối (Expansion Joints)',
            minPhotos: 1,
            minVideos: 0,
            uploadedPhotos: 0,
            uploadedVideos: 0,
            met: false,
          },
        ],
      },
    };

    renderWithRouter(<InspectionReportPage />);

    expect(
      screen.getByText('3 inspection items are missing required evidence (1 photo, 3 videos remaining).'),
    ).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
    const goEvidence = screen.getByRole('link', { name: 'Go to Evidence' });
    expect(goEvidence.getAttribute('href')).toContain('evidence');
  });
});
