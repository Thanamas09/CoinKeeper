import { describe, expect, it } from 'vitest';
import { initial, type Data } from './data';
import { parseQuickEntry } from './quick-entry';

function fixture(): Data {
  return {
    ...structuredClone(initial),
    accounts: [
      { id: 'acc-kbank', name: 'กสิกร', color: '#138f2d', opening: 100000, wallets: true },
      { id: 'acc-cash', name: 'เงินสด', color: '#f59e0b', opening: 50000, wallets: false },
    ],
    wallets: [{ id: 'wal-food', accountId: 'acc-kbank', name: 'ค่ากิน' }],
  };
}

describe('parseQuickEntry', () => {
  it('parses Thai expense with amount, category, account, and wallet', () => {
    const result = parseQuickEntry('ข้าวกลางวัน 65 บาท กสิกร ค่ากิน', fixture(), '2026-12-26');
    expect(result).toEqual({
      type: 'expense',
      amountText: '65.00',
      description: 'ข้าวกลางวัน',
      categoryId: 'food',
      accountId: 'acc-kbank',
      walletId: 'wal-food',
    });
  });

  it('parses income hints and comma-separated amounts', () => {
    const result = parseQuickEntry('รับเงินเดือน 25,000.50 กสิกร', fixture(), '2026-12-26');
    expect(result).toEqual({
      type: 'income',
      amountText: '25000.50',
      description: 'รับเงินเดือน',
      categoryId: 'salary',
      accountId: 'acc-kbank',
    });
  });

  it('supports relative and explicit ISO dates', () => {
    expect(parseQuickEntry('BTS 47 เมื่อวาน', fixture(), '2026-12-26')).toMatchObject({
      type: 'expense',
      amountText: '47.00',
      description: 'BTS',
      categoryId: 'travel',
      date: '2026-12-25',
    });
    expect(parseQuickEntry('ค่าเช่า 5500 2026-12-01', fixture(), '2026-12-26')).toMatchObject({
      type: 'expense',
      amountText: '5500.00',
      description: 'ค่าเช่า',
      categoryId: 'home',
      date: '2026-12-01',
    });
  });

  it('supports plus prefix and amount-first phrasing', () => {
    expect(parseQuickEntry('+1500 ขายของออนไลน์', fixture(), '2026-12-26')).toMatchObject({
      type: 'income',
      amountText: '1500.00',
      description: 'ขายของออนไลน์',
    });
    expect(parseQuickEntry('320.25 ช้อปปิ้ง เสื้อ เงินสด', fixture(), '2026-12-26')).toMatchObject({
      type: 'expense',
      amountText: '320.25',
      categoryId: 'shopping',
      accountId: 'acc-cash',
    });
  });
});
