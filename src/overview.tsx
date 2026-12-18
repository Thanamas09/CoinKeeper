import {useMemo, useState, type CSSProperties} from 'react';
import {
  ArrowDownLeft, ArrowUpRight, ChartPie, CircleAlert, Eye, EyeOff, Landmark,
  Pencil, PiggyBank, Plus, Wallet, WalletCards
} from 'lucide-react';
import {walletKinds, balances, dateLabel, money, totals, type Data, type Entry} from './data';

const palette = ['#4364ef','#1eb9a0','#ffb04b','#9775ed','#ff788a','#57b4e9','#7795a4'];

export function financialSummary(data: Data, entries: Entry[]) {
  const current = balances(data);
  const savingsLabels = new Set(['ออม', 'เงินออม', 'ลงทุน', 'เงินลงทุน']);
  const savingsKinds = new Set(walletKinds(data)
    .filter(kind => kind.id === 'savings' || savingsLabels.has(kind.name.trim()))
    .map(kind => kind.id));
  const savings = data.wallets.reduce((sum, wallet) => {
    const included = savingsKinds.has(wallet.walletKind ?? '') || savingsLabels.has(wallet.name.trim());
    return included ? sum + current.at({accountId:wallet.accountId, walletId:wallet.id}) : sum;
  }, 0);
  const {income, expense} = totals(entries);
  return {balance: current.total, savings, income, expense, net: income - expense};
}

function Waves() {
  return <svg className="waves" viewBox="0 0 300 160" preserveAspectRatio="none" aria-hidden="true">
    {Array.from({length: 22}, (_, i) =>
      <path key={i} d={`M 0 ${180+i*3} C 112 ${60+i*7}, 181 ${212-i*4}, 320 ${10+i*4}`}/>)}
  </svg>;
}

export function Summary({data, entries, accounts, history}: {
  data: Data; entries: Entry[]; accounts: () => void; history: (kind: string) => void;
}) {
  const [hidden, setHidden] = useState(false);
  const {balance, savings, income, expense, net} = financialSummary(data, entries);
  const incomeCount = entries.filter(e => e.type === 'income').length;
  const items = [
    {key:'income', label:'รายรับเดือนนี้', amount:income, count:incomeCount, Icon:ArrowDownLeft},
    {key:'expense', label:'รายจ่ายเดือนนี้', amount:expense, count:entries.length-incomeCount, Icon:ArrowUpRight},
    {key:'savings', label:'เงินออมสะสม', amount:savings, Icon:PiggyBank},
  ];
  return <section aria-label="สรุปการเงิน" className="metrics">
    <div className="metric total">
      <Waves/>
      <div className="metric-label"><Wallet size={20}/>ยอดรวมทุกบัญชี
        <button className="icon" aria-label={hidden ? 'แสดงยอดรวม' : 'ซ่อนยอดรวม'} onClick={() => setHidden(!hidden)}>
          {hidden ? <EyeOff size={17}/> : <Eye size={17}/>}
        </button>
      </div>
      <strong>{hidden ? '••••••' : money(balance)}</strong>
      <span className="metric-note">สุทธิเดือนนี้ {net > 0 ? '+' : ''}{money(net)}</span>
    </div>
    {items.map(({key,label,Icon,amount,count}) => <button type="button" key={key} className={'metric '+key+'-metric'}
      onClick={() => key === 'savings' ? accounts() : history(key)}>
      <span className="metric-label"><span className="tile"><Icon size={20}/></span>{label}</span>
      <strong>{money(amount)}</strong>
      <span className="metric-note">{count === undefined ? 'รวมกระเป๋าออมและลงทุน' : count.toLocaleString('th-TH')+' รายการ'}</span>
    </button>)}
  </section>;
}

