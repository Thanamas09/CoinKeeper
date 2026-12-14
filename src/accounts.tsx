import {useState, type FormEvent, type ReactNode} from 'react';
import {ArrowRightLeft, ChevronDown, Landmark, Plus, Trash2, X} from 'lucide-react';
import {allocateFunds, allocationGroups, balances, cents, dateLabel, decimal, legacyLabel, locationLabel, money, removeAccount, removeWallet, sameLocation, setAccountBalance, today, unallocated, defaultWalletKind, walletKinds,
  type Account, type Data, type Entry, type Location, type Pocket, type Transfer, type WalletKind} from './data';
import {AllocationPurposeManager, walletIcons} from './wallet-kinds';

export function LocationFields({data,value,onChange,label='บัญชี',allowed,required=true}:{data:Data;value?:Location;
  onChange:(value?:Location)=>void;label?:string;allowed?:Location;required?:boolean}) {
  const account = data.accounts.find(a => a.id === value?.accountId);
  const accountChoices = data.accounts.filter(a => !a.archived || a.id === allowed?.accountId);
  const walletChoices = data.wallets.filter(w => w.accountId === account?.id && (!w.archived || w.id === allowed?.walletId));
  return <>
    <label className="field">{label}<select required={required} value={account?.id ?? ''} onChange={e => onChange(e.target.value
      ? {accountId:e.target.value} : undefined)}>
      <option value="">เลือกบัญชี</option>
      {accountChoices.map(a => <option key={a.id} value={a.id}>{a.name}{a.archived ? ' (เก็บถาวร)' : ''}</option>)}
    </select></label>
    {account && walletChoices.length > 0 && <label className="field">กระเป๋า {label === 'บัญชี' ? '' : label.replace('บัญชี','')}
      <select value={value?.walletId ?? ''} onChange={e => onChange({accountId:account.id,walletId:e.target.value || undefined})}>
        <option value="">{unallocated}</option>
        {walletChoices.map(w => <option key={w.id} value={w.id}>{w.name}{w.archived ? ' (เก็บถาวร)' : ''}</option>)}
      </select>
    </label>}
  </>;
}

function Dialog({title,close,error,children}:{title:string;close:()=>void;error:string;children:ReactNode}) {
  return <div className="modal-backdrop" onClick={e => {if (e.target === e.currentTarget) close()}}>
    <section className="modal" role="dialog" aria-modal="true" aria-label={title}>
      <div className="panel-heading"><h2>{title}</h2><button className="icon" onClick={close} aria-label="ปิดหน้าต่าง"><X size={20}/></button></div>
      {error && <p className="error" role="alert">{error}</p>}
      {children}
    </section>
  </div>;
}

type Save = (next:Data,onError?:(message:string)=>void)=>Promise<boolean>;

