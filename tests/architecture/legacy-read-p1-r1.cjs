// Real disposable database + separate loopback HTTP bridge + Chromium.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {randomUUID,randomBytes}=require('node:crypto'),{spawn,spawnSync}=require('node:child_process');
const api=new URL(process.env.API_URL),db=new URL(process.env.DB_URL);
assert.equal(api.href,'http://127.0.0.1:54321/');
assert.ok(['postgresql:','postgres:'].includes(db.protocol)&&['127.0.0.1','localhost'].includes(db.hostname)&&db.port==='54322'&&db.pathname==='/postgres'&&!db.search&&!db.hash);
const anon=process.env.ANON_KEY||process.env.PUBLISHABLE_KEY,admin=process.env.SERVICE_ROLE_KEY||process.env.SECRET_KEY;
assert.ok(anon&&admin&&anon!==admin);
const {chromium,expect}=require(path.join(process.env.MALIX_TEST_TOOLS,'node_modules','@playwright','test'));
const password='Synthetic-P1-R1-'+randomUUID(),bridgePassword=randomBytes(32).toString('hex');
const bridgeDB=new URL(db);bridgeDB.username='malix_4b03_bridge';bridgeDB.password=bridgePassword;
const pgEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));pgEnv.PGCONNECT_TIMEOUT='5';
function sql(url,query){return spawnSync('psql',[url.href,'-XAt','-v','ON_ERROR_STOP=1','-c',query],{encoding:'utf8',env:pgEnv,timeout:30000})}
function checked(result){assert.equal(result.status,0,'isolated SQL failed');return result.stdout.trim()}
const pass=label=>console.log('P1-R1 PASS '+label);
async function request(endpoint,{token=anon,key=anon,method='GET',body}={}){
 return fetch(new URL(endpoint,api),{method,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body),redirect:'error'});
}
async function auth(email){
 const r=await request('/auth/v1/admin/users',{key:admin,token:admin,method:'POST',body:{email,password,email_confirm:true}});assert.ok(r.ok);
 const {id}=await r.json();const login=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});assert.ok(login.ok);
 const {access_token:token}=await login.json(),sid=JSON.parse(Buffer.from(token.split('.')[1],'base64url')).session_id;
 return {id,email,token,sid};
}
const key='malix-future-test';
async function seed(a,state){const r=await request('/rest/v1/user_app_state?select=state,updated_at',{token:a.token,method:'POST',body:{user_id:a.id,state}});assert.ok(r.ok);return (await r.json())[0]}
// Independent readback of synthetic rows, not subject to the candidate read policy.
async function row(a,table){
 assert.ok(['user_app_state','malix_4b5_state'].includes(table));
 assert.match(a.id,/^[a-f0-9-]{36}$/);
 return JSON.parse(checked(sql(db,"select coalesce((select row_to_json(t) from (select state,updated_at from public."+table+" where user_id='"+a.id+"'::uuid) t),'null'::json)")));
}
const readLegacy=(a,token=a.token)=>request('/rest/v1/user_app_state?user_id=eq.'+a.id+'&select=state,updated_at',{token});
async function freshToken(a){
 const r=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email:a.email,password}});assert.ok(r.ok);return (await r.json()).access_token;
}

