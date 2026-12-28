// Real disposable database + separate loopback HTTP bridge + Chromium.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {randomUUID,randomBytes}=require('node:crypto'),{spawn,spawnSync}=require('node:child_process');
const api=new URL(process.env.API_URL),db=new URL(process.env.DB_URL);
assert.equal(api.href,'http://127.0.0.1:54321/');
assert.ok(['postgresql:','postgres:'].includes(db.protocol)&&['127.0.0.1','localhost'].includes(db.hostname)&&db.port==='54322'&&db.pathname==='/postgres'&&!db.search&&!db.hash);
const anon=process.env.ANON_KEY||process.env.PUBLISHABLE_KEY,admin=process.env.SERVICE_ROLE_KEY||process.env.SECRET_KEY;
assert.ok(anon&&admin&&anon!==admin);
const {chromium,expect}=require(path.join(process.env.MALIX_TEST_TOOLS,'node_modules','@playwright','test'));
const password='Synthetic-P3-everyday-'+randomUUID(),bridgePassword=randomBytes(32).toString('hex');
const bridgeDB=new URL(db);bridgeDB.username='malix_4b03_bridge';bridgeDB.password=bridgePassword;
const pgEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));pgEnv.PGCONNECT_TIMEOUT='5';
function sql(url,query){return spawnSync('psql',[url.href,'-XAt','-v','ON_ERROR_STOP=1','-c',query],{encoding:'utf8',env:pgEnv,timeout:30000})}
function checked(result){assert.equal(result.status,0,'isolated SQL failed');return result.stdout.trim()}
const pass=label=>console.log('P3-EVERYDAY PASS '+label);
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
 // Reuse the previously approved loopback bridge; no hosted database or deployment.
 checked(sql(db,"alter role malix_4b03_bridge login password '"+bridgePassword+"'"));
 assert.equal(checked(sql(bridgeDB,'select current_user')),'malix_4b03_bridge');
 const child=spawn(process.execPath,[path.join(__dirname,'production-bridge-4b03.cjs')],{env:{PATH:process.env.PATH,HOME:process.env.HOME,MALIX_BRIDGE_ANON:anon,MALIX_BRIDGE_DB:bridgeDB.href,MALIX_TEST_SDK:process.env.MALIX_TEST_SDK},stdio:['ignore','pipe','pipe']});
 let browser;
 try{
  const origin=await new Promise((resolve,reject)=>{let buf='';const timer=setTimeout(()=>reject(Error('bridge startup timeout')),20000);child.stdout.on('data',chunk=>{buf+=chunk;const m=buf.match(/BRIDGE_READY (http:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timer);resolve(m[1])}});child.once('exit',()=>{clearTimeout(timer);reject(Error('bridge startup failed'))});child.once('error',reject)});
  const a=await auth('everyday-'+randomUUID()+'@example.invalid');
  const original={[key]:'synthetic-preserve', 'malix-water-v1':'{}'};
  const base=await seed(a,original);
  // Only a new disposable identity is initialized with the existing verified
  // test bridge. No P1/P2 or hosted migration is invoked.
  async function call(c){
   const r=await fetch(origin+'/bridge',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+a.token,'Content-Type':'application/json'},body:JSON.stringify(c),redirect:'error'});
   assert.equal(r.status,200,c.action);return r.json();
  }
  const attempt=randomUUID(),exported={owner:a.id,marker:a.id,journal:null,raw:base.state,base:base.state,version:base.updated_at};
  const prepared=await call({action:'prepare',exported,attempt});
  await call({action:'activate',prepared,readback:{raw:prepared.candidate,token:{owner:a.id,session:a.sid}}});
  browser=await chromium.launch();
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844},locale:'sv-SE',timezoneId:'UTC',reducedMotion:'reduce'});
  await ctx.route('**/*',r=>[origin,api.origin].includes(new URL(r.request().url()).origin)?r.continue():r.abort());
  const page=await ctx.newPage();page.setDefaultTimeout(15000);
  await page.goto(origin+'/index.html');
  await expect(page.locator('#malixAuthGate')).toBeVisible({timeout:45000});
  await expect(page.locator('main')).toBeHidden();
  await page.locator('[data-gate-email]').fill(a.email);
  await page.locator('[data-gate-password]').fill(password);
  await page.locator('[data-gate-signin]').click();
  await expect(page.locator('#malixAuthGate')).toBeHidden({timeout:45000});
  await page.waitForFunction(()=>window.malixAccountDataReady?.()&&window.MalixCombinedCanonicalRecipeCatalog?.info?.breakfastExpansion>0);
  assert.equal(await page.evaluate(()=>window.MalixProfileRelease.generation),require('../../profile-release-manifest.json').generation);
  const snapshot=()=>page.evaluate(()=>window.malixActiveStorage.snapshot());
  assert.deepEqual(await snapshot(),original);
  pass('01 actual versioned everyday startup on separate loopback origin');
  const goHome=async()=>{await page.locator('#homeButton').click();await expect(page.locator('#home')).toBeVisible()};
  const open=async(from,to)=>{await page.locator('#'+from+' [data-calm-open="'+to+'"]').click();await expect(page.locator('#'+to)).toBeVisible()};
  await goHome();await open('home','dayHub');await open('dayHub','myTime');
  await goHome();await open('home','homeHub');await open('homeHub','cleaningToday');
  await goHome();await open('home','foodHub');await open('foodHub','recipeBank');
  await goHome();await open('home','careHub');await open('careHub','compassHub');
  await goHome();await open('home','careHub');
  await page.locator('#careHub [data-care=careRecoverHub]').click();
  await page.locator('#careRecoverHub [data-care=carePresence]').click();
  await expect(page.locator('#carePresence')).toBeVisible();
  await goHome();await page.locator('#home [data-open-my-month]').click();await expect(page.locator('#myMonth')).toBeVisible();
  assert.deepEqual(await snapshot(),original);
  pass('02 mobile navigation through existing time, cleaning, recipe, compass, presence and month views without data change');
  await goHome();await open('home','foodHub');await open('foodHub','foodToday');
  const host=page.locator('#waterHost');
  if(!await host.evaluate(el=>el.open))await host.locator('summary').click();
  await expect(page.locator('#waterSummary')).toHaveText('0 ml idag');
  await page.locator('#quickWaterButton').click();
  await expect(page.locator('#waterSummary')).toHaveText('200 ml idag');
  // The actual transactional snapshot must change only the water key.
  const after=await snapshot();
  assert.deepEqual({...after,'malix-water-v1':original['malix-water-v1']},original);
  assert.deepEqual(Object.values(JSON.parse(after['malix-water-v1'])),[200]);
  assert.deepEqual(await row(a,'user_app_state'),base);
  await page.setViewportSize({width:1280,height:800});
  await goHome();await open('home','foodHub');await open('foodHub','foodToday');
  await expect(page.locator('#waterSummary')).toHaveText('200 ml idag');
  pass('03 real water registration in transactional storage, preserved original, mobile and desktop');
  await ctx.close();
 }finally{if(browser)await browser.close();child.kill();await new Promise(resolve=>{if(child.exitCode!==null||child.signalCode!==null)resolve();else child.once('exit',resolve)})}
})().catch(e=>{console.error(e.message);process.exitCode=1});
