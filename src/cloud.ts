import { validate, type Data } from './data';

export class CloudRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function cloudRequest<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    cache: 'no-store',
    ...(body === undefined ? {} : {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || result === null) {
    throw new CloudRequestError(result?.error || 'ติดต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองอีกครั้ง', response.status);
  }
  return result as T;
}

export async function readCloudData() {
  const { data, revision } = await cloudRequest<{ data: Data; revision: number }>('/api/ledger');
  if (!Number.isSafeInteger(revision) || revision < 0) throw Error('ข้อมูลรุ่นจากเซิร์ฟเวอร์ไม่ถูกต้อง');
  return { data: validate(data), revision };
}

export async function writeCloudData(data: Data, revision: number) {
  const result = await cloudRequest<{ revision: number }>('/api/ledger', 'PUT', { data, revision });
  return result.revision;
}
