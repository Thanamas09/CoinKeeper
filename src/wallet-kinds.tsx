import {useState, type FormEvent} from 'react';
import {PiggyBank, ReceiptText, Shield, ShoppingBag, Tag, Wallet} from 'lucide-react';
import {unallocated, walletKindIcons, walletKinds, type Data, type WalletKindIcon} from './data';

export const walletIcons = {
  wallet:{icon:Wallet,label:'กระเป๋าสตางค์'},
  shield:{icon:Shield,label:'โล่'},
  piggyBank:{icon:PiggyBank,label:'กระปุกออมสิน'},
  receipt:{icon:ReceiptText,label:'ใบเสร็จ'},
  shoppingBag:{icon:ShoppingBag,label:'ถุงช้อปปิ้ง'},
  tag:{icon:Tag,label:'ป้าย'},
};

export function AllocationPurposeManager({data,save,busy}:{
  data:Data;
  save:(next:Data)=>Promise<boolean>;
  busy:boolean;
}) {
  const kinds = walletKinds(data);
  const [name,setName] = useState('');
  const [icon,setIcon] = useState<WalletKindIcon>('tag');
  const [error,setError] = useState('');

  async function add(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const trimmed = name.trim();
    if (!trimmed) {
      setError('กรุณาระบุชื่อวัตถุประสงค์');
      return;
    }
    if (trimmed === unallocated || kinds.some(kind => kind.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      setError('กรุณาใช้ชื่อวัตถุประสงค์อื่น ชื่อนี้ถูกใช้แล้ว');
      return;
    }
    const customWalletKinds = [...(data.customWalletKinds ?? []),{id:crypto.randomUUID(),name:trimmed,icon}];
    if (await save({...data,customWalletKinds})) {
      setName('');
      setIcon('tag');
    }
  }

  return <div className="wallet-kind-manager">
    <div className="category-list" role="list" aria-label="วัตถุประสงค์ที่มี">
      {kinds.map(kind => {
        const Icon = walletIcons[kind.icon].icon;
        return <div role="listitem" key={kind.id}><Icon size={16} aria-hidden="true"/><span>{kind.name}</span></div>;
      })}
    </div>
    <form onSubmit={add}>
      <label className="field">ชื่อวัตถุประสงค์<input autoFocus required maxLength={60} value={name} onChange={e => setName(e.target.value)}/></label>
      <label className="field">ไอคอน<select value={icon} onChange={e => setIcon(e.target.value as WalletKindIcon)}>
        {walletKindIcons.map(key => <option key={key} value={key}>{walletIcons[key].label}</option>)}
      </select></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary full" disabled={busy}>เพิ่มวัตถุประสงค์</button>
    </form>
  </div>;
}
