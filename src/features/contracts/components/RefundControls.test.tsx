import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServiceRequestOccurrence } from '../api/contractApi';
import { RefundControls } from './RefundControls';

const mocks = vi.hoisted(() => ({
  finance: { data: undefined as unknown, isError: false },
  initiate: { mutateAsync: vi.fn(), isPending: false },
  complete: { mutateAsync: vi.fn(), isPending: false },
  cancel: { mutateAsync: vi.fn(), isPending: false },
  reconcile: { mutateAsync: vi.fn(), isPending: false },
  recovery: { mutateAsync: vi.fn(), isPending: false },
}));

vi.mock('../hooks/useContracts', () => ({
  useOccurrenceFinance: () => mocks.finance,
  useInitiateOccurrenceRefund: () => mocks.initiate,
  useCompleteOccurrenceRefund: () => mocks.complete,
  useCancelOccurrenceRefund: () => mocks.cancel,
  useReconcileRefundAllocation: () => mocks.reconcile,
  useRecordReceivableRecovery: () => mocks.recovery,
}));

vi.mock('@/shared/i18n/LocaleProvider', () => ({
  useLocale: () => ({
    t: (key: string) => key,
    formatNumber: (value: number) => String(value),
  }),
}));

const occurrence = (overrides: Partial<ServiceRequestOccurrence> = {}): ServiceRequestOccurrence =>
  ({
    id: 'occ-1',
    totalPrice: 10000000,
    payout: { status: 'ELIGIBLE' },
    refunds: [],
    ...overrides,
  }) as ServiceRequestOccurrence;

const renderControls = (
  props: Partial<Parameters<typeof RefundControls>[0]> = {},
): ReturnType<typeof render> =>
  render(
    <RefundControls
      requestId="req-1"
      occurrence={occurrence()}
      enabled
      onChanged={vi.fn()}
      onError={vi.fn()}
      {...props}
    />,
  );

const initiateButton = () =>
  screen.getByRole('button', { name: 'Initiate refund' }) as HTMLButtonElement;

const fillInitiateFields = (amount = '2500000') => {
  fireEvent.change(screen.getByLabelText('Refund amount'), { target: { value: amount } });
  fireEvent.change(screen.getByLabelText('Reason'), {
    target: { value: 'Customer partial refund' },
  });
};

