import {after} from 'next/server';
import {handleInteraction, type Interaction} from '../../../../src/server/discord/interactions';
import {verifyDiscordRequest} from '../../../../src/server/discord/signature';
import {message, type Message} from '../../../../src/server/discord/views';

export const runtime = 'nodejs';
export const maxDuration = 20;
const EPHEMERAL = 1 << 6;

async function editOriginal(interaction:Interaction, body:Message) {
  const endpoint = 'https://discord.com/api/v10/webhooks/'+interaction.application_id+
    '/'+encodeURIComponent(interaction.token)+'/messages/@original';
  for (let attempt=0; attempt<3; attempt++) {
    const result = await fetch(endpoint,{
      method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
    });
    if (result.ok) return;
    if (result.status !== 404 || attempt === 2) break;
    await new Promise(resolve=>setTimeout(resolve,250));
  }
  console.error('Discord interaction response could not be updated');
}

function ephemeral(content:string) {
  return Response.json({type:4,data:{...message(content),flags:EPHEMERAL}});
}

export async function POST(request:Request) {
  const key = process.env.DISCORD_PUBLIC_KEY;
  const appId = process.env.DISCORD_APPLICATION_ID;
  if (!key || !appId) return new Response('Discord is not configured',{status:503});

  const raw = new Uint8Array(await request.arrayBuffer());
  if (!verifyDiscordRequest(raw,request.headers.get('x-signature-ed25519'),
    request.headers.get('x-signature-timestamp'),key)) {
    return new Response('Invalid signature',{status:401});
  }

  let interaction:Interaction;
  try { interaction = JSON.parse(new TextDecoder().decode(raw)); }
  catch { return new Response('Invalid body',{status:400}); }

  if (!interaction || (interaction.application_id && interaction.application_id !== appId)) {
    return new Response('Invalid application',{status:401});
  }
  if (interaction.type === 1) return Response.json({type:1});
  if (interaction.application_id !== appId ||
      typeof interaction.id !== 'string' || !/^\d{17,20}$/.test(interaction.id) ||
      typeof interaction.token !== 'string' || !interaction.token || interaction.token.length > 512) {
    return new Response('Invalid interaction',{status:400});
  }

  const result = handleInteraction(interaction);
  if (!result) return ephemeral('เมนูหมดอายุหรือคำสั่งไม่ถูกต้อง ลองเปิด /coin menu อีกครั้ง');
  if (typeof result !== 'function') return Response.json(result);

  after(async () => {
    let reply:Message;
    try { reply = await result(); }
    catch {
      console.error('CoinKeeper could not process a Discord interaction');
      reply = message('ติดต่อ CoinKeeper ไม่สำเร็จ กรุณาลองอีกครั้ง');
    }
    try { await editOriginal(interaction,reply); }
    catch { console.error('Discord interaction response could not be sent'); }
  });

  return interaction.type === 3
    ? Response.json({type:6})
    : Response.json({type:5,data:{flags:EPHEMERAL}});
}
