import { AxiosError } from 'axios';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { useLocation } from 'react-router-dom';
import { renderWithRouter as render } from '@/test/renderWithRouter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/features/auth/store/authStore';
import type { Role } from '@/features/auth/store/authStore';
import ReportDetailPage from './ReportDetailPage';
import {
  inspectionApi,
  type Finding,
} from '@/features/inspections/api/inspectionApi';

function problemError(status: number, detail: string, code: string): AxiosError {
  return new AxiosError(
    `Request failed with status code ${status}`,
    'ERR_BAD_RESPONSE',
    undefined,
    undefined,
    {
      data: { type: 'about:blank', title: 'Conflict', status, detail, code },
      status,
      statusText: 'Conflict',
      headers: {},
      config: { headers: {} } as never,
    },
  );
}

vi.mock('@/features/inspections/api/inspectionApi', () => ({
  inspectionApi: {
    listWithReports: vi.fn(),
    listVersions: vi.fn(),
    listFindings: vi.fn(),
    listEvidence: vi.fn(),
    verifyVersion: vi.fn(),
    submitVersion: vi.fn(),
    withdrawVersion: vi.fn(),
    reviewVersion: vi.fn(),
    workflowState: vi.fn(),
    getAiSummary: vi.fn().mockResolvedValue({
      summary: 'AI summary',
      keyHighlights: [],
      recommendedActions: '',
      overallRisk: 'LOW',
    }),
  },
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useParams: () => ({ inspectionId: 'inspection-1' }),
  };
});

const mockedApi = vi.mocked(inspectionApi);

function setRole(roles: Role[]) {
  useAuthStore.setState({
    userId: 'user-1',
    user: {
      id: 'user-1',
      email: 'user@example.test',
      fullName: 'Test User',
      roles,
    },
    roles,
  });
}
function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="location">
      {location.pathname}
      {location.search}
    </div>
  );
}

function renderPage(route = '/operations/reports/inspection-1') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <>
      <QueryClientProvider client={client}>
        <ReportDetailPage />
      </QueryClientProvider>
      <LocationProbe />
    </>,
    { route },
  );
}

function version(overrides: Partial<Awaited<ReturnType<typeof inspectionApi.listVersions>>[number]>) {
  return {
    id: 'version-1',
    inspectionReportId: 'report-1',
    versionNo: 1,
    status: 'SUBMITTED' as const,
    authorUserId: 'someone-else',
    submittedAt: null,
    reviewerUserId: null,
    reviewedAt: null,
    returnReason: null,
    publishedAt: null,
    createdAt: '2026-10-01T09:00:00Z',
    summary: 'The north span was surveyed from both maintenance walkways.',
    omissionDisclosure: null,
    ...overrides,
  };
}

function finding(overrides: Partial<Finding> = {}): Finding {
  return {
    id: 'finding-1',
    inspectionId: 'inspection-1',
    evidenceId: 'evidence-1',
    findingCode: 'F-1',
    defectLabel: 'Surface crack',
    severity: 'HIGH',
    technicalNotes: 'Visible crack',
    boundingBox: null,
    modelName: null,
    confidence: null,
    status: 'PENDING',
    isDeleted: false,
    ...overrides,
  };
}

