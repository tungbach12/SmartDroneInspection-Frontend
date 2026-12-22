import { describe, expect, it } from 'vitest';
import { groupTransactions } from './FinanceTimeline';

const entry = (kind:string,reference:string,amount:number) => ({
  kind, reference, amount, at:'2026-12-22T05:00:00Z'
});
const entries = [
  entry('DEPOSIT_ALLOCATED','deposit',3300000),
  entry('PAYMENT_DUE','',7700000),
  entry('PAYMENT_SETTLED','pay',7700000),
  entry('PAYOUT_PAID','payout',9350000),
  entry('REFUND_REQUESTED','request',11000000),
  entry('REFUND_APPROVED','request',11000000),
  {...entry('REFUNDED','refund',11000000),requestReference:'request'},
  entry('PLATFORM_COST','refund',9350000),
];

describe('MF4 transaction history',()=>{
  it.each(['admin','manager'] as const)('groups decisions and costs for %s', role=>{
    const groups=groupTransactions(entries,role);
    expect(groups.map(g=>g.main.amount)).toEqual([3300000,7700000,9350000,11000000]);
    expect(groups[3]?.list.map(e=>e.kind)).toEqual(['REFUND_REQUESTED','REFUND_APPROVED','REFUNDED','PLATFORM_COST']);
  });
  it('hides payouts and internal costs from customers',()=>{
    const groups=groupTransactions(entries,'customer');
    expect(groups.map(g=>g.main.kind)).toEqual(['DEPOSIT_ALLOCATED','PAYMENT_SETTLED','REFUNDED']);
    expect(groups.flatMap(g=>g.list).some(e=>e.amount===9350000)).toBe(false);
  });
  it('only shows the inspector their own payout',()=>{
    expect(groupTransactions(entries,'inspector').flatMap(g=>g.list)).toEqual([entries[3]]);
  });
  it('keeps declined requests separate from later refunds',()=>{
    const groups=groupTransactions([entry('REFUND_REQUESTED','old',11000000),
      entry('REFUND_REJECTED','old',11000000), ...entries],'customer');
    expect(groups.map(g=>g.main.kind)).toEqual(['REFUND_REJECTED','DEPOSIT_ALLOCATED','PAYMENT_SETTLED','REFUNDED']);
  });
});
