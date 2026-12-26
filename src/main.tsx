import { Fragment, useEffect, useState, type FormEvent } from 'react';
import { DiscordLink } from './discord-link';
import {
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Calculator,
  CalendarClock,
  ChartNoAxesCombined,
  ChartPie,
  Check,
  Cloud,
  DatabaseBackup,
  LayoutDashboard,
  LogOut,
  Menu,
  MonitorSmartphone,
  Moon,
  PanelTopOpen,
  Plus,
  ReceiptText,
  ShieldCheck,
  Sun,
  Tags,
  Wallet,
  X,
} from 'lucide-react';
import { BudgetCard, CashFlow, Expenses, FirstAccount, Summary } from './overview';
import { Transactions, noFilters } from './transactions';
import { Dialog } from './dialog';
import {
  balances,
  cents,
  csv,
  dateLabel,
  locationLabel,
  money,
  today,
  totals,
  validDate,
  type Entry,
  type Kind,
  type Location,
  type Transfer,
} from './data';
import { AccountForm, AccountsPage, LocationFields, TransferForm } from './accounts';
import { Planner } from './planner';
import { BudgetReport } from './budget-report';
import { MonthPicker } from './month-picker';
import { RecurringPage } from './recurring';
import { parseQuickEntry } from './quick-entry';
import { useAuth, type AuthControls } from './use-auth';
import { useLedger } from './use-ledger';
import { BackupModal, BudgetModalForm, CategoriesModal } from './settings-modals';
import demoData from '../demo/chula-student-november-2026.json';

const accountsPage = 'บัญชีและกระเป๋า';
const budgetReportPage = 'Budget vs Actual';
const recurringPage = 'รายการประจำ';
const plannerPage = 'เครื่องคิดเลข';
const demoDate = '2026-11-20';
const demoMonth = demoDate.slice(0, 7);

export default function App({
  supabaseUrl,
  supabaseKey,
}: { supabaseUrl?: string; supabaseKey?: string } = {}) {
  const auth = useAuth(supabaseUrl, supabaseKey);
  const [demo, setDemo] = useState(
    () => typeof window !== 'undefined' && window.location.hash === '#demo',
  );

  return (
    <Workspace
      key={demo ? 'demo' : (auth.user?.id ?? 'local')}
      demo={demo}
      toggleDemo={() => {
        if (location.hash === '#demo') {
          window.history.replaceState(window.history.state, '', location.pathname + location.search);
        }
        setDemo(value => !value);
        window.scrollTo({ top: 0 });
      }}
      auth={auth}
    />
  );
}

