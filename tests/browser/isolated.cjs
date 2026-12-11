// Real Chromium + disposable local Supabase. Never connect to a hosted project.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {randomUUID}=require('node:crypto');
const {chromium,expect}=require(path.join(process.env.MALIX_TEST_TOOLS||'', 'node_modules','@playwright','test'));
const root=path.resolve(__dirname,'../..');
const api=new URL(process.env.API_URL||'invalid');
assert.equal(api.origin,'http://127.0.0.1:54321','Only the default local Supabase API is allowed');
assert.equal(api.pathname,'/');
const anon=process.env.ANON_KEY||process.env.PUBLISHABLE_KEY;
const admin=process.env.SERVICE_ROLE_KEY||process.env.SECRET_KEY;
assert.ok(anon&&admin&&anon!==admin,'Missing local credentials');
const sdk=fs.readFileSync(process.env.MALIX_TEST_SDK);
const legacy='en-sak-i-taget-mat-reflections', cleaning='malix-cleaning-square-v2';
const tag=randomUUID(), password='Synthetic-only-'+tag;
const emails=['test-a-'+tag+'@example.invalid','test-b-'+tag+'@example.invalid'];
const legacyRaw=JSON.stringify([{date:'2026-12-10',good:'SYNTHETIC-UNKNOWN-OWNER'}]);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
 try{
  const name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  if(name==='/cloud-config.js'){
   res.writeHead(200,{'Content-Type':mime['.js'],'Cache-Control':'no-store'});
   return res.end('window.MALIX_CLOUD='+JSON.stringify({url:api.origin,anonKey:anon})+';');
  }
  const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
  if(!file.startsWith(root+path.sep)||name.split('/').some(v=>v.startsWith('.'))||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end()}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
  fs.createReadStream(file).pipe(res);
 }catch{res.writeHead(400);res.end()}
});
async function req(endpoint,{key=anon,token=key,method='GET',body}={}){
 const url=new URL(endpoint,api.origin);
 assert.equal(url.origin,api.origin);
 return fetch(url,{method,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),redirect:'error'});
}
async function json(response,label){assert.ok(response.ok,label+' HTTP '+response.status);return response.json()}
async function create(email){const user=await json(await req('/auth/v1/admin/users',{key:admin,method:'POST',body:{email,password,email_confirm:true}}),'create local user');assert.ok(user.id);return user.id}
async function token(email){return (await json(await req('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}}),'local sign-in')).access_token}
async function row(id,access){const data=await json(await req('/rest/v1/user_app_state?user_id=eq.'+id+'&select=state,updated_at',{token:access}),'read state with user token');return data[0]||null}
async function eventually(fn,label){const end=Date.now()+25000;do{if(await fn())return;await new Promise(r=>setTimeout(r,250))}while(Date.now()<end);throw Error('Timed out: '+label)}
let browser,origin;const errors=[],checks=[];
function passed(s){checks.push(s);console.log('PASS '+s)}
async function context(options={}){
 const c=await browser.newContext({timezoneId:'Europe/Stockholm',locale:'sv-SE',serviceWorkers:'block',...options});
 // Only actual local HTTP services and the downloaded real SDK are reachable.
 await c.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.href==='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2')return route.fulfill({status:200,contentType:mime['.js'],body:sdk});
  if(u.origin===origin||u.origin===api.origin)return route.continue();
  return route.abort('blockedbyclient');
 });
 c.on('page',p=>p.on('pageerror',e=>errors.push(String(e.message))));
 return c;
}
async function login(p,email){
 await p.goto(origin);
 await expect(p.locator('#malixAuthGate')).toBeVisible({timeout:20000});
 await expect(p.locator('main')).toBeHidden();
 await p.locator('[data-gate-email]').fill(email);
 await p.locator('[data-gate-password]').fill(password);
 await p.locator('[data-gate-signin]').click();
 await expect(p.locator('#malixAuthGate')).toBeHidden({timeout:30000});
 await expect(p.locator('main')).toBeVisible();
 await p.waitForFunction(()=>window.malixAccountDataReady?.(true)===true,{},{timeout:20000});
 assert.equal(await p.evaluate(()=>window.MALIX_CLOUD.url),api.origin);
 // Check the actual dependency chain, not just absence of an exception.
 await p.waitForFunction(()=>window.MalixCombinedCanonicalRecipeCatalog?.info?.breakfastExpansion>0,{},{timeout:20000});
 const catalog=await p.evaluate(()=>{
  const c=window.MalixCombinedCanonicalRecipeCatalog,p=window.MalixParallelCanonicalCatalog;
  const ids=c.entries.map(e=>e.recipe.id);
  return {unique:new Set(ids).size===ids.length,hasBreakfast:ids.includes('malix-kesobrod'),basePresent:p.entries.every(e=>ids.includes(e.recipe.id)),countMatches:c.info.total===ids.length};
 });
 assert.deepEqual(catalog,{unique:true,hasBreakfast:true,basePresent:true,countMatches:true},'existing recipe imports initialized in the correct order');
}
async function settings(p){
 if(await p.locator('#settingsHub').isVisible())return;
 await p.locator('#homeButton').click();
 await p.locator('#home [data-calm-open="settingsHub"]').click();
 await expect(p.locator('[data-cloud-logout]')).toBeVisible();
}
async function openCleaning(p){
 if(!await p.locator('#cleaningToday').isVisible()){
  await p.locator('#homeButton').click();
  await p.locator('#home [data-home-cleaning-plan] button').click();
 }
 await expect(p.locator('#cleaningToday')).toBeVisible();
 const select=p.locator('#cleaningRoomChoice');
 const roomOption='room:'+encodeURIComponent('Kök');
 const options=await select.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value));
 await select.selectOption(options.includes(roomOption)?roomOption:'planned');
 await expect(p.locator('#cleaningRoomPanel h3')).toContainText('Kök');
}
async function logout(p){
 await settings(p);
 await p.waitForFunction(()=>window.malixAccountDataReady?.(true)===true,{},{timeout:20000});
 await p.locator('[data-cloud-logout]').click();
 await expect(p.locator('#malixAuthGate')).toBeVisible({timeout:30000});
 await expect(p.locator('main')).toBeHidden();
 await p.waitForFunction(()=>localStorage.getItem('malixLocalOwnerV1')===null,{},{timeout:20000});
}
const checked=(p,id)=>p.locator('#cleaningRoomPanel [data-clean-task="'+id+'"]');
const localDone=(p,id)=>p.evaluate(({key,id})=>Object.values(JSON.parse(localStorage.getItem(key)||'{}').done||{}).some(d=>d[decodeURIComponent(id)]===true),{key:cleaning,id});
const remoteDone=(r,id)=>Object.values(JSON.parse(r?.state?.[cleaning]||'{}').done||{}).some(d=>d[decodeURIComponent(id)]===true);
const remoteUndone=(r,id)=>Object.values(JSON.parse(r?.state?.[cleaning]||'{}').done||{}).some(d=>d[decodeURIComponent(id)]===false);
async function run(){
 await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));
 origin='http://127.0.0.1:'+server.address().port;
 const ids=[await create(emails[0]),await create(emails[1])];
 const access=[await token(emails[0]),await token(emails[1])];
 assert.ok(access.every(Boolean));
 // A has no row yet: a rejected foreign insert cannot be explained by a duplicate PK.
 const earlyForeign=await req('/rest/v1/user_app_state',{token:access[1],method:'POST',body:{user_id:ids[0],state:{}}});
 assert.equal(earlyForeign.status,403,'RLS must reject a foreign insert before an A row exists');
 assert.equal(await row(ids[0],access[0]),null);
 browser=await chromium.launch();
 const a=await context(),b=await context(),p=await a.newPage(),q=await b.newPage();
 // Only once, before the app loads. Do not reseed after logout or reload.
 await a.addInitScript(({key,raw})=>{if(!sessionStorage.getItem('test-seeded')){localStorage.setItem(key,raw);sessionStorage.setItem('test-seeded','1')}},{key:legacy,raw:legacyRaw});
 await login(p,emails[0]);
 await expect(p.locator('#home .calm-main-grid .choice-card')).toHaveCount(4);
 assert.equal(await p.evaluate(k=>localStorage.getItem(k),legacy),null);
 passed('startup, actual auth, four main tiles and masked legacy key');
 await openCleaning(p);
 const id=await p.locator('#cleaningRoomPanel [data-clean-task]').first().getAttribute('data-clean-task');
 assert.ok(id);
 await checked(p,id).check();
 await expect(checked(p,id)).toBeChecked();
 assert.equal(await localDone(p,id),true);
 await eventually(async()=>remoteDone(await row(ids[0],access[0]),id),'A persisted to real local DB');
 passed('actual checkbox save and server persistence');
 await login(q,emails[0]);await openCleaning(q);
 await expect(checked(q,id)).toBeChecked();
 passed('A data pulled into separate browser context');
 await checked(q,id).uncheck();
 await eventually(async()=>remoteUndone(await row(ids[0],access[0]),id),'explicit false undo synced from second context');
 await settings(p);await p.waitForFunction(()=>window.malixAccountDataReady?.(true)===true,{},{timeout:20000});await p.locator('[data-cloud-pull]').click();
 await eventually(async()=>!(await localDone(p,id)),'first context fetched undo');
 await openCleaning(p);await expect(checked(p,id)).not.toBeChecked();
 passed('bidirectional sync and undo');
 await checked(p,id).check();
 await eventually(async()=>remoteDone(await row(ids[0],access[0]),id),'A saved before logout');
 await logout(p);
 await login(p,emails[0]);await openCleaning(p);await expect(checked(p,id)).toBeChecked();
 passed('logout and same-account re-login retained data');
 await p.locator('#cleaningToday [data-clean-reflection-panel] summary').click();
 await p.locator('#cleaningToday [data-clean-takeaway="enough"]').check();
 await p.locator('#cleaningToday [data-clean-finish]').click();
 await expect(p.locator('#cleaningFinish')).toBeVisible();
 await expect(p.locator('#cleaningFinish [data-clean-finish-summary]')).toContainText('Kök');
 await expect(p.locator('#cleaningFinish [data-clean-recovery]')).toHaveCount(8);
 await p.locator('#cleaningFinish [data-clean-finish-close]').click();
 await expect(p.locator('#homeHub')).toBeVisible();
 passed('existing optional reflection and recovery view');
 await eventually(async()=>JSON.stringify((await row(ids[0],access[0]))?.state||{}).includes('takeawaysV1'),'reflection synced');
 await logout(p);
 await login(p,emails[1]);await openCleaning(p);await expect(checked(p,id)).not.toBeChecked();
 assert.equal(await localDone(p,id),false);
 assert.equal(await p.evaluate(key=>localStorage.getItem(key),legacy),null);
 assert.equal(await p.evaluate(key=>localStorage[key],legacy),legacyRaw,'original unknown legacy bytes retained across logout');
 assert.equal(await row(ids[0],access[1]),null);
 const aBefore=await row(ids[0],access[0]);
 const foreignWrite=await req('/rest/v1/user_app_state?user_id=eq.'+ids[0],{token:access[1],method:'PATCH',body:{state:{malix_test:'forbidden'}}});
 assert.ok(foreignWrite.ok||foreignWrite.status===403);
 assert.deepEqual(await row(ids[0],access[0]),aBefore,'B must not mutate A');
 const forbiddenInsert=await req('/rest/v1/user_app_state',{token:access[1],method:'POST',body:{user_id:ids[0],state:{}}});
 assert.ok(!forbiddenInsert.ok,'B cannot insert A row');
 const bId=await p.locator('#cleaningRoomPanel [data-clean-task]').nth(1).getAttribute('data-clean-task');
 await checked(p,bId).check();
 await eventually(async()=>remoteDone(await row(ids[1],access[1]),bId),'B saves own record');
 assert.equal(await row(ids[1],access[0]),null);
 assert.equal(remoteDone(await row(ids[0],access[0]),bId),false);
 assert.equal(remoteDone(await row(ids[1],access[1]),id),false);
 for(const n of [0,1])assert.ok(!JSON.stringify((await row(ids[n],access[n]))?.state).includes('SYNTHETIC-UNKNOWN-OWNER'));
 passed('A/B switching and direct RLS read/write/insert isolation');
 await logout(p);await login(p,emails[0]);await openCleaning(p);
 await expect(checked(p,id)).toBeChecked();await expect(checked(p,bId)).not.toBeChecked();
 passed('return to A, no B records');
 const mobile=await context({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}),m=await mobile.newPage();
 await login(m,emails[0]);await openCleaning(m);
 await expect(checked(m,id)).toBeChecked();
 assert.ok(await m.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'mobile cleaning horizontal overflow');
 const rect=await checked(m,id).boundingBox();assert.ok(rect&&rect.width>0&&rect.height>0);
 const mobileReflection=m.locator('#cleaningToday [data-clean-reflection-panel]');
 const mobileFinish=m.locator('#cleaningToday [data-clean-finish]');
 await expect(mobileReflection).toBeVisible();
 assert.equal(await mobileReflection.evaluate(el=>el.open),false,'mobile reflection initially collapsed');
 await expect(mobileFinish).toBeVisible();
 await mobileReflection.locator('summary').click();
 await expect(mobileReflection.locator('[data-clean-takeaway="enough"]')).toBeVisible();
 await expect(mobileReflection.locator('[data-clean-takeaway="enough"]')).toBeChecked();
 await mobileReflection.locator('summary').click();
 assert.equal(await mobileReflection.evaluate(el=>el.open),false,'mobile reflection collapsed again');
 await expect(mobileFinish).toBeVisible();
 await mobileFinish.click();
 await expect(m.locator('#cleaningFinish')).toBeVisible();
 await expect(m.locator('#cleaningFinish [data-clean-finish-summary]')).toContainText('Kök');
 await expect(m.locator('#cleaningFinish [data-clean-reflection-panel]')).toBeVisible();
 const mobileClose=m.locator('#cleaningFinish [data-clean-finish-close]');
 await expect(mobileClose).toBeVisible();
 assert.ok(await m.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'mobile recovery horizontal overflow');
 await mobileClose.click();
 await expect(m.locator('#homeHub')).toBeVisible();
 passed('390px mobile emulation: login, list, optional reflection and finish');
 assert.deepEqual(errors,[],'Uncaught browser errors');
 console.log('UNCAUGHT BROWSER ERRORS: '+errors.length);
 console.log('REAL BROWSER CHECKS PASSED: '+checks.length);
}
run().catch(e=>{console.error('FAIL '+e.message);console.error('UNCAUGHT BROWSER ERRORS SO FAR: '+errors.length);for(const error of errors)console.error('BROWSER ERROR '+error);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close()});
