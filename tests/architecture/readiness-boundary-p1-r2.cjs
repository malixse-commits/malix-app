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
const password='Synthetic-P1-R2-'+randomUUID(),bridgePassword=randomBytes(32).toString('hex');
const bridgeDB=new URL(db);bridgeDB.username='malix_4b03_bridge';bridgeDB.password=bridgePassword;
const pgEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));pgEnv.PGCONNECT_TIMEOUT='5';
function sql(url,query){return spawnSync('psql',[url.href,'-XAt','-v','ON_ERROR_STOP=1','-c',query],{encoding:'utf8',env:pgEnv,timeout:30000})}
function checked(result){assert.equal(result.status,0,'isolated SQL failed');return result.stdout.trim()}
const pass=label=>console.log('P1-R2 PASS '+label);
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
  const a=await auth('status-'+randomUUID()+'@example.invalid'),b=await auth('consent-'+randomUUID()+'@example.invalid');
  const base=await seed(a,original),other=await seed(b,original);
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
  // No prepare, activate, initialize or migration API is allowed to
  // reach the server in this entire test. The status command is read-only.
  const status=async account=>{
   const r=await fetch(origin+'/bridge',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+account.token,'Content-Type':'application/json'},body:JSON.stringify({action:'status'}),redirect:'error'});
   assert.equal(r.status,200);const body=await r.json();assert.equal(body.ok,true);return body
  };
  const noTransition=async account=>{
   same(checked(sql(db,"select count(*) from malix_4b6_private.transition where user_id='"+account.id+"'::uuid")),'0');
   same(await row(account,'malix_4b5_state'),null)
  };
  const probeFor=async d=>{const p=await d.c.newPage();await p.goto(origin+'/legacy/missing-fixture');return p};
  const addBackup=async(p,a)=>{
   const key='malixRecoveryBackupV1:'+encodeURIComponent(a.id),value=JSON.stringify({version:1,userId:a.id,recoveryId:'synthetic-p1-r2',backups:[{userId:a.id,source:'LOCAL',snapshot:{'malix-future-test':'unique archived bytes'}}]});
   await p.evaluate(({key,value})=>localStorage.setItem(key,value),{key,value});return value;
  };
  // 01: status cannot distinguish the verified current account's clean
  // state from a known, disconnected browser profile with unique data.
  const live=await device(),remote=await device(),old=await openOld(live,a,base),late=await openOld(remote,a,base);
  const localProbe=await probeFor(live),lateProbe=await probeFor(remote);
  const retained=await addBackup(late,a),initial=await status(a);
  same(initial.phase,'legacy');assert.ok(initial.legacy_version);same(initial.new_version,null);await noTransition(a);
  same(await raw(old),original);same(await raw(late),original);
  await remote.c.setOffline(true);
  assert.equal(await late.evaluate(()=>navigator.onLine),false);
  await append(late,'unique-offline-p1-r2');
  const pending=await inspect(lateProbe,a);
  same(ids(pending.raw),['initial','unique-offline-p1-r2']);same(pending.backup,retained);
  same(await status(a),initial,'read-only legacy status indistinguishable after offline-only edit');
  same(await row(a,'user_app_state'),base);same(await inspect(lateProbe,a),pending);await noTransition(a);
  pass('01 legacy status is byte-equivalent before/after actual separate offline unique edit; status cannot establish account REDO; original and backup retained; no transition');

  // 02: a returning old source may have a pending write; hold actual
  // request *before* network, observe old status, then allow ordinary
  // legacy synchronization (not a migration), observe updated version.
  // Wait for the offline debounce attempt to settle before reconnect.
  await late.waitForTimeout(1200);
  let deliver,arrived;const hold=new Promise(r=>deliver=r),seen=new Promise(r=>arrived=r);let once=false;
  await late.route(u=>u.origin===api.origin&&u.pathname==='/rest/v1/user_app_state',async route=>{
   if(!once&&['PATCH','POST'].includes(route.request().method())){
    once=true;arrived();await hold;if(!late.isClosed())await route.continue();return
   }
   return route.continue()
  });
  await remote.c.setOffline(false);assert.equal(await late.evaluate(()=>navigator.onLine),true);
  await late.evaluate(()=>document.querySelector('[data-cloud-push]').click());
  let timer;
  try{
   await Promise.race([seen,new Promise((_,j)=>timer=setTimeout(()=>j(Error('returning real legacy write not reached')),20000))]);
   same(await status(a),initial);same((await inspect(lateProbe,a)).raw,pending.raw);same(await row(a,'user_app_state'),base);
   const wrote=late.waitForResponse(r=>r.url().includes('/rest/v1/user_app_state')&&['PATCH','POST'].includes(r.request().method()),{timeout:20000});
   deliver();assert.ok((await wrote).ok());
   await expect.poll(async()=>ids((await row(a,'user_app_state')).state),{timeout:15000}).toEqual(['initial','unique-offline-p1-r2']);
   const newer=await status(a);same(newer.phase,'legacy');assert.notEqual(newer.legacy_version,initial.legacy_version);same(newer.new_version,null);
   same((await inspect(lateProbe,a)).raw,pending.raw);same((await inspect(lateProbe,a)).backup,retained);
   await noTransition(a);
   pass('02 returning legacy pending request is invisible to status until actual ordinary legacy save; changed server version then visible; unique source/backup retained; no transition');
  }finally{clearTimeout(timer);deliver()}
  await remote.c.close();await live.c.close();

  // 03: new-generation sign-in currently tries to prepare automatically.
  // This is a negative boundary probe, not an activation. Block all
  // write-capable bridge operations before they reach the server.
  const consent=await device(),source=await openOld(consent,b,other),probe=await probeFor(consent);
  await addBackup(source,b);const before=await inspect(probe,b),beforeStatus=await status(b);same(before.fence,null);
  const p=await consent.c.newPage(),requested=[];
  await p.route(origin+'/bridge',async route=>{
   const action=route.request().postDataJSON()?.action;requested.push(action);
   if(action==='status')return route.continue();
   return route.abort('failed')
  });
  await p.goto(origin+'/index.html');await login(p,b);
  await expect(p.locator('[data-gate-status]')).toContainText('Övergången är inte klar.',{timeout:35000});
  assert.ok(requested.includes('prepare'),'expected existing automatic prepare attempt after sign-in, without explicit readiness consent');
  assert.ok(requested.every(x=>['status','prepare'].includes(x)),'unexpected bridge operation');
  await expect(p.locator('#malixAuthGate')).toBeVisible();same(await p.evaluate(()=>malixActiveStorage.ready()),false);
  const after=await inspect(probe,b);const marker=JSON.parse(after.fence);same(marker.owner,b.id);same(marker.state,'pending');assert.match(marker.digest,/^[0-9a-f]{64}$/);
  same(after,{...before,fence:after.fence},'all old bytes/owner/base/journal/backup preserved except existing pending marker');
  same(await status(b),beforeStatus);same(await row(b,'user_app_state'),other);await noTransition(b);
  if((await probe.evaluate(()=>indexedDB.databases())).some(x=>x.name==='malix-4b7-integration-auth'))same(await idb(probe),undefined);
  pass('03 existing test startup requests prepare immediately after sign-in without a REDO decision or consent; test blocked request before network; no prepared/active server row or IDB active record; local pending marker is real side effect (gap, not protection)');
  await consent.c.close();
 }finally{if(browser)await browser.close();if(front)await new Promise(resolve=>front.close(resolve));child.kill();await new Promise(resolve=>{if(child.exitCode!==null||child.signalCode!==null)resolve();else child.once('exit',resolve)})}
})().catch(e=>{console.error(e.message);process.exitCode=1});
