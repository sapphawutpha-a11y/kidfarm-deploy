// Run: node tests/cloud.test.mjs  — tests cloud/api.js against an in-memory SQLite D1 shim
import assert from 'node:assert';
import fs from 'node:fs';
import { handle } from '../cloud/api.js';
import { makeD1 } from '../cloud/d1shim.mjs';

const env = { DB: makeD1(fs.readFileSync(new URL('../cloud/schema.sql', import.meta.url), 'utf8')) };
const BASE = 'https://farm.example.com';
let pass = 0, fail = 0;
async function test(name, fn) { try { await fn(); pass++; console.log('  ok  ', name); } catch (e) { fail++; console.log('  FAIL', name, '\n      ', e.message); } }
let now = Date.UTC(2026, 11, 18);
async function call(method, path, body, cookie, extraHeaders = {}) {
  const headers = Object.assign({}, extraHeaders);
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (cookie) headers.cookie = cookie;
  const res = await handle(new Request(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), env, now);
  const sc = res.headers.get('set-cookie');
  return { status: res.status, body: await res.json(), cookie: sc ? sc.split(';')[0] : null, rawCookie: sc };
}
const save = day => JSON.stringify({ app: 'mae-ploy-chicken', saveVersion: 2, savedAt: 'x', state: { time: { day }, player: { money: 1 } } });

