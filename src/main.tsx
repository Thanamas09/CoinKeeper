import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {createBrowserClient} from '@supabase/ssr';
import {CloudRequestError,readCloudData,writeCloudData} from './cloud';
import {DiscordLink} from './discord-link';
import {ArrowDownLeft,ArrowUpRight,Wallet,Plus,Search,Sun,Moon,Download,Upload,Settings,LayoutDashboard,ReceiptText,X,Pencil,Trash2,ShieldCheck,ChartPie,Check,FolderOpen,ArrowRightLeft,Calculator} from 'lucide-react';
import {initial,readData,writeData,cents,money,today,totals,validate,mergeData,csv,validDate,dateLabel,balances,locationLabel,type Data,type Entry,type Kind,type Location,type Transfer} from './data';
import {AccountsPage, LocationFields, TransferForm} from './accounts';
import {Planner} from './planner';
import {BudgetReport} from './budget-report';
import {MonthPicker} from './month-picker';
import demoData from '../demo/chula-student-november-2026.json';
const colors=['#207d67','#e7ad57','#6c91bd','#ba82b2','#e47f6b','#8f9b61','#929db0'];
const accountsPage='บัญชีและกระเป๋า';
const budgetReportPage='Budget vs Actual';
const plannerPage='เครื่องคิดเลข';
const demoDate='2026-11-20';
const demoMonth=demoDate.slice(0,7);

const compareNewestFirst = (a: Entry, b: Entry) => b.date.localeCompare(a.date);
const entrySortOptions = {
  oldest: { label: 'เก่าที่สุด', compare: (a: Entry, b: Entry) => compareNewestFirst(b, a) },
  newest: { label: 'ล่าสุด', compare: compareNewestFirst },
  cheapest: { label: 'น้อยไปมาก', compare: (a: Entry, b: Entry) => a.amount - b.amount || compareNewestFirst(a, b) },
  mostExpensive: { label: 'มากไปน้อย', compare: (a: Entry, b: Entry) => b.amount - a.amount || compareNewestFirst(a, b) },
};
type EntrySort = keyof typeof entrySortOptions;

type AuthControls = {
  available: boolean;
  pending: boolean;
  user: { id: string; email?: string } | null;
  error: string;
  login: () => Promise<void>;
  logout: () => Promise<void>;
};

export default function App({ supabaseUrl, supabaseKey }: { supabaseUrl?: string; supabaseKey?: string } = {}) {
  const auth = useMemo(() => supabaseUrl && supabaseKey ? createBrowserClient(supabaseUrl, supabaseKey) : null, [supabaseUrl, supabaseKey]);
  const [demo, setDemo] = useState(false);
  const [user, setUser] = useState<AuthControls['user']>(null);
  const [pending, setPending] = useState(!!auth);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('login_error') === 'google') {
      setAuthError('เข้าสู่ระบบด้วย Google ไม่สำเร็จ กรุณาลองอีกครั้ง');
      url.searchParams.delete('login_error');
      window.history.replaceState(window.history.state, '', url);
    }
    if (!auth) return;
    const { data: { subscription } } = auth.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ? { id: session.user.id, email: session.user.email } : null);
      setPending(false);
    });
    return () => subscription.unsubscribe();
  }, [auth]);

  async function login() {
    if (!auth) return;
    setPending(true);
    setAuthError('');
    try {
      const { error } = await auth.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: new URL('/auth/callback', location.origin).href },
      });
      if (error) throw error;
    } catch {
      setAuthError('เปิดหน้าลงชื่อเข้าใช้ Google ไม่สำเร็จ กรุณาลองอีกครั้ง');
      setPending(false);
    }
  }

  async function logout() {
    if (!auth) return;
    setPending(true);
    setAuthError('');
    try {
      const { error } = await auth.auth.signOut({ scope: 'local' });
      if (error) throw error;
    } catch {
      setAuthError('ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง');
    } finally {
      setPending(false);
    }
  }

  return <Workspace
    key={demo ? 'demo' : user?.id ?? 'local'}
    demo={demo}
    toggleDemo={() => setDemo(value => !value)}
    auth={{ available: !!auth, pending, user, error: authError, login, logout }}
  />;
}

