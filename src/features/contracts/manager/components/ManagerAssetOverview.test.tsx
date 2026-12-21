import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { inspectorProfileApi } from '@/features/admin/api/inspectorProfileApi';
import { useAuthStore } from '@/features/auth/store/authStore';
import type { ServiceRequest } from '../../api/contractApi';
import { RequestOverviewCard } from '../../shared/RequestOverviewCard';
import { ManagerAssetOverview } from './ManagerAssetOverview';

const useAssetMock = vi.fn();
const usePartnerDronesMock = vi.fn();
const usePartnerInspectorsMock = vi.fn();
const useAssetDocumentsMock = vi.fn();
const useCategoriesMock = vi.fn();

vi.mock('@/features/assets/hooks/useAssets', () => ({
  useAsset: (id: string) => useAssetMock(id),
}));
vi.mock('@/features/assets/hooks/useAssetDocuments', () => ({
  useAssetDocuments: (id: string) => useAssetDocumentsMock(id),
}));
vi.mock('@/features/assets/hooks/useCatalog', () => ({
  useCategories: () => useCategoriesMock(),
}));
vi.mock('../../hooks/useContracts', () => ({
  usePartnerDrones: (enabled?: boolean) => usePartnerDronesMock(enabled),
  usePartnerInspectors: (enabled?: boolean) => usePartnerInspectorsMock(enabled),
}));
vi.mock('@/features/admin/api/inspectorProfileApi', () => ({
  inspectorProfileApi: {
    get: vi.fn(),
  },
}));
vi.mock('@/shared/ui/AuthenticatedImage', () => ({
  AuthenticatedImage: ({ src, alt }: { src: string; alt: string }) => (
    <img src={src} alt={alt} data-testid="authenticated-asset-image" />
  ),
}));
vi.mock('@/shared/i18n/LocaleProvider', () => ({
  useLocale: () => ({
    t: (key: string) => key,
    locale: 'en',
    formatDate: (value: Date) =>
      `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(
        value.getDate(),
      ).padStart(2, '0')}`,
  }),
}));

function assignedRequest(): ServiceRequest {
  return {
    id: 'req-1',
    ownerCustomerId: 'customer-1',
    ownerCustomerName: 'Saigon Infrastructure Co.',
    assetId: 'asset-1',
    description: 'Bridge survey',
    requestedFrom: '2026-12-01',
    requestedUntil: '2026-12-01',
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
    acceptedAt: '2026-11-20T00:00:00Z',
    acceptedByUserId: 'customer-1',
    acceptedTermsSnapshot: {},
    contractFileName: 'signed-contract.pdf',
    contractContentType: 'application/pdf',
    contractSizeBytes: 1024,
    contractUploadedAt: '2026-11-20T00:00:00Z',
    createdAt: '2026-11-19T00:00:00Z',
    currentQuote: null,
    assignedManagerId: 'manager-1',
    managerAssignedAt: '2026-11-19T00:00:00Z',
    managerAssignedByUserId: 'manager-1',
    serviceManager: null,
    canClaim: false,
    occurrences: [
      {
        id: 'occ-1',
        occurrenceIndex: 1,
        plannedStartAt: '2026-12-01T01:00:00Z',
        plannedEndAt: '2026-12-01T03:00:00Z',
        status: 'ASSIGNED',
        inspectorId: 'inspector-1',
        assignmentStatus: 'ACCEPTED',
        droneId: 'drone-1',
        inspectionId: 'inspection-1',
        assignedAt: '2026-11-20T00:00:00Z',
        invoice: null,
        payment: null,
        payout: null,
      },
    ],
    messages: [],
    sourceInspectionId: null,
  } as unknown as ServiceRequest;
}

