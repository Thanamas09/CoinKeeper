import {createHash, randomBytes} from 'node:crypto';
import {getAdminClient} from '../supabase-admin';

const LINK_CODE_PATTERN = /^[0-9a-f]{24}$/;

function digest(code:string) {
  return createHash('sha256').update(code).digest('hex');
}

export async function linkedUserId(discordUserId:string):Promise<string|null> {
  const {data,error} = await getAdminClient().from('discord_links').select('user_id')
    .eq('discord_user_id',discordUserId).maybeSingle();
  if (error) throw Error('Could not look up the linked Discord account');
  return data?.user_id ?? null;
}

export async function hasDiscordLink(userId:string):Promise<boolean> {
  const {data,error} = await getAdminClient().from('discord_links').select('user_id')
    .eq('user_id',userId).maybeSingle();
  if (error) throw Error('Could not look up the linked Discord account');
  return data !== null;
}

export async function createLinkCode(userId:string) {
  const code = randomBytes(12).toString('hex');
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
  const {error} = await getAdminClient().from('discord_link_codes').upsert({
    user_id:userId, code_digest:digest(code), expires_at:expiresAt,
  });
  if (error) throw Error('Could not generate the Discord link code');
  return {code,expiresAt};
}

export async function redeemLinkCode(discordUserId:string, enteredCode:string) {
  const code = enteredCode.trim().toLowerCase();
  if (!LINK_CODE_PATTERN.test(code)) return 'invalid';
  const {data,error} = await getAdminClient().rpc('redeem_discord_link_code',{
    p_digest:digest(code), p_discord_user_id:discordUserId,
  });
  if (error) throw Error('Could not redeem the Discord link code');
  if (data !== 'linked' && data !== 'invalid' && data !== 'already_linked') {
    throw Error('Unexpected response to Discord link code');
  }
  return data;
}

export async function unlinkDiscord(userId:string) {
  const {error} = await getAdminClient().rpc('unlink_discord_account',{p_user_id:userId});
  if (error) throw Error('Could not unlink the Discord account');
}
