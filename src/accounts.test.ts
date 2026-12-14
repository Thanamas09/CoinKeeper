import 'fake-indexeddb/auto';
import {openDB} from 'idb';
import {describe,expect,it} from 'vitest';
import {allocateFunds, allocationGroups, balances, cents, csv, initial, mergeData, readData, removeAccount, removeWallet, setAccountBalance, totals, validate, walletKinds, writeData, type Data, type Entry, type Transfer} from './data';

const base = ():Data => ({
  ...structuredClone(initial),
  accounts:[
    {id:'a',name:'กสิกร',color:'#207d67',opening:100000,wallets:true},
    {id:'b',name:'SCB',color:'#654890',opening:20000,wallets:false},
  ],
  wallets:[{id:'food-wallet',accountId:'a',name:'ค่ากิน',categoryId:'food'}],
});
const unallocated = {accountId:'a'};
const food = {accountId:'a',walletId:'food-wallet'};
const savings = {accountId:'b'};
const movement = {date:'2026-10-01',note:''};
const allocation:Transfer = {...movement,id:'allocation',from:unallocated,to:food,amount:30000};
const transfer:Transfer = {...movement,id:'transfer',from:unallocated,to:savings,amount:20000};
const expense:Entry = {...movement,...food,id:'expense',type:'expense',categoryId:'food',amount:7500};
const fixture = ():Data => ({...base(),transfers:[allocation,transfer],entries:[expense]});

