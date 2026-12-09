import { useEffect, useState } from 'react';
import { cloudRequest } from './cloud';

export function DiscordLink() {
  const [linked, setLinked] = useState<boolean | null>(null);
  const [pairing, setPairing] = useState<{ code: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function update(method: 'GET' | 'POST' | 'DELETE') {
    setBusy(true);
    setError('');
    try {
      if (method === 'POST') {
        setPairing(await cloudRequest<{ code: string; expiresAt: string }>('/api/discord/link', method));
      } else {
        const result = await cloudRequest<{ linked: boolean }>('/api/discord/link', method);
        setLinked(result.linked);
        if (result.linked || method === 'DELETE') setPairing(null);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { void update('GET'); }, []);

  return <>
    <hr />
    <h3>เชื่อม Discord</h3>
    {error && <p role="alert" className="error">{error}</p>}
    {linked === null && <p className="help">กำลังตรวจสถานะการเชื่อมต่อ</p>}
    {linked === true && <p className="help">เชื่อมบัญชี Discord แล้ว</p>}
    {linked === false && <p className="help">สร้างรหัสเพื่อให้บอทอ่านและบันทึกรายการของคุณ</p>}
    {pairing && <div className="backup-info"><div>
      <p>รันคำสั่งนี้ใน Discord ที่ติดตั้งบอท CoinKeeper</p>
      <p><code>/coin link code:{pairing.code}</code></p>
      <p>รหัสหมดอายุเวลา {new Date(pairing.expiresAt).toLocaleTimeString('th-TH')}</p>
    </div></div>}
    <div className="account-actions">
      {linked === false && <button type="button" className="secondary" disabled={busy} onClick={() => update('POST')}>
        {pairing ? 'สร้างรหัสใหม่' : 'สร้างรหัสเชื่อม Discord'}
      </button>}
      {(pairing || linked === null) && <button type="button" className="secondary" disabled={busy} onClick={() => update('GET')}>ตรวจสถานะ</button>}
      {linked === true && <button type="button" className="secondary" disabled={busy} onClick={() => {
        if (confirm('ยกเลิกการเชื่อมบัญชี Discord ใช่ไหม?')) void update('DELETE');
      }}>ยกเลิกการเชื่อม</button>}
    </div>
  </>;
}
