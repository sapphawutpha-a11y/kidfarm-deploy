/* Cloudflare Pages Function: account + cloud save API (Phase 3.4).
 * Binding: D1 database as env.DB (see wrangler.toml). Routes:
 *   GET  /api/health            -> { ok }
 *   POST /api/register {username,password}
 *   POST /api/login    {username,password}
 *   POST /api/logout
 *   GET  /api/me                -> { user } | 401
 *   GET  /api/save              -> { rev, data|null, updatedAt }
 *   PUT  /api/save  {baseRev, data} -> { rev } | 409 { rev, updatedAt }
 * Passwords: PBKDF2-SHA256 (100k iterations, per-user salt). Sessions: random 32-byte token in an HttpOnly cookie,
 * only its SHA-256 is stored. Login lockout: 10 failures / 15 min per username and per IP. */

const ITER = 100000;                   // Workers PBKDF2 limit is 100k
const SESSION_DAYS = 30;
const LOCK_FAILS = 10, LOCK_MS = 15 * 60 * 1000;
const REG_MAX = 5, REG_MS = 60 * 60 * 1000;
const MAX_SAVE_BYTES = 1_500_000;
const USER_RE = /^[a-z0-9_]{3,20}$/;
const COOKIE = 'mpsid';
const REC_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, headers) });
}
const err = (code, status) => json({ error: code }, status);

async function pbkdf2(password, saltBytes, iter) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations: iter }, key, 256);
  return b64(bits);
}
async function sha256(s) { return b64(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function getCookie(req, name) {
  const h = req.headers.get('cookie') || '';
  for (const part of h.split(';')) { const [k, ...v] = part.trim().split('='); if (k === name) return v.join('='); }
  return null;
}
function sessionCookie(token, maxAgeSec, secure) {
  return `${COOKIE}=${token}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure ? '; Secure' : ''}`;
}
async function readBody(req) {
  const ct = req.headers.get('content-type') || '';
  if (!ct.includes('application/json')) return null;
  const txt = await req.text();
  if (txt.length > MAX_SAVE_BYTES + 1024) return { __tooBig: true };
  try { return JSON.parse(txt); } catch { return null; }
}

async function attemptsBlocked(DB, keys, now) {
  for (const k of keys) {
    const r = await DB.prepare('SELECT fails, first_at FROM login_attempts WHERE key = ?').bind(k).first();
    if (r && now - r.first_at < LOCK_MS && r.fails >= LOCK_FAILS) return true;
  }
  return false;
}
async function recordFail(DB, keys, now) {
  for (const k of keys) {
    const r = await DB.prepare('SELECT fails, first_at FROM login_attempts WHERE key = ?').bind(k).first();
    if (!r || now - r.first_at >= LOCK_MS) await DB.prepare('INSERT OR REPLACE INTO login_attempts (key, fails, first_at) VALUES (?, 1, ?)').bind(k, now).run();
    else await DB.prepare('UPDATE login_attempts SET fails = fails + 1 WHERE key = ?').bind(k).run();
  }
}
async function clearFails(DB, keys) { for (const k of keys) await DB.prepare('DELETE FROM login_attempts WHERE key = ?').bind(k).run(); }

function genRecoveryCode() {
  const b = new Uint8Array(12); crypto.getRandomValues(b);
  let s = ''; for (let i = 0; i < 12; i++) s += REC_ALPHA[b[i] % REC_ALPHA.length];
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}
const normRecovery = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
async function makeRecoveryHash(code) {
  const salt = new Uint8Array(16); crypto.getRandomValues(salt);
  const hash = await pbkdf2(normRecovery(code), salt, ITER);
  return { hash, salt: b64(salt) };
}
async function regBlocked(DB, ip, now) {
  const r = await DB.prepare('SELECT fails, first_at FROM login_attempts WHERE key = ?').bind('reg_ip:' + ip).first();
  return !!(r && now - r.first_at < REG_MS && r.fails >= REG_MAX);
}
async function recordReg(DB, ip, now) {
  const k = 'reg_ip:' + ip;
  const r = await DB.prepare('SELECT fails, first_at FROM login_attempts WHERE key = ?').bind(k).first();
  if (!r || now - r.first_at >= REG_MS) await DB.prepare('INSERT OR REPLACE INTO login_attempts (key, fails, first_at) VALUES (?, 1, ?)').bind(k, now).run();
  else await DB.prepare('UPDATE login_attempts SET fails = fails + 1 WHERE key = ?').bind(k).run();
}
async function verifyTurnstile(secret, token, ip) {
  if (!token || typeof token !== 'string') return false;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token, remoteip: ip || '' }),
    });
    const d = await res.json();
    return !!(d && d.success);
  } catch { return false; }
}

