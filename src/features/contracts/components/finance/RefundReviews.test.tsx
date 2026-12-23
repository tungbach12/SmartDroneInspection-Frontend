import { act, render, screen, fireEvent, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, vi } from 'vitest';
import { api } from '@/shared/api/client';
import { RequestRefund, Reviews } from './RefundReviews';
import { describe, expect, it } from 'vitest';
import type { ServiceRequest } from '../../api/contractApi';
import { buildConsolidatedOrders } from './OrderReconciliationPanel';

describe('MF4 billing', () => {
  it('orders contracts by latest payment, breaking simultaneous payments by numeric reference', () => {
    const paidAt = '2026-12-23T10:54:28.695765+07:00';
    const requests = ['9', '10', '13', 'deposit', 'unpaid'].map((id) => ({
      id, depositAmount: 300, createdAt: '2026-12-24T00:00:00Z',
      depositStatus: id === 'unpaid' ? 'PENDING' : 'PAID',
      depositConfirmedAt: id === 'deposit' ? paidAt.replace('695765', '695766') : null,
      occurrences: ['9', '10', '13'].includes(id) ? [
        {id, paymentStatus: 'PAID', paymentConfirmedAt: paidAt, paymentReference: 'MF4-PAY-' + id},
        {id: id + '-old', paymentStatus: 'PAID', paymentConfirmedAt: '2026-12-20T00:00:00Z'},
      ] : [],
    })) as unknown as ServiceRequest[];
    expect(buildConsolidatedOrders({ requests, deposits: [] }).map(o => o.requestId))
      .toEqual(['deposit', '13', '10', '9', 'unpaid']);
  });
  it('counts unsigned deposits and keeps paid balances separate from refunds', () => {
    const requests = Array.from({ length: 14 }, (_, i) => ({
      id: String(i),
      depositAmount: 3300000,
      depositRate: 30,
      depositStatus: i === 13 ? 'PENDING' : 'PAID',
      contractFileName: i === 13 ? null : 'signed.pdf',
      occurrences: [
        {
          id: 'o' + i,
          occurrenceIndex: 1,
          totalPrice: 11000000,
          depositAllocatedAmount: 3300000,
          paymentStatus: i < 7 ? 'PAID' : i < 12 ? 'PAYMENT_DUE' : 'PENDING',
          refundedAmount: i === 0 ? 3000000 : 0,
        },
      ],
    })) as unknown as ServiceRequest[];
    const orders = buildConsolidatedOrders({ requests, deposits: [] });
    expect(orders).toHaveLength(14);
    expect(orders.filter((o) => o.statusCategory === 'ACTION_REQUIRED')).toHaveLength(6);
    expect(orders.filter((o) => o.statusCategory === 'FULLY_PAID')).toHaveLength(7);
    expect(orders.filter((o) => o.statusCategory === 'IN_PROGRESS')).toHaveLength(1);
    expect(orders.reduce((n, o) => n + o.contractTotal, 0)).toBe(154000000);
    expect(orders.reduce((n, o) => n + o.totalPaidToDate, 0)).toBe(96800000);
    expect(orders.reduce((n, o) => n + o.totalPaidToDate - o.refundedTotal, 0)).toBe(93800000);
    expect(orders.find((o) => o.requestId === '13')?.remainingDue).toBe(11000000);
  });
  it('removes waived balances without losing paid transactions', () => {
    const requests = [
      {
        id: 'x',
        status: 'CANCELLED',
        depositStatus: 'PAID',
        depositAmount: 3300000,
        occurrences: [{ id: 'o', status: 'CANCELLED', totalPrice: 11000000, paymentStatus: 'PAYMENT_DUE' }],
      },
    ] as unknown as ServiceRequest[];
    const [order] = buildConsolidatedOrders({ requests, deposits: [] });
    expect(order?.remainingDue).toBe(0);
    expect(order?.totalPaidToDate).toBe(3300000);
    expect(order?.statusCategory).toBe('CANCELLED');
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
function wrapper() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}
it('opens an available paid scope ahead of an ineligible deposit', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: [
      {
        occurrenceId: null,
        collected: 3300000,
        held: 0,
        returned: 0,
        blocked: 'DEPOSIT_NOT_CANCELLED',
        available: 0,
      },
      {
        occurrenceId: 'o',
        reference: 'SET-001',
        collected: 11000000,
        held: 0,
        returned: 3000000,
        available: 8000000,
        partial: true,
      },
    ],
  });
  render(
    <QueryClientProvider client={wrapper()}>
      <RequestRefund id="test" />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByText('Yêu cầu hoàn tiền'));
  const field = (await screen.findByRole('spinbutton')) as HTMLInputElement;
  expect(field.max).toBe('8000000');
  expect(field.value).toBe('8000000');
});
it('shows an approval separately from completion', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({
    data: [
      {
        id: 'review-a',
        description: 'Tower',
        requested: 5000000,
        approved: 3000000,
        status: 'APPROVED',
      },
    ],
  });
  render(
    <QueryClientProvider client={wrapper()}>
      <Reviews />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Yêu cầu hoàn tiền' }));
  expect(await screen.findByText('3.000.000 đ')).toBeTruthy();
  expect(screen.getByText('Đã duyệt, chờ chuyển')).toBeTruthy();
});

