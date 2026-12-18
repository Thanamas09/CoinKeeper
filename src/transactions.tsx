import {useState} from 'react';
import {
  Banknote, BookOpen, Bus, Coffee, Download, House, Pencil, Plus, ReceiptText, Search,
  ShoppingBag, SlidersHorizontal, Tag, Trash2, Utensils, X
} from 'lucide-react';
import {dateLabel, locationLabel, money, sortEntries, totals, type Data, type Entry, type EntrySort} from './data';

export function CategoryIcon({name, income}: {name:string; income:boolean}) {
  const Icon = income ? Banknote : /อาหาร/.test(name) ? Utensils : /กาแฟ/.test(name) ? Coffee :
    /เดินทาง/.test(name) ? Bus : /พัก|บ้าน/.test(name) ? House : /เรียน/.test(name) ? BookOpen :
    /ช้อป/.test(name) ? ShoppingBag : Tag;
  return <span className={'entry-icon '+(income ? 'green' : Icon===Utensils || Icon===Coffee ? 'orange' :
    Icon===Bus || Icon===BookOpen ? 'blue' : 'purple')}><Icon size={18}/></span>;
}

const sortLabels: Record<EntrySort, string> = {
  newest: 'ล่าสุด', oldest: 'เก่าที่สุด', cheapest: 'น้อยไปมาก', mostExpensive: 'มากไปน้อย',
};

export const noFilters = {type:'', category:'', account:'', from:'', to:''};
type Filters = typeof noFilters;

export function filterEntries(data:Data, entries:Entry[], filter:Filters, search:string) {
  const query = search.trim().toLowerCase();
  const categories = new Map(data.categories.map(c => [c.id,c.name]));
  return entries.filter(e => {
    if (filter.type && e.type !== filter.type || filter.category && e.categoryId !== filter.category ||
        filter.account && e.accountId !== filter.account || filter.from && e.date < filter.from ||
        filter.to && e.date > filter.to) return false;
    if (!query) return true;
    const account = locationLabel(data, e.accountId ? {accountId:e.accountId,walletId:e.walletId} : undefined);
    return [e.description,e.note,categories.get(e.categoryId),account,e.amount/100,money(e.amount),
      (e.amount/100).toFixed(2),e.date,dateLabel(e.date)].join(' ').toLowerCase().includes(query);
  });
}

