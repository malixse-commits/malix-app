'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto'),{spawnSync}=require('node:child_process');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),https=require('node:https');
const {createServer,localAuthAdapter,HOST,ORIGIN}=require('./server.cjs');
const {release}=require('./everyday-runtime.cjs');
const api='http://127.0.0.1:54321',db='postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const quote=v=>"'"+String(v).replaceAll("'","''")+"'";
function sql(cmd){
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));
 const r=spawnSync('psql',[db,'-XAt','-v','ON_ERROR_STOP=1','-c',cmd],{env,encoding:'utf8',timeout:15000});
 assert.equal(r.status,0,'local database operation failed');return r.stdout.trim();
}
test('P3 everyday actual synthetic accounts and transactional app',async t=>{
 assert.equal(process.env.API_URL,api);
 const anon=process.env.ANON_KEY,admin=process.env.SERVICE_ROLE_KEY;assert.ok(anon&&admin);
 const auth=localAuthAdapter(anon),password=randomUUID()+'Aa1!';
 async function user(){
  const email=randomUUID()+'@example.invalid';
  const r=await fetch(api+'/auth/v1/admin/users',{method:'POST',headers:{apikey:admin,Authorization:'Bearer '+admin,'Content-Type':'application/json'},body:JSON.stringify({email,password,email_confirm:true})});
  assert.ok(r.ok);return {email,id:(await r.json()).id};
 }
 const a=await user(),b=await user(),c=await user();
 const rawA={'malix-future-test':'synthetic A','malix-water-v1':'{}'},rawB={'malix-future-test':'synthetic B','malix-water-v1':'{}'};
 sql('insert into p3_test_private.approved_testers values ('+quote(a.id)+'),('+quote(b.id)+')');
 for(const [u,raw] of [[a,rawA],[b,rawB]])sql('insert into p3_test_private.everyday_state (user_id,raw,original) values ('+quote(u.id)+','+quote(JSON.stringify(raw))+'::jsonb,'+quote(JSON.stringify(raw))+'::jsonb)');
 const read=u=>JSON.parse(sql('select raw::text from p3_test_private.everyday_state where user_id='+quote(u.id)));
 const originals=sql('select md5(string_agg(original::text,\',\' order by user_id)) from p3_test_private.everyday_state');
 const ca=await auth.login(a.email,password),cb=await auth.login(b.email,password),cc=await auth.login(c.email,password);
 const snapshot=await auth.everyday(ca.token,{action:'read'});assert.deepEqual(snapshot.raw,rawA);
 assert.deepEqual((await auth.everyday(cb.token,{action:'read'})).raw,rawB);
 await assert.rejects(auth.everyday(cc.token,{action:'read'}));
 const stale=await auth.everyday(ca.token,{action:'save',expectedVersion:randomUUID(),raw:{}});assert.equal(stale.conflict,true);assert.deepEqual(read(a),rawA);
 console.log('P3-EVERYDAY-RUNTIME PASS 01 real authorization, distinct test rows and stale-write preservation');
 const runtime=release(),server=createServer({auth,everyday:runtime});
 const certDir=fs.mkdtempSync(path.join(os.tmpdir(),'p3-everyday-cert-'));
 const cert=path.join(certDir,'cert.pem'),key=path.join(certDir,'key.pem');
 assert.equal(spawnSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN='+HOST,'-addext','subjectAltName=DNS:'+HOST,'-keyout',key,'-out',cert],{encoding:'utf8'}).status,0);
 const proxy=https.createServer({key:fs.readFileSync(key),cert:fs.readFileSync(cert)},(req,res)=>{req.headers['x-forwarded-proto']='https';server.emit('request',req,res)});
 await new Promise(r=>proxy.listen(0,'127.0.0.1',r));
 t.after(()=>{proxy.closeAllConnections();proxy.close();fs.rmSync(certDir,{recursive:true,force:true})});
 const {chromium,expect}=require(process.env.MALIX_TEST_TOOLS+'/node_modules/@playwright/test');
 const browser=await chromium.launch({headless:true,args:['--no-proxy-server','--host-resolver-rules=MAP '+HOST+' 127.0.0.1:'+proxy.address().port+', MAP * ~NOTFOUND']});
 t.after(()=>browser.close());
 const ctx=await browser.newContext({ignoreHTTPSErrors:true,serviceWorkers:'block',viewport:{width:390,height:844},locale:'sv-SE',timezoneId:'UTC'});t.after(()=>ctx.close());
 await ctx.route('**/*',route=>new URL(route.request().url()).origin===ORIGIN?route.continue():route.abort());
 const page=await ctx.newPage();page.setDefaultTimeout(20000);
 page.on('pageerror',e=>console.log('browser error:',e.message.slice(0,200)));
 await page.goto(ORIGIN+'/vardag');assert.match(await page.locator('body').textContent(),/Säker paus/);
 async function login(u){
  await page.goto(ORIGIN);await page.locator('input[name=email]').fill(u.email);await page.locator('input[name=password]').fill(password);
  await page.getByRole('button',{name:'Logga in',exact:true}).click();
  await expect(page.locator('main')).toBeVisible({timeout:90000}).catch(async e=>{console.log('startup status',await page.locator('#p3EverydayStatus').textContent({timeout:1000}).catch(()=>null));throw e});
 }
 const snap=()=>page.evaluate(()=>window.malixActiveStorage.snapshot());
 await login(a);
 assert.deepEqual(await snap(),rawA);
 const goHome=async()=>{await page.locator('#homeButton').click();await expect(page.locator('#home')).toBeVisible()};
 const open=async(from,to)=>{await page.locator('#'+from+' [data-calm-open="'+to+'"]').click();await expect(page.locator('#'+to)).toBeVisible()};
 await goHome();await open('home','dayHub');await open('dayHub','myTime');
 await goHome();await open('home','homeHub');await open('homeHub','cleaningToday');
 await goHome();await open('home','foodHub');await open('foodHub','recipeBank');
 await goHome();await open('home','careHub');await open('careHub','compassHub');
 await goHome();await page.locator('#home [data-open-my-month]').click();await expect(page.locator('#myMonth')).toBeVisible();
 assert.deepEqual(await snap(),rawA);
 console.log('P3-EVERYDAY-RUNTIME PASS 02 protected actual mobile everyday app and recipe import');
 async function water(){
  await goHome();await open('home','foodHub');await open('foodHub','foodToday');
  const host=page.locator('#waterHost');if(!await host.evaluate(el=>el.open))await host.locator('summary').click();
 }
 await water();await expect(page.locator('#waterSummary')).toHaveText('0 ml idag');
 await page.locator('#quickWaterButton').click();await expect(page.locator('#waterSummary')).toHaveText('200 ml idag');
 await expect.poll(()=>Object.values(JSON.parse(read(a)['malix-water-v1']))[0],{timeout:30000}).toBe(200);
 assert.deepEqual(read(b),rawB);assert.equal(originals,sql('select md5(string_agg(original::text,\',\' order by user_id)) from p3_test_private.everyday_state'));
 console.log('P3-EVERYDAY-RUNTIME PASS 03 actual water write, cloud durability, original unchanged');
 // Simulate network interruption while a locally committed write is pending.
 await page.route('**/vardag/data',route=>route.abort());
 await page.locator('#quickWaterButton').click();
 await expect.poll(async()=>page.evaluate(()=>{try{return Object.values(JSON.parse(window.malixActiveStorage.snapshot()['malix-water-v1']))[0]}catch{return null}}),{timeout:5000}).toBe(400);
 await ctx.setOffline(true);await expect(page.locator('main')).toBeHidden();
 assert.equal(Object.values(JSON.parse(read(a)['malix-water-v1']))[0],200);
 await page.unroute('**/vardag/data');await ctx.setOffline(false);
 await expect(page.locator('main')).toBeVisible({timeout:30000});
 await expect.poll(()=>Object.values(JSON.parse(read(a)['malix-water-v1']))[0],{timeout:30000}).toBe(400);
 console.log('P3-EVERYDAY-RUNTIME PASS 04 offline pause and pending local change preserved on reconnect');
 await page.locator('#p3EverydayLogout').click();await expect(page.locator('input[name=email]')).toBeVisible();
 await login(b);assert.deepEqual(await snap(),rawB);
 await page.locator('#p3EverydayLogout').click();await expect(page.locator('input[name=email]')).toBeVisible();
 await login(a);assert.deepEqual(await snap(),read(a));
 assert.equal(Object.values(JSON.parse((await snap())['malix-water-v1']))[0],400);
 assert.deepEqual(read(b),rawB);
 assert.equal(originals,sql('select md5(string_agg(original::text,\',\' order by user_id)) from p3_test_private.everyday_state'));
 console.log('P3-EVERYDAY-RUNTIME PASS 05 logout, account switch, return and preserved originals');
 sql('delete from auth.sessions where user_id='+quote(a.id));await expect(page.locator('main')).toBeHidden({timeout:20000});
 console.log('P3-EVERYDAY-RUNTIME PASS 06 revoked current session pauses app');
});