export type Range = 'cumulative' | 'daily' | 'months';
export function chartSeries(entries: Entry[], month: string, range: Range) {
  const date = new Date(month+'-01T12:00:00');
  if (range === 'months') {
    return Array.from({length:6}, (_, i) => {
      const d = new Date(date);
      d.setMonth(date.getMonth()-5+i);
      const key = d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
      return {label:d.toLocaleDateString('th-TH',{month:'short'}),
        title:d.toLocaleDateString('th-TH',{month:'long',year:'numeric'}),
        ...totals(entries.filter(e => e.date.startsWith(key)))};
    });
  }
  const days = new Date(date.getFullYear(), date.getMonth()+1, 0).getDate();
  const points = Array.from({length:days}, (_,i) => ({
    label:String(i+1), title:dateLabel(month+'-'+String(i+1).padStart(2,'0')), income:0, expense:0,
  }));
  for (const e of entries) {
    if (e.date.startsWith(month)) points[Number(e.date.slice(-2))-1][e.type] += e.amount;
  }
  if (range === 'cumulative') {
    for (let i = 1; i < days; i++) {
      points[i].income += points[i-1].income;
      points[i].expense += points[i-1].expense;
    }
  }
  return points;
}

function axisStep(peak: number) {
  const raw = Math.max(peak / 4, 1);
  const unit = 10 ** Math.floor(Math.log10(raw));
  return [1,2,2.5,4,5,7.5,10].find(step => step*unit >= raw)! * unit;
}

function tick(value: number) {
  const divisor = value >= 1e11 ? 1e11 : value >= 1e8 ? 1e8 : value >= 1e5 ? 1e5 : 100;
  const suffix = divisor === 1e11 ? 'B' : divisor === 1e8 ? 'M' : divisor === 1e5 ? 'K' : '';
  return (value/divisor).toLocaleString('th-TH', {maximumFractionDigits:3})+suffix;
}

export function CashFlow({data, month}: {data:Data; month:string}) {
  const [range, setRange] = useState<Range>('cumulative');
  const [hover, setHover] = useState<number>();
  const points = useMemo(() => chartSeries(data.entries,month,range), [data.entries,month,range]);
  const peak = Math.max(...points.map(p => Math.max(p.income,p.expense)));
  const step = axisStep(peak);
  const line = range === 'cumulative';
  const x = (i:number) => line ? 100*i/(points.length-1) : 100*(i+.5)/points.length;
  const y = (v:number) => 100 - 25*v/step;
  const current = hover === undefined ? undefined : points[hover];
  return <section className="panel cash-flow">
    <div className="panel-heading">
      <h2>รายรับและรายจ่าย</h2>
      <select aria-label="รูปแบบกราฟ" value={range} onChange={e => {setRange(e.target.value as Range);setHover(undefined)}}>
        <option value="cumulative">ยอดสะสม</option>
        <option value="daily">รายวัน</option>
        <option value="months">6 เดือนล่าสุด</option>
      </select>
    </div>
    <div className="chart-key"><span><i className="in-key"/>รายรับ</span><span><i className="out-key"/>รายจ่าย</span><span>หน่วยบาท</span></div>
    {!peak ? <div className="no-chart"><WalletCards/><p>ยังไม่มีรายรับหรือรายจ่ายในช่วงนี้</p></div> :
      <div className="plot" role="group" aria-label="ใช้ปุ่มซ้ายและขวาเพื่ออ่านยอดแต่ละช่วง" onPointerLeave={() => setHover(undefined)} onBlur={() => setHover(undefined)}>
        {[4,3,2,1,0].map(t => <div key={t} className="grid-line" style={{top:y(step*t)+'%'}}><span>{tick(step*t)}</span></div>)}
        {(['income','expense'] as const).map(key => {
          if (!points.some(p => p[key])) return null;
          const path = points.map((p,i) => i === 0 ? 'M0 '+y(p[key]) : 'H'+x(i)+' V'+y(p[key])).join(' ');
          return <svg key={key} viewBox="0 0 100 100" preserveAspectRatio="none" className={'series '+key+'-line'} aria-hidden="true">
            {line ? <>
              <defs><linearGradient id={key+'-fill'} x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".17"/><stop offset="1" stopColor="currentColor" stopOpacity=".01"/>
              </linearGradient></defs>
              <path d={path+' V100 H0 Z'} fill={'url(#'+key+'-fill)'}/>
              <path d={path} stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" fill="none"/>
            </> : points.map((p,i) => {
              const w = 31 / points.length;
              return <rect key={i} fill="currentColor" width={w} height={100-y(p[key])} y={y(p[key])}
                x={x(i)+(key==='income' ? -1.08 : .08)*w} rx={w*.18}/>;
            })}
          </svg>;
        })}
        {points.map((p,i) => <button key={i} type="button" className="plot-point"
          aria-label={p.title+' รายรับ '+money(p.income)+' รายจ่าย '+money(p.expense)}
          style={{left:x(i)+'%',width:100/(points.length-(line?1:0))+'%'}}
          tabIndex={i === (hover ?? 0) ? 0 : -1}
          onKeyDown={e => {
            if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
            e.preventDefault();
            const step = e.key === 'ArrowLeft' ? -1 : 1;
            e.currentTarget.parentElement?.querySelectorAll('button')[i+step]?.focus();
          }}
          onFocus={() => setHover(i)} onPointerEnter={() => setHover(i)} onClick={() => setHover(i)}>
          {(range === 'months' || !i || i === points.length-1 || ((i+1)%5 === 0 && i < points.length-4)) &&
            <span className="x-label">{p.label}</span>}
        </button>)}
        {current && hover !== undefined && <div className="marker" style={{left:x(hover)+'%'}}>
          {line && <><i className="in-key" style={{top:y(current.income)+'%'}}/><i className="out-key" style={{top:y(current.expense)+'%'}}/></>}
          <div className="chart-popover" style={{transform:'translateX(-'+x(hover)+'%)'}}>
            <b>{current.title}</b>
            <span>รายรับ <strong>{money(current.income)}</strong></span>
            <span>รายจ่าย <strong>{money(current.expense)}</strong></span>
          </div>
        </div>}
      </div>}
  </section>;
}

