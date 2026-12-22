import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServiceRequestOccurrence } from '../api/contractApi';
import { RefundControls } from './RefundControls';

vi.mock('./FullRefundPanel', () => ({ FullRefundPanel: () => <div>Full refund review</div> }));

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

describe('RefundControls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.finance.data = { refunds: [], inspectorReceivables: [] };
    mocks.finance.isError = false;
  });

  afterEach(cleanup);

  it('only allows customer-initiated requests for new refunds', () => {
    renderControls();
    expect(screen.getByText('Full refund review')).toBeTruthy();
    expect(screen.queryByLabelText('Refund amount')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Initiate refund' })).toBeNull();
  });

  it('completes an INITIATED refund as 100% platform-absorbed with only transfer reference', async () => {
    mocks.finance.data = {
      refunds: [{ id: 'r1', status: 'INITIATED', amount: 1500000, requestReference: 'REF-1' }],
      inspectorReceivables: [],
    };
    renderControls();

    expect(screen.queryByLabelText('Inspector payout reduction')).toBeNull();
    expect(screen.queryByLabelText('Platform commission adjustment')).toBeNull();

    const completeBtn = screen.getByRole('button', { name: 'Complete refund' }) as HTMLButtonElement;
    expect(completeBtn.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('External transfer reference'), {
      target: { value: ' FT-999 ' },
    });
  for (const [label, value] of [[/Recipient bank/,'ABC'],[/Recipient account/,'12345'],[/Account holder/,'Customer'],[/Transfer time/,'2026-01-01T10:30']] as const) {
    fireEvent.change(screen.getByLabelText(label), {target:{value}});
  }
  fireEvent.change(screen.getByLabelText('Transfer receipt'), {target:{files:[new File(['%PDF-1.4'], 'proof.pdf', {type:'application/pdf'})]}});
    await waitFor(()=>expect(completeBtn.disabled).toBe(false));

    fireEvent.click(completeBtn);
    await waitFor(() => {
      expect(mocks.complete.mutateAsync).toHaveBeenCalledWith({
        inspectorPayoutReduction: 0,
        platformCommissionAdjustment: 0,
        platformAbsorbedAmount: 1500000,
        externalReference: 'FT-999',
        proof: expect.objectContaining({accountNumber:'12345'}),
      });
    });
  });

  it('cancels an INITIATED refund with cancellation reason', async () => {
    mocks.finance.data = {
      refunds: [{ id: 'r1', status: 'INITIATED', amount: 1500000, requestReference: 'REF-1' }],
      inspectorReceivables: [],
    };
    renderControls();

    fireEvent.change(screen.getByLabelText('Cancellation reason'), {
      target: { value: ' Customer withdrew request ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel refund' }));
    await waitFor(() => {
      expect(mocks.cancel.mutateAsync).toHaveBeenCalledWith({
        reason: 'Customer withdrew request',
      });
    });
  });

  it('keeps payout available while a refund is still INITIATED', () => {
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
});
