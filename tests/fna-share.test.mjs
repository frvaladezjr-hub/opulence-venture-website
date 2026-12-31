import test from 'node:test';
import assert from 'node:assert/strict';
import { memRedis } from './helpers-redis.mjs';
Object.assign(process.env, { RESEND_API_KEY: 'test', KV_REST_API_URL: 'https://kv.test', KV_REST_API_TOKEN: 't', AGENT_ACCESS_CODE: '2468', AGENT_SESSION_SECRET: 'x'.repeat(40) });
let redis, sent, failMail;
globalThis.fetch = async (url, o) => {
  const body = JSON.parse(o.body);
  if (String(url).startsWith('https://kv.test')) return { ok: true, json: async () => ({ result: await redis(body) }) };
  if (failMail) return { ok: false, status: 500, text: async () => 'no' };
  sent.push(body); return { ok: true, json: async () => ({}) };
};
const { default: share } = await import('../api/fna-share.mjs');
const { default: agent } = await import('../api/agent-resources.mjs');
const { default: fna } = await import('../api/fna.mjs');
const headers = { host: 'opulenceventuregroup.com', origin: 'https://opulenceventuregroup.com', 'content-type': 'application/json' };
const call = async (h, body, extra) => {
  const r = { h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await h({ method: 'POST', headers: { ...headers, ...extra }, body, url: '/' }, r); return r;
};
const form = (x = {}) => ({ f: { 'client.firstName': 'Jane', 'client.lastName': 'Doe', 'client.email': 'jane@example.com', 'client.cellPhone': '(408) 555-0142', 'next.agent': 'Frank', 'next.agentEmail': 'frank@example.com', 'next.notes': 'SECRETNOTE', 'client.income': '$91,234', ...x }, r: {} });
const reset = () => { redis = memRedis(); sent = []; failMail = false; };
const signIn = async () => ({ cookie: (await call(agent, { code: '2468' })).h['Set-Cookie'].split(';')[0] });
const sendForm = async (b = {}) => call(share, { action: 'send', data: form(), ...b }, await signIn());

test('only signed-in agents can send', async () => {
  reset(); const r = await call(share, { action: 'send', data: form() });
  assert.equal(r.code, 401); assert.equal(sent.length, 0);
});
test('send emails client, copies agent, hides notes, stores only encrypted answers', async () => {
  reset(); const r = await sendForm();
  assert.equal(r.code, 200); assert.equal(r.body.emailed, true);
  assert.deepEqual(sent[0].to, ['jane@example.com']); assert.deepEqual(sent[0].cc, ['frank@example.com']);
  assert.ok(sent[0].html.includes(r.body.url)); assert.ok(!sent[0].html.includes('0142'));
  const dump = JSON.stringify([...redis.m].map(([k, v]) => [k, v instanceof Map ? [...v] : v]));
  for (const s of ['91,234', 'jane@', 'SECRETNOTE', r.body.token]) assert.ok(!dump.includes(s), s);
  const o = await call(share, { action: 'open', token: r.body.token, pin: '0142' });
  assert.equal(o.body.data.f['client.income'], '$91,234'); assert.ok(!JSON.stringify(o.body).includes('SECRETNOTE'));
});
test('wrong digits are refused and then locked', async () => {
  reset(); const { token } = (await sendForm()).body;
  for (let i = 0; i < 8; i++) assert.equal((await call(share, { action: 'open', token, pin: '1111' })).code, 401);
  assert.equal((await call(share, { action: 'open', token, pin: '0142' })).code, 429);
  assert.equal((await call(share, { action: 'open', token: 'a'.repeat(43), pin: '0142' })).code, 404);
});
test('client saves, stale copies conflict, resend never discards client answers', async () => {
  reset(); const { token } = (await sendForm()).body;
  const s = (rev, x) => call(share, { action: 'save', token, pin: '0142', rev, data: form(x) });
  assert.equal((await s(1, { 'ret.retireAge': '62' })).body.rev, 2);
  assert.equal((await s(1, {})).code, 409);
  assert.equal((await call(share, { action: 'open', token, pin: '0142' })).body.data.f['ret.retireAge'], '62');
  assert.equal((await sendForm({ previous: token })).body.code, 'started');
});
test('resend before the client starts replaces the old link', async () => {
  reset(); const a = (await sendForm()).body.token, b = (await sendForm({ previous: a })).body.token;
  assert.equal((await call(share, { action: 'open', token: a, pin: '0142' })).code, 404);
  assert.equal((await call(share, { action: 'open', token: b, pin: '0142' })).code, 200);
});
test('email failure still returns a usable link', async () => {
  reset(); const h = await signIn(); failMail = true;
  const r = await call(share, { action: 'send', data: form() }, h);
  assert.equal(r.code, 200); assert.equal(r.body.emailed, false); assert.ok(r.body.url);
});
test('client submission restores notes for the office, closes the link and erases answers', async () => {
  reset(); const { token } = (await sendForm()).body; sent = [];
  const body = () => ({ client: { firstName: 'Jane', lastName: 'Doe', email: 'jane@example.com', cell: '4085550142' }, sections: [], data: { data: form({ 'next.notes': '' }) }, share: { token, pin: '0142' } });
  assert.equal((await call(fna, body())).code, 200); assert.ok(sent[0].html.includes('SECRETNOTE'));
  assert.equal((await call(share, { action: 'open', token, pin: '0142' })).code, 410);
  assert.equal((await call(share, { action: 'save', token, pin: '0142', rev: 1, data: form() })).code, 410);
  assert.ok(![...redis.m.values()].some((v) => v instanceof Map && v.has('blob')));
  assert.equal((await call(fna, body())).code, 409); assert.equal(sent.length, 1);
});
test('failed office delivery keeps the link open', async () => {
  reset(); const { token } = (await sendForm()).body; failMail = true;
  assert.equal((await call(fna, { client: { firstName: 'J', lastName: 'D', email: 'j@e.com', cell: '1' }, share: { token, pin: '0142' } })).code, 502);
  assert.equal((await call(share, { action: 'open', token, pin: '0142' })).code, 200);
});
