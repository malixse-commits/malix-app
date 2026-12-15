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
async function makeRecipe(t){
 const {p}=t;await p.evaluate(()=>{document.querySelectorAll('main>.view').forEach(v=>v.classList.toggle('active-view',v.id==='recipeBank'));window.MalixUserRecipes.renderList()});
 await p.locator('[data-user-new]').click();await p.locator('#userRecipeForm [name=name]').fill('Syntetisk soppa 3D1');await p.locator('#userRecipeForm [name=ingredients]').fill('2 l vatten\n1 l vatten');await p.locator('#userRecipeForm [name=steps]').fill('Värm vatten.');await p.locator('#userRecipeForm [name=servings]').fill('4');await p.locator('#userRecipeForm button[type=submit]').click();await t.ready();return (await t.read(rk))[0];
}
const groups={
 async repeated(t){
  const {p}=t,recipe=await makeRecipe(t);await p.locator('[data-user-open="'+recipe.id+'"]').click();await expect(p.locator('[data-recipe-availability]')).toContainText('För lite hemma');
  const results=await p.evaluate(id=>window.malixAssessRecipe(window.MalixRecipeCookedActions.resolveRecipe(id),4),recipe.id);assert.equal(results.length,1);assert.equal(results[0].missingQuantity,'1000 ml');
  const shop=p.locator('[data-recipe-cooked-actions] button').filter({hasText:'Lägg saknade ingredienser'});await expect(shop).toHaveCount(1);t.answers.push(true);await shop.click();await t.ready();
  await p.locator('#recipeKitchenServings').fill('8');await expect(p.locator('#recipeDetail .ingredient-list')).toContainText('4000 ml');await expect(p.locator('#recipeDetail .ingredient-list')).toContainText('2000 ml');t.answers.push(true);await shop.click();await t.ready();
  let s=await t.read(kk),item=s.shopping.find(x=>x.item.toLowerCase()==='vatten');assert.equal(item.requestedAmount,'4000 ml');assert.equal(s.shopping.filter(x=>x.item.toLowerCase()==='vatten').length,1);
  await kitchen(t);await p.locator('#smartKitchen [data-kitchen-stock-panel] [data-kitchen-mode=shopping]').click();await expect(p.locator('#plusShoppingList')).toBeVisible();await expect(p.locator('#plusShoppingList')).toContainText('4000 ml');let defaultValue;const inspect=d=>{if(d.type()==='prompt'&&d.message().includes('har du handlat'))defaultValue=d.defaultValue()};p.on('dialog',inspect);t.answers.push('4 l','Kyl');await p.locator('[data-plus-shop-bought="'+item.id+'"]').click();p.off('dialog',inspect);await t.ready();assert.equal(defaultValue,'4000 ml');
  await p.evaluate(id=>window.openRecipe(id),recipe.id);await p.locator('#recipeKitchenServings').fill('8');await expect(p.locator('[data-recipe-availability]')).toContainText('räcker');
  passed('actual repeated ingredient aggregation, larger existing shopping quantity, visible editable purchase default and scaled ingredients');
 },
 async invalidLeftovers(t){
  const {p}=t,recipe=await makeRecipe(t);await p.locator('[data-user-open="'+recipe.id+'"]').click();await p.evaluate(()=>sessionStorage.setItem('malix-selected-meal-type','Lunch'));const before=await t.snapshot();
  for(const amount of ['4','5','0,0000001','-1']){t.answers.push(amount);await p.locator('[data-recipe-cooked-actions] button.primary').click();assert.deepEqual(await t.snapshot(),before);await expect(p.locator('#recipeCookStatus')).toContainText(/portion|mängd/i)}
  passed('invalid and excessive leftover quantities rejected before any transaction');
 },
 async live(t){
  const {p}=t,recipe=await makeRecipe(t);await p.locator('[data-user-open="'+recipe.id+'"]').click();await expect(p.locator('[data-recipe-availability]')).toContainText('För lite hemma');
  await p.evaluate(()=>window.malixAddKitchenItem('Vatten','Kyl','1 l'));await t.ready();await expect(p.locator('[data-recipe-availability]')).toContainText('räcker');await expect(p.locator('[data-recipe-cooked-actions]')).toHaveCount(1);await expect(p.locator('[data-canonical-missing-presentation],[data-canonical-missing-plus-action]')).toHaveCount(0);
  const a=await p.evaluate(id=>window.MalixCanonicalMissingIngredientAnalysis.getRecipe(id),recipe.id);assert.equal(a.ingredients[0].status,'FOUND');passed('open recipe updates from stock change, compatibility API delegates to same engine and no duplicate panel');
 },
 async views(t){
  const {p}=t;await p.evaluate(()=>{const s=window.malixFoodStorage,a=s.read('malix-week-plan-v1');a.push({id:'synthetic-week-view',date:window.malixLocalDateKey(new Date()),meal:'Middag',kind:'recipe',name:'Korvstroganoff à la Malix',recipeId:'stroganoff',servings:4});s.write('malix-week-plan-v1',a);document.dispatchEvent(new CustomEvent('malix-cloud-updated'))});await t.ready();const before={...await t.snapshot(),'malix-week-plan-v1':await t.raw('malix-week-plan-v1')};const snapshot=async()=>({...await t.snapshot(),'malix-week-plan-v1':await t.raw('malix-week-plan-v1')});await p.evaluate(()=>document.querySelectorAll('main>.view').forEach(v=>v.classList.toggle('active-view',v.id==='weekPlan')));await expect(p.locator('#smartWeekGrid')).toBeVisible();await p.locator('[data-week-open]').first().click();await expect(p.locator('[data-recipe-cooked-actions]')).toHaveCount(1);assert.deepEqual(await snapshot(),before);
  await p.evaluate(()=>document.querySelectorAll('main>.view').forEach(v=>v.classList.toggle('active-view',v.id==='ingredient')));await p.locator('#ingredientInput').fill('potatis');await p.locator('#ingredientSearch').click();await expect(p.locator('#ingredientResults')).toBeVisible();assert.deepEqual(await snapshot(),before);
  await p.evaluate(()=>document.querySelectorAll('main>.view').forEach(v=>v.classList.toggle('active-view',v.id==='leftovers')));await p.locator('#leftoverInput').fill('Syntetisk soppa');await p.locator('#leftoverSearch').click();await expect(p.locator('#leftoverResults')).toContainText('Rester');assert.deepEqual(await snapshot(),before);
  await kitchen(t);await expect(p.locator('#smartKitchen [data-kitchen-inspiration=home]')).toBeVisible();await p.locator('#smartKitchen [data-kitchen-inspiration=home]').click();await expect(p.locator('#foodHelpHub .book-page')).toBeVisible();assert.deepEqual(await snapshot(),before);passed('actual weekly recipe opening, ingredient search, rescue and kitchen suggestions leave persisted data unchanged');
 }
};
async function run(){
 await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch();
 const failures=[];
 for(const [name,fn] of Object.entries(groups)){let t;try{t=await setup();await fn(t)}catch(e){failures.push(name);console.error('FAIL '+name,e)}finally{if(t)await t.c.close()}}
 if(failures.length)throw Error('Failed groups: '+failures.join(', '));
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close()});
