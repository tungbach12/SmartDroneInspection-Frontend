import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ContractDepositCard } from './ContractDepositCard';
import { isContractDepositSatisfied, resolveActiveStepIndex } from './contractStage';
import { CustomerOccurrencesStep } from '../customer/steps/CustomerOccurrencesStep';
import { CustomerSignedContractStep } from '../customer/steps/CustomerSignedContractStep';
import type { ServiceRequest } from '../api/contractApi';
import * as contractHooks from '../hooks/useContracts';

vi.mock('../hooks/useContracts');
vi.mock('@/shared/ui/InlinePdfViewer', () => ({
  InlinePdfViewer: ({ title }: { title: string }) => <div data-testid="inline-pdf-viewer">{title}</div>,
}));

function renderWithClient(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(ui, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
}

function baseRequest(overrides: Partial<ServiceRequest> = {}): ServiceRequest {
  return {
    id: 'req-1',
    ownerCustomerId: 'cust-1',
    assetId: 'asset-1',
    description: 'Roof inspection',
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
    status: 'CONTRACT_SIGNED',
    acceptedQuoteId: 'quote-1',
    acceptedAt: '2026-11-29T00:00:00Z',
    acceptedByUserId: 'cust-1',
    acceptedTermsSnapshot: null,
    contractFileName: 'signed.pdf',
    contractContentType: 'application/pdf',
    contractSizeBytes: 1200,
    contractUploadedAt: '2026-11-29T01:00:00Z',
    depositRate: 30,
    depositStatus: 'PENDING',
    depositAmount: 3000000,
    depositMethod: null,
    depositOrderCode: null,
    depositReference: null,
    depositNote: null,
    depositReceiptFileName: null,
    depositConfirmedAt: null,
    createdAt: '2026-11-28T00:00:00Z',
    currentQuote: {
      id: 'quote-1',
      firstOccurrenceStartAt: '2026-12-01T01:00:00Z',
      firstOccurrenceEndAt: '2026-12-01T03:00:00Z',
      inspectorId: '',
      droneId: '',
      pricePerOccurrenceVnd: 10000000,
      pricePerOccurrenceUsd: 400,
      issuedByUserId: 'mgr-1',
      createdAt: '2026-11-28T02:00:00Z',
      updatedAt: '2026-11-28T02:00:00Z',
      updatedByUserId: 'mgr-1',
      rowVersion: 1,
      requiredDroneFeatureCodes: [],
    },
    occurrences: [
      {
        id: 'occ-1',
        occurrenceIndex: 1,
        plannedStartAt: '2026-12-01T01:00:00Z',
        plannedEndAt: '2026-12-01T03:00:00Z',
        status: 'PENDING_ASSIGNMENT',
        inspectorId: null,
        droneId: null,
        inspectionId: null,
        assignedAt: null,
        totalPrice: 10000000,
      },
    ],
    messages: [],
    ...overrides,
  };
}

describe('ContractDepositCard', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.spyOn(contractHooks, 'useServiceRequest').mockReturnValue({
      data: undefined,
      isFetching: false,
      refetch: vi.fn(),
    } as any);
    vi.spyOn(contractHooks, 'useCreateDepositSepayLink').mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue({
        orderCode: 1234567890,
        amount: 3000000,
        paymentLinkId: 'link-1',
        checkoutUrl: 'https://qr.sepay.vn/img?acc=123',
        qrCode: 'SDI1234567890',
      }),
      data: undefined,
      isPending: false,
    } as any);
    vi.spyOn(contractHooks, 'useMockConfirmDepositSepay').mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue({}),
      isPending: false,
    } as any);
    vi.spyOn(contractHooks, 'useCreateDepositVnPayUrl').mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue({ checkoutUrl: 'https://vnpay.vn/pay' }),
      isPending: false,
    } as any);
    vi.spyOn(contractHooks, 'useCancelUnpaidDepositOrder').mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue({}),
      isPending: false,
    } as any);
    vi.spyOn(contractHooks, 'useDownloadDepositReceipt').mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue(new Blob(['%PDF'])),
      isPending: false,
    } as any);
    vi.spyOn(contractHooks, 'useDownloadSignedContract').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
  });

  it('shows Sepay VietQR and VNPay deposit buttons for Customer when pending', () => {
    const onOpenInbox = vi.fn();
    renderWithClient(
      <ContractDepositCard
        request={baseRequest()}
        role="CUSTOMER"
        onChanged={vi.fn()}
        onError={vi.fn()}
        onOpenInbox={onOpenInbox}
      />,
    );

    expect(screen.getByText(/Contract deposit \(30%\)/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Sepay VietQR/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /VNPay/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Messages/i }));
    expect(onOpenInbox).toHaveBeenCalledWith('req-1');
  });

  it.each(['ONE_TIME', 'RECURRING'] as const)('opens %s deposit payment after the signed scan arrives', async (requestType) => {
    const downloadSignedMutateAsync = vi.fn().mockResolvedValue(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
    vi.spyOn(contractHooks, 'useDownloadSignedContract').mockReturnValue({
      mutateAsync: downloadSignedMutateAsync,
      isPending: false,
    } as any);
    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn(() => 'blob:signed-preview'),
      writable: true,
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: vi.fn(),
      writable: true,
      configurable: true,
    });
    const signed = baseRequest({ requestType });
    const awaitingSignature = {
      ...signed,
      status: 'ACCEPTED' as const,
      contractFileName: null,
      contractContentType: null,
      contractSizeBytes: null,
      contractUploadedAt: null,
    };
    const onError = vi.fn();
    const { rerender } = renderWithClient(
      <CustomerSignedContractStep request={awaitingSignature} onError={onError} />,
    );

    expect(screen.getByText(/You can pay the deposit here once the Manager uploads the signed scan/)).toBeTruthy();
    expect(screen.queryByText('Quoted scope')).toBeNull();
    expect(screen.queryByText('Legal basis & terms')).toBeNull();
    expect(screen.queryByRole('button', { name: /Pay 30% deposit/ })).toBeNull();

    rerender(<CustomerSignedContractStep request={signed} onError={onError} />);

    expect(screen.queryByText('Current terms')).toBeNull();
    expect(screen.queryByText('Quoted scope')).toBeNull();
    expect(screen.queryByText('Legal basis & terms')).toBeNull();
    expect(screen.getByRole('button', { name: 'View' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download signed contract' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Pay 30% deposit · Sepay VietQR/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Pay 30% deposit · VNPay/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'View' }));
    expect(await screen.findByTestId('inline-pdf-viewer')).toBeTruthy();
    expect(downloadSignedMutateAsync).toHaveBeenCalledWith('req-1');
  });

  it('shows pending payment status in the summary table (no cash form) for Manager when pending', () => {
    renderWithClient(
      <ContractDepositCard
        request={baseRequest()}
        role="MANAGER"
        onChanged={vi.fn()}
        onError={vi.fn()}
      />,
    );

    expect(screen.getByText('Pending payment')).toBeTruthy();
    expect(screen.getByText('Pending customer payment')).toBeTruthy();
    expect(screen.queryByText(/Unlocks Step 4/i)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: /Confirm cash deposit/i })).toBeNull();
  });

  it('shows official PDF receipt preview & download buttons when online deposit is paid', () => {
    renderWithClient(
      <ContractDepositCard
        request={baseRequest({
          depositStatus: 'PAID',
          depositMethod: 'SEPAY',
          depositOrderCode: 123456789,
          depositReference: 'SP-20261129-01',
          depositReceiptFileName: 'contract-deposit-receipt-req-1.pdf',
          depositConfirmedAt: '2026-11-29T02:00:00Z',
        })}
        role="CUSTOMER"
        onChanged={vi.fn()}
        onError={vi.fn()}
      />,
    );

    expect(screen.getByText('Sepay (VietQR)')).toBeTruthy();
    expect(screen.getByText('SP-20261129-01')).toBeTruthy();
    expect(screen.getByText('123456789')).toBeTruthy();
    expect(screen.getByRole('button', { name: /View receipt/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Download deposit receipt/i })).toBeTruthy();
  });

  it('unlocks Step 4 only once the online deposit is PAID', () => {
    const pendingDeposit = baseRequest({
      depositStatus: 'PENDING',
    });
    expect(isContractDepositSatisfied(pendingDeposit)).toBe(false);
    expect(
      resolveActiveStepIndex('CONTRACT_SIGNED', true, isContractDepositSatisfied(pendingDeposit)),
    ).toBe(2);

    const sepayPaid = baseRequest({
      depositStatus: 'PAID',
      depositMethod: 'SEPAY',
    });
    expect(isContractDepositSatisfied(sepayPaid)).toBe(true);
    expect(
      resolveActiveStepIndex('CONTRACT_SIGNED', true, isContractDepositSatisfied(sepayPaid)),
    ).toBe(3);

    const vnpayPaid = baseRequest({
      depositStatus: 'PAID',
      depositMethod: 'VNPAY',
    });
    expect(isContractDepositSatisfied(vnpayPaid)).toBe(true);
  });

  it('shows contextual waiting & action guidance on Customer Step 4', () => {
    const onOpenInbox = vi.fn();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { rerender } = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <CustomerOccurrencesStep
            request={baseRequest({
              depositStatus: 'PAID',
              depositMethod: 'SEPAY',
            })}
            onError={vi.fn()}
            onOpenInbox={onOpenInbox}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      screen.getByText(/Manager is assigning a qualified Inspector and drone to your schedule/i),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Messages/i }));
    expect(onOpenInbox).toHaveBeenCalledWith('req-1');

    rerender(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <CustomerOccurrencesStep
            request={baseRequest({
              status: 'ASSIGNED',
              depositStatus: 'PAID',
              depositMethod: 'SEPAY',
              occurrences: [
                {
                  id: 'occ-1',
                  occurrenceIndex: 1,
                  plannedStartAt: '2026-12-01T01:00:00Z',
                  plannedEndAt: '2026-12-01T03:00:00Z',
                  status: 'ASSIGNED',
                  inspectorId: 'insp-1',
                  droneId: 'drone-1',
                  inspectionId: 'insp-job-1',
                  assignedAt: '2026-11-29T05:00:00Z',
                  totalPrice: 10000000,
                },
              ],
            })}
            onError={vi.fn()}
            onOpenInbox={onOpenInbox}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      screen.getByText(/Crew assigned for your inspection schedule/i),
    ).toBeTruthy();
  });

  it('keeps the full signed contract total when some recurring occurrences are later cancelled', () => {
    renderWithClient(
      <ContractDepositCard
        request={baseRequest({
          requestType: 'RECURRING',
          occurrenceCount: 4,
          depositRate: 25,
          depositStatus: 'PAID',
          depositAmount: 5000000,
          depositMethod: 'SEPAY',
          occurrences: [
            {
              id: 'occ-1',
              occurrenceIndex: 1,
              plannedStartAt: '2026-12-01T01:00:00Z',
              plannedEndAt: '2026-12-01T03:00:00Z',
              status: 'ASSIGNED',
              inspectorId: 'insp-1',
              droneId: 'drone-1',
              inspectionId: 'insp-job-1',
              assignedAt: '2026-11-29T05:00:00Z',
              totalPrice: 5000000,
            },
            {
              id: 'occ-2',
              occurrenceIndex: 2,
              plannedStartAt: '2027-01-01T01:00:00Z',
              plannedEndAt: '2027-01-01T03:00:00Z',
              status: 'ASSIGNED',
              inspectorId: 'insp-1',
              droneId: 'drone-1',
              inspectionId: 'insp-job-2',
              assignedAt: '2026-11-29T05:00:00Z',
              totalPrice: 5000000,
            },
            {
              id: 'occ-3',
              occurrenceIndex: 3,
              plannedStartAt: '2027-02-01T01:00:00Z',
              plannedEndAt: '2027-02-01T03:00:00Z',
              status: 'CANCELLED',
              inspectorId: null,
              droneId: null,
              inspectionId: null,
              assignedAt: null,
              totalPrice: 5000000,
            },
            {
              id: 'occ-4',
              occurrenceIndex: 4,
              plannedStartAt: '2027-03-01T01:00:00Z',
              plannedEndAt: '2027-03-01T03:00:00Z',
              status: 'CANCELLED',
              inspectorId: null,
              droneId: null,
              inspectionId: null,
              assignedAt: null,
              totalPrice: 5000000,
            },
          ],
        })}
        role="MANAGER"
        onChanged={vi.fn()}
        onError={vi.fn()}
      />,
    );

    expect(screen.getByText(/Contract deposit \(25%\)/i)).toBeTruthy();
    expect(screen.getByText('20,000,000 ₫')).toBeTruthy();
    expect(screen.getByText('5,000,000 ₫')).toBeTruthy();
  });
});
