import { getAuthenticatedUserId } from '../../../src/server/auth';
import { InvalidLedgerError, LedgerConflictError, loadLedger, saveLedger } from '../../../src/server/ledger';

const noStore = { 'Cache-Control': 'private, no-store' };

function response(body: unknown, status = 200) {
  return Response.json(body, { status, headers: noStore });
}

export async function GET() {
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return response({ error: 'กรุณาเข้าสู่ระบบ' }, 401);
    return response(await loadLedger(userId));
  } catch {
    return response({ error: 'โหลดสมุดบัญชีออนไลน์ไม่สำเร็จ' }, 500);
  }
}

export async function PUT(request: Request) {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return response({ error: 'ข้อมูลต้องอยู่ในรูปแบบ JSON' }, 415);
  }
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) {
    return response({ error: 'คำขอมาจากเว็บไซต์อื่น' }, 403);
  }

  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return response({ error: 'กรุณาเข้าสู่ระบบ' }, 401);

    const input = await request.json().catch(() => null);
    if (!input || !Number.isSafeInteger(input.revision) || input.revision < 0) {
      return response({ error: 'ข้อมูลหรือหมายเลขเวอร์ชันไม่ถูกต้อง' }, 400);
    }
    return response({ revision: await saveLedger(userId, input.data, input.revision) });
  } catch (error) {
    if (error instanceof InvalidLedgerError) return response({ error: error.message }, 400);
    if (error instanceof LedgerConflictError) return response({ error: error.message }, 409);
    return response({ error: 'บันทึกสมุดบัญชีออนไลน์ไม่สำเร็จ' }, 500);
  }
}