function Workspace({
  demo,
  toggleDemo,
  auth,
}: {
  demo: boolean;
  toggleDemo: () => void;
  auth: AuthControls;
}) {
  const cloud = !demo && !!auth.user;
  const { data, ready, busy, conflict, error, setError, notice, setNotice, save, refreshCloud } =
    useLedger({ demo, cloud, authPending: auth.pending, demoSource: demoData });

  const [dark, setDark] = useState(() => localStorage.getItem('pordee-theme') === 'dark');
  const [month, setMonth] = useState(() => (demo ? demoMonth : today().slice(0, 7)));
  const [page, setPage] = useState('ภาพรวม');
  const [modal, setModal] = useState<
    'account' | 'entry' | 'categories' | 'backup' | 'budget' | 'cloud' | null
  >(null);
  const [edit, setEdit] = useState<Entry | null>(null);
  const [kind, setKind] = useState<Kind>('expense');
  const [amount, setAmount] = useState('');
  const [cat, setCat] = useState('food');
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [description, setDescription] = useState('');
  const [place, setPlace] = useState<Location>();
  const [binding, setBinding] = useState(false);
  const [quickText, setQuickText] = useState('');
  const [transfer, setTransfer] = useState<{ item?: Transfer; source?: Location }>();
  const [budget, setBudget] = useState('');
  const [menu, setMenu] = useState(false);
  const [initialFilters, setInitialFilters] = useState(noFilters);
  const [openAfterAccount, setOpenAfterAccount] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('pordee-theme', dark ? 'dark' : 'light');
  }, [dark]);

  // Support PWA app shortcut (/?action=add)
  useEffect(() => {
    if (!ready) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('action') !== 'add') return;
    url.searchParams.delete('action');
    window.history.replaceState(window.history.state, '', url);
    if (data.accounts.some(a => !a.archived)) openEntry();
    else addAccount(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const saveWithNotice = (next: typeof data, onError?: (message: string) => void) =>
    save(next, onError, transfer ? 'บันทึกการเปลี่ยนแปลงการโอนแล้ว' : !modal ? 'บันทึกการเปลี่ยนแปลงแล้ว' : undefined);

  const monthly = data.entries.filter(e => e.date.startsWith(month));
  const sum = totals(monthly);

  function openBudget(selectedMonth: string) {
    const current = data.budgets[selectedMonth];
    setMonth(selectedMonth);
    setBudget(current === undefined ? '' : (current / 100).toFixed(2));
    setError('');
    setModal('budget');
  }

  function defaultCategory(k: Kind, p?: Location) {
    const wallet = data.wallets.find(w => w.id === p?.walletId);
    return (
      data.categories.find(c => c.id === wallet?.categoryId && c.type === k)?.id ||
      data.categories.find(c => c.type === k)?.id ||
      ''
    );
  }

  function openEntry(e: Entry | null = null, bind = false) {
    setNotice('');
    let next: Location | undefined;
    if (e?.accountId) next = { accountId: e.accountId, walletId: e.walletId };
    if (!e) {
      const active = data.accounts.filter(a => !a.archived);
      const recent = data.entries.slice().reverse().find(x => active.some(a => a.id === x.accountId));
      const account = recent ? active.find(a => a.id === recent.accountId) : active[0];
      if (account) {
        next = {
          accountId: account.id,
          walletId: data.wallets.find(w => w.id === recent?.walletId && !w.archived)?.id,
        };
      }
    }
    const k = e?.type || 'expense';
    setEdit(e);
    setDescription(e?.description ?? '');
    setBinding(bind);
    setPlace(next);
    setKind(k);
    setAmount(e ? (e.amount / 100).toFixed(2) : '');
    setCat(e?.categoryId || defaultCategory(k, next));
    setDate(e?.date || (demo ? demoDate : today()));
    setNote(e?.note || '');
    setQuickText('');
    setError('');
    setModal('entry');
  }

  function applyQuickEntry() {
    if (!quickText.trim()) return;
    const parsed = parseQuickEntry(quickText, data, demo ? demoDate : today());
    setKind(parsed.type);
    if (parsed.amountText) setAmount(parsed.amountText);
    if (parsed.description) setDescription(parsed.description);
    if (parsed.date) setDate(parsed.date);
    if (parsed.accountId) {
      setPlace({ accountId: parsed.accountId, ...(parsed.walletId ? { walletId: parsed.walletId } : {}) });
    }
    setCat(parsed.categoryId ?? defaultCategory(parsed.type, parsed.accountId ? { accountId: parsed.accountId, walletId: parsed.walletId } : place));
    setQuickText('');
    setError('');
  }

  function changeKind(k: Kind) {
    setKind(k);
    setCat(defaultCategory(k, place));
  }

  function changeLocation(p?: Location) {
    setPlace(p);
    const categoryId = data.wallets.find(w => w.id === p?.walletId)?.categoryId;
    if (!binding && data.categories.some(c => c.id === categoryId && c.type === kind)) {
      setCat(categoryId!);
    }
  }

  function openTransfer(item?: Transfer, source?: Location) {
    setError('');
    setTransfer({ item, source });
  }

  function closeTransfer() {
    if (!busy) {
      setTransfer(undefined);
      setError('');
    }
  }

  async function submitEntry(e: FormEvent) {
    e.preventDefault();
    try {
      if (!validDate(date)) throw Error('กรุณาระบุวันที่ให้ถูกต้อง');
      if (!data.categories.some(c => c.id === cat && c.type === kind)) throw Error('กรุณาเลือกหมวดหมู่');
      if (!place && (!edit || edit.accountId || binding)) throw Error('กรุณาเลือกบัญชี');
      const item: Entry = {
        id: edit?.id || crypto.randomUUID(),
        amount: cents(amount),
        categoryId: cat,
        date,
        note: note.trim(),
        type: kind,
        description: description.trim() || undefined,
        ...place,
      };
      const entries = edit
        ? data.entries.map(x => (x.id === edit.id ? item : x))
        : [...data.entries, item];
      if (await saveWithNotice({ ...data, entries })) {
        setModal(null);
        setNotice(binding ? 'ผูกรายการเข้าบัญชีแล้ว' : edit ? 'แก้ไขรายการแล้ว' : 'เพิ่มรายการเรียบร้อย');
      }
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function deleteEntry(e: Entry) {
    if (
      confirm(`ลบรายการ ${money(e.amount)} วันที่ ${dateLabel(e.date)} ใช่ไหม?`) &&
      (await saveWithNotice({ ...data, entries: data.entries.filter(x => x.id !== e.id) }))
    ) {
      setModal(null);
      setNotice('ลบรายการแล้ว');
    }
  }

  function download(content: string, name: string, type: string) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const bindingDelta = binding && edit && place ? (edit.type === 'income' ? edit.amount : -edit.amount) : 0;
  const bindingBalances = binding && place ? balances(data) : null;
  const monthLabel = new Date(month + '-01T12:00:00').toLocaleDateString('th-TH', {
    month: 'long',
    year: 'numeric',
  });
  const activeAccount = data.accounts.some(a => !a.archived);
  const firstAccount = ready && !demo && !data.accounts.length && !data.entries.length;
  const navItems = [
    { label: 'ภาพรวม', Icon: LayoutDashboard },
    { label: 'รายการทั้งหมด', Icon: ReceiptText },
    { label: accountsPage, Icon: Wallet },
    { label: recurringPage, Icon: CalendarClock },
    { label: 'งบประมาณ', Icon: ChartPie },
    { label: budgetReportPage, Icon: ChartNoAxesCombined },
    { label: plannerPage, Icon: Calculator },
  ];
  const isHome = page === 'ภาพรวม';
  const isHistory = page === 'รายการทั้งหมด';
  const isBudget = page === 'งบประมาณ';
  const showMonth = isHome || isHistory || isBudget;

  function navigate(target: string) {
    setMenu(false);
    setPage(target);
    window.scrollTo({ top: 0 });
  }
  function history(type = '', category = '') {
    setInitialFilters({ ...noFilters, type, category });
    navigate('รายการทั้งหมด');
  }
  function addAccount(after = false) {
    setError('');
    setOpenAfterAccount(after);
    setModal('account');
  }
  function addEntry(item?: Entry) {
    if (!item && !activeAccount) addAccount(true);
    else openEntry(item);
  }
  function showBackup() {
    setError('');
    setMenu(false);
    setModal('backup');
  }

  const demoButton = (
    <button className="demo-toggle" disabled={busy} onClick={toggleDemo}>
      {demo ? <LogOut size={18} /> : <PanelTopOpen size={18} />}
      {demo ? 'ออกจาก Demo' : 'ลองโหมด Demo'}
    </button>
  );
  const brand = (
    <button className="brand" onClick={() => navigate('ภาพรวม')} aria-label="CoinKeeper ภาพรวม">
      <svg width="37" height="37" viewBox="0 0 40 40" aria-hidden="true">
        <path fill="#3e63ef" d="M36.5 10.5a19 19 0 1 0 0 19l-7.8-4.6a10 10 0 1 1 0-9.8Z" />
        <path fill="#16bfa2" d="M14.5 20a5.5 5.5 0 0 1 5.5-5.5h.3L30 20l-9.7 5.5H20a5.5 5.5 0 0 1-5.5-5.5Z" />
      </svg>
      CoinKeeper
    </button>
  );
  const links = navItems.map(({ label, Icon }, i) => (
    <Fragment key={label}>
      {i === 5 && <span className="nav-caption">เครื่องมือ</span>}
      <button
        aria-current={page === label ? 'page' : undefined}
        onClick={() => (label === 'รายการทั้งหมด' ? history() : navigate(label))}
      >
        <Icon size={20} />
        {label}
      </button>
    </Fragment>
  ));
  const budgetCard = (
    <BudgetCard
      data={data}
      month={month}
      actual={sum.expense}
      edit={() => openBudget(month)}
      report={() => navigate(budgetReportPage)}
      disabled={!ready || busy}
    />
  );
  const title =
    modal === 'entry'
      ? binding
        ? 'ผูกรายการเดิมเข้าบัญชี'
        : edit
          ? 'แก้ไขรายการ'
          : 'เพิ่มรายการใหม่'
      : modal === 'account'
        ? 'เพิ่มบัญชี'
        : modal === 'categories'
          ? 'จัดการหมวดหมู่'
          : modal === 'budget'
            ? 'งบประมาณ · ' + monthLabel
            : modal === 'cloud'
              ? 'บัญชีคลาวด์'
              : 'สำรองและกู้คืนข้อมูล';

  const side = (
    <>
      <div className="brand-row">
        {brand}
        <button className="icon mobile" aria-label="ปิดเมนู" onClick={() => setMenu(false)}>
          <X />
        </button>
      </div>
      <nav aria-label="เมนูหลัก">
        <span className="nav-caption">เมนูหลัก</span>
        {links}
        <button
          onClick={() => {
            setMenu(false);
            setModal('categories');
            setError('');
          }}
        >
          <Tags size={20} />
          จัดการหมวดหมู่
        </button>
      </nav>
      <div className="sidebar-bottom">
        <button onClick={showBackup}>
          <DatabaseBackup size={19} />
          สำรองข้อมูล
        </button>
        <button aria-pressed={dark} onClick={() => setDark(!dark)}>
          {dark ? <Sun size={19} /> : <Moon size={19} />}
          โหมดมืด
          <span className="toggle" />
        </button>
        {!demo && demoButton}
        <div className="profile">
          <span className="profile-icon">
            {cloud ? <Cloud size={20} /> : <MonitorSmartphone size={20} />}
          </span>
          <div>
            <b>{demo ? 'ข้อมูลตัวอย่าง' : cloud ? 'บัญชีคลาวด์' : 'บัญชีในอุปกรณ์'}</b>
            {!demo && auth.available ? (
              <button
                disabled={busy || auth.pending}
                onClick={() => {
                  setMenu(false);
                  if (cloud) setModal('cloud');
                  else void auth.login();
                }}
              >
                {cloud ? 'จัดการบัญชี' : 'เข้าสู่ระบบด้วย Google'}
              </button>
            ) : (
              <small>{demo ? 'บันทึกชั่วคราว' : 'เก็บในเบราว์เซอร์นี้'}</small>
            )}
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div className="app">
      <aside className="sidebar">{side}</aside>
      {menu && (
        <Dialog title="เมนู" close={() => setMenu(false)} error="">
          <div className="drawer">{side}</div>
        </Dialog>
      )}
      <div className="mobile mobile-brand">
        {brand}
        <button className="icon" aria-label="เปิดเมนู" onClick={() => setMenu(true)}>
          <Menu />
        </button>
      </div>
      <nav className="mobile bottom-nav" aria-label="เมนูลัด">
        <button aria-current={isHome ? 'page' : undefined} onClick={() => navigate('ภาพรวม')}>
          <LayoutDashboard />
          ภาพรวม
        </button>
        <button aria-current={isHistory ? 'page' : undefined} onClick={() => history()}>
          <ReceiptText />
          รายการ
        </button>
        <button className="quick-add" disabled={!ready || busy} onClick={() => addEntry()}>
          <Plus />
          เพิ่มรายการ
        </button>
        <button
          aria-current={page === accountsPage ? 'page' : undefined}
          onClick={() => navigate(accountsPage)}
        >
          <Wallet />
          บัญชี
        </button>
        <button aria-current={isBudget ? 'page' : undefined} onClick={() => navigate('งบประมาณ')}>
          <ChartPie />
          งบประมาณ
        </button>
      </nav>
      <main>
        <div className="content">
          {!demo && auth.error && (
            <div role="alert" className="error">
              {auth.error}
            </div>
          )}
          {conflict && (
            <div role="alert" className="error">
              ข้อมูลเปลี่ยนแล้ว เปิดบัญชีคลาวด์และกดโหลดข้อมูลล่าสุดก่อนบันทึก
            </div>
          )}
          {demo && (
            <div className="demo-banner" role="status">
              <span>
                <strong>โหมด Demo</strong>
                <span className="separator"> · </span>ข้อมูลตัวอย่างจะถูกล้างเมื่อออกหรือรีเฟรช
              </span>
              {demoButton}
            </div>
          )}
          <div className="page-heading">
            <h1>{isHome ? 'ภาพรวมการเงิน' : page}</h1>
            {showMonth && <MonthPicker month={month} setMonth={setMonth} />}
            <div className="account-actions">
              {page !== accountsPage && activeAccount && (
                <button
                  className="secondary transfer-button"
                  disabled={!ready || busy}
                  onClick={() => openTransfer()}
                >
                  <ArrowRightLeft size={17} />
                  โอนเงิน
                </button>
              )}
              <button className="primary add-button" disabled={!ready || busy} onClick={() => addEntry()}>
                <Plus size={19} />
                เพิ่มรายการ
              </button>
            </div>
          </div>
          {error && !modal && !transfer && (
            <div role="alert" className="error">
              {error}
            </div>
          )}
          {!ready && !error && <p role="status">กำลังเปิดฐานข้อมูล…</p>}
          {ready && (
            <>
              {page === budgetReportPage && (
                <BudgetReport
                  data={data}
                  busy={busy}
                  save={saveWithNotice}
                  initialMonth={month}
                  onSetBudget={openBudget}
                />
              )}
              {page === recurringPage && (
                <RecurringPage
                  data={data}
                  busy={busy}
                  save={saveWithNotice}
                  defaultDate={demo ? demoDate : undefined}
                  setNotice={setNotice}
                />
              )}
              {page === plannerPage && (
                <Planner data={data} ready={ready} openAccounts={() => navigate(accountsPage)} />
              )}
              {page === accountsPage && (
                <AccountsPage
                  data={data}
                  save={saveWithNotice}
                  ready={ready}
                  busy={busy}
                  defaultDate={demo ? demoDate : undefined}
                  openEntry={openEntry}
                  openTransfer={openTransfer}
                />
              )}
              {showMonth && (
                <>
                  <Summary
                    data={data}
                    entries={monthly}
                    accounts={() => navigate(accountsPage)}
                    history={history}
                  />
                  {isHome && (
                    <div className="dashboard">
                      {firstAccount ? (
                        <FirstAccount start={() => addAccount()} demo={toggleDemo} />
                      ) : (
                        <>
                          <CashFlow data={data} month={month} />
                          <Expenses
                            data={data}
                            entries={monthly}
                            filter={id => history('expense', id)}
                          />
                        </>
                      )}
                      <Transactions
                        compact
                        initialFilters={noFilters}
                        data={data}
                        entries={monthly}
                        openEntry={addEntry}
                        busy={busy}
                        remove={deleteEntry}
                        viewAll={() => history()}
                      />
                      {budgetCard}
                    </div>
                  )}
                  {isBudget && (
                    <div className="budget-layout">
                      {budgetCard}
                      <Expenses data={data} entries={monthly} filter={id => history('expense', id)} />
                    </div>
                  )}
                  {isHistory && (
                    <Transactions
                      key={initialFilters.type + initialFilters.category}
                      initialFilters={initialFilters}
                      data={data}
                      entries={monthly}
                      openEntry={addEntry}
                      busy={busy}
                      remove={deleteEntry}
                      viewAll={() => history()}
                      download={items =>
                        download(csv(data, items, []), `CoinKeeper-${month}.csv`, 'text/csv;charset=utf-8')
                      }
                    />
                  )}
                </>
              )}
            </>
          )}
          <footer>
            <ShieldCheck size={16} />{' '}
            {demo
              ? 'ใช้ข้อมูลตัวอย่างชั่วคราว'
              : cloud
                ? 'ข้อมูลซิงก์กับบัญชี CoinKeeper ของคุณ'
                : 'ข้อมูลอยู่ในเบราว์เซอร์นี้เท่านั้น การล้างข้อมูลเว็บไซต์อาจทำให้ข้อมูลหาย'}
            <button onClick={showBackup}>นำเข้า / ส่งออก</button>
          </footer>
        </div>
      </main>
      {transfer && (
        <TransferForm
          data={data}
          item={transfer.item}
          source={transfer.source}
          defaultDate={demo ? demoDate : undefined}
          close={closeTransfer}
          save={saveWithNotice}
          busy={busy}
          error={error}
          setError={setError}
        />
      )}
      {notice && !modal && (
        <div className="toast" role="status">
          <Check size={18} />
          {notice}
        </div>
      )}
      {modal && (
        <Dialog
          key={modal}
          title={title}
          busy={busy}
          error={error}
          close={() => {
            setModal(null);
            setError('');
          }}
        >
          {modal === 'account' && (
            <>
              {openAfterAccount && <p className="help">เพิ่มบัญชีเพื่อใช้บันทึกรายการแรกของคุณ</p>}
              <AccountForm
                currentBalance={0}
                busy={busy}
                commit={async account => {
                  if (await saveWithNotice({ ...data, accounts: [...data.accounts, account] })) {
                    if (openAfterAccount) {
                      openEntry();
                      setPlace({ accountId: account.id });
                    } else setModal(null);
                    setNotice('เพิ่มบัญชีแล้ว');
                  }
                }}
              />
            </>
          )}
          {modal === 'entry' && (
            <form className="entry-form" onSubmit={submitEntry}>
              {!binding && !edit && (
                <div className="quick-entry-bar">
                  <input
                    type="text"
                    placeholder="พิมพ์ด่วน เช่น ข้าวกลางวัน 65 บาท เมื่อวาน"
                    aria-label="พิมพ์ด่วนเพื่อเติมข้อมูลอัตโนมัติ"
                    value={quickText}
                    onChange={e => setQuickText(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && quickText.trim()) {
                        e.preventDefault();
                        applyQuickEntry();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="secondary"
                    disabled={!quickText.trim()}
                    onClick={applyQuickEntry}
                  >
                    เติมข้อมูล
                  </button>
                </div>
              )}
              {!binding && (
                <>
                  <div className="segmented">
                    <button
                      type="button"
                      aria-pressed={kind === 'expense'}
                      className={kind === 'expense' ? 'selected red' : ''}
                      onClick={() => changeKind('expense')}
                    >
                      <ArrowUpRight size={18} />
                      รายจ่าย
                    </button>
                    <button
                      type="button"
                      aria-pressed={kind === 'income'}
                      className={kind === 'income' ? 'selected green' : ''}
                      onClick={() => changeKind('income')}
                    >
                      <ArrowDownLeft size={18} />
                      รายรับ
                    </button>
                  </div>
                  <label className={'field entry-amount ' + kind}>
                    จำนวนเงิน (บาท)
                    <input
                      data-focus
                      required
                      inputMode="decimal"
                      placeholder="0.00"
                      value={amount}
                      onChange={e => setAmount(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    รายการ <span className="muted">(ไม่บังคับ)</span>
                    <input
                      maxLength={160}
                      value={description}
                      onChange={e => setDescription(e.target.value)}
                      placeholder="เช่น ข้าวกลางวัน"
                    />
                  </label>
                  <div className="field-pair">
                    <label className="field">
                      หมวดหมู่
                      <select required value={cat} onChange={e => setCat(e.target.value)}>
                        <option value="">เลือกหมวดหมู่</option>
                        {data.categories
                          .filter(c => c.type === kind)
                          .map(c => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="field">
                      วันที่
                      <input
                        required
                        type="date"
                        min="1900-01-01"
                        max="9999-12-31"
                        value={date}
                        onChange={e => setDate(e.target.value)}
                      />
                      {validDate(date) && <small className="muted">{dateLabel(date)}</small>}
                    </label>
                  </div>
                </>
              )}
              {!activeAccount && !edit?.accountId && (
                <p className="help">
                  เพิ่มบัญชีก่อนบันทึกรายการใหม่{' '}
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => {
                      setModal(null);
                      navigate(accountsPage);
                    }}
                  >
                    ไปที่บัญชีและกระเป๋า
                  </button>
                </p>
              )}
              {binding && edit && (
                <p className="help">
                  {dateLabel(edit.date)} ·{' '}
                  {data.categories.find(c => c.id === edit.categoryId)?.name} · {money(edit.amount)}
                  {edit.description && ' · ' + edit.description}
                  {edit.note && ' · ' + edit.note}
                </p>
              )}
              {(binding || !edit || edit.accountId) && (
                <div className="field-pair">
                  <LocationFields
                    data={data}
                    value={place}
                    onChange={changeLocation}
                    required={binding || !edit || !!edit.accountId}
                    allowed={
                      edit?.accountId
                        ? { accountId: edit.accountId, walletId: edit.walletId }
                        : undefined
                    }
                  />
                </div>
              )}
              {!binding && (
                <label className="field">
                  บันทึกเพิ่มเติม <span className="muted">(ไม่บังคับ)</span>
                  <textarea
                    maxLength={1000}
                    rows={2}
                    value={note}
                    onChange={e => setNote(e.target.value)}
                    placeholder="รายละเอียดที่อยากจดไว้…"
                  />
                </label>
              )}
              {!binding && edit && !edit.accountId && !place && (
                <p className="help">
                  รายการเดิมยังอยู่ในรายงาน หากต้องการผูกบัญชี ให้เลือกจากหน้า “บัญชีและกระเป๋า”
                  เพื่อดูผลต่อยอดก่อนยืนยัน
                </p>
              )}
              {binding && place && bindingBalances && (
                <div className="import-preview">
                  <p>
                    ยอดบัญชี {money(bindingBalances.accounts.get(place.accountId) ?? 0)} →{' '}
                    {money((bindingBalances.accounts.get(place.accountId) ?? 0) + bindingDelta)}
                  </p>
                  {data.accounts.find(a => a.id === place.accountId)?.wallets && (
                    <p>
                      {locationLabel(data, place)} {money(bindingBalances.at(place))} →{' '}
                      {money(bindingBalances.at(place) + bindingDelta)}
                    </p>
                  )}
                  <p className="help">
                    ตรวจว่ายอดตั้งต้นยังไม่รวมรายการนี้ก่อนยืนยัน ยอดในรายงานรายเดือนจะเท่าเดิม
                  </p>
                </div>
              )}
              <button className="primary full" disabled={busy}>
                {busy ? 'กำลังบันทึก…' : binding ? 'ยืนยันผูกบัญชี' : 'บันทึกรายการ'}
              </button>
              {edit && !binding && (
                <button
                  type="button"
                  className="text-button danger full"
                  disabled={busy}
                  onClick={() => deleteEntry(edit)}
                >
                  ลบรายการ
                </button>
              )}
            </form>
          )}
          {modal === 'cloud' && (
            <>
              <p className="help">{auth.user?.email || 'เข้าสู่ระบบด้วย Google แล้ว'}</p>
              <div className="account-actions">
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => refreshCloud(() => setModal(null))}
                >
                  โหลดข้อมูลล่าสุด
                </button>
                <button className="secondary" disabled={busy || auth.pending} onClick={auth.logout}>
                  ออกจากระบบ
                </button>
              </div>
              <DiscordLink />
            </>
          )}
          {modal === 'budget' && (
            <BudgetModalForm
              data={data}
              month={month}
              initialValue={budget}
              busy={busy}
              save={saveWithNotice}
              setError={setError}
              onSaved={message => {
                setModal(null);
                setNotice(message);
              }}
            />
          )}
          {modal === 'categories' && (
            <CategoriesModal
              data={data}
              busy={busy}
              save={saveWithNotice}
              setError={setError}
              setNotice={setNotice}
            />
          )}
          {modal === 'backup' && (
            <BackupModal
              data={data}
              demo={demo}
              cloud={cloud}
              busy={busy}
              save={saveWithNotice}
              download={download}
              setError={setError}
              onRestored={() => {
                setModal(null);
                setNotice('กู้คืนข้อมูลสำเร็จ');
              }}
            />
          )}
          {notice && (
            <div className="toast" role="status">
              <Check size={18} />
              {notice}
            </div>
          )}
        </Dialog>
      )}
    </div>
  );
}
