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
const password='Synthetic-4b04-08-'+randomUUID(),bridgePassword=randomBytes(32).toString('hex');
const bridgeDB=new URL(db);bridgeDB.username='malix_4b03_bridge';bridgeDB.password=bridgePassword;
const pgEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));pgEnv.PGCONNECT_TIMEOUT='5';
function sql(url,query){return spawnSync('psql',[url.href,'-XAt','-v','ON_ERROR_STOP=1','-c',query],{encoding:'utf8',env:pgEnv,timeout:30000})}
function checked(result){assert.equal(result.status,0,'isolated SQL failed');return result.stdout.trim()}
const pass=label=>console.log('TRANSITION-4B-04-08 PASS '+label);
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
  const fixture=async label=>{const account=await auth(label+'-'+randomUUID()+'@example.invalid');return {account,base:await seed(account,original)}};
  const a=await fixture('resume'),b=await fixture('foreign'),c=await fixture('stale'),d=await fixture('dirty'),e=await fixture('legacy');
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
  async function clearOld(f){
   await clickLogout(f.old);await f.probe.waitForFunction(()=>localStorage.getItem('malixLocalOwnerV1')===null&&localStorage.getItem('malix-explicit-logout-v1')==='1'&&localStorage.getItem('malix-my-time-v1')===null);
   await expect(f.fresh.locator('#malixAuthGate')).toBeVisible({timeout:20000});await f.old.close();await f.fresh.close();
  }
  const loginNew=async(f,account)=>{const p=await f.d.c.newPage();await p.goto(origin+'/index.html');await login(p,account);return p};
  const review=async p=>{await expect(p.locator('[data-missing-original-confirm]')).toBeVisible({timeout:35000});assert.equal(await p.evaluate(()=>malixActiveStorage.ready()),false);await expect(p.locator('main')).toBeHidden()};
  const blocked=async p=>{await expect(p.locator('[data-gate-status]')).toContainText('Övergången är inte klar.',{timeout:35000});assert.equal(await p.evaluate(()=>malixActiveStorage.ready()),false);await expect(p.locator('[data-missing-original-confirm]')).toHaveCount(0);await expect(p.locator('main')).toBeHidden()};
  const serverAction=async(account,action,args={})=>{const r=await fetch(origin+'/bridge',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+account.token,'Content-Type':'application/json'},body:JSON.stringify({action,...args}),redirect:'error'});assert.equal(r.status,200);return r.json()};
  // 01: exact pre-fence legacy clean logout is only the trigger; verify
  // explicit cancel, then explicit resume with no raw mutation/import.
  const resume=await setup(a.account,a.base);await clearOld(resume);
  const missing=await inspect(resume.probe,a.account);same(missing.raw,{});same(missing.owner,null);same(missing.meta,null);same(missing.fence,resume.local.fence);same(missing.backup,resume.local.backup);
  let p=await loginNew(resume,a.account);await review(p);
  same(await idb(resume.probe),resume.durable);await unchanged(a.account,a.base,resume);
  await p.locator('[data-missing-original-exit]').click();await expect(p.locator('[data-gate-email]')).toBeVisible();await p.close();
  same(await inspect(resume.probe,a.account),missing);await unchanged(a.account,a.base,resume);
  p=await loginNew(resume,a.account);await review(p);
  const calls=[];p.on('request',r=>{if(r.url()===origin+'/bridge')calls.push(r.postDataJSON()?.action)});
  await p.locator('[data-missing-original-confirm]').click();await loaded(p);
  same(await p.evaluate(()=>malixActiveStorage.snapshot()),original);
  const accepted=await idb(resume.probe),receipt=accepted.missingOriginal;
  assert.equal(receipt.owner,a.account.id);assert.equal(receipt.attempt,resume.receipt.attempt);assert.equal(receipt.digest,JSON.parse(missing.fence).digest);
  for(const [k,v] of Object.entries(resume.durable))if(!['session','revision'].includes(k))same(accepted[k],v,'IDB preserved '+k);
  same(await inspect(resume.probe,a.account),missing);same(await row(a.account,'user_app_state'),a.base);same(await authority(a.account),resume.active);same(transition(a.account),resume.receipt);
  assert.ok(!calls.includes('profile-import')&&!calls.includes('save')&&!calls.includes('initialize'));
  await p.reload();await loaded(p);same((await idb(resume.probe)).missingOriginal,receipt);same(await authority(a.account),resume.active);same(await inspect(resume.probe,a.account),missing);
  pass('01 verified clean missing original: explicit decline unchanged, explicit resume; exact app raw/base, backup and server receipt retained, no import or write, reload idempotent');
  const beforeNewLogout=await idb(resume.probe);
  // Real new-account logout on a recovered profile must not invoke
  // releaseClean, which would discard the only durable recovery receipt.
  const newLogout=p.waitForResponse(r=>logoutURL(new URL(r.url())),{timeout:15000});
  await p.evaluate(()=>document.querySelector('[data-cloud-logout]').click());
  assert.ok((await newLogout).ok());await p.waitForFunction(()=>!Object.keys(sessionStorage).some(k=>k.startsWith('sb-')&&k.endsWith('-auth-token')));
  await expect(p.locator('#malixAuthGate')).toBeVisible({timeout:15000});
  await expect(p.locator('[data-gate-signin]')).toBeEnabled({timeout:15000});
  same(await idb(resume.probe),beforeNewLogout);same(await inspect(resume.probe,a.account),missing);
  await p.close();p=await loginNew(resume,a.account);await loaded(p);
  same((await idb(resume.probe)).missingOriginal,receipt);same(await p.evaluate(()=>malixActiveStorage.snapshot()),original);same(await authority(a.account),resume.active);
  same(await inspect(resume.probe,a.account),missing);same(await row(a.account,'user_app_state'),a.base);same(transition(a.account),resume.receipt);
  pass('06 real new logout and same-account fresh login after recovery retains IDB, original marker and recovery receipt; no duplicate import');await resume.d.c.close();

  // 02: foreign identity, forged marker, absent IndexedDB and partial
  // source cannot be accepted, even when the server has valid authority.
  const denied=await setup(b.account,b.base);await clearOld(denied);
  const preserved=await inspect(denied.probe,b.account);
  p=await loginNew(denied,a.account);await blocked(p);await p.close();await unchanged(b.account,b.base,denied);
  await denied.probe.evaluate(({fence,raw})=>{const x=JSON.parse(raw);x.digest='0'.repeat(64);localStorage.setItem(fence,JSON.stringify(x))},{fence,raw:preserved.fence});
  p=await loginNew(denied,b.account);await blocked(p);await p.close();await unchanged(b.account,b.base,denied);
  await denied.probe.evaluate(({fence,value,owner,id})=>{localStorage.setItem(fence,value);localStorage.setItem(owner,id)},{fence,value:preserved.fence,owner,id:b.account.id});
  p=await loginNew(denied,b.account);await blocked(p);await p.close();await unchanged(b.account,b.base,denied);
  await denied.probe.evaluate(owner=>localStorage.removeItem(owner),owner);
  same(await inspect(denied.probe,b.account),preserved);
  const blank=await device(),blankProbe=await blank.c.newPage();await blankProbe.goto(origin+'/legacy/missing-fixture');
  await blankProbe.evaluate(({fence,value,logout})=>{localStorage.setItem(fence,value);localStorage.setItem(logout,'1')},{fence,value:preserved.fence,logout});
  p=await loginNew({d:blank},b.account);await blocked(p);if((await blankProbe.evaluate(()=>indexedDB.databases())).some(x=>x.name==='malix-4b7-integration-auth'))same(await idb(blankProbe),undefined);await blank.c.close();await unchanged(b.account,b.base,denied);
  pass('02 foreign account, corrupt marker, partial source and missing IDB record refused; original record/backup and both server rows unchanged');await denied.d.c.close();

  // 03: a lost read response never licenses a receipt; a stale review
  // must refuse confirmation when another device saves a newer version.
  const stale=await setup(c.account,c.base);await clearOld(stale);
  const staleMissing=await inspect(stale.probe,c.account);
  p=await stale.d.c.newPage();let dropped=false;
  await p.route(origin+'/bridge',async r=>{if(r.request().postDataJSON()?.action==='missing-original-review'&&!dropped){const response=await r.fetch();assert.equal(response.status(),200);dropped=true;await r.abort('failed');return}return r.continue()});
  await p.goto(origin+'/index.html');await login(p,c.account);await blocked(p);assert.ok(dropped);await p.close();
  same(await inspect(stale.probe,c.account),staleMissing);await unchanged(c.account,c.base,stale);
  p=await loginNew(stale,c.account);await review(p);
  const newer={...original,[TIME]:JSON.stringify([event('initial'),event('server-newer')])};
  const saved=await serverAction(c.account,'save',{expected:stale.active.updated_at,state:newer});assert.ok(saved.ok);
  await p.locator('[data-missing-original-confirm]').click();await blocked(p);
  same(await idb(stale.probe),stale.durable);same(await inspect(stale.probe,c.account),staleMissing);
  same((await authority(c.account)).state,newer);same(await row(c.account,'user_app_state'),c.base);same(transition(c.account),stale.receipt);
  await p.close();p=await loginNew(stale,c.account);await blocked(p);same(await idb(stale.probe),stale.durable);
  pass('03 committed read response lost, then server changes after review: no receipt, no overwrite, newer authority and local bytes retained; divergent retry refused');await stale.d.c.close();

  // 04: unique new-generation local data must not be discarded. Stop the
  // new client's save requests; actual legacy clean logout then removes
  // only the old source. The first missing-source review is conservative.
  const dirty=await setup(d.account,d.base);
  await dirty.fresh.route(origin+'/bridge',r=>r.request().postDataJSON()?.action==='save'?r.abort('failed'):r.continue());
  await dirty.fresh.evaluate(async date=>malixActiveStorage.adjustWater(date,200),date);
  const pending=await idb(dirty.probe);assert.equal(pending.dirty,true);assert.ok(pending.raw['malix-water-v1']);
  await clearOld(dirty);const dirtyMissing=await inspect(dirty.probe,d.account);
  p=await loginNew(dirty,d.account);await blocked(p);
  same(await idb(dirty.probe),pending);same(await inspect(dirty.probe,d.account),dirtyMissing);same(await authority(d.account),dirty.active);same(await row(d.account,'user_app_state'),d.base);
  pass('04 dirty unique IndexedDB data with missing legacy source stays locked, exact pending data and backup retained; no destructive restore');await dirty.d.c.close();

  // 05: a legacy-only logout before migration is not an activated
  // recovery and cannot create an empty transactional account.
  const before=await device(),old=await openOld(before,e.account,e.base),probe=await before.c.newPage();await probe.goto(origin+'/legacy/missing-fixture');
  await clickLogout(old);await probe.waitForFunction(()=>localStorage.getItem('malixLocalOwnerV1')===null&&localStorage.getItem('malix-explicit-logout-v1')==='1');await old.close();
  p=await loginNew({d:before},e.account);await blocked(p);
  same(await row(e.account,'user_app_state'),e.base);same(await authority(e.account),null);same((await inspect(probe,e.account)).fence,null);
  pass('05 real logout before migration cannot initialize or invent activation evidence; legacy server data unchanged');await before.c.close();
 }finally{if(browser)await browser.close();if(front)await new Promise(resolve=>front.close(resolve));child.kill();await new Promise(resolve=>{if(child.exitCode!==null||child.signalCode!==null)resolve();else child.once('exit',resolve)})}
})().catch(e=>{console.error(e.message);process.exitCode=1});