describe('RefundControls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.finance.data = { refunds: [], inspectorReceivables: [] };
    mocks.finance.isError = false;
  });

  afterEach(cleanup);

  it('keeps "Initiate refund" disabled until amount and reason are filled and removes Request reference input', () => {
    renderControls();

    expect(initiateButton().disabled).toBe(true);
    expect(screen.queryByLabelText('Request reference')).toBeNull();
    expect(screen.queryByLabelText('Reason code')).toBeNull();
    expect(screen.queryByLabelText('Inspector receivable plan')).toBeNull();

    fillInitiateFields();

    expect(initiateButton().disabled).toBe(false);
  });

  it('keeps the button disabled while the occurrence finance ledger is still loading', () => {
    mocks.finance.data = undefined;
    renderControls();

    fillInitiateFields();

    expect(initiateButton().disabled).toBe(true);
  });

  it('rejects a zero, negative, or over-limit refund amount before calling the API', () => {
    renderControls();

    fillInitiateFields('0');
    expect(initiateButton().disabled).toBe(true);

    fillInitiateFields('12000000');
    expect(initiateButton().disabled).toBe(true);
  });

  it('auto-generates requestReference and sends zero receivable and zero absorbed plan when payout is not yet paid', async () => {
    renderControls();
    fillInitiateFields('2500000');

    fireEvent.click(initiateButton());
    await waitFor(() => {
      expect(mocks.initiate.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 2500000,
          requestReference: expect.stringMatching(/^REF-OCC-1-/),
          reason: 'Customer partial refund',
          inspectorReceivableAmount: 0,
          platformAbsorbedAmount: 0,
        }),
      );
    });
  });

  it('sends 100% platform absorption with zero inspector receivable when payout was already paid', async () => {
    renderControls({ occurrence: occurrence({ payout: { status: 'PAID' } as never }) });

    fillInitiateFields('1000000');
    expect(screen.queryByLabelText('Inspector receivable plan')).toBeNull();
    expect(screen.queryByLabelText('Platform absorbed plan')).toBeNull();
    expect(initiateButton().disabled).toBe(false);

    fireEvent.click(initiateButton());
    await waitFor(() => {
      expect(mocks.initiate.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 1000000,
          requestReference: expect.stringMatching(/^REF-OCC-1-/),
          inspectorReceivableAmount: 0,
          platformAbsorbedAmount: 1000000,
        }),
      );
    });
  });

  it('hides the Initiate refund form when an INITIATED or COMPLETED refund exists, and shows it again if only CANCELLED exists', () => {
    mocks.finance.data = {
      refunds: [{ id: 'r1', status: 'INITIATED', amount: 1500000, requestReference: 'REF-1' }],
      inspectorReceivables: [],
    };
    const { rerender } = renderControls();
    expect(screen.queryByRole('button', { name: 'Initiate refund' })).toBeNull();

    mocks.finance.data = {
      refunds: [{ id: 'r1', status: 'COMPLETED', amount: 1500000, requestReference: 'REF-1', inspectorPayoutReduction: 0 }],
      inspectorReceivables: [],
    };
    rerender(
      <RefundControls
        requestId="req-1"
        occurrence={occurrence()}
        enabled
        onChanged={vi.fn()}
        onError={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Initiate refund' })).toBeNull();

    mocks.finance.data = {
      refunds: [{ id: 'r1', status: 'CANCELLED', amount: 1500000, cancellationReason: 'Rejected' }],
      inspectorReceivables: [],
    };
    rerender(
      <RefundControls
        requestId="req-1"
        occurrence={occurrence()}
        enabled
        onChanged={vi.fn()}
        onError={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Initiate refund' })).toBeTruthy();
  });

  it('completes an INITIATED refund as 100% platform-absorbed with only Transfer reference', async () => {
    mocks.finance.data = {
      refunds: [{ id: 'r1', status: 'INITIATED', amount: 1500000, requestReference: 'REF-1' }],
      inspectorReceivables: [],
    };
    renderControls();

    expect(screen.queryByLabelText('Inspector payout reduction')).toBeNull();
    expect(screen.queryByLabelText('Platform commission adjustment')).toBeNull();
    expect(screen.queryByLabelText('Reason for deletion')).toBeNull();

    const completeBtn = screen.getByRole('button', { name: 'Complete refund' }) as HTMLButtonElement;
    expect(completeBtn.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Transfer reference'), {
      target: { value: ' FT-999 ' },
    });
    expect(completeBtn.disabled).toBe(false);

    fireEvent.click(completeBtn);
    await waitFor(() => {
      expect(mocks.complete.mutateAsync).toHaveBeenCalledWith({
        inspectorPayoutReduction: 0,
        platformCommissionAdjustment: 0,
        platformAbsorbedAmount: 1500000,
        externalReference: 'FT-999',
      });
    });
  });

  it('opens a deletion reason dialog when clicking Delete on an INITIATED refund and cancels upon confirmation', async () => {
    mocks.finance.data = {
      refunds: [{ id: 'r1', status: 'INITIATED', amount: 1500000, requestReference: 'REF-1' }],
      inspectorReceivables: [],
    };
    renderControls();

    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    const confirmBtn = screen.getByRole('button', { name: 'Confirm delete' }) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Reason for deletion'), {
      target: { value: ' Customer withdrew request ' },
    });
    expect(confirmBtn.disabled).toBe(false);

    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(mocks.cancel.mutateAsync).toHaveBeenCalledWith({
        reason: 'Customer withdrew request',
      });
    });
  });

  it('does not show a payout-hold warning while a refund is still INITIATED', () => {
    renderControls({
      occurrence: occurrence({
        payout: { status: 'ELIGIBLE' } as never,
        refunds: [{ id: 'r1', status: 'INITIATED', amount: 100, requestReference: 'REF-1' }] as never,
      }),
    });

    expect(screen.queryByText(/Inspector payout is on hold/)).toBeNull();
  });

  it('does not render the refund ledger when the control is disabled', () => {
    mocks.finance.data = {
      refunds: [{ id: 'r1', status: 'INITIATED', amount: 100, requestReference: 'REF-1' }],
      inspectorReceivables: [],
    };
    renderControls({
      enabled: false,
      occurrence: occurrence({
        refunds: [{ id: 'r1', status: 'INITIATED', amount: 100 }] as never,
      }),
    });

    expect(screen.queryByRole('button', { name: 'Complete refund' })).toBeNull();
  });

  it('surfaces an error when the finance ledger fails to load', () => {
    mocks.finance.isError = true;
    renderControls();

    expect(screen.getByText(/Refund and receivable ledger could not be loaded/)).toBeTruthy();
  });

  it('reports a failed action through onError instead of swallowing it', async () => {
    const onError = vi.fn();
    mocks.initiate.mutateAsync.mockRejectedValueOnce(new Error('REFUND_REQUEST_REFERENCE_DUPLICATE'));
    renderControls({ onError });

    fillInitiateFields();
    fireEvent.click(initiateButton());
    await waitFor(() => {
      expect(onError).toHaveBeenCalledWith('REFUND_REQUEST_REFERENCE_DUPLICATE');
    });
  });
});
