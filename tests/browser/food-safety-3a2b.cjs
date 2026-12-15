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
 await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));origin='http://127.0.0.1:'+server.address().port;
 const ids=[await create(emails[0]),await create(emails[1])],access=[await token(emails[0]),await token(emails[1])];
 const sk='malix-shopping-list-v1',kk='malix-smart-kitchen-v1',rk='malix-user-recipes-v1',lk='malix-food-day-locks-v1',day='2026-10-01',legacy='malix-day-finalized-'+day;
 const fixture={[sk]:JSON.stringify([{id:'one',text:'Testvara',done:false,extra:7}]),[kk]:JSON.stringify({stock:[{id:'milk',item:'Mjölk',place:'Kyl',amount:'1 l',extra:8}],shopping:[{id:'buy',item:'Mjölk',done:false}],extra:9}),[rk]:'[]',[lk]:JSON.stringify({'2026-09-01':{locked:true,extra:6}}),[legacy]:'true'};
 for(let i=0;i<2;i++)assert.ok((await req('/rest/v1/user_app_state',{token:access[i],method:'POST',body:{user_id:ids[i],state:fixture}})).ok);
 browser=await chromium.launch();const c=await context(),p=await c.newPage();let answers=[];p.on('dialog',async d=>{const a=answers.shift();if(d.type()==='confirm'&&a===true)await d.accept();else if(d.type()==='prompt'&&typeof a==='string')await d.accept(a);else await d.dismiss()});
 // Both synthetic accounts require the real PLUS capability for the retained-control owner test.
 for(const id of ids)assert.ok((await req('/rest/v1/user_plus_entitlements',{key:admin,method:'POST',body:{user_id:id}})).ok);
 await login(p,emails[0]);await p.waitForFunction(()=>window.malixEntitlement?.status==='plus');
 const ready=()=>p.waitForFunction(()=>window.malixAccountDataReady?.(true)===true,{},{timeout:20000});
 const raw=k=>p.evaluate(k=>localStorage.getItem(k),k),read=async k=>JSON.parse(await raw(k));
 // Target remaining paths, plus individual stock metadata regression.
 await p.evaluate(()=>{window.malixRenderSmartKitchen('shopping');document.querySelectorAll('main>.view').forEach(v=>v.classList.toggle('active-view',v.id==='smartKitchen'))});
 answers=['500 ml','Kyl'];await p.locator('[data-plus-shop-bought="buy"]').click();await ready();
 assert.equal((await read(kk)).stock.find(x=>x.id==='milk').extra,8);
 await p.locator('#smartKitchen [data-kitchen-shopping-panel] [data-kitchen-mode=stock]').click();answers=['500 ml'];await p.locator('[data-plus-stock-add="milk"]').click();await ready();
 assert.equal((await read(kk)).stock.find(x=>x.id==='milk').extra,8);
 const before=await raw(kk);
 passed('individual stock metadata preserved through purchase and addition');
 await p.evaluate(()=>{document.querySelectorAll('main>.view').forEach(v=>v.classList.toggle('active-view',v.id==='recipeBank'));window.MalixUserRecipes.renderList()});
 await p.locator('[data-user-new]').click();await p.locator('#userRecipeForm [name=name]').fill('Syntetisk soppa');await p.locator('#userRecipeForm [name=ingredients]').fill('1 l vatten');await p.locator('#userRecipeForm [name=steps]').fill('Värm vatten.');await p.locator('#userRecipeForm button[type=submit]').click();await ready();
 assert.equal((await read(rk)).length,1);const id=(await read(rk))[0].id;
 await p.locator('[data-user-open="'+id+'"]').click();await p.locator('[data-user-edit="'+id+'"]').click();
 await expect(p.locator('#recipeBank')).toBeVisible();await expect(p.locator('#userRecipeForm')).toBeVisible();passed('actual own-recipe edit opens visible editor');
 await p.evaluate(k=>{const v=JSON.parse(localStorage.getItem(k));v[0].extra='new version';localStorage.setItem(k,JSON.stringify(v))},rk);
 const changed=await raw(rk);await p.locator('#userRecipeForm [name=name]').fill('Inaktuell ändring');await p.locator('#userRecipeForm button[type=submit]').click();assert.equal(await raw(rk),changed);await expect(p.locator('[data-user-status]')).toContainText('ändrats');
 passed('actual recipe editor rejects stale version without replacing unknown fields');
 await ready();
 await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click();await p.locator('#foodHub [data-calm-open=foodToday]').click();await p.evaluate(d=>{window.malixSelectedDateKey=d;document.dispatchEvent(new CustomEvent('malix-log-date-changed'))},day);await expect(p.locator('#foodToday #dayLockButton')).toBeVisible();await expect(p.locator('#dayLockButton')).toHaveAttribute('data-lock-date',day);

 const unrelated=JSON.parse(fixture[lk]);
 answers=[true];await p.locator('#dayLockButton').click();await ready();
 assert.equal(await raw(legacy),'true');assert.deepEqual(await read(lk),{...unrelated,[day]:{locked:false}});assert.equal(await p.evaluate(d=>window.malixFoodDayLocked(d),day),false);
 answers=[true];await p.locator('#dayLockButton').click();await ready();assert.equal(await p.evaluate(d=>window.malixFoodDayLocked(d),day),true);
 const both=await raw(lk);
 await p.evaluate(k=>{window.originalWrite=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key===k)throw new DOMException('quota','QuotaExceededError');return window.originalWrite.call(this,key,value)}},lk);
 answers=[true];await p.locator('#dayLockButton').click();
 assert.equal(await raw(lk),both);assert.equal(await raw(legacy),'true');await expect(p.locator('#dayLockStatus')).toContainText('kunde inte sparas');
 await p.evaluate(()=>{Storage.prototype.setItem=window.originalWrite;delete window.originalWrite});
 answers=[true];await p.locator('#dayLockButton').click();await ready();
 assert.equal(await p.evaluate(d=>window.malixFoodDayLocked(d),day),false);assert.equal((await read(lk))['2026-09-01'].extra,6);
 passed('legacy and modern lock single write, both bytes preserved on quota failure, unrelated metadata retained');
 await p.evaluate(({lk,day})=>{window.oldLock=document.querySelector('#dayLockButton');const v=JSON.parse(localStorage.getItem(lk));v[day]={locked:true,extra:99};localStorage.setItem(lk,JSON.stringify(v));document.dispatchEvent(new CustomEvent('malix-log-date-changed'))},{lk,day});
 const updated=await raw(lk);await p.evaluate(()=>window.oldLock.click());assert.equal(await raw(lk),updated);
 passed('detached stale lock button rejected after newer rendering');
 await ready();
 // Run the real cleanup synchronously on its account-ready event, before sync can start.
 await p.route('**/rest/v1/user_app_state**',r=>r.abort());
 const outcome=await p.evaluate(({kk,before})=>{
   const invalids=[JSON.stringify({stock:{bad:true},shopping:[{item:'1 kg äpplen'}],extra:19}),JSON.stringify({stock:[{item:'1 kg äpplen'}],shopping:{bad:true},extra:20})];
   const results=[];
   for(const invalid of invalids){
     localStorage.setItem(kk,invalid);
     if(window.malixAccountDataReady(true)!==true)throw Error('cleanup test not ready');
     document.dispatchEvent(new CustomEvent('malix-account-data-ready'));
     results.push(localStorage.getItem(kk)===invalid);
   }
   const valid=JSON.stringify({stock:[{id:'clean',item:'1 kg äpplen',amount:'1 kg',place:'Kyl',extra:42}],shopping:[],extra:21});
   localStorage.setItem(kk,valid);
   if(window.malixAccountDataReady(true)!==true)throw Error('positive cleanup test not ready');
   document.dispatchEvent(new CustomEvent('malix-account-data-ready'));
   const cleaned=JSON.parse(localStorage.getItem(kk));results.push(cleaned.stock[0].item==='äpplen'&&cleaned.stock[0].extra===42&&cleaned.extra===21);
   localStorage.setItem(kk,before);return results;
 },{kk,before});
 assert.deepEqual(outcome,[true,true,true]);
 passed('cleanup reached with strict account ready: rejects malformed stock and shopping; positive normalization preserves row metadata');
 await p.unroute('**/rest/v1/user_app_state**');
 await ready();await logout(p);await login(p,emails[1]);await p.waitForFunction(()=>window.malixEntitlement?.status==='plus'&&window.malixAccountDataReady?.(true)===true);for(const [k,v] of Object.entries(fixture))assert.equal(await raw(k),v);
 passed('real account switch preserves all six seeded keys for account B');
 // Separate controlled retained-handler test: use actual rendered controls with identical data and simulated owner transition.
 const retained=await p.evaluate(({kk,lk,day})=>{
   window.malixRenderSmartKitchen('stock');
   window.malixSelectedDateKey=day;document.dispatchEvent(new CustomEvent('malix-log-date-changed'));
   const stock=document.querySelector('[data-plus-stock-remove="milk"]'),lock=document.querySelector('#dayLockButton');
   if(!stock?.isConnected||!lock?.isConnected||window.malixEntitlement?.status!=='plus'||!window.malixAccountDataReady?.(true))throw Error('Retained-control precondition: real PLUS account and actual rendered stock and lock controls required');
   const originalReady=window.malixAccountDataReady,owner=localStorage.getItem('malixLocalOwnerV1'),oldStock=localStorage.getItem(kk),oldLock=localStorage.getItem(lk);
   // Mock only readiness and storage owner read; do not mutate actual owner or cloud.
   const get=Storage.prototype.getItem;
   try{window.malixAccountDataReady=()=>true;Storage.prototype.getItem=function(k){if(this===localStorage&&k==='malixLocalOwnerV1')return 'synthetic-other-owner';return get.call(this,k)};stock.click();lock.click();return localStorage.getItem(kk)===oldStock&&localStorage.getItem(lk)===oldLock}
   finally{Storage.prototype.getItem=get;window.malixAccountDataReady=originalReady}
 },{kk,lk,day});assert.equal(retained,true);
 passed('controlled owner transition rejects retained actual stock and lock controls with identical bytes');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close()});
