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
const password='Synthetic-4b04-09-'+randomUUID(),bridgePassword=randomBytes(32).toString('hex');
const bridgeDB=new URL(db);bridgeDB.username='malix_4b03_bridge';bridgeDB.password=bridgePassword;
const pgEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));pgEnv.PGCONNECT_TIMEOUT='5';
function sql(url,query){return spawnSync('psql',[url.href,'-XAt','-v','ON_ERROR_STOP=1','-c',query],{encoding:'utf8',env:pgEnv,timeout:30000})}
function checked(result){assert.equal(result.status,0,'isolated SQL failed');return result.stdout.trim()}
const pass=label=>console.log('TRANSITION-4B-04-09 PASS '+label);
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
  // Actual native write request succeeds, then the entire transaction aborts.
  const abort=await setup(a.account,a.base);await clearOld(abort);
  const missing=await inspect(abort.probe,a.account);
  let p=await loginNew(abort,a.account);await review(p);
  await p.evaluate(()=>{
   window.__09Abort=0;
   const put=IDBObjectStore.prototype.put;
   IDBObjectStore.prototype.put=function(value,key){
    const req=put.call(this,value,key);
    if(this.name==='records'&&key==='active'&&value.missingOriginal){
     const tx=this.transaction;req.addEventListener('success',()=>{window.__09Abort++;tx.abort()},{once:true});
    }
    return req
   }
  });
  await p.locator('[data-missing-original-confirm]').click();await blocked(p);
  assert.equal(await p.evaluate(()=>window.__09Abort),1);
  await unchanged(a.account,a.base,abort);same(await inspect(abort.probe,a.account),missing);
  await p.close();p=await loginNew(abort,a.account);await review(p);
  const calls=[];p.on('request',r=>{if(r.url()===origin+'/bridge')calls.push(r.postDataJSON()?.action)});
  await p.locator('[data-missing-original-confirm]').click();await loaded(p);
  const accepted=await idb(abort.probe);assert.ok(accepted.missingOriginal);
  for(const [k,v] of Object.entries(abort.durable))if(!['session','revision'].includes(k))same(accepted[k],v,'preserved '+k);
  await p.reload();await loaded(p);same((await idb(abort.probe)).missingOriginal,accepted.missingOriginal);
  same(await authority(a.account),abort.active);same(transition(a.account),abort.receipt);same(await inspect(abort.probe,a.account),missing);
  assert.ok(!calls.some(x=>['profile-import','save','initialize'].includes(x)));
  pass('01 real IDB put success then abort: byte-exact rollback; fresh explicit retry and reload reuse one receipt, no server writes');await abort.d.c.close();

  // Two real browsing contexts (tabs in the same profile), using the
  // same genuine authenticated session copied by the browser opener.
  const both=await setup(b.account,b.base);await clearOld(both);
  p=await loginNew(both,b.account);await review(p);
  const popupPromise=p.waitForEvent('popup');await p.evaluate(url=>window.open(url,'_blank'),origin+'/index.html');
  const q=await popupPromise;await review(q);
  const held=async page=>{
   let arrived,release;const seen=new Promise(r=>arrived=r),wait=new Promise(r=>release=r);let once=false;
   await page.route(origin+'/bridge',async route=>{
    if(!once&&route.request().postDataJSON()?.action==='missing-original-review'){
     once=true;const res=await route.fetch();assert.equal(res.status(),200);arrived();await wait;if(!page.isClosed())return route.fulfill({response:res});
    }return route.continue()
   });
   return {seen,release}
  };
  const bHold=await held(q);
  await q.locator('[data-missing-original-confirm]').click();
  await Promise.race([bHold.seen,new Promise((_,j)=>setTimeout(()=>j(Error('held second review not reached')),20000))]);
  await p.locator('[data-missing-original-confirm]').click();await loaded(p);
  await p.route(origin+'/bridge',r=>r.request().postDataJSON()?.action==='save'?r.abort('failed'):r.continue());
  await p.evaluate(async date=>malixActiveStorage.adjustWater(date,200),date);
  const pending=await idb(both.probe);assert.equal(pending.dirty,true);assert.ok(pending.raw['malix-water-v1']);
  bHold.release();await blocked(q);same(await idb(both.probe),pending);same(await authority(b.account),both.active);same(transition(b.account),both.receipt);
  pass('02 real parallel tab edits after stale confirmation request: dirty record retained; second approval refused');
  await p.close();await q.close();
  p=await both.d.c.newPage();
  await p.route(origin+'/bridge',r=>r.request().postDataJSON()?.action==='save'?r.abort('failed'):r.continue());
  await p.goto(origin+'/index.html');await login(p,b.account);
  const failures=[];
  async function checkBlocked(page,label){
   await page.waitForFunction(()=>window.malixAccountDataReady?.()===true||document.querySelector('[data-gate-status]')?.textContent.includes('Övergången är inte klar.'),{},{timeout:35000});
   const state=await page.evaluate(()=>({ready:window.malixAccountDataReady?.()===true,storage:malixActiveStorage.ready(),gateHidden:document.querySelector('#malixAuthGate').hidden}));
   console.log('TRANSITION-4B-04-09 OBSERVED '+label+' '+JSON.stringify(state));
   if(state.ready){failures.push(label);return false}
   await blocked(page);return true
  }
  if(await checkBlocked(p,'03 dirty receipt reuse')){
   same(await idb(both.probe),pending);same(await authority(b.account),both.active);
   pass('03 previously approved receipt cannot authorize dirty local data on subsequent login')
  }
  await both.d.c.close();

  // In-flight confirmation in a closing/reloading tab never belongs
  // to the next page or the next account.
  const interrupted=await setup(c.account,c.base);await clearOld(interrupted);
  p=await loginNew(interrupted,c.account);await review(p);
  const reloadHold=await held(p);await p.locator('[data-missing-original-confirm]').click();
  await Promise.race([reloadHold.seen,new Promise((_,j)=>setTimeout(()=>j(Error('reload hold not reached')),20000))]);
  await p.close();reloadHold.release();
  await unchanged(c.account,c.base,interrupted);
  p=await loginNew(interrupted,d.account);await blocked(p);await p.close();
  await unchanged(c.account,c.base,interrupted);
  p=await loginNew(interrupted,c.account);await review(p);
  await p.locator('[data-missing-original-confirm]').click();await loaded(p);
  const cReceipt=(await idb(interrupted.probe)).missingOriginal;assert.ok(cReceipt);
  await p.reload();await loaded(p);same((await idb(interrupted.probe)).missingOriginal,cReceipt);
  pass('04 in-flight tab closure, foreign login and same-owner reload do not bypass the receipt boundary');await interrupted.d.c.close();

  // Parallel real logout while another tab's reviewed response is held.
  const exit=await setup(d.account,d.base);await clearOld(exit);
  p=await loginNew(exit,d.account);await review(p);
  const pop=p.waitForEvent('popup');await p.evaluate(url=>{window.open(url,'_blank')},origin+'/index.html');
  const other=await pop;await review(other);
  const exitHold=await held(p);
  await p.locator('[data-missing-original-confirm]').click();
  await Promise.race([exitHold.seen,new Promise((_,j)=>setTimeout(()=>j(Error('logout hold not reached')),20000))]);
  const exitResponse=other.waitForResponse(r=>logoutURL(new URL(r.url())),{timeout:15000});
  await other.locator('[data-missing-original-exit]').click();assert.ok((await exitResponse).ok());
  await expect(other.locator('[data-gate-email]')).toBeVisible({timeout:15000});
  exitHold.release();
  await expect(p.locator('#malixAuthGate')).toBeVisible({timeout:15000});
  await p.waitForFunction(()=>!window.malixAccountDataReady?.()&&!document.querySelector('[data-missing-original-confirm]'));
  await unchanged(d.account,d.base,exit);
  pass('06 real concurrent same-session logout: no receipt, no account data exposed');
  await exit.d.c.close();

  // A server snapshot returned before a concurrent save is no longer
  // authoritative when its response reaches the confirming browser.
  const stale=await setup(e.account,e.base);await clearOld(stale);
  p=await loginNew(stale,e.account);await review(p);
  const h=await held(p);await p.locator('[data-missing-original-confirm]').click();
  await Promise.race([h.seen,new Promise((_,j)=>setTimeout(()=>j(Error('server hold not reached')),20000))]);
  const newer={...original,[TIME]:JSON.stringify([event('initial'),event('server-newer-during-response')])};
  const saved=await serverAction(e.account,'save',{expected:stale.active.updated_at,state:newer});assert.ok(saved.ok);
  h.release();
  if(await checkBlocked(p,'05 stale in-flight server snapshot')){
   same(await idb(stale.probe),stale.durable);same((await authority(e.account)).state,newer);same(transition(e.account),stale.receipt);
   pass('05 stale in-flight server review cannot authorize a receipt or overwrite newer authority')
  }
  await stale.d.c.close();
  // A complete historical receipt can exist if authority changes just
  // after the native IDB commit. It must not be a gate authorization.
  const postFixture=await fixture('post-commit'),post=await setup(postFixture.account,postFixture.base);await clearOld(post);
  p=await loginNew(post,postFixture.account);await review(p);
  let reads=0,arrive,release;
  const arrived=new Promise(r=>arrive=r),released=new Promise(r=>release=r);
  await p.route(origin+'/bridge',async route=>{
   if(route.request().postDataJSON()?.action==='missing-original-review'&&++reads===3){arrive();await released}
   return route.continue()
  });
  await p.locator('[data-missing-original-confirm]').click();
  await Promise.race([arrived,new Promise((_,j)=>setTimeout(()=>j(Error('post-commit verification not reached')),20000))]);
  const postRecord=await idb(post.probe);assert.ok(postRecord.missingOriginal);
  for(const [k,v] of Object.entries(post.durable))if(!['session','revision'].includes(k))same(postRecord[k],v,'post-commit preserved '+k);
  const postNewer={...original,[TIME]:JSON.stringify([event('initial'),event('server-newer-after-local-commit')])};
  assert.ok((await serverAction(postFixture.account,'save',{expected:post.active.updated_at,state:postNewer})).ok);
  release();await blocked(p);same(await idb(post.probe),postRecord);
  same((await authority(postFixture.account)).state,postNewer);same(transition(postFixture.account),post.receipt);
  await p.close();p=await loginNew(post,postFixture.account);await blocked(p);same(await idb(post.probe),postRecord);
  pass('07 server changes after local receipt commit: complete historical receipt retained but no gate opening or overwrite, later login remains blocked');
  await post.d.c.close();
  assert.deepEqual(failures,[],'reproduced unsafe authorizations');
 }finally{if(browser)await browser.close();if(front)await new Promise(resolve=>front.close(resolve));child.kill();await new Promise(resolve=>{if(child.exitCode!==null||child.signalCode!==null)resolve();else child.once('exit',resolve)})}
})().catch(e=>{console.error(e.message);process.exitCode=1});
