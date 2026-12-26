// Real disposable database + separate loopback HTTP bridge + Chromium.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {randomUUID,randomBytes}=require('node:crypto'),{spawn,spawnSync}=require('node:child_process');
const {hash}=require('./transition-gateway-4b6.cjs');
const api=new URL(process.env.API_URL),db=new URL(process.env.DB_URL);
assert.equal(api.href,'http://127.0.0.1:54321/');
assert.ok(['postgresql:','postgres:'].includes(db.protocol)&&['127.0.0.1','localhost'].includes(db.hostname)&&db.port==='54322'&&db.pathname==='/postgres'&&!db.search&&!db.hash);
const anon=process.env.ANON_KEY||process.env.PUBLISHABLE_KEY,admin=process.env.SERVICE_ROLE_KEY||process.env.SECRET_KEY;
assert.ok(anon&&admin&&anon!==admin);
const {chromium,expect}=require(path.join(process.env.MALIX_TEST_TOOLS,'node_modules','@playwright','test'));
const password='Synthetic-4b03-'+randomUUID(),bridgePassword=randomBytes(32).toString('hex');
const bridgeDB=new URL(db);bridgeDB.username='malix_4b03_bridge';bridgeDB.password=bridgePassword;
const pgEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));pgEnv.PGCONNECT_TIMEOUT='5';
function sql(url,query){return spawnSync('psql',[url.href,'-XAt','-v','ON_ERROR_STOP=1','-c',query],{encoding:'utf8',env:pgEnv,timeout:30000})}
function checked(result){assert.equal(result.status,0,'isolated SQL failed');return result.stdout.trim()}
const pass=label=>console.log('TRANSITION-4B-03 PASS '+label);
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
(async()=>{
 // Only this disposable DB is provisioned. The standalone child receives
 // neither the fixture administrator API key nor the administrator DB URL.
 checked(sql(db,"alter role malix_4b03_bridge login password '"+bridgePassword+"'"));
 const signing=checked(sql(db,'select signing_key from malix_4b6_private.gateway_secret where singleton'));
 assert.match(signing,/^[0-9a-f]{64}$/);
 assert.equal(checked(sql(bridgeDB,'select current_user')),'malix_4b03_bridge');
 for(const query of ['select * from malix_4b6_private.gateway_secret','select * from auth.users','select * from public.user_app_state','select * from public.malix_4b5_state','delete from public.malix_4b5_state where false','select * from malix_4b6_private.recovery_originals','select * from malix_4b6_private.recovery_results']){
  assert.notEqual(sql(bridgeDB,query).status,0,'bridge role direct table privilege');
 }
 const p=checked(sql(db,"select jsonb_build_object('anon',has_function_privilege('anon','malix_4b6_private.command(uuid,uuid,bigint,jsonb)','execute'),'client',has_function_privilege('authenticated','malix_4b6_private.command(uuid,uuid,bigint,jsonb)','execute'),'bridge',has_function_privilege('malix_4b03_bridge','malix_4b6_private.command(uuid,uuid,bigint,jsonb)','execute'),'super',(select rolsuper from pg_roles where rolname='malix_4b03_bridge'))"));
 assert.deepEqual(JSON.parse(p),{anon:false,client:false,bridge:true,super:false});
 pass('01 restricted DB role, direct privileged tables denied, client RPC denied');
 const child=spawn(process.execPath,[path.join(__dirname,'production-bridge-4b03.cjs')],{env:{PATH:process.env.PATH,HOME:process.env.HOME,MALIX_BRIDGE_ANON:anon,MALIX_BRIDGE_DB:bridgeDB.href,MALIX_TEST_SDK:process.env.MALIX_TEST_SDK},stdio:['ignore','pipe','pipe']});
 let browser;
 try{
  const origin=await new Promise((resolve,reject)=>{let buf='';const timer=setTimeout(()=>reject(Error('bridge startup timeout')),20000);child.stdout.on('data',chunk=>{buf+=chunk;const m=buf.match(/BRIDGE_READY (http:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timer);resolve(m[1])}});child.once('exit',()=>{clearTimeout(timer);reject(Error('bridge startup failed'))});child.once('error',reject)});
  const secrets=[admin,bridgePassword,signing,db.href,bridgeDB.href].filter(Boolean).map(x=>Buffer.from(x));
  const noSecrets=bytes=>{for(const secret of secrets)assert.ok(!Buffer.from(bytes).includes(secret),'privileged secret was exposed')};
  const send=(a,c,headers={})=>fetch(origin+'/bridge',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+a.token,'Content-Type':'application/json',...headers},body:JSON.stringify(c),redirect:'error'});
  async function call(a,c,expected=200,headers={}){const r=await send(a,c,headers);assert.equal(r.status,expected,c.action);const body=await r.text();noSecrets(body);return JSON.parse(body)}
  const a=await auth('bridge-a-'+randomUUID()+'@example.invalid'),b=await auth('bridge-b-'+randomUUID()+'@example.invalid');
  const base=await seed(a,{[key]:'base'}),other=await seed(b,{[key]:'other'});
  assert.equal((await call(a,{action:'status'})).phase,'legacy');
  await call(a,{action:'status'},403,{Origin:'https://other.invalid'});
  await call(a,{action:'status'},401,{Authorization:a.token});
  await call(a,{action:'status'},415,{'Content-Type':'text/plain'});
  await call({token:'x.y.z'},{action:'status'},401);
  await call(a,{action:'status',owner:b.id},400);
  await call(a,{action:'sql',query:'select 1'},400);
  for(const name of ['/bridge','/tests/architecture/local-4b03-bridge.sql','/cloud-config.js','/.env']){
   const r=await fetch(origin+name);assert.equal(r.status,name==='/bridge'?405:404);noSecrets(await r.text());
  }
  assert.deepEqual(await row(a,'user_app_state'),base);assert.deepEqual(await row(b,'user_app_state'),other);
  pass('02 strict HTTP method/origin/token/body/operation boundary, no private paths or keys');
  const attempt=randomUUID(),exported={owner:a.id,marker:a.id,journal:null,raw:base.state,base:base.state,version:base.updated_at};
  await call(b,{action:'prepare',exported,attempt},409);
  const prepared=await call(a,{action:'prepare',exported,attempt});
  const readback={raw:prepared.candidate,token:{owner:a.id,session:a.sid}};
  await call(b,{action:'activate',prepared,readback},403);
  const active=await call(a,{action:'activate',prepared,readback});
  const retry=await call(a,{action:'activate',prepared,readback});assert.equal(retry.already,true);assert.equal(retry.version,active.version);
  const oldWrite=await request('/rest/v1/user_app_state?user_id=eq.'+a.id,{token:a.token,method:'PATCH',body:{state:{[key]:'old-write'}}});assert.equal(oldWrite.ok,false);
  const directNew=await request('/rest/v1/malix_4b5_state?user_id=eq.'+a.id,{token:a.token,method:'PATCH',body:{state:{[key]:'direct'}}});assert.equal(directNew.ok,false);
  assert.deepEqual(await row(a,'user_app_state'),base);assert.deepEqual(await row(b,'user_app_state'),other);
  pass('03 owner and session bound migration, repeat receipt, old and direct new writes denied');
  // Drop the response body after HTTP headers: the server has committed.
  // Retrying the identical request must fail CAS and not add another write.
  const save={action:'save',expected:active.version,state:{[key]:'remote'}};
  const discarded=await send(a,save);assert.equal(discarded.status,200);await discarded.body.cancel();
  const after=await call(a,{action:'read'});assert.deepEqual(after.state,save.state);
  const stale=await call(a,save,409);assert.equal(stale.code,'stale');
  assert.deepEqual(await call(a,{action:'read'}),after);
  const conflict=await call(a,{action:'profile-import',attempt,exported:{...exported,raw:{[key]:'local'}}});
  assert.equal(conflict.status,'conflict');
  const entries=(await call(a,{action:'import-conflicts'})).entries;assert.equal(entries.length,1);
  const digest=entries[0].digest,choice='local';
  await call(a,{action:'save-import-copy',attempt,digest,choice});
  const copies=(await call(a,{action:'list-import-copies'})).copies;assert.equal(copies.length,1);assert.deepEqual(copies[0].raw,{[key]:'local'});
  const selection={attempt,digest,choice,copyHash:hash(copies[0].raw),expected:after.version};
  const prep=(await call(a,{action:'prepare-recovery',selection})).receipt;
  await call(b,{action:'read-recovery-preparation',id:prep.id},409);
  const intent={id:prep.id,expected:after.version,copyHash:selection.copyHash,confirm:true};
  const conf=(await call(a,{action:'confirm-recovery-apply',...intent})).confirmation;
  const applied=await call(a,{action:'apply-recovery',...intent,confirmationId:conf.id});
  const repeated=await call(a,{action:'apply-recovery',...intent,confirmationId:conf.id});
  assert.deepEqual(repeated.result,applied.result);assert.deepEqual(repeated.backup,applied.backup);
  assert.deepEqual(applied.backup.raw,after.state);assert.deepEqual(applied.result.raw,copies[0].raw);
  await call(b,{action:'read-recovery-result',id:prep.id},409);
  assert.deepEqual(await row(a,'user_app_state'),base);
  assert.deepEqual(await row(b,'user_app_state'),other);
  pass('04 lost response, stale retry, signed conflict copy, recovery original and exact repeated receipt');
  // Activate B via HTTP then use the real versioned app on a fresh browser.
  const bAttempt=randomUUID(),bExport={owner:b.id,marker:b.id,journal:null,raw:other.state,base:other.state,version:other.updated_at};
  const bp=await call(b,{action:'prepare',exported:bExport,attempt:bAttempt});
  await call(b,{action:'activate',prepared:bp,readback:{raw:bp.candidate,token:{owner:b.id,session:b.sid}}});
  browser=await chromium.launch();
  const ctx=await browser.newContext({serviceWorkers:'block'}),page=await ctx.newPage(),checks=[];
  await ctx.route('**/*',r=>[origin,api.origin].includes(new URL(r.request().url()).origin)?r.continue():r.abort());
  page.on('response',r=>{if(r.url().startsWith(origin)){checks.push(r.body().then(noSecrets))}});
  await page.goto(origin+'/index.html');await expect(page.locator('#malixAuthGate')).toBeVisible({timeout:45000});
  await page.locator('[data-gate-email]').fill(b.email);await page.locator('[data-gate-password]').fill(password);await page.locator('[data-gate-signin]').click();
  await expect(page.locator('#malixAuthGate')).toBeHidden({timeout:45000});
  await page.waitForFunction(()=>window.malixAccountDataReady?.()&&window.MalixCombinedCanonicalRecipeCatalog?.info?.breakfastExpansion>0);
  assert.equal(await page.evaluate(()=>window.MalixProfileRelease.generation),require('../../profile-release-manifest.json').generation);
  const browserData=await page.evaluate(()=>({config:window.MALIX_TRANSACTIONAL_TEST,local:{...localStorage},session:{...sessionStorage},snapshot:window.malixActiveStorage.snapshot()}));
  noSecrets(JSON.stringify(browserData));assert.equal(browserData.snapshot[key],other.state[key]);
  await Promise.all(checks);await ctx.close();
  pass('05 real verified release through standalone bridge, no privileged keys in browser responses/config/storage');
  assert.ok((await request('/auth/v1/logout?scope=local',{token:a.token,method:'POST'})).ok);
  const denied=await send(a,{action:'read'});assert.ok(!denied.ok);noSecrets(await denied.text());
  pass('06 revoked session denied');
 }finally{if(browser)await browser.close();child.kill();await new Promise(resolve=>{if(child.exitCode!==null||child.signalCode!==null)resolve();else child.once('exit',resolve)})}
})().catch(e=>{console.error(e.message);process.exitCode=1});
