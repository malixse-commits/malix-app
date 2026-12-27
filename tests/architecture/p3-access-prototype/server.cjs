'use strict';
// Local-only boundary prototype. No production config, bridge, migrations or app startup.
const https = require('node:https');
const {randomBytes, createHash} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {DatabaseSync} = require('node:sqlite');

const COOKIE = '__Host-p3-local';
const SESSION_MS = 60_000;
const GENERATION = 'p3-access-local-v1';
const loginPage = '<!doctype html><html lang="sv"><meta charset="utf-8"><title>Testinloggning</title><h1>Testinloggning</h1><form action="/login" method="post"><label>Testkonto <input name="user" required></label><label>Lösenord <input name="password" type="password" required></label><button>Logga in</button></form></html>';

function createPrototype({tls, database, auth, permissions, now = Date.now}) {
  // This prototype is constructed only by the synthetic local test harness.
  const db = new DatabaseSync(database, {readOnly: true});
  const readSource = db.prepare('SELECT owner, review FROM sources WHERE owner = ? AND source = ?');
  const app = readFileSync(join(__dirname, 'review.js'));
  const page = readFileSync(join(__dirname, 'review.html'));
  const manifest = JSON.stringify({generation: GENERATION, files: {
    '/review': createHash('sha256').update(page).digest('hex'),
    '/review/app.js': createHash('sha256').update(app).digest('hex')
  }});
  const files = new Map([
    ['/review', ['text/html; charset=utf-8', page]],
    ['/review/app.js', ['text/javascript; charset=utf-8', app]],
    ['/review/manifest.json', ['application/json; charset=utf-8', manifest]]
  ]);
  const sessions = new Map();
  const attempts = new Map();
  let origin;
  function respond(res, status, body, type = 'text/plain; charset=utf-8', extra = {}) {
    res.writeHead(status, {'Content-Type': type, 'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY', 'Content-Security-Policy': "default-src 'none'; script-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      ...extra});
    res.end(body);
  }
  function sessionKey(req) {
    const matches = (req.headers.cookie || '').split(';').map(s => s.trim()).filter(s => s.startsWith(COOKIE + '='));
    if (matches.length !== 1) return null;
    const value = matches[0].slice(COOKIE.length + 1);
    return /^[a-f0-9]{64}$/.test(value) ? value : null;
  }
  const expiredCookie = COOKIE + '=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0';
  function invalidate(key) {
    if (key) sessions.delete(key);
  }
  function deny(res, key, status = 403) {
    invalidate(key);
    respond(res, status, status === 503 ? 'Granskningen pausad.' : 'Åtkomst nekad.', undefined, {'Set-Cookie': expiredCookie});
  }
  function authorized(key) {
    const session = sessions.get(key);
    if (!session || session.until <= now()) return null;
    // Both independent controls are evaluated afresh. No cached role or user input as authority.
    const owner = auth.activeOwner(session.authSession);
    const grant = owner && permissions.forOwner(owner);
    if (owner !== session.owner || !grant || grant.owner !== owner || grant.source !== session.source) return null;
    return session;
  }
  async function handle(req, res) {
    const key = sessionKey(req);
    try {
      if (!origin || req.headers.host !== new URL(origin).host) return deny(res, key);
      const path = req.url; // exact allowlist; no generic static directory or path decoding
      if (req.method === 'GET' && path === '/') return respond(res, 200, loginPage, 'text/html; charset=utf-8');
      if (req.method === 'POST' && (path === '/login' || path === '/logout')) {
        if (req.headers.origin !== origin) return deny(res, key);
        invalidate(key); // an attempted account switch cannot leave the old session usable
        if (path === '/logout') return respond(res, 303, '', undefined, {Location: '/', 'Set-Cookie': expiredCookie});
        const peer = req.socket.remoteAddress;
        const window = attempts.get(peer) || {start: now(), count: 0};
        if (now() - window.start >= SESSION_MS) { window.start = now(); window.count = 0; }
        window.count++;
        attempts.set(peer, window);
        if (window.count > 12) return deny(res, null, 429);
        if (req.headers['content-type'] !== 'application/x-www-form-urlencoded') return deny(res, null);
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 4096) return deny(res, null);
          chunks.push(chunk);
        }
        const form = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
        if (form.getAll('user').length !== 1 || form.getAll('password').length !== 1) return deny(res, null);
        const identity = auth.signIn(form.get('user'), form.get('password'));
        const grant = identity && permissions.forOwner(identity.owner);
        if (!identity || !grant || grant.owner !== identity.owner || auth.activeOwner(identity.session) !== identity.owner) return deny(res, null);
        const id = randomBytes(32).toString('hex');
        for (const [old, value] of sessions) if (value.until <= now()) sessions.delete(old);
        sessions.set(id, {owner: identity.owner, authSession: identity.session, source: grant.source, until: now() + SESSION_MS});
        return respond(res, 303, '', undefined, {Location: '/review', 'Set-Cookie': COOKIE + '=' + id + '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=60'});
      }
      // Everything else traverses the same gate, including unknown routes and all files.
      const session = authorized(key);
      if (!session) return deny(res, key);
      if (req.method !== 'GET') return respond(res, 405, 'Inte tillgängligt.');
      const file = files.get(path);
      if (file) return respond(res, 200, file[1], file[0]);
      if (path !== '/review/data') return respond(res, 404, 'Inte tillgängligt.');
      const row = readSource.get(session.owner, session.source);
      if (!row || row.owner !== session.owner) return deny(res, key, 503);
      return respond(res, 200, JSON.stringify({owner: row.owner, review: JSON.parse(row.review), state: 'PAUSAD – endast granskning'}), 'application/json; charset=utf-8');
    } catch {
      return deny(res, key, 503); // generic failure, no app writes, no fallback
    }
  }
  const server = https.createServer(tls, (req, res) => void handle(req, res));
  server.requestTimeout = 10_000;
  return {
    async start() {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
      });
      origin = 'https://127.0.0.1:' + server.address().port;
      return origin;
    },
    async stop() {
      sessions.clear();
      if (server.listening) await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
      db.close();
    }
  };
}
module.exports = {createPrototype};
