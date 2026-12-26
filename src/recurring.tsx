import { useState, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  Check,
  CircleAlert,
  Pause,
  Pencil,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  applyRecurringItem,
  cents,
  dateLabel,
  daysUntilDate,
  decimal,
  dueRecurringItems,
  locationLabel,
  money,
  monthlyEquivalent,
  today,
  validDate,
  type Data,
  type Kind,
  type Location,
  type RecurringFrequency,
  type RecurringItem,
} from './data';
import { LocationFields } from './accounts';
import { Dialog } from './dialog';

const frequencyLabels: Record<RecurringFrequency, string> = {
  weekly: 'รายสัปดาห์',
  monthly: 'รายเดือน',
  quarterly: 'รายไตรมาส',
  yearly: 'รายปี',
};

type Save = (next: Data, onError?: (message: string) => void) => Promise<boolean>;

function dueBadge(item: RecurringItem, asOfDate: string) {
  if (!item.active) return { label: 'หยุดพัก', tone: 'muted' };
  const days = daysUntilDate(item.nextDate, asOfDate);
  if (days < 0) return { label: `เกินกำหนด ${-days} วัน`, tone: 'overdue' };
  if (days === 0) return { label: 'ครบกำหนดวันนี้', tone: 'due' };
  if (days <= 7) return { label: `อีก ${days} วัน`, tone: 'soon' };
  return { label: `อีก ${days} วัน`, tone: 'muted' };
}