describe('ManagerAssetOverview', () => {
  afterEach(() => cleanup());

  beforeEach(() => {
    useAuthStore.setState({
      status: 'authenticated',
      roles: ['MANAGER'],
      userId: 'manager-1',
      userName: 'Platform Manager',
      email: 'manager@test.local',
    });
    useAssetMock.mockReturnValue({
      data: { id: 'asset-1', name: 'Bridge 1', code: 'BR-1', status: 'ACTIVE' },
      isPending: false,
    });
    usePartnerDronesMock.mockReturnValue({
      data: [{ id: 'drone-1', model: 'DJI M300', serialNumber: 'SN-001' }],
      isPending: false,
    });
    usePartnerInspectorsMock.mockReturnValue({ data: [] });
    useAssetDocumentsMock.mockReturnValue({
      data: [],
      isPending: false,
      isError: false,
    });
    useCategoriesMock.mockReturnValue({
      data: [{ id: 'cat-1', name: 'Bridge' }],
      isPending: false,
    });
  });

  it('shows compact request-level context without redundant asset specs, location, code, or invoice details', () => {
    const req = assignedRequest();
    req.occurrences[0]!.inspectorName = 'Partner Inspector Alpha';

    render(<ManagerAssetOverview request={req} />);

    expect(screen.getByText('Bridge 1')).toBeTruthy();
    expect(screen.getByText('Saigon Infrastructure Co.')).toBeTruthy();
    expect(screen.getByText('Inspector')).toBeTruthy();
    expect(screen.getByText('Partner Inspector Alpha')).toBeTruthy();
    expect(screen.queryByText('Platform Manager')).toBeNull();
    expect(screen.getByText('12/1/2026 · 08:00 – 10:00')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Overview' })).toBeNull();
    expect(screen.queryByText('BR-1')).toBeNull();
    expect(screen.queryByText('Bridge survey')).toBeNull();
    expect(screen.queryByText('signed-contract.pdf')).toBeNull();
    expect(screen.queryByText('DJI M300 · SN-001')).toBeNull();
  });

  it.each([false, true])('shows the matching Inspector photo in the Manager summary (recurring: %s)', (recurring) => {
    const request = assignedRequest();
    const occurrence = request.occurrences[0]!;
    occurrence.inspectorName = 'Partner Inspector Alpha';
    if (recurring) {
      request.requestType = 'RECURRING';
      request.occurrenceCount = 2;
      request.occurrences.push({
        ...occurrence,
        id: 'occ-2',
        occurrenceIndex: 2,
        inspectorId: 'inspector-2',
        inspectorName: 'Partner Inspector Beta',
      });
    }
    usePartnerInspectorsMock.mockReturnValue({ data: [
      { id: 'inspector-2', avatarUrl: '/avatars/beta.png' },
      { id: 'inspector-1', avatarUrl: '/avatars/alpha.png' },
    ] });

    render(<ManagerAssetOverview request={request} />);

    const profileButton = screen.getByRole('button', { name: /^View inspector profile/ });
    expect(within(profileButton).getByRole('img').getAttribute('src')).toBe('/avatars/alpha.png');
    expect(usePartnerInspectorsMock).toHaveBeenLastCalledWith(true);
  });

  it('shows checkpoints directly on recurring requests without rendering a collapsible Overview button', () => {
    useAssetMock.mockReturnValue({
      data: {
        id: 'asset-1',
        name: 'Bridge 1',
        code: 'BR-1',
        status: 'ACTIVE',
        locationText: '{"label":"Pinned Location (10.7812, 106.7364)","latitude":10.7812,"longitude":106.7364}',
        structureHeightMeters: 42,
        footprintAreaSquareMeters: 1200,
        inspectionItems: ['Deck', 'Piers', 'Cables'],
      },
      isPending: false,
    });
    const req = assignedRequest();
    req.requestType = 'RECURRING';
    req.occurrenceCount = 2;
    req.occurrences = [
      {
        ...req.occurrences[0]!,
        inspectorName: 'Partner Alice',
        droneLabel: 'DJI M300 · SN-001',
      },
      {
        ...req.occurrences[0]!,
        id: 'occ-2',
        occurrenceIndex: 2,
        status: 'PENDING_ASSIGNMENT',
        inspectorId: null,
        droneId: null,
        inspectionId: null,
      },
    ];

    render(<ManagerAssetOverview request={req} />);
    expect(screen.getByText('3 items')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Overview' })).toBeNull();
    expect(screen.queryByText('Asset suggested')).toBeNull();
    expect(screen.queryByText('1/2 occurrences assigned')).toBeNull();
    expect(screen.queryByText('BR-1')).toBeNull();
    expect(screen.queryByText('42 m · 1,200 m²')).toBeNull();
    expect(screen.queryByText('10.7812, 106.7364')).toBeNull();
    expect(screen.queryByText(/VND \/ occurrence/)).toBeNull();
    expect(screen.queryByText('signed-contract.pdf')).toBeNull();
  });

  it('shows customer-scoped overview fields without internal manager specs', () => {
    useAssetMock.mockReturnValue({
      data: {
        id: 'asset-1',
        name: 'Bridge 1',
        code: 'BR-1',
        status: 'ACTIVE',
        locationText: 'Can Tho Riverbank',
        structureHeightMeters: 42,
        footprintAreaSquareMeters: 1200,
        inspectionItems: ['Deck', 'Piers'],
      },
      isPending: false,
    });
    const req = assignedRequest();
    req.serviceManager = {
      id: 'manager-1',
      fullName: 'MF2 Test Manager',
      email: 'manager@test.local',
      phoneNumber: '0900000000',
      avatarUrl: null,
    };

    render(<RequestOverviewCard request={req} role="CUSTOMER" />);

    expect(screen.getByText('Can Tho Riverbank')).toBeTruthy();
    expect(screen.getByText('2 items')).toBeTruthy();
    expect(screen.getByText('MF2 Test Manager')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Overview' })).toBeNull();
    expect(screen.queryByText('Asset suggested')).toBeNull();
    expect(screen.queryByText('Pending quote')).toBeNull();
    expect(screen.queryByText('Saigon Infrastructure Co.')).toBeNull();
    expect(screen.queryByText('Asset specs')).toBeNull();
    expect(screen.queryByText('ACTIVE')).toBeNull();
    expect(screen.queryByText('BR-1')).toBeNull();
  });

  it('opens full asset details with photo previews and a compact airspace status', () => {
    useAssetMock.mockReturnValue({
      data: {
        id: 'asset-1',
        name: 'Bridge 1',
        code: 'BR-1',
        description: 'Steel cable-stayed bridge across Hau River',
        status: 'ACTIVE',
        categoryId: 'cat-1',
        locationText: '{"label":"Ninh Kieu, Can Tho","latitude":10.0341,"longitude":105.788}',
        latitude: 10.0341,
        longitude: 105.788,
        boundaryPolygon: [
          { latitude: 10.0338, longitude: 105.7875 },
          { latitude: 10.0344, longitude: 105.7875 },
          { latitude: 10.0344, longitude: 105.7885 },
          { latitude: 10.0338, longitude: 105.7885 },
        ],
        structureHeightMeters: 42,
        footprintAreaSquareMeters: 1200,
        inspectionItems: ['Deck', 'Piers'],
        checkpointsLocked: true,
        createdAt: '2026-10-01T00:00:00Z',
      },
      isPending: false,
    });
    useAssetDocumentsMock.mockReturnValue({
      data: [
        {
          id: 'doc-1',
          documentType: 'OWNERSHIP',
          fileName: 'bridge-blueprint.pdf',
          contentType: 'application/pdf',
          sizeBytes: 20480,
          checksumSha256: 'abc',
          documentDate: '2026-09-15',
          createdAt: '2026-10-01T00:00:00Z',
        },
        {
          id: 'photo-1',
          documentType: 'ASSET_PHOTO',
          fileName: 'bridge-deck.jpg',
          contentType: 'image/jpeg',
          sizeBytes: 4096,
        },
        {
          id: 'photo-2',
          documentType: 'ASSET_PHOTO',
          fileName: 'bridge-pier.png',
          contentType: 'image/png',
          sizeBytes: 4096,
        },
      ],
      isPending: false,
      isError: false,
    });

    render(<ManagerAssetOverview request={assignedRequest()} />);

    fireEvent.click(screen.getByRole('button', { name: /View full asset details/i }));

    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Steel cable-stayed bridge across Hau River');
    expect(dialog.textContent).toContain('Bridge');
    expect(dialog.textContent).toContain('10.034100, 105.788000');
    expect(dialog.textContent).toContain('CLEAR_ZONE');
    expect(within(dialog).getByTestId('request-asset-overview-map')).toBeTruthy();
    expect(within(dialog).getByTestId('asset-boundary-polygon')).toBeTruthy();
    expect(dialog.textContent).not.toContain('Coordinates are outside published static');
    expect(dialog.textContent).not.toContain('Inspection items');
    expect(dialog.textContent).not.toContain('Items status');
    expect(dialog.textContent).toContain('bridge-blueprint.pdf');
    expect(within(dialog).getAllByRole('img').map((img) => img.getAttribute('src'))).toEqual([
      '/assets/asset-1/documents/photo-1/content',
      '/assets/asset-1/documents/photo-2/content',
    ]);
    expect(within(dialog).getAllByRole('button', { name: 'Download' })).toHaveLength(3);
  });

  it('prefers request-configured checkpoints over asset suggestions in the overview', () => {
    useAssetMock.mockReturnValue({
      data: {
        id: 'asset-1',
        name: 'Bridge 1',
        code: 'BR-1',
        status: 'ACTIVE',
        inspectionItems: ['Deck', 'Piers'],
      },
      isPending: false,
    });
    const req = assignedRequest();
    req.inspectionItems = ['Thermal roof sweep', 'Anchor bolts'];

    render(<ManagerAssetOverview request={req} />);

    expect(screen.getByText('2 items')).toBeTruthy();
    expect(screen.queryByText('Asset suggested')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /View inspection items/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Configured for this request');
    expect(dialog.textContent).toContain('Thermal roof sweep');
    expect(dialog.textContent).toContain('Anchor bolts');
  });

  it('renders the primary asset photo thumbnail in the overview header when an image document exists', () => {
    useAssetMock.mockReturnValue({
      data: {
        id: 'asset-1',
        name: 'Bridge 1',
        code: 'BR-1',
        status: 'ACTIVE',
        inspectionItems: [],
      },
      isPending: false,
    });
    useAssetDocumentsMock.mockReturnValue({
      data: [
        {
          id: 'doc-pdf',
          documentType: 'OWNERSHIP',
          fileName: 'blueprint.pdf',
          contentType: 'application/pdf',
          sizeBytes: 2048,
          checksumSha256: 'a',
          documentDate: null,
          createdAt: '2026-10-01T00:00:00Z',
        },
        {
          id: 'img-1',
          documentType: 'ASSET_PHOTO',
          fileName: 'bridge-photo.jpg',
          contentType: 'image/jpeg',
          sizeBytes: 4096,
          checksumSha256: 'b',
          documentDate: null,
          createdAt: '2026-10-02T00:00:00Z',
        },
      ],
      isPending: false,
      isError: false,
    });

    render(<ManagerAssetOverview request={assignedRequest()} />);

    const img = screen.getByTestId('authenticated-asset-image');
    expect(img.getAttribute('src')).toBe('/assets/asset-1/documents/img-1/content');
    expect(img.getAttribute('alt')).toBe('Bridge 1');
  });

  it('shows Structure height and Footprint area in Asset modal for both Customer and Manager', () => {
    useAssetMock.mockReturnValue({
      data: {
        id: 'asset-1',
        name: 'Bridge 1',
        code: 'BR-1',
        status: 'ACTIVE',
        structureHeightMeters: 42.5,
        footprintAreaSquareMeters: 1200,
      },
      isPending: false,
    });

    const view = render(<RequestOverviewCard request={assignedRequest()} role="CUSTOMER" />);
    expect(usePartnerInspectorsMock).toHaveBeenLastCalledWith(false);
    fireEvent.click(screen.getByRole('button', { name: /View full asset details/i }));
    let dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Structure height');
    expect(dialog.textContent).toContain('42.5 m');
    expect(dialog.textContent).toContain('Footprint area');
    view.unmount();

    render(<RequestOverviewCard request={assignedRequest()} role="MANAGER" />);
    fireEvent.click(screen.getByRole('button', { name: /View full asset details/i }));
    dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Structure height');
    expect(dialog.textContent).toContain('42.5 m');
    expect(dialog.textContent).toContain('Footprint area');
  });

  it('opens read-only customer and inspector summary modals from Manager overview card', async () => {
    vi.mocked(inspectorProfileApi.get).mockResolvedValue({
      id: 'inspector-1',
      email: 'insp-alpha@skyview.local',
      fullName: 'Partner Inspector Alpha',
      phoneNumber: '0908111222',
      status: 'ACTIVE',
      pilotLicenseNumber: 'VN-B-001',
      pilotLicenseClass: 'B',
      hasLicenseScan: true,
      licenseExpirationStatus: 'VALID',
      priorFlightHours: 10,
      companyFlightHours: 8,
      totalFlightHours: 18,
      companyFlightsCount: 3,
      createdAt: '2026-10-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    });

    const req = assignedRequest();
    req.ownerCustomerEmail = 'beta@skyview.local';
    req.ownerCustomerPhone = '0909888777';
    req.occurrences[0]!.inspectorName = 'Partner Inspector Alpha';

    render(<ManagerAssetOverview request={req} />);

    fireEvent.click(screen.getByRole('button', { name: /View customer details: Saigon Infrastructure Co\./i }));
    const customerDialog = screen.getByRole('dialog');
    expect(customerDialog.textContent).toContain('Saigon Infrastructure Co.');
    expect(customerDialog.textContent).toContain('beta@skyview.local');
    expect(customerDialog.textContent).toContain('0909888777');
    expect(customerDialog.textContent).toContain('customer-1');
    fireEvent.click(within(customerDialog).getAllByRole('button', { name: 'Close' })[0]!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: /View inspector profile: Partner Inspector Alpha/i }));
    const inspectorDialog = await screen.findByRole('dialog');
    await waitFor(() => expect(inspectorDialog.textContent).toContain('insp-alpha@skyview.local'));
    expect(inspectorDialog.textContent).toContain('Partner Inspector Alpha');
    expect(inspectorDialog.textContent).toContain('0908111222');
    expect(inspectorDialog.textContent).toContain('inspector-1');
    expect(inspectorDialog.textContent).toContain('VN-B-001 · B');
    expect(inspectorDialog.textContent).toContain('18 hrs');
    expect(inspectorDialog.textContent).toContain('Bridge 1');
    expect(within(inspectorDialog).queryAllByRole('textbox')).toHaveLength(0);
    expect(within(inspectorDialog).queryByRole('button', { name: /save|edit|approve|reject/i })).toBeNull();
  });

  it('shows Unassigned in Manager overview Inspector slot when no occurrence has an inspector', () => {
    const req = assignedRequest();
    req.occurrences = [];

    render(<ManagerAssetOverview request={req} />);

    expect(screen.getByText('Inspector')).toBeTruthy();
    expect(screen.getByText('Unassigned')).toBeTruthy();
  });

  it('excludes pending or cancelled occurrences and only shows inspectors who accepted', () => {
    const req = assignedRequest();
    req.requestType = 'RECURRING';
    req.occurrenceCount = 3;
    req.occurrences = [
      {
        ...req.occurrences[0]!,
        id: 'occ-pending',
        occurrenceIndex: 1,
        inspectorId: 'inspector-pending',
        inspectorName: 'Pending Inspector',
        assignmentStatus: 'PENDING_ACCEPTANCE',
      },
      {
        ...req.occurrences[0]!,
        id: 'occ-cancelled',
        occurrenceIndex: 2,
        status: 'CANCELLED',
        inspectorId: 'inspector-cancelled',
        inspectorName: 'Cancelled Inspector',
        assignmentStatus: 'ACCEPTED',
      },
      {
        ...req.occurrences[0]!,
        id: 'occ-accepted',
        occurrenceIndex: 3,
        inspectorId: 'inspector-accepted',
        inspectorName: 'Confirmed Inspector',
        assignmentStatus: 'ACCEPTED',
      },
    ];

    const view = render(<ManagerAssetOverview request={req} />);
    expect(screen.getByText('Confirmed Inspector')).toBeTruthy();
    const profileButton = screen.getByRole('button', { name: 'View inspector profile: Confirmed Inspector' });
    expect(within(profileButton).queryByRole('img')).toBeNull();
    expect(within(profileButton).getByText('C')).toBeTruthy();
    expect(screen.queryByText('Pending Inspector')).toBeNull();
    expect(screen.queryByText('Cancelled Inspector')).toBeNull();
    view.unmount();

    const pendingOnly = assignedRequest();
    pendingOnly.occurrences[0]!.inspectorName = 'Pending Inspector';
    pendingOnly.occurrences[0]!.assignmentStatus = 'PENDING_ACCEPTANCE';
    render(<ManagerAssetOverview request={pendingOnly} />);
    expect(screen.getByText('Pending acceptance')).toBeTruthy();
    expect(usePartnerInspectorsMock).toHaveBeenLastCalledWith(false);
    expect(screen.queryByText('Pending Inspector')).toBeNull();
  });

  it('derives Assigned status when all remaining non-cancelled occurrences are assigned even if backend status is still CONTRACT_SIGNED', () => {
    const req = assignedRequest();
    req.status = 'CONTRACT_SIGNED';
    req.requestType = 'RECURRING';
    req.occurrenceCount = 4;
    req.occurrences = [
      { ...req.occurrences[0]!, id: 'occ-1', occurrenceIndex: 1, status: 'ASSIGNED' },
      { ...req.occurrences[0]!, id: 'occ-2', occurrenceIndex: 2, status: 'ASSIGNED' },
      { ...req.occurrences[0]!, id: 'occ-3', occurrenceIndex: 3, status: 'CANCELLED', inspectorId: null },
      { ...req.occurrences[0]!, id: 'occ-4', occurrenceIndex: 4, status: 'CANCELLED', inspectorId: null },
    ];

    render(<ManagerAssetOverview request={req} />);
    expect(screen.getByText('Assigned')).toBeTruthy();
    expect(screen.queryByText('Contract Signed')).toBeNull();
  });

  it('groups multi-asset checkpoints by building in CheckpointsOverviewDialog and excludes shared fees', () => {
    const req = assignedRequest();
    req.assetId = 'b1';
    req.assetIds = ['b1', 'b2', 'b3'];
    req.requestAssets = [
      { assetId: 'b1', assetCode: 'MALL-B', assetName: 'Commercial Mall B' },
      { assetId: 'b2', assetCode: 'TOWER-A', assetName: 'High-Rise Office A' },
      { assetId: 'b3', assetCode: 'WAREHOUSE-C', assetName: 'Logistics Hub C' },
    ];
    req.inspectionItems = [
      'Curtain wall facade',
      'Roof truss thermal sweep',
      'Phí huy động thiết bị',
    ];
    req.currentQuote = {
      id: 'q-multi',
      firstOccurrenceStartAt: '2026-12-01T08:00:00Z',
      firstOccurrenceEndAt: '2026-12-01T10:00:00Z',
      inspectorId: '',
      droneId: '',
      pricePerOccurrenceVnd: 3333333,
      pricePerOccurrenceUsd: 0,
      createdAt: '2026-11-20T00:00:00Z',
      updatedAt: '2026-11-20T00:00:00Z',
      updatedByUserId: 'manager-1',
      perAssetPricing: true,
      lineItems: [
        {
          id: 'li-1',
          assetId: 'b1',
          itemLabel: 'Curtain wall facade',
          quantity: 12,
          unitPriceVnd: 250000,
          lineTotalVnd: 3000000,
        },
        {
          id: 'li-2',
          assetId: 'b2',
          itemLabel: 'Hệ vách kính mặt dựng',
          quantity: 600,
          unitPriceVnd: 10000,
          lineTotalVnd: 6000000,
        },
        {
          id: 'li-3',
          assetId: 'b3',
          itemLabel: 'Roof truss thermal sweep',
          quantity: 1,
          unitPriceVnd: 1800000,
          lineTotalVnd: 1800000,
        },
        {
          id: 'li-s',
          assetId: null,
          itemLabel: 'Phí huy động thiết bị',
          quantity: 1,
          unitPriceVnd: 700000,
          lineTotalVnd: 700000,
        },
      ],
      requiredDroneFeatureCodes: [],
      issuedByUserId: 'manager-1',
      rowVersion: 1,
    };

    render(<ManagerAssetOverview request={req} />);

    expect(screen.getByText('3 items · 3 buildings')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /View inspection items: 3 items · 3 buildings/i }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Quoted per building')).toBeTruthy();
    const mallSection = within(dialog).getByRole('region', { name: 'MALL-B · Commercial Mall B' });
    expect(within(mallSection).getByText('Curtain wall facade')).toBeTruthy();
    expect(within(mallSection).getByText('× 12')).toBeTruthy();
    const towerSection = within(dialog).getByRole('region', { name: 'TOWER-A · High-Rise Office A' });
    expect(within(towerSection).getByText('Hệ vách kính mặt dựng')).toBeTruthy();
    const warehouseSection = within(dialog).getByRole('region', { name: 'WAREHOUSE-C · Logistics Hub C' });
    expect(within(warehouseSection).getByText('Roof truss thermal sweep')).toBeTruthy();
    expect(dialog.textContent).not.toContain('Phí huy động thiết bị');
  });

  it('groups OPEN multi-asset request checkpoints from each building profile before a quote exists', () => {
    const req = assignedRequest();
    req.status = 'OPEN';
    req.currentQuote = null;
    req.assetId = 'b1';
    req.assetIds = ['b1', 'b2'];
    req.requestAssets = [
      {
        assetId: 'b1',
        assetCode: 'MALL-B',
        assetName: 'Commercial Mall B',
        inspectionItems: ['Skylight canopy', 'Facade ACP'],
      },
      {
        assetId: 'b2',
        assetCode: 'TOWER-A',
        assetName: 'High-Rise Office A',
        inspectionItems: ['Helipad markings'],
      },
    ];
    req.inspectionItems = [];

    render(<ManagerAssetOverview request={req} />);

    expect(screen.getByText('3 items · 2 buildings')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /View inspection items: 3 items · 2 buildings/i }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('By building')).toBeTruthy();
    expect(
      within(within(dialog).getByRole('region', { name: 'MALL-B · Commercial Mall B' })).getByText(
        'Skylight canopy',
      ),
    ).toBeTruthy();
    expect(
      within(within(dialog).getByRole('region', { name: 'TOWER-A · High-Rise Office A' })).getByText(
        'Helipad markings',
      ),
    ).toBeTruthy();
  });

  it('displays the accepted multi-day scheduled window in RequestOverviewCard so header matches occurrences', () => {
    const req = assignedRequest();
    req.requestedFrom = '2027-01-10';
    req.requestedUntil = '2027-01-10';
    req.timezone = 'Asia/Ho_Chi_Minh';
    req.windowStart = '08:00';
    req.windowEnd = '17:00';
    req.status = 'CONTRACT_SIGNED';
    req.acceptedQuoteId = 'quote-multi';
    req.occurrences = [
      {
        id: 'occ-multi',
        occurrenceIndex: 1,
        plannedStartAt: '2027-01-10T01:00:00Z',
        plannedEndAt: '2027-01-12T03:00:00Z',
        status: 'PENDING_ASSIGNMENT',
        inspectorId: null,
        droneId: null,
        inspectionId: null,
        assignedAt: null,
        paymentStatus: 'PENDING',
        totalPrice: 5000000,
      },
    ];

    render(<RequestOverviewCard request={req} role="CUSTOMER" />);

    expect(screen.getByText('Scheduled window')).toBeTruthy();
    expect(screen.queryByText('Requested window')).toBeNull();
    expect(screen.getByText('1/10/2027 – 1/12/2027 · 08:00 – 10:00')).toBeTruthy();
  });
});