describe('บัญชี กระเป๋า และรายงาน', () => {
  it('เก็บวัตถุประสงค์ที่เพิ่มเองและยอดที่จัดสรรเมื่อนำเข้าไฟล์สำรอง', () => {
    const data = fixture();
    data.customWalletKinds = [{id:'travel',name:'เที่ยว',icon:'tag'}];
    data.wallets[0].walletKind = 'travel';
    const restored = mergeData(initial,validate(JSON.parse(JSON.stringify(data))));
    expect(walletKinds(restored).map(kind => kind.name)).toEqual(['ใช้จ่าย','ฉุกเฉิน','เงินออม','หนี้','ฟุ่มเฟื่อย','เที่ยว']);
    expect(allocationGroups(restored).map(group => [group.purpose.id,group.total])).toEqual([['travel',22500]]);
    expect(() => validate({...data,customWalletKinds:[]})).toThrow();
  });
  it('ใช้เฉพาะยอดที่จัดสรร รวมกระเป๋าเดิมที่เก็บถาวรและเก็บชื่อเดิมในประวัติ', () => {
    const data = fixture();
    expect(allocationGroups(validate(data)).map(group => [group.purpose.id,group.total])).toEqual([['spending',22500]]);
    data.accounts[1].walletKind = 'debt';
    data.wallets[0].walletKind = 'savings';
    data.wallets[0].archived = true;
    const validated = validate(JSON.parse(JSON.stringify(data)));
    const current = balances(validated);
    expect(allocationGroups(validated,current).map(group => [group.purpose.id,group.total])).toEqual([['savings',22500]]);
    expect([...current.available.values()]).toEqual([50000,40000]);
    expect(validated.wallets[0].name).toBe('ค่ากิน');
    expect(() => validate({...data,wallets:[{...data.wallets[0],walletKind:'unknown'}]})).toThrow();
  });
  it('จัดสรร Kplus1 และ SCB2 ในขั้นตอนเดียวแล้วรวมยอดและแสดงรายบัญชี', () => {
    let data:Data = {...initial,accounts:[
      {id:'kplus',name:'Kplus1',color:'#207d67',opening:100000,wallets:false},
      {id:'scb',name:'SCB2',color:'#654890',opening:200000,wallets:false},
    ]};
    data = allocateFunds(data,'kplus','spending',30000,movement.date);
    data = allocateFunds(data,'kplus','reserve',70000,movement.date);
    data = allocateFunds(data,'scb','spending',20000,movement.date);
    data = allocateFunds(data,'scb','spending',30000,movement.date);
    data = allocateFunds(data,'scb','reserve',150000,movement.date);
    const restored = validate(JSON.parse(JSON.stringify(data)));
    const current = balances(restored);
    expect(restored.wallets).toHaveLength(4);
    expect(restored.accounts.every(account => account.wallets)).toBe(true);
    expect(current.total).toBe(300000);
    expect([...current.accounts.values()]).toEqual([100000,200000]);
    expect([...current.available.values()]).toEqual([0,0]);
    expect(allocationGroups(restored,current).map(group => [group.purpose.name,group.total,[...group.byAccount]])).toEqual([
      ['ใช้จ่าย',80000,[['kplus',30000],['scb',50000]]],
      ['ฉุกเฉิน',220000,[['kplus',70000],['scb',150000]]],
    ]);
    expect(totals(restored.entries)).toEqual({income:0,expense:0});
    expect(() => allocateFunds(restored,'kplus','spending',1,movement.date)).toThrow(/เงินที่ยังไม่จัดสรร/);
  });
  it('จัดสรรเข้าใบที่ใช้งาน และรวมกระเป๋าเดิมหลายใบของวัตถุประสงค์เดียวกันเป็นแถวบัญชีเดียว', () => {
    const data = fixture();
    data.wallets[0].archived = true;
    data.accounts[1].archived = true;
    expect(() => allocateFunds(data,'b','spending',1000)).toThrow(/บัญชีที่ใช้งาน/);
    expect(() => allocateFunds(data,'a','unknown',1000)).toThrow(/กระเป๋า/);
    const allocated = validate(allocateFunds(data,'a','spending',1000,movement.date));
    expect(allocated.wallets).toHaveLength(2);
    expect(allocated.wallets[1].name).toBe('ใช้จ่าย');
    expect([...allocationGroups(allocated)[0].byAccount]).toEqual([['a',23500]]);
  });
  it('ลบกระเป๋าที่มียอดโดยคืนยอดไปยังบัญชีและรักษาการโอนข้ามบัญชี', () => {
    const data = validate({...fixture(),transfers:[allocation,{...transfer,from:food}]});
    const next = validate(removeWallet(data,food.walletId));
    expect(next.wallets).toEqual([]);
    expect(next.entries).toStrictEqual([{...movement,id:'expense',accountId:'a',type:'expense',categoryId:'food',amount:7500}]);
    expect(next.transfers).toEqual([transfer]);
    expect(balances(next).accounts).toEqual(balances(data).accounts);
    expect(balances(next).at(unallocated)).toBe(72500);
  });
  it('ลบบัญชีพร้อมกระเป๋าและการโอนที่เกี่ยวข้อง โดยเก็บรายจ่ายในรายงาน', () => {
    const data = validate(fixture());
    const next = validate(removeAccount(data,unallocated.accountId));
    expect(next.accounts).toEqual([data.accounts[1]]);
    expect(next.wallets).toEqual([]);
    expect(next.transfers).toEqual([]);
    expect(next.entries).toStrictEqual([{...movement,id:'expense',type:'expense',categoryId:'food',amount:7500}]);
    expect(totals(next.entries)).toEqual(totals(data.entries));
    expect(balances(next).at(savings)).toBe(20000);
  });
  it('ตั้งยอดบัญชีใหม่โดยคืนเงินจากกระเป๋าเฉพาะส่วนที่จำเป็นและเก็บรายการเดิม', () => {
    const data = validate(fixture());
    const reset = validate(setAccountBalance(data,data.accounts[0],55043));
    expect(balances(reset).accounts.get('a')).toBe(55043);
    expect(balances(reset).at(food)).toBe(22500);
    const lower = validate(setAccountBalance(reset,reset.accounts[0],10000));
    expect(balances(lower).accounts.get('a')).toBe(10000);
    expect(balances(lower).at(food)).toBe(10000);
    expect(balances(lower).at(unallocated)).toBe(0);
    expect(balances(lower).at(savings)).toBe(40000);
    expect(lower.entries).toEqual(data.entries);
    expect(lower.transfers.slice(0,data.transfers.length)).toEqual(data.transfers);
    const zero = validate(setAccountBalance(lower,lower.accounts[0],0));
    expect(balances(zero).accounts.get('a')).toBe(0);
  });
  it('ยอดตั้งต้นไม่ก่อให้เกิดรายรับ และตรวจสอบทศนิยมและขอบเขต', () => {
    const data = validate(base());
    expect(totals(data.entries)).toEqual({income:0,expense:0});
    expect(balances(data).total).toBe(120000);
    expect(cents('0.00',true)).toBe(0);
    for (const input of ['-1','1.000','90071992547409.92','1e4']) expect(() => cents(input,true)).toThrow();
  });
  it('จัดสรรเงินในบัญชีเดิม และการโอนทั้งสองแบบอยู่นอกรายงานรายเดือน', () => {
    const data = validate({...base(),transfers:[allocation]});
    const current = balances(data);
    expect(current.at(food)).toBe(30000);
    expect(current.at(unallocated)).toBe(70000);
    expect(current.accounts.get('a')).toBe(100000);
    const posted = validate({...data,transfers:[allocation,transfer]});
    expect(totals(posted.entries.filter(e => e.date.startsWith('2026-10')))).toEqual({income:0,expense:0});
    expect(balances(posted).total).toBe(current.total);
    expect([...balances(posted).accounts.values()]).toEqual([80000,40000]);
  });
  it('รายจ่ายลดทั้งยอดกระเป๋าและบัญชีเพียงครั้งเดียว ยอดจริงสะสมข้ามเดือน', () => {
    const data = validate(fixture());
    const current = balances(data);
    expect(current.at(food)).toBe(22500);
    expect(current.at(unallocated)+current.at(food)).toBe(72500);
    expect(current.accounts.get('a')).toBe(72500);
    expect(current.total).toBe(112500);
    expect(totals(data.entries.filter(e => e.date.startsWith('2026-11'))).expense).toBe(0);
  });
  it('แก้ไขและลบเงินโอนและรายจ่าย โดยคำนวณทั้งสองด้านใหม่', () => {
    const data = fixture();
    const edited = balances(validate({...data,entries:[{...expense,amount:5000}],transfers:[allocation,{...transfer,amount:10000}]}));
    expect([edited.accounts.get('a'),edited.accounts.get('b'),edited.at(food)]).toEqual([85000,30000,25000]);
    const removed = balances(validate({...data,entries:[],transfers:[allocation]}));
    expect([removed.accounts.get('a'),removed.accounts.get('b'),removed.at(food)]).toEqual([100000,20000,30000]);
  });
  it('ปฏิเสธยอดไม่พอในแหล่งเงินเดิม ปลายทางซ้ำ และความสัมพันธ์ผิด', () => {
    const data = fixture();
    expect(() => validate({...data,entries:[{...expense,amount:31000}]})).toThrow(/เงินใน.*ไม่พอ/);
    expect(() => validate({...data,transfers:[{...transfer,from:food}]})).toThrow(/เงินใน.*ไม่พอ/);
    expect(() => validate({...data,transfers:[{...transfer,to:unallocated}]})).toThrow();
    expect(() => validate({...data,transfers:[{...transfer,to:{...savings,walletId:food.walletId}}]})).toThrow();
    expect(() => validate({...data,transfers:[{...transfer,to:undefined}]})).toThrow();
  });
  it('สำรอง JSON เพิ่มรวมซ้ำได้ รวมถึงไฟล์ที่ซ้อนทับกับรายการที่แก้แล้ว และส่งออก CSV สองด้าน', () => {
    const data = validate(fixture());
    const imported = validate(JSON.parse(JSON.stringify(data)));
    expect(imported).toEqual(data);
    expect(mergeData(data,imported)).toEqual(data);
    const edited = validate({...data,transfers:[allocation,{...transfer,amount:12345}]});
    expect(mergeData(edited,imported)).toEqual(edited);
    const disjoint = mergeData({...data,transfers:[allocation]},imported);
    expect(disjoint).toEqual(data);
    const output = csv(data);
    for (const s of ['บัญชีต้นทาง','กระเป๋าปลายทาง','ค่ากิน','SCB','ย้ายเงินระหว่างกระเป๋า']) expect(output).toContain(s);
  });
});

