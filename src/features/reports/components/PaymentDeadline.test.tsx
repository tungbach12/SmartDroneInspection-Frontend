import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider, LOCALE_STORAGE_KEY } from '@/shared/i18n/LocaleProvider';
import { CustomerReportSettlementCard } from './CustomerReportSettlementCard';

const dueAt = '2026-12-08T03:00:00Z';

function card(status = 'PAYMENT_DUE', balance = 700000, deadline: string | null = dueAt) {
  return (
    <LocaleProvider>
      <CustomerReportSettlementCard
        inspectionId="insp-1"
        isPaid={status === 'PAID'}
        paymentStatus={{
          reportAccepted: true, paid: status === 'PAID', paymentStatus: status,
          amount: 1000000, depositStatus: 'PAID', depositAmount: 300000,
          balanceAmount: balance, paymentDueAt: deadline, checkoutUrl: null, orderCode: null,
        }}
        isReportAccepted
        versionId="v1"
        versionNo={1}
        acceptPending={false}
        disputeSubmitted={false}
        onAcceptReport={vi.fn()}
        onOpenDispute={vi.fn()}
        sepayPending={false}
        onProceedToSepay={vi.fn()}
      />
    </LocaleProvider>
  );
}

describe('Customer payment deadline', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T03:00:00Z'));
    localStorage.setItem(LOCALE_STORAGE_KEY, 'vi');
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    localStorage.removeItem(LOCALE_STORAGE_KEY);
  });

  it('updates at Vietnam midnight and immediately after the exact deadline', () => {
    const { rerender } = render(card());
    expect(screen.getByText('Còn 7 ngày để thanh toán')).toBeTruthy();
    expect(screen.getByText(/Hạn thanh toán.*10:00/)).toBeTruthy();
    const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
    const day = 86400000;
    advance(4 * day);
    expect(screen.getByText('Còn 3 ngày để thanh toán')).toBeTruthy();
    advance(2 * day);
    expect(screen.getByText('Còn 1 ngày để thanh toán')).toBeTruthy();
    advance(14 * 3600000);
    expect(screen.getByText('Hôm nay đến hạn thanh toán')).toBeTruthy();
    advance(10 * 3600000);
    expect(screen.getByText('Hôm nay đến hạn thanh toán')).toBeTruthy();
    advance(1);
    expect(screen.getByText('Đã quá hạn dưới 1 ngày')).toBeTruthy();
    advance(14 * 3600000);
    expect(screen.getByText('Đã quá hạn 1 ngày')).toBeTruthy();
    advance(day);
    expect(screen.getByText('Đã quá hạn 2 ngày')).toBeTruthy();
    rerender(card('PAID'));
    expect(screen.queryByText(/Đã quá hạn/)).toBeNull();
  });

  it('uses a custom term and refreshes on return to the tab', () => {
    render(card('PAYMENT_DUE', 700000, '2026-12-11T03:00:00Z'));
    expect(screen.getByText('Còn 10 ngày để thanh toán')).toBeTruthy();
    vi.setSystemTime(new Date('2026-12-12T17:00:00Z'));
    act(() => { window.dispatchEvent(new Event('focus')); });
    expect(screen.getByText('Đã quá hạn 2 ngày')).toBeTruthy();
  });

  it('does not invent deadlines or warn for cancelled and zero-balance payments', () => {
    const { rerender } = render(card('PAYMENT_DUE', 700000, null));
    expect(screen.queryByText(/ngày để thanh toán/)).toBeNull();
    rerender(card('CANCELLED'));
    expect(screen.queryByText(/ngày để thanh toán/)).toBeNull();
    rerender(card('PAYMENT_DUE', 0));
    expect(screen.queryByText(/ngày để thanh toán/)).toBeNull();
  });
});
