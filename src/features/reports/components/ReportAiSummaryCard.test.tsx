import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/features/auth/store/authStore';
import { inspectionApi, type Finding } from '@/features/inspections/api/inspectionApi';
import { getOrGeneratePersistedAiSummary, ReportAiSummaryCard } from './ReportAiSummaryCard';

const mocks = vi.hoisted(() => ({
  remoteSummary: {
    summary: 'Visual inspection found one confirmed defect.',
    keyHighlights: ['Deck spall'],
    recommendedActions: 'Patch the affected area.',
    overallRisk: 'HIGH',
    knowledgeReferences: [
      { kind: 'CASE', codeOrLabel: 'Deck spall', summary: 'Similar deck spall resolved' },
      { kind: 'GUIDELINE', codeOrLabel: 'TCVN 9343:2012', summary: 'Concrete repair standard' },
    ],
  },
}));

vi.mock('@/features/inspections/api/inspectionApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/inspections/api/inspectionApi')>();
  return {
    ...actual,
    inspectionApi: {
      ...actual.inspectionApi,
      getAiSummary: vi.fn(),
    },
  };
});

beforeEach(() => {
  cleanup();
  window.localStorage.clear();
  useAuthStore.setState({ roles: ['INSPECTOR'] });
  vi.mocked(inspectionApi.getAiSummary).mockResolvedValue(mocks.remoteSummary as never);
});

afterEach(() => {
  cleanup();
  useAuthStore.getState().clearSession();
});

