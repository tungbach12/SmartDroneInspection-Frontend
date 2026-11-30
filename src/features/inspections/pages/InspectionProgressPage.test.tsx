import { cleanup, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import InspectionProgressPage from './InspectionProgressPage';

const mocks = vi.hoisted(() => ({
  inspectionQuery: {
    data: {
      id: 'inspection-1',
      assetName: 'Cau Nhat Tan',
      inspectorName: 'Nguyen Van A',
      droneModel: 'Matrice 30T',
      status: 'UNDER_REVIEW',
      cancellationReason: null as string | null,
    },
    isLoading: false,
    error: null,
  },
  workflowQuery: {
    data: { status: 'UNDER_REVIEW' },
    isLoading: false,
    error: null,
  },
  evidenceQuery: {
    data: [{ id: 'ev-1', isDeleted: false }, { id: 'ev-2', isDeleted: false }],
    isLoading: false,
    error: null,
  },
  versionsQuery: {
    data: [] as Array<{ id: string; status: string }>,
    isLoading: false,
    error: null,
  },
}));

vi.mock('../hooks/useInspections', () => ({
  useInspection: () => mocks.inspectionQuery,
  useInspectionWorkflowState: () => mocks.workflowQuery,
  useInspectionEvidence: () => mocks.evidenceQuery,
  useReportVersions: () => mocks.versionsQuery,
}));

vi.mock('@/shared/i18n/LocaleProvider', () => ({
  useLocale: () => ({
    t: (key: string) => key,
    formatDate: (val: Date) => val.toISOString(),
  }),
}));

describe('InspectionProgressPage', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mocks.inspectionQuery.data = {
      id: 'inspection-1',
      assetName: 'Cau Nhat Tan',
      inspectorName: 'Nguyen Van A',
      droneModel: 'Matrice 30T',
      status: 'UNDER_REVIEW',
      cancellationReason: null,
    };
    mocks.workflowQuery.data = { status: 'UNDER_REVIEW' };
    mocks.versionsQuery.data = [];
  });

  it('renders compact mission summary without duplicating header asset/pilot/drone and shows 5-stage lifecycle progress', () => {
    render(
      <MemoryRouter>
        <InspectionProgressPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Mission Stage')).toBeTruthy();
    expect(screen.getByText('2 photos')).toBeTruthy();
    expect(screen.queryByText('Assigned Pilot')).toBeNull();
    expect(screen.queryByText('Drone Model')).toBeNull();
    expect(screen.getByText('Inspection Lifecycle Progress')).toBeTruthy();
    expect(screen.getByText('Aerial drone survey')).toBeTruthy();
    expect(screen.getByText('Evidence intake & AI defect analysis')).toBeTruthy();
    expect(screen.getByText('Technical report review')).toBeTruthy();
    expect(screen.getByText('Official report publication')).toBeTruthy();
  });

  it('distinguishes FIELD_COMPLETED from IN_PROGRESS in customer status banner', () => {
    mocks.workflowQuery.data = { status: 'FIELD_COMPLETED' };
    render(
      <MemoryRouter>
        <InspectionProgressPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Field Survey Completed — Preparing Report')).toBeTruthy();
    expect(screen.queryByText('Field Survey in Progress')).toBeNull();
  });

  it('shows scheduled preparation copy rather than in-progress copy when inspection is SCHEDULED', () => {
    mocks.workflowQuery.data = { status: 'SCHEDULED' };
    render(
      <MemoryRouter>
        <InspectionProgressPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Inspection Scheduled')).toBeTruthy();
    expect(
      screen.getByText(
        'The inspection is scheduled. Flight permit verification and pre-flight preparation are underway before on-site capture begins.',
      ),
    ).toBeTruthy();
    expect(
      screen.queryByText(
        'Field operations and data collection are in progress. Track mission progress below; you will be notified as soon as the final report is published.',
      ),
    ).toBeNull();
  });

  it('shows quality review notice when report is not yet published', () => {
    render(
      <MemoryRouter>
        <InspectionProgressPage />
      </MemoryRouter>,
    );

    expect(screen.getAllByText('Quality Review in Progress').length).toBeGreaterThan(0);
    expect(screen.queryByText('View official report')).toBeNull();
  });

  it('displays view official report button when report is published', () => {
    mocks.versionsQuery.data = [{ id: 'v1', status: 'PUBLISHED' }];
    render(
      <MemoryRouter>
        <InspectionProgressPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Official report has been published!')).toBeTruthy();
    expect(screen.getAllByText('View official report').length).toBeGreaterThan(0);
  });

  it('shows cancelled notice with reason and hides scheduled copy when inspection is CANCELLED', () => {
    mocks.inspectionQuery.data = {
      id: 'insp-1',
      assetName: 'Tower A',
      inspectorName: 'Nguyen Van A',
      droneModel: 'Matrice 30T',
      status: 'CANCELLED',
      cancellationReason: 'Hardware fault',
    };
    mocks.workflowQuery.data = { status: 'CANCELLED' };
    render(
      <MemoryRouter>
        <InspectionProgressPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('Inspection Cancelled')).toBeTruthy();
    expect(screen.getByText(/Hardware fault/)).toBeTruthy();
    expect(screen.queryByText('Inspection Scheduled')).toBeNull();
    expect(screen.queryByText('Current Stage')).toBeNull();
  });
});