export function Expenses({data, entries, filter}: {data:Data; entries:Entry[]; filter:(id:string) => void}) {
  const [selected,setSelected] = useState<string>();
  const amounts = new Map<string,number>();
  const total = totals(entries).expense;
  entries.forEach(e => {
    if (e.type === 'expense') amounts.set(e.categoryId,(amounts.get(e.categoryId) ?? 0)+e.amount);
  });
  let offset = 0;
  const sections = data.categories.filter(c => amounts.has(c.id))
    .map(c => ({...c,total:amounts.get(c.id)!})).sort((a,b) => b.total-a.total).map((c,i) => {
      const start = offset;
      const percent = 100*c.total/total;
      offset += percent;
      return {...c,start,percent,color:palette[i%palette.length]};
    });
  const target = sections.find(c => c.id === selected);
  return <section className="panel distribution">
    <div className="panel-heading"><h2>รายจ่ายตามหมวดหมู่</h2><span className="muted">{sections.length} หมวด</span></div>
    <div className="donut-layout">
      <div className="donut">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          {!total && <circle cx="60" cy="60" r="50" stroke="var(--track)"/>}
          {sections.map(s => {
            const gap = sections.length===1 ? 0 : Math.min(s.percent*.08,.75);
            return <circle key={s.id} cx="60" cy="60" r="50" pathLength="100"
              stroke={s.color} strokeDasharray={`${s.percent-gap} 100`} strokeDashoffset={-s.start}
              onPointerEnter={() => setSelected(s.id)} onPointerLeave={() => setSelected(undefined)}
              onClick={() => filter(s.id)} opacity={target && target!==s ? .36 : 1}/>;
          })}
        </svg>
        <div><span>{target?.name ?? 'รายจ่ายรวม'}</span><strong>{money(target?.total ?? total)}</strong></div>
      </div>
      {total > 0 ? <div className="breakdown">{sections.map(s =>
        <button type="button" key={s.id} onFocus={() => setSelected(s.id)} onBlur={() => setSelected(undefined)}
          onPointerEnter={() => setSelected(s.id)} onPointerLeave={() => setSelected(undefined)} onClick={() => filter(s.id)}>
          <i style={{background:s.color}}/><span>{s.name}</span>
          <small>{s.percent < .1 ? '<0.1' : +s.percent.toFixed(1)}%</small><b>{money(s.total)}</b>
        </button>)}</div> : <p className="muted">ยังไม่มีรายจ่ายในเดือนนี้</p>}
    </div>
  </section>;
}

