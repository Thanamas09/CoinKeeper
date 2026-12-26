import { useEffect, useRef, useState } from 'react';
import { CloudRequestError, readCloudData, writeCloudData } from './cloud';
import { initial, readData, validate, writeData, type Data } from './data';

type Options = {
  demo: boolean;
  cloud: boolean;
  authPending: boolean;
  demoSource: unknown;
};

export function useLedger({ demo, cloud, authPending, demoSource }: Options) {
  const revision = useRef<number | undefined>(undefined);
  const inFlight = useRef(false);
  const [conflict, setConflict] = useState(false);
  const [data, setData] = useState<Data>(() => (demo ? validate(demoSource) : initial));
  const [ready, setReady] = useState(demo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (demo || (!cloud && authPending)) return;
    let active = true;
    const source = cloud
      ? readCloudData()
      : readData().then(localData => ({ data: localData, revision: undefined }));
    source
      .then(result => {
        if (!active) return;
        revision.current = result.revision;
        setData(result.data);
        setReady(true);
      })
      .catch(err => {
        if (active) {
          setError(
            cloud
              ? (err as Error).message
              : 'เปิดฐานข้อมูลไม่ได้ กรุณาอนุญาตการจัดเก็บข้อมูลของเบราว์เซอร์แล้วรีเฟรช',
          );
        }
      });
    return () => {
      active = false;
    };
  }, [demo, cloud, authPending]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  async function refreshCloud(onDone?: () => void) {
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
      onDone?.();
      setNotice('โหลดข้อมูลล่าสุดแล้ว');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function save(
    next: Data,
    onError: (message: string) => void = setError,
    defaultNotice?: string,
  ) {
    if (inFlight.current || !ready || conflict || (!demo && authPending)) return false;
    inFlight.current = true;
    setBusy(true);
    try {
      const normalized = validate(next);
      if (cloud) {
        if (revision.current === undefined) throw Error('กรุณาโหลดข้อมูลคลาวด์ก่อนบันทึก');
        revision.current = await writeCloudData(normalized, revision.current);
      } else if (!demo) {
        await writeData(normalized, data);
      }
      setData(normalized);
      setError('');
      if (defaultNotice) setNotice(defaultNotice);
      return true;
    } catch (err) {
      if (err instanceof CloudRequestError && err.status === 409) {
        setConflict(true);
        onError(
          'ข้อมูลเปลี่ยนจากอีกอุปกรณ์หรือ Discord แล้ว กรุณาปิดแบบฟอร์มและโหลดข้อมูลล่าสุดจากเมนูบัญชีคลาวด์ จากนั้นลองบันทึกอีกครั้ง',
        );
      } else {
        onError((err as Error).message || 'บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง');
      }
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return {
    data,
    ready,
    busy,
    conflict,
    error,
    setError,
    notice,
    setNotice,
    save,
    refreshCloud,
  };
}
