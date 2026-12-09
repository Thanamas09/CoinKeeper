import {getAuthenticatedUserId} from '../../../../src/server/auth';
import {createLinkCode, hasDiscordLink, unlinkDiscord} from '../../../../src/server/discord/link';

export const runtime = 'nodejs';

const headers = {'Cache-Control':'private, no-store'};

async function respond(request:Request, action:'status'|'issue'|'unlink') {
  if (action !== 'status' && request.headers.get('origin') !== new URL(request.url).origin) {
    return Response.json({error:'คำขอนี้ต้องส่งจากหน้า CoinKeeper'}, {status:403,headers});
  }
  try {
    const userId = await getAuthenticatedUserId();
    if (!userId) return Response.json({error:'กรุณาเข้าสู่ระบบ'}, {status:401,headers});
    if (action === 'status') return Response.json({linked:await hasDiscordLink(userId)}, {headers});
    if (action === 'issue') {
      if (await hasDiscordLink(userId)) {
        return Response.json({error:'เชื่อม Discord อยู่แล้ว กรุณายกเลิกการเชื่อมก่อน'}, {status:409,headers});
      }
      return Response.json(await createLinkCode(userId), {headers});
    }
    await unlinkDiscord(userId);
    return Response.json({linked:false}, {headers});
  } catch {
    return Response.json({error:'จัดการการเชื่อม Discord ไม่สำเร็จ กรุณาลองอีกครั้ง'}, {status:500,headers});
  }
}

export const GET = (request:Request) => respond(request,'status');
export const POST = (request:Request) => respond(request,'issue');
export const DELETE = (request:Request) => respond(request,'unlink');