it.each([
  ['ACTIVE_REQUEST', 'SUBMITTED', 'Đang chờ duyệt'],
  ['ACTIVE_REQUEST', 'APPROVED', 'Đang xử lý hoàn tiền'],
  ['EXPIRED', 'CANCELLED', 'Đã hết thời hạn hoàn tiền'],
  ['LIMIT_REACHED', 'COMPLETED', 'Đã hoàn 3.000.000 đ'],
  [null, 'REJECTED', 'Xem lý do từ chối'],
])('renders %s and %s for the selected order', async (blocked, status, label) => {
  vi.spyOn(api, 'get').mockImplementation(
    async (url) =>
      ({
        data: url.includes('eligibility')
          ? [{ occurrenceId: 'a', blocked, returned: status === 'COMPLETED' ? 3000000 : 0 }]
          : [
              { request_id: 'other', occurrence_id: 'a', status: 'REJECTED' },
              { request_id: 'test', occurrence_id: 'a', status, decision_note: 'Sai khoản thu' },
            ],
      }) as Awaited<ReturnType<typeof api.get>>,
  );
  render(
    <QueryClientProvider client={wrapper()}>
      <RequestRefund id="test" />
    </QueryClientProvider>,
  );
  const action = await screen.findByText(label!);
  if (status === 'REJECTED') {
    fireEvent.click(action);
    expect(screen.getByText('Sai khoản thu')).toBeTruthy();
    expect(screen.getByText('Yêu cầu hoàn tiền')).toBeTruthy();
  } else expect(screen.queryByText('Yêu cầu hoàn tiền')).toBeNull();
});

it('shows a new manager request without losing the selected status filter', async () => {
  const client = wrapper();
  vi.spyOn(api, 'get').mockResolvedValue({ data: [] });
  render(
    <QueryClientProvider client={client}>
      <Reviews manager />
    </QueryClientProvider>,
  );
  await screen.findByText('Chưa có yêu cầu hoàn tiền');
  fireEvent.click(screen.getByText('Chờ xét duyệt'));
  act(() => {
    client.setQueryData(
      ['refund-requests', 0, ''],
      [
        { id: 'a', status: 'SUBMITTED', requested: 250000, description: 'MF4 07-Paid' },
        { id: 'b', status: 'REJECTED', requested: 100, description: 'Other' },
      ],
    );
  });
  await screen.findByText('MF4 07-Paid');
  expect(screen.queryByText('Other')).toBeNull();
});
it.each(['APPROVED', 'REJECTED', 'COMPLETED'])(
  'refreshes customer balances and the open order on %s',
  async (status) => {
    const client = wrapper();
    const row = {
      id: 'review',
      request_id: 'order',
      requested: 250000,
      status: status === 'COMPLETED' ? 'APPROVED' : 'SUBMITTED',
    };
    vi.spyOn(api, 'get').mockResolvedValue({ data: [row] });
    const keys = [
      ['refund-eligibility', 'order'],
      ['review', 'review'],
      ['finance-history', 'customer', 'summary'],
      ['finance-history', 'customer', 'detail', 'flight'],
      ['refund-requests', 0, status],
    ];
    for (const key of keys) client.setQueryData(key, []);
    render(
      <QueryClientProvider client={client}>
        <Reviews customer />
      </QueryClientProvider>,
    );
    await screen.findByText('RF-REVIEW');
    act(() => {
      client.setQueryData(['refund-requests', 0, ''], [{ ...row, status }]);
    });
    await vi.waitFor(() => {
      for (const key of keys) expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    });
  },
);

it('requires an explicit in-app confirmation before a manager decision', async () => {
  const row = { id: 'review', status: 'SUBMITTED', requested: 500000, description: 'MF4' };
  vi.spyOn(api, 'get').mockImplementation(
    async (url) => ({ data: url.endsWith('/review') ? row : [row] }) as Awaited<ReturnType<typeof api.get>>,
  );
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: 'review' });
  render(
    <QueryClientProvider client={wrapper()}>
      <Reviews manager />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByText('Xem xét'));
  fireEvent.click(await screen.findByRole('button', { name: 'Duyệt hoàn tiền' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Quay lại' }));
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole('button', { name: 'Duyệt hoàn tiền' }));
  await screen.findByText(/Duyệt hoàn tiền · 500.000/);
  fireEvent.click(await screen.findByRole('button', { name: 'Xác nhận' }));
  await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  expect(post).toHaveBeenCalledWith(
    '/refund-requests/review/decision',
    expect.objectContaining({ action: 'APPROVE', amount: 500000 }),
  );
});

it('waits for the contract before offering to allocate the full refund', async () => {
  const row = {
    id: 'qa',
    request_id: 'order',
    occurrence_id: 'flight',
    description: 'MF4',
    status: 'SUBMITTED',
    requested: 11000000,
    transfer_due: 9350000,
    commission: 1650000,
  };
  vi.spyOn(api, 'get').mockResolvedValue({ data: [row] });
  const client = wrapper();
  render(
    <QueryClientProvider client={client}>
      <Reviews manager selected="qa" />
    </QueryClientProvider>,
  );
  const approve = await screen.findByRole('button', { name: 'Duyệt hoàn tiền' });
  expect((approve as HTMLButtonElement).disabled).toBe(true);
  act(() => {
    client.setQueryData(['contracts', 'requests', 'order'], {
      occurrences: [{ id: 'flight', commissionRate: 15 }],
    });
  });
  await vi.waitFor(() => expect((approve as HTMLButtonElement).disabled).toBe(false));
  expect(screen.getByText('9.350.000 đ')).toBeTruthy();
  expect(screen.getByText('1.650.000 đ')).toBeTruthy();
});
