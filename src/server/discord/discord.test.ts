import {generateKeyPairSync, sign} from 'node:crypto';
import {describe, expect, it} from 'vitest';
import {initial, type Data} from '../../data';
import {verifyDiscordRequest} from './signature';
import {bangkokDate, locationMenu, report, validRange} from './views';

describe('Discord request signatures',()=>{
  it('binds the timestamp and exact body to the configured key',()=>{
    const {privateKey,publicKey} = generateKeyPairSync('ed25519');
    const hex = publicKey.export({format:'der',type:'spki'}).subarray(-32).toString('hex');
    const timestamp = '1796803200';
    const body = Buffer.from('{"type":1}');
    const signature = sign(null,Buffer.concat([Buffer.from(timestamp),body]),privateKey).toString('hex');
    const now = Number(timestamp)*1000;
    expect(verifyDiscordRequest(body,signature,timestamp,hex,now)).toBe(true);
    expect(verifyDiscordRequest(Buffer.from('{"type":2}'),signature,timestamp,hex,now)).toBe(false);
    expect(verifyDiscordRequest(body,signature,'1796803201',hex,now)).toBe(false);
    expect(verifyDiscordRequest(body,signature,timestamp,hex,now+301_000)).toBe(false);
    expect(verifyDiscordRequest(body,'bad',timestamp,hex,now)).toBe(false);
  });
});

describe('Discord reporting',()=>{
  it('defaults to the Thailand calendar and checks requested date ranges',()=>{
    expect(bangkokDate(new Date('2026-12-09T17:00:00Z'))).toBe('2026-12-10');
    expect(validRange('day','2026-02-29')).toBe(false);
    expect(validRange('day','2028-02-29')).toBe(true);
    expect(validRange('month','2026-13')).toBe(false);
    expect(validRange('year','1899')).toBe(false);
  });

  it('totals the complete filtered period while displaying one page',()=>{
    const data:Data = {...initial,entries:[
      ...Array.from({length:9},(_,i)=>({
        id:'expense-'+i,amount:6500,date:'2026-12-09',note:'',categoryId:'food',type:'expense' as const,
      })),
      {id:'salary-1',amount:90000,date:'2026-12-09',note:'',categoryId:'salary',type:'income'},
      {id:'outside',amount:100,date:'2026-12-08',note:'',categoryId:'food',type:'expense'},
    ]};
    const first = report(data,'expense','day','2026-12-09',0);
    const second = report(data,'expense','day','2026-12-09',1);
    expect(first.content).toContain('฿585.00');
    expect(first.content).toContain('9 รายการ · หน้า 1/2');
    expect(first.content.match(/−฿65.00/g)).toHaveLength(8);
    expect(second.content.match(/−฿65.00/g)).toHaveLength(1);
    expect(second.content).toContain('฿585.00');
    expect(report(data,'all','day','2026-12-09',0).content).toContain('สุทธิ ฿315.00');
  });

  it('paginates active account options without exposing archived accounts',()=>{
    const data:Data = {...initial,accounts:Array.from({length:27},(_,i)=>({
      id:'account-'+i,name:'Account '+i,color:'#207d67',opening:0,wallets:false,archived:i===26,
    }))};
    const first = locationMenu(data,'income',0).components[0].components[0];
    const second = locationMenu(data,'income',1).components[0].components[0];
    expect(first.type === 3 && first.options).toHaveLength(25);
    expect(second.type === 3 && second.options.map(option=>option.label)).toEqual(['Account 25']);
  });
});
