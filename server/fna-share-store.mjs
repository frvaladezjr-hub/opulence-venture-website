/**
 * Storage for "Send to Client" Financial Needs Analysis links.
 *
 * Answers are encrypted (AES-256-GCM) with a key derived from the link itself.
 * The database holds only a hash of the link, so stored answers cannot be read
 * without it. Opening a link also needs the last 4 digits of the client's cell.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const PREFIX = 'opulence:fna:v1:share:';
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const MAX_TRIES = 8;
const LOCK_SECONDS = 3600;
const hash = (label, token) => createHash('sha256').update(`${label}:${token}`).digest();

export const newToken = () => randomBytes(32).toString('base64url');
export const isToken = (t) => typeof t === 'string' && TOKEN_RE.test(t);
const keyFor = (token) => PREFIX + hash('id', token).toString('hex');

function seal(token, value) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', hash('key', token), iv);
  const ct = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}
function unseal(token, text) {
  const b = Buffer.from(text, 'base64');
  const d = createDecipheriv('aes-256-gcm', hash('key', token), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
}

// Saves only if nobody else saved since this copy was opened, and never after submission.
export const SAVE_LUA = `
if redis.call('EXISTS', KEYS[1]) == 0 then return -2 end
if redis.call('HGET', KEYS[1], 'status') ~= 'open' then return -1 end
if redis.call('HGET', KEYS[1], 'rev') ~= ARGV[1] then return 0 end
redis.call('HSET', KEYS[1], 'blob', ARGV[2])
return redis.call('HINCRBY', KEYS[1], 'rev', 1)
`;

export class ShareError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const gone = () => new ShareError(404, 'expired', 'This link has expired or is no longer available. Please ask your advisor for a new one.');
const done = () => new ShareError(410, 'submitted', 'This Financial Needs Analysis has already been submitted. Thank you.');

export async function createShare(store, record, expiresAt) {
  const token = newToken(), key = keyFor(token);
  await store(['HSET', key, 'status', 'open', 'rev', '1', 'blob', seal(token, record)]);
  await store(['EXPIREAT', key, Math.floor(expiresAt / 1000)]);
  return token;
}

export async function removeShare(store, token) { await store(['DEL', keyFor(token)]); }

export async function shareRev(store, token) {
  const [status, rev] = await store(['HMGET', keyFor(token), 'status', 'rev']);
  return { status, rev: Number(rev) || 0 };
}

export async function openShare(store, token, pin) {
  if (!isToken(token)) throw gone();
  const key = keyFor(token);
  const [status, rev, blob] = await store(['HMGET', key, 'status', 'rev', 'blob']);
  if (!status) throw gone();
  if (status !== 'open') throw done();
  const tries = await store(['INCR', key + ':tries']);
  if (tries === 1) await store(['EXPIRE', key + ':tries', LOCK_SECONDS]);
  if (tries > MAX_TRIES) throw new ShareError(429, 'locked', 'Too many tries. Please wait an hour and try again, or contact your advisor.');
  const record = unseal(token, blob);
  const a = hash('pin', String(pin || '')), b = hash('pin', record.pin);
  if (!timingSafeEqual(a, b)) throw new ShareError(401, 'pin', 'Those digits don’t match the cell phone number we have on file.');
  await store(['DEL', key + ':tries']);
  return { record, rev: Number(rev) };
}

export async function saveShare(store, token, pin, rev, data) {
  const { record } = await openShare(store, token, pin);
  const out = Number(await store(['EVAL', SAVE_LUA, 1, keyFor(token), String(rev), seal(token, { ...record, data })]));
  if (out === -2) throw gone();
  if (out === -1) throw done();
  if (out === 0) throw new ShareError(409, 'conflict', 'This form was changed in another window.');
  return out;
}

// Erases the answers and leaves a "submitted" marker until the link would have expired.
export async function finishShare(store, token) {
  const key = keyFor(token);
  await store(['HSET', key, 'status', 'submitted']);
  await store(['HDEL', key, 'blob']);
}
