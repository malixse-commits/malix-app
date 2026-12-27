'use strict';
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const https = require('node:https');
const {randomBytes, scryptSync, timingSafeEqual} = require('node:crypto');
const {mkdtempSync, readFileSync, rmSync} = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {execFileSync} = require('node:child_process');
const {DatabaseSync} = require('node:sqlite');
const {createPrototype} = require('./server.cjs');

const protectedPaths = ['/review', '/review/app.js', '/review/manifest.json', '/review/data'];
const alternatePaths = ['/review.html', '/review.js', '/manifest.json', '/fixtures.sqlite', '/tests/architecture/p3-access-prototype/review.js'];
let root, tls, ca;
before(() => {
  root = mkdtempSync(join(tmpdir(), 'malix-p3-access-'));
  const key = join(root, 'test.key'), cert = join(root, 'test.crt');
  execFileSync('openssl', ['req','-x509','-newkey','rsa:2048','-nodes','-days','1',
    '-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1','-keyout',key,'-out',cert], {stdio:'ignore'});
  tls = {key:readFileSync(key), cert:readFileSync(cert)};
  ca = tls.cert;
});
after(() => { if (root) rmSync(root, {recursive:true, force:true}); });

async function fixture(t) {
  const dir = mkdtempSync(join(root, 'case-'));
  const database = join(dir, 'fixtures.sqlite');
  const db = new DatabaseSync(database);
  db.exec('CREATE TABLE sources (owner TEXT, source TEXT, review TEXT, backup TEXT, receipt TEXT, PRIMARY KEY(owner,source))');
  const insert = db.prepare('INSERT INTO sources VALUES (?,?,?,?,?)');
  for (const owner of ['alpha','beta','gamma']) {
    insert.run(owner, owner + '-source', JSON.stringify({original:owner+'-original', local:owner+'-local', server:owner+'-server'}), owner+'-backup', owner+'-historical-receipt');
  }
  db.close();
  const original = readFileSync(database);
  const credentials = {}, accounts = new Map(), activeAuth = new Map(), latest = new Map();
  for (const owner of ['alpha','beta','gamma']) {
    const password = randomBytes(24).toString('hex'), salt = randomBytes(16);
    credentials[owner] = password;
    accounts.set(owner,{salt, digest:scryptSync(password,salt,32)});
  }
  // An independent synthetic identity provider, not a Supabase integration.
  const grants = new Map(['alpha','beta'].map(owner => [owner,{owner,source:owner+'-source'}]));
  const fault = {auth:false, permissions:false};
  let time = Date.now();
  const auth = {
    signIn(user,password) {
      if (fault.auth) throw Error('synthetic auth unavailable');
      const account = accounts.get(user);
      if (!account || !timingSafeEqual(scryptSync(password,account.salt,32),account.digest)) return null;
      const session = randomBytes(24).toString('hex');
      activeAuth.set(session,user); latest.set(user,session);
      return {owner:user,session};
    },
    activeOwner(session) {
      if (fault.auth) throw Error('synthetic auth unavailable');
      return activeAuth.get(session);
    }
  };
  const permissions = {forOwner(owner) {
    if (fault.permissions) throw Error('synthetic permission unavailable');
    return grants.get(owner);
  }};
  const server = createPrototype({tls,database,auth,permissions,now:()=>time});
  t.after(async () => {
    await server.stop();
    assert.deepEqual(readFileSync(database), original, 'synthetic original, local/server values, backups and historical receipts must remain byte-identical');
    rmSync(dir,{recursive:true,force:true});
  });
  const origin = await server.start();
  async function request(path,{method='GET',cookie,body,originHeader=origin}={}) {
    return await new Promise((resolve,reject) => {
      const headers = {};
      if (cookie) headers.Cookie = cookie;
      if (method === 'POST') headers.Origin = originHeader;
      if (body !== undefined) {
        headers['Content-Type'] = 'application/x-www-form-urlencoded';
        headers['Content-Length'] = Buffer.byteLength(body);
      }
      const req = https.request(origin+path,{method,headers,ca,agent:false},res=>{
        const chunks=[];
        res.on('data',chunk=>chunks.push(chunk));
        res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks).toString()}));
      });
      req.on('error',reject); req.end(body);
    });
  }
  const cookie = result => result.headers['set-cookie']?.[0]?.split(';')[0];
  const signIn = (owner,previous) => request('/login',{method:'POST',cookie:previous,body:new URLSearchParams({user:owner,password:credentials[owner]}).toString()});
  async function login(owner,previous) {
    const res = await signIn(owner,previous);
    assert.equal(res.status,303);
    assert.equal(res.headers.location,'/review');
    assert.match(res.headers['set-cookie'][0], /; Secure; HttpOnly; SameSite=Strict;/);
    assert.match(res.headers['set-cookie'][0], /^__Host-p3-local=/);
    return cookie(res);
  }
  async function blocked(paths,token,status=403) {
    for (const path of paths) {
      const res = await request(path,{cookie:token});
      assert.equal(res.status,status,path);
      assert.match(res.headers['cache-control'],/no-store/);
      assert.doesNotMatch(res.body,/alpha-original|beta-original|gamma-original|p3-access-local-v1|Isolerad granskning|fetch\('/);
    }
  }
  return {request,signIn,login,blocked,grants,fault,activeAuth,latest,advance:ms=>{time+=ms;},original,database};
}

test('P3-ACCESS-01 – neutral entry; anonymous access denied to page, assets, manifest and data', async t=>{
  const f=await fixture(t);
  const entry=await f.request('/');
  assert.equal(entry.status,200);
  assert.match(entry.body,/Testinloggning/);
  assert.doesNotMatch(entry.body,/Isolerad granskning|alpha-original|p3-access-local-v1/);
  await f.blocked(protectedPaths);
});

test('P3-ACCESS-02 – valid synthetic authentication is not separate approval', async t=>{
  const f=await fixture(t);
  const response=await f.signIn('gamma'); // gamma has valid credentials, no grant.
  assert.ok(f.latest.has('gamma'));
  assert.equal(response.status,403);
  assert.match(response.headers['set-cookie'][0],/Max-Age=0/);
  await f.blocked(protectedPaths);
  const token=await f.login('alpha');
  for (const path of protectedPaths) {
    const r=await f.request(path,{cookie:token});
    assert.equal(r.status,200);
    assert.match(r.headers['cache-control'],/no-store/);
  }
});

test('P3-ACCESS-03 – current owner, grant and live identity checked on every protected request', async t=>{
  const f=await fixture(t);
  const token=await f.login('alpha');
  const data=await f.request('/review/data',{cookie:token});
  assert.equal(data.status,200);
  assert.equal(JSON.parse(data.body).owner,'alpha');
  assert.match(data.body,/alpha-original/);
  assert.doesNotMatch(data.body,/beta-|gamma-|historical-receipt|backup/);
  f.grants.set('alpha',{owner:'alpha',source:'beta-source'});
  await f.blocked(protectedPaths,token);
  f.grants.set('alpha',{owner:'alpha',source:'alpha-source'});
  for (const path of protectedPaths) {
    const fresh=await f.login('alpha');
    f.activeAuth.delete(f.latest.get('alpha'));
    await f.blocked([path],fresh);
  }
});

test('P3-ACCESS-04 – account switch, grant withdrawal, logout and expiry end access', async t=>{
  const f=await fixture(t);
  const alpha=await f.login('alpha');
  const beta=await f.login('beta',alpha);
  await f.blocked(protectedPaths,alpha);
  assert.equal(JSON.parse((await f.request('/review/data',{cookie:beta})).body).owner,'beta');
  f.grants.delete('beta');
  await f.blocked(protectedPaths,beta);
  const fresh=await f.login('alpha');
  const logout=await f.request('/logout',{method:'POST',cookie:fresh});
  assert.equal(logout.status,303);
  assert.match(logout.headers['set-cookie'][0],/Max-Age=0/);
  await f.blocked(protectedPaths,fresh);
  const expiring=await f.login('alpha');
  f.advance(60_001);
  await f.blocked(protectedPaths,expiring);
});

test('P3-ACCESS-05 – only the explicit protected resource list is served', async t=>{
  const f=await fixture(t);
  await f.blocked(alternatePaths);
  const token=await f.login('alpha');
  await f.blocked(alternatePaths,token,404);
  assert.match((await f.request('/review/app.js',{cookie:token})).body,/fetch\(/);
  // A protected static file is governed by the same live permission as data.
  f.grants.delete('alpha');
  await f.blocked(['/review/app.js','/review/manifest.json'],token);
});

test('P3-ACCESS-06 – no appdata-writing operations, including for approved accounts', async t=>{
  const f=await fixture(t);
  const token=await f.login('alpha');
  for (const path of ['/prepare','/initialize','/activate','/import','/restore','/migrate','/review/data']) {
    const response=await f.request(path,{method:'POST',cookie:token,body:''});
    assert.equal(response.status,405);
  }
  assert.equal((await f.request('/review/data',{cookie:token})).status,200);
  const probe=new DatabaseSync(f.database,{readOnly:true});
  try { assert.throws(()=>probe.exec("UPDATE sources SET receipt='changed'"),/readonly|read.only/i); }
  finally {probe.close();}
});

test('P3-ACCESS-07 – failures safely pause, invalidate the old session and preserve fixtures', async t=>{
  const f=await fixture(t);
  let token=await f.login('alpha');
  f.fault.permissions=true;
  await f.blocked(['/review/data'],token,503);
  f.fault.permissions=false;
  await f.blocked(protectedPaths,token);
  token=await f.login('alpha');
  f.fault.auth=true;
  await f.blocked(['/review/app.js'],token,503);
  f.fault.auth=false;
  await f.blocked(protectedPaths,token);
  token=await f.login('alpha');
  // A source not present for this owner returns a generic pause (no cross-account read).
  f.grants.set('alpha',{owner:'alpha',source:'beta-source'});
  await f.blocked(protectedPaths,token);
  const newToken=await f.login('alpha');
  await f.blocked(['/review/data'],newToken,503);
  assert.deepEqual(readFileSync(f.database),f.original);
});
