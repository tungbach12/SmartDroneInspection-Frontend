import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { FullRefundPanel } from './FullRefundPanel';
import { contractApi } from '../api/contractApi';

vi.mock('../api/contractApi', () => ({
  contractApi: {
    refundReview: vi.fn(), requestFullRefund: vi.fn(), approveRefund: vi.fn(),
    cancelOccurrenceRefund: vi.fn(), completeOccurrenceRefund: vi.fn(),
  },
}));
vi.mock('@/shared/i18n/LocaleProvider', () => ({
  useLocale: () => ({ locale: 'en', formatDateTime: (time: string) => time }),
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

function open(status?: 'REQUESTED' | 'APPROVED' | 'REFUNDED', customer = false) {
  vi.mocked(contractApi.refundReview).mockResolvedValue({
    amount: 100000, eligible: !status, days: 7, deadline: '2026-12-29', inspectorPaid: false,
    history: status ? [{
      id: 'refund', amount: 100000, requestReference: 'FULL-1', status,
      requestedAt: '2026-12-22', reason: 'Mistake', rejection: null, transferReference: null,
    }] : [],
  });
  render(<QueryClientProvider client={new QueryClient()}>
    <FullRefundPanel requestId="req" occurrenceId="occ" customer={customer} />
  </QueryClientProvider>);
}

it('requires a reason and sends no editable amount', async () => {
  open(undefined, true);
  const submit = await screen.findByText('Request full refund');
  expect((submit as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Mistake' } });
  fireEvent.click(submit);
  await waitFor(() => expect(contractApi.requestFullRefund).toHaveBeenCalledWith('req', 'occ', 'Mistake', []));
});

it('approves without marking the bank transfer complete', async () => {
  open('REQUESTED');
  fireEvent.click(await screen.findByText('Approve full refund'));
  await waitFor(() => expect(contractApi.approveRefund).toHaveBeenCalledWith('req', 'occ', 'refund'));
  expect(contractApi.completeOccurrenceRefund).not.toHaveBeenCalled();
});

it('requires a reason when declining', async () => {
  open('REQUESTED');
  const button = await screen.findByText('Decline request');
  expect((button as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Evidence missing' } });
  fireEvent.click(button);
  await waitFor(() => expect(contractApi.cancelOccurrenceRefund).toHaveBeenCalledWith('req', 'occ', 'refund', 'Evidence missing'));
});

it('requires a transfer reference after approval', async () => {
  open('APPROVED');
  const button = await screen.findByText('Confirm full transfer');
  expect((button as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Transfer reference'), { target: { value: 'BANK-1' } });
  for (const [label, value] of [[/Recipient bank/,'ABC'],[/Recipient account/,'12345'],[/Account holder/,'Customer'],[/Transfer time/,'2026-01-01T10:30']] as const) {
    fireEvent.change(screen.getByLabelText(label), {target:{value}});
  }
  fireEvent.change(screen.getByLabelText('Transfer receipt'), {target:{files:[new File(['%PDF-1.4'], 'proof.pdf', {type:'application/pdf'})]}});
  await waitFor(()=>expect((button as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(button);
  await waitFor(() => expect(contractApi.completeOccurrenceRefund).toHaveBeenCalledWith(
    'req', 'occ', 'refund', expect.objectContaining({ externalReference: 'BANK-1' }),
  ));
});

it('does not offer another request for a refunded payment', async () => {
  open('REFUNDED', true);
  expect(await screen.findByText(/Refunded/)).toBeTruthy();
  expect(screen.queryByText('Request full refund')).toBeNull();
});
