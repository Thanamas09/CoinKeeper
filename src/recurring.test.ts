import { describe, expect, it } from 'vitest';
import {
  advanceDate,
  applyRecurringItem,
  daysUntilDate,
  dueRecurringItems,
  initial,
  mergeData,
  monthlyEquivalent,
  removeAccount,
  removeWallet,
  validate,
  type Data,
  type RecurringItem,
} from './data';

function baseData(): Data {
  return {
    ...structuredClone(initial),
    accounts: [{ id: 'acc-1', name: 'กสิกร', color: '#138f2d', opening: 1_000_000, wallets: true }],
    wallets: [{ id: 'wal-1', accountId: 'acc-1', name: 'บิลประจำ' }],
  };
}

function sampleRecurring(overrides: Partial<RecurringItem> = {}): RecurringItem {
  return {
    id: 'rec-1',
    name: 'ค่าอินเทอร์เน็ต',
    amount: 59900,
    type: 'expense',
    categoryId: 'home',
    accountId: 'acc-1',
    walletId: 'wal-1',
    frequency: 'monthly',
    nextDate: '2026-12-28',
    active: true,
    ...overrides,
  };
}

describe('recurring transactions', () => {
  it('calculates monthly equivalent across frequencies', () => {
    expect(monthlyEquivalent({ amount: 10000, frequency: 'monthly' })).toBe(10000);
    expect(monthlyEquivalent({ amount: 120000, frequency: 'yearly' })).toBe(10000);
    expect(monthlyEquivalent({ amount: 30000, frequency: 'quarterly' })).toBe(10000);
    expect(monthlyEquivalent({ amount: 10000, frequency: 'weekly' })).toBe(43333);
  });

  it('advances dates accurately including month-end and leap years', () => {
    expect(advanceDate('2026-12-26', 'weekly')).toBe('2027-01-02');
    expect(advanceDate('2026-01-31', 'monthly')).toBe('2026-02-28');
    expect(advanceDate('2024-01-31', 'monthly')).toBe('2024-02-29');
    expect(advanceDate('2026-11-30', 'quarterly')).toBe('2027-02-28');
    expect(advanceDate('2024-02-29', 'yearly')).toBe('2025-02-28');
  });

  it('identifies overdue and upcoming active recurring items', () => {
    const items = [
      sampleRecurring({ id: 'overdue', nextDate: '2026-12-20' }),
      sampleRecurring({ id: 'soon', nextDate: '2026-12-30' }),
      sampleRecurring({ id: 'later', nextDate: '2027-01-10' }),
      sampleRecurring({ id: 'paused', nextDate: '2026-12-20', active: false }),
    ];
    expect(daysUntilDate('2026-12-26', '2026-12-26')).toBe(0);
    expect(dueRecurringItems(items, '2026-12-26', 7).map(i => i.id)).toEqual(['overdue', 'soon']);
  });

  it('applies a recurring item into entries and advances nextDate', () => {
    const data = baseData();
    data.transfers = [
      { id: 'tr-1', from: { accountId: 'acc-1' }, to: { accountId: 'acc-1', walletId: 'wal-1' }, amount: 100000, date: '2026-12-01', note: '' },
    ];
    data.recurring = [sampleRecurring({ nextDate: '2026-12-31' })];

    const updated = applyRecurringItem(data, 'rec-1');
    expect(updated.entries).toHaveLength(1);
    expect(updated.entries[0]).toMatchObject({
      amount: 59900,
      categoryId: 'home',
      type: 'expense',
      date: '2026-12-31',
      description: 'ค่าอินเทอร์เน็ต',
      accountId: 'acc-1',
      walletId: 'wal-1',
    });
    expect(updated.recurring?.[0].nextDate).toBe('2027-01-31');
  });

  it('validates recurring items strictly', () => {
    const valid = validate({ ...baseData(), recurring: [sampleRecurring()] });
    expect(valid.recurring).toHaveLength(1);

    expect(() =>
      validate({
        ...baseData(),
        recurring: [sampleRecurring({ categoryId: 'salary' })], // income category on expense item
      }),
    ).toThrow();

    expect(() =>
      validate({
        ...baseData(),
        recurring: [sampleRecurring({ frequency: 'daily' as RecurringItem['frequency'] })],
      }),
    ).toThrow();
  });

  it('merges recurring items and cleans dangling references on account/wallet removal', () => {
    const current = { ...baseData(), recurring: [sampleRecurring({ id: 'rec-1' })] };
    const incoming = {
      ...baseData(),
      recurring: [sampleRecurring({ id: 'rec-1', name: 'Ignored' }), sampleRecurring({ id: 'rec-2', name: 'Netflix', amount: 41900 })],
    };
    const merged = mergeData(current, incoming);
    expect(merged.recurring?.map(r => r.id)).toEqual(['rec-1', 'rec-2']);
    expect(merged.recurring?.[0].name).toBe('ค่าอินเทอร์เน็ต');

    const afterWalletRemove = removeWallet(merged, 'wal-1');
    expect(afterWalletRemove.recurring?.[0].walletId).toBeUndefined();
    expect(afterWalletRemove.recurring?.[0].accountId).toBe('acc-1');

    const afterAccountRemove = removeAccount(merged, 'acc-1');
    expect(afterAccountRemove.recurring?.[0].accountId).toBeUndefined();
    expect(afterAccountRemove.recurring?.[0].walletId).toBeUndefined();
  });
});