function Workspace({demo,toggleDemo,auth}:{demo:boolean;toggleDemo:()=>void;auth:AuthControls}){
 const cloud = !demo && !!auth.user;
 const revision = useRef<number | undefined>(undefined);
 const inFlight = useRef(false);
 const [conflict, setConflict] = useState(false);
 const [data,setData]=useState<Data>(()=>demo ? validate(demoData) : initial),[ready,setReady]=useState(demo),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [dark,setDark]=useState(()=>localStorage.getItem('pordee-theme')==='dark'),[month,setMonth]=useState(()=>demo ? demoMonth : today().slice(0,7)),[page,setPage]=useState(demo ? budgetReportPage : 'ภาพรวม'),[modal,setModal]=useState<'entry'|'categories'|'backup'|'budget'|'cloud'|null>(null),[edit,setEdit]=useState<Entry|null>(null);
 const [kind,setKind]=useState<Kind>('expense'),[amount,setAmount]=useState(''),[cat,setCat]=useState('food'),[date,setDate]=useState(today()),[note,setNote]=useState('');
 const [description,setDescription]=useState('');
 const [place,setPlace]=useState<Location>(),[binding,setBinding]=useState(false);
 const [transfer,setTransfer]=useState<{item?:Transfer;source?:Location}>();
 const [entrySort, setEntrySort] = useState<EntrySort>('newest');
 const [search,setSearch]=useState(''),[filterType,setFilterType]=useState(''),[filterCat,setFilterCat]=useState(''),[accountFilter,setAccountFilter]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState(''),[categoryName,setCategoryName]=useState(''),[categoryEdit,setCategoryEdit]=useState(''),[categoryType,setCategoryType]=useState<Kind>('expense'),[budget,setBudget]=useState(''),[imported,setImported]=useState<Data|null>(null),[mode,setMode]=useState('merge');
 useEffect(() => {
  if (demo || (!cloud && auth.pending)) return;
  let active = true;
  const source = cloud ? readCloudData() : readData().then(localData => ({ data: localData, revision: undefined }));
  source.then(result => {
    if (!active) return;
    revision.current = result.revision;
    setData(result.data);
    setReady(true);
  }).catch(err => {
    if (active) setError(cloud ? (err as Error).message : 'เปิดฐานข้อมูลไม่ได้ กรุณาอนุญาตการจัดเก็บข้อมูลของเบราว์เซอร์แล้วรีเฟรช');
  });
  return () => { active = false; };
 }, [demo, cloud, auth.pending]);

 async function refreshCloud() {
  if (inFlight.current) return;
  inFlight.current = true;
  setBusy(true);
  try {
    const result = await readCloudData();
    revision.current = result.revision;
    setData(result.data);
    setReady(true);
    setConflict(false);
    setError('');
    setModal(null);
    setNotice('โหลดข้อมูลล่าสุดแล้ว');
  } catch (err) {
    setError((err as Error).message);
  } finally {
    inFlight.current = false;
    setBusy(false);
  }
 }
 useEffect(()=>{document.documentElement.classList.toggle('dark',dark);localStorage.setItem('pordee-theme',dark?'dark':'light')},[dark]);
 useEffect(()=>{if(notice){const t=setTimeout(()=>setNotice(''),4500);return()=>clearTimeout(t)}},[notice]);
 async function save(next:Data,onError:(message:string)=>void=setError){
  if (inFlight.current || !ready || conflict || (!demo && auth.pending)) return false;
  inFlight.current = true;
  setBusy(true);
  try {
   const normalized=validate(next);
   if (cloud) {
    if (revision.current === undefined) throw Error('กรุณาโหลดข้อมูลคลาวด์ก่อนบันทึก');
    revision.current = await writeCloudData(normalized, revision.current);
   } else if (!demo) {
    await writeData(normalized,data);
   }
   setData(normalized);setError('');return true;
  }
  catch(e){
   if (e instanceof CloudRequestError && e.status === 409) {
    setConflict(true);
    onError('ข้อมูลเปลี่ยนจากอีกอุปกรณ์หรือ Discord แล้ว กรุณาปิดแบบฟอร์มและโหลดข้อมูลล่าสุดจากเมนูบัญชีคลาวด์ จากนั้นลองบันทึกอีกครั้ง');
   } else {
    onError((e as Error).message||'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง');
   }
   return false;
  }
  finally{inFlight.current=false;setBusy(false)}
 }
 const monthly=data.entries.filter(e=>e.date.startsWith(month)),sum=totals(monthly),limit=data.budgets[month];
 const allocatedBudget=Object.values(data.accountBudgets?.[month] ?? {}).reduce((sum, amount)=>sum+amount,0);
 function openBudget(selectedMonth:string){
  const current=data.budgets[selectedMonth];
  setMonth(selectedMonth);
  setBudget(current===undefined?'':(current/100).toFixed(2));
  setError('');
  setModal('budget');
 }
 async function saveBudget(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  setError('');
  try {
   const amount=cents(budget.trim(),true);
   if(amount<allocatedBudget) throw Error(`งบรวมต้องไม่น้อยกว่า ${money(allocatedBudget)} ที่แบ่งให้บัญชีแล้ว กรุณาปรับการแบ่งงบในหน้า Budget vs Actual`);
   if(await save({...data,budgets:{...data.budgets,[month]:amount}})){
    setModal(null);
    setNotice('บันทึกงบประมาณแล้ว');
   }
  } catch(e){setError((e as Error).message)}
 }
 const filtered=monthly.filter(e=>(!filterType||e.type===filterType)&&(!filterCat||e.categoryId===filterCat)&&(!accountFilter||e.accountId===accountFilter)&&(!from||e.date>=from)&&(!to||e.date<=to)&&`${e.description??''} ${e.note} ${data.categories.find(c=>c.id===e.categoryId)?.name} ${e.amount/100}`.toLowerCase().includes(search.toLowerCase()))
   .sort(page === 'รายการทั้งหมด' ? entrySortOptions[entrySort].compare : compareNewestFirst);
 const spending=data.categories.filter(c=>c.type==='expense').map(c=>({...c,total:monthly.filter(e=>e.categoryId===c.id).reduce((a,e)=>a+e.amount,0)})).filter(c=>c.total>0).sort((a,b)=>b.total-a.total);
 function defaultCategory(k:Kind,p?:Location){
  const wallet=data.wallets.find(w=>w.id===p?.walletId);
  return data.categories.find(c=>c.id===wallet?.categoryId&&c.type===k)?.id
    || data.categories.find(c=>c.type===k)?.id || '';
 }
 function openEntry(e:Entry|null=null,bind=false){
  let next:Location|undefined;
  if(e?.accountId) next={accountId:e.accountId,walletId:e.walletId};
  if(!e){
   const active=data.accounts.filter(a=>!a.archived);
   const recent=data.entries.slice().reverse().find(x=>active.some(a=>a.id===x.accountId));
   const account=recent ? active.find(a=>a.id===recent.accountId) : active[0];
   if(account) next={accountId:account.id,walletId:data.wallets.find(w=>w.id===recent?.walletId&&!w.archived)?.id};
  }
  const k=e?.type||'expense';
  setEdit(e);setDescription(e?.description??'');setBinding(bind);setPlace(next);setKind(k);setAmount(e?(e.amount/100).toFixed(2):'');
  setCat(e?.categoryId||defaultCategory(k,next));setDate(e?.date||(demo ? demoDate : today()));setNote(e?.note||'');setError('');setModal('entry');
 }
 function changeKind(k:Kind){setKind(k);setCat(defaultCategory(k,place))}
 function changeLocation(p?:Location){
  setPlace(p);
  const categoryId=data.wallets.find(w=>w.id===p?.walletId)?.categoryId;
  if(!binding&&data.categories.some(c=>c.id===categoryId&&c.type===kind))setCat(categoryId!);
 }
 function openTransfer(item?:Transfer,source?:Location){setError('');setTransfer({item,source})}
 function closeTransfer(){if(!busy){setTransfer(undefined);setError('')}}

 async function submit(e:React.FormEvent){
  e.preventDefault();
  try {
   if(!validDate(date))throw Error('กรุณาระบุวันที่ให้ถูกต้อง');
   if(!data.categories.some(c=>c.id===cat&&c.type===kind))throw Error('กรุณาเลือกหมวดหมู่');
   if(!place&&(!edit||edit.accountId||binding))throw Error('กรุณาเลือกบัญชี');
   const item:Entry={id:edit?.id||crypto.randomUUID(),amount:cents(amount),categoryId:cat,date,note:note.trim(),type:kind,description:description.trim()||undefined,...place};
   if(await save({...data,entries:edit?data.entries.map(x=>x.id===edit.id?item:x):[...data.entries,item]})){
    setModal(null);setNotice(binding?'ผูกรายการเข้าบัญชีแล้ว':edit?'แก้ไขรายการแล้ว':'เพิ่มรายการเรียบร้อย');
   }
  } catch(e){setError((e as Error).message)}
 }
 async function deleteEntry(e:Entry){
  if(confirm(`ลบรายการ ${money(e.amount)} วันที่ ${dateLabel(e.date)} ใช่ไหม?`)
   &&await save({...data,entries:data.entries.filter(x=>x.id!==e.id)})){
   setModal(null);setNotice('ลบรายการแล้ว');
  }
 }
 const bindingDelta=binding&&edit&&place ? (edit.type==='income'?edit.amount:-edit.amount):0;
 const bindingBalances=binding&&place?balances(data):null;
 function download(content:string,name:string,type:string){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 const monthLabel=new Date(month+'-01T12:00:00').toLocaleDateString('th-TH',{month:'long',year:'numeric'});
 let angle=0;const gradient=spending.map((c,i)=>{const start=angle;angle+=c.total/sum.expense*100;return `${colors[i%colors.length]} ${start}% ${angle}%`}).join(',');
 return <div className="app"><aside className="sidebar"><a className="brand" href="#"><span className="brand-icon"><Wallet size={24}/></span>CoinKeeper</a><nav>{[[LayoutDashboard,'ภาพรวม'],[ReceiptText,'รายการทั้งหมด'],[Wallet,accountsPage],[ChartPie,'งบประมาณ'],[ArrowUpRight,budgetReportPage],[Calculator,plannerPage]].map(([Icon,label])=>{const I=Icon as typeof Wallet;return <button key={label as string} className={page===label?'active':''} aria-current={page===label?'page':undefined} onClick={()=>setPage(label as string)}><I size={19}/>{label as string}{page===label&&<span className="nav-dot"/>}</button>})}<button onClick={()=>{setModal('categories');setError('')}}><FolderOpen size={19}/>จัดการหมวดหมู่</button></nav><div className="sidebar-bottom"><button className="theme" onClick={()=>setModal('backup')}><Download size={18}/> สำรองข้อมูล</button><button className="theme" onClick={()=>setDark(!dark)}>{dark?<Sun size={18}/>:<Moon size={18}/>} {dark?'เปลี่ยนเป็นโหมดสว่าง':'เปลี่ยนเป็นโหมดมืด'}</button></div></aside>
 <main><header><div className="breadcrumb">{page}</div><div className="header-actions"><span className="local-badge"><i/> {demo ? 'ข้อมูลสมมติ' : cloud ? 'บันทึกบนคลาวด์' : 'บันทึกในอุปกรณ์'}</span><button className="secondary demo-toggle" disabled={busy} onClick={toggleDemo}>{demo ? 'ออกจาก Demo' : 'ลองโหมด Demo'}</button>{!demo&&auth.available&&<button className="secondary cloud-toggle" disabled={busy||auth.pending} onClick={cloud ? ()=>setModal('cloud') : auth.login}>{cloud ? 'บัญชีคลาวด์' : 'เข้าสู่ระบบด้วย Google'}</button>}<button className="icon mobile-theme" aria-label={dark ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด'} onClick={()=>setDark(!dark)}>{dark ? <Sun size={19}/> : <Moon size={19}/>}</button></div></header><div className="content">{!demo&&auth.error&&<div role="alert" className="error">{auth.error}</div>}{conflict&&<div role="alert" className="error">ข้อมูลเปลี่ยนแล้ว เปิดบัญชีคลาวด์และกดโหลดข้อมูลล่าสุดก่อนบันทึก</div>}{demo&&<div className="demo-banner" role="status"><strong>โหมด Demo · รายรับรายจ่ายของนิสิตจุฬาฯ</strong><span>ลองเพิ่มรายการและแก้ไขงบได้ การเปลี่ยนแปลงจะถูกล้างเมื่อออกจาก Demo หรือรีเฟรช</span></div>}<div className="page-heading"><div><h1>{page==='ภาพรวม'?'ภาพรวมการเงิน':page}</h1></div><div className="account-actions">{page!==accountsPage&&<button className="secondary" disabled={!ready||busy||!data.accounts.some(a=>!a.archived)} onClick={()=>openTransfer()}><ArrowRightLeft size={17}/> โอนเงิน</button>}<button className="primary add-button" disabled={!ready||busy} onClick={()=>openEntry()}><Plus size={19}/> เพิ่มรายการ</button></div></div>
 {error&&!modal&&!transfer&&<div role="alert" className="error">{error}</div>}{!ready&&<p role="status">กำลังเปิดฐานข้อมูล…</p>}
 {page===budgetReportPage?(ready&&<BudgetReport data={data} busy={busy} save={save} initialMonth={month}
   onSetBudget={openBudget}/>):page===plannerPage?<Planner data={data} ready={ready} openAccounts={()=>setPage(accountsPage)}/>:page===accountsPage?<AccountsPage data={data} save={save} ready={ready} busy={busy} defaultDate={demo ? demoDate : undefined} openEntry={openEntry} openTransfer={openTransfer}/>:<>
 <div className="period-row"><MonthPicker month={month} setMonth={setMonth}/><button className="text-button" onClick={()=>{setModal('backup');setError('')}}><Download size={16}/> นำเข้า / ส่งออก</button></div>

 <section className="summary"><div className="stat stat-income"><div className="stat-top"><span>รายรับทั้งหมด</span><span className="stat-icon green"><ArrowDownLeft size={21}/></span></div><strong className="income">{money(sum.income)}</strong><small><i className="dot green-bg"/> เงินที่เข้ามาในเดือนนี้</small></div><div className="stat stat-expense"><div className="stat-top"><span>รายจ่ายทั้งหมด</span><span className="stat-icon red"><ArrowUpRight size={21}/></span></div><strong className="expense">{money(sum.expense)}</strong><small><i className="dot red-bg"/> ใช้จ่ายไป {monthly.filter(e=>e.type==='expense').length} รายการ</small></div><div className="stat balance"><div className="stat-top"><span>เงินคงเหลือประจำเดือน</span><span className="stat-icon"><Wallet size={21}/></span></div><strong>{money(sum.income-sum.expense)}</strong><small>รายรับ − รายจ่ายในเดือนที่เลือก</small></div></section>
 {page!=='รายการทั้งหมด'&&<><section className="panel budget-panel"><div className="budget-title"><span className="budget-icon"><Wallet size={22}/></span><div><h2>งบประมาณเดือนนี้</h2><p>{limit!==undefined?'งบค่าใช้จ่ายรวมทุกบัญชี':'เริ่มวางแผนด้วยงบประมาณรายเดือน'}</p></div></div><div className="budget-detail"><div><span>ใช้ไป <b className="expense">{money(sum.expense)}</b></span><span>{limit!==undefined?`จาก ${money(limit)}`:'ยังไม่ได้ตั้งงบ'}</span></div><progress max={limit||1} value={Math.min(sum.expense,limit||0)} className={limit!==undefined&&sum.expense>limit?'over':''}/><small className={limit!==undefined&&sum.expense>limit?'expense':''}>{limit!==undefined?(sum.expense>limit?`เกินงบ ${money(sum.expense-limit)}`:`งบคงเหลือ ${money(limit-sum.expense)}${limit ? ` · ใช้ไป ${Math.round(sum.expense/limit*100)}%` : ''}`):'กำหนดวงเงินที่เหมาะกับคุณ'}</small></div><div className="account-actions"><button className="secondary" disabled={!ready||busy} onClick={()=>openBudget(month)}><Settings size={16}/>{limit!==undefined?'แก้ไขงบ':'ตั้งงบประมาณ'}</button><button className="text-button" onClick={()=>setPage(budgetReportPage)}>ดู Budget vs Actual <ArrowUpRight size={15}/></button></div></section>
 {page==='ภาพรวม'&&<section className="charts"><div className="panel expense-chart"><div className="panel-heading"><h2>รายจ่ายตามหมวดหมู่</h2><span className="muted">{spending.length} หมวดหมู่</span></div><div className="category-chart"><div className="donut" style={{background:gradient?`conic-gradient(${gradient})`:undefined}}><div><span>รายจ่ายทั้งหมด</span><strong>{money(sum.expense)}</strong></div></div><div className="legend">{spending.length?spending.map((c,i)=><div key={c.id}><i style={{background:colors[i%colors.length]}}/><span>{c.name}</span><b>{money(c.total)}</b><small>{Math.round(c.total/sum.expense*100)}%</small></div>):<div className="empty-mini"><ChartPie size={25}/><p>ยังไม่มีรายจ่ายในเดือนนี้</p><small>เพิ่มรายการเพื่อดูสัดส่วนการใช้เงิน</small></div>}</div></div></div><div className="panel"><div className="panel-heading"><h2>รายรับเทียบรายจ่าย</h2><span className="muted">6 เดือนล่าสุด</span></div><div className="bar-chart">{Array.from({length:6},(_,i)=>{const d=new Date(month+'-01T12:00:00');d.setMonth(d.getMonth()-5+i);const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;const s=totals(data.entries.filter(e=>e.date.startsWith(key)));const max=Math.max(100,...data.entries.filter(e=>e.date>=`${d.getFullYear()-1}-01-01`).map(e=>e.amount),...Array.from({length:6},(_,j)=>{const t=new Date(month+'-01T12:00:00');t.setMonth(t.getMonth()-j);const q=totals(data.entries.filter(e=>e.date.startsWith(`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}`)));return Math.max(q.income,q.expense)}));return <div className="bar-group" key={key}><div className="bars"><div className="income-bar" title={`รายรับ ${money(s.income)}`} style={{height:`${Math.max(2,s.income/max*100)}%`}}/><div className="expense-bar" title={`รายจ่าย ${money(s.expense)}`} style={{height:`${Math.max(2,s.expense/max*100)}%`}}/></div><small>{d.toLocaleDateString('th-TH',{month:'short'})}</small><span className="sr-only">รายรับ {money(s.income)} รายจ่าย {money(s.expense)}</span></div>})}</div><div className="chart-key"><span className="income"><i className="green-bg"/>รายรับ</span><span className="expense"><i className="red-bg"/>รายจ่าย</span></div></div></section>}</>}
 {page!=='งบประมาณ'&&<section className="panel transactions"><div className="panel-heading"><div className="inline"><h2>รายการ{page==='ภาพรวม'?'ล่าสุด':'ทั้งหมด'}</h2><span className="count">{filtered.length}</span></div><button className="text-button" onClick={()=>download(csv(data,filtered,[]),`CoinKeeper-${month}.csv`,'text/csv;charset=utf-8')}><Download size={15}/> ส่งออก CSV</button></div><div className="filters"><div className="search"><Search size={17}/><input placeholder="ค้นหารายการ บันทึก หมวดหมู่ หรือจำนวนเงิน..." aria-label="ค้นหารายการ" value={search} onChange={e=>setSearch(e.target.value)}/></div><select aria-label="กรองประเภท" value={filterType} onChange={e=>setFilterType(e.target.value)}><option value="">ทุกประเภท</option><option value="income">รายรับ</option><option value="expense">รายจ่าย</option></select><select aria-label="กรองหมวดหมู่" value={filterCat} onChange={e=>setFilterCat(e.target.value)}><option value="">ทุกหมวดหมู่</option>{data.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><select aria-label="กรองบัญชี" value={accountFilter} onChange={e=>setAccountFilter(e.target.value)}><option value="">ทุกบัญชี</option>{data.accounts.map(account=><option key={account.id} value={account.id}>{account.name}</option>)}</select><input type="date" aria-label="ตั้งแต่วันที่" value={from} onChange={e=>setFrom(e.target.value)}/><span className="muted">ถึง</span><input type="date" aria-label="ถึงวันที่" value={to} onChange={e=>setTo(e.target.value)}/>
  {page === 'รายการทั้งหมด' && <label className="inline">
    เรียงตาม
    <select value={entrySort} onChange={e => setEntrySort(e.target.value as EntrySort)}>
      {Object.entries(entrySortOptions).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
    </select>
  </label>}
  {(search||filterType||filterCat||accountFilter||from||to)&&<button className="text-button" onClick={()=>{setSearch('');setFilterType('');setFilterCat('');setAccountFilter('');setFrom('');setTo('')}}>ล้าง</button>}</div><div className="table-wrap"><table><thead><tr><th>รายการ</th><th>หมวดหมู่</th><th>วันที่</th><th>ประเภท</th><th className="right">จำนวนเงิน</th><th className="right">จัดการ</th></tr></thead><tbody>{filtered.map(e=><tr key={e.id}><td className="entry-description">{e.description||'—'}</td><td><div className="entry-name"><span className={`entry-icon ${e.type==='income'?'green':'red'}`}>{e.type==='income'?<ArrowDownLeft size={18}/>:<ArrowUpRight size={18}/>}</span><div><strong>{data.categories.find(c=>c.id===e.categoryId)?.name}</strong><small>{locationLabel(data,e.accountId?{accountId:e.accountId,walletId:e.walletId}:undefined)}{e.note&&' · '+e.note}</small></div></div></td><td>{dateLabel(e.date)}</td><td><span className={`type-badge ${e.type==='income'?'green':'red'}`}>{e.type==='income'?'รายรับ':'รายจ่าย'}</span></td><td className={`right amount ${e.type==='income'?'income':'expense'}`}>{e.type==='income'?'+':'−'}{money(e.amount)}</td><td><div className="row-actions"><button aria-label="แก้ไขรายการ" className="icon" onClick={()=>openEntry(e)}><Pencil size={16}/></button><button aria-label="ลบรายการ" className="icon" disabled={busy} onClick={()=>deleteEntry(e)}><Trash2 size={16}/></button></div></td></tr>)}</tbody></table></div>{!filtered.length&&<div className="empty"><span><ReceiptText size={29}/></span><h3>{monthly.length?'ไม่พบรายการที่ตรงกับตัวกรอง':'เริ่มต้นบันทึก เรื่องเงินของคุณ'}</h3><p>{monthly.length?'ลองเปลี่ยนคำค้นหาหรือตัวกรอง':'ยังไม่มีรายการในเดือนนี้ เพิ่มรายรับหรือรายจ่ายรายการแรกได้เลย'}</p><button className="secondary" disabled={!ready} onClick={()=>openEntry()}><Plus size={16}/> เพิ่มรายการแรก</button></div>}<div className="table-footer"><span>แสดง {filtered.length} รายการ • {monthLabel}</span><span>ยอดสุทธิที่แสดง <b>{money(totals(filtered).income-totals(filtered).expense)}</b></span></div></section>}
 </>}
 <footer><ShieldCheck size={14}/> {demo ? 'ข้อมูลใน Demo ใช้งานได้ชั่วคราว' : cloud ? 'ข้อมูลซิงก์กับบัญชี CoinKeeper ของคุณ' : 'ข้อมูลอยู่ในเบราว์เซอร์นี้เท่านั้น การล้างข้อมูลเว็บไซต์อาจทำให้ข้อมูลหาย'} <button onClick={()=>setModal('backup')}>สำรองข้อมูล JSON</button></footer></div></main>
 {transfer&&<TransferForm data={data} item={transfer.item} source={transfer.source} defaultDate={demo ? demoDate : undefined} close={closeTransfer} save={save} busy={busy} error={error} setError={setError}/>}
 {notice&&<div className="toast" role="status"><Check size={18}/>{notice}</div>}
 {modal&&<div className="modal-backdrop" onClick={e=>{if(e.target===e.currentTarget&&!busy)setModal(null)}}><section className="modal" role="dialog" aria-modal="true" aria-label={modal==='entry'?'บันทึกรายการ':modal==='categories'?'จัดการหมวดหมู่':modal==='budget'?'งบประมาณ':modal==='cloud'?'บัญชีคลาวด์':'สำรองและกู้คืนข้อมูล'}><div className="panel-heading"><h2>{modal==='entry'?(binding?'ผูกรายการเดิมเข้าบัญชี':edit?'แก้ไขรายการ':'เพิ่มรายการใหม่'):modal==='categories'?'จัดการหมวดหมู่':modal==='budget'?'งบประมาณ • '+monthLabel:modal==='cloud'?'บัญชีคลาวด์':'สำรองและกู้คืนข้อมูล'}</h2><button aria-label="ปิดหน้าต่าง" className="icon" disabled={busy} onClick={()=>{setModal(null);setError('')}}><X size={21}/></button></div>{error&&<div role="alert" className="error">{error}</div>}
 {modal==='entry'&&<form onSubmit={submit}>{!binding&&<><div className="segmented"><button type="button" className={kind==='expense'?'selected red':'expense'} onClick={()=>changeKind('expense')}>↗ รายจ่าย</button><button type="button" className={kind==='income'?'selected green':'income'} onClick={()=>changeKind('income')}>↙ รายรับ</button></div><label className="field">รายการ <span className="muted">(ไม่บังคับ)</span><input maxLength={160} value={description} onChange={e=>setDescription(e.target.value)} placeholder="เช่น ข้าวกลางวัน"/></label><label className={"field entry-amount entry-" + kind}>จำนวนเงิน (บาท)<input autoFocus required inputMode="decimal" placeholder="0.00" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label className="field">หมวดหมู่<select required value={cat} onChange={e=>setCat(e.target.value)}><option value="">เลือกหมวดหมู่</option>{data.categories.filter(c=>c.type===kind).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="field">วันที่<input required type="date" min="1900-01-01" max="9999-12-31" value={date} onChange={e=>setDate(e.target.value)}/></label><label className="field">บันทึกเพิ่มเติม <span className="muted">(ไม่บังคับ)</span><textarea maxLength={1000} value={note} onChange={e=>setNote(e.target.value)} placeholder="รายละเอียดที่อยากจดไว้…"/></label></>}
 {!data.accounts.some(a=>!a.archived)&&!edit?.accountId&&<p className="help">เพิ่มบัญชีก่อนบันทึกรายการใหม่ <button type="button" className="text-button" onClick={()=>{setModal(null);setPage(accountsPage)}}>ไปที่บัญชีและกระเป๋า</button></p>}
 {binding&&edit&&<p className="help">{dateLabel(edit.date)} · {data.categories.find(c=>c.id===edit.categoryId)?.name} · {money(edit.amount)}{edit.description&&' · '+edit.description}{edit.note&&' · '+edit.note}</p>}
 {(binding||!edit||edit.accountId)&&<LocationFields data={data} value={place} onChange={changeLocation} required={binding||!edit||!!edit.accountId} allowed={edit?.accountId?{accountId:edit.accountId,walletId:edit.walletId}:undefined}/>}
 {!binding&&edit&&!edit.accountId&&!place&&<p className="help">รายการเดิมยังอยู่ในรายงาน หากต้องการผูกบัญชี ให้เลือกจากหน้า “บัญชีและกระเป๋า” เพื่อดูผลต่อยอดก่อนยืนยัน</p>}
 {binding&&place&&bindingBalances&&<div className="import-preview"><p>ยอดบัญชี {money(bindingBalances.accounts.get(place.accountId)??0)} → {money((bindingBalances.accounts.get(place.accountId)??0)+bindingDelta)}</p>{data.accounts.find(a=>a.id===place.accountId)?.wallets&&<p>{locationLabel(data,place)} {money(bindingBalances.at(place))} → {money(bindingBalances.at(place)+bindingDelta)}</p>}<p className="help">ตรวจว่ายอดตั้งต้นยังไม่รวมรายการนี้ก่อนยืนยัน ยอดในรายงานรายเดือนจะเท่าเดิม</p></div>}
 <button className="primary full" disabled={busy}>{busy?'กำลังบันทึก…':binding?'ยืนยันผูกบัญชี':'บันทึกรายการ'}</button>{edit&&!binding&&<button type="button" className="text-button danger full" disabled={busy} onClick={()=>deleteEntry(edit)}>ลบรายการ</button>}</form>}
 {modal==='cloud'&&<><p className="help">{auth.user?.email || 'เข้าสู่ระบบด้วย Google แล้ว'}</p><div className="account-actions"><button className="secondary" disabled={busy} onClick={refreshCloud}>โหลดข้อมูลล่าสุด</button><button className="secondary" disabled={busy||auth.pending} onClick={auth.logout}>ออกจากระบบ</button></div><DiscordLink /></>}
 {modal==='budget'&&<form onSubmit={saveBudget}><p className="help">งบประมาณคือเพดานรายจ่ายรวมของเดือนที่เลือก ส่วนกระเป๋าคือเงินจริงที่จัดสรรไว้</p><label className="field">งบประมาณ (บาท)<input autoFocus required inputMode="decimal" value={budget} onChange={e=>setBudget(e.target.value)} placeholder="เช่น 15000.00"/></label><button className="primary full" disabled={busy}>บันทึกงบประมาณ</button>{limit!==undefined&&<button type="button" className="text-button danger full" disabled={busy} onClick={async()=>{if(confirm('ลบงบรวมและการแบ่งงบให้บัญชีของเดือนนี้ใช่ไหม?')){const b={...data.budgets};delete b[month];const accountBudgets={...data.accountBudgets};delete accountBudgets[month];if(await save({...data,budgets:b,accountBudgets}))setModal(null)}}}>ลบงบประมาณเดือนนี้</button>}</form>}
 {modal==='categories'&&<><h3>หมวดหมู่รายรับและรายจ่าย</h3><form onSubmit={async e=>{e.preventDefault();const name=categoryName.trim();if(!name)return setError('กรุณาระบุชื่อหมวดหมู่');if(data.categories.some(c=>c.id!==categoryEdit&&c.name===name&&c.type===categoryType))return setError('มีหมวดหมู่นี้แล้ว');const c={id:categoryEdit||crypto.randomUUID(),name,type:categoryType};if(await save({...data,categories:categoryEdit?data.categories.map(x=>x.id===categoryEdit?c:x):[...data.categories,c]})){setCategoryName('');setCategoryEdit('');setError('');setNotice('บันทึกหมวดหมู่แล้ว')}}}><label className="field">ชื่อหมวดหมู่<input required maxLength={60} value={categoryName} onChange={e=>setCategoryName(e.target.value)} placeholder="เช่น สุขภาพ"/></label><label className="field">ประเภท<select disabled={!!categoryEdit} value={categoryType} onChange={e=>setCategoryType(e.target.value as Kind)}><option value="expense">รายจ่าย</option><option value="income">รายรับ</option></select></label><button className="primary full" disabled={busy}>{categoryEdit?'บันทึกการแก้ไข':'เพิ่มหมวดหมู่'}</button>{categoryEdit&&<button type="button" className="text-button" onClick={()=>{setCategoryEdit('');setCategoryName('')}}>ยกเลิกแก้ไข</button>}</form><div className="category-list">{data.categories.map(c=><div key={c.id}><span className={c.type==='income'?'income':'expense'}>{c.type==='income'?'↙':'↗'}</span><span>{c.name}</span><button className="icon" aria-label={'แก้ไขหมวดหมู่ '+c.name} onClick={()=>{setCategoryEdit(c.id);setCategoryName(c.name);setCategoryType(c.type)}}><Pencil size={16}/></button><button className="icon" aria-label={'ลบหมวดหมู่ '+c.name} disabled={busy} onClick={async()=>{if(data.wallets.some(w=>w.categoryId===c.id))return setError('กรุณาเปลี่ยนหมวดหมู่เริ่มต้นของกระเป๋าที่ใช้อยู่ก่อน');if(data.entries.some(e=>e.categoryId===c.id))return setError('หมวดหมู่นี้มีรายการอยู่ กรุณาย้ายหรือลบรายการก่อน');if(confirm(`ลบหมวดหมู่ “${c.name}” ใช่ไหม?`))await save({...data,categories:data.categories.filter(x=>x.id!==c.id)})}}><Trash2 size={16}/></button></div>)}</div></>}
 {modal==='backup'&&<><div className="backup-info"><ShieldCheck size={23}/><p>{demo ? 'ไฟล์ส่งออกและการกู้คืนในโหมดนี้ใช้ข้อมูล Demo' : cloud ? 'ใช้ไฟล์สำรอง JSON จากเว็บเดิมเพื่อเพิ่มข้อมูลเข้าบัญชีคลาวด์' : 'ข้อมูลอยู่ในเบราว์เซอร์ของอุปกรณ์นี้เท่านั้น ควรดาวน์โหลดไฟล์สำรองเก็บไว้ก่อนล้างข้อมูลหรือเปลี่ยนอุปกรณ์'}</p></div><button className="secondary full" onClick={()=>download(JSON.stringify(data,null,2),`CoinKeeper-backup-${today()}.json`,'application/json')}><Download size={18}/> สำรองข้อมูลทั้งหมดเป็น JSON</button><button className="secondary full spaced" onClick={()=>download(csv(data),`CoinKeeper-all-${today()}.csv`,'text/csv;charset=utf-8')}><Download size={18}/> ส่งออกทุกรายการเป็น CSV</button><hr/><h3>กู้คืนจากไฟล์สำรอง</h3><p className="help">รองรับ JSON จากCoinKeeper ขนาดไม่เกิน 10 MB</p><input type="file" accept=".json,application/json" aria-label="เลือกไฟล์สำรอง JSON" onChange={async e=>{setImported(null);setError('');const file=e.target.files?.[0];if(!file)return;try{if(file.size>10*1024*1024)throw Error('ไฟล์ต้องมีขนาดไม่เกิน 10 MB');setImported(validate(JSON.parse(await file.text())))}catch(e){setError((e as Error).message)}}}/>{imported&&<div className="import-preview"><strong>ตรวจสอบไฟล์ผ่านแล้ว</strong><p>{imported.accounts.length} บัญชี · {imported.wallets.length} กระเป๋า · {imported.transfers.length} การโอน · {imported.entries.length} รายรับ/รายจ่าย · {imported.categories.length} หมวดหมู่ · {Object.keys(imported.budgets).length} งบประมาณ</p><label className="radio"><input type="radio" checked={mode==='merge'} onChange={()=>setMode('merge')}/> เพิ่มรวมกับข้อมูลเดิม (เก็บข้อมูลปัจจุบันเมื่อรหัสตรงกัน)</label><label className="radio"><input type="radio" checked={mode==='replace'} onChange={()=>setMode('replace')}/> แทนที่ข้อมูลเดิมทั้งหมด</label><p className="help">เมื่อเพิ่มรวม งบเดือนที่มีอยู่แล้วจะใช้ค่าเดิม</p><button className="primary full" disabled={busy} onClick={async()=>{if(mode==='replace'&&!confirm('แทนที่ข้อมูลเดิมทั้งหมดด้วยไฟล์นี้ใช่ไหม? ควรสำรองข้อมูลเดิมก่อน'))return;try{if(await save(mode==='replace'?imported:mergeData(data,imported))){setImported(null);setModal(null);setNotice('กู้คืนข้อมูลสำเร็จ')}}catch(e){setError((e as Error).message)}}}><Upload size={17}/> ยืนยันกู้คืนข้อมูล</button></div>}</>}
 </section></div>}</div>
}
