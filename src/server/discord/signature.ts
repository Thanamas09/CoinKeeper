import {createPublicKey, verify} from 'node:crypto';

const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100','hex');

export function verifyDiscordRequest(
  body:Uint8Array, signature:string|null, timestamp:string|null, publicKey:string, now = Date.now(),
) {
  if (!signature || !/^[0-9a-f]{128}$/i.test(signature) ||
      !timestamp || !/^\d{10}$/.test(timestamp) ||
      !/^[0-9a-f]{64}$/i.test(publicKey) ||
      Math.abs(now - Number(timestamp) * 1000) > 300_000) return false;

  const key = createPublicKey({
    key:Buffer.concat([ED25519_SPKI_PREFIX,Buffer.from(publicKey,'hex')]),
    format:'der', type:'spki',
  });
  return verify(
    null, Buffer.concat([Buffer.from(timestamp,'utf8'),body]),
    key, Buffer.from(signature,'hex'),
  );
}