export function TransferForm({data,item,source,defaultDate,close,save,busy,error,setError}:{data:Data;item?:Transfer;source?:Location;defaultDate?:string;
  close:()=>void;save:Save;busy:boolean;error:string;setError:(s:string)=>void}) {
  const [from,setFrom] = useState(item?.from ?? source);
  const [to,setTo] = useState(item?.to);
  const [amount,setAmount] = useState(item ? decimal(item.amount) : '');
  const [date,setDate] = useState(item?.date ?? defaultDate ?? today());
  const [note,setNote] = useState(item?.note ?? '');
  const available = balances(data);
  const sourceBalance = from ? available.at(from) + (item && sameLocation(item.from,from) ? item.amount : 0)
    - (item && sameLocation(item.to,from) ? item.amount : 0) : 0;
  async function submit(event:FormEvent) {
    event.preventDefault();
    setError('');
    try {
      if (!from || !to) throw Error('กรุณาเลือกต้นทางและปลายทาง');
      if (sameLocation(from,to)) throw Error('กรุณาเลือกต้นทางและปลายทางคนละที่');
      const value:Transfer = {id:item?.id ?? crypto.randomUUID(),amount:cents(amount),date,note:note.trim(),from,to};
      if (await save({...data,transfers:item ? data.transfers.map(t => t.id === item.id ? value : t) : [...data.transfers,value]})) close();
    } catch (e) { setError((e as Error).message) }
  }
  return <Dialog title={item ? 'แก้ไขการโอน' : 'โอนเงิน / ย้ายกระเป๋า'} close={close} error={error}>
    <form onSubmit={submit}>
      <p className="help">เลือกกระเป๋าคนละใบในบัญชีเดียวกันเพื่อจัดสรรเงิน การโอนและจัดสรรเงินแสดงในประวัติบัญชี</p>
      <LocationFields data={data} value={from} onChange={setFrom} label="บัญชีต้นทาง" allowed={item?.from}/>
      {from && <p className="help">ยอดที่ใช้ได้จากต้นทาง {money(sourceBalance)}</p>}
      <LocationFields data={data} value={to} onChange={setTo} label="บัญชีปลายทาง" allowed={item?.to}/>
      <label className="field">จำนวนเงิน (บาท)<input required inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)}/></label>
      <label className="field">วันที่<input required type="date" min="1900-01-01" max="9999-12-31" value={date} onChange={e => setDate(e.target.value)}/></label>
      <label className="field">บันทึก<textarea maxLength={1000} value={note} onChange={e => setNote(e.target.value)}/></label>
      <button className="primary full" disabled={busy}>บันทึกการโอน</button>
      {item && <button type="button" className="text-button danger full" disabled={busy} onClick={async () => {
        if (confirm(`ลบการโอน ${money(item.amount)} วันที่ ${dateLabel(item.date)} ใช่ไหม?`)
          && await save({...data,transfers:data.transfers.filter(t => t.id !== item.id)})) close();
      }}>ลบการโอน</button>}
    </form>
  </Dialog>;
}

function AccountForm({item,currentBalance,commit,busy}:{item?:Account;currentBalance:number;commit:(a:Account,target?:number)=>Promise<void>;busy:boolean}) {
  const [name,setName] = useState(item?.name ?? '');
  const [color,setColor] = useState(item?.color ?? '#207d67');
  const [reset,setReset] = useState(false);
  const [target,setTarget] = useState(decimal(currentBalance));
  const [opening,setOpening] = useState(decimal(item?.opening ?? 0));
  const [error,setError] = useState('');
  return <form onSubmit={async e => {
    e.preventDefault();
    try {
      setError('');
      if (!name.trim()) throw Error('กรุณาระบุชื่อบัญชี');
      await commit({...item,id:item?.id ?? crypto.randomUUID(),name:name.trim(),color,opening:reset && item ? item.opening : cents(opening,true),wallets:item?.wallets ?? false},reset && item ? cents(target,true) : undefined);
    } catch (e) {setError((e as Error).message)}
  }}>
    {error && <p className="error" role="alert">{error}</p>}
    <label className="field">ชื่อบัญชี<input autoFocus required maxLength={60} value={name} onChange={e => setName(e.target.value)}/></label>
    <label className="field">สีบัญชี<input type="color" value={color} onChange={e => setColor(e.target.value)}/></label>
    {item && <label className="radio"><input type="checkbox" checked={reset} onChange={e => setReset(e.target.checked)}/> ตั้งยอดบัญชีใหม่จากยอดเงินจริงตอนนี้</label>}
    {reset ? <>
      <label className="field">ยอดคงเหลือใหม่ทั้งบัญชี (บาท)<input required inputMode="decimal" value={target} onChange={e => setTarget(e.target.value)}/></label>
      <p className="help">ยอดปัจจุบัน {money(currentBalance)} หากยอดใหม่ต่ำกว่าเงินที่จัดสรรไว้ ระบบจะคืนเงินจากกระเป๋าเท่าที่จำเป็น โดยเก็บประวัติรายรับรายจ่ายไว้</p>
    </> : <>
    <label className="field">ยอดตั้งต้น (บาท)<input required inputMode="decimal" value={opening} onChange={e => setOpening(e.target.value)}/></label>
    <p className="help">ถ้าจะผูกรายการย้อนหลัง ให้ใช้ยอดก่อนรายการแรกที่จะผูก หากเริ่มจากยอดเงินจริงวันนี้ ให้ผูกเฉพาะรายการที่ยังไม่ได้สะท้อนในยอดนั้น เพื่อเลี่ยงการนับซ้ำ</p>
    </>}
    <button className="primary full" disabled={busy}>บันทึกบัญชี</button>
  </form>;
}

