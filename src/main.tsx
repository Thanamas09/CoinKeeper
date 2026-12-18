import {Fragment,useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {createBrowserClient} from '@supabase/ssr';
import {CloudRequestError,readCloudData,writeCloudData} from './cloud';
import {DiscordLink} from './discord-link';
import {ArrowDownLeft,ArrowUpRight,Wallet,Plus,Sun,Moon,Download,Upload,LayoutDashboard,ReceiptText,X,Pencil,Trash2,ShieldCheck,ChartPie,Check,ArrowRightLeft,Calculator,Tags,ChartNoAxesCombined,Cloud,DatabaseBackup,LogOut,Menu,MonitorSmartphone,PanelTopOpen} from 'lucide-react';
import {BudgetCard,CashFlow,Expenses,FirstAccount,Summary} from './overview';
import {Transactions,noFilters,CategoryIcon} from './transactions';
import {Dialog} from './dialog';
import {initial,readData,writeData,cents,money,today,totals,validate,mergeData,csv,validDate,dateLabel,balances,locationLabel,type Data,type Entry,type Kind,type Location,type Transfer} from './data';
import {AccountForm,AccountsPage, LocationFields, TransferForm} from './accounts';
import {Planner} from './planner';
import {BudgetReport} from './budget-report';
import {MonthPicker} from './month-picker';
import demoData from '../demo/chula-student-november-2026.json';

const accountsPage='บัญชีและกระเป๋า';
const budgetReportPage='Budget vs Actual';
const plannerPage='เครื่องคิดเลข';
const demoDate='2026-11-20';
const demoMonth=demoDate.slice(0,7);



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
  const [demo, setDemo] = useState(() => typeof window !== 'undefined' && window.location.hash === '#demo');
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
    toggleDemo={() => {
      if (location.hash==='#demo') window.history.replaceState(window.history.state,'',location.pathname+location.search);
      setDemo(value => !value);
      window.scrollTo({top:0});
    }}
    auth={{ available: !!auth, pending, user, error: authError, login, logout }}
  />;
}