function RecurringForm({
  data,
  item,
  defaultDate,
  busy,
  onSave,
}: {
  data: Data;
  item?: RecurringItem;
  defaultDate: string;
  busy: boolean;
  onSave: (next: RecurringItem) => Promise<boolean>;
}) {
  const [type, setType] = useState<Kind>(item?.type ?? 'expense');
  const [name, setName] = useState(item?.name ?? '');
  const [amount, setAmount] = useState(item ? decimal(item.amount) : '');
  const [frequency, setFrequency] = useState<RecurringFrequency>(item?.frequency ?? 'monthly');
  const [nextDate, setNextDate] = useState(item?.nextDate ?? defaultDate);
  const [categoryId, setCategoryId] = useState(
    () => item?.categoryId ?? data.categories.find(c => c.type === (item?.type ?? 'expense'))?.id ?? '',
  );
  const [place, setPlace] = useState<Location | undefined>(
    item?.accountId ? { accountId: item.accountId, walletId: item.walletId } : undefined,
  );
  const [note, setNote] = useState(item?.note ?? '');
  const [formError, setFormError] = useState('');

  function changeType(nextType: Kind) {
    setType(nextType);
    if (!data.categories.some(c => c.id === categoryId && c.type === nextType)) {
      setCategoryId(data.categories.find(c => c.type === nextType)?.id ?? '');
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');
    try {
      const trimmed = name.trim();
      if (!trimmed) throw Error('กรุณาระบุชื่อรายการประจำ');
      if (!validDate(nextDate)) throw Error('กรุณาระบุวันครบกำหนดให้ถูกต้อง');
      if (!data.categories.some(c => c.id === categoryId && c.type === type)) {
        throw Error('กรุณาเลือกหมวดหมู่');
      }
      const next: RecurringItem = {
        id: item?.id ?? crypto.randomUUID(),
        name: trimmed,
        amount: cents(amount.trim()),
        type,
        categoryId,
        frequency,
        nextDate,
        active: item?.active ?? true,
        ...(place ? { accountId: place.accountId, ...(place.walletId ? { walletId: place.walletId } : {}) } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      };
      await onSave(next);
    } catch (err) {
      setFormError((err as Error).message);
    }
  }

  return (
    <form className="entry-form" onSubmit={submit}>
      {formError && (
        <p className="error" role="alert">
          {formError}
        </p>
      )}
      <div className="segmented">
        <button
          type="button"
          aria-pressed={type === 'expense'}
          className={type === 'expense' ? 'selected red' : ''}
          onClick={() => changeType('expense')}
        >
          <ArrowUpRight size={18} />
          รายจ่ายประจำ
        </button>
        <button
          type="button"
          aria-pressed={type === 'income'}
          className={type === 'income' ? 'selected green' : ''}
          onClick={() => changeType('income')}
        >
          <ArrowDownLeft size={18} />
          รายรับประจำ
        </button>
      </div>
      <label className="field">
        ชื่อรายการ
        <input
          data-focus
          required
          maxLength={60}
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="เช่น ค่าเช่าห้อง, Netflix, เงินเดือน"
        />
      </label>
      <div className="field-pair">
        <label className="field">
          จำนวนเงินต่อรอบ (บาท)
          <input
            required
            inputMode="decimal"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            placeholder="0.00"
          />
        </label>
        <label className="field">
          ความถี่
          <select
            value={frequency}
            onChange={e => setFrequency(e.target.value as RecurringFrequency)}
          >
            {(Object.entries(frequencyLabels) as [RecurringFrequency, string][]).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="field-pair">
        <label className="field">
          หมวดหมู่
          <select required value={categoryId} onChange={e => setCategoryId(e.target.value)}>
            <option value="">เลือกหมวดหมู่</option>
            {data.categories
              .filter(c => c.type === type)
              .map(c => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </label>
        <label className="field">
          วันครบกำหนดถัดไป
          <input
            required
            type="date"
            min="1900-01-01"
            max="9999-12-31"
            value={nextDate}
            onChange={e => setNextDate(e.target.value)}
          />
        </label>
      </div>
      {data.accounts.some(a => !a.archived) && (
        <div className="field-pair">
          <LocationFields
            data={data}
            value={place}
            onChange={setPlace}
            required={false}
            allowed={item?.accountId ? { accountId: item.accountId, walletId: item.walletId } : undefined}
          />
        </div>
      )}
      <label className="field">
        บันทึกเพิ่มเติม <span className="muted">(ไม่บังคับ)</span>
        <textarea
          rows={2}
          maxLength={1000}
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder="รายละเอียดรอบบิล หรือช่องทางหักเงิน…"
        />
      </label>
      <button className="primary full" disabled={busy}>
        {busy ? 'กำลังบันทึก…' : item ? 'บันทึกการแก้ไข' : 'เพิ่มรายการประจำ'}
      </button>
    </form>
  );
}

export function RecurringPage({
  data,
  busy,
  save,
  defaultDate,
  setNotice,
}: {
  data: Data;
  busy: boolean;
  save: Save;
  defaultDate?: string;
  setNotice: (message: string) => void;
}) {
  const asOf = defaultDate ?? today();
  const items = data.recurring ?? [];
  const [editor, setEditor] = useState<{ item?: RecurringItem } | null>(null);
  const [error, setError] = useState('');

  const activeItems = items.filter(item => item.active);
  const monthlyExpense = activeItems
    .filter(item => item.type === 'expense')
    .reduce((sum, item) => sum + monthlyEquivalent(item), 0);
  const monthlyIncome = activeItems
    .filter(item => item.type === 'income')
    .reduce((sum, item) => sum + monthlyEquivalent(item), 0);
  const due = dueRecurringItems(items, asOf, 7);
  const sorted = [...items].sort((a, b) => Number(b.active) - Number(a.active) || a.nextDate.localeCompare(b.nextDate));

  async function logNow(item: RecurringItem) {
    setError('');
    try {
      const next = applyRecurringItem(data, item.id);
      if (await save(next, setError)) {
        setNotice(`บันทึก “${item.name}” ${money(item.amount)} แล้ว`);
      }
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function toggleActive(item: RecurringItem) {
    setError('');
    const recurring = items.map(r => (r.id === item.id ? { ...r, active: !r.active } : r));
    if (await save({ ...data, recurring }, setError)) {
      setNotice(item.active ? `หยุดพัก “${item.name}” แล้ว` : `เปิดใช้งาน “${item.name}” แล้ว`);
    }
  }

  async function remove(item: RecurringItem) {
    if (!confirm(`ลบรายการประจำ “${item.name}” ใช่ไหม?`)) return;
    setError('');
    const recurring = items.filter(r => r.id !== item.id);
    if (await save({ ...data, recurring: recurring.length ? recurring : undefined }, setError)) {
      setNotice('ลบรายการประจำแล้ว');
    }
  }

  return (
    <div className="recurring-page">
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}

      <section aria-label="สรุปรายการประจำ" className="metrics">
        <div className="metric total">
          <div className="metric-label">
            <CalendarClock size={20} />
            ต้นทุนประจำเฉลี่ย/เดือน
          </div>
          <strong>{money(monthlyExpense)}</strong>
          <span className="metric-note">เฉลี่ยรายจ่ายประจำ {activeItems.filter(i => i.type === 'expense').length} รายการ</span>
        </div>
        <div className="metric income-metric">
          <span className="metric-label">
            <span className="tile">
              <ArrowDownLeft size={20} />
            </span>
            รายรับประจำ/เดือน
          </span>
          <strong>{money(monthlyIncome)}</strong>
          <span className="metric-note">เฉลี่ยจากรอบรายสัปดาห์–รายปี</span>
        </div>
        <div className="metric expense-metric">
          <span className="metric-label">
            <span className="tile">
              <ArrowUpRight size={20} />
            </span>
            สุทธิประจำ/เดือน
          </span>
          <strong>{money(monthlyIncome - monthlyExpense)}</strong>
          <span className="metric-note">รายรับประจำลบรายจ่ายประจำ</span>
        </div>
        <div className="metric savings-metric">
          <span className="metric-label">
            <span className="tile">
              <CircleAlert size={20} />
            </span>
            ใกล้ครบกำหนด (7 วัน)
          </span>
          <strong>{due.length.toLocaleString('th-TH')} รายการ</strong>
          <span className="metric-note">{due.length ? 'กดบันทึกได้ทันทีเมื่อจ่าย/รับแล้ว' : 'ยังไม่มีรายการครบกำหนด'}</span>
        </div>
      </section>

      {due.length > 0 && (
        <section className="panel recurring-due" aria-labelledby="due-heading">
          <div className="panel-heading">
            <h2 id="due-heading">รายการใกล้ครบกำหนด / เกินกำหนด</h2>
            <span className="muted">{due.length} รายการ</span>
          </div>
          <div className="recurring-list">
            {due.map(item => {
              const badge = dueBadge(item, asOf);
              return (
                <div className="ledger-row" key={item.id}>
                  <span>
                    <strong>{item.name}</strong>
                    <small className="muted">
                      {dateLabel(item.nextDate)} ·{' '}
                      <span className={'recurring-badge ' + badge.tone}>{badge.label}</span>
                    </small>
                  </span>
                  <b className={item.type}>{item.type === 'income' ? '+' : '−'}{money(item.amount)}</b>
                  <button
                    type="button"
                    className="primary"
                    disabled={busy}
                    onClick={() => void logNow(item)}
                  >
                    <Check size={16} /> บันทึกเลย
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="panel account-detail" aria-labelledby="recurring-heading">
        <div className="account-row">
          <div>
            <h2 id="recurring-heading">รายการประจำและค่าสมาชิกทั้งหมด</h2>
            <p className="help">
              รายการรายไตรมาสและรายปีจะถูกเฉลี่ยเป็นต้นทุนต่อเดือน เพื่อให้เห็นภาระค่าใช้จ่ายที่แท้จริง
            </p>
          </div>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => {
              setError('');
              setEditor({});
            }}
          >
            <Plus size={17} /> เพิ่มรายการประจำ
          </button>
        </div>

        {sorted.length === 0 ? (
          <div className="empty">
            <span className="entry-icon blue">
              <CalendarClock size={22} />
            </span>
            <h3>ยังไม่มีรายการประจำ</h3>
            <p className="help">เพิ่มค่าเช่าห้อง ค่าเน็ต ค่าสมาชิก หรือเงินเดือน เพื่อติดตามรอบบิลได้ง่าย</p>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                setError('');
                setEditor({});
              }}
            >
              <Plus size={16} /> เพิ่มรายการประจำแรก
            </button>
          </div>
        ) : (
          <div className="recurring-list">
            {sorted.map(item => {
              const badge = dueBadge(item, asOf);
              const categoryName = data.categories.find(c => c.id === item.categoryId)?.name ?? '';
              const where = item.accountId
                ? locationLabel(data, { accountId: item.accountId, walletId: item.walletId })
                : 'ยังไม่ผูกบัญชี';
              const equivalent = monthlyEquivalent(item);
              return (
                <div className={'ledger-row recurring-row' + (item.active ? '' : ' is-paused')} key={item.id}>
                  <span>
                    <strong>{item.name}</strong>{' '}
                    <span className={'recurring-badge ' + badge.tone}>{badge.label}</span>
                    <small className="muted">
                      {frequencyLabels[item.frequency]} · ครบกำหนด {dateLabel(item.nextDate)} · {categoryName} · {where}
                      {item.frequency !== 'monthly' && ` · เฉลี่ย ${money(equivalent)}/เดือน`}
                    </small>
                  </span>
                  <b className={item.type}>{item.type === 'income' ? '+' : '−'}{money(item.amount)}</b>
                  <div className="account-actions">
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy || !item.active}
                      onClick={() => void logNow(item)}
                    >
                      บันทึกรายการ
                    </button>
                    <button
                      type="button"
                      className="icon"
                      aria-label={item.active ? `หยุดพัก ${item.name}` : `เปิดใช้งาน ${item.name}`}
                      disabled={busy}
                      onClick={() => void toggleActive(item)}
                    >
                      {item.active ? <Pause size={16} /> : <Play size={16} />}
                    </button>
                    <button
                      type="button"
                      className="icon"
                      aria-label={`แก้ไข ${item.name}`}
                      disabled={busy}
                      onClick={() => {
                        setError('');
                        setEditor({ item });
                      }}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon danger"
                      aria-label={`ลบ ${item.name}`}
                      disabled={busy}
                      onClick={() => void remove(item)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {editor && (
        <Dialog
          title={editor.item ? 'แก้ไขรายการประจำ' : 'เพิ่มรายการประจำ'}
          busy={busy}
          error={error}
          close={() => {
            setEditor(null);
            setError('');
          }}
        >
          <RecurringForm
            data={data}
            item={editor.item}
            defaultDate={asOf}
            busy={busy}
            onSave={async nextItem => {
              const recurring = editor.item
                ? items.map(r => (r.id === editor.item!.id ? nextItem : r))
                : [...items, nextItem];
              if (await save({ ...data, recurring }, setError)) {
                setEditor(null);
                setNotice(editor.item ? 'แก้ไขรายการประจำแล้ว' : 'เพิ่มรายการประจำแล้ว');
                return true;
              }
              return false;
            }}
          />
        </Dialog>
      )}
    </div>
  );
}