export function Transactions({data, entries, compact=false, busy, openEntry, remove, viewAll, download, initialFilters}: {
  data:Data; entries:Entry[]; compact?:boolean; busy:boolean; openEntry:(entry?:Entry)=>void;
  remove:(entry:Entry)=>void; viewAll:()=>void; download?:(entries:Entry[])=>void; initialFilters:Filters;
}) {
  const [search,setSearch] = useState('');
  const [filters,setFilters] = useState(initialFilters);
  const [expanded,setExpanded] = useState(Object.values(initialFilters).some(Boolean));
  const [sort,setSort] = useState<EntrySort>('newest');
  const count = Object.values(filters).filter(Boolean).length;
  const filtered = sortEntries(filterEntries(data,entries,filters,search),sort);
  const rows = compact ? filtered.slice(0,5) : filtered;
  const sum = totals(filtered);
  const clear = () => {setSearch('');setFilters(noFilters)};
  const categories = new Map(data.categories.map(c => [c.id,c.name]));
  const accounts = new Map(data.accounts.map(a => [a.id,a.name]));
  return <section className={'panel transactions'+(compact?' recent':'')}>
    <div className="panel-heading">
      <h2>{compact ? 'รายการล่าสุด' : 'ประวัติรายการ'}</h2>
      {compact ? <button className="text-button" onClick={viewAll}>ดูทั้งหมด</button> :
        <button className="text-button" onClick={() => download?.(filtered)}><Download size={16}/>ส่งออก CSV</button>}
    </div>
    {!compact && <>
      <div className="tools">
        <div className="search"><Search size={18}/>
          <input type="search" placeholder="ค้นหารายการ หมวดหมู่ บัญชี หรือจำนวนเงิน" aria-label="ค้นหารายการ" value={search} onChange={e=>setSearch(e.target.value)}/>
        </div>
        <button className="secondary" aria-expanded={expanded} aria-controls="filters" onClick={()=>setExpanded(!expanded)}>
          <SlidersHorizontal size={17}/>ตัวกรอง{count>0 && <b>{count}</b>}
        </button>
        <select aria-label="เรียงตาม" value={sort} onChange={e=>setSort(e.target.value as EntrySort)}>
          {Object.entries(sortLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      {expanded && <div className="filters" id="filters">
        <label>ประเภท<select value={filters.type} onChange={e=>setFilters({...filters,type:e.target.value, category:''})}>
          <option value="">ทุกประเภท</option><option value="income">รายรับ</option><option value="expense">รายจ่าย</option>
        </select></label>
        <label>หมวดหมู่<select value={filters.category} onChange={e=>setFilters({...filters,category:e.target.value})}>
          <option value="">ทุกหมวดหมู่</option>
          {data.categories.filter(c=>!filters.type || c.type===filters.type).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
        <label>บัญชี<select value={filters.account} onChange={e=>setFilters({...filters,account:e.target.value})}>
          <option value="">ทุกบัญชี</option>{data.accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
        </select></label>
        <label>ตั้งแต่วันที่<input type="date" value={filters.from} onChange={e=>setFilters({...filters,from:e.target.value})}/></label>
        <label>ถึงวันที่<input type="date" value={filters.to} onChange={e=>setFilters({...filters,to:e.target.value})}/></label>
      </div>}
      {filters.from && filters.to && filters.from>filters.to && <p role="alert" className="error">วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด</p>}
      {(count>0 || search) && <button className="text-button clear" onClick={clear}><X size={15}/>ล้างการค้นหาและตัวกรอง</button>}
    </>}
    {rows.length>0 ? <table>
      <thead><tr><th>รายการ</th><th>หมวดหมู่</th>{!compact && <th>บัญชี / กระเป๋า</th>}
        <th>วันที่</th><th className="right">จำนวนเงิน</th>{!compact && <th className="right">จัดการ</th>}</tr></thead>
      <tbody>{rows.map(e=>{
        const name = categories.get(e.categoryId) ?? '';
        const income = e.type==='income';
        const where = locationLabel(data,e.accountId?{accountId:e.accountId,walletId:e.walletId}:undefined);
        return <tr key={e.id}>
          <td>
            <button className="entry-name" onClick={()=>openEntry(e)} aria-label={'แก้ไข '+(e.description||name)+' '+dateLabel(e.date)}>
              <CategoryIcon name={name} income={income}/>
              <span><strong title={e.description}>{e.description || name}</strong>
                {!compact && e.note && <small>{e.note}</small>}
                {compact && <small className="account-name">{e.accountId ? accounts.get(e.accountId) : where}</small>}
                <small className="mobile-detail">{dateLabel(e.date)} · {name} · {where}</small>
              </span>
            </button>
          </td>
          <td>{name}</td>{!compact && <td>{where}</td>}<td>{dateLabel(e.date)}</td>
          <td className={income?'amount income':'amount expense'}>{income?'+':'−'}{money(e.amount)}</td>
          {!compact && <td><div className="row-actions">
            <button className="icon" aria-label="แก้ไขรายการ" onClick={()=>openEntry(e)}><Pencil size={16}/></button>
            <button className="icon danger" aria-label="ลบรายการ" disabled={busy} onClick={()=>remove(e)}><Trash2 size={16}/></button>
          </div></td>}
        </tr>;
      })}</tbody>
    </table> : <div className="empty">
      <span className="entry-icon blue"><ReceiptText size={22}/></span>
      <h3>{entries.length?'ไม่พบรายการที่ตรงกับตัวกรอง':'ยังไม่มีรายการในเดือนนี้'}</h3>
      {entries.length ? <button className="text-button" onClick={clear}>ล้างการค้นหาและตัวกรอง</button> :
        <button className="text-button" disabled={busy} onClick={()=>openEntry()}><Plus size={16}/>เพิ่มรายการแรก</button>}
    </div>}
    {!compact && <div className="table-footer" aria-live="polite">
      <span>แสดง {filtered.length.toLocaleString('th-TH')} รายการ</span>
      <span>ยอดสุทธิที่แสดง <b>{money(sum.income-sum.expense)}</b></span>
    </div>}
  </section>;
}