function Workspace({demo,toggleDemo,auth}:{demo:boolean;toggleDemo:()=>void;auth:AuthControls}){
 const cloud = !demo && !!auth.user;
 const revision = useRef<number | undefined>(undefined);
 const inFlight = useRef(false);
 const [conflict, setConflict] = useState(false);
 const [data,setData]=useState<Data>(()=>demo ? validate(demoData) : initial),[ready,setReady]=useState(demo),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [dark,setDark]=useState(()=>localStorage.getItem('pordee-theme')==='dark'),[month,setMonth]=useState(()=>demo ? demoMonth : today().slice(0,7)),[page,setPage]=useState('ภาพรวม'),[modal,setModal]=useState<'account'|'entry'|'categories'|'backup'|'budget'|'cloud'|null>(null),[edit,setEdit]=useState<Entry|null>(null);
 const [kind,setKind]=useState<Kind>('expense'),[amount,setAmount]=useState(''),[cat,setCat]=useState('food'),[date,setDate]=useState(today()),[note,setNote]=useState('');
 const [description,setDescription]=useState('');
 const [place,setPlace]=useState<Location>(),[binding,setBinding]=useState(false);
 const [transfer,setTransfer]=useState<{item?:Transfer;source?:Location}>();
 const [categoryName,setCategoryName]=useState(''),[categoryEdit,setCategoryEdit]=useState(''),[categoryType,setCategoryType]=useState<Kind>('expense'),[budget,setBudget]=useState(''),[imported,setImported]=useState<Data|null>(null),[mode,setMode]=useState('merge');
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
   setData(normalized);setError('');
   if (transfer) setNotice('บันทึกการเปลี่ยนแปลงการโอนแล้ว');
   else if (!modal) setNotice('บันทึกการเปลี่ยนแปลงแล้ว');
   return true;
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
 function defaultCategory(k:Kind,p?:Location){
  const wallet=data.wallets.find(w=>w.id===p?.walletId);
  return data.categories.find(c=>c.id===wallet?.categoryId&&c.type===k)?.id
    || data.categories.find(c=>c.type===k)?.id || '';
 }
 function openEntry(e:Entry|null=null,bind=false){
  setNotice('');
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
 const [menu,setMenu]=useState(false);
 const [initialFilters,setInitialFilters]=useState(noFilters);
 const [openAfterAccount,setOpenAfterAccount]=useState(false);
 const activeAccount=data.accounts.some(a=>!a.archived);
 const firstAccount=ready&&!demo&&!data.accounts.length&&!data.entries.length;
 const navItems = [
   {label:'ภาพรวม',Icon:LayoutDashboard},
   {label:'รายการทั้งหมด',Icon:ReceiptText},
   {label:accountsPage,Icon:Wallet},
   {label:'งบประมาณ',Icon:ChartPie},
   {label:budgetReportPage,Icon:ChartNoAxesCombined},
   {label:plannerPage,Icon:Calculator},
 ];
 const isHome=page==='ภาพรวม';
 const isHistory=page==='รายการทั้งหมด';
 const isBudget=page==='งบประมาณ';
 const showMonth=isHome||isHistory||isBudget;
 function navigate(target:string){
   setMenu(false);
   setPage(target);
   window.scrollTo({top:0});
 }
 function history(type='',category=''){
   setInitialFilters({...noFilters,type,category});
   navigate('รายการทั้งหมด');
 }
 function addAccount(after=false){
   setError('');
   setOpenAfterAccount(after);
   setModal('account');
 }
 function addEntry(item?:Entry){
   if (!item && !activeAccount) addAccount(true);
   else openEntry(item);
 }
 function showBackup(){setError('');setMenu(false);setModal('backup')}
 const demoButton=<button className="demo-toggle" disabled={busy} onClick={toggleDemo}>
   {demo?<LogOut size={18}/>:<PanelTopOpen size={18}/>}{demo?'ออกจาก Demo':'ลองโหมด Demo'}
 </button>;
 const brand=<button className="brand" onClick={()=>navigate('ภาพรวม')} aria-label="CoinKeeper ภาพรวม">
   <svg width="37" height="37" viewBox="0 0 40 40" aria-hidden="true">
     <path fill="#3e63ef" d="M36.5 10.5a19 19 0 1 0 0 19l-7.8-4.6a10 10 0 1 1 0-9.8Z"/>
     <path fill="#16bfa2" d="M14.5 20a5.5 5.5 0 0 1 5.5-5.5h.3L30 20l-9.7 5.5H20a5.5 5.5 0 0 1-5.5-5.5Z"/>
   </svg>CoinKeeper
 </button>;
 const links=navItems.map(({label,Icon},i)=><Fragment key={label}>
    {i===4&&<span className="nav-caption">เครื่องมือ</span>}
    <button aria-current={page===label?'page':undefined}
      onClick={()=>label==='รายการทั้งหมด'?history():navigate(label)}><Icon size={20}/>{label}</button>
 </Fragment>);
 const budgetCard=<BudgetCard data={data} month={month} actual={sum.expense} edit={()=>openBudget(month)}
    report={()=>navigate(budgetReportPage)} disabled={!ready||busy}/>;
 const title=modal==='entry'?(binding?'ผูกรายการเดิมเข้าบัญชี':edit?'แก้ไขรายการ':'เพิ่มรายการใหม่'):
   modal==='account'?'เพิ่มบัญชี':modal==='categories'?'จัดการหมวดหมู่':modal==='budget'?'งบประมาณ · '+monthLabel:
   modal==='cloud'?'บัญชีคลาวด์':'สำรองและกู้คืนข้อมูล';
 const side=<>
   <div className="brand-row">{brand}<button className="icon mobile" aria-label="ปิดเมนู" onClick={()=>setMenu(false)}><X/></button></div>
   <nav aria-label="เมนูหลัก">
     <span className="nav-caption">เมนูหลัก</span>{links}
     <button onClick={()=>{setMenu(false);setModal('categories');setError('')}}><Tags size={20}/>จัดการหมวดหมู่</button>
   </nav>
   <div className="sidebar-bottom">
     <button onClick={showBackup}><DatabaseBackup size={19}/>สำรองข้อมูล</button>
     <button aria-pressed={dark} onClick={()=>setDark(!dark)}>{dark?<Sun size={19}/>:<Moon size={19}/>}โหมดมืด<span className="toggle"/></button>
     {!demo&&demoButton}
     <div className="profile">
       <span className="profile-icon">{cloud?<Cloud size={20}/>:<MonitorSmartphone size={20}/>}</span>
       <div><b>{demo?'ข้อมูลตัวอย่าง':cloud?'บัญชีคลาวด์':'บัญชีในอุปกรณ์'}</b>
         {!demo&&auth.available?<button disabled={busy||auth.pending} onClick={()=>{setMenu(false);if(cloud)setModal('cloud');else void auth.login()}}>
           {cloud?'จัดการบัญชี':'เข้าสู่ระบบด้วย Google'}</button>:
           <small>{demo?'บันทึกชั่วคราว':'เก็บในเบราว์เซอร์นี้'}</small>}
       </div>
     </div>
   </div>
 </>;
 return <div className="app">
   <aside className="sidebar">{side}</aside>
   {menu&&<Dialog title="เมนู" close={()=>setMenu(false)} error=""><div className="drawer">{side}</div></Dialog>}
   <div className="mobile mobile-brand">{brand}
     <button className="icon" aria-label="เปิดเมนู" onClick={()=>setMenu(true)}><Menu/></button>
   </div>
   <nav className="mobile bottom-nav" aria-label="เมนูลัด">
     <button aria-current={isHome?'page':undefined} onClick={()=>navigate('ภาพรวม')}><LayoutDashboard/>ภาพรวม</button>
     <button aria-current={isHistory?'page':undefined} onClick={()=>history()}><ReceiptText/>รายการ</button>
     <button className="quick-add" disabled={!ready||busy} onClick={()=>addEntry()}><Plus/>เพิ่มรายการ</button>
     <button aria-current={page===accountsPage?'page':undefined} onClick={()=>navigate(accountsPage)}><Wallet/>บัญชี</button>
     <button aria-current={isBudget?'page':undefined} onClick={()=>navigate('งบประมาณ')}><ChartPie/>งบประมาณ</button>
   </nav>
   <main><div className="content">
     {!demo&&auth.error&&<div role="alert" className="error">{auth.error}</div>}
     {conflict&&<div role="alert" className="error">ข้อมูลเปลี่ยนแล้ว เปิดบัญชีคลาวด์และกดโหลดข้อมูลล่าสุดก่อนบันทึก</div>}
     {demo&&<div className="demo-banner" role="status"><span><strong>โหมด Demo</strong><span className="separator"> · </span>ข้อมูลตัวอย่างจะถูกล้างเมื่อออกหรือรีเฟรช</span>{demoButton}</div>}
     <div className="page-heading">
       <h1>{isHome?'ภาพรวมการเงิน':page}</h1>
       {showMonth&&<MonthPicker month={month} setMonth={setMonth}/>}
       <div className="account-actions">
         {page!==accountsPage&&activeAccount&&<button className="secondary transfer-button" disabled={!ready||busy} onClick={()=>openTransfer()}><ArrowRightLeft size={17}/>โอนเงิน</button>}
         <button className="primary add-button" disabled={!ready||busy} onClick={()=>addEntry()}><Plus size={19}/>เพิ่มรายการ</button>
       </div>
     </div>
     {error&&!modal&&!transfer&&<div role="alert" className="error">{error}</div>}
     {!ready&&!error&&<p role="status">กำลังเปิดฐานข้อมูล…</p>}
     {ready&&<>
       {page===budgetReportPage&&<BudgetReport data={data} busy={busy} save={save} initialMonth={month} onSetBudget={openBudget}/>}
       {page===plannerPage&&<Planner data={data} ready={ready} openAccounts={()=>navigate(accountsPage)}/>}
       {page===accountsPage&&<AccountsPage data={data} save={save} ready={ready} busy={busy} defaultDate={demo ? demoDate : undefined}
         openEntry={openEntry} openTransfer={openTransfer}/>}
       {showMonth&&<>
         <Summary data={data} entries={monthly} accounts={()=>navigate(accountsPage)} history={history}/>
         {isHome&&<div className="dashboard">
           {firstAccount?<FirstAccount start={()=>addAccount()} demo={toggleDemo}/>:<>
             <CashFlow data={data} month={month}/>
             <Expenses data={data} entries={monthly} filter={id=>history('expense',id)}/>
           </>}
           <Transactions compact initialFilters={noFilters} data={data} entries={monthly} openEntry={addEntry} busy={busy}
             remove={deleteEntry} viewAll={()=>history()}/>
           {budgetCard}
         </div>}
         {isBudget&&<div className="budget-layout">{budgetCard}<Expenses data={data} entries={monthly} filter={id=>history('expense',id)}/></div>}
         {isHistory&&<Transactions key={initialFilters.type+initialFilters.category} initialFilters={initialFilters}
           data={data} entries={monthly} openEntry={addEntry} busy={busy} remove={deleteEntry} viewAll={()=>history()}
           download={items=>download(csv(data,items,[]),`CoinKeeper-${month}.csv`,'text/csv;charset=utf-8')}/>}
       </>}
     </>}
     <footer><ShieldCheck size={16}/> {demo ? 'ใช้ข้อมูลตัวอย่างชั่วคราว' : cloud ? 'ข้อมูลซิงก์กับบัญชี CoinKeeper ของคุณ' : 'ข้อมูลอยู่ในเบราว์เซอร์นี้เท่านั้น การล้างข้อมูลเว็บไซต์อาจทำให้ข้อมูลหาย'}
       <button onClick={showBackup}>นำเข้า / ส่งออก</button>
     </footer>
   </div></main>
   {transfer&&<TransferForm data={data} item={transfer.item} source={transfer.source} defaultDate={demo ? demoDate : undefined} close={closeTransfer} save={save} busy={busy} error={error} setError={setError}/>}
   {notice&&!modal&&<div className="toast" role="status"><Check size={18}/>{notice}</div>}
   {modal&&<Dialog key={modal} title={title} busy={busy} error={error} close={()=>{setModal(null);setError('')}}>
   {modal==='account'&&<>
     {openAfterAccount&&<p className="help">เพิ่มบัญชีเพื่อใช้บันทึกรายการแรกของคุณ</p>}
     <AccountForm currentBalance={0} busy={busy} commit={async account=>{
       if(await save({...data,accounts:[...data.accounts,account]})){
         if(openAfterAccount){openEntry();setPlace({accountId:account.id})}
         else setModal(null);
         setNotice('เพิ่มบัญชีแล้ว');
       }
     }}/>
   </>}
   {modal==='entry'&&<form className="entry-form" onSubmit={submit}>
     {!binding&&<>
       <div className="segmented">
         <button type="button" aria-pressed={kind==='expense'} className={kind==='expense'?'selected red':''} onClick={()=>changeKind('expense')}><ArrowUpRight size={18}/>รายจ่าย</button>
         <button type="button" aria-pressed={kind==='income'} className={kind==='income'?'selected green':''} onClick={()=>changeKind('income')}><ArrowDownLeft size={18}/>รายรับ</button>
       </div>
       <label className={'field entry-amount '+kind}>จำนวนเงิน (บาท)
         <input data-focus required inputMode="decimal" placeholder="0.00" value={amount} onChange={e=>setAmount(e.target.value)}/>
       </label>
       <label className="field">รายการ <span className="muted">(ไม่บังคับ)</span>
         <input maxLength={160} value={description} onChange={e=>setDescription(e.target.value)} placeholder="เช่น ข้าวกลางวัน"/>
       </label>
       <div className="field-pair">
         <label className="field">หมวดหมู่<select required value={cat} onChange={e=>setCat(e.target.value)}>
           <option value="">เลือกหมวดหมู่</option>{data.categories.filter(c=>c.type===kind).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
         </select></label>
         <label className="field">วันที่<input required type="date" min="1900-01-01" max="9999-12-31" value={date} onChange={e=>setDate(e.target.value)}/>
           {validDate(date)&&<small className="muted">{dateLabel(date)}</small>}
         </label>
       </div>
     </>}
     {!activeAccount&&!edit?.accountId&&<p className="help">เพิ่มบัญชีก่อนบันทึกรายการใหม่ <button type="button" className="text-button" onClick={()=>{setModal(null);navigate(accountsPage)}}>ไปที่บัญชีและกระเป๋า</button></p>}
     {binding&&edit&&<p className="help">{dateLabel(edit.date)} · {data.categories.find(c=>c.id===edit.categoryId)?.name} · {money(edit.amount)}{edit.description&&' · '+edit.description}{edit.note&&' · '+edit.note}</p>}
     {(binding||!edit||edit.accountId)&&<div className="field-pair">
       <LocationFields data={data} value={place} onChange={changeLocation} required={binding||!edit||!!edit.accountId} allowed={edit?.accountId?{accountId:edit.accountId,walletId:edit.walletId}:undefined}/>
     </div>}
     {!binding&&<label className="field">บันทึกเพิ่มเติม <span className="muted">(ไม่บังคับ)</span>
       <textarea maxLength={1000} rows={2} value={note} onChange={e=>setNote(e.target.value)} placeholder="รายละเอียดที่อยากจดไว้…"/>
     </label>}
 {!binding&&edit&&!edit.accountId&&!place&&<p className="help">รายการเดิมยังอยู่ในรายงาน หากต้องการผูกบัญชี ให้เลือกจากหน้า “บัญชีและกระเป๋า” เพื่อดูผลต่อยอดก่อนยืนยัน</p>}
 {binding&&place&&bindingBalances&&<div className="import-preview"><p>ยอดบัญชี {money(bindingBalances.accounts.get(place.accountId)??0)} → {money((bindingBalances.accounts.get(place.accountId)??0)+bindingDelta)}</p>{data.accounts.find(a=>a.id===place.accountId)?.wallets&&<p>{locationLabel(data,place)} {money(bindingBalances.at(place))} → {money(bindingBalances.at(place)+bindingDelta)}</p>}<p className="help">ตรวจว่ายอดตั้งต้นยังไม่รวมรายการนี้ก่อนยืนยัน ยอดในรายงานรายเดือนจะเท่าเดิม</p></div>}
 <button className="primary full" disabled={busy}>{busy?'กำลังบันทึก…':binding?'ยืนยันผูกบัญชี':'บันทึกรายการ'}</button>{edit&&!binding&&<button type="button" className="text-button danger full" disabled={busy} onClick={()=>deleteEntry(edit)}>ลบรายการ</button>}</form>}
 {modal==='cloud'&&<><p className="help">{auth.user?.email || 'เข้าสู่ระบบด้วย Google แล้ว'}</p><div className="account-actions"><button className="secondary" disabled={busy} onClick={refreshCloud}>โหลดข้อมูลล่าสุด</button><button className="secondary" disabled={busy||auth.pending} onClick={auth.logout}>ออกจากระบบ</button></div><DiscordLink /></>}
 {modal==='budget'&&<form onSubmit={saveBudget}><p className="help">งบประมาณคือเพดานรายจ่ายรวมของเดือนที่เลือก ส่วนกระเป๋าคือเงินจริงที่จัดสรรไว้</p><label className="field">งบประมาณ (บาท)<input autoFocus required inputMode="decimal" value={budget} onChange={e=>setBudget(e.target.value)} placeholder="เช่น 15000.00"/></label><button className="primary full" disabled={busy}>บันทึกงบประมาณ</button>{limit!==undefined&&<button type="button" className="text-button danger full" disabled={busy} onClick={async()=>{if(confirm('ลบงบรวมและการแบ่งงบให้บัญชีของเดือนนี้ใช่ไหม?')){const b={...data.budgets};delete b[month];const accountBudgets={...data.accountBudgets};delete accountBudgets[month];if(await save({...data,budgets:b,accountBudgets})){setModal(null);setNotice('ลบงบประมาณแล้ว')}}}}>ลบงบประมาณเดือนนี้</button>}</form>}
 {modal==='categories'&&<><h3>หมวดหมู่รายรับและรายจ่าย</h3><form onSubmit={async e=>{e.preventDefault();const name=categoryName.trim();if(!name)return setError('กรุณาระบุชื่อหมวดหมู่');if(data.categories.some(c=>c.id!==categoryEdit&&c.name===name&&c.type===categoryType))return setError('มีหมวดหมู่นี้แล้ว');const c={id:categoryEdit||crypto.randomUUID(),name,type:categoryType};if(await save({...data,categories:categoryEdit?data.categories.map(x=>x.id===categoryEdit?c:x):[...data.categories,c]})){setCategoryName('');setCategoryEdit('');setError('');setNotice('บันทึกหมวดหมู่แล้ว')}}}><label className="field">ชื่อหมวดหมู่<input id="category-name" required maxLength={60} value={categoryName} onChange={e=>setCategoryName(e.target.value)} placeholder="เช่น สุขภาพ"/></label><label className="field">ประเภท<select disabled={!!categoryEdit} value={categoryType} onChange={e=>setCategoryType(e.target.value as Kind)}><option value="expense">รายจ่าย</option><option value="income">รายรับ</option></select></label><button className="primary full" disabled={busy}>{categoryEdit?'บันทึกการแก้ไข':'เพิ่มหมวดหมู่'}</button>{categoryEdit&&<button type="button" className="text-button" onClick={()=>{setCategoryEdit('');setCategoryName('')}}>ยกเลิกแก้ไข</button>}</form><div className="category-list">{data.categories.map(c=><div key={c.id}><CategoryIcon name={c.name} income={c.type==='income'}/><span>{c.name}<small className="muted">{c.type==='income'?'รายรับ':'รายจ่าย'}</small></span><button className="icon" aria-label={'แก้ไขหมวดหมู่ '+c.name} onClick={()=>{setCategoryEdit(c.id);setCategoryName(c.name);setCategoryType(c.type);document.getElementById('category-name')?.focus()}}><Pencil size={16}/></button><button className="icon" aria-label={'ลบหมวดหมู่ '+c.name} disabled={busy} onClick={async()=>{if(data.wallets.some(w=>w.categoryId===c.id))return setError('กรุณาเปลี่ยนหมวดหมู่เริ่มต้นของกระเป๋าที่ใช้อยู่ก่อน');if(data.entries.some(e=>e.categoryId===c.id))return setError('หมวดหมู่นี้มีรายการอยู่ กรุณาย้ายหรือลบรายการก่อน');if(confirm(`ลบหมวดหมู่ “${c.name}” ใช่ไหม?`)&&await save({...data,categories:data.categories.filter(x=>x.id!==c.id)})){setNotice('ลบหมวดหมู่แล้ว');if(categoryEdit===c.id){setCategoryEdit('');setCategoryName('')}}}}><Trash2 size={16}/></button></div>)}</div></>}
 {modal==='backup'&&<><div className="backup-info"><ShieldCheck size={23}/><p>{demo ? 'ไฟล์ส่งออกและการกู้คืนในโหมดนี้ใช้ข้อมูล Demo' : cloud ? 'ใช้ไฟล์สำรอง JSON จากเว็บเดิมเพื่อเพิ่มข้อมูลเข้าบัญชีคลาวด์' : 'ข้อมูลอยู่ในเบราว์เซอร์ของอุปกรณ์นี้เท่านั้น ควรดาวน์โหลดไฟล์สำรองเก็บไว้ก่อนล้างข้อมูลหรือเปลี่ยนอุปกรณ์'}</p></div><button className="secondary full" onClick={()=>download(JSON.stringify(data,null,2),`CoinKeeper-backup-${today()}.json`,'application/json')}><Download size={18}/> สำรองข้อมูลทั้งหมดเป็น JSON</button><button className="secondary full spaced" onClick={()=>download(csv(data),`CoinKeeper-all-${today()}.csv`,'text/csv;charset=utf-8')}><Download size={18}/> ส่งออกทุกรายการเป็น CSV</button><hr/><h3>กู้คืนจากไฟล์สำรอง</h3><p className="help">รองรับ JSON จาก CoinKeeper ขนาดไม่เกิน 10 MB</p><input type="file" accept=".json,application/json" aria-label="เลือกไฟล์สำรอง JSON" onChange={async e=>{setImported(null);setError('');const file=e.target.files?.[0];if(!file)return;try{if(file.size>10*1024*1024)throw Error('ไฟล์ต้องมีขนาดไม่เกิน 10 MB');setImported(validate(JSON.parse(await file.text())))}catch(e){setError((e as Error).message)}}}/>{imported&&<div className="import-preview"><strong>ตรวจสอบไฟล์ผ่านแล้ว</strong><p>{imported.accounts.length} บัญชี · {imported.wallets.length} กระเป๋า · {imported.transfers.length} การโอน · {imported.entries.length} รายรับ/รายจ่าย · {imported.categories.length} หมวดหมู่ · {Object.keys(imported.budgets).length} งบประมาณ</p><label className="radio"><input type="radio" checked={mode==='merge'} onChange={()=>setMode('merge')}/> เพิ่มรวมกับข้อมูลเดิม (เก็บข้อมูลปัจจุบันเมื่อรหัสตรงกัน)</label><label className="radio"><input type="radio" checked={mode==='replace'} onChange={()=>setMode('replace')}/> แทนที่ข้อมูลเดิมทั้งหมด</label><p className="help">เมื่อเพิ่มรวม งบเดือนที่มีอยู่แล้วจะใช้ค่าเดิม</p><button className="primary full" disabled={busy} onClick={async()=>{if(mode==='replace'&&!confirm('แทนที่ข้อมูลเดิมทั้งหมดด้วยไฟล์นี้ใช่ไหม? ควรสำรองข้อมูลเดิมก่อน'))return;try{if(await save(mode==='replace'?imported:mergeData(data,imported))){setImported(null);setModal(null);setNotice('กู้คืนข้อมูลสำเร็จ')}}catch(e){setError((e as Error).message)}}}><Upload size={17}/> ยืนยันกู้คืนข้อมูล</button></div>}</>}
   {notice&&<div className="toast" role="status"><Check size={18}/>{notice}</div>}
   </Dialog>}
 </div>
}
