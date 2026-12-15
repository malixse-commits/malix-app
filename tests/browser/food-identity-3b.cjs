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










const mk='malix-meals',ck='malix-cooked-recipes',kk='malix-smart-kitchen-v1',rk='malix-user-recipes-v1',jk='malixSnapshotJournalV1';
const fixture=()=>({[mk]:JSON.stringify([{meal:'Lunch',food:'Syntetisk tidigare måltid',date:new Date().toISOString(),extra:17}]),[ck]:'[]',[kk]:JSON.stringify({stock:[{id:'raw-water',item:'Vatten',place:'Kyl',amount:'2 l',extra:42},{id:'rest-test',item:'Syntetisk soppa',place:'Kyl',amount:'3 portion',kind:'leftover'}],shopping:[],extra:7}),[rk]:'[]','malix-shopping-list-v1':JSON.stringify([{id:'keep',text:'Bevara',done:false,extra:9}])});
let serial=0;
async function setup(){
 const email='test-'+tag+'-'+(++serial)+'@example.invalid',id=await create(email),access=await token(email),seed=fixture();
 assert.ok((await req('/rest/v1/user_app_state',{token:access,method:'POST',body:{user_id:id,state:seed}})).ok);
 const c=await context(),p=await c.newPage(),answers=[];
 p.on('dialog',async d=>{const a=answers.shift();if(d.type()==='confirm'&&a===true)await d.accept();else if(d.type()==='prompt'&&typeof a==='string')await d.accept(a);else await d.dismiss()});
 // This suite exercises positive PLUS inventory paths using an actual local entitlement.
 assert.ok((await req('/rest/v1/user_plus_entitlements',{key:admin,method:'POST',body:{user_id:id}})).ok);
 await login(p,email);await p.waitForFunction(()=>window.malixEntitlement?.status==='plus');
 const ready=()=>p.waitForFunction(()=>window.malixAccountDataReady?.(true)===true,{},{timeout:20000});
 const raw=k=>p.evaluate(k=>localStorage.getItem(k),k),read=async k=>JSON.parse(await raw(k));
 const snapshot=async()=>Object.fromEntries(await Promise.all(Object.keys(seed).map(async k=>[k,await raw(k)])));
 const flush=async()=>{const final=await snapshot();await eventually(async()=>{const remote=(await row(id,access)).state;return Object.entries(final).every(([k,v])=>remote[k]===v)},'cloud exact state');return final};
 return {c,p,answers,ready,raw,read,snapshot,flush,id,access,email,seed};
}
async function openMeal(t){
 const {p}=t;
 await p.evaluate(()=>{document.querySelectorAll('main>.view').forEach(v=>v.classList.toggle('active-view',v.id==='foodToday'))});
 await p.locator('#foodToday [data-calm-open=foodLog]').click();
 await p.locator('[data-simple-meal=Lunch]').click();
}
async function selectRest(t){await openMeal(t);await t.p.locator('#simpleFoodSearch').fill('Syntetisk soppa');t.answers.push('1 portion');await t.p.locator('[data-kitchen-stock-id=rest-test]').click()}
async function fault(t,target){
 await t.p.evaluate(target=>{const original=Storage.prototype.setItem;window.faultHits=0;window.undoFault=()=>{Storage.prototype.setItem=original;return window.faultHits};Storage.prototype.setItem=function(k,v){if(k===target&&window.faultHits===0){window.faultHits++;throw new DOMException('synthetic quota','QuotaExceededError')}return original.call(this,k,v)}},target);
}
async function noSuccess(p,selector){const text=await p.locator(selector).textContent();assert.match(text,/kunde inte|återställ|inte tillräckligt|pausad/i);assert.doesNotMatch(text,/✓|Måltiden är sparad|Lagat|Receptet sparades/i)}