await test('health', async () => { assert.strictEqual((await call('GET', '/api/health')).status, 200); });
let ck;
await test('register validates input', async () => {
  assert.strictEqual((await call('POST', '/api/register', { username: 'A!', password: '12345678' })).body.error, 'bad_user');
  assert.strictEqual((await call('POST', '/api/register', { username: 'ploy', password: 'short' })).body.error, 'bad_pass');
});
await test('register -> session cookie HttpOnly Secure; duplicate rejected (case-insensitive)', async () => {
  const r = await call('POST', '/api/register', { username: 'Ploy_1', password: 'chicken123' });
  assert.strictEqual(r.status, 201); ck = r.cookie;
  assert.match(r.rawCookie, /HttpOnly/); assert.match(r.rawCookie, /Secure/); assert.match(r.rawCookie, /SameSite=Lax/);
  assert.strictEqual((await call('POST', '/api/register', { username: 'PLOY_1', password: 'chicken123' })).status, 409);
});
await test('password not stored in plain text', async () => {
  const row = await env.DB.prepare('SELECT pass_hash FROM users WHERE username = ?').bind('ploy_1').first();
  assert.ok(row.pass_hash && !row.pass_hash.includes('chicken123'));
});
await test('me with cookie / without', async () => {
  assert.strictEqual((await call('GET', '/api/me', undefined, ck)).body.user.username, 'ploy_1');
  assert.strictEqual((await call('GET', '/api/me')).status, 401);
});
await test('save: empty -> put rev0 -> rev1; stale rev -> 409; correct rev -> 2', async () => {
  const g = await call('GET', '/api/save', undefined, ck); assert.strictEqual(g.body.rev, 0); assert.strictEqual(g.body.data, null);
  const p1 = await call('PUT', '/api/save', { baseRev: 0, data: save(5) }, ck); assert.strictEqual(p1.body.rev, 1);
  const again = await call('PUT', '/api/save', { baseRev: 0, data: save(6) }, ck); assert.strictEqual(again.status, 409);
  const stale = await call('PUT', '/api/save', { baseRev: 7, data: save(6) }, ck); assert.strictEqual(stale.status, 409); assert.strictEqual(stale.body.rev, 1);
  const p2 = await call('PUT', '/api/save', { baseRev: 1, data: save(6) }, ck); assert.strictEqual(p2.body.rev, 2);
  const g2 = await call('GET', '/api/save', undefined, ck); assert.strictEqual(JSON.parse(g2.body.data).state.time.day, 6);
});
await test('save rejects junk and requires auth', async () => {
  assert.strictEqual((await call('PUT', '/api/save', { baseRev: 2, data: '{"x":1}' }, ck)).body.error, 'bad_save');
  assert.strictEqual((await call('PUT', '/api/save', { baseRev: 2, data: save(1) })).status, 401);
});
await test('users cannot read each other’s saves', async () => {
  const r = await call('POST', '/api/register', { username: 'other', password: 'password99' });
  const g = await call('GET', '/api/save', undefined, r.cookie); assert.strictEqual(g.body.data, null);
});
await test('cross-origin POST blocked', async () => {
  assert.strictEqual((await call('POST', '/api/login', { username: 'ploy_1', password: 'chicken123' }, null, { origin: 'https://evil.example' })).status, 403);
});
await test('login wrong password -> 401; lockout after 10 fails; unlock after 15 min', async () => {
  for (let i = 0; i < 10; i++) assert.strictEqual((await call('POST', '/api/login', { username: 'ploy_1', password: 'wrongpass' })).status, 401);
  assert.strictEqual((await call('POST', '/api/login', { username: 'ploy_1', password: 'chicken123' })).status, 429);
  now += 16 * 60 * 1000;
  const ok = await call('POST', '/api/login', { username: 'ploy_1', password: 'chicken123' }); assert.strictEqual(ok.status, 200); ck = ok.cookie;
});
await test('logout invalidates session', async () => {
  await call('POST', '/api/logout', {}, ck);
  assert.strictEqual((await call('GET', '/api/me', undefined, ck)).status, 401);
});
await test('session expires after 30 days', async () => {
  const r = await call('POST', '/api/login', { username: 'other', password: 'password99' });
  now += 31 * 864e5;
  assert.strictEqual((await call('GET', '/api/me', undefined, r.cookie)).status, 401);
});
await test('recovery code: register returns code, reset-password works and rotates code', async () => {
  const reg = await call('POST', '/api/register', { username: 'rec_user', password: 'oldpassword1' }, null, { 'cf-connecting-ip': '10.0.0.1' });
  assert.strictEqual(reg.status, 201);
  const code = reg.body.recoveryCode;
  assert.match(code, /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.strictEqual((await call('POST', '/api/reset-password', { username: 'rec_user', recoveryCode: 'AAAA-BBBB-CCCC', newPassword: 'newpassword2' })).status, 401);
  const rst = await call('POST', '/api/reset-password', { username: 'rec_user', recoveryCode: code, newPassword: 'newpassword2' });
  assert.strictEqual(rst.status, 200);
  assert.ok(rst.body.recoveryCode && rst.body.recoveryCode !== code);
  assert.strictEqual((await call('POST', '/api/login', { username: 'rec_user', password: 'oldpassword1' })).status, 401);
  assert.strictEqual((await call('POST', '/api/login', { username: 'rec_user', password: 'newpassword2' })).status, 200);
  const rg2 = await call('POST', '/api/recovery-code', {}, rst.cookie);
  assert.strictEqual(rg2.status, 200);
  assert.ok(rg2.body.recoveryCode && rg2.body.recoveryCode !== rst.body.recoveryCode);
});
await test('turnstile guard blocks register when secret configured without token', async () => {
  const res = await handle(new Request(BASE + '/api/register', {
    method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.0.0.9' },
    body: JSON.stringify({ username: 'turn_u', password: 'password123' }),
  }), { DB: env.DB, TURNSTILE_SECRET: 'test-secret' }, now);
  assert.strictEqual(res.status, 403);
});
await test('register rate limit blocks after 5 per IP per hour (20 consecutive attempts)', async () => {
  let okN = 0, blockedN = 0;
  for (let i = 0; i < 20; i++) {
    const r = await call('POST', '/api/register', { username: 'spam_' + i, password: 'password123' }, null, { 'cf-connecting-ip': '192.0.2.55' });
    if (r.status === 201) okN++;
    else if (r.status === 429 && r.body.error === 'rate_limited') blockedN++;
  }
  assert.strictEqual(okN, 5);
  assert.strictEqual(blockedN, 15);
});
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