describe('ReportDetailPage MF3 gates', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mockedApi.listFindings.mockResolvedValue([]);
    mockedApi.listEvidence.mockResolvedValue([]);
    mockedApi.workflowState.mockResolvedValue({
      status: 'FIELD_COMPLETED',
      findingsConfirmedAt: '2026-10-01T08:00:00Z',
    });
    setRole(['MANAGER']);
  });

  it('allows the Platform Manager to approve and publish without per-finding decisions', async () => {
    mockedApi.listVersions.mockResolvedValue([version({})]);
    mockedApi.listFindings.mockResolvedValue([
      finding({ status: 'CONFIRMED' }),
    ]);

    renderPage();

    const approve = (await screen.findByRole('button', { name: 'Approve & publish' })) as HTMLButtonElement;
    expect(approve.disabled).toBe(false);
    expect(screen.getByText('Surface crack')).toBeTruthy();
    expect(screen.queryByText(/Decide every proposed finding/)).toBeNull();
  });

  it('groups authored report sections together before confirmed findings and evidence', async () => {
    mockedApi.listVersions.mockResolvedValue([version({})]);
    mockedApi.listFindings.mockResolvedValue([]);
    mockedApi.listEvidence.mockResolvedValue([]);

    renderPage();
    await screen.findByRole('heading', { name: 'Identification' });

    const headings = [...document.querySelectorAll('h2')].map((heading) => heading.textContent);
    expect(headings).toEqual([
      'AI Executive Summary',
      'Identification',
      'Evidence register',
    ]);
  });

  it('offers approve-and-publish and return-with-reason to the reviewer on a submitted version', async () => {
    mockedApi.listVersions.mockResolvedValue([version({})]);
    mockedApi.listFindings.mockResolvedValue([]);

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Identification' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Approve & publish' })).toBeTruthy();

    const openReturnBtn = screen.getByRole('button', {
      name: 'Return with reason',
    });
    fireEvent.click(openReturnBtn);
    expect(screen.queryByRole('button', { name: 'Quick fill' })).toBeNull();

    const returnButton = screen.getByRole('button', {
      name: 'Return with reason',
    }) as HTMLButtonElement;
    expect(returnButton.disabled).toBe(true);

    fireEvent.change(screen.getByRole('textbox', { name: /Reason for return/ }), {
      target: { value: 'The east face coverage is not disclosed' },
    });
    expect(returnButton.disabled).toBe(false);

    fireEvent.click(returnButton);
    await waitFor(() =>
      expect(mockedApi.reviewVersion).toHaveBeenCalledWith(
        'inspection-1',
        'version-1',
        '[Review & Submit]\nThe east face coverage is not disclosed',
      ),
    );
  });

  it('returns the report with the selected revision step and the reviewer’s reason', async () => {
    mockedApi.listVersions.mockResolvedValue([version({})]);
    mockedApi.listFindings.mockResolvedValue([]);

    renderPage();
    expect(screen.queryByLabelText('What needs revision?')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Return with reason' }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'What needs revision?' }));
    fireEvent.click(screen.getByRole('option', { name: 'Field Evidence' }));
    fireEvent.change(await screen.findByRole('textbox', { name: /Reason for return/ }), {
      target: { value: 'Revisit the evidence and findings.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Return with reason' }));

    await waitFor(() =>
      expect(mockedApi.reviewVersion).toHaveBeenCalledWith(
        'inspection-1',
        'version-1',
        '[Field Evidence]\nRevisit the evidence and findings.',
      ),
    );
  });

  it('requires a fresh draft when a returned report has changed sources', async () => {
    setRole(['INSPECTOR']);
    mockedApi.listVersions.mockResolvedValue([version({ status: 'RETURNED', authorUserId: 'user-1' })]);
    mockedApi.workflowState.mockResolvedValue({
      status: 'FIELD_COMPLETED',
      findingsConfirmedAt: null,
    });
    mockedApi.listFindings.mockResolvedValue([finding({ status: 'CONFIRMED' })]);
    mockedApi.listEvidence.mockResolvedValue([]);

    renderPage();

    expect(await screen.findByText(/This report was returned after source changes/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Review findings and create a fresh version' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Verify as author' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save sections' })).toBeNull();
  });

  it('lets the Inspector withdraw a submitted report before report-level reviewer action', async () => {
    setRole(['INSPECTOR']);
    mockedApi.listVersions.mockResolvedValue([version({ status: 'SUBMITTED', authorUserId: 'user-1' })]);
    mockedApi.listFindings.mockResolvedValue([finding({ status: 'CONFIRMED' })]);
    mockedApi.withdrawVersion.mockResolvedValue(
      version({ status: 'RETURNED', authorUserId: 'user-1' }),
    );

    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Withdraw submission and revise' }));

    await waitFor(() =>
      expect(mockedApi.withdrawVersion).toHaveBeenCalledWith('inspection-1', 'version-1', undefined),
    );
  });

  it.each([
    { action: 'approve', button: 'Approve & publish' },
    { action: 'return', button: 'Return with reason' },
  ])('shows a user-visible error when report review $action fails', async ({ action, button }) => {
    mockedApi.listVersions.mockResolvedValue([version({})]);
    mockedApi.listFindings.mockResolvedValue([]);
    mockedApi.reviewVersion.mockRejectedValue(new Error(`Review ${action} failed.`));

    renderPage();

    if (action === 'return') {
      fireEvent.click(await screen.findByRole('button', { name: 'Return with reason' }));
      fireEvent.change(await screen.findByRole('textbox', { name: /Reason for return/ }), {
        target: { value: 'Please clarify the inspection scope.' },
      });
    }
    fireEvent.click(await screen.findByRole('button', { name: button }));
    if (action === 'approve') {
      fireEvent.click(await screen.findByRole('button', { name: 'Publish' }));
    }

    expect(await screen.findByText(`Review ${action} failed.`)).toBeTruthy();
  });

  it('shows a user-visible error when report approval and publication fails', async () => {
    mockedApi.listVersions.mockResolvedValue([version({ authorUserId: 'someone-else' })]);
    mockedApi.reviewVersion.mockRejectedValue(new Error('Publication failed.'));

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Approve & publish' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Publish' }));

    expect(await screen.findByText('Publication failed.')).toBeTruthy();
  });

  it('marks a published version immutable and offers no further action', async () => {
    mockedApi.listVersions.mockResolvedValue([
      version({
        status: 'PUBLISHED',
        versionNo: 2,
        authorUserId: 'user-1',
        reviewerUserId: 'user-2',
        reviewedAt: '2026-10-01T11:00:00Z',
        publishedAt: '2026-10-01T12:00:00Z',
      }),
    ]);

    renderPage();

    // A published version is immutable, so it offers no author or reviewer action and its sections are
// read-only. The download of the published deliverable is the only thing it offers.
    expect(
      await screen.findByRole('button', { name: 'Download report' }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save sections' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Approve & publish' })).toBeNull();
  });

  it('lets the Inspector resubmit a returned report version', async () => {
    setRole(['INSPECTOR']);
    mockedApi.listVersions.mockResolvedValue([
      version({ status: 'RETURNED', authorUserId: 'user-1', returnReason: 'Clarify east-face coverage' }),
    ]);

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Resubmit for review' }));
    await waitFor(() =>
      expect(mockedApi.submitVersion).toHaveBeenCalledWith('inspection-1', 'version-1'),
    );
  });

  it('shows the server stale-snapshot refusal when submit fails', async () => {
    setRole(['INSPECTOR']);
    mockedApi.listVersions.mockResolvedValue([
      version({ status: 'RETURNED', authorUserId: 'user-1', returnReason: 'Clarify east-face coverage' }),
    ]);
    mockedApi.submitVersion.mockRejectedValue(
      problemError(409, 'Evidence changed since this report was created.', 'REPORT_SNAPSHOT_STALE'),
    );

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Resubmit for review' }));

    expect((await screen.findByTestId('report-submit-refusal')).textContent).toContain(
      'Evidence changed since this report was created.',
    );
  });

  it('hides review actions from an Inspector', async () => {
    setRole(['INSPECTOR']);
    mockedApi.listVersions.mockResolvedValue([version({})]);

    renderPage();

    await screen.findByRole('heading', { name: 'Identification' });
    expect(screen.queryByRole('button', { name: 'Approve & publish' })).toBeNull();
    expect(screen.queryByLabelText('Reason for return')).toBeNull();
  });

  it('publishes the submitted report without immediately forwarding its findings', async () => {
    mockedApi.listVersions.mockResolvedValue([version({ authorUserId: 'someone-else' })]);
    mockedApi.reviewVersion.mockResolvedValue({
      reportVersionId: 'version-1',
      versionNo: 1,
      status: 'PUBLISHED',
      returnReason: null,
      publishedAt: '2026-10-01T12:00:00Z',
      inspectionStatus: 'COMPLETED',
    });

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Approve & publish' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Publish' }));

    expect(await screen.findByText(/Published version 1\. The PDF is immutable/i)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Send findings to Maintenance' })).toBeNull();
    expect(screen.queryByLabelText(/rationale/i)).toBeNull();
  });

  it('keeps the published report deliverable free of maintenance handoff navigation', async () => {
    mockedApi.listVersions
      .mockResolvedValueOnce([version({ authorUserId: 'someone-else' })])
      .mockResolvedValue([
        version({
          status: 'PUBLISHED',
          authorUserId: 'someone-else',
          publishedAt: '2026-10-01T12:00:00Z',
        }),
      ]);
    mockedApi.workflowState
      .mockResolvedValueOnce({
        status: 'FIELD_COMPLETED',
        findingsConfirmedAt: '2026-10-01T11:00:00Z',
      })
      .mockResolvedValue({
        status: 'COMPLETED',
        findingsConfirmedAt: '2026-10-01T11:00:00Z',
      });
    mockedApi.listFindings.mockResolvedValue([finding({})]);
    mockedApi.reviewVersion.mockResolvedValue({
      reportVersionId: 'version-1',
      versionNo: 1,
      status: 'PUBLISHED',
      returnReason: null,
      publishedAt: '2026-10-01T12:00:00Z',
      inspectionStatus: 'COMPLETED',
    });

    renderPage();

    expect(screen.queryByText(/Send to Maintenance \(MF3-12\)/)).toBeNull();

    fireEvent.click(await screen.findByRole('button', { name: 'Approve & publish' }));

    expect(screen.queryByText(/Send to Maintenance \(MF3-12\)/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Send findings to Maintenance' })).toBeNull();
  });

  it('returns to the reports queue on the inspections list', async () => {
    mockedApi.listVersions.mockResolvedValue([version({})]);

    setRole(['CUSTOMER']);
    renderPage('/client/reports/inspection-1');

    expect(screen.queryByRole('button', { name: 'Approve & publish' })).toBeNull();
    fireEvent.click(await screen.findByRole('link', { name: 'Reports' }));

    expect(screen.getByTestId('location').textContent).toBe(
      '/client/inspections?view=reports',
    );
  });

  it('hides Send to Maintenance from Platform Manager on /manager portal and shows a single unified published banner', async () => {
    setRole(['MANAGER']);
    mockedApi.listVersions.mockResolvedValue([
      version({
        status: 'PUBLISHED',
        versionNo: 1,
        authorUserId: 'someone-else',
        publishedAt: '2026-10-01T12:00:00Z',
      }),
    ]);
    mockedApi.workflowState.mockResolvedValue({
      status: 'COMPLETED',
      findingsConfirmedAt: '2026-10-01T11:00:00Z',
    });
    mockedApi.listFindings.mockResolvedValue([finding({ status: 'CONFIRMED' })]);

    renderPage('/manager/inspections/inspection-1/review');

    expect(
      await screen.findByRole('tab', { name: /Findings report/i }),
    ).toBeTruthy();
    expect(screen.queryByText(/Published version 1\. This version is immutable/i)).toBeNull();
    expect(screen.queryByText(/Send to Maintenance \(MF3-12\)/)).toBeNull();
    expect(screen.queryByRole('link', { name: 'Send findings to Maintenance' })).toBeNull();
  });

  it('opens the customer dispute dialog without a Quick fill button', async () => {
    setRole(['CUSTOMER']);
    mockedApi.listVersions.mockResolvedValue([
      version({
        status: 'PUBLISHED',
        versionNo: 1,
        authorUserId: 'someone-else',
        publishedAt: '2026-10-01T12:00:00Z',
      }),
    ]);
    mockedApi.workflowState.mockResolvedValue({
      status: 'COMPLETED',
      findingsConfirmedAt: '2026-10-01T11:00:00Z',
    });
    mockedApi.listFindings.mockResolvedValue([finding({ status: 'CONFIRMED' })]);

    renderPage('/client/reports/inspection-1');

    fireEvent.click(
      await screen.findByRole('button', { name: 'File a dispute / Request clarification' }),
    );
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Quick fill' })).toBeNull();
  });
});