const legacyRoot=path.resolve(process.env.MALIX_LEGACY_ROOT||'invalid');
assert.equal(spawnSync('git',['-C',legacyRoot,'rev-parse','HEAD'],{encoding:'utf8'}).stdout.trim(),'2cb3175550584e9d1e3e412065f5c569cfb3b702');
assert.ok(!fs.readFileSync(path.join(legacyRoot,'cloud-sync.js'),'utf8').includes('malixProfileMigrationV1'));
const sdk=fs.readFileSync(process.env.MALIX_TEST_SDK);
const TIME='malix-my-time-v1',date='2026-10-03';
const event=id=>({id,type:'event',date,title:'synthetic '+id,start:'09:00',end:'10:00',color:'green'});
const original={[TIME]:JSON.stringify([event('initial')]),[key]:' {invalid json'};
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp'};
const raw=p=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('malix-')&&!k.startsWith('malix-cloud-meta')&&k!=='malix-explicit-logout-v1').map(k=>[k,localStorage[k]])));
const ids=state=>JSON.parse(state[TIME]).map(x=>x.id).sort();
const append=(p,id)=>p.evaluate(({TIME,record})=>{const a=JSON.parse(localStorage.getItem(TIME));a.push(record);localStorage.setItem(TIME,JSON.stringify(a))},{TIME,record:event(id)});
const login=async(p,a)=>{await expect(p.locator('#malixAuthGate')).toBeVisible({timeout:45000});await p.locator('[data-gate-email]').fill(a.email);await p.locator('[data-gate-password]').fill(password);await p.locator('[data-gate-signin]').click()};
const loaded=async p=>{await expect(p.locator('#malixAuthGate')).toBeHidden({timeout:45000});await p.waitForFunction(()=>window.malixAccountDataReady?.()&&window.MalixCombinedCanonicalRecipeCatalog?.info?.breakfastExpansion>0);assert.equal(await p.evaluate(()=>window.MalixProfileRelease.generation),require('../../profile-release-manifest.json').generation)};
(async()=>{
 checked(sql(db,"alter role malix_4b03_bridge login password '"+bridgePassword+"'"));
 assert.equal(checked(sql(bridgeDB,'select current_user')),'malix_4b03_bridge');
 const child=spawn(process.execPath,[path.join(__dirname,'production-bridge-4b03.cjs')],{env:{PATH:process.env.PATH,HOME:process.env.HOME,MALIX_BRIDGE_ANON:anon,MALIX_BRIDGE_DB:bridgeDB.href,MALIX_TEST_SDK:process.env.MALIX_TEST_SDK,MALIX_RECOVERY_4B0408:'1'},stdio:['ignore','pipe','pipe']});
 let browser,front;
 try{
  const backend=await new Promise((resolve,reject)=>{let buf='';const timer=setTimeout(()=>reject(Error('bridge startup timeout')),20000);child.stdout.on('data',chunk=>{buf+=chunk;const m=buf.match(/BRIDGE_READY (http:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timer);resolve(m[1])}});child.once('exit',()=>{clearTimeout(timer);reject(Error('bridge startup failed'))});child.once('error',reject)});
  // Real loopback HTTP delivery for both program generations. The front
  // is test-only; the restricted bridge still checks Host and Origin.
  let origin;
  front=http.createServer((req,res)=>{
   try{
    if(req.headers.host!==new URL(origin).host){res.writeHead(403);return res.end()}
    const u=new URL(req.url,origin);
    if(u.origin!==origin){res.writeHead(403);return res.end()}
    if(u.pathname.startsWith('/legacy/')){
     const name=decodeURIComponent(u.pathname.slice('/legacy'.length));
     res.setHeader('Cache-Control','no-store');
     if(name==='/cloud-config.js'){res.setHeader('Content-Type',mime['.js']);return res.end('window.MALIX_CLOUD='+JSON.stringify({url:api.origin,anonKey:anon})+';')}
     const f=path.resolve(legacyRoot,'.'+name);
     if(!f.startsWith(legacyRoot+path.sep)||name.split('/').some(v=>v.startsWith('.'))||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end('not found')}
     res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');return fs.createReadStream(f).pipe(res);
    }
    const headers={...req.headers,host:new URL(backend).host};
    if(headers.origin===origin)headers.origin=backend;
    else if(headers.origin){res.writeHead(403);return res.end()}
    const outgoing=http.request(new URL(u.pathname+u.search,backend),{method:req.method,headers},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res)});
    outgoing.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end()});req.pipe(outgoing);
   }catch{res.writeHead(400);res.end()}
  });
  origin=await new Promise((resolve,reject)=>front.listen(0,'127.0.0.1',()=>resolve('http://127.0.0.1:'+front.address().port)).once('error',reject));
  // Disposable experiment only. A real PostgreSQL restrictive SELECT policy
  // gives actual PostgREST failures or empty success, not fabricated replies.
  // Mode is per synthetic account and only relevant in active phase.
  checked(sql(db,`
   create table malix_4b6_private.p1r1_probe(uid uuid primary key, mode text not null check(mode in ('error','empty')));
   revoke all on malix_4b6_private.p1r1_probe from public, anon, authenticated;
   create function malix_4b6_private.p1r1_read_probe() returns boolean language plpgsql stable security definer set search_path='' as $probe$
   declare m text;
   begin
    select p.mode into m from malix_4b6_private.p1r1_probe p join malix_4b6_private.transition t on t.user_id=p.uid where p.uid=auth.uid() and t.phase='active';
    if m='error' then raise exception 'P1-R1 isolated legacy read denied' using errcode='42501';end if;
    return m is distinct from 'empty';
   end $probe$;
   revoke all on function malix_4b6_private.p1r1_read_probe() from public,anon,authenticated;
   grant execute on function malix_4b6_private.p1r1_read_probe() to authenticated;
   create policy p1r1_probe_read on public.user_app_state as restrictive for select to authenticated using (malix_4b6_private.p1r1_read_probe());
  `));
  const mode=(a,m)=>{assert.match(a.id,/^[a-f0-9-]{36}$/);assert.ok(['error','empty'].includes(m));checked(sql(db,"insert into malix_4b6_private.p1r1_probe values ('"+a.id+"'::uuid,'"+m+"') on conflict(uid) do update set mode=excluded.mode"))};
  const fixture=async name=>{const account=await auth(name+'-'+randomUUID()+'@example.invalid');await seed(account,original);const base=await row(account,'user_app_state');return {account,base}};
  const a=await fixture('explicit'),b=await fixture('empty'),c=await fixture('delayed'),d=await fixture('dirty-offline'),e=await fixture('control'),f=await fixture('rollback');
  browser=await chromium.launch();
  async function device(){
   const c=await browser.newContext({serviceWorkers:'block'}),d={c};
   await c.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.href==='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2')return r.fulfill({status:200,contentType:mime['.js'],body:sdk});
    if([api.origin,origin].includes(u.origin))return r.continue();
    return r.abort();
   });return d;
  }
  async function openOld(d,account,legacyRow){
   const p=await d.c.newPage();
   // An already used legacy device has a verified owner and common base.
   // Fixture bytes come from the disposable account's actual server row.
   await p.goto(origin+'/legacy/missing-fixture');
   await p.evaluate(async({id,legacyRow})=>{
    const {state:raw,updated_at:version}=legacyRow;
    for(const [k,v] of Object.entries(raw))localStorage.setItem(k,v);
    const entries=Object.entries(raw).sort(([a],[b])=>a<b?-1:a>b?1:0);
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(entries)))),b=>b.toString(16).padStart(2,'0')).join('');
    localStorage.setItem('malixLocalOwnerV1',id);
    localStorage.setItem('malix-cloud-meta-v2',JSON.stringify({userId:id,lastSeenRemoteAt:version,lastSyncedSnapshotHash:hash,lastSyncedSnapshot:raw}));
   },{id:account.id,legacyRow});
   p.on('pageerror',e=>console.log('LEGACY PAGE ERROR '+e.name+' '+e.message.slice(0,200)));
   p.on('requestfailed',r=>{if(r.url().startsWith(api.origin))console.log('LEGACY AUTH NETWORK '+new URL(r.url()).pathname+' '+r.failure()?.errorText)});
   p.on('response',r=>{if(r.url().startsWith(api.origin+'/auth/v1/'))console.log('LEGACY AUTH HTTP '+new URL(r.url()).pathname+' '+r.status())});
   await p.goto(origin+'/legacy/index.html');await p.waitForFunction(()=>window.malixEntitlement?.authReady===true);await login(p,account);
   try{await expect(p.locator('#malixAuthGate')).toBeHidden({timeout:30000});await p.waitForFunction(()=>window.malixAccountDataReady?.(true)===true)}
   catch(e){console.log('LEGACY GATE '+JSON.stringify(await p.locator('[data-gate-status]').textContent().catch(()=>null)));throw e}
   assert.deepEqual(await raw(p),legacyRow.state);return p
  }
  // Inspect bytes from a script-free document in the same profile. This
  // intentionally bypasses the app's read guard for synthetic test data only.
  const owner='malixLocalOwnerV1',meta='malix-cloud-meta-v2',journal='malixSnapshotJournalV1',fence='malixProfileMigrationV1',logout='malix-explicit-logout-v1';
  const inspect=async(p,a)=>p.evaluate(({owner,meta,journal,fence,logout,backup})=>({
   raw:Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('malix-')&&!k.startsWith('malix-cloud-meta')&&k!==logout).map(k=>[k,localStorage.getItem(k)])),
   owner:localStorage.getItem(owner),meta:localStorage.getItem(meta),journal:localStorage.getItem(journal),
   fence:localStorage.getItem(fence),logout:localStorage.getItem(logout),backup:localStorage.getItem(backup)
  }),{owner,meta,journal,fence,logout,backup:'malixRecoveryBackupV1:'+encodeURIComponent(a.id)});
  const idb=p=>p.evaluate(async()=>{
   const name='malix-4b7-integration-auth';
   if(!(await indexedDB.databases()).some(x=>x.name===name))throw Error('missing existing IDB');
   return new Promise((resolve,reject)=>{
    const req=indexedDB.open(name);req.onupgradeneeded=()=>{req.transaction.abort();reject(Error('missing existing DB'))};
    req.onerror=()=>reject(req.error);req.onsuccess=()=>{const db=req.result;const tx=db.transaction('records','readonly');const read=tx.objectStore('records').get('active');let value;read.onsuccess=()=>value=read.result;tx.oncomplete=()=>{db.close();resolve(value)};tx.onabort=()=>{db.close();reject(tx.error)}};
   });
  });
  const authority=a=>row(a,'malix_4b5_state');
  const transition=a=>JSON.parse(checked(sql(db,"select row_to_json(t) from (select phase,attempt,legacy_version,legacy_base,candidate,activated_version from malix_4b6_private.transition where user_id='"+a.id+"'::uuid) t")));
  function same(x,y,label){assert.deepEqual(x,y,label)}
  const logoutURL=u=>u.origin===api.origin&&u.pathname==='/auth/v1/logout';
  const clickLogout=p=>p.evaluate(()=>{const b=document.querySelector('[data-cloud-logout]');if(!b)throw Error('old logout control missing');b.click()});
  const logoutStatus='Utloggningen kunde inte slutföras säkert.';
  const countAuth=p=>{const out=[];p.on('request',r=>{if(logoutURL(new URL(r.url())))out.push(r.method())});return out};
  async function setup(account,legacyRow){
   const d=await device(),old=await openOld(d,account,legacyRow);
   const backup='malixRecoveryBackupV1:'+encodeURIComponent(account.id);
   // Exact account-scoped recovery backup, containing a unique older copy
   // outside the old app snapshot namespace; it must not be deleted.
   const backupValue=JSON.stringify({version:1,userId:account.id,recoveryId:'synthetic-07',createdAt:'2026-10-03T00:00:00Z',backups:[{userId:account.id,source:'LOCAL',snapshot:{[key]:'unique recovery snapshot'}}]});
   await old.evaluate(({backup,backupValue})=>localStorage.setItem(backup,backupValue),{backup,backupValue});
   const fresh=await d.c.newPage();await fresh.goto(origin+'/index.html');await login(fresh,account);await loaded(fresh);
   const probe=await d.c.newPage();await probe.goto(origin+'/legacy/missing-fixture');
   const local=await inspect(probe,account),durable=await idb(probe),active=await authority(account),receipt=transition(account);
   same(local.raw,legacyRow.state,'old raw before logout');
   same(local.owner,account.id);same(JSON.parse(local.meta).lastSyncedSnapshot,legacyRow.state);
   same(JSON.parse(local.fence).state,'verified');same(local.backup,backupValue);
   same(durable.raw,legacyRow.state);same(active.state,legacyRow.state);same(receipt.phase,'active');same(receipt.legacy_base,legacyRow.state);
   await old.waitForFunction(()=>window.malixAccountDataReady?.(true)===true);
   await expect(old.locator('[data-cloud-summary-status]')).toHaveText('Synkad');
   return {d,old,fresh,probe,local,durable,active,receipt};
  }
  async function unchanged(account,legacyRow,f){
   same(await row(account,'user_app_state'),legacyRow,'frozen legacy row');
   same(await authority(account),f.active,'authoritative row and version');
   same(transition(account),f.receipt,'migration receipt and original');
   same(await idb(f.probe),f.durable,'durable IDB record');
  }
  const readURL=u=>u.origin===api.origin&&u.pathname==='/rest/v1/user_app_state';
  const readResponse=r=>readURL(new URL(r.url()))&&r.request().method()==='GET';
  const mutations=p=>{const seen=[];p.on('request',r=>{if(readURL(new URL(r.url()))&&['POST','PATCH','DELETE'].includes(r.method()))seen.push(r.method())});return seen};
  async function checkRead(account,expected){
   const r=await readLegacy(account),body=await r.json();
   if(expected==='error'){assert.equal(r.status,403);assert.equal(body.code,'42501');assert.match(body.message,/P1-R1 isolated legacy read denied/)}
   else if(expected==='empty'){assert.equal(r.status,200);same(body,[])}
   else{assert.equal(r.status,200);assert.equal(body.length,1);same(body[0].state,original)}
   return r.status
  }
  async function blockedLogout(f,account,base,expected){
   const authCalls=countAuth(f.old),writes=mutations(f.old);
   const response=f.old.waitForResponse(readResponse,{timeout:20000});
   await clickLogout(f.old);
   const r=await response;
   if(expected==='error'){assert.equal(r.status(),403);const response=await r.json();assert.equal(response.code,'42501')}
   else{assert.equal(r.status(),200);same(await r.json(),[])}
   await expect(f.old.locator('[data-cloud-status]')).toContainText(logoutStatus,{timeout:15000});
   await expect(f.old.locator('#malixAuthGate')).toBeHidden();
   same(authCalls,[]);same(writes,[]);same(await inspect(f.probe,account),f.local);await unchanged(account,base,f);
  }
  // 01: actual HTTP denial after activation, original clean 07-A state.
  const clean=await setup(a.account,a.base);mode(a.account,'error');await checkRead(a.account,'error');
  await blockedLogout(clean,a.account,a.base,'error');
  pass('01 explicit PostgreSQL 42501 / HTTP 403 denies old clean logout before auth or local cleanup; exact local/IDB/server/receipt/backup unchanged');
  await clean.d.c.close();

  // 02: RLS hiding the row is successful HTTP with no matching row.
  const empty=await setup(b.account,b.base);mode(b.account,'empty');await checkRead(b.account,'empty');
  await blockedLogout(empty,b.account,b.base,'empty');
  pass('02 real empty HTTP 200 response with verified base stops this clean logout too, no mutation or cleanup; distinct from explicit error, not general safety proof');
  await empty.d.c.close();

  // 03: hold the SECOND real old GET (after push finishes); enable the
  // candidate read denial while that successful network response is held.
  // No fake success; logout and cleanup are actual legacy operations.
  const late=await setup(c.account,c.base),authCalls=countAuth(late.old),writes=mutations(late.old);
  let deliver,arrived,count=0;
  const held=new Promise(r=>deliver=r),seen=new Promise(r=>arrived=r);
  await late.old.route(readURL,async route=>{
   if(route.request().method()!=='GET'||++count!==2)return route.continue();
   const res=await route.fetch();assert.equal(res.status(),200);arrived();await held;if(!late.old.isClosed())await route.fulfill({response:res});
  });
  await clickLogout(late.old);
  let timer;
  try{
   await Promise.race([seen,new Promise((_,j)=>timer=setTimeout(()=>j(Error('second actual old read not reached')),20000))]);
   same(await inspect(late.probe,c.account),late.local);
   mode(c.account,'error');await checkRead(c.account,'error');
   deliver();
   await late.probe.waitForFunction(()=>localStorage.getItem('malixLocalOwnerV1')===null&&localStorage.getItem('malix-explicit-logout-v1')==='1'&&localStorage.getItem('malix-my-time-v1')===null);
   const after=await inspect(late.probe,c.account);same(after.raw,{});same(after.owner,null);same(after.meta,null);same(after.journal,null);same(after.fence,late.local.fence);same(after.backup,late.local.backup);
   same(authCalls.length,1);same(writes,[]);await unchanged(c.account,c.base,late);
   pass('03 already read valid second response delivered after read denial enabled: real old auth logout and local cleanup still occur; IDB/authority/backup retained (known limitation, not prevention)');
  }finally{clearTimeout(timer);deliver()}
  // 06a: use real new recovery review with restriction still active. The
  // restricted gateway reads frozen legacy data through its private function.
  await late.old.close();await late.fresh.close();
  const recovered=await late.d.c.newPage();await recovered.goto(origin+'/index.html');await login(recovered,c.account);
  await expect(recovered.locator('[data-missing-original-confirm]')).toBeVisible({timeout:35000});
  await recovered.locator('[data-missing-original-confirm]').click();await loaded(recovered);
  const rec=await idb(late.probe);assert.ok(rec.missingOriginal);
  for(const [k,v] of Object.entries(late.durable))if(!['session','revision'].includes(k))same(rec[k],v);
  same(await row(c.account,'user_app_state'),c.base);same(await authority(c.account),late.active);same(transition(c.account),late.receipt);
  same((await inspect(late.probe,c.account)).backup,late.local.backup);
  pass('06a existing narrow missing-original recovery through restricted bridge still works with old SELECT denial; frozen and active rows retained');
  await late.d.c.close();

  // 04: unique unsynced old entry, real explicit read error while online.
  const dirty=await setup(d.account,d.base);mode(d.account,'error');const dirtyAuth=countAuth(dirty.old),dirtyWrites=mutations(dirty.old);
  const denied=dirty.old.waitForResponse(readResponse,{timeout:20000});
  const unique=await dirty.old.evaluate(({TIME,record})=>{
   const a=JSON.parse(localStorage.getItem(TIME));a.push(record);localStorage.setItem(TIME,JSON.stringify(a));
   const raw=localStorage.getItem(TIME);document.querySelector('[data-cloud-logout]').click();return raw
  },{TIME,record:event('unique-p1-r1')});
  assert.equal((await denied).status(),403);
  await expect(dirty.old.locator('[data-cloud-status]')).toContainText(logoutStatus,{timeout:15000});
  const preserved={...dirty.local,raw:{...dirty.local.raw,[TIME]:unique}};
  same(await inspect(dirty.probe,d.account),preserved);same(dirtyAuth,[]);same(dirtyWrites,[]);await unchanged(d.account,d.base,dirty);
  // Cut all remote transport from the old context while it still has its
  // unsynced data; do not make a network success while offline.
  await dirty.d.c.setOffline(true);
  await dirty.old.evaluate(()=>document.querySelector('[data-cloud-status]').textContent='offline fixture pending');
  await clickLogout(dirty.old);
  await expect(dirty.old.locator('[data-cloud-status]')).toContainText(logoutStatus,{timeout:15000});
  same(await inspect(dirty.probe,d.account),preserved);same(dirtyAuth,[]);same(dirtyWrites,[]);await unchanged(d.account,d.base,dirty);
  pass('04 unique dirty old entry retained on explicit denial and offline logout attempt; offline server protection not claimed, no auth/mutation/cleanup');
  await dirty.d.c.setOffline(false);
  await dirty.old.close();await dirty.fresh.close();
  const importer=await dirty.d.c.newPage();await importer.goto(origin+'/index.html');await login(importer,d.account);await loaded(importer);
  const imported=await authority(d.account);same(ids(imported.state),['initial','unique-p1-r1']);same(imported.state[key],original[key]);
  same(await importer.evaluate(()=>malixActiveStorage.snapshot()),imported.state);same((await inspect(dirty.probe,d.account)).raw,preserved.raw);same((await inspect(dirty.probe,d.account)).backup,preserved.backup);
  same(await row(d.account,'user_app_state'),d.base);await importer.reload();await loaded(importer);same(await authority(d.account),imported);
  pass('06b late unique old entry imports exactly once through existing restricted bridge with old read denial active; original and frozen row retained');
  await dirty.d.c.close();

  // 05: a non-migrated account with candidate mode set must still have
  // actual legitimate old reads and normal clean logout.
  mode(e.account,'error');await checkRead(e.account,'allowed');
  const control=await device(),controlOld=await openOld(control,e.account,e.base);
  const controlProbe=await control.c.newPage();await controlProbe.goto(origin+'/legacy/missing-fixture');
  const ctlAuth=countAuth(controlOld);await clickLogout(controlOld);
  await controlProbe.waitForFunction(()=>localStorage.getItem('malixLocalOwnerV1')===null&&localStorage.getItem('malix-explicit-logout-v1')==='1');
  same((await inspect(controlProbe,e.account)).raw,{});same(ctlAuth.length,1);same(await row(e.account,'user_app_state'),e.base);same(await authority(e.account),null);
  pass('05 not-yet-migrated control account retains legitimate read and normal clean logout, no new authority created');
  await control.c.close();

  // 07: only phase/permission compatibility of existing checkpoint rollback;
  // no new HTTP rollback route and no production downgrade.
  const rb=await setup(f.account,f.base);await rb.old.close();await rb.fresh.close();mode(f.account,'error');await checkRead(f.account,'error');
  const {gateway,hash}=require('./transition-gateway-4b6.cjs'),cloud=fs.readFileSync(path.join(__dirname,'../../cloud-sync.js'),'utf8');
  const merge=new Function(cloud.slice(cloud.indexOf('  const V1_KEY_MODE='),cloud.indexOf('  async function fingerprint('))+';return mergeSnapshotsV1')();
  const gw=gateway({api:api.origin,anon,db:bridgeDB.href,merge,restricted:true});
  const existing=await idb(rb.probe);same(existing.raw,rb.active.state);
  const synthetic={format:'malix-4b4-synthetic-v1',state:{owner:'synthetic-'+f.account.id,session:f.account.sid,epoch:existing.epoch,revision:existing.revision,raw:existing.raw,base:existing.base}};
  const bundle={...synthetic,digest:hash(synthetic)},checkpoint=await gw.checkpoint(f.account.token,bundle,rb.active.updated_at);
  const token=await freshToken(f.account);
  const result=await gw.rollback(f.account.token,checkpoint,bundle,existing.raw,token,async()=>{
   const r=await idb(rb.probe);return {token:{owner:synthetic.state.owner,session:synthetic.state.session,epoch:r.epoch,revision:r.revision},raw:r.raw}
  });
  same(result.phase,'legacy');same(result.state,existing.raw);same(await authority(f.account),null);
  same((await row(f.account,'user_app_state')).state,existing.raw);
  const post=await readLegacy(f.account,token);assert.equal(post.status,200);same((await post.json())[0].state,existing.raw);
  same(await idb(rb.probe),existing);same((await inspect(rb.probe,f.account)).backup,rb.local.backup);
  pass('07 phase-dependent read experiment does not prevent restricted synthetic checkpoint rollback or authorized legacy read after return to legacy phase; not operational production rollback');
  await rb.d.c.close();
 }finally{if(browser)await browser.close();if(front)await new Promise(resolve=>front.close(resolve));child.kill();await new Promise(resolve=>{if(child.exitCode!==null||child.signalCode!==null)resolve();else child.once('exit',resolve)})}
})().catch(e=>{console.error(e.message);process.exitCode=1});
