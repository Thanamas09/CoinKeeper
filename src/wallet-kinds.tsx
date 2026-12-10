import {useState, type FormEvent} from 'react';
import {PiggyBank, ReceiptText, Shield, ShoppingBag, Tag, Wallet} from 'lucide-react';
import {walletKindIcons, walletKinds, type Data, type WalletKindIcon} from './data';

export const walletIcons = {
  wallet:{icon:Wallet,label:'กระเป๋าสตางค์'},
  shield:{icon:Shield,label:'โล่'},
  piggyBank:{icon:PiggyBank,label:'กระปุกออมสิน'},
  receipt:{icon:ReceiptText,label:'ใบเสร็จ'},
  shoppingBag:{icon:ShoppingBag,label:'ถุงช้อปปิ้ง'},
  tag:{icon:Tag,label:'ป้าย'},
};

export function WalletKindManager({data,save,busy}:{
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
      setError('กรุณาระบุชื่อประเภทกระเป๋า');
      return;
    }
    if (kinds.some(kind => kind.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      setError('มีประเภทกระเป๋าชื่อนี้แล้ว');
      return;
    }
    const customWalletKinds = [...(data.customWalletKinds ?? []),{id:crypto.randomUUID(),name:trimmed,icon}];
    if (await save({...data,customWalletKinds})) {
      setName('');
      setIcon('tag');
    }
  }

  return <section className="wallet-kind-manager" aria-labelledby="wallet-kind-heading">
    <h3 id="wallet-kind-heading">ประเภทกระเป๋า</h3>
    <div className="category-list" role="list" aria-label="ประเภทกระเป๋าที่มี">
      {kinds.map(kind => {
        const Icon = walletIcons[kind.icon].icon;
        return <div role="listitem" key={kind.id}><Icon size={16} aria-hidden="true"/><span>{kind.name}</span></div>;
      })}
    </div>
    <form onSubmit={add}>
      <label className="field">ชื่อประเภทกระเป๋า<input required maxLength={60} value={name} onChange={e => setName(e.target.value)}/></label>
      <label className="field">ไอคอน<select value={icon} onChange={e => setIcon(e.target.value as WalletKindIcon)}>
        {walletKindIcons.map(key => <option key={key} value={key}>{walletIcons[key].label}</option>)}
      </select></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary full" disabled={busy}>เพิ่มประเภทกระเป๋า</button>
    </form>
  </section>;
}
