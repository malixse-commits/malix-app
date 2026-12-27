// Real Chromium + disposable Supabase + restricted HTTP bridge. No activation.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {randomUUID,randomBytes}=require('node:crypto'),{spawn,spawnSync}=require('node:child_process');
const {hash}=require('./missing-review-gateway-p2-r1.cjs');
const api=new URL(process.env.API_URL),db=new URL(process.env.DB_URL);
assert.equal(api.href,'http://127.0.0.1:54321/');
assert.ok(['postgresql:','postgres:'].includes(db.protocol)&&['127.0.0.1','localhost'].includes(db.hostname)&&db.port==='54322'&&db.pathname==='/postgres'&&!db.search&&!db.hash);
const anon=process.env.ANON_KEY||process.env.PUBLISHABLE_KEY,admin=process.env.SERVICE_ROLE_KEY||process.env.SECRET_KEY;
assert.ok(anon&&admin&&anon!==admin);
const {chromium,expect}=require(path.join(process.env.MALIX_TEST_TOOLS,'node_modules','@playwright','test'));
const password='P2-R1-'+randomUUID(),bridgePassword=randomBytes(32).toString('hex'),generation='idb-4b-p2-r1-review-v1';
const bridgeDB=new URL(db);bridgeDB.username='malix_p2_review_reader';bridgeDB.password=bridgePassword;
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));env.PGCONNECT_TIMEOUT='5';
function sql(url,q){return spawnSync('psql',[url.href,'-XAt','-v','ON_ERROR_STOP=1','-c',q],{encoding:'utf8',env,timeout:30000})}
function checked(r){assert.equal(r.status,0,'isolated SQL failed');return r.stdout.trim()}
const json=v=>"convert_from(decode('"+Buffer.from(JSON.stringify(v)).toString('base64')+"','base64'),'UTF8')::jsonb";
const pass=s=>console.log('P2-R1 PASS '+s);
async function request(endpoint,{token=anon,key=anon,method='GET',body}={}){
 return fetch(new URL(endpoint,api),{method,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body),redirect:'error'});
}
async function auth(email){
 const r=await request('/auth/v1/admin/users',{key:admin,token:admin,method:'POST',body:{email,password,email_confirm:true}});assert.ok(r.ok);
 const {id}=await r.json();return {id,email,...await session(email)};
}
async function session(email){
 const r=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});assert.ok(r.ok);
 const {access_token:token}=await r.json();return {token,sid:JSON.parse(Buffer.from(token.split('.')[1],'base64url')).session_id};
}
const dbName='malix-4b7-integration-auth',base={'malix-my-time-v1':'[{"id":"base","title":"historical"}]'},localRaw={'malix-my-time-v1':'[{"id":"local","title":"unique local"}]'},remote={'malix-my-time-v1':'[{"id":"remote","title":"unique remote"}]'};
const state=a=>JSON.parse(checked(sql(db,"select jsonb_build_object('legacy',(select to_jsonb(x) from public.user_app_state x where user_id='"+a.id+"'::uuid),'transition',(select to_jsonb(t) from malix_4b6_private.transition t where user_id='"+a.id+"'::uuid),'new',(select to_jsonb(n) from public.malix_4b5_state n where user_id='"+a.id+"'::uuid),'checkpoints',(select count(*) from malix_4b6_private.checkpoints where user_id='"+a.id+"'::uuid),'receipts',(select count(*) from malix_4b6_private.recovery_results where user_id='"+a.id+"'::uuid))")));
async function account(){
 const a=await auth('review-'+randomUUID()+'@example.invalid');a.attempt=randomUUID();
 // Seed synthetic historical rows directly; no migration is performed.
 checked(sql(db,"insert into public.user_app_state(user_id,state) values ('"+a.id+"'::uuid,"+json(base)+"); insert into public.malix_4b5_state(user_id,state) values ('"+a.id+"'::uuid,"+json(base)+"); insert into malix_4b6_private.transition(user_id,phase,attempt,legacy_version,legacy_base,candidate,activated_version) select o.user_id,'active','"+a.attempt+"'::uuid,o.updated_at,o.state,o.state,n.updated_at from public.user_app_state o join public.malix_4b5_state n using(user_id) where o.user_id='"+a.id+"'::uuid;"));
 const t=state(a).transition;
 a.marker=hash({owner:a.id,marker:a.id,journal:null,raw:base,base,version:t.legacy_version});
 a.bytes={malixProfileMigrationV1:JSON.stringify({owner:a.id,state:'verified',digest:a.marker}),'malix-explicit-logout-v1':'1',['malixRecoveryBackupV1:'+a.id]:' {"synthetic":"exact backup"} '};
 a.record={owner:a.id,session:a.sid,epoch:randomUUID(),revision:4,mode:'active',attempt:a.attempt,raw:localRaw,base:{version:t.activated_version,raw:base},dirty:true,missingOriginal:{owner:a.id,attempt:a.attempt,digest:a.marker,legacyVersion:t.legacy_version,acceptedVersion:t.activated_version,acceptedAt:'2026-01-01T00:00:00Z'},recoveries:[{owner:a.id,raw:base,id:randomUUID()}]};
 a.args={owner:a.id,attempt:a.attempt,marker:a.marker};return a;
}
function changeServer(a,value){checked(sql(db,"update public.malix_4b5_state set state="+json(value)+" where user_id='"+a.id+"'::uuid"))}
const label=(p,s)=>expect(p.locator('[data-review-status]')).toHaveText(s,{timeout:35000});
const noVersions=p=>expect(p.locator('[data-review-versions] details')).toHaveCount(0);
(async()=>{
 checked(sql(db,"alter role malix_p2_review_reader login password '"+bridgePassword+"'"));
 assert.equal(checked(sql(bridgeDB,'select current_user')),'malix_p2_review_reader');
 for(const q of ["select malix_4b6_private.command(gen_random_uuid(),gen_random_uuid(),0,'{}'::jsonb)","select * from public.user_app_state","select * from public.malix_4b5_state","select * from malix_4b6_private.transition","update public.malix_4b5_state set state='{}'::jsonb"]){
  const r=sql(bridgeDB,q);assert.notEqual(r.status,0);assert.match(r.stderr,/permission denied/i)
 }
 const child=spawn(process.execPath,[path.join(__dirname,'missing-review-server-p2-r1.cjs')],{env:{PATH:process.env.PATH,HOME:process.env.HOME,MALIX_BRIDGE_ANON:anon,MALIX_BRIDGE_DB:bridgeDB.href,MALIX_TEST_SDK:process.env.MALIX_TEST_SDK},stdio:['ignore','pipe','pipe']});
 let browser;
 try{
  const origin=await new Promise((resolve,reject)=>{let buf='';const timer=setTimeout(()=>reject(Error('server timeout')),20000);child.stdout.on('data',chunk=>{buf+=chunk;const m=buf.match(/BRIDGE_READY (http:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timer);resolve(m[1])}});child.once('exit',()=>{clearTimeout(timer);reject(Error('server failed'))});child.once('error',reject)});
  async function call(a,action,args={}){
   const r=await fetch(origin+'/bridge',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+a.token,'Content-Type':'application/json'},body:JSON.stringify({action,...args}),redirect:'error'});return {http:r.status,...await r.json()}
  }
  browser=await chromium.launch();
  async function device(a,record=a.record,mode='normal',bytes=a.bytes){
   const c=await browser.newContext({serviceWorkers:'block'}),p=await c.newPage(),requests=[],logouts=[];
   await c.route('**/*',r=>[origin,api.origin].includes(new URL(r.request().url()).origin)?r.continue():r.abort());
   p.on('request',r=>{if(r.url()===origin+'/bridge')requests.push(r.postDataJSON()?.action);if(r.url().includes('/auth/v1/logout'))logouts.push(r.url())});
   await p.goto(origin+'/missing-fixture');await p.evaluate(({bytes,record,mode,dbName})=>{
    for(const [k,v] of Object.entries(bytes))localStorage.setItem(k,v);
    if(mode==='absent')return;
    return new Promise((res,rej)=>{const r=indexedDB.open(dbName,1);r.onupgradeneeded=()=>{r.result.createObjectStore(mode==='schema'?'unrelated':'records')};r.onerror=()=>rej(r.error);r.onsuccess=()=>{const d=r.result;if(mode==='schema'||mode==='empty'){d.close();res();return}const tx=d.transaction('records','readwrite');tx.objectStore('records').put(record,'active');tx.oncomplete=()=>{d.close();res()};tx.onabort=()=>rej(tx.error)}})
   },{bytes,record,mode,dbName});
   await p.goto(origin+'/index.html');await label(p,'EJ GRANSKAD');
   return {c,p,requests,logouts}
  }
  async function login(p,a){await p.locator('form [name=email]').fill(a.email);await p.locator('form [name=password]').fill(password);await p.locator('form button').click();await expect(p.locator('[data-review-read]')).toBeEnabled({timeout:35000})}
  async function read(p,result='GRANSKAD – PAUSAD'){await p.locator('[data-review-read]').click();await label(p,result)}
  async function bytes(p){return p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('malix')).map(k=>[k,localStorage.getItem(k)])))}
  async function existing(p){return p.evaluate(dbName=>new Promise((res,rej)=>{const req=indexedDB.open(dbName);req.onupgradeneeded=()=>{req.transaction.abort();rej(Error('missing'))};req.onerror=()=>rej(req.error);req.onsuccess=()=>{const db=req.result,tx=db.transaction('records','readonly'),r=tx.objectStore('records').get('active');tx.oncomplete=()=>{db.close();res(r.result)};tx.onabort=()=>rej(tx.error)}}),dbName)}
  async function preserved(d,a,expected){assert.deepEqual(await bytes(d.p),a.bytes);assert.deepEqual(await existing(d.p),expected);assert.deepEqual(d.logouts,[]);assert.ok(d.requests.every(x=>['review','check'].includes(x)))}
  const a=await account(),b=await account(),beforeA=state(a),beforeB=state(b);
  const d=await device(a);await login(d.p,a);await read(d.p);
  const texts=await d.p.locator('[data-review-versions] pre').allTextContents();assert.deepEqual(texts.map(JSON.parse),[localRaw,base,base]);
  await preserved(d,a,a.record);assert.deepEqual(state(a),beforeA);
  pass('A1 unique pending local state shown separately, exact original snapshot, backup, receipt and remote preserved');

  changeServer(a,remote);const divergent=state(a);await label(d.p,'PAUSAD');await read(d.p);
  assert.deepEqual((await d.p.locator('[data-review-versions] pre').allTextContents()).map(JSON.parse),[localRaw,remote,base]);
  assert.deepEqual(state(a),divergent);await preserved(d,a,a.record);
  pass('A2 actual differing synthetic server/local versions and verified historical base displayed separately');

  await d.p.locator('[data-review-wait]').click();await label(d.p,'AVSTÅTT');await noVersions(d.p);
  await preserved(d,a,a.record);assert.deepEqual(state(a),divergent);
  await d.p.reload();await label(d.p,'EJ GRANSKAD');await noVersions(d.p);await preserved(d,a,a.record);
  await login(d.p,a);
  // Abort an in-flight browser review by explicit wait; stale response cannot display.
  let release,seen;const held=new Promise(r=>release=r),arrived=new Promise(r=>seen=r);
  await d.p.route(origin+'/bridge',async route=>{if(route.request().postDataJSON()?.action==='review'){const r=await route.fetch();seen();await held;if(!d.p.isClosed())await route.fulfill({response:r});return}await route.continue()});
  await d.p.locator('[data-review-read]').click();await arrived;await d.p.locator('[data-review-wait]').click();release();await label(d.p,'AVSTÅTT');await noVersions(d.p);await d.p.unroute(origin+'/bridge');
  await preserved(d,a,a.record);assert.deepEqual(state(a),divergent);
  pass('A3 wait, reload and interrupted review retain exact local record, backup, receipt and server state');

  await login(d.p,b);await read(d.p,'PAUSAD');await noVersions(d.p);
  const f=await call(b,'review',a.args);assert.equal(f.http,403);assert.equal(f.remote,undefined);
  const r=await call(a,'review',a.args);assert.equal(r.http,200);
  const another={...a,...await session(a.email)};assert.equal((await call(another,'check',{...a.args,stamp:r.stamp})).http,409);
  const revoked={...a,...await session(a.email)},rr=await call(revoked,'review',a.args);assert.equal(rr.http,200);
  checked(sql(db,"delete from auth.sessions where id='"+revoked.sid+"'::uuid"));
  assert.equal((await call(revoked,'check',{...a.args,stamp:rr.stamp})).http,401);
  assert.deepEqual(state(b),beforeB);await preserved(d,a,a.record);
  pass('A4 wrong account, new session, revoked session and UI account switch deny other source and stale proof');
  await d.c.close();

  for(const [mode,record,source] of [
   ['absent',a.record,a.bytes],['schema',a.record,a.bytes],['empty',a.record,a.bytes],
   ['normal',{...a.record,raw:{'malix-my-time-v1':'not valid JSON'}},a.bytes],
   ['normal',a.record,{...a.bytes,malixLocalOwnerV1:a.id}],
   ['normal',a.record,{...a.bytes,malixProfileMigrationV1:'bad'}],
   ['normal',{...a.record,owner:b.id},a.bytes],
   ['normal',{...a.record,base:{...a.record.base,version:'unknown'}},a.bytes]
  ]){
   const x=await device(a,record,mode,source);const dbsBefore=await x.p.evaluate(()=>indexedDB.databases());
   await login(x.p,a);await read(x.p,'PAUSAD');await noVersions(x.p);
   assert.deepEqual(await x.p.evaluate(()=>indexedDB.databases()),dbsBefore);assert.deepEqual(await bytes(x.p),source);
   if(mode==='normal')assert.deepEqual(await existing(x.p),record);
   if(mode==='schema'||mode==='empty')assert.deepEqual(await x.p.evaluate(async dbName=>new Promise((res,rej)=>{const r=indexedDB.open(dbName);r.onerror=()=>rej(r.error);r.onsuccess=()=>{const db=r.result;const names=[...db.objectStoreNames];db.close();res(names)}}),dbName),[mode==='schema'?'unrelated':'records']);
   assert.deepEqual(x.logouts,[]);await x.c.close()
  }
  assert.deepEqual(state(a),divergent);
  pass('A5 absent database, wrong schema, empty record, damaged, partial, foreign and unverifiable base pause without database/schema creation or cleanup');

  const x=await device(a);await login(x.p,a);await read(x.p);
  const stale=await call(a,'review',a.args);assert.equal(stale.http,200);
  changeServer(a,{'malix-my-time-v1':'[{"id":"newer"}]'});
  assert.equal((await call(a,'check',{...a.args,stamp:stale.stamp})).http,409);
  await label(x.p,'PAUSAD');await noVersions(x.p);await preserved(x,a,a.record);
  await read(x.p);
  const edited={...a.record,revision:a.record.revision+1,raw:{'malix-my-time-v1':'[{"id":"another local"}]'}};
  await x.p.evaluate(({dbName,edited})=>new Promise((res,rej)=>{const q=indexedDB.open(dbName);q.onsuccess=()=>{const db=q.result,tx=db.transaction('records','readwrite');tx.objectStore('records').put(edited,'active');tx.oncomplete=()=>{db.close();res()};tx.onabort=()=>rej(tx.error)};q.onerror=()=>rej(q.error)}),{dbName,edited});
  await label(x.p,'PAUSAD');await noVersions(x.p);await preserved(x,a,edited);
  pass('A6 actual changed server version and actual changed local record invalidate visible review; no stale approval');
  const end=state(a);for(const action of ['prepare','activate','initialize','profile-import','save','erase','apply-recovery','delete-identity','restore','read']){
   const denied=await call(a,action);assert.equal(denied.http,403);assert.equal(denied.remote,undefined)
  }
  assert.deepEqual(state(a),end);await preserved(x,a,edited);assert.deepEqual(state(b),beforeB);
  pass('A7 isolated review cannot start migration or other mutation; read-only role, exact retained app records and no logout');
 }finally{if(browser)await browser.close();child.kill();await new Promise(resolve=>{if(child.exitCode!==null||child.signalCode!==null)resolve();else child.once('exit',resolve)})}
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1});