async function kitchen(t){await t.p.evaluate(()=>{window.malixRenderSmartKitchen('stock');document.querySelectorAll('main>.view').forEach(v=>v.classList.toggle('active-view',v.id==='smartKitchen'))});await expect(t.p.locator('#plusStockList')).toBeVisible()}
async function add(t,item,amount,kind='raw',place='Kyl'){
 await kitchen(t);const f=t.p.locator('#plusStockForm');if(!await f.isVisible())await t.p.locator('[data-plus-stock-form-toggle]').click();
 await f.locator('[name=item]').fill(item);await f.locator('[name=kind]').selectOption(kind);await f.locator('[name=place]').selectOption(place);await f.locator('[name=amount]').fill(amount);await f.locator('button.primary').click();await t.ready();
}
async function exactMeal(t,id,query,amount){
 await openMeal(t);await t.p.locator('#simpleFoodSearch').fill(query);t.answers.push(amount);await t.p.locator('[data-kitchen-stock-id="'+id+'"]').click();await t.p.locator('#mealForm button[type=submit]').click();await t.ready();
}
const groups={
 async quantities(t){
  await add(t,'Potatis','1 kg');await add(t,'Potatis','2 kg');
  let s=await t.read(kk),item=s.stock.find(x=>x.item==='Potatis');assert.equal(item.amount,'3 kg');const id=item.id;
  await exactMeal(t,id,'Potatis','800 g');s=await t.read(kk);assert.equal(s.stock.find(x=>x.id===id).amount,'2,2 kg');
  await kitchen(t);const before=await t.raw(kk);t.answers.push('2 portion');await t.p.locator('[data-plus-stock-add="'+id+'"]').click();assert.equal(await t.raw(kk),before);await expect(t.p.locator('#plusKitchenStatus')).toContainText('tidigare mängden är kvar');
  for(const amount of ['2','-1 kg','1 kg extra','0 g','1,0000001 g','99999999999999 kg']){await add(t,'Potatis',amount);assert.equal(await t.raw(kk),before)}
  passed('actual inventory adds 1 kg + 2 kg, deducts 800 g, rejects incompatible and invalid amounts without overwrite');
 },
 async decimals(t){
  await add(t,'Syntetisk decimal','0,1 l');await add(t,'Syntetisk decimal','0,2 l');
  const item=(await t.read(kk)).stock.find(x=>x.item==='Syntetisk decimal');assert.equal(item.amount,'300 ml');
  await exactMeal(t,item.id,'Syntetisk decimal','0,3 l');
  const s=await t.read(kk);assert.ok(!s.stock.some(x=>x.id===item.id));assert.equal(s.shopping.filter(x=>x.item===item.item).length,1);
  passed('Swedish decimal addition and exact exhaustion leaves no residual');
 },
 async types(t){
  await add(t,'Kyckling','1 kg','raw','Frys');await add(t,'Kyckling','300 g','prepared','Kyl');await add(t,'Kyckling','2 portion','leftover','Kyl');await add(t,'Kyckling','3 portion','leftover','Kyl');
  await add(t,'Mjölk','1 l');await add(t,'Laktosfri mjölk','2 l');await add(t,'Mjölk','1 l','raw','Frys');await add(t,'Mjölk 3%','1 l');await add(t,'Mjölk 1,5%','1 l');
  const s=await t.read(kk),ch=s.stock.filter(x=>x.item==='Kyckling');assert.equal(ch.length,4);assert.equal(new Set(ch.map(x=>x.id)).size,4);assert.equal(ch.filter(x=>x.kind==='leftover').length,2);
  assert.equal(s.stock.filter(x=>x.item==='Mjölk').length,2);assert.equal(s.stock.filter(x=>x.item.startsWith('Mjölk ')).length,2);
  await openMeal(t);await t.p.locator('#simpleFoodSearch').fill('Mjölk');await t.p.locator('[data-search-food="Mjölk"]').click();await t.p.locator('#foodQuantityAmount').fill('2');await t.p.locator('#foodQuantityUnit').selectOption('dl');await t.p.locator('#foodQuantityForm button[type=submit]').click();
  t.answers.push('2');await t.p.locator('#mealForm button[type=submit]').click();await t.ready();
  const after=await t.read(kk);assert.equal(after.stock.find(x=>x.item==='Laktosfri mjölk').amount,'2 l');assert.equal(after.stock.find(x=>x.item==='Mjölk'&&x.place==='Kyl').amount,'1 l');assert.equal(after.stock.find(x=>x.item==='Mjölk'&&x.place==='Frys').amount,'800 ml');assert.deepEqual(after.stock.filter(x=>x.item==='Kyckling'),ch);
  passed('distinct kinds, batches, places and milk variants; actual meal chooses exact ambiguous row');
 },
 async replenish(t){
  await add(t,'Syntetisk råvara 3%','200 g','raw','Frys');const item=(await t.read(kk)).stock.find(x=>x.item==='Syntetisk råvara 3%');
  await exactMeal(t,item.id,item.item,'200 g');let s=await t.read(kk),shop=s.shopping.find(x=>x.item===item.item);assert.equal(shop.kind,'raw');assert.equal(shop.preferredPlace,'Frys');
  await kitchen(t);await t.p.locator('#smartKitchen [data-kitchen-stock-panel] [data-kitchen-mode=shopping]').click();await expect(t.p.locator('#plusShoppingList')).toBeVisible();t.answers.push('0,5 kg','Frys');await t.p.locator('[data-plus-shop-bought="'+shop.id+'"]').click();await t.ready();
  s=await t.read(kk);assert.equal(s.stock.find(x=>x.item===item.item).kind,'raw');assert.equal(s.stock.find(x=>x.item===item.item).place,'Frys');assert.equal(s.stock.filter(x=>x.item===item.item).length,1);assert.ok(!s.shopping.some(x=>x.id===shop.id));
  await add(t,item.item,'500 g','raw','Frys');s=await t.read(kk);assert.equal(s.stock.filter(x=>x.item===item.item).length,1);assert.equal(await t.p.evaluate(k=>window.malixParseStrictKitchenAmount(JSON.parse(localStorage.getItem(k)).stock.find(x=>x.item==='Syntetisk råvara 3%').amount).base,kk),1000);
  assert.equal(s.extra,7);assert.equal(s.stock.find(x=>x.id==='raw-water').extra,42);assert.equal(await t.raw('malix-shopping-list-v1'),t.seed['malix-shopping-list-v1']);
  const final=await t.flush();assert.equal((await row(t.id,t.access)).state[kk],final[kk]);passed('exhaustion and actual purchase retain exact kind/name/place and subsequent replenishment, sync and unknown fields');
 },
 async recipe(t){
  await add(t,'Vatten','1 l','prepared','Kyl');await add(t,'Vatten','3 portion','leftover','Kyl');
  const {p}=t;await p.evaluate(()=>{document.querySelectorAll('main>.view').forEach(v=>v.classList.toggle('active-view',v.id==='recipeBank'));window.MalixUserRecipes.renderList()});
  await p.locator('[data-user-new]').click();await p.locator('#userRecipeForm [name=name]').fill('Syntetisk soppa 3B');await p.locator('#userRecipeForm [name=ingredients]').fill('1 l vatten');await p.locator('#userRecipeForm [name=steps]').fill('Värm vatten.');await p.locator('#userRecipeForm [name=servings]').fill('4');await p.locator('#userRecipeForm button[type=submit]').click();await t.ready();
  const recipe=(await t.read(rk))[0];await p.locator('[data-user-open="'+recipe.id+'"]').click();await p.evaluate(()=>sessionStorage.setItem('malix-selected-meal-type','Lunch'));t.answers.push('3','Kyl',true);await p.locator('#recipeDetail [data-recipe-cooked-actions] button.primary').click();await t.ready();
  const s=await t.read(kk);assert.equal(s.stock.find(x=>x.id==='raw-water').amount,'1 l');assert.equal(s.stock.find(x=>x.item==='Vatten'&&x.kind==='prepared').amount,'1 l');assert.equal(s.stock.find(x=>x.item==='Vatten'&&x.kind==='leftover').amount,'3 portion');assert.equal(s.stock.find(x=>x.recipeId===recipe.id).amount,'3 portion');assert.equal((await t.read(ck)).length,1);assert.equal((await t.read(mk)).length,2);
  passed('actual recipe consumes raw/legacy candidate only and journals meal, cooked record and new leftovers together');
 }
};
async function run(){
 await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch();
 const failures=[];
 for(const [name,fn] of Object.entries(groups)){let t;try{t=await setup();await fn(t)}catch(e){failures.push(name);console.error('FAIL '+name,e)}finally{if(t)await t.c.close()}}
 if(failures.length)throw Error('Failed groups: '+failures.join(', '));
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close()});
