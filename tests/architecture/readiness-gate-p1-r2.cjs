// Real Chromium + disposable Supabase + restricted HTTP bridge. No activation.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {randomUUID,randomBytes}=require('node:crypto'),{spawn,spawnSync}=require('node:child_process');
const {hash}=require('./readiness-gateway-p1-r2.cjs');
const api=new URL(process.env.API_URL),db=new URL(process.env.DB_URL);
assert.equal(api.href,'http://127.0.0.1:54321/');
assert.ok(['postgresql:','postgres:'].includes(db.protocol)&&['127.0.0.1','localhost'].includes(db.hostname)&&db.port==='54322'&&db.pathname==='/postgres'&&!db.search&&!db.hash);
const anon=process.env.ANON_KEY||process.env.PUBLISHABLE_KEY,admin=process.env.SERVICE_ROLE_KEY||process.env.SECRET_KEY;
assert.ok(anon&&admin&&anon!==admin);
const {chromium,expect}=require(path.join(process.env.MALIX_TEST_TOOLS,'node_modules','@playwright','test'));
const password='P1-R2-GATE-'+randomUUID(),bridgePassword=randomBytes(32).toString('hex'),generation='idb-4b-p1-r2-gate-v1';
const bridgeDB=new URL(db);bridgeDB.username='malix_p1_gate_reader';bridgeDB.password=bridgePassword;
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));env.PGCONNECT_TIMEOUT='5';
function sql(url,q){return spawnSync('psql',[url.href,'-XAt','-v','ON_ERROR_STOP=1','-c',q],{encoding:'utf8',env,timeout:30000})}
function checked(r){assert.equal(r.status,0,'isolated SQL failed');return r.stdout.trim()}
const json=v=>"convert_from(decode('"+Buffer.from(JSON.stringify(v)).toString('base64')+"','base64'),'UTF8')::jsonb";
const pass=s=>console.log('P1-R2-GATE PASS '+s);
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
const original={'malix-future-test':' {invalid json','malix-my-time-v1':JSON.stringify([{id:'initial',type:'event',title:'synthetic'}])};
const version=a=>JSON.parse(checked(sql(db,"select to_jsonb(updated_at) from public.user_app_state where user_id='"+a.id+"'::uuid")));
async function account(){
 const a=await auth('gate-'+randomUUID()+'@example.invalid');
 const r=await request('/rest/v1/user_app_state',{token:a.token,method:'POST',body:{user_id:a.id,state:original}});assert.ok(r.ok);
 a.version=version(a);const fp=hash(Object.entries(original).sort(([a],[b])=>a<b?-1:a>b?1:0));
 a.bytes={...original,malixLocalOwnerV1:a.id,'malix-cloud-meta-v2':JSON.stringify({userId:a.id,lastSeenRemoteAt:a.version,lastSyncedSnapshotHash:fp,lastSyncedSnapshot:original}),['malixRecoveryBackupV1:'+a.id]:' {"synthetic":"retained exact bytes"} '};
 a.evidence={owner:a.id,generation,digest:hash(a.bytes),clean:true};
 a.sources=[0,1].map(n=>({id:randomUUID(),owner:a.id,reachable:true,checked:true,dirty:false,conflict:false,preserved:true,digest:n===0?a.evidence.digest:hash({other:'trusted synthetic reviewed source',owner:a.id}),raw:original,version:a.version}));
 inventory(a,true,a.sources);return a;
}
function inventory(a,complete,sources){checked(sql(db,"insert into malix_p1_gate.inventory(owner,complete,sources) values ('"+a.id+"'::uuid,"+complete+","+json(sources)+") on conflict(owner) do update set complete=excluded.complete,sources=excluded.sources"))}
const serverState=a=>JSON.parse(checked(sql(db,"select jsonb_build_object('legacy',(select to_jsonb(x) from public.user_app_state x where user_id='"+a.id+"'::uuid),'transition',(select to_jsonb(t) from malix_4b6_private.transition t where user_id='"+a.id+"'::uuid),'new',(select to_jsonb(n) from public.malix_4b5_state n where user_id='"+a.id+"'::uuid),'archives',(select count(*) from malix_4b6_private.checkpoints where user_id='"+a.id+"'::uuid),'receipts',(select count(*) from malix_4b6_private.recovery_results where user_id='"+a.id+"'::uuid))")));
const raw=p=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('malix')).map(k=>[k,localStorage.getItem(k)])));
const label=(p,s)=>expect(p.locator('[data-ready-status]')).toHaveText(s,{timeout:35000});
const READY='REDO FÖR SEPARAT AKTIVERINGSBESLUT',WAIT='AVVAKTAR ANVÄNDARE',BLOCK='BLOCKERAD',OFF='VÄNTAR PÅ KÄLLA';
(async()=>{
 checked(sql(db,"alter role malix_p1_gate_reader login password '"+bridgePassword+"'"));
 assert.equal(checked(sql(bridgeDB,'select current_user')),'malix_p1_gate_reader');
 // Direct database bypass checks: no privileges to existing command/fixture/raw tables.
 for(const q of ["select malix_4b6_private.command(gen_random_uuid(),gen_random_uuid(),0,'{}'::jsonb)","select * from malix_p1_gate.inventory","select * from public.user_app_state","select * from malix_4b6_private.transition","update malix_p1_gate.inventory set complete=true"]){
  const r=sql(bridgeDB,q);assert.notEqual(r.status,0);assert.match(r.stderr,/permission denied/i);
 }
 const child=spawn(process.execPath,[path.join(__dirname,'readiness-server-p1-r2.cjs')],{env:{PATH:process.env.PATH,HOME:process.env.HOME,MALIX_BRIDGE_ANON:anon,MALIX_BRIDGE_DB:bridgeDB.href,MALIX_TEST_SDK:process.env.MALIX_TEST_SDK},stdio:['ignore','pipe','pipe']});
 let browser;
 try{
  const origin=await new Promise((resolve,reject)=>{let buf='';const timer=setTimeout(()=>reject(Error('bridge startup timeout')),20000);child.stdout.on('data',chunk=>{buf+=chunk;const m=buf.match(/BRIDGE_READY (http:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timer);resolve(m[1])}});child.once('exit',()=>{clearTimeout(timer);reject(Error('bridge startup failed'))});child.once('error',reject)});
  async function call(a,action,args={}){
   const r=await fetch(origin+'/bridge',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+a.token,'Content-Type':'application/json'},body:JSON.stringify({action,...args}),redirect:'error'});return {http:r.status,...await r.json()};
  }
  async function review(a,e=a.evidence){const r=await call(a,'gate-review',{evidence:e});assert.equal(r.http,200);assert.equal(r.activationAllowed,false);return r}
  const a=await account(),b=await account(),beforeA=serverState(a),beforeB=serverState(b);
  browser=await chromium.launch();
  const context=await browser.newContext({serviceWorkers:'block'}),p=await context.newPage(),requests=[],logout=[];
  await context.route('**/*',r=>[origin,api.origin].includes(new URL(r.request().url()).origin)?r.continue():r.abort());
  p.on('request',r=>{if(r.url()===origin+'/bridge')requests.push(r.postDataJSON()?.action);if(r.url().includes('/auth/v1/logout'))logout.push(r.url())});
  await p.goto(origin+'/missing-fixture');await p.evaluate(bytes=>{for(const [k,v] of Object.entries(bytes))localStorage.setItem(k,v)},a.bytes);
  const local0=await raw(p);
  await p.goto(origin+'/index.html');
  await label(p,'EJ GRANSKAD');
  const login=async account=>{await p.locator('[data-ready-login] [name=email]').fill(account.email);await p.locator('[data-ready-login] [name=password]').fill(password);await p.locator('[data-ready-login] button').click();await expect(p.locator('[data-ready-review]')).toBeEnabled({timeout:35000})};
  const checkNoWrites=async()=>{
   assert.deepEqual(await raw(p),local0);assert.deepEqual(await p.evaluate(()=>indexedDB.databases()),[]);
   assert.deepEqual(await p.evaluate(()=>({generation:document.querySelector('[data-release-file="profile-readiness-gate.js"]').src.split('?v=')[1],files:Array.from(document.querySelectorAll('script[data-release-file]'),x=>x.dataset.releaseFile),coordinator:!!window.malixTransactionalCloud,store:!!window.malixActiveStorage,main:document.querySelector('main').hidden})),{generation,files:['profile-sdk.js','profile-readiness-gate.js'],coordinator:false,store:false,main:true});
   assert.ok(requests.every(x=>x.startsWith('gate-')));assert.deepEqual(logout,[]);
  };
  await login(a);await label(p,'EJ GRANSKAD');await checkNoWrites();
  await p.locator('[data-ready-review]').click();await label(p,WAIT);
  await expect(p.locator('[data-ready-detail]')).toContainText('2 granskade källor stämmer med serverversionen');
  await p.locator('[data-ready-approve]').click();await label(p,READY);
  await checkNoWrites();assert.deepEqual(serverState(a),beforeA);
  pass('01 separate integrity-checked review page never loads storage/coordinator; complete trusted synthetic inventory plus explicit approval yields READY only; no local/server mutation');

  // Probe separate actual sessions; no approval exists in these sessions.
  for(const [changed,expected] of [
   [{reachable:false},OFF],[{dirty:true},BLOCK],[{conflict:true},BLOCK],[{checked:false},BLOCK],[{preserved:false},BLOCK],[{raw:{...original,unique:'unsynced'}},BLOCK]
  ]){
   inventory(a,true,[a.sources[0],{...a.sources[1],...changed}]);
   const r=await review(a);assert.equal(r.status,expected);
   const v=await call(a,'gate-decision',{evidence:a.evidence,review:r.review,choice:'approve'});assert.equal(v.status,expected);assert.equal(v.activationAllowed,false);
  }
  inventory(a,false,a.sources);assert.equal((await review(a)).status,BLOCK);
  inventory(a,true,[a.sources[0],{...a.sources[1],owner:b.id}]);assert.equal((await review(a)).status,BLOCK);
  inventory(a,true,a.sources);
  assert.equal((await review(a,{...a.evidence,clean:false})).status,BLOCK);
  assert.equal((await review(a,{...a.evidence,digest:hash('not-reviewed')})).status,BLOCK);
  assert.deepEqual(serverState(a),beforeA);
  pass('02 offline source waits; dirty/conflicting/unverified/unpreserved/divergent/incomplete/foreign or unverified current evidence blocks even direct approval');

  // Readiness review, explicit decline, no auto approval/replay, reload safe.
  await p.locator('[data-ready-review]').click();await label(p,WAIT);
  await p.locator('[data-ready-decline]').click();await label(p,WAIT);
  await expect(p.locator('[data-ready-detail]')).toContainText('Du har valt att vänta');await expect(p.locator('[data-ready-approve]')).toBeDisabled();
  const declined=await review(a);await call(a,'gate-decision',{evidence:a.evidence,review:declined.review,choice:'decline'});
  assert.equal((await call(a,'gate-decision',{evidence:a.evidence,review:declined.review,choice:'approve'})).reason,'new-review-required');
  await checkNoWrites();await p.reload();await label(p,'EJ GRANSKAD');await checkNoWrites();assert.deepEqual(serverState(a),beforeA);
  pass('03 explicit decline keeps exact original and backup; no logout or IDB; approval replay rejected and reload unreviewed');

  const r=await review(a),another={...a,...await session(a.email)};
  assert.equal((await call(another,'gate-decision',{evidence:a.evidence,review:r.review,choice:'approve'})).status,BLOCK);
  assert.equal((await call(b,'gate-decision',{evidence:a.evidence,review:r.review,choice:'approve'})).http,403);
  assert.equal((await call(b,'gate-decision',{evidence:b.evidence,review:r.review,choice:'approve'})).status,BLOCK);
  await login(b);await label(p,'EJ GRANSKAD');await p.locator('[data-ready-review]').click();await label(p,BLOCK);
  await checkNoWrites();assert.deepEqual(serverState(b),beforeB);
  const revoked={...a,...await session(a.email)},rr=await review(revoked);
  checked(sql(db,"delete from auth.sessions where id='"+revoked.sid+"'::uuid"));
  assert.equal((await call(revoked,'gate-decision',{evidence:a.evidence,review:rr.review,choice:'approve'})).http,401);
  pass('04 different session, foreign owner, real UI account switch and revoked session cannot reuse decision or reveal foreign source');

  const stale=await review(a);
  inventory(a,true,[a.sources[0],{...a.sources[1],reachable:false}]);
  assert.equal((await call(a,'gate-decision',{evidence:a.evidence,review:stale.review,choice:'approve'})).reason,'review-changed');
  inventory(a,true,a.sources);
  const changed=await review(a);
  assert.equal((await call(a,'gate-decision',{evidence:{...a.evidence,digest:hash('changed-source')},review:changed.review,choice:'approve'})).reason,'review-changed');
  const versionReview=await review(a);
  const patch=await request('/rest/v1/user_app_state?user_id=eq.'+a.id,{token:a.token,method:'PATCH',body:{state:{...original,'malix-future-test':'new server bytes'},updated_at:new Date().toISOString()}});assert.ok(patch.ok);
  assert.notEqual(version(a),a.version);
  assert.equal((await call(a,'gate-decision',{evidence:a.evidence,review:versionReview.review,choice:'approve'})).reason,'review-changed');
  assert.equal((await review(a)).status,BLOCK);
  await checkNoWrites();assert.equal(serverState(a).transition,null);assert.equal(serverState(a).new,null);
  pass('05 inventory/source revision and actual legacy server version changes invalidate review; stale approval cannot grant READY');

  // Fresh account: verify no HTTP mutation action works even with READY.
  const c=await account(),beforeC=serverState(c),cr=await review(c);
  assert.equal((await call(c,'gate-decision',{evidence:c.evidence,review:cr.review,choice:'approve'})).status,READY);
  for(const action of ['prepare','initialize','activate','profile-import','save','erase','delete-identity','apply-recovery','status','read']){
   const response=await call(c,action,{review:cr.review});assert.equal(response.http,403);assert.equal(response.code,'gate-non-activating');
  }
  assert.deepEqual(serverState(c),beforeC);assert.deepEqual(serverState(b),beforeB);
  pass('06 READY cannot authorize any migration/initialization/activation/import/save/delete or general read; SQL role has no write or privileged command grants');

  // Isolated verified release must refuse altered gate bytes.
  const tampered=await browser.newContext({serviceWorkers:'block'}),q=await tampered.newPage();
  await q.route('**/profile-readiness-gate.js?*',async route=>{const r=await route.fetch();await route.fulfill({response:r,body:(await r.text())+'\n// tampered'})});
  await q.goto(origin+'/index.html');await expect(q.locator('#malixReleaseBlocked')).toContainText('Appstarten stoppades',{timeout:35000});
  assert.equal(await q.locator('#malixReadinessGate').count(),0);assert.equal(await q.evaluate(()=>!!window.malixTransactionalCloud),false);
  assert.deepEqual(await q.evaluate(()=>indexedDB.databases()),[]);await tampered.close();
  pass('07 altered gate script fails integrity before execution; no fallback or IDB initialization');
 }finally{if(browser)await browser.close();child.kill();await new Promise(resolve=>{if(child.exitCode!==null||child.signalCode!==null)resolve();else child.once('exit',resolve)})}
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1});
