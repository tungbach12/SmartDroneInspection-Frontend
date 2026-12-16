import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import ContractsPage from './ContractsPage';
import { LOCALE_STORAGE_KEY, LocaleProvider } from '@/shared/i18n/LocaleProvider';
import { useAuthStore } from '@/features/auth/store/authStore';
import * as contractsHook from '../hooks/useContracts';
import * as assetsHook from '@/features/assets/hooks/useAssets';
import * as assetDocumentsHook from '@/features/assets/hooks/useAssetDocuments';
import * as catalogHook from '@/features/assets/hooks/useCatalog';
import * as inspectionsHook from '@/features/inspections/hooks/useInspections';
import { mf1ReviewApi } from '@/features/admin/api/mf1ReviewApi';
import { inspectorProfileApi } from '@/features/admin/api/inspectorProfileApi';
import { contractApi, type PartnerCandidate } from '../api/contractApi';
import {
  localizeAutoRequestDescription,
  resolveRequestDisplayTitle,
} from '../shared/contractStage';

vi.mock('../hooks/useContracts');
vi.mock('../api/contractDocumentApi', () => ({
  contractDocumentApi: {
    request: vi.fn().mockResolvedValue({ activeTemplate: null, draft: null, editable: true }),
  },
}));
vi.mock('@/features/assets/hooks/useAssets');
vi.mock('@/features/assets/hooks/useAssetDocuments');
vi.mock('@/features/assets/hooks/useCatalog');
vi.mock('@/features/inspections/hooks/useInspections');

