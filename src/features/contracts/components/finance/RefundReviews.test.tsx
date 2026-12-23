import { act, render, screen, fireEvent, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, vi } from 'vitest';
import { api } from '@/shared/api/client';
import { RequestRefund, Reviews } from './RefundReviews';
import { describe, expect, it } from 'vitest';
import type { ServiceRequest } from '../../api/contractApi';
import { buildConsolidatedOrders } from './OrderReconciliationPanel';

describe('MF4 billing', () => {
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
  fireEvent.click(await screen.findByText('Yêu cầu hoàn tiền'));
  expect(await screen.findByText(/Đã duyệt, chờ chuyển · 3.000.000/)).toBeTruthy();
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

it('opens the manager inbox on arrival and respects a manual collapse until another request arrives', async () => {
  const client = wrapper();
  const key = ['refund-requests', 0, ''];
  const row = { id: 'one', status: 'SUBMITTED', requested: 250000, description: 'MF4 07-Paid' };
  vi.spyOn(api, 'get').mockResolvedValue({ data: [] });
  render(
    <QueryClientProvider client={client}>
      <Reviews manager />
    </QueryClientProvider>,
  );
  await act(async () => {
    await client.ensureQueryData({ queryKey: key, queryFn: async () => [] });
  });
  act(() => {
    client.setQueryData(key, [row]);
  });
  const header = await screen.findByText('Yêu cầu hoàn tiền');
  await vi.waitFor(() =>
    expect(header.closest('[aria-expanded]')?.getAttribute('aria-expanded')).toBe('true'),
  );
  fireEvent.click(header);
  act(() => {
    client.setQueryData(key, [{ ...row, description: 'Updated' }]);
  });
  await screen.findByText(/Updated/);
  expect(header.closest('[aria-expanded]')?.getAttribute('aria-expanded')).toBe('false');
  act(() => {
    client.setQueryData(key, [{ ...row, id: 'two' }, row]);
  });
  await vi.waitFor(() =>
    expect(header.closest('[aria-expanded]')?.getAttribute('aria-expanded')).toBe('true'),
  );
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
    await screen.findByText('Yêu cầu hoàn tiền');
    act(() => {
      client.setQueryData(['refund-requests', 0, ''], [{ ...row, status }]);
    });
    await vi.waitFor(() => {
      for (const key of keys) expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    });
  },
);
