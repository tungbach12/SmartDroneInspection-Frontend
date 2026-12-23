import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/shared/i18n/LocaleProvider';
import { inspectionApi } from '../api/inspectionApi';
import { PlatformSettlementInvoiceCard } from './PlatformSettlementInvoiceCard';

vi.mock('../api/inspectionApi', () => ({
  inspectionApi: {
    downloadPaymentDocument: vi.fn().mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' })),
  },
}));

describe('PlatformSettlementInvoiceCard', () => {
  afterEach(() => {
    cleanup();
  });

  it('shows customer paid status, rounded invoice total, PDF receipt, and refunds dialog trigger without Inspector payout or base-fee split', () => {
    const onManageFinance = vi.fn();

    render(
      <LocaleProvider>
        <PlatformSettlementInvoiceCard
          inspectionId="7b499ce2-0337-4eda-8091-eeba5161ab58"
          onManageFinance={onManageFinance}
          paymentDetails={{
            reportAccepted: true,
            paid: true,
            paymentStatus: 'PAID',
            orderCode: 1858020523,
            amount: 12000000,
            commissionRate: 15,
            commissionAmount: 1800000,
            inspectorNetPayout: 10200000,
            payoutStatus: 'PAID',
            payoutReference: 'SEPAY-OUT-FT2601',
            paymentMethod: 'VNPAY',
            paymentReference: 'VNPAY-14998899',
            paymentConfirmedAt: '2026-11-24T10:30:00Z',
          }}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText('Customer Settlement')).toBeTruthy();
    expect(screen.getByText('INV-7B499CE2')).toBeTruthy();
    expect(screen.getByText('Customer paid')).toBeTruthy();
    expect(screen.getByText('Accepted')).toBeTruthy();
    expect(screen.getByText('Paid at')).toBeTruthy();
    expect(screen.getByText('VNPay · Order #1858020523 · Ref: VNPAY-14998899')).toBeTruthy();
    expect(screen.getAllByText('12,000,000 ₫').length).toBeGreaterThan(0);

    expect(screen.queryByText('Base fee')).toBeNull();
    expect(screen.queryByText(/VAT/)).toBeNull();
    expect(screen.queryByText(/TNCN/)).toBeNull();
    expect(screen.queryByText('Commission & payout')).toBeNull();
    expect(screen.queryByText('Inspector net payout')).toBeNull();
    expect(screen.queryByText('Go to Inspector Payout')).toBeNull();
    expect(screen.queryByPlaceholderText('Bank transfer reference (e.g. UNC-VCB-20261110)')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Download receipt (PDF)' }));
    expect(vi.mocked(inspectionApi.downloadPaymentDocument)).toHaveBeenCalledWith('7b499ce2-0337-4eda-8091-eeba5161ab58');

    fireEvent.click(screen.getByRole('button', { name: 'Refunds & adjustments' }));
    expect(onManageFinance).toHaveBeenCalledTimes(1);
  });

  it('shows due date, Payment Notice download, and collection controls when report is accepted but unpaid', () => {
    const onManageFinance = vi.fn();

    render(
      <LocaleProvider>
        <PlatformSettlementInvoiceCard
          inspectionId="insp-2"
          onManageFinance={onManageFinance}
          paymentDetails={{
            reportAccepted: true,
            paid: false,
            paymentStatus: 'PAYMENT_DUE',
            orderCode: 1048968707,
            amount: 12000000,
            paymentDueAt: '2026-12-08T00:00:00Z',
            payoutStatus: 'PENDING',
          }}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText('Awaiting customer payment')).toBeTruthy();
    expect(screen.getByText(/Pay by/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download payment notice (PDF)' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Collection & refund controls' }));
    expect(onManageFinance).toHaveBeenCalledTimes(1);
  });

  it('renders only order total without base-fee or VAT breakdown', () => {
    render(
      <LocaleProvider>
        <PlatformSettlementInvoiceCard
          inspectionId="insp-3"
          paymentDetails={{
            reportAccepted: false,
            paid: false,
            paymentStatus: 'PENDING',
            orderCode: 1048968707,
            amount: 5000000,
          }}
        />
      </LocaleProvider>,
    );

    expect(screen.queryByText('Base fee')).toBeNull();
    expect(screen.queryByText(/VAT/)).toBeNull();
    const orderTotal = screen.getByText('Order total');
    expect(orderTotal.parentElement?.nextElementSibling?.textContent).toBe('5,000,000 ₫');
  });

  it('separates deposit and final balance payments clearly when deposit exists', () => {
    render(
      <LocaleProvider>
        <PlatformSettlementInvoiceCard
          inspectionId="insp-4"
          paymentDetails={{
            reportAccepted: true,
            paid: true,
            paymentStatus: 'PAID',
            orderCode: 1154805629,
            amount: 14000000,
            depositRate: 30,
            depositStatus: 'PAID',
            depositAmount: 4200000,
            depositPaidAt: '2026-12-18T03:15:00Z',
            depositOrderCode: 1400241217,
            depositPaymentMethod: 'SEPAY',
            depositPaymentReference: 'FT260001',
            balanceAmount: 9800000,
            paymentMethod: 'SEPAY',
            paymentConfirmedAt: '2026-12-20T06:32:00Z',
          }}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText('Paid in full (2 payments)')).toBeTruthy();
    expect(screen.getByText('Final order #1154805629')).toBeTruthy();
    expect(screen.getByText('Payment 1 · Deposit (30%)')).toBeTruthy();
    expect(screen.getByText(/Order #1400241217/)).toBeTruthy();
    expect(screen.getByText(/Ref: FT260001/)).toBeTruthy();
    expect(screen.getByText('Payment 2 · Final balance (70%)')).toBeTruthy();
    expect(screen.getByText(/Order #1154805629/)).toBeTruthy();
    expect(screen.getByText('Contract total')).toBeTruthy();
    expect(screen.getByText('Deposit paid (30%)')).toBeTruthy();
    expect(screen.getByText('Final balance paid')).toBeTruthy();
    expect(screen.getAllByText('9,800,000 ₫').length).toBeGreaterThanOrEqual(2);
  });

  it('shows remaining balance due instead of contract total in status box when unpaid with deposit', () => {
    render(
      <LocaleProvider>
        <PlatformSettlementInvoiceCard
          inspectionId="insp-5"
          paymentDetails={{
            reportAccepted: true,
            paid: false,
            paymentStatus: 'PAYMENT_DUE',
            orderCode: 1154805629,
            amount: 14000000,
            depositRate: 30,
            depositStatus: 'PAID',
            depositAmount: 4200000,
            balanceAmount: 9800000,
            paymentDueAt: '2026-12-25T00:00:00Z',
          }}
        />
      </LocaleProvider>,
    );

    expect(screen.getByText('Awaiting customer payment')).toBeTruthy();
    expect(screen.getByText('9,800,000 ₫ due')).toBeTruthy();
  });
});
