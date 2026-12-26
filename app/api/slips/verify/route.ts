import { getAuthenticatedUserId } from '../../../../src/server/auth';

export const runtime = 'nodejs';

const MAX_SLIP_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const headers = { 'Cache-Control': 'private, no-store' };

type NormalizedSlip = {
  provider: 'easyslip' | 'slipok';
  transRef: string;
  amount: number; // satang
  date: string; // YYYY-MM-DD
  counterparty?: string;
};

function toBangkokDate(timestamp?: string): string {
  const date = timestamp ? new Date(timestamp) : new Date();
  const valid = Number.isFinite(date.getTime()) ? date : new Date();
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(valid);
}

async function verifyWithEasySlip(file: File, apiKey: string): Promise<NormalizedSlip> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const base64 = `data:${file.type};base64,${buffer.toString('base64')}`;
  const res = await fetch('https://api.easyslip.com/v2/verify/bank', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ base64, checkDuplicate: true }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success || !body?.data) {
    throw new Error(body?.error?.message || 'ตรวจสอบสลิปผ่าน EasySlip ไม่สำเร็จ');
  }
  const amountBaht = Number(body.data.amountInSlip ?? body.data.rawSlip?.amount?.amount);
  if (!Number.isFinite(amountBaht) || amountBaht <= 0) {
    throw new Error('ไม่พบจำนวนเงินที่ถูกต้องในสลิป');
  }
  return {
    provider: 'easyslip',
    transRef: String(body.data.rawSlip?.transRef ?? ''),
    amount: Math.round(amountBaht * 100),
    date: toBangkokDate(body.data.rawSlip?.date),
    counterparty:
      body.data.rawSlip?.receiver?.account?.name?.th ||
      body.data.rawSlip?.receiver?.account?.name?.en ||
      undefined,
  };
}

async function verifyWithSlipOk(file: File, branchId: string, apiKey: string): Promise<NormalizedSlip> {
  const form = new FormData();
  form.append('files', file, file.name || 'slip.jpg');
  const res = await fetch(`https://api.slipok.com/api/line/apikey/${encodeURIComponent(branchId)}`, {
    method: 'POST',
    headers: { 'x-authorization': apiKey },
    body: form,
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success || !body?.data) {
    throw new Error(body?.message || 'ตรวจสอบสลิปผ่าน SlipOK ไม่สำเร็จ');
  }
  const amountBaht = Number(body.data.amount);
  if (!Number.isFinite(amountBaht) || amountBaht <= 0) {
    throw new Error('ไม่พบจำนวนเงินที่ถูกต้องในสลิป');
  }
  return {
    provider: 'slipok',
    transRef: String(body.data.transRef ?? ''),
    amount: Math.round(amountBaht * 100),
    date: toBangkokDate(body.data.transTimestamp),
    counterparty: body.data.receiver?.displayName || body.data.receiver?.name || undefined,
  };
}

/**
 * Verifies a Thai bank e-slip via EasySlip v2 or SlipOK without storing the raw image (PDPA-friendly).
 */
export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'คำขอมาจากเว็บไซต์อื่น' }, { status: 403, headers });
  }

  const easySlipKey = process.env.EASYSLIP_API_KEY;
  const slipOkBranch = process.env.SLIPOK_BRANCH_ID;
  const slipOkKey = process.env.SLIPOK_API_KEY;
  if (!easySlipKey && (!slipOkBranch || !slipOkKey)) {
    return Response.json(
      {
        error:
          'ยังไม่ได้ตั้งค่า API ตรวจสลิป (EASYSLIP_API_KEY หรือ SLIPOK_BRANCH_ID + SLIPOK_API_KEY)',
      },
      { status: 503, headers },
    );
  }

  const userId = await getAuthenticatedUserId();
  if (!userId) {
    return Response.json({ error: 'กรุณาเข้าสู่ระบบก่อนตรวจสอบสลิป' }, { status: 401, headers });
  }

  const formData = await request.formData().catch(() => null);
  const file = formData?.get('file');
  if (!(file instanceof File)) {
    return Response.json({ error: 'กรุณาแนบไฟล์รูปสลิป' }, { status: 400, headers });
  }
  if (!ALLOWED_MIME.has(file.type)) {
    return Response.json({ error: 'รองรับเฉพาะไฟล์ JPG, PNG หรือ WebP' }, { status: 415, headers });
  }
  if (file.size === 0 || file.size > MAX_SLIP_BYTES) {
    return Response.json({ error: 'ขนาดไฟล์สลิปต้องไม่เกิน 5 MB' }, { status: 413, headers });
  }

  try {
    const slip = easySlipKey
      ? await verifyWithEasySlip(file, easySlipKey)
      : await verifyWithSlipOk(file, slipOkBranch!, slipOkKey!);
    return Response.json(slip, { headers });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'ตรวจสอบสลิปไม่สำเร็จ' },
      { status: 422, headers },
    );
  }
}
