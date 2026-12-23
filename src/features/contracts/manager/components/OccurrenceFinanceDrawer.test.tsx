import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/shared/i18n/LocaleProvider';
import type { ServiceRequestOccurrence } from '../../api/contractApi';
import { OccurrenceFinanceDrawer } from './OccurrenceFinanceDrawer';

vi.mock('../../components/FullRefundPanel', () => ({ FullRefundPanel: () => <div>Full refund review</div> }));

const mocks = vi.hoisted(() => ({
  confirmPayment: { mutateAsync: vi.fn(), isPending: false },
  cancelUnpaidOrder: { mutateAsync: vi.fn(), isPending: false },
  finance: { data: { refunds: [], inspectorReceivables: [] }, isError: false },
  initiate: { mutateAsync: vi.fn(), isPending: false },
  complete: { mutateAsync: vi.fn(), isPending: false },
  cancel: { mutateAsync: vi.fn(), isPending: false },
  reconcile: { mutateAsync: vi.fn(), isPending: false },
  recovery: { mutateAsync: vi.fn(), isPending: false },
}));

vi.mock('../../hooks/useContracts', () => ({
  useConfirmOccurrencePayment: () => mocks.confirmPayment,
  useCancelUnpaidPaymentOrder: () => mocks.cancelUnpaidOrder,
  useOccurrenceFinance: () => mocks.finance,
  useInitiateOccurrenceRefund: () => mocks.initiate,
  useCompleteOccurrenceRefund: () => mocks.complete,
  useCancelOccurrenceRefund: () => mocks.cancel,
  useReconcileRefundAllocation: () => mocks.reconcile,
  useRecordReceivableRecovery: () => mocks.recovery,
}));

describe('OccurrenceFinanceDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders a centered customer collection & refunds dialog with rounded VND and no manual UNC payout inputs', () => {
    const occurrence = {
      id: 'occ-1',
      inspectionId: '7b499ce2-0337-4eda-8091-eeba5161ab58',
      occurrenceIndex: 1,
      paymentStatus: 'PAID',
      totalPrice: 12000000,
      payment: { status: 'PAID', method: 'VNPAY', gatewayOrderCode: 1858020523 },
      payout: { status: 'ELIGIBLE' },
      refunds: [],
    } as unknown as ServiceRequestOccurrence;

    render(
      <LocaleProvider>
        <OccurrenceFinanceDrawer
          open
          onClose={vi.fn()}
          requestId="req-1"
          occurrence={occurrence}
          isOneTime
          onChanged={vi.fn()}
        />
      </LocaleProvider>,
    );

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Customer collection & refunds')).toBeTruthy();
    expect(screen.getByText('INV-7B499CE2')).toBeTruthy();
    expect(screen.queryByText('Base fee')).toBeNull();
    expect(screen.queryByText(/VAT/)).toBeNull();
    expect(screen.queryByText(/TNCN/)).toBeNull();
    expect(screen.getAllByText('12,000,000 ₫').length).toBeGreaterThan(0);
    expect(screen.getByText('Full refund review')).toBeTruthy();

    expect(screen.queryByPlaceholderText('Bank transfer reference (e.g. UNC-VCB-20261110)')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Settle Inspector payout' })).toBeNull();
    expect(screen.queryByText(/Inspector net payout/)).toBeNull();
  });

  it('confirms the API balance rather than the contract total after a paid deposit', async () => {
    const occurrence = {
      id: 'occ-3',
      occurrenceIndex: 1,
      paymentStatus: 'PAYMENT_DUE',
      totalPrice: 11000000,
      reportAcceptedAt: '2026-11-24T10:00:00Z',
      payment: { status: 'PAYMENT_DUE', depositStatus: 'PAID', balanceAmount: 7700000 },
    } as ServiceRequestOccurrence;

    render(
      <LocaleProvider>
        <OccurrenceFinanceDrawer
          open
          onClose={vi.fn()}
          requestId="req-1"
          occurrence={occurrence}
          onChanged={vi.fn()}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText('Amount to pay')).toBeTruthy();
    expect(screen.getByText('7,700,000 ₫')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('Wire reference (e.g. FT261123)'), {
      target: { value: ' WIRE-42 ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm payment' }));
    await waitFor(() => {
      expect(mocks.confirmPayment.mutateAsync).toHaveBeenCalledWith({
        paymentReference: 'WIRE-42',
        amount: 7700000,
      });
    });
  });

  it('allows resetting an unpaid gateway order or confirming manual customer collection when PAYMENT_DUE', async () => {
    const onChanged = vi.fn();
    const occurrence = {
      id: 'occ-2',
      occurrenceIndex: 2,
      paymentStatus: 'PAYMENT_DUE',
      totalPrice: 12000000,
      reportAcceptedAt: '2026-11-24T10:00:00Z',
      payment: { status: 'PAYMENT_DUE', gatewayOrderCode: 99887766 },
    } as unknown as ServiceRequestOccurrence;

    render(
      <LocaleProvider>
        <OccurrenceFinanceDrawer
          open
          onClose={vi.fn()}
          requestId="req-1"
          occurrence={occurrence}
          onChanged={onChanged}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText('Occurrence 2 · Customer collection & refunds')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reset order' })).toBeTruthy();
    expect(screen.getByPlaceholderText('Wire reference (e.g. FT261123)')).toBeTruthy();
    expect(screen.getByText('Refund and adjustment controls unlock after customer payment is confirmed.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reset order' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(mocks.cancelUnpaidOrder.mutateAsync).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByPlaceholderText('Wire reference (e.g. FT261123)'), {
      target: { value: 'WIRE-LEGACY' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm payment' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2));
    expect(mocks.confirmPayment.mutateAsync).toHaveBeenCalledWith({
      paymentReference: 'WIRE-LEGACY',
      amount: 12000000,
    });
  });
});
