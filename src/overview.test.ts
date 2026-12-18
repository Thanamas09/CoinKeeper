import {describe,expect,it} from 'vitest';
import demo from '../demo/chula-student-november-2026.json';
import {allocateFunds,initial,validate} from './data';
import {chartSeries,financialSummary} from './overview';
import {filterEntries,noFilters} from './transactions';

const data = validate(demo);
const month = '2026-11';

describe('CoinKeeper overview', () => {
  it('keeps current holdings, monthly net and allocated savings separate', () => {
    const next = allocateFunds(data,data.accounts[0].id,'savings',10_025,'2026-11-20');
    expect(financialSummary(next,next.entries)).toEqual({
      balance:350_000, income:1_500_000, expense:1_150_000, net:350_000, savings:10_025,
    });
    expect(financialSummary(next,[])).toMatchObject({balance:350_000,net:0,savings:10_025});
  });

  it('combines savings and investment pockets across accounts exactly once', () => {
    const customWalletKinds = [{id:'custom-invest',name:'ลงทุน',icon:'tag' as const}];
    const accounts = data.accounts.map((account,i) => i === 1 ? {...account,opening:5_050} : account);
    const saved = allocateFunds({...data,accounts,customWalletKinds},data.accounts[0].id,'savings',10_025,'2026-11-20');
    const invested = allocateFunds(saved,data.accounts[1].id,'custom-invest',5_050,'2026-11-20');
    expect(financialSummary(invested,[]).savings).toBe(15_075);
    const older = {...invested,wallets:invested.wallets.map(w => w.walletKind === 'custom-invest'
      ? {...w,walletKind:undefined} : w)};
    expect(financialSummary(older,[]).savings).toBe(15_075);
  });

  it('does not invent chart values when there are no transactions', () => {
    expect(financialSummary(initial,[])).toEqual({balance:0,income:0,expense:0,net:0,savings:0});
    expect(chartSeries([],month,'cumulative').every(p => !p.income && !p.expense)).toBe(true);
  });

  it('uses local calendar days, including leap day, and totals integer satang exactly', () => {
    const entries = [11,29].map(amount => ({...data.entries[1],amount,date:'2024-02-29'}));
    const series = chartSeries([...data.entries,...entries],'2024-02','daily');
    expect(series).toHaveLength(29);
    expect(series[27].expense).toBe(0);
    expect(series[28].expense).toBe(40);
  });

  it('agrees with the ledger at month end and ignores transfers', () => {
    const series = chartSeries(data.entries,month,'cumulative');
    expect(series[0]).toMatchObject({income:1_300_000,expense:0});
    expect(series.at(-1)).toMatchObject({income:1_500_000,expense:1_150_000});
    const crossYear = chartSeries(data.entries,'2027-01','months');
    expect(crossYear).toHaveLength(6);
    expect(crossYear[3]).toMatchObject({income:1_500_000,expense:1_150_000});
    expect(crossYear[5]).toMatchObject({income:0,expense:0});
  });

  it('matches Thai descriptions, formatted amounts, accounts and combined filters', () => {
    const food = data.entries[2];
    const filter = {...noFilters, category:food.categoryId, account:food.accountId!, type:'expense',
      from:'2026-11-08',to:'2026-11-08'};
    for (const query of ['โรงอาหาร','฿1,700.00','บัญชีค่าใช้จ่าย','8 พ.ย. 2569']) {
      expect(filterEntries(data,data.entries,filter,query)).toEqual([food]);
    }
    expect(filterEntries(data,data.entries,{...filter,type:'income'},'')).toEqual([]);
  });
});