function WalletForm({data,item,commit,busy}:{data:Data;item:Pocket;commit:(w:Pocket)=>void;busy:boolean}) {
  const [categoryId,setCategory] = useState(item.categoryId ?? '');
  return <form onSubmit={e => {
    e.preventDefault();
    commit({...item,categoryId:categoryId || undefined});
  }}>
    <label className="field">หมวดหมู่เริ่มต้น<select autoFocus value={categoryId} onChange={e => setCategory(e.target.value)}>
      <option value="">เลือกเองตอนบันทึกรายการ</option>
      {data.categories.map(c => <option key={c.id} value={c.id}>{c.name} ({c.type === 'expense' ? 'รายจ่าย' : 'รายรับ'})</option>)}
    </select></label>
    <button className="primary full" disabled={busy}>บันทึกการตั้งค่า</button>
  </form>;
}

function AllocationForm({accounts,kinds,available,startAccount,startPurpose,busy,commit}:{
  accounts:Account[]; kinds:WalletKind[]; available:Map<string,number>; startAccount?:string; startPurpose?:string;
  busy:boolean; commit:(accountId:string,purposeId:string,amount:string)=>void;
}) {
  const [accountId,setAccount] = useState(startAccount ?? (accounts.length === 1 ? accounts[0].id : ''));
  const [purposeId,setPurpose] = useState(startPurpose ?? defaultWalletKind);
  const [amount,setAmount] = useState('');
  return <form onSubmit={e => {e.preventDefault();commit(accountId,purposeId,amount)}}>
    <label className="field">บัญชี<select required autoFocus={!accountId} value={accountId} onChange={e => setAccount(e.target.value)}>
      <option value="">เลือกบัญชี</option>
      {accounts.map(account => <option key={account.id} value={account.id}>{account.name}</option>)}
    </select></label>
    {accountId && <p className="help">{unallocated} {money(available.get(accountId) ?? 0)}</p>}
    <label className="field">จัดสรรเข้ากระเป๋า<select required value={purposeId} onChange={e => setPurpose(e.target.value)}>
      {kinds.map(purpose => <option key={purpose.id} value={purpose.id}>{purpose.name}</option>)}
    </select></label>
    <label className="field">จำนวนเงิน (บาท)<input required autoFocus={!!startAccount || accounts.length === 1} inputMode="decimal" placeholder="0.00" value={amount} onChange={e => setAmount(e.target.value)}/></label>
    <button className="primary full" disabled={busy}>บันทึกการจัดสรร</button>
  </form>;
}

type Editor = {type:'account';item?:Account} | {type:'wallet';item:Pocket}
  | {type:'allocation';accountId?:string;purposeId?:string} | {type:'purposes'};