async function newSession(DB, userId, now, secure) {
  const raw = new Uint8Array(32); crypto.getRandomValues(raw);
  const token = b64(raw).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' }[c]));
  await DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), userId, now + SESSION_DAYS * 864e5).run();
  await DB.prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at < ?').bind(userId, now).run();
  return sessionCookie(token, SESSION_DAYS * 86400, secure);
}
async function currentUser(DB, req, now) {
  const token = getCookie(req, COOKIE); if (!token) return null;
  const row = await DB.prepare('SELECT u.id, u.username, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?').bind(await sha256(token)).first();
  if (!row || row.expires_at < now) return null;
  return { id: row.id, username: row.username };
}

export async function handle(req, env, now = Date.now()) {
  const DB = env.DB;
  if (!DB) return err('no_db', 500);
  const url = new URL(req.url);
  const route = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
  const secure = url.protocol === 'https:';
  const m = req.method;
  // CSRF: state-changing requests must be same-origin JSON
  if (m !== 'GET') {
    const origin = req.headers.get('origin');
    if (origin && origin !== url.origin) return err('bad_origin', 403);
  }
  try {
    if (route === 'health' && m === 'GET') return json({ ok: true });

    if ((route === 'register' || route === 'login') && m === 'POST') {
      const body = await readBody(req);
      if (!body || body.__tooBig) return err('bad_request', 400);
      const username = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!USER_RE.test(username)) return err('bad_user', 400);
      if (password.length < 8 || password.length > 72) return err('bad_pass', 400);
      const ip = req.headers.get('cf-connecting-ip') || 'unknown';
      const keys = ['u:' + username, 'ip:' + ip];
      if (route === 'register') {
        if (await regBlocked(DB, ip, now)) return err('rate_limited', 429);
        if (env.TURNSTILE_SECRET && !(await verifyTurnstile(env.TURNSTILE_SECRET, body.turnstileToken, ip))) return err('turnstile_failed', 403);
        const exists = await DB.prepare('SELECT id FROM users WHERE username = ?').bind(username).first();
        if (exists) return err('exists', 409);
        const salt = new Uint8Array(16); crypto.getRandomValues(salt);
        const hash = await pbkdf2(password, salt, ITER);
        const recoveryCode = genRecoveryCode(), rec = await makeRecoveryHash(recoveryCode);
        const r = await DB.prepare('INSERT INTO users (username, pass_hash, pass_salt, pass_iter, recovery_hash, recovery_salt, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(username, hash, b64(salt), ITER, rec.hash, rec.salt, new Date(now).toISOString()).run();
        await recordReg(DB, ip, now);
        const id = r.meta && r.meta.last_row_id;
        const cookie = await newSession(DB, id, now, secure);
        return json({ user: { username }, recoveryCode }, 201, { 'set-cookie': cookie });
      }
      if (await attemptsBlocked(DB, keys, now)) return err('locked', 429);
      const u = await DB.prepare('SELECT id, username, pass_hash, pass_salt, pass_iter FROM users WHERE username = ?').bind(username).first();
      const hash = await pbkdf2(password, u ? unb64(u.pass_salt) : new Uint8Array(16), u ? u.pass_iter : ITER); // constant work
      if (!u || !timingSafeEqual(hash, u.pass_hash)) { await recordFail(DB, keys, now); return err('invalid', 401); }
      await clearFails(DB, ['u:' + username]);
      const cookie = await newSession(DB, u.id, now, secure);
      return json({ user: { username: u.username } }, 200, { 'set-cookie': cookie });
    }

    if (route === 'reset-password' && m === 'POST') {
      const body = await readBody(req);
      if (!body || body.__tooBig) return err('bad_request', 400);
      const username = String(body.username || '').trim().toLowerCase();
      const code = normRecovery(body.recoveryCode);
      const newPass = String(body.newPassword || '');
      if (!USER_RE.test(username)) return err('bad_user', 400);
      if (newPass.length < 8 || newPass.length > 72) return err('bad_pass', 400);
      if (code.length !== 12) return err('bad_recovery', 400);
      const ip = req.headers.get('cf-connecting-ip') || 'unknown';
      const keys = ['u:' + username, 'ip:' + ip];
      if (await attemptsBlocked(DB, keys, now)) return err('locked', 429);
      const u = await DB.prepare('SELECT id, username, recovery_hash, recovery_salt FROM users WHERE username = ?').bind(username).first();
      const rHash = await pbkdf2(code, u && u.recovery_salt ? unb64(u.recovery_salt) : new Uint8Array(16), ITER);
      if (!u || !u.recovery_hash || !timingSafeEqual(rHash, u.recovery_hash)) { await recordFail(DB, keys, now); return err('bad_recovery', 401); }
      const salt = new Uint8Array(16); crypto.getRandomValues(salt);
      const passHash = await pbkdf2(newPass, salt, ITER);
      const recoveryCode = genRecoveryCode(), rec = await makeRecoveryHash(recoveryCode);
      await DB.prepare('UPDATE users SET pass_hash = ?, pass_salt = ?, pass_iter = ?, recovery_hash = ?, recovery_salt = ? WHERE id = ?').bind(passHash, b64(salt), ITER, rec.hash, rec.salt, u.id).run();
      await DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id).run();
      await clearFails(DB, ['u:' + username]);
      const cookie = await newSession(DB, u.id, now, secure);
      return json({ user: { username: u.username }, recoveryCode }, 200, { 'set-cookie': cookie });
    }

    if (route === 'logout' && m === 'POST') {
      const token = getCookie(req, COOKIE);
      if (token) await DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
      return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', 0, secure) });
    }

    const user = await currentUser(DB, req, now);
    if (route === 'me' && m === 'GET') return user ? json({ user: { username: user.username } }) : err('auth', 401);
    if (route === 'recovery-code' && m === 'POST') {
      if (!user) return err('auth', 401);
      const recoveryCode = genRecoveryCode(), rec = await makeRecoveryHash(recoveryCode);
      await DB.prepare('UPDATE users SET recovery_hash = ?, recovery_salt = ? WHERE id = ?').bind(rec.hash, rec.salt, user.id).run();
      return json({ recoveryCode });
    }
    if (route === 'save') {
      if (!user) return err('auth', 401);
      if (m === 'GET') {
        const r = await DB.prepare('SELECT rev, data, updated_at FROM saves WHERE user_id = ?').bind(user.id).first();
        return json(r ? { rev: r.rev, data: r.data, updatedAt: r.updated_at } : { rev: 0, data: null, updatedAt: null });
      }
      if (m === 'PUT') {
        const body = await readBody(req);
        if (!body) return err('bad_request', 400);
        if (body.__tooBig) return err('too_big', 413);
        const data = body.data, baseRev = Number(body.baseRev);
        if (typeof data !== 'string' || data.length > MAX_SAVE_BYTES || !Number.isInteger(baseRev) || baseRev < 0) return err('bad_request', 400);
        let parsed; try { parsed = JSON.parse(data); } catch { return err('bad_save', 400); }
        if (!parsed || parsed.app !== 'mae-ploy-chicken' || !parsed.state || !parsed.state.time) return err('bad_save', 400);
        const day = Number(parsed.state.time.day) || null;
        const ts = new Date(now).toISOString();
        let res;
        if (baseRev === 0) res = await DB.prepare('INSERT INTO saves (user_id, rev, data, game_day, updated_at) VALUES (?, 1, ?, ?, ?) ON CONFLICT(user_id) DO NOTHING').bind(user.id, data, day, ts).run();
        else res = await DB.prepare('UPDATE saves SET rev = rev + 1, data = ?, game_day = ?, updated_at = ? WHERE user_id = ? AND rev = ?').bind(data, day, ts, user.id, baseRev).run();
        if (!res.meta || !res.meta.changes) {
          const cur = await DB.prepare('SELECT rev, updated_at FROM saves WHERE user_id = ?').bind(user.id).first();
          return json({ error: 'conflict', rev: cur ? cur.rev : 0, updatedAt: cur ? cur.updated_at : null }, 409);
        }
        return json({ rev: baseRev + 1, updatedAt: ts });
      }
    }
    return err('not_found', 404);
  } catch (e) {
    return err('server', 500);
  }
}


