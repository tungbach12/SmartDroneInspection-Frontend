import { expect, it } from 'vitest';
import type { ContractDepositHistoryItem, ManagerFinanceHistoryItem } from '../api/contractApi';
import { contractRateLabel, buildManagerRevenueLedgerRows, filterAndSortManagerRevenueLedgerRows } from './managerRevenueLedger';

it('sorts confirmed deposits and settlements together, ignoring later payout updates', () => {
  const items = [
    { occurrenceId: 'a', paymentConfirmedAt: '2026-12-23T01:00:00.001001Z', paymentReference: 'PAY-9' },
    { occurrenceId: 'b', paymentConfirmedAt: '2026-12-23T01:00:00.001001Z', paymentReference: 'PAY-13' },
    { occurrenceId: 'c', paymentConfirmedAt: null, payoutUpdatedAt: '2026-12-24T00:00:00Z', paymentReference: 'PAY-99' },
  ] as ManagerFinanceHistoryItem[];
  const deposits = [
    { requestId: 'd', amount: 500, confirmedAt: '2026-12-23T01:00:00.001002Z', reference: 'DEP-1' },
  ] as ContractDepositHistoryItem[];
  const rows = buildManagerRevenueLedgerRows(items, deposits);
  const sorted = (sortOrder: 'DATE_DESC' | 'DATE_ASC') =>
    filterAndSortManagerRevenueLedgerRows(rows, {
      sortOrder, typeFilter: 'ALL', methodFilter: 'ALL', statusFilter: 'ALL', search: '',
    }).map(row => row.reference);
  expect(sorted('DATE_DESC')).toEqual(['DEP-1', 'PAY-13', 'PAY-9', 'PAY-99']);
  expect(sorted('DATE_ASC')).toEqual(['PAY-9', 'PAY-13', 'DEP-1', 'PAY-99']);
});

it('applies completed refunds to each balance before reducing the shared deposit', () => {
  const items = [11000000, 8000000, 500000].map((refundedAmount, index) => ({
    requestId: 'order', occurrenceId: String(index), depositAllocatedAmount: 3300000,
    settlementPaidAmount: 7700000, refundedAmount, commissionRate: 15,
  })) as ManagerFinanceHistoryItem[];
  const rows = buildManagerRevenueLedgerRows(items, [{ requestId: 'order', amount: 9900000 }] as ContractDepositHistoryItem[]);
  expect(rows.map(row => row.refundedAmount)).toEqual([3600000, 7700000, 7700000, 500000]);
  expect(rows.reduce((sum, row) => sum + row.netInflowAmount, 0)).toBe(13500000);
  expect(contractRateLabel(items, 'vi')).toBe('15%');
  expect(contractRateLabel([...items, { ...items[0]!, commissionRate: 12.5 }], 'vi')).toBe('12,5%–15%');
});

it('deducts a standalone refund even when the cancelled order has no settlement', () => {
  const rows = buildManagerRevenueLedgerRows([], [
    { requestId: 'cancelled', amount: 3300000, standaloneRefundedAmount: 1000000 },
  ] as ContractDepositHistoryItem[]);
  expect(rows).toMatchObject([{ refundedAmount: 1000000, netInflowAmount: 2300000 }]);
});