export function AccountsPage({data,save,ready,busy,defaultDate,openEntry,openTransfer}:{data:Data;save:Save;ready:boolean;busy:boolean;defaultDate?:string;
  openEntry:(e:Entry)=>void;openTransfer:(t?:Transfer,source?:Location)=>void}) {
  const [selected,setSelected] = useState('');
  const [selectedPurpose,setSelectedPurpose] = useState('');
  const [editor,setEditor] = useState<Editor>();
  const [formError,setFormError] = useState('');
  const account = data.accounts.find(a => a.id === selected);
  const current = balances(data);
  const activeAccounts = data.accounts.filter(a => !a.archived);
  const groups = allocationGroups(data,current);
  const group = groups.find(item => item.purpose.id === selectedPurpose);
  const unallocatedTotal = [...current.available.values()].reduce((sum,amount) => sum + amount,0);
  const kinds = walletKinds(data);
  const kindsById = new Map(kinds.map(kind => [kind.id,kind]));
  const getKind = (id = defaultWalletKind) => kindsById.get(id) ?? kinds[0];
  const wallets = data.wallets.filter(w => w.accountId === selected);
  const entries = data.entries.filter(e => e.accountId === selected);
  const transfers = data.transfers.filter(t => t.from.accountId === selected || t.to.accountId === selected);
  const legacy = data.entries.filter(e => !e.accountId).sort((a,b) => b.date.localeCompare(a.date));
  const history = [
    ...entries.map(item => ({item, label:locationLabel(data,{accountId:selected,walletId:item.walletId}),
      value:money(item.type === 'expense' ? -item.amount : item.amount), edit:() => openEntry(item)})),
    ...transfers.map(item => ({item, label:`${locationLabel(data,item.from)} → ${locationLabel(data,item.to)}`,
      value:item.from.accountId === item.to.accountId ? money(item.amount) : money(item.from.accountId === selected ? -item.amount : item.amount),
      edit:() => openTransfer(item)})),
  ].sort((a,b) => b.item.date.localeCompare(a.item.date));
  function show(value:Editor) {setFormError('');setEditor(value)}
  async function commit(next:Data) {
    if (busy) return false;
    setFormError('');
    try {
      if (await save(next,setFormError)) {
        setEditor(undefined);
        return true;
      }
    } catch (e) {setFormError((e as Error).message)}
    return false;
  }
  async function allocate(accountId:string,purposeId:string,amount:string) {
    try {
      if (await commit(allocateFunds(data,accountId,purposeId,cents(amount),defaultDate))) setSelectedPurpose(purposeId);
    } catch (e) {setFormError((e as Error).message)}
  }
  function accountActions(a:Account) {
    return <>
      <button className="secondary" onClick={() => show({type:'account',item:a})}>แก้ไขบัญชี</button>
      <button className="secondary" disabled={busy} onClick={() => save({...data,accounts:data.accounts.map(x => x.id === a.id ? {...x,archived:!x.archived} : x)})}>{a.archived ? 'เปิดใช้งานอีกครั้ง' : 'เก็บถาวร'}</button>
      <button className="text-button danger" disabled={busy} onClick={async () => {
        const details = [
          `ยอด ${money(current.accounts.get(a.id) ?? 0)} จะถูกนำออกจากบัญชีที่ติดตาม`,
          wallets.length ? `เงินที่จัดสรรไว้ในบัญชีนี้ ${wallets.length} กระเป๋าจะถูกลบด้วย` : '',
          entries.length ? `รายรับและรายจ่าย ${entries.length} รายการจะยังอยู่ในรายงาน แต่จะถูกยกเลิกการผูกบัญชี` : '',
          transfers.length ? `ประวัติโอนและย้ายเงิน ${transfers.length} รายการจะถูกลบ ซึ่งอาจเปลี่ยนยอดบัญชีอื่น` : '',
          Object.values(data.accountBudgets ?? {}).some(allocations => Object.hasOwn(allocations,a.id))
            ? 'งบที่แบ่งให้บัญชีนี้จะกลับไปเป็นงบที่ยังไม่ได้แบ่ง' : '',
        ].filter(Boolean);
        if (confirm([`ลบบัญชี “${a.name}” ใช่ไหม?`, ...details].join('\n'))
          && await save(removeAccount(data,a.id))) setSelected(value => value === a.id ? '' : value);
      }}><Trash2 size={15}/> ลบบัญชี</button>
    </>;
  }
  function walletActions(w:Pocket) {
    return <>
      <button className="text-button" disabled={busy || account?.archived || w.archived} onClick={() => openTransfer(undefined,{accountId:w.accountId,walletId:w.id})}>ย้ายเงิน</button>
      <button className="text-button" onClick={() => show({type:'wallet',item:w})}>ตั้งค่าหมวดหมู่</button>
      <button className="text-button" disabled={busy} onClick={() => save({...data,wallets:data.wallets.map(x => x.id === w.id ? {...x,archived:!x.archived} : x)})}>{w.archived ? 'เปิดใช้งาน' : 'เก็บถาวร'}</button>
      <button className="text-button danger" disabled={busy} onClick={() => {
        if (confirm(`ลบกระเป๋า “${w.name}” ใช่ไหม?\nยอด ${money(current.wallets.get(w.id) ?? 0)} และรายการจะย้ายไปที่${unallocated} การย้ายเงินที่กลายเป็นต้นทางและปลายทางเดียวกันจะถูกลบ`)) {
          void save(removeWallet(data,w.id));
        }
      }}><Trash2 size={15}/> ลบกระเป๋า</button>
    </>;
  }
  return <div className="account-page">
    <section className="panel account-total">
      <div><span className="muted">ยอดเงินจริงรวมทุกบัญชี</span><strong>{money(current.total)}</strong><p className="help">{unallocated} <b>{money(unallocatedTotal)}</b></p></div>
      <div className="account-actions">
        <button className="primary" disabled={!ready || busy} onClick={() => show({type:'account'})}><Plus size={17}/> เพิ่มบัญชี</button>
        <button className="secondary" disabled={busy || !activeAccounts.length} onClick={() => openTransfer()}><ArrowRightLeft size={17}/> โอนเงิน</button>
      </div>
    </section>
    <section className="panel account-detail" aria-labelledby="allocations-heading">
      <div className="account-row">
        <h2 id="allocations-heading">การจัดสรรเงิน</h2>
        <div className="account-actions">
          <button className="secondary" disabled={!ready || busy} onClick={() => show({type:'purposes'})}>จัดการวัตถุประสงค์</button>
          <button className="primary" disabled={busy || !activeAccounts.length} onClick={() => show({type:'allocation'})}><Plus size={17}/> จัดสรรเงิน</button>
        </div>
      </div>
      {!groups.length && <p className="help">{activeAccounts.length ? 'เลือกบัญชีแล้วจัดสรรเงินเข้ากระเป๋าตามวัตถุประสงค์ เช่น ใช้จ่าย หรือ ฉุกเฉิน' : 'เพิ่มบัญชีเพื่อเริ่มจัดสรรเงิน'}</p>}
      {!!groups.length && <div className="wallet-totals">
        {groups.map(({purpose,total}) => {
          const Icon = walletIcons[purpose.icon].icon;
          const expanded = purpose.id === selectedPurpose;
          return <button type="button" className={'wallet-total wallet-tone-' + purpose.icon} key={purpose.id}
            aria-expanded={expanded} aria-controls="allocation-breakdown"
            onClick={() => setSelectedPurpose(expanded ? '' : purpose.id)}>
            <span className="wallet-total-icon"><Icon size={18} aria-hidden="true"/></span>
            <span className="wallet-total-name">{purpose.name}</span>
            <b className="wallet-total-amount">{money(total)}</b>
            <ChevronDown className="wallet-total-chevron" size={17} aria-hidden="true"/>
          </button>;
        })}
      </div>}
      <div id="allocation-breakdown" hidden={!group}>
        {group && <>
          <div className="account-row allocation-breakdown-heading">
            <h3>{group.purpose.name} แยกตามบัญชี</h3>
            <button className="text-button" disabled={busy || !activeAccounts.length}
              onClick={() => show({type:'allocation',purposeId:group.purpose.id})}>จัดสรรเข้ากระเป๋านี้</button>
          </div>
          {data.accounts.filter(a => group.byAccount.has(a.id)).map(a => <div className="ledger-row" key={a.id}>
            <span>{a.name}{a.archived && <small className="muted">เก็บถาวร</small>}</span>
            <b>{money(group.byAccount.get(a.id)!)}</b>
          </div>)}
        </>}
      </div>
    </section>
    {data.accounts.length > 0 && <section className="account-list" aria-labelledby="accounts-heading">
      <h2 id="accounts-heading">บัญชีทั้งหมด</h2>
      <div className="account-grid">{data.accounts.map(a => <button type="button" key={a.id}
        className="panel account-card" aria-pressed={selected === a.id} onClick={() => setSelected(a.id)}>
        <span className="account-icon" style={{background:a.color}}><Landmark size={18} aria-hidden="true"/></span>
        <span><b>{a.name}</b>{a.archived && <small>เก็บถาวร</small>}</span>
        <strong>{money(current.accounts.get(a.id) ?? 0)}</strong>
      </button>)}</div>
    </section>}
    {account && <section className="panel account-detail">
      <div className="account-row"><div><h2>{account.name}</h2><p className="help">ยอดตั้งต้น {money(account.opening)}</p></div><div className="account-actions">{accountActions(account)}</div></div>
      <div className="account-row">
        <h3>การจัดสรรในบัญชี</h3>
        <button className="secondary" disabled={account.archived || busy} onClick={() => show({type:'allocation',accountId:account.id})}>จัดสรรเงิน</button>
      </div>
      <div className="ledger-row"><span>{unallocated}</span><b>{money(current.available.get(account.id) ?? 0)}</b></div>
      {wallets.map(w => {
        const kind = getKind(w.walletKind);
        const Icon = walletIcons[kind.icon].icon;
        const details = [w.name !== kind.name && kind.name, w.categoryId && data.categories.find(c => c.id === w.categoryId)?.name].filter(Boolean);
        return <div className="ledger-row" key={w.id}>
          <span><Icon size={15} className="wallet-row-icon" aria-hidden="true"/>{w.name}{w.archived && ' (เก็บถาวร)'}
            {details.length > 0 && <small className="muted">{details.join(' · ')}</small>}
          </span>
          <b>{money(current.wallets.get(w.id) ?? 0)}</b><div className="account-actions">{walletActions(w)}</div>
        </div>;
      })}
      <h3 className="ledger-title">ประวัติบัญชีทุกเดือน</h3>
      {history.map(({item,label,value,edit}) => <div className="ledger-row" key={('from' in item ? 't' : 'e')+item.id}>
        <span>{label}<small className="muted">{dateLabel(item.date)} · {'from' in item
          ? item.from.accountId === item.to.accountId ? 'ย้ายกระเป๋า' : 'โอนเงิน'
          : data.categories.find(c => c.id === item.categoryId)?.name}{'description' in item && item.description && ' · '+item.description}{item.note && ' · '+item.note}</small></span>
        <b className={'from' in item ? undefined : item.type}>{value}</b><button className="text-button" onClick={edit}>ดู / แก้ไข</button>
      </div>)}
      {!history.length && <p className="help">ยังไม่มีรายการในบัญชีนี้</p>}
    </section>}
    {legacy.length > 0 && <section className="panel account-detail">
      <h2>{legacyLabel}</h2><p className="help">รายการเหล่านี้ยังรวมในรายงานรายเดือน เลือกรายการเพื่อดูผลต่อยอดเงินจริงก่อนผูกบัญชี</p>
      {!activeAccounts.length && <p className="help">เพิ่มบัญชีที่ใช้งานก่อนผูกรายการ</p>}
      {legacy.map(e => <div className="ledger-row" key={e.id}>
        <span>{data.categories.find(c => c.id === e.categoryId)?.name}<small className="muted">{dateLabel(e.date)}{e.description && ' · '+e.description}{e.note && ' · '+e.note}</small></span>
        <b className={e.type}>{money(e.type === 'expense' ? -e.amount : e.amount)}</b>
        <button className="text-button" disabled={!activeAccounts.length} onClick={() => openEntry(e)}>เลือกบัญชี</button>
      </div>)}
    </section>}
    {editor?.type === 'account' && <Dialog title={editor.item ? 'แก้ไขบัญชี' : 'เพิ่มบัญชี'} close={() => setEditor(undefined)} error={formError}>
      <AccountForm item={editor.item} currentBalance={editor.item ? current.accounts.get(editor.item.id) ?? 0 : 0} busy={busy} commit={async (a,target) => {
        const next = target !== undefined ? setAccountBalance(data,a,target)
          : {...data,accounts:editor.item ? data.accounts.map(x => x.id === a.id ? a : x) : [...data.accounts,a]};
        if (await commit(next)) setSelected(a.id);
      }}/>
    </Dialog>}
    {editor?.type === 'wallet' && <Dialog title={`ตั้งค่าหมวดหมู่ · ${editor.item.name}`} close={() => setEditor(undefined)} error={formError}>
      <WalletForm data={data} item={editor.item} busy={busy} commit={w => {
        void commit({...data,wallets:data.wallets.map(x => x.id === w.id ? w : x)});
      }}/>
    </Dialog>}
    {editor?.type === 'allocation' && <Dialog title="จัดสรรเงิน" close={() => setEditor(undefined)} error={formError}>
      <AllocationForm accounts={activeAccounts} kinds={kinds} available={current.available} busy={busy}
        startAccount={editor.accountId} startPurpose={editor.purposeId} commit={allocate}/>
    </Dialog>}
    {editor?.type === 'purposes' && <Dialog title="จัดการวัตถุประสงค์" close={() => setEditor(undefined)} error={formError}>
      <AllocationPurposeManager data={data} save={next => {
        setFormError('');
        return save(next,setFormError);
      }} busy={busy}/>
    </Dialog>}
  </div>;
}