export function BudgetCard({data, month, actual, edit, report, disabled}: {
  data:Data; month:string; actual:number; edit:()=>void; report:()=>void; disabled:boolean;
}) {
  const budget = data.budgets[month];
  const defined = budget !== undefined;
  const over = defined && actual > budget;
  const percent = budget ? Math.round(actual/budget*100) : 0;
  const allocations = Object.entries(data.accountBudgets?.[month] ?? {});
  return <section className="panel budget-card">
    <div className="panel-heading">
      <h2>งบประมาณรายเดือน</h2>
      {defined && <button type="button" className="icon" aria-label="แก้ไขงบประมาณ" disabled={disabled} onClick={edit}><Pencil size={17}/></button>}
    </div>
    <div className="budget-used"><strong>{money(actual)}</strong><span>{defined ? '/ '+money(budget) : 'ใช้ไปแล้ว'}</span></div>
    <progress className={over ? 'over' : percent >= 80 ? 'near' : ''} aria-label="สัดส่วนงบที่ใช้ไป" aria-valuetext={budget ? percent+'%' : over ? 'เกินงบ' : defined ? 'งบเป็นศูนย์' : 'ยังไม่ได้ตั้งงบ'} value={over ? 1 : (budget ? actual/budget : 0)}/>
    {defined ? <>
      <div className={'budget-state'+(over?' expense':'')}>
        <span>{over && <CircleAlert size={16}/>} {over ? 'เกินงบ ' : 'คงเหลือ '}<b>{money(Math.abs(budget-actual))}</b></span>
        {budget > 0 && <b>{percent.toLocaleString('th-TH')}%</b>}
      </div>
      {allocations.length > 0 && <div className="allocation-summary">
        <h3>งบแยกตามบัญชี</h3>
        {allocations.map(([id,value]) => {
          const account = data.accounts.find(a => a.id === id);
          const spent = totals(data.entries.filter(e => e.date.startsWith(month) && e.accountId===id)).expense;
          return <div key={id}>
            <span><i style={{background:account?.color}}/>{account?.name}</span>
            <b className={spent>value?'expense':''}>{money(spent)} / {money(value)}</b>
          </div>;
        })}
      </div>}
    </> : <p className="help">ตั้งวงเงินเพื่อดูงบคงเหลือหลังหักรายจ่ายแต่ละรายการ</p>}
    <button className="secondary full" disabled={disabled} onClick={defined ? report : edit}>
      {defined ? <><ChartPie size={17}/>ดูงบเทียบยอดจริง</> : <><Plus size={17}/>ตั้งงบประมาณ</>}
    </button>
  </section>;
}

export function FirstAccount({start, demo}: {start:()=>void; demo:()=>void}) {
  return <section className="welcome panel">
    <div>
      <h2>เริ่มต้นด้วยบัญชีแรก</h2>
      <p>เพิ่มเงินสดหรือบัญชีธนาคาร พร้อมระบุยอดตั้งต้น<br/>เพื่อเริ่มบันทึกรายรับและรายจ่าย</p>
      <div className="account-actions">
        <button className="primary" onClick={start}><Landmark size={18}/>เพิ่มบัญชี</button>
        <button className="secondary" onClick={demo}>ดูข้อมูลตัวอย่าง</button>
      </div>
    </div>
    <div className="card-art" aria-hidden="true">
      <div className="back-card"/><div className="front-card"><Waves/><Wallet size={25}/><i/><b>••••　••••　••••</b></div>
      {[0,1,2].map(i => <span key={i} style={{'--i':i} as CSSProperties}>฿</span>)}
    </div>
  </section>;
}
