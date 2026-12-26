import { useState, type FormEvent } from 'react';
import { Download, Pencil, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { cents, csv, mergeData, money, today, validate, type Data, type Kind } from './data';
import { CategoryIcon } from './transactions';

type Save = (next: Data, onError?: (message: string) => void) => Promise<boolean>;

export function BudgetModalForm({
  data,
  month,
  initialValue,
  busy,
  save,
  setError,
  onSaved,
}: {
  data: Data;
  month: string;
  initialValue: string;
  busy: boolean;
  save: Save;
  setError: (message: string) => void;
  onSaved: (message: string) => void;
}) {
  const [budget, setBudget] = useState(initialValue);
  const limit = data.budgets[month];
  const allocatedBudget = Object.values(data.accountBudgets?.[month] ?? {}).reduce(
    (sum, amount) => sum + amount,
    0,
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    try {
      const amount = cents(budget.trim(), true);
      if (amount < allocatedBudget) {
        throw Error(
          `งบรวมต้องไม่น้อยกว่า ${money(allocatedBudget)} ที่แบ่งให้บัญชีแล้ว กรุณาปรับการแบ่งงบในหน้า Budget vs Actual`,
        );
      }
      if (await save({ ...data, budgets: { ...data.budgets, [month]: amount } })) {
        onSaved('บันทึกงบประมาณแล้ว');
      }
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form onSubmit={submit}>
      <p className="help">
        งบประมาณคือเพดานรายจ่ายรวมของเดือนที่เลือก ส่วนกระเป๋าคือเงินจริงที่จัดสรรไว้
      </p>
      <label className="field">
        งบประมาณ (บาท)
        <input
          autoFocus
          required
          inputMode="decimal"
          value={budget}
          onChange={e => setBudget(e.target.value)}
          placeholder="เช่น 15000.00"
        />
      </label>
      <button className="primary full" disabled={busy}>
        บันทึกงบประมาณ
      </button>
      {limit !== undefined && (
        <button
          type="button"
          className="text-button danger full"
          disabled={busy}
          onClick={async () => {
            if (!confirm('ลบงบรวมและการแบ่งงบให้บัญชีของเดือนนี้ใช่ไหม?')) return;
            const budgets = { ...data.budgets };
            delete budgets[month];
            const accountBudgets = { ...data.accountBudgets };
            delete accountBudgets[month];
            if (await save({ ...data, budgets, accountBudgets })) {
              onSaved('ลบงบประมาณแล้ว');
            }
          }}
        >
          ลบงบประมาณเดือนนี้
        </button>
      )}
    </form>
  );
}

export function CategoriesModal({
  data,
  busy,
  save,
  setError,
  setNotice,
}: {
  data: Data;
  busy: boolean;
  save: Save;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
}) {
  const [name, setName] = useState('');
  const [editId, setEditId] = useState('');
  const [type, setType] = useState<Kind>('expense');

  return (
    <>
      <h3>หมวดหมู่รายรับและรายจ่าย</h3>
      <form
        onSubmit={async e => {
          e.preventDefault();
          const trimmed = name.trim();
          if (!trimmed) return setError('กรุณาระบุชื่อหมวดหมู่');
          if (data.categories.some(c => c.id !== editId && c.name === trimmed && c.type === type)) {
            return setError('มีหมวดหมู่นี้แล้ว');
          }
          const category = { id: editId || crypto.randomUUID(), name: trimmed, type };
          const categories = editId
            ? data.categories.map(c => (c.id === editId ? category : c))
            : [...data.categories, category];
          if (await save({ ...data, categories })) {
            setName('');
            setEditId('');
            setError('');
            setNotice('บันทึกหมวดหมู่แล้ว');
          }
        }}
      >
        <label className="field">
          ชื่อหมวดหมู่
          <input
            id="category-name"
            required
            maxLength={60}
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="เช่น สุขภาพ"
          />
        </label>
        <label className="field">
          ประเภท
          <select
            disabled={!!editId}
            value={type}
            onChange={e => setType(e.target.value as Kind)}
          >
            <option value="expense">รายจ่าย</option>
            <option value="income">รายรับ</option>
          </select>
        </label>
        <button className="primary full" disabled={busy}>
          {editId ? 'บันทึกการแก้ไข' : 'เพิ่มหมวดหมู่'}
        </button>
        {editId && (
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setEditId('');
              setName('');
            }}
          >
            ยกเลิกแก้ไข
          </button>
        )}
      </form>
      <div className="category-list">
        {data.categories.map(c => (
          <div key={c.id}>
            <CategoryIcon name={c.name} income={c.type === 'income'} />
            <span>
              {c.name}
              <small className="muted">{c.type === 'income' ? 'รายรับ' : 'รายจ่าย'}</small>
            </span>
            <button
              className="icon"
              aria-label={'แก้ไขหมวดหมู่ ' + c.name}
              onClick={() => {
                setEditId(c.id);
                setName(c.name);
                setType(c.type);
                document.getElementById('category-name')?.focus();
              }}
            >
              <Pencil size={16} />
            </button>
            <button
              className="icon"
              aria-label={'ลบหมวดหมู่ ' + c.name}
              disabled={busy}
              onClick={async () => {
                if (data.wallets.some(w => w.categoryId === c.id)) {
                  return setError('กรุณาเปลี่ยนหมวดหมู่เริ่มต้นของกระเป๋าที่ใช้อยู่ก่อน');
                }
                if (data.entries.some(e => e.categoryId === c.id)) {
                  return setError('หมวดหมู่นี้มีรายการอยู่ กรุณาย้ายหรือลบรายการก่อน');
                }
                if (
                  confirm(`ลบหมวดหมู่ “${c.name}” ใช่ไหม?`) &&
                  (await save({ ...data, categories: data.categories.filter(x => x.id !== c.id) }))
                ) {
                  setNotice('ลบหมวดหมู่แล้ว');
                  if (editId === c.id) {
                    setEditId('');
                    setName('');
                  }
                }
              }}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}

export function BackupModal({
  data,
  demo,
  cloud,
  busy,
  save,
  download,
  setError,
  onRestored,
}: {
  data: Data;
  demo: boolean;
  cloud: boolean;
  busy: boolean;
  save: Save;
  download: (content: string, name: string, type: string) => void;
  setError: (message: string) => void;
  onRestored: () => void;
}) {
  const [imported, setImported] = useState<Data | null>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');

  return (
    <>
      <div className="backup-info">
        <ShieldCheck size={23} />
        <p>
          {demo
            ? 'ไฟล์ส่งออกและการกู้คืนในโหมดนี้ใช้ข้อมูล Demo'
            : cloud
              ? 'ใช้ไฟล์สำรอง JSON จากเว็บเดิมเพื่อเพิ่มข้อมูลเข้าบัญชีคลาวด์'
              : 'ข้อมูลอยู่ในเบราว์เซอร์ของอุปกรณ์นี้เท่านั้น ควรดาวน์โหลดไฟล์สำรองเก็บไว้ก่อนล้างข้อมูลหรือเปลี่ยนอุปกรณ์'}
        </p>
      </div>
      <button
        className="secondary full"
        onClick={() =>
          download(
            JSON.stringify(data, null, 2),
            `CoinKeeper-backup-${today()}.json`,
            'application/json',
          )
        }
      >
        <Download size={18} /> สำรองข้อมูลทั้งหมดเป็น JSON
      </button>
      <button
        className="secondary full spaced"
        onClick={() => download(csv(data), `CoinKeeper-all-${today()}.csv`, 'text/csv;charset=utf-8')}
      >
        <Download size={18} /> ส่งออกทุกรายการเป็น CSV
      </button>
      <hr />
      <h3>กู้คืนจากไฟล์สำรอง</h3>
      <p className="help">รองรับ JSON จาก CoinKeeper ขนาดไม่เกิน 10 MB</p>
      <input
        type="file"
        accept=".json,application/json"
        aria-label="เลือกไฟล์สำรอง JSON"
        onChange={async e => {
          setImported(null);
          setError('');
          const file = e.target.files?.[0];
          if (!file) return;
          try {
            if (file.size > 10 * 1024 * 1024) throw Error('ไฟล์ต้องมีขนาดไม่เกิน 10 MB');
            setImported(validate(JSON.parse(await file.text())));
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      />
      {imported && (
        <div className="import-preview">
          <strong>ตรวจสอบไฟล์ผ่านแล้ว</strong>
          <p>
            {imported.accounts.length} บัญชี · {imported.wallets.length} กระเป๋า ·{' '}
            {imported.transfers.length} การโอน · {imported.entries.length} รายรับ/รายจ่าย ·{' '}
            {imported.categories.length} หมวดหมู่ · {Object.keys(imported.budgets).length} งบประมาณ
          </p>
          <label className="radio">
            <input type="radio" checked={mode === 'merge'} onChange={() => setMode('merge')} />{' '}
            เพิ่มรวมกับข้อมูลเดิม (เก็บข้อมูลปัจจุบันเมื่อรหัสตรงกัน)
          </label>
          <label className="radio">
            <input type="radio" checked={mode === 'replace'} onChange={() => setMode('replace')} />{' '}
            แทนที่ข้อมูลเดิมทั้งหมด
          </label>
          <p className="help">เมื่อเพิ่มรวม งบเดือนที่มีอยู่แล้วจะใช้ค่าเดิม</p>
          <button
            className="primary full"
            disabled={busy}
            onClick={async () => {
              if (
                mode === 'replace' &&
                !confirm('แทนที่ข้อมูลเดิมทั้งหมดด้วยไฟล์นี้ใช่ไหม? ควรสำรองข้อมูลเดิมก่อน')
              ) {
                return;
              }
              try {
                if (await save(mode === 'replace' ? imported : mergeData(data, imported))) {
                  setImported(null);
                  onRestored();
                }
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          >
            <Upload size={17} /> ยืนยันกู้คืนข้อมูล
          </button>
        </div>
      )}
    </>
  );
}
