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
const password='Synthetic-4b04-07-'+randomUUID(),bridgePassword=randomBytes(32).toString('hex');
const bridgeDB=new URL(db);bridgeDB.username='malix_4b03_bridge';bridgeDB.password=bridgePassword;
const pgEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));pgEnv.PGCONNECT_TIMEOUT='5';
function sql(url,query){return spawnSync('psql',[url.href,'-XAt','-v','ON_ERROR_STOP=1','-c',query],{encoding:'utf8',env:pgEnv,timeout:30000})}
function checked(result){assert.equal(result.status,0,'isolated SQL failed');return result.stdout.trim()}
const pass=label=>console.log('TRANSITION-4B-04-07 PASS '+label);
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
async function row(a,table){const r=await request('/rest/v1/'+table+'?user_id=eq.'+a.id+'&select=state,updated_at',{token:a.token});assert.ok(r.ok);return (await r.json())[0]||null}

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
 const child=spawn(process.execPath,[path.join(__dirname,'production-bridge-4b03.cjs')],{env:{PATH:process.env.PATH,HOME:process.env.HOME,MALIX_BRIDGE_ANON:anon,MALIX_BRIDGE_DB:bridgeDB.href,MALIX_TEST_SDK:process.env.MALIX_TEST_SDK},stdio:['ignore','pipe','pipe']});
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
  const a=await auth('clean-'+randomUUID()+'@example.invalid'),b=await auth('dirty-'+randomUUID()+'@example.invalid'),c=await auth('race-'+randomUUID()+'@example.invalid');
  const base=await seed(a,original),other=await seed(b,original),raceBase=await seed(c,original);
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
  async function openOld(d,account=a,legacyRow=base){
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
  // 07-A: no unsynced data. Old code is truly equal to its frozen server
  // view, but unaware that an activated generation still needs the source.
  const clean=await setup(a,base),cleanAuth=countAuth(clean.old);
  await clickLogout(clean.old);
  await clean.probe.waitForFunction(()=>localStorage.getItem('malixLocalOwnerV1')===null&&localStorage.getItem('malix-explicit-logout-v1')==='1'&&localStorage.getItem('malix-my-time-v1')===null);
  const cleanAfter=await inspect(clean.probe,a);
  same(cleanAfter.raw,{});same(cleanAfter.owner,null);same(cleanAfter.meta,null);same(cleanAfter.journal,null);
  same(cleanAfter.fence,clean.local.fence);same(cleanAfter.backup,clean.local.backup);same(cleanAuth.length,1);
  await unchanged(a,base,clean);
  await expect(clean.fresh.locator('#malixAuthGate')).toBeVisible({timeout:20000});
  same(await clean.fresh.evaluate(()=>malixActiveStorage.ready()),false);
  console.log('07-A observed clean local removal plus unchanged authoritative/IDB data; attempting explicit same-account login');
  await clean.fresh.close();clean.fresh=await clean.d.c.newPage();await clean.fresh.goto(origin+'/index.html');await login(clean.fresh,a);
  await expect(clean.fresh.locator('[data-gate-status]')).toContainText('Övergången är inte klar.',{timeout:45000});
  same(await clean.fresh.evaluate(()=>malixActiveStorage.ready()),false);
  await unchanged(a,base,clean);
  pass('07-A actual clean logout removes legacy raw and owner/base despite active migration; old/new server rows, receipt, IDB and recovery copy unchanged; verified new start blocked');
  await clean.d.c.close();

  // 07-B: the old UI still says Synkad in the debounce interval. Append
  // unique data and request logout in the same JS task; no earlier failed
  // background sync is allowed to be the reason logout is refused.
  const dirty=await setup(b,other),dirtyAuth=countAuth(dirty.old);
  const write=dirty.old.waitForResponse(r=>r.url().includes('/rest/v1/user_app_state')&&['PATCH','POST'].includes(r.request().method()),{timeout:20000});
  const observed=await dirty.old.evaluate(({TIME,record})=>{
   const a=JSON.parse(localStorage.getItem(TIME));a.push(record);localStorage.setItem(TIME,JSON.stringify(a));
   const status=document.querySelector('[data-cloud-summary-status]').textContent;
   const raw=localStorage.getItem(TIME);document.querySelector('[data-cloud-logout]').click();return {status,raw}
  },{TIME,record:event('unique-before-logout')});
  same(observed.status,'Synkad');const refused=await write;assert.ok(!refused.ok()||((await refused.json()).length===0),'legacy logout unexpectedly wrote');
  await expect(dirty.old.locator('[data-cloud-status]')).toContainText(logoutStatus,{timeout:15000});
  await expect(dirty.old.locator('#malixAuthGate')).toBeHidden();
  const dirtyAfter=await inspect(dirty.probe,b);
  same(dirtyAfter,{...dirty.local,raw:{...dirty.local.raw,[TIME]:observed.raw}},'all unique raw and protected legacy metadata retained');
  same(dirtyAuth.length,0);await unchanged(b,other,dirty);
  pass('07-B UI still Synkad with unique pending local entry; logout attempts real fenced write, refuses before auth logout; exact source and server/IDB receipt unchanged');
  await dirty.d.c.close();

  // 07-C: logout was clean at both actual remote checks. Hold the real
  // auth logout response after GoTrue commits; a local writer changes the
  // snapshot before the old logout can perform its local cleanup.
  const race=await setup(c,raceBase),raceAuth=countAuth(race.old);
  let deliver,committed;const held=new Promise(resolve=>deliver=resolve),authCommitted=new Promise(resolve=>committed=resolve);
  await race.old.route(logoutURL,async route=>{
   const response=await route.fetch();committed(response.status());
   await held;await route.fulfill({response});
  });
  await clickLogout(race.old);
  let timer;try{
   const status=await Promise.race([authCommitted,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('actual auth logout did not reach server')),20000))]);assert.ok(status>=200&&status<300);
   same(await inspect(race.probe,c),race.local,'source unchanged at committed auth logout');
   await append(race.old,'unique-during-logout');
   const during=await inspect(race.probe,c);same(ids(during.raw),['initial','unique-during-logout']);
   same(during.owner,c.id);same(during.meta,race.local.meta);same(during.fence,race.local.fence);
   deliver();
   await expect(race.old.locator('#malixAuthGate')).toBeVisible({timeout:20000});
   await expect(race.old.locator('[data-gate-status]')).toContainText(logoutStatus,{timeout:15000});
   same(await inspect(race.probe,c),during,'exact unique local data retained after actual auth logout');
   same(raceAuth.length,1);await unchanged(c,raceBase,race);
   await race.old.close();await race.fresh.close();race.fresh=await race.d.c.newPage();await race.fresh.goto(origin+'/index.html');await login(race.fresh,c);await loaded(race.fresh);
   const merged=await authority(c);same(ids(merged.state),['initial','unique-during-logout']);
   same(merged.state[key],original[key]);same(await race.fresh.evaluate(()=>malixActiveStorage.snapshot()),merged.state);
   const imported=await inspect(race.probe,c);same(imported.raw,during.raw);same(imported.backup,during.backup);
   await race.fresh.reload();await loaded(race.fresh);same(await authority(c),merged,'import not replayed');
   same(await row(c,'user_app_state'),raceBase);same(await authority(a),clean.active);same(await authority(b),dirty.active);
   pass('07-C actual auth logout committed before a late unique local write; old cleanup refuses, exact source survives; new verified start imports once');
  }finally{clearTimeout(timer);deliver()}
  await race.d.c.close();
 }finally{if(browser)await browser.close();if(front)await new Promise(resolve=>front.close(resolve));child.kill();await new Promise(resolve=>{if(child.exitCode!==null||child.signalCode!==null)resolve();else child.once('exit',resolve)})}
})().catch(e=>{console.error(e.message);process.exitCode=1});
