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
const password='Synthetic-4b04-'+randomUUID(),bridgePassword=randomBytes(32).toString('hex');
const bridgeDB=new URL(db);bridgeDB.username='malix_4b03_bridge';bridgeDB.password=bridgePassword;
const pgEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));pgEnv.PGCONNECT_TIMEOUT='5';
function sql(url,query){return spawnSync('psql',[url.href,'-XAt','-v','ON_ERROR_STOP=1','-c',query],{encoding:'utf8',env:pgEnv,timeout:30000})}
function checked(result){assert.equal(result.status,0,'isolated SQL failed');return result.stdout.trim()}
const pass=label=>console.log('TRANSITION-4B-04 PASS '+label);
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
  const a=await auth('old-a-'+randomUUID()+'@example.invalid'),b=await auth('old-b-'+randomUUID()+'@example.invalid');
  const base=await seed(a,original),other=await seed(b,{[TIME]:JSON.stringify([event('other-account')])});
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
  const live=await device(),offline=await device(),old=await openOld(live),late=await openOld(offline);
  await offline.c.setOffline(true);await append(late,'offline-old');const offlineRaw=await raw(late);
  assert.deepEqual(ids(offlineRaw),['initial','offline-old']);
  const fresh=await live.c.newPage();await fresh.goto(origin+'/index.html');await login(fresh,a);await loaded(fresh);
  assert.deepEqual(await fresh.evaluate(()=>malixActiveStorage.snapshot()),original);
  assert.deepEqual(await raw(old),original);
  assert.equal(await old.evaluate(()=>JSON.parse(localStorage.getItem('malixProfileMigrationV1')).state),'verified');
  assert.deepEqual(await row(a,'user_app_state'),base);
  const active=await row(a,'malix_4b5_state');assert.deepEqual(active.state,original);
  pass('01 exact main tab and offline device before same-origin verified migration; original and authority retained');
  // The actual pre-fence client may still write locally. Capture its real
  // sync outcome; a 2xx with zero modified rows is also a blocked CAS.
  const response=old.waitForResponse(r=>r.url().includes('/rest/v1/user_app_state')&&['PATCH','POST'].includes(r.request().method()),{timeout:20000});
  await append(old,'late-same-profile');
  const denied=await response;assert.ok(!denied.ok()||((await denied.json()).length===0),'old actual write was not blocked');
  assert.deepEqual(ids(await raw(old)),['initial','late-same-profile']);
  assert.deepEqual(await row(a,'user_app_state'),base);assert.deepEqual(await row(a,'malix_4b5_state'),active);
  await expect(fresh.locator('#malixAuthGate')).toBeVisible({timeout:20000});
  assert.equal(await fresh.evaluate(()=>malixActiveStorage.ready()),false);
  pass('02 pre-fence local write observed, real legacy HTTP write denied, verified new tab closes access; server unchanged');
  // Stop the old writer before reopening the verified release. The common
  // frozen base must permit import and not duplicate the entry.
  const lateRaw=await raw(old);await old.close();await fresh.reload();await loaded(fresh);
  const sameMerged=await row(a,'malix_4b5_state');
  assert.deepEqual(ids(sameMerged.state),['initial','late-same-profile']);assert.deepEqual(await raw(fresh),lateRaw);
  await fresh.reload();await loaded(fresh);assert.deepEqual(await row(a,'malix_4b5_state'),sameMerged);
  pass('03 same-profile late write safely imported after old writer stops; repeated reload does not replay; exact raw retained');
  // The other profile had no migration marker when reconnecting.
  for(let i=0;i<2;i++){
   await offline.c.setOffline(false);
   const write=late.waitForResponse(r=>r.url().includes('/rest/v1/user_app_state')&&['PATCH','POST'].includes(r.request().method()),{timeout:20000});
   await late.evaluate(()=>document.querySelector('[data-cloud-push]').click());
   const reply=await write;assert.ok(!reply.ok()||((await reply.json()).length===0),'offline legacy write was not blocked');
   assert.deepEqual(await raw(late),offlineRaw);assert.deepEqual(await row(a,'malix_4b5_state'),sameMerged);
   await offline.c.setOffline(true);
  }
  await offline.c.setOffline(false);
  await late.evaluate(()=>document.querySelector('[data-cloud-logout]').click());
  await expect(late.locator('[data-cloud-status]')).toContainText('Utloggningen kunde inte slutföras säkert.',{timeout:15000});await expect(late.locator('#malixAuthGate')).toBeHidden();assert.deepEqual(await raw(late),offlineRaw);
  pass('04 repeated reconnect and old logout attempt preserve offline raw; new authority unchanged');
  await late.close();
  const foreign=await offline.c.newPage();await foreign.goto(origin+'/index.html');await login(foreign,b);
  await expect(foreign.locator('[data-gate-status]')).toContainText('Övergången är inte klar.',{timeout:45000});
  assert.equal(await foreign.evaluate(()=>malixActiveStorage.ready()),false);
  assert.deepEqual(await raw(foreign),offlineRaw);assert.deepEqual(await row(b,'user_app_state'),other);assert.equal(await row(b,'malix_4b5_state'),null);
  await foreign.close();
  pass('05 foreign login cannot take over offline source or activate other account');
  const returning=await offline.c.newPage();let dropped=false;
  await returning.route(origin+'/bridge',async r=>{
   const body=r.request().postDataJSON();
   if(body?.action==='profile-import'&&!dropped){const res=await r.fetch();assert.equal(res.status(),200);dropped=true;await r.abort('failed');return}
   return r.continue();
  });
  await returning.goto(origin+'/index.html');await login(returning,a);
  await expect(returning.locator('[data-gate-status]')).toContainText('Övergången är inte klar.',{timeout:45000});
  assert.ok(dropped);assert.equal(await returning.evaluate(()=>malixActiveStorage.ready()),false);
  const merged=await row(a,'malix_4b5_state');assert.deepEqual(ids(merged.state),['initial','late-same-profile','offline-old']);
  assert.equal(merged.state[key],original[key]);assert.deepEqual(await raw(returning),offlineRaw);
  await returning.reload();await loaded(returning);
  assert.deepEqual(await returning.evaluate(()=>malixActiveStorage.snapshot()),merged.state);
  assert.deepEqual(await row(a,'malix_4b5_state'),merged);
  assert.deepEqual(await raw(returning),offlineRaw);assert.deepEqual(await row(a,'user_app_state'),base);assert.deepEqual(await row(b,'user_app_state'),other);
  pass('06 lost committed import response, stopped startup, reload resumes exactly once; both profiles and other account retain data');
 }finally{if(browser)await browser.close();if(front)await new Promise(resolve=>front.close(resolve));child.kill();await new Promise(resolve=>{if(child.exitCode!==null||child.signalCode!==null)resolve();else child.once('exit',resolve)})}
})().catch(e=>{console.error(e.message);process.exitCode=1});