function makeEligibleCandidate(
  overrides: Partial<PartnerCandidate> = {},
): PartnerCandidate {
  return {
    inspectorId: 'p-insp-1',
    droneId: 'p-drone-1',
    inspectorName: 'Partner Alice',
    inspectorAvatarUrl: null,
    droneSerialNumber: 'DRONE-001',
    droneModel: 'M300',
    droneHasImage: false,
    droneFeatureCodes: [],
    eligibility: 'PASS',
    capabilityFit: 'MATCH',
    droneMaxAltitudeMeters: null,
    structureHeightMeters: null,
    footprintAreaSquareMeters: null,
    hardGates: [],
    capabilityChecks: [],
    disclaimer: '',
    ...overrides,
  };
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ContractsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function openTrackProgress() {
  fireEvent.click(screen.getByRole('button', { name: 'Actions for service request' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Track progress' }));
}

describe('ContractsPage', () => {
  afterEach(() => cleanup());

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['CUSTOMER'],
      userId: 'customer-1',
      userName: 'Customer One',
      email: 'customer@test.local',
    });
    vi.spyOn(assetsHook, 'useAssets').mockReturnValue({
      data: {
        items: [{ id: 'asset-1', name: 'Bridge 1', code: 'BR-1' }],
        page: 1,
        pageSize: 10,
        totalCount: 1,
        totalPages: 1,
      },
      isPending: false,
      isError: false,
      error: null,
    } as any);
    vi.spyOn(assetsHook, 'useAsset').mockReturnValue({
      data: {
        id: 'asset-1',
        name: 'Bridge 1',
        code: 'BR-1',
        status: 'ACTIVE',
        inspectionItems: [],
      },
      isPending: false,
      isError: false,
      error: null,
    } as any);
    vi.spyOn(assetDocumentsHook, 'useAssetDocuments').mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      error: null,
    } as any);
    vi.spyOn(contractsHook, 'usePostRequestMessage').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useAcceptServiceQuote').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useIssueServiceQuote').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useUploadSignedContract').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useDownloadSignedContract').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useAssignServiceOccurrence').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useUnassignServiceOccurrence').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useAssignRemainingOccurrences').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useEvaluatePartnerCandidates').mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue([]),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useRecordOccurrencePayout').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'usePartnerInspectors').mockReturnValue({
      data: [],
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'usePartnerDrones').mockReturnValue({
      data: [],
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'usePartnerCapabilities').mockReturnValue({
      data: [],
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useClaimServiceRequest').mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue({ id: 'req-claim' }),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useAdminReassignServiceRequest').mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue({ id: 'req-admin' }),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useAdminUnassignServiceRequest').mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue({ id: 'req-admin' }),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useServiceManagers').mockReturnValue({
      data: [{ id: 'manager-1', fullName: 'Manager One', email: 'manager@example.test' }],
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useUpdateServiceRequestInspectionItems').mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue({ id: 'req-1' }),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useCancelServiceRequest').mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue({ id: 'req-1' }),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useCancelServiceOccurrence').mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue({ id: 'req-1' }),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useDownloadDepositReceipt').mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(catalogHook, 'useCategories').mockReturnValue({
      data: [],
      isPending: false,
    } as any);
    vi.spyOn(catalogHook, 'useChecklistTemplates').mockReturnValue({
      data: [],
      isPending: false,
    } as any);
    vi.spyOn(inspectionsHook, 'useInspectionWeatherCheck').mockReturnValue({
      data: undefined,
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    } as any);
  });

  it('renders request list and allows customer to submit a new request', () => {
    const mutateAsync = vi.fn().mockResolvedValue({ id: 'req-new' });
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [
        {
          id: 'req-1',
          ownerCustomerId: 'org-1',
          assetId: 'asset-1',
          description: 'Crack check',
          requestedFrom: '2026-11-01',
          requestedUntil: '2026-11-10',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: 'OPEN',
          acceptedQuoteId: null,
          acceptedAt: null,
          acceptedByUserId: null,
          acceptedTermsSnapshot: null,
          contractFileName: null,
          contractContentType: null,
          contractSizeBytes: null,
          contractUploadedAt: null,
          createdAt: '2026-10-29T00:00:00Z',
          currentQuote: null,
          assignedManagerId: 'manager-1',
          occurrences: [],
          messages: [],
        },
        {
          id: 'req-quoted',
          ownerCustomerId: 'org-1',
          assetId: 'asset-1',
          description: 'Roof survey quote',
          requestedFrom: '2026-11-03',
          requestedUntil: '2026-11-03',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: 'QUOTED',
          acceptedQuoteId: null,
          acceptedAt: null,
          acceptedByUserId: null,
          acceptedTermsSnapshot: null,
          contractFileName: null,
          contractContentType: null,
          contractSizeBytes: null,
          contractUploadedAt: null,
          createdAt: '2026-10-29T00:00:00Z',
          currentQuote: null,
          assignedManagerId: 'manager-1',
          occurrences: [],
          messages: [],
        },
        {
          id: 'req-signed',
          ownerCustomerId: 'org-1',
          assetId: 'asset-1',
          description: 'Signed bridge survey',
          requestedFrom: '2026-11-04',
          requestedUntil: '2026-11-04',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: 'CONTRACT_SIGNED',
          acceptedQuoteId: 'quote-signed',
          acceptedAt: '2026-10-29T00:00:00Z',
          acceptedByUserId: 'customer-1',
          acceptedTermsSnapshot: {},
          contractFileName: 'signed.pdf',
          contractContentType: 'application/pdf',
          contractSizeBytes: 1024,
          contractUploadedAt: '2026-10-29T00:00:00Z',
          createdAt: '2026-10-29T00:00:00Z',
          currentQuote: null,
          assignedManagerId: 'manager-1',
          occurrences: [],
          messages: [],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);

    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);
    vi.spyOn(contractsHook, 'useCreateServiceRequest').mockReturnValue({
      mutateAsync,
      isPending: false,
    } as any);

    renderPage();
    expect(screen.getByText('Inspection service requests')).toBeTruthy();
    expect(screen.getByText('Crack check')).toBeTruthy();
    const openStatusCell = screen.getByText('Open').closest('td');
    expect(openStatusCell).toBeTruthy();
    expect(openStatusCell?.querySelector('[data-status="OPEN"]')).toBeTruthy();
    const quotedStatusCell = screen.getByText('Quoted').closest('td');
    expect(quotedStatusCell?.querySelector('[data-status="QUOTED"]')).toBeTruthy();
    const signedStatusCell = screen.getByText('Contract Signed').closest('td');
    expect(signedStatusCell?.querySelector('[data-status="CONTRACT_SIGNED"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'New service request' }));
    expect(screen.getByRole('dialog', { name: 'Create inspection request' })).toBeTruthy();
    expect(screen.getByText(/Select a date at least 20 days from today\. Earliest date:/)).toBeTruthy();
    expect(screen.getAllByText(/Select a date at least 20 days from today\. Earliest date:/)).toHaveLength(1);
    expect(screen.queryByLabelText('Phạm vi & Yêu cầu khảo sát')).toBeNull();
    expect(screen.getByRole('button', { name: 'Submit service request' }).hasAttribute('disabled')).toBe(true);
  });

  it('shows the assigned Manager profile to the owning Customer only', () => {
    const request = {
      id: 'req-profile',
      ownerCustomerId: 'org-1',
      assetId: 'asset-1',
      description: 'Assigned bridge inspection',
      requestedFrom: '2026-12-10',
      requestedUntil: '2026-12-10',
      timezone: 'Asia/Ho_Chi_Minh',
      windowStart: '08:00',
      windowEnd: '17:00',
      requestType: 'ONE_TIME',
      recurrenceUnit: null,
      recurrenceInterval: null,
      occurrenceCount: null,
      recurrenceEndDate: null,
      status: 'OPEN',
      acceptedQuoteId: null,
      acceptedAt: null,
      acceptedByUserId: null,
      acceptedTermsSnapshot: null,
      contractFileName: null,
      contractContentType: null,
      contractSizeBytes: null,
      contractUploadedAt: null,
      createdAt: '2026-11-14T00:00:00Z',
      currentQuote: null,
      assignedManagerId: 'manager-1',
      serviceManager: {
        id: 'manager-1',
        fullName: 'Assigned Manager',
        email: 'assigned.manager@example.test',
        phoneNumber: '+84 901 234 567',
        avatarUrl: null,
      },
      occurrences: [],
      messages: [],
    };
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [request], isPending: false, isError: false, error: null, refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({ data: undefined, isFetching: false } as any);

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Actions for service request' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Manager profile' }));
    expect(screen.getByRole('dialog', { name: 'Service manager profile' })).toBeTruthy();
    expect(screen.getByText('assigned.manager@example.test')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Call' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Email' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Assigned Manager',
      email: 'assigned.manager@example.test',
    });
    cleanup();
    renderPage();
    expect(screen.queryByRole('menuitem', { name: 'Manager profile' })).toBeNull();
  });

  it.each(['button', 'menuitem'] as const)('lets a Manager claim an unassigned request using the %s', async (role) => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Platform Manager',
      email: 'manager@test.local',
    });
    const mutateAsync = vi.fn().mockResolvedValue({ id: 'req-claim' });
    vi.spyOn(contractsHook, 'useClaimServiceRequest').mockReturnValue({
      mutateAsync,
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [{
        id: 'req-claim', ownerCustomerId: 'org-1', assetId: 'asset-1',
        description: 'Claimable bridge inspection', requestedFrom: '2026-12-10',
        requestedUntil: '2026-12-10', timezone: 'Asia/Ho_Chi_Minh',
        windowStart: '08:00', windowEnd: '17:00', requestType: 'ONE_TIME',
        recurrenceUnit: null, recurrenceInterval: null, occurrenceCount: null,
        recurrenceEndDate: null, status: 'OPEN', acceptedQuoteId: null,
        acceptedAt: null, acceptedByUserId: null, acceptedTermsSnapshot: null,
        contractFileName: null, contractContentType: null, contractSizeBytes: null,
        contractUploadedAt: null, createdAt: '2026-11-14T00:00:00Z',
        currentQuote: null, assignedManagerId: null, canClaim: true,
        serviceManager: null, occurrences: [], messages: [],
      }],
      isPending: false, isError: false, error: null, refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockImplementation((requestId?: string) => ({
      data:
        requestId === 'req-claim'
          ? {
              id: 'req-claim', ownerCustomerId: 'org-1', assetId: 'asset-1',
              description: 'Claimable bridge inspection', requestedFrom: '2026-12-10',
              requestedUntil: '2026-12-10', timezone: 'Asia/Ho_Chi_Minh',
              windowStart: '08:00', windowEnd: '17:00', requestType: 'ONE_TIME',
              recurrenceUnit: null, recurrenceInterval: null, occurrenceCount: null,
              recurrenceEndDate: null, status: 'OPEN', acceptedQuoteId: null,
              acceptedAt: null, acceptedByUserId: null, acceptedTermsSnapshot: null,
              contractFileName: null, contractContentType: null, contractSizeBytes: null,
              contractUploadedAt: null, createdAt: '2026-11-14T00:00:00Z',
              currentQuote: null, assignedManagerId: 'manager-1', canClaim: false,
              serviceManager: null, occurrences: [], messages: [],
            }
          : undefined,
      isFetching: false,
    }) as any);

    renderPage();
    if (role === 'menuitem') {
      fireEvent.click(screen.getByRole('button', { name: 'Actions for service request' }));
    }
    fireEvent.click(screen.getByRole(role, { name: 'Claim request' }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith('req-claim'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Save quote' })).toBeTruthy(),
    );
  });

  it('lets ADMIN assign a manager without opening Manager request details', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['ADMIN'],
      userId: 'admin-1',
      userName: 'Platform Admin',
      email: 'admin@test.local',
    });
    const mutateAsync = vi.fn().mockResolvedValue({ id: 'req-admin' });
    vi.spyOn(contractsHook, 'useAdminReassignServiceRequest').mockReturnValue({
      mutateAsync,
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [{
        id: 'req-admin', ownerCustomerId: 'org-1', assetId: 'asset-1',
        description: 'Admin assignment bridge', requestedFrom: '2026-12-10',
        requestedUntil: '2026-12-10', timezone: 'Asia/Ho_Chi_Minh',
        windowStart: '08:00', windowEnd: '17:00', requestType: 'ONE_TIME',
        recurrenceUnit: null, recurrenceInterval: null, occurrenceCount: null,
        recurrenceEndDate: null, status: 'OPEN', acceptedQuoteId: null,
        acceptedAt: null, acceptedByUserId: null, acceptedTermsSnapshot: null,
        contractFileName: null, contractContentType: null, contractSizeBytes: null,
        contractUploadedAt: null, createdAt: '2026-11-14T00:00:00Z',
        currentQuote: null, assignedManagerId: null, canClaim: false,
        serviceManager: null, occurrences: [], messages: [],
      }],
      isPending: false, isError: false, error: null, refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({ data: undefined, isFetching: false } as any);

    renderPage();
    fireEvent.click(screen.getByText('Admin assignment bridge'));
    expect(screen.queryByText('Review request')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Actions for service request' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Assign manager' }));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Service manager' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Manager One · manager@example.test' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save assignment' }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({
      requestId: 'req-admin', managerId: 'manager-1',
    }));
  });

  it('renders Admin service request registry safely when backend redacts ownerCustomerId to null', () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['ADMIN'],
      userId: 'admin-1',
      userName: 'Platform Admin',
      email: 'admin@test.local',
    });
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [{
        id: 'req-admin-redacted',
        ownerCustomerId: null,
        ownerCustomerName: null,
        assetId: 'asset-1',
        assetName: null,
        assetCode: null,
        assetLocationText: null,
        description: 'Redacted governance row',
        requestedFrom: '2026-12-10',
        requestedUntil: '2026-12-10',
        timezone: 'Asia/Ho_Chi_Minh',
        windowStart: '08:00',
        windowEnd: '17:00',
        requestType: 'ONE_TIME',
        recurrenceUnit: null,
        recurrenceInterval: null,
        occurrenceCount: null,
        recurrenceEndDate: null,
        status: 'OPEN',
        acceptedQuoteId: null,
        acceptedAt: null,
        acceptedByUserId: null,
        acceptedTermsSnapshot: null,
        contractFileName: null,
        contractContentType: null,
        contractSizeBytes: null,
        contractUploadedAt: null,
        createdAt: '2026-11-14T00:00:00Z',
        currentQuote: null,
        assignedManagerId: null,
        canClaim: false,
        serviceManager: null,
        occurrences: [],
        messages: [],
      }],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({ data: undefined, isFetching: false } as any);

    renderPage();
    expect(screen.getByText('Redacted governance row')).toBeTruthy();
    expect(screen.queryByRole('columnheader', { name: 'Customer' })).toBeNull();
  });

  it('allows customer to download the signed contract attachment when recorded', () => {
    const mutateAsync = vi.fn().mockResolvedValue(new Blob(['pdf']));
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [
        {
          id: 'req-signed',
          ownerCustomerId: 'org-1',
          assetId: 'asset-1',
          description: 'Bridge survey',
          requestedFrom: '2026-11-01',
          requestedUntil: '2026-11-10',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: 'CONTRACT_SIGNED',
          acceptedQuoteId: 'quote-1',
          acceptedAt: '2026-10-30T00:00:00Z',
          acceptedByUserId: 'cust-1',
          acceptedTermsSnapshot: { pricePerOccurrenceVnd: 11000000 },
          contractFileName: 'signed-contract.pdf',
          contractContentType: 'application/pdf',
          contractSizeBytes: 1024,
          contractUploadedAt: '2026-10-30T00:00:00Z',
          createdAt: '2026-10-29T00:00:00Z',
          currentQuote: null,
          assignedManagerId: 'manager-1',
          occurrences: [],
          messages: [],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);
    vi.spyOn(contractsHook, 'useDownloadSignedContract').mockReturnValue({
      mutateAsync,
      isPending: false,
    } as any);

    renderPage();
    openTrackProgress();
    expect(screen.getByText('Signed scan recorded')).toBeTruthy();
    expect(screen.getByText('signed-contract.pdf')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download signed contract' })).toBeTruthy();
  });

  it('lets a manager prepare a quote without choosing an Inspector or drone', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Platform Manager',
      email: 'manager@test.local',
    });
    const mutateAsync = vi.fn().mockResolvedValue({ id: 'req-1', status: 'QUOTED' });
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [
        {
          id: 'req-1',
          ownerCustomerId: 'org-1',
          assetId: 'asset-1',
          description: 'Crack check',
          requestedFrom: '2026-11-01',
          requestedUntil: '2026-11-10',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: 'OPEN',
          acceptedQuoteId: null,
          acceptedAt: null,
          acceptedByUserId: null,
          acceptedTermsSnapshot: null,
          contractFileName: null,
          contractContentType: null,
          contractSizeBytes: null,
          contractUploadedAt: null,
          createdAt: '2026-10-29T00:00:00Z',
          currentQuote: null,
          assignedManagerId: 'manager-1',
          occurrences: [],
          messages: [],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);
    vi.spyOn(contractsHook, 'useIssueServiceQuote').mockReturnValue({
      mutateAsync,
      isPending: false,
    } as any);

    renderPage();
    openTrackProgress();
    expect(screen.getByText('Review request')).toBeTruthy();
    expect(screen.getByText('Prepare quote')).toBeTruthy();
    expect(screen.queryByText('Customer creates inspection request')).toBeNull();
    expect(screen.queryByText('Request review')).toBeNull();
    // The commercial terms form is available immediately; dispatch owns the partner pair.
    expect(screen.getByLabelText('Quoted scope')).toBeTruthy();
    expect(screen.queryByLabelText('Partner Inspector')).toBeNull();
    expect(screen.queryByLabelText('Partner drone')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Select Inspector and drone' })).toBeNull();

    expect(screen.queryByLabelText('Price per occurrence (VND)')).toBeNull();
    fireEvent.change(screen.getByLabelText('Add custom item'), {
      target: { value: 'Crack inspection' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }));
    fireEvent.change(screen.getByLabelText('Price (VND)'), {
      target: { value: '11000000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save quote' }));

    expect(mutateAsync).toHaveBeenCalledWith({
      scopeSnapshot: 'Crack check',
      firstOccurrenceStartAt: '2026-11-01T01:00:00.000Z',
      firstOccurrenceEndAt: '2026-11-01T03:00:00.000Z',
      pricePerOccurrenceVnd: 11000000,
      requiredDroneFeatureCodes: [],
      inspectionItems: ['Crack inspection'],
      lineItems: [{ itemLabel: 'Crack inspection', quantity: 1, unitPriceVnd: 11000000 }],
    });
  });

  it('lets a manager propose a later first inspection date and warns that the customer must accept it', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Platform Manager',
      email: 'manager@test.local',
    });
    const mutateAsync = vi.fn().mockResolvedValue({ id: 'req-later', status: 'QUOTED' });
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [
        {
          id: 'req-later',
          ownerCustomerId: 'org-1',
          assetId: 'asset-1',
          description: 'Bridge survey',
          requestedFrom: '2027-02-01',
          requestedUntil: '2027-02-01',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: 'OPEN',
          acceptedQuoteId: null,
          acceptedAt: null,
          acceptedByUserId: null,
          acceptedTermsSnapshot: null,
          contractFileName: null,
          contractContentType: null,
          contractSizeBytes: null,
          contractUploadedAt: null,
          createdAt: '2026-12-29T00:00:00Z',
          currentQuote: null,
          assignedManagerId: 'manager-1',
          occurrences: [],
          messages: [],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);
    vi.spyOn(contractsHook, 'useIssueServiceQuote').mockReturnValue({
      mutateAsync,
      isPending: false,
    } as any);

    renderPage();
    openTrackProgress();

    fireEvent.change(screen.getByLabelText('First occurrence start'), {
      target: { value: '2027-02-05T08:00' },
    });
    expect(
      screen.getByText(
        'Moving the first inspection from Feb 1, 2027 to Feb 5, 2027. The Customer must accept the updated quote.',
      ),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Add custom item'), {
      target: { value: 'Bridge deck scan' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }));
    fireEvent.change(screen.getByLabelText('Price (VND)'), {
      target: { value: '11000000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save quote' }));

    expect(mutateAsync).toHaveBeenCalledWith({
      scopeSnapshot: 'Bridge survey',
      firstOccurrenceStartAt: '2027-02-05T01:00:00.000Z',
      firstOccurrenceEndAt: '2027-02-05T03:00:00.000Z',
      pricePerOccurrenceVnd: 11000000,
      requiredDroneFeatureCodes: [],
      inspectionItems: ['Bridge deck scan'],
      lineItems: [{ itemLabel: 'Bridge deck scan', quantity: 1, unitPriceVnd: 11000000 }],
    });
  });

  it('saves a recurring quote without checking any Inspector license', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Platform Manager',
      email: 'manager@test.local',
    });
    const mutateAsync = vi.fn().mockResolvedValue({ id: 'req-recurring-expiry', status: 'QUOTED' });
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [
        {
          id: 'req-recurring-expiry',
          ownerCustomerId: 'org-1',
          assetId: 'asset-1',
          assignedManagerId: 'manager-1',
          description: 'Recurring bridge survey',
          requestedFrom: '2026-12-04',
          requestedUntil: '2028-06-04',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'RECURRING',
          recurrenceUnit: 'MONTH',
          recurrenceInterval: 6,
          occurrenceCount: 4,
          recurrenceEndDate: null,
          status: 'OPEN',
          acceptedQuoteId: null,
          acceptedAt: null,
          acceptedByUserId: null,
          acceptedTermsSnapshot: null,
          contractFileName: null,
          contractContentType: null,
          contractSizeBytes: null,
          contractUploadedAt: null,
          createdAt: '2026-11-11T00:00:00Z',
          currentQuote: null,
          occurrences: [],
          messages: [],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);
    vi.spyOn(contractsHook, 'useIssueServiceQuote').mockReturnValue({
      mutateAsync,
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'usePartnerInspectors').mockReturnValue({
      data: [{
        id: 'p-insp-1',
        fullName: 'Partner Alice',
        partnerOrganizationId: 'partner-org',
        licenseExpiresAt: '2028-06-04T01:00:00Z',
      }],
      isPending: false,
    } as any);

    renderPage();
    openTrackProgress();

    // A short-lived pilot license no longer blocks quote preparation: the assigned Inspector's
    // suitability for every occurrence is enforced when dispatch assigns the pair.
    expect(
      screen.queryByText('Pilot license expires before the last planned inspection.'),
    ).toBeNull();

    fireEvent.change(screen.getByLabelText('Add custom item'), {
      target: { value: 'Periodic deck audit' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }));
    fireEvent.change(screen.getByLabelText('Price (VND)'), {
      target: { value: '11000000' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save quote' }));
    expect(mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        scopeSnapshot: 'Recurring bridge survey',
        pricePerOccurrenceVnd: 11000000,
      }),
    );
  });

  it('blocks users without customer, manager, or admin role', () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['INSPECTOR'],
      userId: 'inspector-1',
      userName: 'Inspector One',
      email: 'inspector@test.local',
    });
    renderPage();
    expect(
      screen.getByText(/Service requests are available to Customer and Manager accounts\./),
    ).toBeTruthy();
  });

  it.each([
    [0, 'The current deposit rate is 0%. No deposit payment is required after signing the paper contract.'],
    [25.5, 'After signing the paper contract, a 25.5% non-refundable upfront online deposit (3,825,000 ₫) via Sepay VietQR or VNPay is required to unlock dispatch.'],
    [undefined, 'The deposit rate will be confirmed when you accept the quote.'],
  ] as const)('shows the current deposit policy (%s) and accepts the current quote', (rate, description) => {
    const mutateAsync = vi.fn().mockResolvedValue({ id: 'req-1', status: 'ACCEPTED' });
    vi.spyOn(contractsHook, 'useContractDepositPolicy').mockReturnValue({
      data: rate === undefined ? undefined : { depositRate: rate },
    } as ReturnType<typeof contractsHook.useContractDepositPolicy>);
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [
        {
          id: 'req-quoted',
          ownerCustomerId: 'org-1',
          assetId: 'asset-1',
          description: 'Crack check',
          requestedFrom: '2026-11-01',
          requestedUntil: '2026-11-10',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: 'QUOTED',
          depositRate: 30,
          acceptedQuoteId: null,
          acceptedAt: null,
          acceptedByUserId: null,
          acceptedTermsSnapshot: null,
          contractFileName: null,
          contractContentType: null,
          contractSizeBytes: null,
          contractUploadedAt: null,
          createdAt: '2026-10-29T00:00:00Z',
          currentQuote: {
            id: 'quote-2',
            scopeSnapshot: 'Revised scope',
            firstOccurrenceStartAt: '2026-11-02T01:00:00Z',
            firstOccurrenceEndAt: '2026-11-02T03:00:00Z',
            inspectorId: 'insp-1',
            droneId: 'drone-1',
            pricePerOccurrenceVnd: 15000000,
            pricePerOccurrenceUsd: 600,
            issuedByUserId: 'mgr-1',
            createdAt: '2026-10-29T02:00:00Z',
            updatedAt: '2026-10-29T02:00:00Z',
            updatedByUserId: 'mgr-1',
            rowVersion: 2,
          },
          occurrences: [],
          messages: [],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);
    vi.spyOn(contractsHook, 'useAcceptServiceQuote').mockReturnValue({
      mutateAsync,
      isPending: false,
    } as any);

    renderPage();
    openTrackProgress();
    expect(screen.getByText('Request submitted')).toBeTruthy();
    expect(screen.getByText('Review quote')).toBeTruthy();
    expect(screen.getByText('Sign contract')).toBeTruthy();
    expect(screen.getByText('Preparing schedule')).toBeTruthy();
    expect(screen.queryByText('Customer creates inspection request')).toBeNull();
    expect(screen.getByText('Current quote')).toBeTruthy();
    expect(screen.getByText('Revised scope')).toBeTruthy();
    expect(screen.getByText(description)).toBeTruthy();
    expect(screen.queryByText(/a 30% non-refundable upfront online deposit/)).toBeNull();
    const acceptBtn = screen.getByRole('button', { name: 'Accept quote' });
    expect(acceptBtn).toBeTruthy();
    fireEvent.click(acceptBtn);
    expect(screen.getByText('Confirm Quote Acceptance')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Accept quote' }));
    expect(mutateAsync).toHaveBeenCalledWith(2);
  });

  it('allows manager to assign an occurrence filtering drones by the selected inspector', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Platform Manager',
      email: 'manager@test.local',
    });
    const mutateAsync = vi.fn().mockResolvedValue({ id: 'req-signed', status: 'ASSIGNED' });
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [
        {
          id: 'req-signed',
          assignedManagerId: 'manager-1',
          ownerCustomerId: 'org-1',
          assetId: 'asset-1',
          description: 'Bridge survey',
          requestedFrom: '2026-11-01',
          requestedUntil: '2026-11-10',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: 'CONTRACT_SIGNED',
          acceptedQuoteId: 'quote-1',
          acceptedAt: '2026-10-30T00:00:00Z',
          acceptedByUserId: 'cust-1',
          acceptedTermsSnapshot: { pricePerOccurrenceVnd: 11000000 },
          contractFileName: 'signed.pdf',
          contractContentType: 'application/pdf',
          contractSizeBytes: 1024,
          contractUploadedAt: '2026-10-30T00:00:00Z',
          createdAt: '2026-10-29T00:00:00Z',
          currentQuote: null,
          occurrences: [
            {
              id: 'occ-1',
              occurrenceIndex: 1,
              plannedStartAt: '2026-11-02T01:00:00Z',
              plannedEndAt: '2026-11-02T03:00:00Z',
              status: 'PENDING_ASSIGNMENT',
              inspectorId: null,
              droneId: null,
              inspectionId: null,
              assignedAt: null,
              invoice: {
                totalPrice: 11000000,
                commissionRate: 15,
                reportAcceptedAt: null,
              },
              payment: {
                status: 'PENDING',
                gatewayOrderCode: null,
                method: null,
                reference: null,
                confirmedAt: null,
              },
              payout: {
                inspectorId: null,
                status: 'PENDING',
                reference: null,
                recordedAt: null,
              },
            },
          ],
          messages: [],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);
    vi.spyOn(contractsHook, 'usePartnerInspectors').mockReturnValue({
      data: [{ id: 'p-insp-1', fullName: 'Partner Alice', licenseExpiresAt: null }],
    } as any);
    vi.spyOn(contractsHook, 'usePartnerDrones').mockReturnValue({
      data: [
        { id: 'p-drone-1', inspectorOwnerId: 'p-insp-1', serialNumber: 'DRONE-001', model: 'M300' },
        { id: 'p-drone-2', inspectorOwnerId: 'p-insp-2', serialNumber: 'DRONE-002', model: 'M30T' },
      ],
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useAssignServiceOccurrence').mockReturnValue({
      mutateAsync,
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useEvaluatePartnerCandidates').mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue([makeEligibleCandidate()]),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'usePartnerCapabilities').mockReturnValue({ data: [], isPending: false } as any);

    renderPage();
    openTrackProgress();
    expect(screen.getByText('Scheduled flight & assignment')).toBeTruthy();
    expect(screen.getByText('Inspection flight')).toBeTruthy();
    expect(screen.queryByText(/occurrences/i)).toBeNull();
    const assignButton = screen.getByRole('button', { name: 'Assign occurrence' });
    expect(assignButton.hasAttribute('disabled')).toBe(true);
    expect(screen.queryByLabelText('Inspector')).toBeNull();
    expect(screen.queryByLabelText('Drone')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Find eligible partners' }));
    expect(await screen.findByText('Select partner Inspector and drone')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    fireEvent.click(screen.getByRole('button', { name: 'Assign occurrence' }));
    expect(mutateAsync).toHaveBeenCalledWith({
      plannedStartAt: '2026-11-02T01:00:00.000Z',
      plannedEndAt: '2026-11-02T03:00:00.000Z',
      inspectorId: 'p-insp-1',
      droneId: 'p-drone-1',
    });
  });

  it('restores the selection step from the URL and returns to the form via browser back', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Platform Manager',
      email: 'manager@test.local',
    });
    const evaluateMutate = vi.fn().mockResolvedValue([
      {
        inspectorId: 'p-insp-1',
        droneId: 'p-drone-1',
        inspectorName: 'Partner Alice',
        inspectorAvatarUrl: null,
        droneSerialNumber: 'DRONE-001',
        droneModel: 'Matrice 350 RTK',
        droneHasImage: false,
        droneFeatureCodes: ['THERMAL_CAMERA'],
        eligibility: 'PASS',
        capabilityFit: 'MATCH',
        hardGates: [{ code: 'INSPECTOR_ACTIVE_PARTNER', status: 'PASS', explanation: 'Active partner.' }],
        capabilityChecks: [{ code: 'THERMAL_CAMERA', status: 'MATCH', explanation: 'Declared.' }],
        disclaimer: 'Advisory only.',
      },
    ]);
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [{
        id: 'req-1',
        ownerCustomerId: 'org-1',
        assetId: 'asset-1',
        assignedManagerId: 'manager-1',
        description: 'Crack check',
        requestedFrom: '2026-11-01',
        requestedUntil: '2026-11-10',
        timezone: 'Asia/Ho_Chi_Minh',
        windowStart: '08:00',
        windowEnd: '17:00',
        requestType: 'ONE_TIME',
        recurrenceUnit: null,
        recurrenceInterval: null,
        occurrenceCount: null,
        recurrenceEndDate: null,
        status: 'OPEN',
        acceptedQuoteId: null,
        acceptedAt: null,
        acceptedByUserId: null,
        acceptedTermsSnapshot: null,
        contractFileName: null,
        contractContentType: null,
        contractSizeBytes: null,
        contractUploadedAt: null,
        createdAt: '2026-10-29T00:00:00Z',
        currentQuote: null,
        occurrences: [],
        messages: [],
      }],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({ data: undefined, isFetching: false } as any);
    vi.spyOn(contractsHook, 'useEvaluatePartnerCandidates').mockReturnValue({
      mutateAsync: evaluateMutate,
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'usePartnerCapabilities').mockReturnValue({
      data: [
        { code: 'THERMAL_CAMERA', nameVi: 'Camera nhiệt', nameEn: 'Thermal Camera', displayOrder: 1 },
        { code: 'RTK_POSITIONING', nameVi: 'Định vị RTK', nameEn: 'RTK Positioning', displayOrder: 2 },
      ],
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useCreateServiceRequest').mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue({ id: 'req-new' }),
      isPending: false,
    } as any);

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/manager/contracts?requestId=req-1&step=quote-pair']}>
          <ContractsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // A restored step URL with no in-memory evaluation must fall back to the quote form;
    // candidate evaluation is backend-authoritative and is never read from the URL.
    expect(await screen.findByLabelText('Quoted scope')).toBeTruthy();
    expect(screen.queryByText('Request review')).toBeNull();
    expect(container.textContent).not.toContain('Select partner Inspector and drone');
    expect(evaluateMutate).not.toHaveBeenCalled();
  });

  it('shows asset, location, customer, and unclaimed status in Manager outer overview dialog', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Platform Manager',
      email: 'manager@test.local',
    });
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [
        {
          id: 'req-open-1',
          ownerCustomerId: 'customer-1',
          ownerCustomerName: 'Saigon Tower Co.',
          assetId: 'asset-1',
          assetName: 'Saigon Tower',
          assetCode: 'ST-01',
          assetLocationText: 'District 1, HCMC',
          description: 'Facade crack inspection',
          requestedFrom: '2026-12-20',
          requestedUntil: '2026-12-20',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: 'OPEN',
          assignedManagerId: null,
          canClaim: true,
          acceptedQuoteId: null,
          acceptedAt: null,
          acceptedByUserId: null,
          acceptedTermsSnapshot: null,
          contractFileName: null,
          contractContentType: null,
          contractSizeBytes: null,
          contractUploadedAt: null,
          createdAt: '2026-11-20T00:00:00Z',
          currentQuote: null,
          occurrences: [],
          messages: [],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({ data: undefined, isFetching: false } as any);

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Actions for service request' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Overview' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Saigon Tower · ST-01');
    expect(dialog.textContent).toContain('District 1, HCMC');
    expect(dialog.textContent).toContain('Saigon Tower Co.');
    expect(dialog.textContent).toContain('Unclaimed');
  });

  it('shows asset, quote price, review alert, and waiting manager notice in Customer outer overview dialog', async () => {
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [
        {
          id: 'req-quoted-1',
          ownerCustomerId: 'customer-1',
          assetId: 'asset-1',
          assetName: 'Bridge 1',
          assetCode: 'BR-1',
          assetLocationText: 'Can Tho',
          description: 'Quarterly bridge check',
          requestedFrom: '2026-12-20',
          requestedUntil: '2026-12-20',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: 'QUOTED',
          assignedManagerId: null,
          serviceManager: null,
          acceptedQuoteId: null,
          acceptedAt: null,
          acceptedByUserId: null,
          acceptedTermsSnapshot: null,
          contractFileName: null,
          contractContentType: null,
          contractSizeBytes: null,
          contractUploadedAt: null,
          createdAt: '2026-11-20T00:00:00Z',
          currentQuote: {
            id: 'q-1',
            scopeSnapshot: 'Bridge inspection',
            firstOccurrenceStartAt: '2026-12-20T01:00:00Z',
            firstOccurrenceEndAt: '2026-12-20T03:00:00Z',
            inspectorId: '',
            droneId: '',
            pricePerOccurrenceVnd: 1500000,
            pricePerOccurrenceUsd: 60,
            issuedByUserId: 'manager-1',
            createdAt: '2026-11-20T00:00:00Z',
            updatedAt: '2026-11-20T00:00:00Z',
            updatedByUserId: 'manager-1',
            rowVersion: 1,
            requiredDroneFeatureCodes: [],
          },
          occurrences: [],
          messages: [],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({ data: undefined, isFetching: false } as any);

    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Actions for service request' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Overview' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Bridge 1 · BR-1');
    expect(dialog.textContent).toContain('Can Tho');
    expect(dialog.textContent).toContain('1,500,000 VND / occurrence');
    expect(dialog.textContent).toContain('Quote ready for review — open Track progress to review and accept.');
    expect(dialog.textContent).toContain('Waiting for a Service Manager to claim this request.');
  });

  it('lets a manager pick checkpoints from catalog, category templates, and custom items directly into the itemized quote', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Manager One',
      email: 'manager@test.local',
    });
    const saveCheckpoints = vi.fn().mockResolvedValue({
      id: 'req-1',
      inspectionItems: ['Deck joints'],
    });
    vi.spyOn(contractsHook, 'useUpdateServiceRequestInspectionItems').mockReturnValue({
      mutateAsync: saveCheckpoints,
      isPending: false,
    } as any);
    const saveQuote = vi.fn().mockResolvedValue({
      id: 'req-1',
      status: 'QUOTED',
    });
    vi.spyOn(contractsHook, 'useIssueServiceQuote').mockReturnValue({
      mutateAsync: saveQuote,
      isPending: false,
    } as any);
    vi.spyOn(assetsHook, 'useAsset').mockReturnValue({
      data: {
        id: 'asset-1',
        name: 'Skyline Office Tower',
        code: 'BLD-1',
        status: 'ACTIVE',
        categoryId: 'cat-1',
        inspectionItems: ['Deck joints', 'Drainage channels'],
      },
      isPending: false,
      isError: false,
      error: null,
    } as any);
    vi.spyOn(catalogHook, 'useChecklistTemplates').mockReturnValue({
      data: [
        {
          id: 'tpl-1',
          templateType: 'CATEGORY_INSPECTION_ITEM',
          categoryId: 'cat-1',
          label: 'Anchor bolts',
          sortOrder: 1,
          active: true,
          required: true,
          defaultUnitPriceVnd: 1500000,
        },
        {
          id: 'tpl-2',
          templateType: 'CATEGORY_INSPECTION_ITEM',
          categoryId: 'cat-1',
          label: 'Retired template',
          sortOrder: 2,
          active: false,
          required: false,
          defaultUnitPriceVnd: 900000,
        },
        {
          id: 'tpl-3',
          templateType: 'CATEGORY_INSPECTION_ITEM',
          categoryId: 'cat-1',
          label: ' Deck joints ',
          sortOrder: 3,
          active: true,
          required: false,
          defaultUnitPriceVnd: 1200000,
        },
      ],
      isPending: false,
    } as any);

    const request = {
      id: 'req-1',
      ownerCustomerId: 'org-1',
      assetId: 'asset-1',
      description: 'Building exterior survey',
      requestedFrom: '2027-02-01',
      requestedUntil: '2027-02-01',
      timezone: 'Asia/Ho_Chi_Minh',
      windowStart: '08:00',
      windowEnd: '17:00',
      requestType: 'ONE_TIME',
      recurrenceUnit: null,
      recurrenceInterval: null,
      occurrenceCount: null,
      recurrenceEndDate: null,
      status: 'OPEN',
      acceptedQuoteId: null,
      acceptedAt: null,
      acceptedByUserId: null,
      acceptedTermsSnapshot: null,
      contractFileName: null,
      contractContentType: null,
      contractSizeBytes: null,
      contractUploadedAt: null,
      createdAt: '2026-10-12T00:00:00Z',
      assignedManagerId: 'manager-1',
      currentQuote: null,
      inspectionItems: [],
      occurrences: [],
      messages: [],
    };
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [request],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: request,
      isFetching: false,
    } as any);

    renderPage();
    openTrackProgress();

    expect(screen.queryByRole('button', { name: 'Configure items' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pick from catalog' }));
    expect(await screen.findAllByRole('button', { name: /^deck joints$/i })).toHaveLength(1);
    expect(screen.getByText('1,200,000 ₫')).toBeTruthy();
    expect(screen.getByText('1,500,000 ₫')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Retired template' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Deck joints' }));
    fireEvent.click(screen.getByRole('button', { name: 'Anchor bolts' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));

    fireEvent.change(await screen.findByLabelText('Add custom item'), {
      target: { value: 'Thermal roof sweep' },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Add item' }));

    const unitPriceInputs = screen.getAllByLabelText('Price (VND)') as HTMLInputElement[];
    expect(unitPriceInputs).toHaveLength(3);
    expect(unitPriceInputs[0]!.value).toBe('1200000');
    expect(unitPriceInputs[1]!.value).toBe('1500000');
    expect(unitPriceInputs[2]!.value).toBe('');

    fireEvent.change(unitPriceInputs[2]!, { target: { value: '800000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save quote' }));

    await waitFor(() =>
      expect(saveQuote).toHaveBeenCalledWith(
        expect.objectContaining({
          pricePerOccurrenceVnd: 3500000,
          inspectionItems: ['Deck joints', 'Anchor bolts', 'Thermal roof sweep'],
          lineItems: [
            { itemLabel: 'Deck joints', quantity: 1, unitPriceVnd: 1200000 },
            { itemLabel: 'Anchor bolts', quantity: 1, unitPriceVnd: 1500000 },
            { itemLabel: 'Thermal roof sweep', quantity: 1, unitPriceVnd: 800000 },
          ],
        }),
      ),
    );
    expect(saveCheckpoints).not.toHaveBeenCalled();
  });

  it('opens inspector profile and partner drone detail dialogs when clicked on an assigned flight', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Platform Manager',
      email: 'manager@test.local',
    });
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [{
        id: 'req-assigned',
        assignedManagerId: 'manager-1',
        ownerCustomerId: 'org-1',
        assetId: 'asset-1',
        description: 'Highlands survey',
        requestedFrom: '2026-12-13',
        requestedUntil: '2026-12-13',
        timezone: 'Asia/Ho_Chi_Minh',
        windowStart: '08:00',
        windowEnd: '10:00',
        requestType: 'ONE_TIME',
        recurrenceUnit: null,
        recurrenceInterval: null,
        occurrenceCount: null,
        recurrenceEndDate: null,
        status: 'ASSIGNED',
        acceptedQuoteId: 'quote-1',
        acceptedAt: '2026-11-20T00:00:00Z',
        acceptedByUserId: 'cust-1',
        acceptedTermsSnapshot: null,
        contractFileName: 'contract.pdf',
        contractContentType: 'application/pdf',
        contractSizeBytes: 1024,
        contractUploadedAt: '2026-11-20T00:00:00Z',
        createdAt: '2026-11-19T00:00:00Z',
        currentQuote: null,
        occurrences: [{
          id: 'occ-1',
          occurrenceIndex: 1,
          plannedStartAt: '2026-12-13T01:00:00Z',
          plannedEndAt: '2026-12-13T03:00:00Z',
          status: 'ASSIGNED',
          inspectorId: 'p-insp-1',
          droneId: 'p-drone-1',
          inspectionId: 'insp-9',
          assignedAt: '2026-11-20T01:00:00Z',
          assignmentStatus: 'ACCEPTED',
          paymentStatus: 'PAID',
          totalPrice: 12000000,
        }],
        messages: [],
      }],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({ data: undefined, isFetching: false } as any);
    vi.spyOn(contractsHook, 'usePartnerInspectors').mockReturnValue({
      data: [{ id: 'p-insp-1', fullName: 'Partner Alice', licenseExpiresAt: null, avatarUrl: null }],
    } as any);
    vi.spyOn(contractsHook, 'usePartnerDrones').mockReturnValue({
      data: [{ id: 'p-drone-1', inspectorOwnerId: 'p-insp-1', serialNumber: 'DJI-M30T-SG-0002', model: 'DJI Matrice 30T', hasImage: false }],
      isPending: false,
    } as any);
    vi.spyOn(mf1ReviewApi, 'droneHistory').mockResolvedValue([{
      id: 'app-1',
      inspectorUserId: 'p-insp-1',
      inspectorFullName: 'Partner Alice',
      serialNumber: 'DJI-M30T-SG-0002',
      model: 'DJI Matrice 30T',
      manufacturer: 'DJI',
      registrationNumber: 'VN-DR-0002',
      registrationFileKey: 'reg.pdf',
      registrationExpiresAt: '2027-12-31T00:00:00Z',
      ownershipFileKey: 'own.pdf',
      maxAltitudeMeters: 120,
      maxWindResistanceMps: 15,
      hasThermalCamera: true,
      hasRtk: true,
      status: 'APPROVED',
      reviewNote: null,
      droneId: 'p-drone-1',
      createdAt: '2026-11-01T00:00:00Z',
    }]);
    const getInspectorSpy = vi.spyOn(inspectorProfileApi, 'get').mockResolvedValue({
      userId: 'p-insp-1',
      email: 'alice@test.local',
      fullName: 'Partner Alice',
      phoneNumber: '0901234567',
      roles: ['INSPECTOR'],
    } as any);
    vi.spyOn(inspectorProfileApi, 'listFlightLogs').mockResolvedValue([]);

    renderPage();
    openTrackProgress();

    fireEvent.click(screen.getByRole('button', { name: 'DJI Matrice 30T (DJI-M30T-SG-0002)' }));
    expect(await screen.findByText('VN-DR-0002')).toBeTruthy();
    expect(screen.getByText('120 m')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]!);

    fireEvent.click(screen.getByRole('button', { name: 'Partner Alice' }));
    await waitFor(() => expect(getInspectorSpy).toHaveBeenCalledWith('p-insp-1'));
    const inspectorDialog = await screen.findByRole('dialog');
    await waitFor(() => expect(inspectorDialog.textContent).toContain('alice@test.local'));
    expect(inspectorDialog.textContent).toContain('0901234567');
    expect(inspectorDialog.textContent).toContain('p-insp-1');
    expect(within(inspectorDialog).queryAllByRole('textbox')).toHaveLength(0);
    expect(within(inspectorDialog).queryByRole('button', { name: /save|edit|approve|reject/i })).toBeNull();
  });

  it('paginates service requests across pages when more than ten exist', () => {
    const manyRequests = Array.from({ length: 12 }, (_, index) => ({
      id: `req-${index + 1}`,
      ownerCustomerId: 'customer-1',
      ownerCustomerName: 'Skyview Co.',
      assetId: 'asset-1',
      assetName: `Bridge ${String(index + 1).padStart(2, '0')}`,
      assetCode: `BR-${String(index + 1).padStart(2, '0')}`,
      assetLocationText: 'HCMC',
      description: `Inspection Request ${String(index + 1).padStart(2, '0')}`,
      requestedFrom: '2026-12-20',
      requestedUntil: '2026-12-20',
      timezone: 'Asia/Ho_Chi_Minh',
      windowStart: '08:00',
      windowEnd: '17:00',
      requestType: 'ONE_TIME' as const,
      recurrenceUnit: null,
      recurrenceInterval: null,
      occurrenceCount: null,
      recurrenceEndDate: null,
      status: 'OPEN',
      assignedManagerId: null,
      canClaim: false,
      acceptedQuoteId: null,
      acceptedAt: null,
      acceptedByUserId: null,
      acceptedTermsSnapshot: null,
      contractFileName: null,
      contractContentType: null,
      contractSizeBytes: null,
      contractUploadedAt: null,
      createdAt: '2026-11-20T00:00:00Z',
      currentQuote: null,
      occurrences: [],
      messages: [],
    }));

    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: manyRequests,
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({ data: undefined, isFetching: false } as any);

    renderPage();

    expect(screen.getByText('Showing 1–10 of 12')).toBeTruthy();
    expect(screen.getByText('Bridge 01')).toBeTruthy();
    expect(screen.queryByText('Bridge 11')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Go to page 2' }));

    expect(screen.getByText('Showing 11–12 of 12')).toBeTruthy();
    expect(screen.getByText('Bridge 11')).toBeTruthy();
    expect(screen.queryByText('Bridge 01')).toBeNull();
  });

  it('uses Admin-configured minimumLeadDays in CreateRequestDialog when scheduling policy returns a custom value', () => {
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);
    vi.spyOn(contractsHook, 'useCreateServiceRequest').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequestSchedulingPolicy').mockReturnValue({
      data: { minimumLeadDays: 10 },
      isPending: false,
      isError: false,
    } as any);

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'New service request' }));
    expect(screen.getByRole('dialog', { name: 'Create inspection request' })).toBeTruthy();
    expect(screen.getByText(/Select a date at least 10 days from today\. Earliest date:/)).toBeTruthy();
  });

  it('shows ready vs active-request assets inline inside CreateRequestDialog and lets the user pick a ready asset', () => {
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [
        {
          id: 'req-busy',
          ownerCustomerId: 'org-1',
          assetId: 'asset-busy',
          description: 'Busy bridge',
          requestedFrom: '2026-12-10',
          requestedUntil: '2026-12-10',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: 'OPEN',
          acceptedQuoteId: null,
          acceptedAt: null,
          acceptedByUserId: null,
          acceptedTermsSnapshot: null,
          contractFileName: null,
          contractContentType: null,
          contractSizeBytes: null,
          contractUploadedAt: null,
          createdAt: '2026-11-14T00:00:00Z',
          currentQuote: null,
          occurrences: [],
          messages: [],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(assetsHook, 'useAssets').mockReturnValue({
      data: {
        items: [
          {
            id: 'asset-busy',
            code: 'AST-BUSY',
            name: 'Busy Solar Plant',
            status: 'ACTIVE',
            locationText: 'Binh Duong',
            structureHeightMeters: 12,
            footprintAreaSquareMeters: 5000,
          },
          {
            id: 'asset-ready',
            code: 'AST-READY',
            name: 'Ready Bridge',
            status: 'ACTIVE',
            locationText: 'Thu Duc, HCMC',
            structureHeightMeters: 28,
            footprintAreaSquareMeters: 1200,
          },
        ],
      },
      isPending: false,
      isError: false,
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);
    vi.spyOn(contractsHook, 'useCreateServiceRequest').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'New service request' }));

    const assetGroup = screen.getByRole('radiogroup', { name: 'Asset / structure' });
    const [firstRadio, secondRadio] = within(assetGroup).getAllByRole('radio');
    expect(firstRadio).toBeTruthy();
    expect(secondRadio).toBeTruthy();
    if (!firstRadio || !secondRadio) throw new Error('Expected two asset options');
    // Ready asset sorts first and can be selected; busy asset is disabled with its active status.
    expect(firstRadio.textContent).toContain('AST-READY');
    expect(firstRadio.hasAttribute('disabled')).toBe(false);
    expect(secondRadio.textContent).toContain('AST-BUSY');
    expect(secondRadio.hasAttribute('disabled')).toBe(true);
    expect(secondRadio.textContent).toContain('Open');

    fireEvent.click(firstRadio);
    expect(firstRadio.getAttribute('aria-checked')).toBe('true');
  });

  it('does not expose cash remittance audit menu actions for Admin on online-only deposits', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['ADMIN'],
      userId: 'admin-1',
      userName: 'Platform Admin',
      email: 'admin@test.local',
    });
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [
        {
          id: 'req-online-dep',
          ownerCustomerId: 'org-1',
          assetId: 'asset-1',
          description: 'Online deposit bridge',
          requestedFrom: '2026-12-10',
          requestedUntil: '2026-12-10',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: 'CONTRACT_SIGNED',
          acceptedQuoteId: 'quote-1',
          acceptedAt: '2026-11-28T00:00:00Z',
          acceptedByUserId: 'cust-1',
          acceptedTermsSnapshot: { pricePerOccurrenceVnd: 10000000 },
          contractFileName: 'signed.pdf',
          contractContentType: 'application/pdf',
          contractSizeBytes: 1024,
          contractUploadedAt: '2026-11-28T01:00:00Z',
          depositRate: 30,
          depositStatus: 'PAID',
          depositAmount: 3000000,
          depositMethod: 'SEPAY',
          depositReference: 'SP-ONLINE-01',
          depositReceiptFileName: 'contract-deposit-receipt-req-onli.pdf',
          depositConfirmedAt: '2026-11-29T08:00:00Z',
          createdAt: '2026-11-27T00:00:00Z',
          currentQuote: null,
          assignedManagerId: 'manager-1',
          occurrences: [],
          messages: [],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(assetsHook, 'useAssets').mockReturnValue({
      data: {
        items: [{ id: 'asset-1', code: 'AST-1', name: 'Bridge Alpha', status: 'ACTIVE' }],
      },
      isPending: false,
      isError: false,
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Actions for service request' }));
    expect(screen.queryByRole('menuitem', { name: /Audit deposit & cash remittance/i })).toBeNull();
    expect(screen.getByRole('menuitem', { name: /Unassign manager/i })).toBeTruthy();
  });

  it.each(['CUSTOMER', 'MANAGER', 'ADMIN'] as const)('filters cancelled service requests for %s', async (role) => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: [role],
      userId: 'manager-1',
      userName: 'Platform Manager',
      email: 'manager@test.local',
    });
    vi.spyOn(contractsHook, 'useCreateServiceRequest').mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [
        {
          id: 'req-cancelled',
          ownerCustomerId: 'org-1',
          assetId: 'asset-1',
          description: 'Cancelled after assign',
          requestedFrom: '2026-12-10',
          requestedUntil: '2026-12-10',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '08:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: role === 'ADMIN' ? 'CANCELLED' : 'ASSIGNED',
          acceptedQuoteId: 'quote-1',
          acceptedAt: '2026-11-28T00:00:00Z',
          acceptedByUserId: 'cust-1',
          acceptedTermsSnapshot: { pricePerOccurrenceVnd: 10000000 },
          contractFileName: 'signed.pdf',
          contractContentType: 'application/pdf',
          contractSizeBytes: 1024,
          contractUploadedAt: '2026-11-28T01:00:00Z',
          depositRate: 30,
          depositStatus: 'PAID',
          depositAmount: 3000000,
          depositMethod: 'SEPAY',
          createdAt: '2026-11-27T00:00:00Z',
          currentQuote: null,
          assignedManagerId: 'manager-1',
          occurrences: role === 'ADMIN' ? [] : [
            {
              id: 'occ-c1',
              occurrenceIndex: 1,
              plannedStartAt: '2026-12-10T01:00:00Z',
              plannedEndAt: '2026-12-10T03:00:00Z',
              status: 'CANCELLED',
              inspectorId: 'ins-1',
              droneId: 'dr-1',
              inspectionId: 'insp-1',
              assignedAt: '2026-11-29T01:00:00Z',
              totalPrice: 10000000,
            },
          ],
          messages: [],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(assetsHook, 'useAssets').mockReturnValue({
      data: {
        items: [{ id: 'asset-1', code: 'AST-1', name: 'Tower Cancelled', status: 'ACTIVE' }],
      },
      isPending: false,
      isError: false,
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);

    renderPage();
    expect(screen.getByText('Cancelled')).toBeTruthy();
    expect(screen.queryByText('Assigned')).toBeNull();

    fireEvent.mouseDown(screen.getByRole('combobox'));
    const options = within(await screen.findByRole('listbox'));
    expect(options.getAllByRole('option').map((option) => option.textContent)).toEqual([
      'All statuses',
      'Open',
      'Quoted',
      'Contract Signed',
      'Assigned',
      'Cancelled',
    ]);
    fireEvent.click(options.getByRole('option', { name: 'Cancelled' }));
    expect(screen.getByText('Cancelled after assign')).toBeTruthy();

    fireEvent.mouseDown(screen.getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: 'Assigned' }));
    expect(screen.queryByText('Cancelled after assign')).toBeNull();
  });

  it('lets a manager replace the signed contract scan before dispatch and locks replacement once dispatched', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Platform Manager',
      email: 'manager@test.local',
    });
    const uploadMutateAsync = vi.fn().mockResolvedValue({ id: 'req-1', status: 'CONTRACT_SIGNED' });
    vi.spyOn(contractsHook, 'useUploadSignedContract').mockReturnValue({
      mutateAsync: uploadMutateAsync,
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useDownloadSignedContract').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useCreateDepositSepayLink').mockReturnValue({
      data: undefined,
      mutateAsync: vi.fn(),
      isPending: false,
      reset: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useMockConfirmDepositSepay').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useCreateDepositVnPayUrl').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useCancelUnpaidDepositOrder').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(assetsHook, 'useAssets').mockReturnValue({
      data: { items: [{ id: 'asset-1', code: 'AST-1', name: 'Bridge A', status: 'ACTIVE' }] },
      isPending: false,
      isError: false,
    } as any);

    const baseRequest = {
      id: 'req-1',
      ownerCustomerId: 'org-1',
      assetId: 'asset-1',
      description: 'Pre-dispatch contract replace',
      requestedFrom: '2026-12-10',
      requestedUntil: '2026-12-10',
      timezone: 'Asia/Ho_Chi_Minh',
      windowStart: '08:00',
      windowEnd: '17:00',
      requestType: 'ONE_TIME',
      recurrenceUnit: null,
      recurrenceInterval: null,
      occurrenceCount: null,
      recurrenceEndDate: null,
      status: 'CONTRACT_SIGNED',
      acceptedQuoteId: 'quote-1',
      acceptedAt: '2026-11-28T00:00:00Z',
      acceptedByUserId: 'cust-1',
      acceptedTermsSnapshot: { pricePerOccurrenceVnd: 10000000 },
      contractFileName: 'initial-contract.pdf',
      contractContentType: 'application/pdf',
      contractSizeBytes: 1024,
      contractUploadedAt: '2026-11-28T01:00:00Z',
      depositRate: 30,
      depositStatus: 'PENDING',
      depositAmount: 3000000,
      createdAt: '2026-11-27T00:00:00Z',
      currentQuote: null,
      assignedManagerId: 'manager-1',
      occurrences: [
        {
          id: 'occ-1',
          occurrenceIndex: 1,
          plannedStartAt: '2026-12-10T01:00:00Z',
          plannedEndAt: '2026-12-10T03:00:00Z',
          status: 'PENDING_ASSIGNMENT',
          inspectorId: null,
          droneId: null,
          inspectionId: null,
          totalPrice: 10000000,
        },
      ],
      messages: [],
    };

    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [baseRequest],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);

    const view = renderPage();
    openTrackProgress();
    const scanActionsButton = screen.getByRole('button', { name: 'More signed scan actions' });
    expect(scanActionsButton).toBeTruthy();
    fireEvent.click(scanActionsButton);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Replace signed scan' }));

    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const replacement = new File(['%PDF-1.4\n%%EOF'], 'replacement-contract.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(input, { target: { files: [replacement] } });
    fireEvent.click(screen.getByRole('button', { name: 'Upload replacement scan' }));
    await waitFor(() => expect(uploadMutateAsync).toHaveBeenCalledWith(replacement));

    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [
        {
          ...baseRequest,
          occurrences: [
            {
              ...baseRequest.occurrences[0],
              status: 'ASSIGNED',
              inspectorId: 'ins-1',
              droneId: 'dr-1',
              inspectionId: 'insp-1',
            },
          ],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    view.unmount();
    renderPage();
    openTrackProgress();
    expect(screen.queryByRole('button', { name: 'More signed scan actions' })).toBeNull();
  });

  it('clears CreateRequestDialog draft fields on Cancel while Close preserves them on reopen', async () => {
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);
    vi.spyOn(contractsHook, 'useCreateServiceRequest').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(assetsHook, 'useAssets').mockReturnValue({
      data: {
        items: [
          { id: 'asset-1', code: 'AST-1', name: 'Alpha Bridge', status: 'ACTIVE' },
          { id: 'asset-2', code: 'AST-2', name: 'Beta Tower', status: 'ACTIVE' },
          { id: 'asset-3', code: 'AST-3', name: 'Gamma Roof', status: 'ACTIVE' },
          { id: 'asset-4', code: 'AST-4', name: 'Delta Pier', status: 'ACTIVE' },
          { id: 'asset-5', code: 'AST-5', name: 'Epsilon Dam', status: 'ACTIVE' },
        ],
      },
      isPending: false,
      isError: false,
    } as any);

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'New service request' }));

    const dialog = screen.getByRole('dialog', { name: 'Create inspection request' });
    const searchInput = within(dialog).getByPlaceholderText('Search asset, code, or location…');
    fireEvent.change(searchInput, { target: { value: 'Alpha' } });

    const assetGroup = within(dialog).getByRole('radiogroup', { name: 'Asset / structure' });
    fireEvent.click(within(assetGroup).getByRole('radio'));

    fireEvent.click(within(dialog).getByRole('radio', { name: 'Recurring inspection' }));
    fireEvent.change(within(dialog).getByLabelText('Total planned inspections'), {
      target: { value: '6' },
    });

    fireEvent.click(within(dialog).getByRole('button', { name: 'First expected inspection date' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    const dayButton = screen
      .getAllByRole('button')
      .find((button) => button.getAttribute('aria-disabled') === 'false' && button.textContent === '15');
    if (!dayButton) throw new Error('Expected enabled calendar day 15');
    fireEvent.click(dayButton);

    expect(
      (within(dialog).getByLabelText('First expected inspection date') as HTMLInputElement).value,
    ).not.toBe('');
    expect(
      within(dialog).getByRole('button', { name: 'Submit service request' }).hasAttribute('disabled'),
    ).toBe(false);

    const closeButtons = within(dialog).getAllByRole('button', { name: 'Close' });
    expect(closeButtons.length).toBeGreaterThan(0);
    fireEvent.click(closeButtons[closeButtons.length - 1]!);
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Create inspection request' })).toBeNull(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'New service request' }));
    const reopenedDialog = screen.getByRole('dialog', { name: 'Create inspection request' });
    expect(
      (
        within(reopenedDialog).getByPlaceholderText(
          'Search asset, code, or location…',
        ) as HTMLInputElement
      ).value,
    ).toBe('Alpha');
    expect(
      within(reopenedDialog).getByRole('radio', { name: 'Recurring inspection' }).getAttribute('aria-checked'),
    ).toBe('true');
    expect(
      (within(reopenedDialog).getByLabelText('Total planned inspections') as HTMLInputElement).value,
    ).toBe('6');

    fireEvent.click(within(reopenedDialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Create inspection request' })).toBeNull(),
    );

    fireEvent.click(screen.getByRole('button', { name: 'New service request' }));
    const freshDialog = screen.getByRole('dialog', { name: 'Create inspection request' });
    expect(
      (
        within(freshDialog).getByPlaceholderText(
          'Search asset, code, or location…',
        ) as HTMLInputElement
      ).value,
    ).toBe('');
    const freshAssetRadios = within(
      within(freshDialog).getByRole('radiogroup', { name: 'Asset / structure' }),
    ).getAllByRole('radio');
    expect(freshAssetRadios.every((radio) => radio.getAttribute('aria-checked') === 'false')).toBe(
      true,
    );
    expect(
      within(freshDialog).getByRole('radio', { name: 'One-time inspection' }).getAttribute('aria-checked'),
    ).toBe('true');
    expect(
      (within(freshDialog).getByLabelText('Inspection date') as HTMLInputElement).value,
    ).toBe('');
    expect(
      within(freshDialog).getByRole('button', { name: 'Submit service request' }).hasAttribute('disabled'),
    ).toBe(true);

    fireEvent.click(within(freshDialog).getByRole('radio', { name: 'Recurring inspection' }));
    expect(
      (within(freshDialog).getByLabelText('Total planned inspections') as HTMLInputElement).value,
    ).toBe('4');
  });

  it('auto-opens the unclaimed request overview modal from a manager notification deep link and closes or claims cleanly', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Platform Manager',
      email: 'manager@test.local',
    });
    let claimed = false;
    const claimMutate = vi.fn().mockImplementation(async (requestId: string) => {
      claimed = true;
      return { id: requestId };
    });
    vi.spyOn(contractsHook, 'useClaimServiceRequest').mockReturnValue({
      mutateAsync: claimMutate,
      isPending: false,
    } as any);

    const buildOpenRequest = () => ({
      id: 'req-open-deep',
      ownerCustomerId: 'customer-1',
      ownerCustomerName: 'Skyview Corp',
      assetId: 'asset-1',
      assetName: 'FE12 Notif Building',
      assetCode: 'FE12-BLD-1',
      assetLocationText: 'District 2, HCMC',
      description: 'New rooftop inspection request',
      requestedFrom: '2027-03-10',
      requestedUntil: '2027-03-10',
      timezone: 'Asia/Ho_Chi_Minh',
      windowStart: '08:00',
      windowEnd: '17:00',
      requestType: 'ONE_TIME' as const,
      recurrenceUnit: null,
      recurrenceInterval: null,
      occurrenceCount: null,
      recurrenceEndDate: null,
      status: 'OPEN',
      assignedManagerId: claimed ? 'manager-1' : null,
      canClaim: !claimed,
      acceptedQuoteId: null,
      acceptedAt: null,
      acceptedByUserId: null,
      acceptedTermsSnapshot: null,
      contractFileName: null,
      contractContentType: null,
      contractSizeBytes: null,
      contractUploadedAt: null,
      createdAt: '2026-12-03T00:00:00Z',
      currentQuote: null,
      occurrences: [],
      messages: [],
    });

    vi.spyOn(contractsHook, 'useServiceRequests').mockImplementation(
      () =>
        ({
          data: [buildOpenRequest()],
          isPending: false,
          isError: false,
          error: null,
          refetch: vi.fn(),
        }) as any,
    );
    vi.spyOn(contractsHook, 'useServiceRequest').mockImplementation(
      (requestId?: string) =>
        ({
          data: requestId === 'req-open-deep' ? buildOpenRequest() : undefined,
          isFetching: false,
        }) as any,
    );

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const firstRender = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/manager/contracts?requestId=req-open-deep']}>
          <ContractsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('New rooftop inspection request');
    expect(dialog.textContent).toContain('FE12 Notif Building · FE12-BLD-1');
    expect(dialog.textContent).toContain('Skyview Corp');
    expect(dialog.textContent).toContain('Unclaimed');
    expect(within(dialog).getByRole('button', { name: 'Claim request' })).toBeTruthy();

    const closeButtons = within(dialog).getAllByRole('button', { name: 'Close' });
    expect(closeButtons.length).toBeGreaterThan(0);
    fireEvent.click(closeButtons[closeButtons.length - 1]!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    firstRender.unmount();

    const secondClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={secondClient}>
        <MemoryRouter initialEntries={['/manager/contracts?requestId=req-open-deep']}>
          <ContractsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const secondDialog = await screen.findByRole('dialog');
    fireEvent.click(within(secondDialog).getByRole('button', { name: 'Claim request' }));
    await waitFor(() => expect(claimMutate).toHaveBeenCalledWith('req-open-deep'));
    expect(await screen.findByLabelText('Quoted scope')).toBeTruthy();
    expect(screen.queryByText('Request review')).toBeNull();
  });

  it('shows settled deposit banner and Step 3 receipt action on ?deposit=success return', async () => {
    const paidRequest = {
      id: 'req-paid-1',
      ownerCustomerId: 'org-1',
      assetId: 'asset-1',
      assetName: 'Bridge 1',
      assetCode: 'BR-1',
      description: 'Thermal inspection',
      requestedFrom: '2026-11-01',
      requestedUntil: '2026-11-10',
      timezone: 'Asia/Ho_Chi_Minh',
      windowStart: '08:00',
      windowEnd: '17:00',
      requestType: 'ONE_TIME',
      recurrenceUnit: null,
      recurrenceInterval: null,
      occurrenceCount: null,
      recurrenceEndDate: null,
      status: 'CONTRACT_SIGNED',
      depositStatus: 'PAID',
      depositMethod: 'VNPAY',
      acceptedQuoteId: 'quote-1',
      acceptedAt: '2026-10-30T00:00:00Z',
      acceptedByUserId: 'customer-1',
      acceptedTermsSnapshot: null,
      contractFileName: 'signed.pdf',
      contractContentType: 'application/pdf',
      contractSizeBytes: 1024,
      contractUploadedAt: '2026-10-30T01:00:00Z',
      createdAt: '2026-10-29T00:00:00Z',
      currentQuote: {
        id: 'quote-1',
        versionNo: 1,
        unitPrice: 10000000,
        currency: 'VND',
        status: 'ACCEPTED',
        validUntil: '2026-11-05T00:00:00Z',
        notes: null,
        createdAt: '2026-10-29T02:00:00Z',
      },
      assignedManagerId: 'manager-1',
      occurrences: [
        {
          id: 'occ-1',
          occurrenceIndex: 1,
          plannedStartAt: '2026-11-01T01:00:00Z',
          plannedEndAt: '2026-11-01T03:00:00Z',
          status: 'PENDING_ASSIGNMENT',
          totalPrice: 10000000,
        },
      ],
      messages: [],
    };
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [paidRequest],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: paidRequest,
      isFetching: false,
      refetch: vi.fn(),
    } as any);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/client/contracts?requestId=req-paid-1&deposit=success']}>
          <ContractsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Deposit 30% settled.')).toBeTruthy();
    expect(screen.getByText('Deposit 30% settled')).toBeTruthy();
    const receiptBtn = screen.getByRole('button', { name: 'Receipt PDF' });
    expect(receiptBtn).toBeTruthy();

    const createObjectUrlSpy = vi.fn(() => 'blob:mock-receipt');
    const revokeObjectUrlSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectUrlSpy, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectUrlSpy, configurable: true });
    vi.spyOn(contractApi, 'downloadDepositReceipt').mockResolvedValue(
      new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    );

    fireEvent.click(receiptBtn);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Contract deposit receipt')).toBeTruthy();
    expect(contractApi.downloadDepositReceipt).toHaveBeenCalledWith('req-paid-1');
    expect(await within(dialog).findByRole('button', { name: 'Download' })).toBeTruthy();
  });

  it('updates first occurrence schedule and itemized checkpoint pricing in the Bento quote workspace', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Platform Manager',
      email: 'manager@test.local',
    });
    const mutateAsync = vi.fn().mockResolvedValue({ id: 'req-bento', status: 'QUOTED' });
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [
        {
          id: 'req-bento',
          ownerCustomerId: 'org-1',
          assetId: 'asset-1',
          assetName: 'Skyline Office Tower',
          description: 'Facade glass curtain-wall inspection',
          requestedFrom: '2026-12-31',
          requestedUntil: '2026-12-31',
          timezone: 'Asia/Ho_Chi_Minh',
          windowStart: '07:00',
          windowEnd: '17:00',
          requestType: 'ONE_TIME',
          recurrenceUnit: null,
          recurrenceInterval: null,
          occurrenceCount: null,
          recurrenceEndDate: null,
          status: 'OPEN',
          inspectionItems: ['Curtain wall panels', 'Rooftop waterproofing'],
          acceptedQuoteId: null,
          acceptedAt: null,
          acceptedByUserId: null,
          acceptedTermsSnapshot: null,
          contractFileName: null,
          contractContentType: null,
          contractSizeBytes: null,
          contractUploadedAt: null,
          createdAt: '2026-12-01T00:00:00Z',
          currentQuote: null,
          assignedManagerId: 'manager-1',
          occurrences: [],
          messages: [],
        },
      ],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);
    vi.spyOn(contractsHook, 'useIssueServiceQuote').mockReturnValue({
      mutateAsync,
      isPending: false,
    } as any);

    renderPage();
    openTrackProgress();

    fireEvent.change(screen.getByLabelText('First occurrence start'), {
      target: { value: '2026-12-31T14:00' },
    });
    fireEvent.change(screen.getByLabelText('First occurrence end'), {
      target: { value: '2026-12-31T16:00' },
    });
    expect((screen.getByLabelText('First occurrence start') as HTMLInputElement).value).toBe(
      '2026-12-31T14:00',
    );
    expect((screen.getByLabelText('First occurrence end') as HTMLInputElement).value).toBe(
      '2026-12-31T16:00',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Pick from catalog' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    const unitPriceInputs = (await screen.findAllByLabelText('Price (VND)')) as HTMLInputElement[];
    expect(unitPriceInputs).toHaveLength(2);
    fireEvent.change(unitPriceInputs[0]!, { target: { value: '6000000' } });
    fireEvent.change(unitPriceInputs[1]!, { target: { value: '4000000' } });

    expect(screen.getByText('10,000,000 ₫')).toBeTruthy();

    fireEvent.click(await screen.findByRole('button', { name: 'Save quote' }));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        scopeSnapshot: 'Facade glass curtain-wall inspection',
        firstOccurrenceStartAt: '2026-12-31T07:00:00.000Z',
        firstOccurrenceEndAt: '2026-12-31T09:00:00.000Z',
        pricePerOccurrenceVnd: 10000000,
        requiredDroneFeatureCodes: [],
        inspectionItems: ['Curtain wall panels', 'Rooftop waterproofing'],
        lineItems: [
          { itemLabel: 'Curtain wall panels', quantity: 1, unitPriceVnd: 6000000 },
          { itemLabel: 'Rooftop waterproofing', quantity: 1, unitPriceVnd: 4000000 },
        ],
      }),
    );
  });

  it('does not show weather suitability indicators on Manager service request occurrences', () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Platform Manager',
      email: 'manager@test.local',
    });
    const assignedReq = {
      id: 'req-no-weather',
      ownerCustomerId: 'org-1',
      assignedManagerId: 'manager-1',
      assetId: 'asset-1',
      assetName: 'Skyline Office Tower',
      description: 'High-rise facade inspection',
      requestedFrom: '2026-12-27',
      requestedUntil: '2026-12-27',
      timezone: 'Asia/Ho_Chi_Minh',
      windowStart: '08:00',
      windowEnd: '17:00',
      requestType: 'ONE_TIME',
      recurrenceUnit: null,
      recurrenceInterval: null,
      occurrenceCount: null,
      recurrenceEndDate: null,
      status: 'ASSIGNED',
      acceptedQuoteId: 'quote-1',
      acceptedAt: '2026-12-10T00:00:00Z',
      acceptedByUserId: 'cust-1',
      acceptedTermsSnapshot: { pricePerOccurrenceVnd: 15000000 },
      contractFileName: 'contract.pdf',
      contractContentType: 'application/pdf',
      contractSizeBytes: 1024,
      contractUploadedAt: '2026-12-10T01:00:00Z',
      createdAt: '2026-12-05T00:00:00Z',
      currentQuote: null,
      occurrences: [
        {
          id: 'occ-1',
          occurrenceIndex: 1,
          plannedStartAt: '2026-12-27T01:00:00Z',
          plannedEndAt: '2026-12-27T03:00:00Z',
          status: 'ASSIGNED',
          inspectorId: 'p-insp-1',
          droneId: 'p-drone-1',
          inspectionId: 'insp-1',
          assignedAt: '2026-12-10T02:00:00Z',
          assignmentStatus: 'ACCEPTED',
          paymentStatus: 'PAID',
          totalPrice: 15000000,
        },
      ],
      messages: [],
    };
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [assignedReq],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: assignedReq,
      isFetching: false,
    } as any);
    vi.spyOn(inspectionsHook, 'useInspectionWeatherCheck').mockReturnValue({
      data: {
        verdict: 'SAFE',
        reasons: [],
        droneMaxWindResistanceMps: 12,
        current: {
          liveAvailable: true,
          windSpeedMs: 1.7,
          precipitationMm: 0,
          temperatureC: 27,
          wmoWeatherCode: 1,
          conditionLabel: 'Mainly clear',
        },
      },
      isLoading: false,
      isFetching: false,
      refetch: vi.fn(),
    } as any);

    renderPage();
    openTrackProgress();

    expect(screen.getByText('Scheduled flight & assignment')).toBeTruthy();
    expect(screen.queryByTestId('weather-suitability-compact')).toBeNull();
    expect(screen.queryByTestId('weather-suitability-card')).toBeNull();
    expect(screen.queryByText('Safe to fly')).toBeNull();
  });

  it('auto-fills Admin-configured unit prices on Import checklist while letting Manager edit by default', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Platform Manager',
      email: 'manager@test.local',
    });
    const mutateAsync = vi.fn().mockResolvedValue({ id: 'req-prefill', status: 'QUOTED' });
    vi.spyOn(assetsHook, 'useAsset').mockReturnValue({
      data: {
        id: 'asset-prefill',
        categoryId: 'cat-office',
        name: 'Skyline Office Tower',
        code: 'OF-014',
        status: 'ACTIVE',
        inspectionItems: ['Curtain wall panels', 'Rooftop waterproofing'],
      },
      isPending: false,
      isError: false,
      error: null,
    } as any);
    vi.spyOn(catalogHook, 'useChecklistTemplates').mockReturnValue({
      data: [
        {
          id: 'tpl-1',
          templateType: 'CATEGORY_INSPECTION_ITEM',
          categoryId: 'cat-office',
          label: 'Curtain wall panels',
          sortOrder: 1,
          active: true,
          required: true,
          defaultUnitPriceVnd: 2500000,
        },
        {
          id: 'tpl-2',
          templateType: 'CATEGORY_INSPECTION_ITEM',
          categoryId: 'cat-office',
          label: 'Rooftop waterproofing',
          sortOrder: 2,
          active: true,
          required: true,
          defaultUnitPriceVnd: 1800000,
        },
      ],
      isPending: false,
    } as any);
    const reqPrefill = {
      id: 'req-prefill',
      ownerCustomerId: 'org-1',
      assetId: 'asset-prefill',
      assetName: 'Skyline Office Tower',
      description: 'Annual tower inspection',
      requestedFrom: '2026-12-31',
      requestedUntil: '2026-12-31',
      timezone: 'Asia/Ho_Chi_Minh',
      windowStart: '08:00',
      windowEnd: '17:00',
      requestType: 'ONE_TIME',
      recurrenceUnit: null,
      recurrenceInterval: null,
      occurrenceCount: null,
      recurrenceEndDate: null,
      status: 'OPEN',
      inspectionItems: ['Curtain wall panels', 'Rooftop waterproofing'],
      acceptedQuoteId: null,
      acceptedAt: null,
      acceptedByUserId: null,
      acceptedTermsSnapshot: null,
      contractFileName: null,
      contractContentType: null,
      contractSizeBytes: null,
      contractUploadedAt: null,
      createdAt: '2026-12-01T00:00:00Z',
      currentQuote: null,
      assignedManagerId: 'manager-1',
      occurrences: [],
      messages: [],
    };
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [reqPrefill],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: reqPrefill,
      isFetching: false,
    } as any);
    vi.spyOn(contractsHook, 'useIssueServiceQuote').mockReturnValue({
      mutateAsync,
      isPending: false,
    } as any);

    renderPage();
    openTrackProgress();

    fireEvent.click(screen.getByRole('button', { name: 'Pick from catalog' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const unitInputs = (await screen.findAllByLabelText('Price (VND)')) as HTMLInputElement[];
    expect(unitInputs[0]!.value).toBe('2500000');
    expect(unitInputs[1]!.value).toBe('1800000');
    expect(unitInputs[0]!.disabled).toBe(false);
    expect(screen.getByText('4,300,000 ₫')).toBeTruthy();

    // Media quota editor stays collapsed behind a compact toggle chip until clicked
    expect(screen.queryByLabelText('Minimum photos')).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: '+ Media quota' })[0]!);
    fireEvent.change(await screen.findByLabelText('Minimum photos'), {
      target: { value: '4' },
    });
    expect(screen.getByRole('button', { name: 'Evidence: ≥4 photos' })).toBeTruthy();

    // Manager can edit the Admin-prefilled suggested price directly if needed
    fireEvent.change(unitInputs[0]!, { target: { value: '3000000' } });
    expect(screen.getByText('4,800,000 ₫')).toBeTruthy();

    fireEvent.click(await screen.findByRole('button', { name: 'Save quote' }));
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          pricePerOccurrenceVnd: 4800000,
          inspectionItems: ['Curtain wall panels', 'Rooftop waterproofing'],
          lineItems: [
            { itemLabel: 'Curtain wall panels', quantity: 1, unitPriceVnd: 3000000, minPhotos: 4 },
            { itemLabel: 'Rooftop waterproofing', quantity: 1, unitPriceVnd: 1800000 },
          ],
        }),
      ),
    );
  });

  it('hides inactive non-building category assets, requests asset thumbnails, and filters ready buildings in CreateRequestDialog', () => {
    const busyReq = {
      id: 'req-busy-bld',
      ownerCustomerId: 'org-1',
      assetId: 'bld-busy',
      description: 'Busy Mall',
      requestedFrom: '2027-01-10',
      requestedUntil: '2027-01-10',
      timezone: 'Asia/Ho_Chi_Minh',
      windowStart: '08:00',
      windowEnd: '17:00',
      requestType: 'ONE_TIME',
      recurrenceUnit: null,
      recurrenceInterval: null,
      occurrenceCount: null,
      recurrenceEndDate: null,
      status: 'OPEN',
      acceptedQuoteId: null,
      acceptedAt: null,
      acceptedByUserId: null,
      acceptedTermsSnapshot: null,
      contractFileName: null,
      contractContentType: null,
      contractSizeBytes: null,
      contractUploadedAt: null,
      createdAt: '2026-12-01T00:00:00Z',
      currentQuote: null,
      occurrences: [],
      messages: [],
    };
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [busyReq],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);
    vi.spyOn(contractsHook, 'useCreateServiceRequest').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(catalogHook, 'useCategories').mockReturnValue({
      data: [
        { id: 'cat-bld', code: 'HIGH_RISE_OFFICE', name: 'High-Rise Office', description: null, active: true },
        { id: 'cat-bridge', code: 'BRIDGE', name: 'Bridge', description: null, active: false },
      ],
      isPending: false,
    } as any);
    vi.spyOn(assetsHook, 'useAssets').mockReturnValue({
      data: {
        items: [
          {
            id: 'bld-ready',
            code: 'BTH-TOWER-02',
            name: 'Ben Thanh Financial Tower',
            status: 'ACTIVE',
            categoryId: 'cat-bld',
            locationText: 'District 1, HCMC',
          },
          {
            id: 'bld-busy',
            code: 'AEON-MALL-02',
            name: 'Celadon Commercial Mall',
            status: 'ACTIVE',
            categoryId: 'cat-bld',
            locationText: 'Tan Phu, HCMC',
          },
          {
            id: 'br-retired-cat',
            code: 'CT-BRIDGE-03',
            name: 'Can Tho Bridge',
            status: 'ACTIVE',
            categoryId: 'cat-bridge',
            locationText: 'Can Tho',
          },
        ],
      },
      isPending: false,
      isError: false,
    } as any);

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'New service request' }));

    const dialog = screen.getByRole('dialog', { name: 'Create inspection request' });
    const assetGroup = within(dialog).getByRole('radiogroup', { name: 'Asset / structure' });

    expect(within(assetGroup).queryByText('Can Tho Bridge')).toBeNull();
    expect(within(assetGroup).getByText('Ben Thanh Financial Tower')).toBeTruthy();
    expect(within(assetGroup).getByText('Celadon Commercial Mall')).toBeTruthy();
    expect(within(dialog).getByText('1/2 Ready')).toBeTruthy();
    expect(assetDocumentsHook.useAssetDocuments).toHaveBeenCalledWith('bld-ready');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Ready only' }));
    expect(within(assetGroup).getByText('Ben Thanh Financial Tower')).toBeTruthy();
    expect(within(assetGroup).queryByText('Celadon Commercial Mall')).toBeNull();
    expect(
      within(dialog).queryByText('Select one or more buildings on the left to schedule inspection.'),
    ).toBeNull();
  });

  it('paginates buildings five per page inside CreateRequestDialog and resets page on search', () => {
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);
    vi.spyOn(contractsHook, 'useCreateServiceRequest').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
    vi.spyOn(assetsHook, 'useAssets').mockReturnValue({
      data: {
        items: Array.from({ length: 6 }, (_, index) => ({
          id: `bld-${index + 1}`,
          code: `BLD-0${index + 1}`,
          name: `Tower Block ${index + 1}`,
          status: 'ACTIVE',
        })),
      },
      isPending: false,
      isError: false,
    } as any);

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'New service request' }));

    const dialog = screen.getByRole('dialog', { name: 'Create inspection request' });
    const assetGroup = within(dialog).getByRole('radiogroup', { name: 'Asset / structure' });

    expect(within(dialog).getByText('Showing 1–5 of 6')).toBeTruthy();
    expect(within(assetGroup).getAllByRole('radio')).toHaveLength(5);
    expect(within(assetGroup).queryByText('Tower Block 6')).toBeNull();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Go to page 2' }));
    expect(within(dialog).getByText('Showing 6–6 of 6')).toBeTruthy();
    expect(within(assetGroup).getByText('Tower Block 6')).toBeTruthy();
    expect(within(assetGroup).queryByText('Tower Block 1')).toBeNull();

    fireEvent.change(within(dialog).getByPlaceholderText('Search asset, code, or location…'), {
      target: { value: 'Tower Block 1' },
    });
    expect(within(assetGroup).getByText('Tower Block 1')).toBeTruthy();
  });

  it('renders multi-building pills, building lists, clickable chips, and per-building quote labels for multi-asset requests', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Platform Manager',
      email: 'manager@test.local',
    });
    const multiReq = {
      id: 'req-multi',
      ownerCustomerId: 'org-1',
      assetId: 'b1',
      assetIds: ['b1', 'b2'],
      requestAssets: [
        { assetId: 'b1', assetName: 'Skyline Tower A', assetCode: 'BLD-A', assetLocationText: 'District 1' },
        { assetId: 'b2', assetName: 'Skyline Tower B', assetCode: 'BLD-B', assetLocationText: 'District 7' },
      ],
      assetName: 'Skyline Tower A',
      assetCode: 'BLD-A',
      description: 'Skyline Tower A (+1) · Inspection',
      requestedFrom: '2027-01-20',
      requestedUntil: '2027-01-20',
      timezone: 'Asia/Ho_Chi_Minh',
      windowStart: '08:00',
      windowEnd: '17:00',
      requestType: 'ONE_TIME',
      recurrenceUnit: null,
      recurrenceInterval: null,
      occurrenceCount: null,
      recurrenceEndDate: null,
      status: 'OPEN',
      acceptedQuoteId: null,
      acceptedAt: null,
      acceptedByUserId: null,
      acceptedTermsSnapshot: null,
      contractFileName: null,
      contractContentType: null,
      contractSizeBytes: null,
      contractUploadedAt: null,
      createdAt: '2026-12-01T00:00:00Z',
      assignedManagerId: 'manager-1',
      currentQuote: null,
      occurrences: [],
      messages: [],
    };
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [multiReq],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: multiReq,
      isFetching: false,
    } as any);

    renderPage();

    expect(screen.getByText('2 buildings')).toBeTruthy();
    expect(screen.queryByText(/Skyline Tower A \(\+1\)/)).toBeNull();
    expect(screen.getByText('Skyline Tower A')).toBeTruthy();
    expect(screen.getByText('Skyline Tower B')).toBeTruthy();

    openTrackProgress();

    expect(screen.getAllByText('2 buildings · Inspection').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Cycle total')).toBeTruthy();
    expect(screen.getByText('× 2 buildings')).toBeTruthy();
    expect(screen.queryByLabelText('Price per occurrence (VND)')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'BLD-B · Skyline Tower B' }));
    await waitFor(() =>
      expect(assetsHook.useAsset).toHaveBeenCalledWith('b2'),
    );
  });

  it('caps large 10-building lists compactly and strips duplicate single-building title prefix', () => {
    const tenBuildingsReq = {
      id: 'req-ten',
      ownerCustomerId: 'org-1',
      assetId: 'b1',
      assetIds: Array.from({ length: 10 }, (_, idx) => `b${idx + 1}`),
      requestAssets: Array.from({ length: 10 }, (_, idx) => ({
        assetId: `b${idx + 1}`,
        assetName: `Tower ${idx + 1}`,
        assetCode: `T-${idx + 1}`,
        assetLocationText: 'District 1',
      })),
      assetName: 'Tower 1',
      assetCode: 'T-1',
      description: 'Tower 1 (+9) · Inspection',
      requestedFrom: '2027-02-01',
      requestedUntil: '2027-02-01',
      timezone: 'Asia/Ho_Chi_Minh',
      windowStart: '08:00',
      windowEnd: '17:00',
      requestType: 'ONE_TIME' as const,
      recurrenceUnit: null,
      recurrenceInterval: null,
      occurrenceCount: null,
      recurrenceEndDate: null,
      status: 'OPEN' as const,
      acceptedQuoteId: null,
      acceptedAt: null,
      acceptedByUserId: null,
      acceptedTermsSnapshot: null,
      contractFileName: null,
      contractContentType: null,
      contractSizeBytes: null,
      contractUploadedAt: null,
      createdAt: '2026-12-01T00:00:00Z',
      assignedManagerId: null,
      currentQuote: null,
      occurrences: [],
      messages: [],
    };
    const singlePrefixReq = {
      ...tenBuildingsReq,
      id: 'req-single-prefix',
      assetId: 's1',
      assetIds: ['s1'],
      requestAssets: [
        { assetId: 's1', assetName: 'Ben Thanh Tower', assetCode: 'BTH-01', assetLocationText: 'District 1' },
      ],
      assetName: 'Ben Thanh Tower',
      assetCode: 'BTH-01',
      description: 'Ben Thanh Tower · Curtain wall survey',
    };
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [tenBuildingsReq, singlePrefixReq],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
    } as any);

    renderPage();

    expect(screen.getByText('10 buildings')).toBeTruthy();
    expect(screen.getByText('+7')).toBeTruthy();
    expect(screen.getByText('Tower 1')).toBeTruthy();
    expect(screen.getByText('Tower 3')).toBeTruthy();
    expect(screen.queryByText('Tower 4')).toBeNull();

    expect(screen.getByText('Ben Thanh Tower')).toBeTruthy();
    expect(screen.getByText('BTH-01 · District 1')).toBeTruthy();
    expect(screen.queryByText('Curtain wall survey')).toBeNull();
    expect(screen.queryByText('Ben Thanh Tower · Curtain wall survey')).toBeNull();
  });

  it('prices multiple buildings independently with building coverage validation and no shared fee section', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Manager One',
      email: 'manager@test.local',
    });
    const mutateAsync = vi.fn().mockResolvedValue({ id: 'req-multi-quote' });
    vi.spyOn(contractsHook, 'useIssueServiceQuote').mockReturnValue({
      mutateAsync,
      isPending: false,
    } as any);
    vi.spyOn(contractsHook, 'useContractDepositPolicy').mockReturnValue({
      data: { depositRate: 30 },
      isError: false,
    } as any);
    vi.spyOn(assetsHook, 'useAsset').mockReturnValue({
      data: {
        id: 'b1',
        name: 'Tower A',
        code: 'BLD-A',
        status: 'ACTIVE',
        categoryId: 'cat-1',
        footprintAreaSquareMeters: 450,
        structureHeightMeters: 25,
        inspectionItems: [],
      },
      isPending: false,
      isError: false,
      error: null,
    } as any);

    const multiReq = {
      id: 'req-multi-quote',
      ownerCustomerId: 'org-1',
      assetId: 'b1',
      assetIds: ['b1', 'b2'],
      requestAssets: [
        {
          assetId: 'b1',
          assetName: 'Tower A',
          assetCode: 'BLD-A',
          footprintAreaSquareMeters: 450,
          structureHeightMeters: 25,
        },
        {
          assetId: 'b2',
          assetName: 'Pylon B',
          assetCode: 'PYL-B',
          footprintAreaSquareMeters: 120,
          structureHeightMeters: 60,
        },
      ],
      assetName: 'Tower A',
      assetCode: 'BLD-A',
      description: 'Multi-building structural sweep',
      requestedFrom: '2027-02-01',
      requestedUntil: '2027-02-01',
      timezone: 'Asia/Ho_Chi_Minh',
      windowStart: '08:00',
      windowEnd: '17:00',
      requestType: 'ONE_TIME' as const,
      recurrenceUnit: null,
      recurrenceInterval: null,
      occurrenceCount: null,
      recurrenceEndDate: null,
      status: 'OPEN' as const,
      acceptedQuoteId: null,
      acceptedAt: null,
      acceptedByUserId: null,
      acceptedTermsSnapshot: null,
      contractFileName: null,
      contractContentType: null,
      contractSizeBytes: null,
      contractUploadedAt: null,
      createdAt: '2026-12-01T00:00:00Z',
      assignedManagerId: 'manager-1',
      currentQuote: null,
      occurrences: [],
      messages: [],
    };
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [multiReq],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: multiReq as any,
      isFetching: false,
    } as any);

    renderPage();
    openTrackProgress();

    const sectionA = screen.getByRole('region', { name: 'BLD-A · Tower A' });
    const sectionB = screen.getByRole('region', { name: 'PYL-B · Pylon B' });
    expect(screen.queryByRole('region', { name: /Shared contract fees/i })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add optional shared fee' })).toBeNull();

    // Building dimensions stay visible as read-only reference without unit-basis dropdowns
    expect(within(sectionA).getByText('450 m² · H 25 m')).toBeTruthy();
    expect(within(sectionB).getByText('120 m² · H 60 m')).toBeTruthy();

    // Add an item to Building A only and verify validation blocks missing Building B
    fireEvent.change(within(sectionA).getByLabelText('Add custom item'), {
      target: { value: 'Roof thermal sweep' },
    });
    fireEvent.click(within(sectionA).getByRole('button', { name: 'Add item' }));
    expect(within(sectionA).queryByRole('combobox')).toBeNull();
    expect(within(sectionA).queryByLabelText('Quantity')).toBeNull();
    fireEvent.change(within(sectionA).getByLabelText('Price (VND)'), {
      target: { value: '4500000' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save quote' }));
    expect(
      screen.getByText(/Each building needs at least one priced item \(> 0 VND\): PYL-B Pylon B/i),
    ).toBeTruthy();
    expect(mutateAsync).not.toHaveBeenCalled();

    // Add item to Building B directly by item + Manager-defined price
    fireEvent.change(within(sectionB).getByLabelText('Add custom item'), {
      target: { value: 'Column vertical scan' },
    });
    fireEvent.click(within(sectionB).getByRole('button', { name: 'Add item' }));
    fireEvent.change(within(sectionB).getByLabelText('Price (VND)'), {
      target: { value: '3000000' },
    });

    // Total = 4,500,000 + 3,000,000 = 7,500,000 VND (3,750,000 VND mean per occurrence)
    expect(screen.getByText('Cycle total')).toBeTruthy();
    expect(screen.getByText('7,500,000 ₫')).toBeTruthy();

    // Deleting items updates total cleanly and drops all the way to 0 ₫ when cleared
    fireEvent.click(within(sectionB).getByRole('button', { name: 'Remove item' }));
    expect(screen.getAllByText('4,500,000 ₫').length).toBeGreaterThanOrEqual(2);
    fireEvent.click(within(sectionA).getByRole('button', { name: 'Remove item' }));
    expect(screen.getByText('0 ₫')).toBeTruthy();
    expect(screen.queryByDisplayValue('3000000')).toBeNull();
    expect(screen.queryByDisplayValue('4500000')).toBeNull();

    fireEvent.change(within(sectionA).getByLabelText('Add custom item'), {
      target: { value: 'Roof thermal sweep' },
    });
    fireEvent.click(within(sectionA).getByRole('button', { name: 'Add item' }));
    fireEvent.change(within(sectionA).getByLabelText('Price (VND)'), {
      target: { value: '4500000' },
    });
    fireEvent.change(within(sectionB).getByLabelText('Add custom item'), {
      target: { value: 'Column vertical scan' },
    });
    fireEvent.click(within(sectionB).getByRole('button', { name: 'Add item' }));
    fireEvent.change(within(sectionB).getByLabelText('Price (VND)'), {
      target: { value: '3000000' },
    });
    expect(screen.getByText('7,500,000 ₫')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Save quote' }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    const savedPayload = mutateAsync.mock.calls[0]?.[0];
    expect(savedPayload).toEqual(
      expect.objectContaining({
        pricePerOccurrenceVnd: 3750000,
        lineItems: [
          {
            assetId: 'b1',
            itemLabel: 'Roof thermal sweep',
            quantity: 1,
            unitPriceVnd: 4500000,
          },
          {
            assetId: 'b2',
            itemLabel: 'Column vertical scan',
            quantity: 1,
            unitPriceVnd: 3000000,
          },
        ],
      }),
    );
    expect(savedPayload).not.toHaveProperty('inspectionItems');
  });

  it('shows customer deposit preview and per-building totals for per-asset multi-building quote', () => {
    vi.spyOn(contractsHook, 'useContractDepositPolicy').mockReturnValue({
      data: { depositRate: 30 },
      isError: false,
    } as any);
    const quotedMultiReq = {
      id: 'req-customer-multi-quote',
      ownerCustomerId: 'org-1',
      assetId: 'b1',
      assetIds: ['b1', 'b2'],
      requestAssets: [
        { assetId: 'b1', assetName: 'Tower A', assetCode: 'BLD-A' },
        { assetId: 'b2', assetName: 'Pylon B', assetCode: 'PYL-B' },
      ],
      assetName: 'Tower A',
      assetCode: 'BLD-A',
      description: 'Quoted multi-asset inspection',
      requestedFrom: '2027-04-01',
      requestedUntil: '2027-04-01',
      timezone: 'Asia/Ho_Chi_Minh',
      windowStart: '08:00',
      windowEnd: '17:00',
      requestType: 'ONE_TIME' as const,
      recurrenceUnit: null,
      recurrenceInterval: null,
      occurrenceCount: null,
      recurrenceEndDate: null,
      status: 'QUOTED' as const,
      acceptedQuoteId: null,
      acceptedAt: null,
      acceptedByUserId: null,
      acceptedTermsSnapshot: null,
      contractFileName: null,
      contractContentType: null,
      contractSizeBytes: null,
      contractUploadedAt: null,
      createdAt: '2026-12-01T00:00:00Z',
      assignedManagerId: 'manager-1',
      currentQuote: {
        id: 'q-multi-1',
        scopeSnapshot: 'Tower A + Pylon B sweep',
        firstOccurrenceStartAt: '2027-04-01T08:00:00+07:00',
        firstOccurrenceEndAt: '2027-04-01T10:00:00+07:00',
        pricePerOccurrenceVnd: 4000000,
        pricePerOccurrenceUsd: null,
        cycleTotalVnd: 8000000,
        perAssetPricing: true,
        assetBreakdowns: [
          {
            assetId: 'b1',
            assetName: 'Tower A',
            assetCode: 'BLD-A',
            itemsSubtotalVnd: 4500000,
            sharedAllocatedVnd: 300000,
            totalVnd: 4800000,
            itemCount: 1,
          },
          {
            assetId: 'b2',
            assetName: 'Pylon B',
            assetCode: 'PYL-B',
            itemsSubtotalVnd: 3000000,
            sharedAllocatedVnd: 200000,
            totalVnd: 3200000,
            itemCount: 1,
          },
        ],
        lineItems: [
          {
            id: 'li-1',
            assetId: 'b1',
            itemLabel: 'Roof thermal sweep',
            quantity: 450,
            unitPriceVnd: 10000,
            lineTotalVnd: 4500000,
          },
          {
            id: 'li-2',
            assetId: 'b2',
            itemLabel: 'Column vertical scan',
            quantity: 60,
            unitPriceVnd: 50000,
            lineTotalVnd: 3000000,
          },
          {
            id: 'li-s',
            assetId: null,
            itemLabel: 'Mobilization',
            quantity: 1,
            unitPriceVnd: 500000,
            lineTotalVnd: 500000,
          },
        ],
        requiredDroneFeatureCodes: [],
        issuedByUserId: 'manager-1',
        rowVersion: 1,
      },
      occurrences: [],
      messages: [],
    };
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [quotedMultiReq],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: quotedMultiReq as any,
      isFetching: false,
    } as any);

    renderPage();
    openTrackProgress();

    expect(screen.getByText('Cycle total (VND)')).toBeTruthy();
    expect(screen.getByText(/8,000,000 VND/)).toBeTruthy();
    expect(screen.getByText(/2,400,000 ₫/)).toBeTruthy();
    expect(screen.getByText('BLD-A · Tower A')).toBeTruthy();
    expect(screen.getByText('PYL-B · Pylon B')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /PYL-B · Pylon B/i, expanded: false }));
    expect(screen.getByText(/Column vertical scan \(×60\)/)).toBeTruthy();
  });

  it('treats catalog prices as editable suggestions & isolates Pick from catalog suggestions and badge per building without Suggested from asset duplication', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Manager One',
      email: 'mgr@test.com',
    });
    vi.spyOn(contractsHook, 'useContractDepositPolicy').mockReturnValue({
      data: { depositRate: 30 },
      isError: false,
    } as any);
    vi.spyOn(catalogHook, 'useChecklistTemplates').mockReturnValue({
      data: [
        {
          id: 'tpl-1',
          templateType: 'CATEGORY_INSPECTION_ITEM',
          categoryId: 'cat-mall',
          label: 'Curtain wall facade check',
          sortOrder: 1,
          active: true,
          required: true,
          defaultUnitPriceVnd: 250000,
        },
      ],
      isPending: false,
      isLoading: false,
      isError: false,
    } as any);
    const multiReq = {
      id: 'req-catalog-isolation',
      ownerCustomerId: 'org-1',
      assetId: 'b1',
      assetIds: ['b1', 'b2'],
      requestAssets: [
        {
          assetId: 'b1',
          assetName: 'Tower A',
          assetCode: 'TOWER-A',
          categoryId: 'cat-office',
          footprintAreaSquareMeters: 800,
          structureHeightMeters: 50,
          inspectionItems: ['Helipad structural audit'],
        },
        {
          assetId: 'b2',
          assetName: 'Commercial Mall B',
          assetCode: 'MALL-B',
          categoryId: 'cat-mall',
          footprintAreaSquareMeters: 1200,
          structureHeightMeters: 20,
          inspectionItems: ['Curtain wall facade check'],
        },
      ],
      assetName: 'Tower A',
      assetCode: 'TOWER-A',
      assignedManagerId: 'manager-1',
      description: '2 buildings catalog matching',
      requestedFrom: '2027-04-01',
      requestedUntil: '2027-04-05',
      timezone: 'Asia/Ho_Chi_Minh',
      windowStart: '08:00',
      windowEnd: '17:00',
      requestType: 'ONE_TIME' as const,
      recurrenceUnit: null,
      recurrenceInterval: null,
      occurrenceCount: null,
      recurrenceEndDate: null,
      status: 'OPEN' as const,
      acceptedQuoteId: null,
      acceptedAt: null,
      acceptedByUserId: null,
      acceptedTermsSnapshot: null,
      contractFileName: null,
      contractContentType: null,
      contractSizeBytes: null,
      contractUploadedAt: null,
      createdAt: '2026-12-01T00:00:00Z',
      inspectionItems: ['Helipad structural audit'],
      currentQuote: null,
      occurrences: [],
      messages: [],
    };
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [multiReq],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
      data: multiReq as any,
      isFetching: false,
    } as any);

    renderPage();
    openTrackProgress();

    // Add Tower A item
    const sectionA = screen.getByRole('region', { name: 'TOWER-A · Tower A' });
    fireEvent.change(within(sectionA).getByLabelText('Add custom item'), {
      target: { value: 'Helipad structural audit' },
    });
    fireEvent.click(within(sectionA).getByRole('button', { name: 'Add item' }));
    expect(screen.queryByRole('region', { name: /Shared contract fees/i })).toBeNull();

    // Open Pick from catalog specifically for MALL-B (0 items yet)
    const sectionB = screen.getByRole('region', { name: 'MALL-B · Commercial Mall B' });
    fireEvent.click(within(sectionB).getByRole('button', { name: 'Pick from catalog' }));

    const dialog = await screen.findByRole('dialog');
    // Badge shows 0 items for MALL-B instead of Tower A's count
    expect(within(dialog).getByText('MALL-B · Commercial Mall B')).toBeTruthy();
    expect(within(dialog).getByText('0')).toBeTruthy();
    // Cross-building item ('Helipad structural audit') and duplicate 'Suggested from asset' do not appear
    expect(within(dialog).queryByText('Helipad structural audit')).toBeNull();
    expect(within(dialog).queryByText('Suggested from asset')).toBeNull();
    // MALL-B catalog suggestion displays suggested price without unit-basis multiplier, and clicking pre-fills editable price
    expect(within(dialog).getByText('250,000 ₫')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Curtain wall facade check' }));
    expect(within(dialog).getByText('1')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }));

    expect(within(sectionB).queryByRole('combobox')).toBeNull();
    expect(within(sectionB).queryByDisplayValue('12')).toBeNull();
    const mallPriceInput = within(sectionB).getByLabelText('Price (VND)') as HTMLInputElement;
    expect(mallPriceInput.value).toBe('250000');
    fireEvent.change(mallPriceInput, { target: { value: '300000' } });
    expect(within(sectionB).getAllByText('300,000 ₫').length).toBeGreaterThanOrEqual(1);
  });

  it('omits the reference catalog estimate when a customer selects a priced asset', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['CUSTOMER'],
      userId: 'customer-1',
      userName: 'Customer One',
      email: 'cust@test.com',
    });
    vi.spyOn(catalogHook, 'useChecklistTemplates').mockReturnValue({
      data: [
        {
          id: 'tpl-cust-1',
          templateType: 'CATEGORY_INSPECTION_ITEM',
          categoryId: 'cat-mall',
          label: 'Curtain wall facade',
          sortOrder: 1,
          active: true,
          required: true,
          defaultUnitPriceVnd: 250000,
        },
        {
          id: 'tpl-cust-2',
          templateType: 'CATEGORY_INSPECTION_ITEM',
          categoryId: 'cat-mall',
          label: 'Facade height scan',
          sortOrder: 2,
          active: true,
          required: true,
          defaultUnitPriceVnd: 50000,
        },
      ],
      isPending: false,
      isLoading: false,
      isError: false,
    } as any);
    vi.spyOn(assetsHook, 'useAssets').mockReturnValue({
      data: {
        items: [
          {
            id: 'mall-1',
            code: 'MALL-B',
            name: 'Commercial Mall B',
            status: 'ACTIVE',
            categoryId: 'cat-mall',
            footprintAreaSquareMeters: 1200,
            structureHeightMeters: 20,
            inspectionItems: ['Curtain wall facade', 'Facade height scan'],
          },
        ],
        total: 1,
      },
      isPending: false,
      isError: false,
    } as any);
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'New service request' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('radio', { name: /Commercial Mall B/i }));

    expect(within(dialog).getByRole('radio', { name: /Commercial Mall B/i, checked: true })).toBeTruthy();
    expect(within(dialog).queryByText('Reference catalog estimate')).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'View listed rates' })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Submit service request' })).toBeTruthy();
  });

  it('shows recurring <2 / >100 warnings immediately in CreateRequestDialog and uses singular Every 1 month', async () => {
    vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
      error: null,
      refetch: vi.fn(),
    } as any);

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'New service request' }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.click(within(dialog).getByRole('radio', { name: /Bridge 1/i }));
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Recurring inspection' }));

    expect(within(dialog).getByText('Every 1 month')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'First expected inspection date' }));
    const nextMonthBtn = await screen.findByRole('button', { name: 'Next month' });
    fireEvent.click(nextMonthBtn);
    fireEvent.click(nextMonthBtn);
    const dayButtons = (await screen.findAllByRole('button')).filter(
      (btn) => btn.getAttribute('aria-disabled') === 'false' && /^[A-Za-z]+ \d+, \d{4}$/.test(btn.getAttribute('aria-label') ?? ''),
    );
    const pickedDay = dayButtons.find((btn) => (btn.getAttribute('aria-label') ?? '').includes(' 15, ')) ?? dayButtons[0];
    expect(pickedDay).toBeTruthy();
    fireEvent.click(pickedDay!);

    fireEvent.change(within(dialog).getByLabelText('Total planned inspections'), {
      target: { value: '1' },
    });
    expect(
      within(dialog).getByText('A recurring request must contain between 2 and 100 occurrences.'),
    ).toBeTruthy();
    expect(within(dialog).queryByText(/Estimated schedule/)).toBeNull();

    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: 'Schedule ends' }));
    fireEvent.click(await screen.findByRole('option', { name: 'On an end date' }));

    fireEvent.change(within(dialog).getByLabelText('Schedule end date'), {
      target: { value: '2026-01-01' },
    });
    expect(
      within(dialog).getByText('The selected date range must contain at least two inspection dates.'),
    ).toBeTruthy();
    expect(within(dialog).queryByText(/Estimated schedule/)).toBeNull();

    fireEvent.change(within(dialog).getByLabelText('Schedule end date'), {
      target: { value: '2040-01-01' },
    });
    expect(
      within(dialog).getByText('A recurring request cannot contain more than 100 occurrences.'),
    ).toBeTruthy();
    expect(within(dialog).queryByText(/Estimated schedule/)).toBeNull();
  });

  it('localizes Customer requests and hides the reference catalog estimate in Vietnamese', async () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'vi');
    try {
      vi.spyOn(catalogHook, 'useChecklistTemplates').mockReturnValue({
        data: [
          {
            id: 'tpl-vi-1',
            templateType: 'CATEGORY_INSPECTION_ITEM',
            categoryId: 'cat-mall',
            label: 'Curtain wall facade',
            labelVi: 'Mặt dựng kính cường lực',
            sortOrder: 1,
            active: true,
            required: true,
            defaultUnitPriceVnd: 2500000,
          },
        ],
        isPending: false,
        isLoading: false,
        isError: false,
      } as any);
      vi.spyOn(assetsHook, 'useAssets').mockReturnValue({
        data: {
          items: [
            {
              id: 'mall-1',
              code: 'MALL-B',
              name: 'Commercial Mall B',
              status: 'ACTIVE',
              categoryId: 'cat-mall',
              inspectionItems: ['Curtain wall facade'],
            },
            {
              id: 'mall-2',
              code: 'MALL-D',
              name: 'Commercial Mall D',
              status: 'ACTIVE',
              categoryId: 'cat-mall',
              inspectionItems: ['Curtain wall facade'],
            },
          ],
          total: 2,
        },
        isPending: false,
        isError: false,
      } as any);
      const openReq = {
        id: 'req-open-vi',
        ownerCustomerId: 'customer-1',
        assetId: 'mall-1',
        assetName: 'Commercial Mall B',
        assetCode: 'MALL-B',
        description: 'Recurring VI test',
        requestedFrom: '2027-01-31',
        requestedUntil: '2027-03-31',
        timezone: 'Asia/Ho_Chi_Minh',
        windowStart: '08:00',
        windowEnd: '17:00',
        requestType: 'RECURRING',
        recurrenceUnit: 'MONTH',
        recurrenceInterval: 1,
        occurrenceCount: 3,
        recurrenceEndDate: null,
        status: 'OPEN',
        acceptedQuoteId: null,
        acceptedAt: null,
        acceptedByUserId: null,
        acceptedTermsSnapshot: null,
        contractFileName: null,
        contractContentType: null,
        contractSizeBytes: null,
        contractUploadedAt: null,
        createdAt: '2026-12-11T00:00:00Z',
        currentQuote: null,
        assignedManagerId: null,
        canClaim: false,
        serviceManager: null,
        occurrences: [],
        messages: [],
      };
      vi.spyOn(contractsHook, 'useServiceRequests').mockReturnValue({
        data: [openReq],
        isPending: false,
        isError: false,
        error: null,
        refetch: vi.fn(),
      } as any);
      vi.spyOn(contractsHook, 'useServiceRequest').mockReturnValue({
        data: openReq,
        isFetching: false,
      } as any);

      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      render(
        <QueryClientProvider client={queryClient}>
          <LocaleProvider>
            <MemoryRouter initialEntries={['/client/contracts?requestId=req-open-vi']}>
              <ContractsPage />
            </MemoryRouter>
          </LocaleProvider>
        </QueryClientProvider>,
      );

      expect(await screen.findByRole('button', { name: 'Tin nhắn' })).toBeTruthy();

      cleanup();
      render(
        <QueryClientProvider client={queryClient}>
          <LocaleProvider>
            <MemoryRouter initialEntries={['/client/contracts']}>
              <ContractsPage />
            </MemoryRouter>
          </LocaleProvider>
        </QueryClientProvider>,
      );

      fireEvent.click(await screen.findByRole('button', { name: 'Tạo yêu cầu mới' }));
      const dialog = await screen.findByRole('dialog');
      fireEvent.click(within(dialog).getByRole('radio', { name: /Commercial Mall D/i }));
      expect(within(dialog).getByRole('button', { name: 'Gửi yêu cầu kiểm định' })).toBeTruthy();
      expect(within(dialog).queryByText('Ước tính tham khảo theo bảng giá niêm yết')).toBeNull();
      expect(within(dialog).queryByRole('button', { name: 'Xem đơn giá niêm yết' })).toBeNull();

      expect(
        resolveRequestDisplayTitle(
          { ...openReq, description: 'Commercial Mall B · Monthly inspection' } as any,
          'vi',
        ),
      ).toBe('Commercial Mall B · Kiểm tra hàng tháng');
      expect(
        resolveRequestDisplayTitle(
          { ...openReq, description: 'Commercial Mall B · Every 3-month inspection' } as any,
          'vi',
        ),
      ).toBe('Commercial Mall B · Kiểm tra mỗi 3 tháng');
      expect(
        resolveRequestDisplayTitle(
          { ...openReq, description: 'Commercial Mall B · Inspection' } as any,
          'vi',
        ),
      ).toBe('Commercial Mall B · Kiểm tra');
      expect(
        resolveRequestDisplayTitle(
          {
            ...openReq,
            requestAssets: [{ assetId: 'mall-1' }, { assetId: 'mall-2' }],
            description: '2 buildings · Monthly inspection',
          } as any,
          'vi',
        ),
      ).toBe('Kiểm tra hàng tháng · 2 công trình');
      expect(
        resolveRequestDisplayTitle(
          { ...openReq, description: 'Ghi chú tùy chỉnh · không thay đổi' } as any,
          'vi',
        ),
      ).toBe('Ghi chú tùy chỉnh · không thay đổi');
      expect(localizeAutoRequestDescription('2 buildings · Every 6-month inspection', 'vi')).toBe(
        'Kiểm tra mỗi 6 tháng · 2 công trình',
      );
      expect(localizeAutoRequestDescription('2 buildings · Every 6-month inspection', 'en')).toBe(
        '2 buildings · Every 6-month inspection',
      );
    } finally {
      window.localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
  });
});