describe('ReportAiSummaryCard', () => {
  it('stays empty by default for read-only viewers when no summary has been generated yet', () => {
    useAuthStore.setState({ roles: ['MANAGER'] });

    render(
      <ReportAiSummaryCard
        inspectionId="empty-default"
        versionId="preview-empty-default"
        findings={[]}
        canRegenerate={false}
        defaultExpanded
      />,
    );

    expect(screen.getByText('No AI executive summary generated yet.')).toBeTruthy();
    expect(vi.mocked(inspectionApi.getAiSummary)).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Regenerate' })).toBeNull();
  });

  it('auto-generates summary for Inspector on the report tab and supports Regenerate', async () => {
    const regenerated = {
      summary: 'Fresh regenerated AI executive summary.',
      keyHighlights: ['abscission (x1 · F-1) [MEDIUM]: Localized spalling near parapet.'],
      recommendedActions: 'abscission (F-1): Patch with structural repair mortar.',
      overallRisk: 'MEDIUM' as const,
      knowledgeReferences: [],
    };
    vi.mocked(inspectionApi.getAiSummary)
      .mockResolvedValueOnce(mocks.remoteSummary as never)
      .mockResolvedValueOnce(regenerated as never);

    const findings = [
      {
        id: 'f1',
        findingCode: 'F-1',
        status: 'CONFIRMED',
        defectLabel: 'abscission',
        severity: 'MEDIUM',
      },
    ] as unknown as Finding[];

    render(
      <ReportAiSummaryCard
        inspectionId="insp-regen"
        versionId="preview-insp-regen"
        findings={findings}
        canRegenerate
        defaultExpanded
      />,
    );

    await screen.findByText('Visual inspection found one confirmed defect.');
    expect(vi.mocked(inspectionApi.getAiSummary)).toHaveBeenCalledWith(
      'insp-regen',
      'preview-insp-regen',
      undefined,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Regenerate' }));
    await screen.findByText('Fresh regenerated AI executive summary.');
    expect(vi.mocked(inspectionApi.getAiSummary)).toHaveBeenLastCalledWith(
      'insp-regen',
      'preview-insp-regen',
      { regenerate: true },
    );
  });

  it('is strictly read-only without Regenerate action for Manager and Customer on saved reports', async () => {
    useAuthStore.setState({ roles: ['CUSTOMER'] });

    render(
      <ReportAiSummaryCard
        inspectionId="insp-cust"
        versionId="ver-cust"
        versionStatus="PUBLISHED"
        summary="Submitted summary from inspector"
        canRegenerate={false}
        defaultExpanded
      />,
    );

    expect(screen.queryByRole('button', { name: 'Regenerate' })).toBeNull();
    await screen.findByText('Visual inspection found one confirmed defect.');
    expect(vi.mocked(inspectionApi.getAiSummary)).toHaveBeenCalledWith(
      'insp-cust',
      'ver-cust',
      undefined,
    );
  });

  it('keeps helper getOrGeneratePersistedAiSummary working for missing or blank labels', () => {
    const findings = [
      { id: 'f1', status: 'CONFIRMED', defectLabel: null, severity: 'HIGH' },
      { id: 'f2', status: 'CONFIRMED', defectLabel: '  ', severity: 'MEDIUM' },
    ] as unknown as Finding[];
    const { summaryData } = getOrGeneratePersistedAiSummary({
      inspectionId: 'missing-labels',
      findings,
      persist: false,
    });
    expect(summaryData.keyHighlights).toHaveLength(1);
    expect(summaryData.keyHighlights[0]).toContain('Unspecified defect');
    expect(summaryData.keyHighlights[0]).toContain('x2');
    expect(summaryData.keyHighlights[0]).toContain('[HIGH]');
  });

  it('hides Regenerate action for published immutable versions', () => {
    render(
      <ReportAiSummaryCard
        inspectionId="insp-pub"
        versionId="ver-pub"
        versionStatus="PUBLISHED"
        summary="Published summary"
      />,
    );

    expect(screen.queryByRole('button', { name: 'Regenerate' })).toBeNull();
  });

  it('pairs actions with the matching observations and omits finding codes and references', async () => {
    vi.mocked(inspectionApi.getAiSummary).mockResolvedValue({
      ...mocks.remoteSummary,
      overallRisk: 'MEDIUM',
      keyHighlights: [
        'leakage (F-1) [MEDIUM]: Water stains at the joint.',
        'abscission (x2 · F-2, F-5) [MEDIUM]: Surface concrete has chipped away.',
        'crack (F-4) [MEDIUM]: A crack is visible at the edge.',
      ],
      recommendedActions: [
        'Crack (F-4): Measure the crack.',
        'Abscission (F-2, F-5): Check the size of both affected areas.',
        'Leakage (F-1): Check the drainage.',
        'Review the findings with the asset owner.',
      ].join('\n'),
    });
    render(<ReportAiSummaryCard inspectionId="i1" versionId="v1" assetName="Crescent Plaza" evidenceCount={11} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Show details' }));
    expect(await screen.findByRole('heading', { name: 'Crescent Plaza' })).toBeTruthy();
    const rows = screen.getAllByRole('listitem');
    expect(within(rows[0]!).getByRole('heading', { name: 'Cracking' })).toBeTruthy();
    expect(within(rows[0]!).getByText('Measure the crack.')).toBeTruthy();
    expect(within(rows[0]!).getByText('A crack is visible at the edge.')).toBeTruthy();
    expect(within(rows[1]!).getByRole('heading', { name: 'Concrete spalling' })).toBeTruthy();
    expect(within(rows[1]!).getByText('2 findings')).toBeTruthy();
    expect(within(rows[1]!).getByText('Check the size of both affected areas.')).toBeTruthy();
    expect(within(rows[1]!).getByText('Surface concrete has chipped away.')).toBeTruthy();
    expect(within(rows[2]!).getByText('Water stains at the joint.')).toBeTruthy();
    expect(within(rows[3]!).getByText('Review the findings with the asset owner.')).toBeTruthy();

    expect(screen.queryByText(/\bF-\d+\b/)).toBeNull();
    expect(screen.queryByText('Matched Cases & Standards')).toBeNull();
    expect(screen.queryByText('TCVN 9343:2012')).toBeNull();
  });

  it('renders the summary header without decorative icons', async () => {
    render(<ReportAiSummaryCard inspectionId="i1" versionId="v1" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Show details' }));
    await screen.findByText('Visual inspection found one confirmed defect.');

    const sparkle = ['Auto', 'Awesome'].join('');
    expect(screen.getByText('AI Executive Summary')).toBeTruthy();
    expect(screen.queryByTestId(`${sparkle}RoundedIcon`)).toBeNull();
  });

});
