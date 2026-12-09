import {createHash} from 'node:crypto';
import {locationLabel, money, totals, validDate, type Data, type Kind, type Location} from '../../data';

export type ReportKind = Kind|'all';
export type Period = 'day'|'month'|'year';
type Option = {label:string;value:string};
type Button = {type:2;style:number;label:string;custom_id:string};
type Select = {type:3;custom_id:string;placeholder:string;options:Option[]};
type Row = {type:1;components:Button[]|[Select]};
export type Message = {content:string;components:Row[];allowed_mentions:{parse:never[]}};

const LIST_PAGE_SIZE = 8;
const CHOICE_PAGE_SIZE = 25;
const dateFormatter = new Intl.DateTimeFormat('en-CA',{
  timeZone:'Asia/Bangkok', year:'numeric', month:'2-digit', day:'2-digit',
});

export function bangkokDate(now = new Date()) {
  const parts = new Map(dateFormatter.formatToParts(now).map(part=>[part.type,part.value]));
  return [parts.get('year'),parts.get('month'),parts.get('day')].join('-');
}

export function kindLabel(kind:ReportKind) {
  if (kind === 'income') return 'รายรับ';
  if (kind === 'expense') return 'รายจ่าย';
  return 'รายรับและรายจ่าย';
}

export function validRange(period:Period, value:string) {
  if (period === 'day') return validDate(value);
  if (period === 'month') return /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && validDate(value+'-01');
  return /^\d{4}$/.test(value) && validDate(value+'-01-01');
}

export function periodValue(period:Period) {
  return bangkokDate().slice(0,period === 'day' ? 10 : period === 'month' ? 7 : 4);
}

export function isKind(value:unknown):value is Kind {
  return value === 'income' || value === 'expense';
}

export function isPeriod(value:unknown):value is Period {
  return value === 'day' || value === 'month' || value === 'year';
}

function clean(value:string, limit:number) {
  return Array.from(value.replace(/\s+/g,' ').trim()).slice(0,limit).join('');
}

function safeText(value:string, limit:number) {
  return clean(value,limit).replace(/([\\*_~\x60|<>\[\]])/g,'\\$1');
}

function token(parts:string[]) {
  return createHash('sha256').update(JSON.stringify(parts)).digest('base64url').slice(0,22);
}

function button(label:string, custom_id:string, style=2):Button {
  return {type:2,style,label,custom_id};
}

function row(...components:Button[]):Row {
  return {type:1,components};
}

function choose(custom_id:string, placeholder:string, options:Option[]):Row {
  return {type:1,components:[{type:3,custom_id,placeholder,options}]};
}

export function message(content:string, ...components:Row[]):Message {
  return {content,components,allowed_mentions:{parse:[]}};
}

function backToMenu() {
  return button('เมนูหลัก','ck:menu');
}

export function unlinkedView() {
  return message('เปิด CoinKeeper แล้วสร้างรหัสเชื่อม Discord จากนั้นใช้คำสั่ง **/coin link** และวางรหัสในช่อง **code**',row(backToMenu()));
}

export function menu() {
  return message(
    '**CoinKeeper**',
    row(button('สรุปวันนี้','ck:today',1),button('ดูรายรับ','ck:period:income'),button('ดูรายจ่าย','ck:period:expense')),
    row(button('บันทึกรายรับ','ck:locations:income:0'),button('บันทึกรายจ่าย','ck:locations:expense:0')),
  );
}

export function periodMenu(kind:Kind) {
  return message(
    '**ดู'+kindLabel(kind)+'**',
    row(button('วันนี้','ck:report:'+kind+':day'),button('เดือนนี้','ck:report:'+kind+':month'),button('ปีนี้','ck:report:'+kind+':year')),
    row(button('เลือกวัน','ck:ask:'+kind+':day'),button('เลือกเดือน','ck:ask:'+kind+':month'),button('เลือกปี','ck:ask:'+kind+':year'),backToMenu()),
  );
}

