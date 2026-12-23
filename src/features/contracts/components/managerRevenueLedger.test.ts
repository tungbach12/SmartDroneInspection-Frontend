import { expect, it } from 'vitest';
import type { ContractDepositHistoryItem, ManagerFinanceHistoryItem } from '../api/contractApi';
import { buildManagerRevenueLedgerRows, filterAndSortManagerRevenueLedgerRows } from './managerRevenueLedger';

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
