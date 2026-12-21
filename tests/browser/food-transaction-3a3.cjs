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
 const mk='malix-meals',ck='malix-cooked-recipes',kk='malix-smart-kitchen-v1',rk='malix-user-recipes-v1';
 const fixture={[mk]:'[]',[ck]:'[]',[kk]:JSON.stringify({stock:[{id:'raw-water',item:'Vatten',place:'Kyl',amount:'2 l',extra:42}],shopping:[],extra:7}),[rk]:'[]'};
 for(let i=0;i<2;i++)assert.ok((await req('/rest/v1/user_app_state',{token:access[i],method:'POST',body:{user_id:ids[i],state:fixture}})).ok);
 browser=await chromium.launch();const c=await context(),d=await context(),p=await c.newPage(),q=await d.newPage();
 let answers=[];p.on('dialog',async dialog=>{const a=answers.shift();if(dialog.type()==='confirm'&&a===true)await dialog.accept();else if(dialog.type()==='prompt'&&typeof a==='string')await dialog.accept(a);else await dialog.dismiss()});
 assert.ok((await req('/rest/v1/user_plus_entitlements',{key:admin,method:'POST',body:{user_id:ids[0]}})).ok);
 await login(p,emails[0]);await p.waitForFunction(()=>window.malixEntitlement?.status==='plus');
 const ready=()=>p.waitForFunction(()=>window.malixAccountDataReady?.(true)===true,{},{timeout:20000});
 const raw=k=>p.evaluate(k=>localStorage.getItem(k),k),read=async k=>JSON.parse(await raw(k));
 const snapshot=async()=>Object.fromEntries(await Promise.all([mk,ck,kk].map(async k=>[k,await raw(k)])));
 await p.evaluate(()=>{document.querySelectorAll('main>.view').forEach(v=>v.classList.toggle('active-view',v.id==='recipeBank'));window.MalixUserRecipes.renderList()});
 await p.locator('[data-user-new]').click();await p.locator('#userRecipeForm [name=name]').fill('Syntetisk soppa');await p.locator('#userRecipeForm [name=ingredients]').fill('1 l vatten');await p.locator('#userRecipeForm [name=steps]').fill('Värm vatten.');await p.locator('#userRecipeForm [name=servings]').fill('4');await p.locator('#userRecipeForm button[type=submit]').click();await ready();
 const recipe=(await read(rk))[0];await p.locator('[data-user-open="'+recipe.id+'"]').click();
 const cook=p.locator('#recipeDetail [data-recipe-cooked-actions] button.primary');await expect(cook).toBeVisible();
 await p.evaluate(()=>sessionStorage.setItem('malix-selected-meal-type','Lunch'));answers=['3','Kyl',true];await cook.click();await ready();
 const cooked=await read(ck),first=await read(kk);assert.equal(cooked.length,1);assert.equal((await read(mk)).length,1);const rest=first.stock.find(x=>x.kind==='leftover');assert.equal(rest.amount,'3 portion');assert.equal(first.stock.find(x=>x.id==='raw-water').amount,'1 l');assert.equal(first.stock.find(x=>x.id==='raw-water').extra,42);assert.equal(first.extra,7);
 passed('actual cooking creates one meal and cooked record, deducts confirmed raw ingredient once, saves three leftover portions');
 async function openMeal(selectRest=true){
  if(await p.locator('#foodLog').isVisible()){await p.locator('#mealForm').evaluate(f=>f.reset());await p.waitForFunction(()=>!document.querySelector('#mealForm textarea[name=food]').value)}
  await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click();await p.locator('#foodHub [data-calm-open=foodToday]').click();await p.locator('#foodToday [data-calm-open=foodLog]').click();
  await p.locator('[data-simple-meal=Lunch]').click();await p.locator('#simpleFoodSearch').fill('Syntetisk soppa');if(selectRest){answers=['1 portion'];await p.locator('[data-kitchen-stock-id="'+rest.id+'"]').click();}
 }
 // Inject one failure for each write while retaining genuine storage and journal logic.
 for(const target of ['malixSnapshotJournalV1',mk,kk]){
  await openMeal();const old=await snapshot();
  await p.evaluate(target=>{const original=Storage.prototype.setItem;let fired=false;window.undoFault=()=>{Storage.prototype.setItem=original};Storage.prototype.setItem=function(k,v){if(k===target&&!fired){fired=true;throw new DOMException('synthetic quota','QuotaExceededError')}return original.call(this,k,v)}},target);
  await p.locator('#mealForm button[type=submit]').click();await p.evaluate(()=>window.undoFault());
  assert.deepEqual(await snapshot(),old);assert.equal(await raw('malixSnapshotJournalV1'),null);
  await expect(p.locator('#mealSaved')).not.toContainText('sparad ✓');
  passed('actual meal form rollback after write fault '+target);
   // TIMEOUT-02: hold an actual read of unchanged server state, not the
   // readiness function. Type once during sync; releasing the request must
   // refresh results without retyping or clicking again.
   await eventually(async()=>{const remote=(await row(ids[0],access[0])).state;return Object.entries(old).every(([k,v])=>remote[k]===v)},'rollback cloud state');
   await ready();
   const match=url=>url.origin===api.origin&&url.pathname==='/rest/v1/user_app_state';
   let release;
   const held=new Promise(resolve=>{release=resolve});
   const handler=async route=>{if(route.request().method()==='GET')await held;await route.continue()};
   await p.route(match,handler);
   try{
    // Trigger the registered browser focus listener and its genuine pull.
    await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await p.waitForFunction(()=>window.malixAccountDataReady?.()===true&&window.malixAccountDataReady?.(true)===false);
    await openMeal(false);
    const during=await p.evaluate(id=>({ready:window.malixAccountDataReady(true),query:document.querySelector('#simpleFoodSearch').value,visible:!!document.querySelector('[data-kitchen-stock-id="'+id+'"]'),stored:JSON.parse(localStorage.getItem('malix-smart-kitchen-v1')).stock.find(x=>x.id===id)?.amount}),rest.id);
    console.log('TIMEOUT-02 during '+target+' '+JSON.stringify(during));
    assert.deepEqual(during,{ready:false,query:'Syntetisk soppa',visible:false,stored:'3 portion'});
    assert.deepEqual(await snapshot(),old);
    release();
    await ready();
    const after=await p.evaluate(id=>({ready:window.malixAccountDataReady(true),query:document.querySelector('#simpleFoodSearch').value,visible:!!document.querySelector('[data-kitchen-stock-id="'+id+'"]'),stored:JSON.parse(localStorage.getItem('malix-smart-kitchen-v1')).stock.find(x=>x.id===id)?.amount}),rest.id);
    console.log('TIMEOUT-02 after '+target+' '+JSON.stringify(after));
    assert.deepEqual(await snapshot(),old);
    await expect(p.locator('[data-kitchen-stock-id="'+rest.id+'"]')).toBeVisible();
    assert.equal(await p.locator('#simpleFoodSearch').inputValue(),'Syntetisk soppa');
    assert.match(await p.locator('[data-kitchen-stock-id="'+rest.id+'"]').innerText(),/3 portion/);
    assert.deepEqual(await snapshot(),old);
    console.log('TIMEOUT-02 verified visible after sync '+target);
    passed('TIMEOUT-02 search refresh after rollback '+target+'; exact app state preserved');
   }finally{release();await p.unroute(match,handler)}

 }
 for(let left=2;left>=0;left--){
  await openMeal();await p.locator('#mealForm button[type=submit]').click();await ready();
  const state=await read(kk),row=state.stock.find(x=>x.id===rest.id);
  assert.equal(row?.amount??null,left?left+' portion':null);assert.equal(state.stock.find(x=>x.id==='raw-water').amount,'1 l');
  assert.equal(state.shopping.some(x=>x.item===recipe.name),false);
  assert.equal((await read(mk)).length,4-left);
  assert.deepEqual(await read(ck),cooked);
  assert.equal(state.stock.find(x=>x.id==='raw-water').extra,42);
  assert.equal(state.extra,7);
  passed('actual leftover meal leaves '+left+' portions without repeated ingredient debit or shopping item');
 }
 const final=await snapshot();await eventually(async()=>{const remote=(await row(ids[0],access[0])).state;return Object.entries(final).every(([k,v])=>remote[k]===v)},'coordinated cloud state');
 await login(q,emails[0]);for(const [k,v] of Object.entries(final))assert.equal(await q.evaluate(k=>localStorage.getItem(k),k),v);
 const other=(await row(ids[1],access[1])).state;for(const [k,v] of Object.entries(fixture))assert.equal(other[k],v);
 passed('two real browser sessions see same coordinated state; second account unchanged');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close()});