export function report(data:Data, kind:ReportKind, period:Period, value:string, requestedPage:number) {
  const found = data.entries.filter(entry=>entry.date.startsWith(value) && (kind === 'all' || entry.type === kind));
  const summary = totals(found);
  const pageCount = Math.max(1,Math.ceil(found.length / LIST_PAGE_SIZE));
  const page = Math.min(requestedPage,pageCount-1);
  const lines = found.sort((a,b)=>b.date.localeCompare(a.date))
    .slice(page * LIST_PAGE_SIZE,(page+1) * LIST_PAGE_SIZE)
    .map(entry=>{
      const category = data.categories.find(item=>item.id === entry.categoryId);
      return entry.date+' · '+(entry.type === 'income' ? '+' : '−')+money(entry.amount)
        +' · '+safeText(entry.description || category?.name || kindLabel(entry.type),42);
    });
  const detail = kind === 'all'
    ? ['รายรับ '+money(summary.income),'รายจ่าย '+money(summary.expense),'สุทธิ '+money(summary.income-summary.expense)]
    : ['ยอดรวม '+money(summary[kind])];
  const pageButtons:Button[] = [];
  const pageId = 'ck:page:'+kind+':'+period+':'+value+':';
  if (page > 0) pageButtons.push(button('ก่อนหน้า',pageId+(page-1)));
  if (page+1 < pageCount) pageButtons.push(button('ถัดไป',pageId+(page+1)));
  if (kind !== 'all') pageButtons.push(button('เลือกช่วงอื่น','ck:period:'+kind));
  pageButtons.push(backToMenu());
  return message([
    '**'+kindLabel(kind)+' · '+value+'**',
    ...detail,
    found.length ? found.length+' รายการ · หน้า '+(page+1)+'/'+pageCount : 'ไม่มีรายการในช่วงนี้',
    ...lines,
  ].join('\n'),row(...pageButtons));
}

export function locations(data:Data) {
  return data.accounts.filter(account=>!account.archived).flatMap(account=>{
    const entries:Location[] = [{accountId:account.id}];
    if (account.wallets) {
      entries.push(...data.wallets.filter(wallet=>wallet.accountId === account.id && !wallet.archived)
        .map(wallet=>({accountId:account.id,walletId:wallet.id})));
    }
    return entries.map(place=>({
      place,
      label:locationLabel(data,place),
      value:token([place.accountId,place.walletId ?? '']),
    }));
  });
}

export function categories(data:Data, kind:Kind) {
  return data.categories.filter(category=>category.type === kind)
    .map(category=>({category,label:category.name,value:token([category.id])}));
}

function pagedOptions(
  prompt:string, id:string, options:Option[], requestedPage:number, back:Button, navigate:string,
) {
  const last = Math.ceil(options.length / CHOICE_PAGE_SIZE) - 1;
  const page = Math.min(requestedPage,last);
  const buttons:Button[] = [];
  if (page > 0) buttons.push(button('ก่อนหน้า',navigate+(page-1)));
  if (page < last) buttons.push(button('ถัดไป',navigate+(page+1)));
  buttons.push(back);
  const visible = options.slice(page * CHOICE_PAGE_SIZE,(page+1) * CHOICE_PAGE_SIZE)
    .map(option=>({label:clean(option.label,90),value:option.value}));
  return message(prompt,choose(id,prompt,visible),row(...buttons));
}

export function locationMenu(data:Data, kind:Kind, page:number) {
  const options = locations(data);
  if (!options.length) return message('เพิ่มบัญชีหรือกระเป๋าในเว็บ CoinKeeper ก่อนบันทึกผ่าน Discord',row(backToMenu()));
  return pagedOptions('เลือกบัญชีหรือกระเป๋าสำหรับ'+kindLabel(kind),
    'ck:location:'+kind,options,page,backToMenu(),'ck:locations:'+kind+':');
}

export function categoryMenu(data:Data, kind:Kind, location:string, page:number) {
  const options = categories(data,kind);
  const back = button('เปลี่ยนบัญชี','ck:locations:'+kind+':0');
  if (!options.length) return message('เพิ่มหมวด'+kindLabel(kind)+'ในเว็บ CoinKeeper ก่อนบันทึก',row(back,backToMenu()));
  if (!locations(data).some(item=>item.value === location)) return message('บัญชีนี้เปลี่ยนแปลงแล้ว กรุณาเลือกใหม่',row(back));
  return pagedOptions('เลือกหมวด'+kindLabel(kind),'ck:category:'+kind+':'+location,
    options,page,back,'ck:categories:'+kind+':'+location+':');
}

function field(label:string, custom_id:string, max_length:number, required:boolean, value?:string, style=1) {
  return {type:18,label,component:{type:4,style,custom_id,max_length,required,value}};
}

export function dateModal(kind:Kind, period:Period) {
  const format = period === 'day' ? 'YYYY-MM-DD' : period === 'month' ? 'YYYY-MM' : 'YYYY';
  return {type:9,data:{
    custom_id:'ck:range:'+kind+':'+period,
    title:'เลือกช่วง'+kindLabel(kind),
    components:[field('วันที่หรือช่วงเวลา ('+format+')','range',format.length,true,periodValue(period))],
  }};
}

export function recordModal(kind:Kind, location:string, category:string) {
  return {type:9,data:{
    custom_id:'ck:save:'+kind+':'+location+':'+category,
    title:'บันทึก'+kindLabel(kind),
    components:[
      field('จำนวนเงิน (บาท)','amount',14,true),
      field('วันที่ (YYYY-MM-DD)','date',10,true,bangkokDate()),
      field('ชื่อรายการ','description',160,false),
      field('หมายเหตุ','note',1000,false,undefined,2),
    ],
  }};
}