it('อัปเกรด IndexedDB เวอร์ชัน 1 รักษารายงาน ผูกย้อนหลังเอง และกู้คืนได้หลังเปิดฐานใหม่', async () => {
  const old = {
    version:1, categories:initial.categories, budgets:{'2026-10':40000},
    entries:[{...movement,id:'old',type:'expense',categoryId:'food',amount:7500}],
  };
  const db = await openDB('pordee-money',1,{upgrade(database){database.createObjectStore('state')}});
  await db.put('state',old,'data');
  db.close();

  const migrated = await readData();
  expect(migrated.version).toBe(2);
  expect(migrated.accounts).toEqual([]);
  expect(migrated.entries).toEqual(old.entries);
  expect(migrated.budgets).toEqual(old.budgets);
  expect(totals(migrated.entries).expense).toBe(7500);
  expect(balances(migrated).total).toBe(0);
  const upgraded = await openDB('pordee-money',2);
  expect((await upgraded.get('state','data')).version).toBe(2);
  upgraded.close();

  const restoredOld = validate(JSON.parse(JSON.stringify(old)));
  expect(restoredOld).toEqual(migrated);
  expect(mergeData(fixture(),restoredOld).entries).toHaveLength(2);
  const bound = validate({...base(),budgets:migrated.budgets,entries:[{...migrated.entries[0],...unallocated}]});
  expect(balances(bound).accounts.get('a')).toBe(92500);
  expect(mergeData(bound,restoredOld).entries).toEqual(bound.entries);
  await writeData(bound,migrated);
  await expect(writeData(initial,migrated)).rejects.toThrow(/อีกแท็บ/);

  const restoredNew = validate(JSON.parse(JSON.stringify(fixture())));
  await writeData(restoredNew,bound);
  expect(await readData()).toEqual(restoredNew);
  await expect(writeData({...restoredNew,transfers:[{...transfer,amount:999999}]},restoredNew)).rejects.toThrow(/ไม่พอ/);
  expect(await readData()).toEqual(restoredNew);
  await writeData(mergeData(restoredNew,restoredOld),restoredNew);
  expect((await readData()).entries).toHaveLength(2);
  expect(balances(await readData()).total).toBe(112500);
});
