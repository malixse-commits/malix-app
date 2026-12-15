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
const originalFixture=()=>({[mk]:JSON.stringify([{meal:'Lunch',food:'Syntetisk tidigare måltid',date:new Date().toISOString(),extra:17}]),[ck]:'[]',[kk]:JSON.stringify({stock:[{id:'raw-water',item:'Vatten',place:'Kyl',amount:'2 l',extra:42},{id:'rest-test',item:'Syntetisk soppa',place:'Kyl',amount:'3 portion',kind:'leftover'}],shopping:[],extra:7}),[rk]:'[]','malix-shopping-list-v1':JSON.stringify([{id:'keep',text:'Bevara',done:false,extra:9}])});
const dk='malix-my-day-v1',tk='malix-my-time-v1',oldk='malix-reflection-diary-v2',day='2025-01-03',otherDay='2025-01-04',lockedDay='2025-01-05';
const fixture=()=>({...originalFixture(),'malix-recipe-favorites-v1':JSON.stringify([{recipeId:'stroganoff'}]),[dk]:JSON.stringify({[otherDay]:{good:'Bevara dag',diary:'Bevara anteckning',unknown:{x:1},foodReflection:{liked:'Tidigare mat',custom:17}}}),[tk]:JSON.stringify([{type:'reflection',localDate:day,date:day+'T12:00:00',text:'Syntetisk äldre tidsreflektion'}]),[oldk]:JSON.stringify({[day]:{good:'Äldre matreflektion',unknown:4}}),'malix-food-day-locks-v1':JSON.stringify({[lockedDay]:{locked:true}}),[mk]:JSON.stringify(Array.from({length:40},(_,i)=>({meal:'Lunch',food:'Syntetisk historisk måltid '+i,date:new Date(Date.UTC(2024,0,i+1,12)).toISOString(),taste:'😋 Väldigt gott',extra:i})))});
let serial=0;
async function setup(group){
 const email='test-'+tag+'-'+(++serial)+'@example.invalid',id=await create(email),access=await token(email),seed=fixture();
 if(group==='knowledgeEmpty'){for(const k of Object.keys(seed))delete seed[k]}
 if(group==='fullFoodJourney'){seed['malix-week-plan-v1']='[]';const s=JSON.parse(seed[kk]);s.extra={keep:true,version:17};seed[kk]=JSON.stringify(s)}
 if(group==='waterRegression'){const key=new Date().toLocaleDateString('sv-SE');seed['malix-water-v1']=JSON.stringify({[key]:200,'2024-01-02':350})}
 if(group==='knowledgeLegacy'){
  const reference={source:'livsmedelsverket',foodNumber:2189,sourceVersion:'2026-07-01',extra:'synthetic-preserve'};
  const item={id:'linked-item',kind:'structured',source:'food-bank',displayFood:'Rapsolja',originalFood:'Rapsolja',amount:1,unit:'msk',nutritionRef:reference,nutritionGrams:14,extra:17};
  seed[mk]=JSON.stringify([{meal:'Lunch',food:'Syntetisk länkad måltid',date:'2024-01-01T12:00:00.000Z',items:[item],extra:42},{meal:'Lunch',food:'Syntetisk dagens måltid',date:new Date().toISOString(),items:[item]}]);
  seed[rk]=JSON.stringify([{id:'user-recipe-linked-test',schemaVersion:1,name:'Syntetiskt länkat recept',language:'sv',tags:['middag'],servings:2,source:{kind:'user-created'},ingredients:[{rawText:'1 msk rapsolja',ingredientId:'rapsolja',amount:1,unit:'msk',nutritionRef:reference,nutritionGrams:14,extra:11}],steps:['Blanda.'],extra:21}]);
  seed['malix-water-v1']=JSON.stringify({[new Date().toLocaleDateString('sv-SE')]:200});
 }
 if(group==='kitchenAndShopping'){const state=JSON.parse(seed[kk]);state.stock.push({id:'oats-test',item:'Havregryn',place:'Skafferi',amount:'1 kg',kind:'raw',extra:42},{id:'prepared-test',item:'Syntetisk färdig mat',place:'Frys',amount:'2 portion',kind:'prepared'});state.shopping.push({id:'auto-test',item:'Ris',source:'Tog slut efter måltid',category:'Skafferi',done:false,kind:'raw',preferredPlace:'Skafferi',requestedAmount:'500 g'});seed[kk]=JSON.stringify(state)}
 if(group!=='knowledgeEmpty')assert.ok((await req('/rest/v1/user_app_state',{token:access,method:'POST',body:{user_id:id,state:seed}})).ok);
 const c=await context(),p=await c.newPage(),answers=[],dialogs=[];
 p.on('dialog',async d=>{dialogs.push({type:d.type(),message:d.message()});const a=answers.shift();if(d.type()==='confirm'&&a===true)await d.accept();else if(d.type()==='prompt'&&typeof a==='string')await d.accept(a);else await d.dismiss()});
 await login(p,email);
 const ready=()=>p.waitForFunction(()=>window.malixAccountDataReady?.(true)===true,{},{timeout:20000});
 const raw=k=>p.evaluate(k=>localStorage.getItem(k),k),read=async k=>JSON.parse(await raw(k));
 const snapshot=async()=>Object.fromEntries(await Promise.all(Object.keys(seed).map(async k=>[k,await raw(k)])));
 const flush=async()=>{const final=await snapshot();await eventually(async()=>{const remote=(await row(id,access)).state;return Object.entries(final).every(([k,v])=>remote[k]===v)},'cloud exact state');return final};
 return {c,p,answers,dialogs,ready,raw,read,snapshot,flush,id,access,email,seed};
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

async function kitchen(t){await t.p.evaluate(()=>{window.malixRenderSmartKitchen();document.querySelectorAll('main>.view').forEach(v=>v.classList.toggle('active-view',v.id==='smartKitchen'))});await expect(t.p.locator('#plusStockList')).toBeVisible()}
async function add(t,item,amount,kind='raw',place='Kyl'){
 await kitchen(t);const f=t.p.locator('#plusStockForm');if(!await f.isVisible())await t.p.locator('[data-plus-stock-form-toggle]').click();
 await f.locator('[name=item]').fill(item);await f.locator('[name=kind]').selectOption(kind);await f.locator('[name=place]').selectOption(place);await f.locator('[name=amount]').fill(amount);await f.locator('button.primary').click();await t.ready();
}
async function exactMeal(t,id,query,amount){
 await openMeal(t);await t.p.locator('#simpleFoodSearch').fill(query);t.answers.push(amount);await t.p.locator('[data-kitchen-stock-id="'+id+'"]').click();await t.p.locator('#mealForm button[type=submit]').click();await t.ready();
}


async function finder(t){await t.p.evaluate(()=>document.querySelectorAll('main>.view').forEach(v=>v.classList.toggle('active-view',v.id==='finder')));await expect(t.p.locator('[data-inspiration-mode="frukost"]')).toBeVisible()}




const pk='malix-week-plan-v1';
async function week(t){await t.p.evaluate(()=>document.querySelectorAll('main>.view').forEach(v=>v.classList.toggle('active-view',v.id==='weekPlan')));await expect(t.p.locator('#smartWeekGrid')).toBeVisible()}
async function grant(t){assert.ok((await req('/rest/v1/user_plus_entitlements',{key:admin,method:'POST',body:{user_id:t.id}})).ok);await t.p.reload();await t.ready();await t.p.waitForFunction(()=>window.malixEntitlement?.status==='plus')}
async function textPlan(t,name){await week(t);await t.p.locator('[data-week-add]').first().click();await t.p.locator('[data-week-form] [name=name]').fill(name);await t.p.locator('[data-week-form] button[type=submit]').click();await t.ready()}
async function recipePlan(t,id,day){await week(t);await t.p.locator('[data-week-add]').nth(day).click();await t.p.locator('[data-week-form] [name=kind]').selectOption('recipe');await t.p.locator('[data-week-form] [name=recipeId]').selectOption(id);await t.p.locator('[data-week-form] button[type=submit]').click();await t.ready()}

async function history(t,date){
 const {p}=t;
 await p.locator('#homeButton').click();
 await p.locator('#home [data-calm-open="foodHub"]').click();
 await p.locator('#foodHub [data-calm-open="foodToday"]').click();
 await p.locator('#foodToday [data-food-history-open]').click();
 await expect(p.locator('#foodMomentReflection')).toBeVisible();
 await expect(p.locator('[data-food-history-disclosure]')).toHaveJSProperty('open',true);
 await p.locator('[data-history-date]').fill(date);
 await p.locator('[data-history-date]').dispatchEvent('change');
 await expect(p.locator('#foodMomentReflection')).toBeVisible();
 await expect(p.locator('[data-history-date]')).toHaveValue(date);
}
const form=t=>t.p.locator('[data-food-reflection-form]');
async function fill(t,field,value){await form(t).locator('[name='+field+']').fill(value)}
async function saveRef(t){await form(t).locator('button[type=submit]').click();await t.ready()}
async function untouched(t,before){for(const k of [kk,mk,ck,tk,oldk])assert.equal(await t.raw(k),before[k],k)}

const artifacts=process.env.MALIX_SCREENSHOTS||path.join(process.cwd(),'test-screenshots');
fs.mkdirSync(artifacts,{recursive:true});
async function openActualMeal(t,type='Lunch'){
 const {p}=t;
 await p.locator('#homeButton').click();
 await p.locator('#home [data-calm-open=foodHub]').click();
 await p.locator('#foodHub [data-calm-open=foodToday]').click();
 await p.locator('#foodToday [data-calm-open=foodLog]').click();
 await p.locator('[data-simple-meal="'+type+'"]').click();
 await expect(p.locator('#simpleFoodSearch')).toBeVisible();
}
const search=t=>t.p.locator('#simpleFoodSearch');
const selected=t=>t.p.locator('#simpleMealSelected');
const submit=t=>t.p.locator('#mealForm > button[type=submit]');
async function manual(t,text){await t.p.locator('[data-simple-action=other]').click();await expect(t.p.locator('#manualMealText')).toBeEditable();await t.p.locator('#manualMealText').fill(text)}
async function saved(t){await submit(t).click();await t.ready()}
async function sameStock(t,before){assert.equal(await t.raw(kk),before[kk]);assert.equal(await t.raw(ck),before[ck]);}
const groups={
 async freeNoStock(t){
  const {p}=t,before=await t.snapshot();await p.waitForFunction(()=>window.malixEntitlement?.status==='free');
  await openActualMeal(t);await search(t).fill('Syntetisk soppa');await expect(p.locator('[data-kitchen-stock-id]')).toHaveCount(0);assert.deepEqual(await p.evaluate(()=>window.malixGetKitchenStock()),[]);
  const blocked=await p.evaluate(()=>{const calls=[()=>window.malixAddKitchenItem('Syntetisk vara','Kyl','1 st'),()=>window.malixAddPlusShoppingItem('Syntetisk vara'),()=>window.malixAddRecipeMissingToPlusShopping({ingredients:['1 l vatten'],servings:1},1)];return calls.map(fn=>{try{fn();return false}catch{return true}})});assert.deepEqual(blocked,[true,true,true]);assert.deepEqual(await t.snapshot(),before);
  await manual(t,'Syntetisk fri måltid');const dialogs=t.dialogs.length;await saved(t);assert.equal(t.dialogs.length,dialogs);await sameStock(t,before);
  await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click();await p.locator('#foodHub [data-calm-open=recipeBank]').click();await p.locator('#recipeSearch').fill('stroganoff');await p.locator('#recipeBankResults [data-inspiration-recipe]').first().click();await expect(p.locator('[data-recipe-availability]')).toBeHidden();await expect(p.locator('[data-recipe-cooked-actions] button').filter({hasText:'Lägg saknade ingredienser'})).toBeHidden();
  await p.evaluate(()=>sessionStorage.setItem('malix-selected-meal-type','Lunch'));const start=t.dialogs.length;await p.locator('[data-recipe-cooked-actions] button.primary').click();await t.ready();assert.equal(t.dialogs.length,start);assert.equal(await t.raw(kk),before[kk]);assert.equal((await t.read(ck)).length,1);assert.equal((await t.read(mk)).length,JSON.parse(before[mk]).length+2);
  assert.equal((await t.flush())[kk],before[kk]);passed('3I FREE meal and recipe logging preserve previously saved PLUS stock, no stock suggestions, prompts, availability or API writes');
 },
 async fullFoodJourney(t){
  const {p}=t,shopKey='malix-shopping-list-v1',favoriteKey='malix-recipe-favorites-v1',name='Syntetisk grönsakssoppa för sluttest';
  await grant(t);await p.setViewportSize({width:390,height:844});await p.emulateMedia({reducedMotion:'reduce'});const before=await t.snapshot();
  const menu=async()=>{await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click()};
  const openStock=async()=>{await menu();await p.locator('#foodHub [data-calm-open=kitchenHub]').click();await p.locator('#kitchenHub [data-calm-open=smartKitchen]').click()};
  const k=p.locator('#smartKitchen'),bank=p.locator('#recipeBank'),plan=p.locator('#weekPlan'),detail=p.locator('#recipeDetail');
  await openStock();await k.locator('[data-plus-stock-form-toggle]').click();const sf=k.locator('#plusStockForm');await sf.locator('[name=item]').fill('Mjölk');await sf.locator('[name=kind]').selectOption('raw');await sf.locator('[name=place]').selectOption('Kyl');await sf.locator('[name=amount]').fill('500 ml');await sf.locator('button.primary').click();await t.ready();
  const stockAdded=await t.read(kk),milk=stockAdded.stock.find(x=>x.item.toLowerCase()==='mjölk');assert.ok(milk);assert.equal(milk.amount,'500 ml');assert.deepEqual(stockAdded.extra,{keep:true,version:17});assert.deepEqual(stockAdded.stock.filter(x=>x.id!==milk.id),JSON.parse(before[kk]).stock);
  await menu();await p.locator('#foodHub [data-calm-open=recipeBank]').click();await bank.locator('[data-user-new]').click();const rf=bank.locator('#userRecipeForm');await rf.locator('[name=name]').fill(name);await rf.locator('[name=ingredients]').fill('1 l mjölk');await rf.locator('[name=steps]').fill('Blanda ingredienserna.');await rf.locator('[name=servings]').fill('4');await rf.locator('button[type=submit]').click();await t.ready();
  const recipe=(await t.read(rk)).find(x=>x.name===name);assert.ok(recipe);await bank.locator('[data-user-open="'+recipe.id+'"]').press('Enter');await expect(detail).toContainText(name);
  await detail.getByRole('button',{name:'Spara som favorit',exact:true}).click();await t.ready();assert.ok((await t.read(favoriteKey)).some(x=>x.recipeId===recipe.id));assert.ok((await t.read(favoriteKey)).some(x=>x.recipeId==='stroganoff'));
  await menu();await p.locator('#foodHub [data-calm-open=weekPlan]').click();await plan.locator('[data-week-add]').first().click();const pf=plan.locator('[data-week-form]');await pf.locator('[name=kind]').selectOption('recipe');await pf.locator('[name=recipeId]').selectOption(recipe.id);await pf.locator('[name=servings]').fill('4');await pf.locator('button[type=submit]').click();await t.ready();const planned=await t.read(pk);assert.equal(planned.length,1);assert.equal(planned[0].recipeId,recipe.id);
  assert.deepEqual(await t.read(kk),stockAdded);await plan.locator('[data-week-calculate]').click();await expect(plan.locator('[data-week-preview]')).toContainText('500 ml');t.answers.push(true);await plan.locator('[data-week-transfer]').click();await t.ready();
  let s=await t.read(kk),needs=s.shopping.filter(x=>x.item.toLowerCase()==='mjölk');assert.equal(needs.length,1);assert.equal(needs[0].requestedAmount,'500 ml');const need=needs[0];assert.deepEqual(s.stock,stockAdded.stock);
  await plan.locator('[data-week-calculate]').click();t.answers.push(true);await plan.locator('[data-week-transfer]').click();await t.ready();assert.deepEqual(await t.read(kk),s);
  await p.screenshot({path:path.join(artifacts,'3i-plan-and-needs.png'),fullPage:true});
  await openStock();await k.locator('[data-kitchen-stock-panel] [data-kitchen-mode=shopping]').click();const buy=k.locator('[data-plus-shop-bought="'+need.id+'"]');t.answers.push('200 ml','Kyl');await buy.click();await t.ready();s=await t.read(kk);assert.equal(s.shopping.find(x=>x.id===need.id).requestedAmount,'300 ml');
  const half=await t.snapshot();await fault(t,kk);t.answers.push('300 ml','Kyl');await buy.click();assert.equal(await p.evaluate(()=>window.undoFault()),1);assert.deepEqual(await t.snapshot(),half);
  t.answers.push('300 ml','Kyl');await buy.click();await t.ready();s=await t.read(kk);assert.ok(!s.shopping.some(x=>x.id===need.id));const fullMilk=s.stock.find(x=>x.id===milk.id);assert.ok(fullMilk);assert.equal(await p.evaluate(amount=>window.malixParseStrictKitchenAmount(amount).base,fullMilk.amount),1000);
  assert.equal(await t.raw(shopKey),before[shopKey]);assert.equal(await t.raw(mk),before[mk]);assert.equal(await t.raw(ck),before[ck]);
  await menu();await p.locator('#foodHub [data-calm-open=weekPlan]').click();await plan.locator('[data-week-open="'+planned[0].id+'"]').click();await expect(detail.locator('[data-recipe-availability]')).toContainText('räcker');
  // Invoke the existing meal chooser; test quantities are synthetic storage fixtures.
  await p.evaluate(()=>sessionStorage.removeItem('malix-selected-meal-type'));t.answers.push('Lunch','2','Kyl',true);
  await detail.locator('[data-recipe-cooked-actions] button.primary').click();await t.ready();await expect(p.locator('#foodToday')).toBeVisible();
  const cooked=await t.read(ck),meals=await t.read(mk);s=await t.read(kk);assert.equal(cooked.length,1);assert.equal(cooked[0].recipeId,recipe.id);assert.equal(meals.length,JSON.parse(before[mk]).length+1);assert.equal(meals[0].operationId,cooked[0].operationId);assert.deepEqual(meals.slice(1),JSON.parse(before[mk]));assert.ok(!s.stock.some(x=>x.id===milk.id));
  const rest=s.stock.find(x=>x.cookedOperationId===cooked[0].operationId);assert.ok(rest);assert.equal(rest.kind,'leftover');assert.equal(rest.amount,'2 portion');assert.equal(rest.recipeId,recipe.id);
  // A stale duplicate activation from the just-completed recipe must not debit
  // stock again. Explicitly supply the same meal, then expect the duplicate guard.
  const cookedSnapshot=await t.snapshot();t.answers.push('Lunch');await p.evaluate(()=>document.querySelector('#recipeDetail [data-recipe-cooked-actions] button.primary').click());await t.ready();assert.deepEqual(await t.snapshot(),cookedSnapshot);
  await openStock();await k.locator('[data-kitchen-filter=ready]').press('Enter');await expect(k.locator('#plusStockList')).toContainText(name);await p.screenshot({path:path.join(artifacts,'3i-cooked-leftovers.png'),fullPage:true});
  await openActualMeal(t,'Middag');await search(t).fill(name);t.answers.push('1 portion');await p.locator('[data-kitchen-stock-id="'+rest.id+'"]').click();await saved(t);
  s=await t.read(kk);assert.equal(s.stock.find(x=>x.id===rest.id).amount,'1 portion');assert.equal((await t.read(ck)).length,1);assert.equal((await t.read(mk)).length,JSON.parse(before[mk]).length+2);
  assert.ok(!s.shopping.some(x=>x.item===name));assert.deepEqual(s.extra,{keep:true,version:17});assert.deepEqual(s.stock.filter(x=>x.id!==rest.id),JSON.parse(before[kk]).stock);
  const today=await p.evaluate(()=>window.malixLocalDateKey(new Date()));await history(t,today);await expect(p.locator('#calendarDayDetail')).toContainText(name);await fill(t,'liked','Syntetisk reflektion efter matstunden');await saveRef(t);await expect(form(t).locator('[name=liked]')).toHaveValue('Syntetisk reflektion efter matstunden');const dayState=await t.read(dk);assert.deepEqual(dayState[otherDay],JSON.parse(before[dk])[otherDay]);
  await p.screenshot({path:path.join(artifacts,'3i-history-and-reflection.png'),fullPage:true});assert.equal(await t.raw(tk),before[tk]);assert.equal(await t.raw(oldk),before[oldk]);assert.equal(await t.raw(shopKey),before[shopKey]);assert.deepEqual(await t.read(pk),planned);
  const final=await t.flush(),second=await context(),q=await second.newPage();try{await login(q,t.email);for(const [key,value] of Object.entries(final))assert.equal(await q.evaluate(key=>localStorage.getItem(key),key),value,key);
   await q.locator('#homeButton').click();await q.locator('#home [data-calm-open=foodHub]').click();await q.locator('#foodHub [data-calm-open=foodHelpHub]').click();await q.locator('[data-book=favorites]').click();await expect(q.locator('.book-results')).toContainText(name);await q.locator('#homeButton').click();await q.locator('#home [data-calm-open=foodHub]').click();await q.locator('#foodHub [data-calm-open=kitchenHub]').click();await q.locator('#kitchenHub [data-calm-open=smartKitchen]').click();await expect(q.locator('#plusStockList')).toContainText(name);
   await q.screenshot({path:path.join(artifacts,'3i-second-browser.png'),fullPage:true});
  }finally{await second.close()}
  passed('3I full PLUS journey: stock, own recipe/favorite, plan, idempotent need, partial purchase with failed write/retry, cooking, duplicate guard, leftovers, old history and reflection, second browser, preserved unknown fields');
 },
 async readableLongText(t){
  const {p}=t,before=await t.snapshot();await p.emulateMedia({reducedMotion:'reduce'});
  const menu=async()=>{await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click()};
  const verify=async(selector,tag)=>{
   const findings=await p.locator(selector).evaluateAll(nodes=>{
    const issues=[],oversize=[];
    for(const node of nodes){
     if(!node.getClientRects().length||node.closest('[hidden]'))continue;
     const box=node.getBoundingClientRect(),style=getComputedStyle(node),width=box.width-parseFloat(style.paddingLeft||0)-parseFloat(style.paddingRight||0)-parseFloat(style.borderLeftWidth||0)-parseFloat(style.borderRightWidth||0);
     if(width<=0)continue;
     const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
     for(let text;(text=walker.nextNode());){
      if(!text.parentElement?.getClientRects().length)continue;
      for(const match of text.data.matchAll(/\p{L}[\p{L}\p{M}]*/gu)){
       const range=document.createRange();range.setStart(text,match.index);range.setEnd(text,match.index+match[0].length);
       const rects=Array.from(range.getClientRects()).filter(x=>x.width>0&&x.height>0);
       if(rects.some(x=>x.left<box.left-1||x.right>box.right+1||x.left<0||x.right>innerWidth+1))issues.push({word:match[0],issue:'clipped'});
       if(rects.length>1){const total=rects.reduce((sum,x)=>sum+x.width,0);if(total<=width-2)issues.push({word:match[0],issue:'avoidable split',width,total});else oversize.push(match[0])}
      }
     }
    }
    return {issues,oversize:[...new Set(oversize)]};
   });
   assert.deepEqual(findings.issues,[],tag+' unnecessary word breaks/clipping');assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),tag+' page overflow');
   console.log('READABILITY '+tag+' unavoidable oversize words: '+JSON.stringify(findings.oversize));await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await p.screenshot({path:path.join(artifacts,'3i-'+tag+'.png'),fullPage:true});
  };
  for(const [tag,width] of [['200pct-640',640],['200pct-320',320]]){
   await p.setViewportSize({width,height:900});await p.evaluate(()=>document.documentElement.style.fontSize='200%');
   await menu();await p.locator('#foodHub [data-calm-open=foodHelpHub]').click();await p.locator('#foodHelpHub [data-book=dinner]').click();await verify('#foodHelpHub .book-page :is(h3,p),#foodHelpHub .book-results .recipe-card h3',tag+'-inspiration');
   await menu();await p.locator('#foodHub [data-calm-open=recipeBank]').click();await p.locator('#recipeSearch').fill('stroganoff');await expect(p.locator('#recipeBankResults [data-inspiration-recipe]').first()).toBeVisible();await verify('#recipeBankResults .recipe-card :is(h3,p)',tag+'-recipe-bank');
   await p.locator('#recipeBankResults [data-inspiration-recipe]').first().click();await verify('#recipeDetail :is(h2,h3,p,li)',tag+'-recipe-detail');
   await menu();await p.locator('#foodHub [data-calm-open=everyday]').click();const topicBack=p.locator('#everyday [data-knowledge-back]');if(await topicBack.isVisible())await topicBack.click();await p.locator('[data-knowledge-topic=vitamins]').click();const lesson=p.locator('#everyday .knowledge-page details').first();await lesson.locator('summary').click();await verify('#everyday .knowledge-page :is(h3,h4,p,li,summary)',tag+'-knowledge');
  }
  assert.deepEqual(await t.snapshot(),before);passed('3I long help texts and recipe names at 200% including 320px: no avoidable split or clipping, unavoidable oversized words reported, no writes');
 },
 async readableMenus(t){
  const {p}=t,before=await t.snapshot();await p.emulateMedia({reducedMotion:'reduce'});
  const wholeWords=async(selector,tag)=>{
   const broken=await p.locator(selector).evaluateAll(nodes=>{
    const issues=[];
    for(const node of nodes){
     if(!node.getClientRects().length||node.closest('[hidden]'))continue;
     const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
     for(let text; (text=walker.nextNode());){
      if(!text.parentElement?.getClientRects().length)continue;
      for(const match of text.data.matchAll(/\p{L}[\p{L}\p{M}]*/gu)){
       const range=document.createRange();range.setStart(text,match.index);range.setEnd(text,match.index+match[0].length);
       const rects=Array.from(range.getClientRects()).filter(r=>r.width>0&&r.height>0),box=node.getBoundingClientRect();
       if(rects.length>1||rects.some(r=>r.left<box.left-1||r.right>box.right+1))issues.push({word:match[0],label:node.textContent.trim(),rects:rects.length});
      }
     }
    }
    return issues;
   });
   assert.deepEqual(broken,[],tag+' words split or clipped');
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),tag+' page overflow');
  };
  const menu=async()=>{await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click()};
  for(const [tag,width,size] of [['desktop',1280,'100%'],['320',320,'100%'],['200pct',640,'200%'],['320-200pct',320,'200%']]){
   await p.setViewportSize({width,height:900});await p.evaluate(size=>document.documentElement.style.fontSize=size,size);
   await menu();await expect(p.locator('#foodHub .food-shortcuts button')).toHaveCount(4);await wholeWords('#foodHub .food-shortcuts button,#foodHub .food-entry-copy strong,#foodHub .food-entry-copy small',tag+' food menu');
   await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await p.screenshot({path:path.join(artifacts,tag+'-readable-foodHub.png'),fullPage:true});
   await p.locator('#foodHub [data-calm-open=foodToday]').press('Enter');await wholeWords('#foodToday .choice-card strong,#foodToday .choice-card small',tag+' meal overview');
   await p.locator('#foodToday [data-calm-open=foodLog]').press('Enter');await expect(p.locator('#simpleMealStep1 [data-simple-meal]')).toHaveCount(5);await wholeWords('#simpleMealStep1 [data-simple-meal]',tag+' meal types');
   await p.locator('[data-simple-meal=Lunch]').press('Enter');await expect(p.locator('#simpleExtraChoices button')).toHaveCount(3);await wholeWords('#simpleExtraChoices button',tag+' meal actions');
   await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await p.screenshot({path:path.join(artifacts,tag+'-readable-meal-menu.png'),fullPage:true});
  }
  assert.deepEqual(await t.snapshot(),before);passed('3H.5 readable whole-word labels, food and meal menus at desktop, 320px, 200% and combined 320px/200%, no writes');
 },
 async navigationIsolation(t){
  const {p}=t,k=p.locator('#smartKitchen'),free=p.locator('#freeShoppingList'),book=p.locator('#foodHelpHub'),detail=p.locator('#recipe');
  await grant(t);await p.setViewportSize({width:390,height:844});await p.emulateMedia({reducedMotion:'reduce'});const before=await t.snapshot();
  const menu=async()=>{await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click()};
  const stock=async()=>{await menu();await p.locator('#foodHub [data-calm-open=kitchenHub]').click();await p.locator('#kitchenHub [data-calm-open=smartKitchen]').click()};
  await stock();const filter=k.locator('[data-kitchen-filter=Kyl]'),toPlus=k.locator('[data-kitchen-stock-panel] [data-kitchen-mode=shopping]'),toStock=k.locator('[data-kitchen-shopping-panel] [data-kitchen-mode=stock]'),back=k.locator('[data-kitchen-back]');
  await filter.press('Enter');await expect(filter).toHaveAttribute('aria-pressed','true');await expect(k.locator('#plusStockList')).toContainText('Syntetisk soppa');
  const content=await k.locator('#plusStockList').innerText();
  await toPlus.press('Enter');await expect(k.locator('h2')).toHaveText('Automatisk PLUS-lista');await expect(back).toHaveText('← Mitt förråd');
  await back.press('Enter');await expect(k.locator('h2')).toHaveText('Mitt förråd');await expect(filter).toHaveAttribute('aria-pressed','true');await expect(toPlus).toBeFocused();assert.equal(await k.locator('#plusStockList').innerText(),content);
  await toPlus.press('Enter');await toStock.press('Enter');await expect(filter).toHaveAttribute('aria-pressed','true');await expect(toPlus).toBeFocused();await p.screenshot({path:path.join(artifacts,'mobile-3h5-stock-return.png'),fullPage:true});
  await menu();await p.locator('#foodHub [data-calm-open=freeShoppingList]').click();await free.locator('#freeShoppingInput').fill('SYNTHETIC-PRIVATE-DRAFT-A');await free.locator('[data-kitchen-mode=shopping]').press('Enter');await k.locator('[data-kitchen-back]').press('Enter');await expect(free.locator('#freeShoppingInput')).toHaveValue('SYNTHETIC-PRIVATE-DRAFT-A');
  // Keep the draft and navigation in DOM/memory while logging out. Use the actual
  // logout handler directly so the normal Home navigation cannot clear the route first.
  await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click();await p.locator('#foodHub [data-calm-open=foodHelpHub]').click();await book.locator('[data-book=dinner]').press('Enter');await book.locator('[data-finder-open]').first().press('Enter');await expect(detail.locator('.back')).toHaveText('← Inspiration');
  assert.equal(await free.locator('#freeShoppingInput').inputValue(),'SYNTHETIC-PRIVATE-DRAFT-A');assert.deepEqual(await t.snapshot(),before);await t.flush();
  assert.ok(await p.locator('[data-cloud-logout]').count());await p.evaluate(()=>document.querySelector('[data-cloud-logout]').click());
  await expect(p.locator('#malixAuthGate')).toBeVisible({timeout:30000});await p.waitForFunction(()=>localStorage.getItem('malixLocalOwnerV1')===null,{},{timeout:20000});
  const other='nav-isolation-'+randomUUID()+'@example.invalid',otherId=await create(other);await login(p,other);
  await menu();await p.locator('#foodHub [data-calm-open=freeShoppingList]').click();await expect(free.locator('#freeShoppingInput')).toHaveValue('');await expect(free).not.toContainText('Bevara');assert.ok(!(await p.evaluate(()=>JSON.stringify(Object.entries(localStorage)))).includes('SYNTHETIC-PRIVATE-DRAFT-A'));
  await menu();await p.locator('#foodHub [data-calm-open=recipeBank]').click();await expect(p.locator('#recipeSearch')).toHaveValue('');await p.locator('#recipeSearch').fill('stroganoff');await p.locator('#recipeBankResults [data-inspiration-recipe]').first().press('Enter');await expect(detail.locator('.back')).toHaveText('← Receptbanken');await detail.locator('.back').press('Enter');await expect(p.locator('#recipeBank')).toBeVisible();
  await grant({...t,id:otherId});await stock();await expect(k.locator('[data-kitchen-filter=all]')).toHaveAttribute('aria-pressed','true');await expect(k.locator('#plusStockList')).not.toContainText('Syntetisk soppa');
  const remote=(await row(t.id,t.access)).state;for(const [key,value] of Object.entries(before))assert.equal(remote[key],value);assert.ok(!JSON.stringify(remote).includes('SYNTHETIC-PRIVATE-DRAFT-A'));
  passed('3H.5 stock to PLUS and back both routes, filter/focus preserved, real logout and second account with no inherited draft, route or filter');
 },
 async navigationReturn(t){
  const {p}=t,bank=p.locator('#recipeBank'),book=p.locator('#foodHelpHub'),detail=p.locator('#recipe'),before=await t.snapshot();
  await p.setViewportSize({width:390,height:844});await p.emulateMedia({reducedMotion:'reduce'});
  const menu=async()=>{await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click()};
  await menu();await p.locator('#foodHub [data-calm-open=recipeBank]').click();await bank.locator('#recipeSearch').fill('stroganoff');
  const recipe=bank.locator('[data-inspiration-recipe]').first();await expect(recipe).toBeVisible();const recipeId=await recipe.getAttribute('data-inspiration-recipe'),cards=await bank.locator('#recipeBankResults').innerText();
  await recipe.press('Enter');await expect(detail).toBeVisible();await expect(detail.locator('h2')).toBeFocused();await expect(detail.locator('.back')).toHaveText('← Receptbanken');
  await detail.locator('.back').press('Enter');await expect(bank).toBeVisible();await expect(bank.locator('#recipeSearch')).toHaveValue('stroganoff');assert.equal(await bank.locator('#recipeBankResults').innerText(),cards);await expect(bank.locator('[data-inspiration-recipe="'+recipeId+'"]')).toBeFocused();
  await bank.locator('.back').press('Enter');await expect(p.locator('#foodHub')).toBeVisible();await expect(p.locator('#foodHub [data-calm-open=recipeBank]')).toBeFocused();
  await p.locator('#foodHub [data-calm-open=foodHelpHub]').click();await book.locator('[data-book=dinner]').press('Enter');const more=book.locator('[data-more]');if(await more.isVisible())await more.press('Enter');
  const results=book.locator('.book-results'),first=results.locator('[data-finder-open]').first();await expect(first).toBeVisible();const id=await first.getAttribute('data-finder-open'),old=await results.innerText();await first.press('Enter');
  await expect(detail.locator('.back')).toHaveText('← Inspiration');await detail.locator('.back').press('Enter');await expect(book.locator('.book-page')).toBeVisible();assert.equal(await results.innerText(),old);await expect(results.locator('[data-finder-open="'+id+'"]')).toBeFocused();
  await p.screenshot({path:path.join(artifacts,'mobile-3h5-inspiration-return.png'),fullPage:true});assert.deepEqual(await t.snapshot(),before);
  await grant(t);await menu();await p.locator('#foodHub [data-calm-open=kitchenHub]').click();await p.locator('#kitchenHub [data-calm-open=smartKitchen]').click();
  const k=p.locator('#smartKitchen'),filter=k.locator('[data-kitchen-filter="Kyl"]'),link=k.locator('[data-kitchen-inspiration=home]');await filter.press('Enter');await expect(filter).toHaveAttribute('aria-pressed','true');await link.press('Enter');await book.locator('[data-choose]').press('Enter');await expect(filter).toHaveAttribute('aria-pressed','true');await expect(link).toBeFocused();
  await menu();await p.locator('#foodHub [data-calm-open=freeShoppingList]').click();const free=p.locator('#freeShoppingList'),input=free.locator('#freeShoppingInput'),plus=free.locator('[data-kitchen-mode=shopping]');await input.fill('Syntetisk osparad vara');await plus.press('Enter');await k.locator('[data-kitchen-back]').press('Enter');await expect(plus).toBeFocused();await expect(input).toHaveValue('Syntetisk osparad vara');await p.evaluate(()=>document.dispatchEvent(new CustomEvent('malix-cloud-updated')));await expect(plus).toBeFocused();await expect(input).toHaveValue('Syntetisk osparad vara');
  assert.deepEqual(await t.snapshot(),before);passed('3H.5 recipe origin, filtered recipe bank, inspiration page, kitchen filter, back, unsaved list text and focus without writes');
 },
 async foodAccessibility(t){
  const {p}=t;await grant(t);const before=await t.snapshot();await p.emulateMedia({reducedMotion:'reduce'});
  await p.evaluate(()=>{window.foodMotion=[];const st=window.scrollTo,si=Element.prototype.scrollIntoView;window.scrollTo=function(opts,...a){if(opts&&typeof opts==='object')window.foodMotion.push(opts.behavior);return st.call(this,opts,...a)};Element.prototype.scrollIntoView=function(opts,...a){if(opts&&typeof opts==='object')window.foodMotion.push(opts.behavior);return si.call(this,opts,...a)}});
  const menu=async()=>{await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click()};
  const check=async(id,tag)=>{const view=p.locator('#'+id);await expect(view).toBeVisible();await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
   const metrics=await view.evaluate(el=>({page:document.documentElement.scrollWidth,width:innerWidth,header:getComputedStyle(document.querySelector('.app-header')).position,root:getComputedStyle(document.documentElement).fontSize,heading:!!el.querySelector('h2')}));
   assert.ok(metrics.page<=metrics.width+1,tag+' overflow '+JSON.stringify(metrics));assert.equal(metrics.header,'static');assert.equal(parseFloat(metrics.root),tag.startsWith('200pct')?32:16);assert.ok(metrics.heading);await p.screenshot({path:path.join(artifacts,tag+'-'+id+'.png'),fullPage:true});
  };
  for(const [tag,width,size] of [['desktop',1280,'100%'],['320',320,'100%'],['200pct',640,'200%']]){
   await p.setViewportSize({width,height:900});await p.evaluate(size=>document.documentElement.style.fontSize=size,size);
   await menu();await check('foodHub',tag);
   await p.locator('#foodHub [data-calm-open=foodToday]').press('Enter');await check('foodToday',tag);await expect(p.locator('#foodToday h2').first()).toBeFocused();
   await p.locator('#foodToday [data-calm-open=foodLog]').press('Enter');await p.locator('[data-simple-meal=Lunch]').press('Enter');await check('foodLog',tag);await history(t,'2024-01-01');await expect(p.getByRole('button',{name:'Föregående period i matkalendern',exact:true})).toBeVisible();await expect(p.locator('#calendarGrid [data-food-day]').first()).toHaveAccessibleName(/\d/);await check('foodLog',tag+'-history');
   await menu();await p.locator('#foodHub [data-calm-open=foodHelpHub]').press('Enter');await check('foodHelpHub',tag);
   await menu();await p.locator('#foodHub [data-calm-open=kitchenHub]').press('Enter');await check('kitchenHub',tag);await p.locator('#kitchenHub [data-calm-open=smartKitchen]').press('Enter');await check('smartKitchen',tag);
   await menu();await p.locator('#foodHub [data-calm-open=freeShoppingList]').press('Enter');await check('freeShoppingList',tag);await expect(p.getByRole('button',{name:'Ta bort Bevara',exact:true})).toBeVisible();await p.locator('#freeShoppingInput').fill('Syntetisk osparad text');await p.evaluate(()=>document.dispatchEvent(new CustomEvent('malix-cloud-updated')));await expect(p.locator('#freeShoppingInput')).toHaveValue('Syntetisk osparad text');await expect(p.locator('#freeShoppingInput')).toBeFocused();await p.locator('#freeShoppingInput').fill('');await p.locator('#freeShoppingList [data-kitchen-mode=shopping]').press('Enter');await check('smartKitchen',tag+'-shopping');
   await menu();await p.locator('#foodHub [data-calm-open=recipeBank]').press('Enter');await p.locator('#recipeSearch').fill('stroganoff');await check('recipeBank',tag);const button=p.locator('#recipeBankResults [data-inspiration-recipe]').first();await expect(button).toHaveAccessibleName(/Öppna recept:/);await button.press('Enter');await check('recipe',tag);
   await menu();await p.locator('#foodHub [data-calm-open=weekPlan]').press('Enter');await check('weekPlan',tag);
   await menu();await p.locator('#foodHub [data-calm-open=everyday]').press('Enter');await check('everyday',tag);await p.locator('#everyday [data-knowledge-topic=vitamins]').press('Enter');await expect(p.locator('#everyday .knowledge-page h3')).toBeFocused();
   const back=p.locator('#everyday [data-knowledge-back]');await back.press('Enter');await expect(p.locator('#everyday [data-knowledge-topic=vitamins]')).toBeFocused();
   await p.keyboard.press('Tab');const focus=await p.evaluate(()=>{const e=document.activeElement,s=getComputedStyle(e);return {visible:e.matches(':focus-visible'),outline:s.outlineStyle,width:s.outlineWidth}});assert.ok(focus.visible&&focus.outline!=='none'&&parseFloat(focus.width)>=2,JSON.stringify(focus));
  }
  // Home is outside the scoped food views; explicit reduced-motion scroll still applies.
  assert.ok((await p.evaluate(()=>window.foodMotion)).every(v=>v!=='smooth'));
  assert.deepEqual(await t.snapshot(),before);passed('3H.5 desktop, 320px and 200% root text, named controls, visible keyboard focus, non-overlapping header, preserved shopping input and reduced motion');
 },
 async waterRegression(t){
  const {p}=t,key='malix-water-v1',before=await t.snapshot(),date=new Date().toLocaleDateString('sv-SE'),initial=JSON.parse(before[key]);
  const open=async()=>{await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click();await p.locator('#foodHub [data-calm-open=foodToday]').click();const host=p.locator('#waterHost');await expect(host).toBeVisible();if(!await host.evaluate(el=>el.open))await host.locator('summary').press('Enter')};
  const expectWater=async n=>{await expect.poll(async()=>JSON.parse(await t.raw(key))[date]).toBe(n);const state=JSON.parse(await t.raw(key));assert.equal(state['2024-01-02'],350)};
  await p.setViewportSize({width:390,height:844});await open();await expect(p.locator('#waterSummary')).toContainText('200 ml');await p.locator('#quickWaterButton').press('Enter');await expectWater(400);
  const more=p.locator('#waterOpen');await more.press('Enter');await expect(more).toHaveAttribute('aria-expanded','true');await expect(p.locator('#waterPanel h3')).toBeFocused();
  await p.locator('#waterPanel [data-water="-200"]').press('Space');await expectWater(200);await p.locator('#waterPanel [data-water="250"]').press('Enter');await expectWater(450);
  const form=p.locator('#waterCustom'),input=form.locator('input'),status=form.locator('#waterCustomStatus');
  // Synthetic quantities exercise input validation, not intake recommendations.
  for(const valid of ['1','330','331']){await input.fill(valid);assert.equal(await input.evaluate(el=>el.validity.valid),true)}
  const unchanged=await t.snapshot();
  for(const invalid of ['','0','-1','1.5','9007199254740992']){
   await input.fill(invalid);await input.press('Enter');await expect(status).toContainText('Ange en positiv hel mängd');await expect(input).toHaveAttribute('aria-invalid','true');await expect(input).toBeFocused();assert.deepEqual(await t.snapshot(),unchanged);
  }
  await p.screenshot({path:path.join(artifacts,'mobile-water-invalid.png'),fullPage:true});
  await input.fill('330');await fault(t,key);await input.press('Enter');
  await expect(status).toContainText('kunde inte sparas');await expect(input).toHaveValue('330');await expect(input).toBeFocused();assert.equal(await p.evaluate(()=>window.undoFault()),1);assert.deepEqual(await t.snapshot(),unchanged);
  await p.screenshot({path:path.join(artifacts,'mobile-water-write-error.png'),fullPage:true});
  await input.press('Enter');await expectWater(780);await expect(input).toHaveValue('');await expect(status).toHaveText('Mängden är sparad.');
  await p.locator('#waterClose').press('Enter');await expect(more).toBeFocused();await expect(p.locator('#waterPanel')).toBeHidden();await expect(more).toHaveAttribute('aria-expanded','false');
  const after=await t.flush();for(const k of Object.keys(before))if(k!==key)assert.equal(after[k],before[k]);assert.deepEqual(JSON.parse(after[key]),{...initial,[date]:780});
  await p.reload();await t.ready();await open();await expect(p.locator('#waterSummary')).toContainText('780 ml');await more.press('Enter');await expect(p.locator('#waterPanel h3')).toBeFocused();
  await p.screenshot({path:path.join(artifacts,'mobile-water-keyboard.png'),fullPage:true});
  await logout(p);const other='water-switch-'+randomUUID()+'@example.invalid';await create(other);await login(p,other);await open();await expect(p.locator('#waterSummary')).toContainText('0 ml');assert.deepEqual(JSON.parse(await t.raw(key)||'{}'),{});assert.deepEqual(JSON.parse((await row(t.id,t.access)).state[key]),{...initial,[date]:780});
  passed('3H.4 optional water save, custom integer validation, invalid input, write failure with retry, correction, keyboard focus, sync, reload and account isolation');
 },
 async knowledgeEmpty(t){
  const {p}=t,view=p.locator('#everyday'),root=view.locator('#foodKnowledge');
  const keys=[mk,rk,ck,kk,'malix-water-v1','malix-shopping-list-v1'];
  const snap=async()=>Object.fromEntries(await Promise.all(keys.map(async k=>[k,await t.raw(k)])));
  const before=await snap();assert.deepEqual(JSON.parse(before[mk]||'[]'),[]);
  const read=async()=>{await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click();await p.locator('#foodHub [data-calm-open=everyday]').click();await expect(root.locator('[data-knowledge-topic]')).toHaveCount(6);
   const urls=[];for(const topic of ['vitamins','protein','fiber','carbs','fat','joy']){await root.locator('[data-knowledge-topic="'+topic+'"]').click();urls.push(...await root.locator('.knowledge-page a').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href'))));await root.locator('[data-knowledge-back]').click()}
   assert.equal(new Set(urls).size,10);assert.ok(urls.every(url=>url.startsWith('https://www.livsmedelsverket.se/livsmedel-och-innehall/naringsamne/')));
   await expect(view.getByText('Såsskolan',{exact:false}).first()).toBeVisible();await expect(view.getByText('Våga smaka dig fram',{exact:false}).first()).toBeAttached();
  };
  await read();assert.deepEqual(await snap(),before);await grant(t);const afterGrant=await snap();await read();assert.deepEqual(await snap(),afterGrant);assert.deepEqual(JSON.parse(afterGrant[mk]||'[]'),[]);
  await p.setViewportSize({width:390,height:844});await p.screenshot({path:path.join(artifacts,'mobile-knowledge-empty-account.png'),fullPage:true});
  passed('3H.4 brand-new account no meal history FREE and PLUS, ten topic links, original cooking texts, no writes');
 },
 async knowledgeLegacy(t){
  const {p}=t,detail=p.locator('#recipeDetail'),today=p.locator('#foodToday'),bank=p.locator('#recipeBank');
  const before=await t.snapshot(),baseMeal=JSON.parse(before[mk])[0],baseRecipe=JSON.parse(before[rk])[0],baseRef=baseMeal.items[0].nutritionRef;
  const noScores=async root=>{assert.doesNotMatch(await root.innerText(),/\bkcal\b|kalorier|växtslag känns igen|Inte tydligt ännu|Näring för vald dag|Detaljerad näringsöversikt|Näring per måltid|Otillräckliga data|Full beräkning|Delvis beräknat/i)};
  const menu=async()=>{await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click()};
  const shot=async(name)=>{await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await p.waitForTimeout(300);await p.screenshot({path:path.join(artifacts,name+'.png'),fullPage:true})};
  await p.setViewportSize({width:390,height:844});
  for(const plus of [false,true]){
   if(plus)await grant(t);
   await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=dailyOverview]').click();await expect(p.locator('#dailyOverview')).toBeVisible();await expect(p.locator('#homeMealStatus')).toContainText('Syntetisk dagens måltid');await noScores(p.locator('#dailyOverview'));await shot((plus?'plus':'free')+'-daily-overview');
   await menu();await p.locator('#foodHub [data-calm-open=foodToday]').click();await noScores(today);await expect(today.locator('#waterHost')).toBeVisible();await today.locator('#waterHost summary').click();await expect(today.locator('#waterSummary')).toContainText('200 ml');await today.locator('#waterHost summary').click();
   await history(t,'2024-01-01');await expect(p.locator('#calendarDayDetail')).toContainText(baseMeal.food);await noScores(p.locator('#foodLog'));await p.locator('#calendarDayDetail [data-history-edit]').click();
   const draft=await p.evaluate(()=>window.malixMealDraftGet(document.querySelector('#mealForm')));assert.deepEqual(draft[0].nutritionRef,baseRef);assert.equal(draft[0].nutritionGrams,14);
   if(plus){await expect(p.locator('#nutritionPlusDraft details')).toHaveJSProperty('open',false);await p.locator('#nutritionPlusDraft summary').click();await expect(p.locator('#nutritionPlusDraft')).toContainText('Rapsolja');await noScores(p.locator('#foodLog'))}
   else await expect(p.locator('#nutritionPlusDraft')).toBeHidden();
   await menu();await p.locator('#foodHub [data-calm-open=recipeBank]').click();await expect(bank).toBeVisible();await expect(bank.locator('[data-user-open="user-recipe-linked-test"]')).toBeVisible();assert.deepEqual(JSON.parse(await t.raw(rk))[0],baseRecipe);await noScores(bank);
   await p.evaluate(()=>window.openRecipe('stroganoff'));await expect(detail.locator('h2')).toBeVisible();await noScores(detail);await expect(detail.locator('[data-recipe-nutrition-v1]')).toHaveCount(0);await shot((plus?'plus':'free')+'-malix-recipe');
   await menu();await p.locator('#foodHub [data-calm-open=recipeBank]').click();await bank.locator('[data-user-open="user-recipe-linked-test"]').press('Enter');await expect(detail.locator('h2')).toHaveText(baseRecipe.name);await noScores(detail);
   if(plus){await expect(detail.locator('[data-recipe-nutrition-v1] details')).toHaveJSProperty('open',false);await detail.locator('[data-recipe-nutrition-v1] summary').click();await expect(detail.locator('[data-recipe-nutrition-v1]')).toContainText('Rapsolja');await noScores(detail)}else await expect(detail.locator('[data-recipe-nutrition-v1]')).toHaveCount(0);
   await shot((plus?'plus':'free')+'-own-recipe');assert.deepEqual(await t.snapshot(),before);
  }
  await t.flush();await logout(p);const other='knowledge-switch-'+randomUUID()+'@example.invalid';await create(other);await login(p,other);await menu();await p.locator('#foodHub [data-calm-open=recipeBank]').click();await expect(bank).not.toContainText(baseRecipe.name);await expect(p.locator('[data-recipe-nutrition-v1]')).toHaveCount(0);
  passed('3H.4 FREE/PLUS overview, today, history, linked old meal and recipes, water preserved, unchanged storage and account switch');
 },
 async knowledge(t){
  const {p}=t,view=p.locator('#everyday'),root=view.locator('#foodKnowledge');
  const menu=async()=>{await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click()};
  const open=async()=>{await menu();await p.locator('#foodHub [data-calm-open=everyday]').click();await expect(view).toBeVisible()};
  const shot=async(name)=>{await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await p.waitForTimeout(300);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+name);await p.screenshot({path:path.join(artifacts,name+'.png'),fullPage:true})};
  const before=await t.snapshot(),dialogs=t.dialogs.length;
  for(const [name,width,height] of [['desktop',1280,920],['mobile',390,844],['narrow',320,780]]){
   await p.setViewportSize({width,height});await open();await expect(root.locator('[data-knowledge-topic]')).toHaveCount(6);await shot(name+'-knowledge-cover');
   for(const topic of ['vitamins','protein','fiber','carbs','fat','joy']){
    const b=root.locator('[data-knowledge-topic="'+topic+'"]');await b.press('Enter');await expect(root.locator('.knowledge-page h3')).toBeFocused();
    await expect(root.locator('.knowledge-page')).toBeVisible();
    assert.ok(await root.locator('.knowledge-lessons article').count()>0);await expect(root.locator('.knowledge-page details').first()).toHaveJSProperty('open',false);
    await root.locator('.knowledge-page summary').first().press('Enter');await expect(root.locator('.knowledge-page details').first()).toHaveJSProperty('open',true);
    if(topic==='vitamins')await shot(name+'-knowledge-vitamin');
    await root.locator('[data-knowledge-back]').press('Enter');await expect(b).toBeFocused();
   }
  }
  assert.deepEqual(await t.snapshot(),before);assert.equal(t.dialogs.length,dialogs);
  passed('3H.4 general knowledge FREE without meal registration, all topics, optional details, keyboard and desktop/mobile/320px screenshots');
  const noScores=async root=>{assert.doesNotMatch(await root.innerText(),/\bkcal\b|kalorier|växtslag känns igen|Inte tydligt ännu|näringsbrist|Näring för vald dag|Detaljerad näringsöversikt/i)};
  await menu();await p.locator('#foodHub [data-calm-open=foodToday]').click();await noScores(p.locator('#foodToday'));await expect(p.locator('#foodToday [data-calm-open=everyday]')).toBeVisible();
  await grant(t);await menu();await p.locator('#foodHub [data-calm-open=foodToday]').click();await noScores(p.locator('#foodToday'));await openMeal(t);await noScores(p.locator('#foodLog'));await expect(p.locator('#nutritionPlusDraft details')).toHaveJSProperty('open',false);
  await menu();await p.locator('#foodHub [data-calm-open=everyday]').click();await expect(root.locator('[data-knowledge-topic]')).toHaveCount(6);
  assert.deepEqual(await t.snapshot(),before);await t.flush();
  passed('3H.4 neutral FREE/PLUS meal views, optional data links, knowledge independent of history and no storage changes');
 },
 async kitchenFollowup(t){
  const {p}=t,k=p.locator('#smartKitchen'),book=p.locator('#foodHelpHub'),results=book.locator('.book-results');
  await grant(t);
  const openKitchen=async()=>{await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click();await p.locator('#foodHub [data-calm-open=kitchenHub]').click();await p.locator('#kitchenHub [data-calm-open=smartKitchen]').click();await expect(k.locator('#plusStockList')).toBeVisible()};
  const shot=async(name)=>{await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await p.waitForTimeout(300);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+name);await p.screenshot({path:path.join(artifacts,name+'.png'),fullPage:true})};
  const link=k.locator('[data-kitchen-inspiration=home]');
  await p.setViewportSize({width:390,height:844});await openKitchen();
  const original=await t.snapshot(),dialogCount=t.dialogs.length;
  assert.equal(await k.locator('#plusCookFromHome').count(),0);
  await link.press('Enter');await expect(book.locator('.book-page')).toBeVisible();
  await expect(results.locator('article')).toHaveCount(1);await expect(results).toContainText('Syntetisk soppa');await expect(results.locator('[data-finder-open]')).toHaveCount(0);
  await expect(book.locator('[data-more]')).toBeHidden();await expect(book.locator('[data-choose]')).toHaveText('← Mitt förråd');
  await book.locator('[data-choose]').press('Enter');await expect(link).toBeFocused();
  assert.deepEqual(await t.snapshot(),original);assert.equal(t.dialogs.length,dialogCount);
  // Add only common spices; no recipes may appear. Then add meaningful stock.
  await add(t,'Salt','1 kg');await add(t,'Svartpeppar','1 kg');await openKitchen();
  const spices=await t.snapshot();await link.click();await expect(results.locator('article')).toHaveCount(1);await expect(results.locator('[data-finder-open]')).toHaveCount(0);
  await book.locator('[data-choose]').click();assert.deepEqual(await t.snapshot(),spices);
  await add(t,'Potatis','5 kg');await openKitchen();const withPotato=await t.snapshot();
  await link.click();await expect(results.locator('article').first()).toContainText('Syntetisk soppa');
  await expect(results.locator('.idea-stock').first()).toContainText(/potatis/i);
  assert.ok(await results.locator('article').count()<=3);await expect(results.locator('details').first()).toHaveJSProperty('open',false);
  const first=await results.innerText();await shot('mobile-kitchen-shared-inspiration');
  await expect(book.locator('[data-more]')).toBeVisible();await book.locator('[data-more]').click();
  assert.notEqual(await results.innerText(),first);assert.ok(await results.locator('article').count()<=3);
  await book.locator('[data-choose]').click();await expect(link).toBeFocused();
  await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click();await p.locator('#foodHub [data-calm-open=foodHelpHub]').click();await book.locator('[data-book=home]').click();
  assert.equal(await results.innerText(),first,'same stock page and same first results');
  assert.deepEqual(await t.snapshot(),withPotato);
  passed('3H.3 shared stock inspiration: water/spices excluded, leftovers first, same cards and paging, keyboard return and no writes');
  await openKitchen();const form=k.locator('#plusStockForm'),toggle=k.locator('[data-plus-stock-form-toggle]');
  for(const place of ['Skafferi','Frys']){
   await k.locator('[data-kitchen-filter="'+place+'"]').click();await toggle.click();
   for(let i=1;i<=3;i++){
    await expect(form).toBeVisible();await expect(form.locator('[name=place]')).toHaveValue(place);
    const name='Syntetisk '+place+' '+i;
    await form.locator('[name=item]').fill(name);await form.locator('[name=kind]').selectOption('raw');await form.locator('[name=amount]').fill('2 st');
    await form.locator('button.primary').click();await expect(form).toBeVisible();await expect(form.locator('[name=place]')).toHaveValue(place);await expect(form.locator('[name=item]')).toBeFocused();await expect(k.locator('#plusKitchenStatus')).toHaveText('Varan är sparad.');
    const rows=(await t.read(kk)).stock.filter(x=>x.item===name);assert.equal(rows.length,1);assert.equal(rows[0].place,place);assert.equal(rows[0].amount,'2 st');
   }
   await shot('mobile-three-entries-'+place.toLowerCase());await toggle.click();
  }
  // Also honor an explicitly overridden place, rather than silently reverting to the filter.
  await k.locator('[data-kitchen-filter=Skafferi]').click();await toggle.click();await form.locator('[name=place]').selectOption('Frys');await form.locator('[name=item]').fill('Syntetisk ändrad plats');await form.locator('[name=amount]').fill('1 st');await form.locator('button.primary').click();await expect(form.locator('[name=place]')).toHaveValue('Frys');
  assert.equal((await t.read(kk)).stock.find(x=>x.item==='Syntetisk ändrad plats').place,'Frys');await toggle.click();
  const final=await t.snapshot();assert.equal(final[mk],withPotato[mk]);assert.equal(final[ck],withPotato[ck]);assert.equal(final['malix-shopping-list-v1'],withPotato['malix-shopping-list-v1']);assert.deepEqual(JSON.parse(final[kk]).shopping,JSON.parse(withPotato[kk]).shopping);
  await t.flush();
  passed('3H.3 three consecutive entries each in pantry and freezer, explicit place retained, no duplicate or unrelated writes');
 },
 async kitchenAndShopping(t){
  const {p}=t,hub=p.locator('#kitchenHub'),k=p.locator('#smartKitchen'),free=p.locator('#freeShoppingList');
  const menu=async()=>{await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click()};
  const openKitchen=async()=>{await menu();await p.locator('#foodHub [data-calm-open=kitchenHub]').click();await expect(hub).toBeVisible();await hub.locator('[data-calm-open=smartKitchen]').click();await expect(k).toBeVisible()};
  const openFree=async()=>{await menu();await p.locator('#foodHub [data-calm-open=freeShoppingList]').click();await expect(free).toBeVisible()};
  const shot=async(name)=>{await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await p.waitForTimeout(300);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+name);await p.screenshot({path:path.join(artifacts,name+'.png'),fullPage:true})};
  const before=await t.snapshot();
  await openFree();await expect(free.getByRole('button',{name:/Automatisk PLUS-lista/})).toBeVisible();
  await free.locator('#freeShoppingInput').fill('Syntetisk manuell vara');await free.locator('#freeShoppingInput').press('Enter');
  const manual=free.locator('article').filter({hasText:'Syntetisk manuell vara'});
  await manual.getByRole('checkbox').check();await expect(manual.getByRole('checkbox')).toBeChecked();
  assert.equal(await t.raw(kk),before[kk]);await manual.getByRole('button',{name:'Ta bort'}).click();await expect(manual).toHaveCount(0);
  await free.getByRole('button',{name:/Automatisk PLUS-lista/}).click();await expect(k.locator('[data-kitchen-access]')).toBeVisible();await expect(k).not.toContainText('Syntetisk soppa');await expect(k.locator('#plusShoppingList')).toBeHidden();await k.locator('[data-kitchen-back]').click();await expect(free).toBeVisible();
  await openKitchen();await expect(k.locator('[data-kitchen-access]')).toBeVisible();await expect(k.locator('#plusStockList')).toBeHidden();assert.equal(await t.raw(kk),before[kk]);assert.equal(await t.raw(mk),before[mk]);
  passed('3H.3 FREE manual check/delete without inventory change; both PLUS entrances protected');
  await grant(t);
  const select=async key=>{await k.locator('[data-kitchen-filter="'+key+'"]').click();await expect(k.locator('[data-kitchen-filter="'+key+'"]')).toHaveAttribute('aria-pressed','true')};
  for(const [name,width,height] of [['desktop',1280,920],['mobile',390,844],['narrow',320,780]]){
   await p.setViewportSize({width,height});await openKitchen();await expect(k.locator('#plusStockList')).toBeVisible();await shot(name+'-kitchen-overview');
   await select('ready');await expect(k.locator('#plusStockList')).toContainText('Syntetisk soppa');await expect(k.locator('#plusStockList')).toContainText('Syntetisk färdig mat');await expect(k.locator('#plusStockList')).not.toContainText('Havregryn');await shot(name+'-ready-food');
   await select('Frys');await expect(k.locator('#plusStockList')).toContainText('Syntetisk färdig mat');await expect(k.locator('#plusStockList')).not.toContainText('Syntetisk soppa');
   await select('Skafferi');await expect(k.locator('#plusStockList')).toContainText('Havregryn');await expect(k.locator('#plusStockList')).not.toContainText('Vatten');
   await select('Kyl');await expect(k.locator('#plusStockList')).toContainText('Vatten');
   await openFree();await shot(name+'-manual-shopping');
   await free.getByRole('button',{name:/Automatisk PLUS-lista/}).press('Enter');await expect(k.locator('h2')).toBeFocused();await expect(k.locator('#plusShoppingList')).toContainText('Ris');await expect(k.locator('#plusStockList')).toBeHidden();await shot(name+'-plus-shopping');
   await k.locator('[data-kitchen-back]').click();await expect(free).toBeVisible();await expect(free.getByRole('button',{name:/Automatisk PLUS-lista/})).toBeFocused();
  }
  assert.equal(await t.raw(kk),before[kk]);assert.equal(await t.raw(mk),before[mk]);
  passed('3H.3 grouped stock, ready food filter, both shopping lists, keyboard and 320px screenshots without writes');
  await openKitchen();await select('Skafferi');
  const row=async()=> (await t.read(kk)).stock.find(x=>x.id==='oats-test');
  t.answers.push('500 g');await k.locator('[data-plus-stock-add=oats-test]').click();assert.match((await row()).amount,/1[,.]5\s*kg|1500\s*g/);assert.equal((await row()).extra,42);
  t.answers.push('Frys','hela mängden');await k.locator('[data-plus-stock-move=oats-test]').click();assert.equal((await row()).place,'Frys');await select('Frys');
  const prior=await t.raw(kk);t.answers.push('750 g',false);await k.locator('[data-plus-stock-correct=oats-test]').click();assert.equal(await t.raw(kk),prior);
  t.answers.push('750 g',true);await k.locator('[data-plus-stock-correct=oats-test]').click();assert.equal((await row()).amount,'750 g');assert.equal((await row()).extra,42);
  await select('Kyl');await k.locator('[data-plus-stock-form-toggle]').click();await expect(k.locator('#plusStockForm [name=place]')).toHaveValue('Kyl');
  await k.locator('#plusStockForm [name=item]').fill('Syntetisk ny råvara');await k.locator('#plusStockForm [name=kind]').selectOption('raw');await k.locator('#plusStockForm [name=amount]').fill('2 st');await k.locator('#plusStockForm button.primary').click();await expect(k.locator('#plusStockList')).toContainText('Syntetisk ny råvara');
  await t.ready();assert.deepEqual((await t.read(kk)).shopping,JSON.parse(before[kk]).shopping);assert.equal(await t.raw(mk),before[mk]);
  passed('3H.3 replenish, move, cancel and confirm correction, metadata preserved, add with selected place');
  await openFree();const freeBefore=await t.raw('malix-shopping-list-v1');
  await free.getByRole('button',{name:/Automatisk PLUS-lista/}).click();await expect(k.locator('#plusShoppingList')).toContainText('500 g');
  t.answers.push('250 g','Skafferi');await k.locator('[data-plus-shop-bought=auto-test]').click();const partial=await t.read(kk);assert.match(partial.shopping.find(x=>x.id==='auto-test').requestedAmount,/250\s*g/);assert.equal(partial.stock.filter(x=>x.item==='Ris').length,1);
  t.answers.push('250 g','Skafferi');await k.locator('[data-plus-shop-bought=auto-test]').click();const final=await t.read(kk);assert.ok(!final.shopping.some(x=>x.id==='auto-test'));assert.equal(final.stock.filter(x=>x.item==='Ris').length,1);assert.match(final.stock.find(x=>x.item==='Ris').amount,/500\s*g/);
  assert.equal(await t.raw('malix-shopping-list-v1'),freeBefore);assert.equal(await t.raw(mk),before[mk]);assert.equal(await t.raw(ck),before[ck]);
  await t.flush();await logout(p);const other='kitchen-'+randomUUID()+'@example.invalid';await create(other);await login(p,other);await openFree();await expect(free).not.toContainText('Syntetisk manuell vara');await free.getByRole('button',{name:/Automatisk PLUS-lista/}).click();await expect(k.locator('[data-kitchen-access]')).toBeVisible();await expect(k).not.toContainText('Ris');
  passed('3H.3 partial and full PLUS purchase updates stock once, manual list unchanged, synced state and account switch');
 },
 async inspiration(t){
  const {p}=t,hub=p.locator('#foodHelpHub');
  const open=async()=>{
   await p.locator('#homeButton').click();
   await p.locator('#home [data-calm-open=foodHub]').click();
   await p.locator('#foodHub [data-calm-open=foodHelpHub]').click();
   await expect(hub.locator('[data-book]')).toHaveCount(6);
  };
  const view=async name=>{
   await p.waitForTimeout(500);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+name);
   await p.screenshot({path:path.join(artifacts,name+'.png'),fullPage:true});
  };
  const select=async key=>{
   await hub.locator('[data-book='+key+']').press('Enter');
   await expect(hub.locator('.book-page')).toBeVisible();
  };
  const before=await t.snapshot();
  for(const [name,width,height] of [['desktop',1280,920],['mobile',390,844],['narrow',320,780]]){
   await p.setViewportSize({width,height});await open();await view(name+'-inspiration');
   assert.ok(await hub.locator('[data-book]').evaluateAll(el=>el.every(b=>b.offsetHeight>=44)));
   for(const key of ['frukost','dinner','easy','favorites','new','home']){
    await select(key);
    const results=hub.locator('.book-results');
    if(key==='home'){
     await expect(results).not.toContainText('Syntetisk soppa');
     await hub.locator('input').fill('potatis');await hub.locator('form button').click();
    }
    await expect(results.locator('article').first()).toBeVisible({timeout:4000});
    assert.ok(await results.locator('article').count()<=3);
    if(key==='favorites')await expect(results).toContainText(/stroganoff/i);
    if(key==='dinner'){
     const first=await results.innerText();await hub.locator('[data-more]').click();
     assert.notEqual(await results.innerText(),first);
    }
    if(key==='frukost'){
     const card=results.locator('.idea-card').first();
     await expect(card.locator('details')).toHaveJSProperty('open',false);
     await expect(card.getByRole('button',{name:/Öppna recept:/})).toBeVisible();
     await card.locator('summary').focus();await p.keyboard.press('Enter');
     await expect(card.locator('details')).toHaveJSProperty('open',true);
     await p.keyboard.press('Enter');await expect(card.locator('details')).toHaveJSProperty('open',false);
     await view(name+'-breakfast');
    }
    await hub.locator('[data-choose]').click();
    await expect(hub.locator('[data-book='+key+']')).toBeFocused();
   }
  }
  assert.deepEqual(await t.snapshot(),before);assert.equal(t.dialogs.length,0);
  passed('six inspiration entries, free ingredient search, keyboard, paging and unchanged data');
  await grant(t);await open();const plusBefore=await t.snapshot();
  await select('home');await expect(hub).toContainText('Syntetisk soppa');await view('mobile-stock');
  await expect(hub.locator('.book-results article')).toHaveCount(1); // only water + a leftover
  await hub.locator('[data-choose]').click();
  await hub.getByRole('button',{name:'Hjälp mig välja'}).click();
  const old=p.locator('#finder');
  await old.locator('[data-inspiration-mode=home]').click();
  await expect(old.locator('#suggestions article')).toHaveCount(1);
  await old.locator('[data-inspiration-mode=appreciated]').click();
  await expect(old.locator('#suggestions article')).toHaveCount(3);
  const first=await old.locator('#suggestions').innerText();
  await old.getByRole('button',{name:'Visa fler',exact:true}).click();
  assert.notEqual(await old.locator('#suggestions').innerText(),first);
  await expect(old.locator('#suggestions')).toBeFocused();
  await old.locator('[data-inspiration-mode=frukost]').click();
  await expect(old.locator('#suggestions article').first().locator('details')).toHaveJSProperty('open',false);
  await p.setViewportSize({width:320,height:780});
  await p.evaluate(()=>document.documentElement.style.fontSize='200%');
  await view('narrow-enlarged-finder');
  await old.locator('.back').click();
  // 3H.5 deliberately returns focus to the control that opened the previous view.
  await expect(hub.getByRole('button',{name:'Hjälp mig välja'})).toBeFocused();
  await view('narrow-enlarged-inspiration');
  await p.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
  assert.deepEqual(await t.snapshot(),plusBefore);
  await add(t,'Salt','1 kg');await add(t,'Svartpeppar','1 kg');
  await open();await select('home');await expect(hub.locator('.book-results article')).toHaveCount(1);
  await add(t,'Potatis','5 kg');
  const added=await t.snapshot();await open();await select('home');
  await expect(hub.locator('.book-results article').first()).toContainText('Syntetisk soppa');
  await expect(hub.locator('.idea-stock').first()).toContainText(/potatis/i);
  await expect(hub.locator('.idea-stock').first()).toContainText(/saknas|kontrolleras/i);
  await view('narrow-stock-improved');
  assert.deepEqual(await t.snapshot(),added);
  passed('compact cards, water and spice exclusion, ingredient summary, legacy paging, 320px and enlarged text');
  await logout(p);const other='book-'+randomUUID()+'@example.invalid';await create(other);await login(p,other);await open();
  await select('favorites');await expect(hub).not.toContainText(/stroganoff/i);
  await hub.locator('[data-choose]').click();await select('home');await expect(hub).not.toContainText('Syntetisk soppa');
  passed('PLUS stock read-only and no personal suggestions after switch');
 },

 async reuseAndSearch(t){
  await grant(t);const before=await t.snapshot(),{p}=t;
  await openActualMeal(t);
  await expect(p.getByRole('button',{name:/^Tidigare · Syntetisk historisk måltid/}).first()).toBeVisible();
  await search(t).fill('Syntetisk historisk måltid 17');
  await p.getByRole('button',{name:'Tidigare · Syntetisk historisk måltid 17',exact:true}).click();
  await expect(selected(t)).toContainText('Syntetisk historisk måltid 17');
  await search(t).fill('stroganoff');
  await p.getByRole('button',{name:/^Favorit · .*stroganoff/i}).first().click();
  await expect(selected(t)).toContainText(/stroganoff/i);
  await search(t).fill('Syntetisk soppa');await expect(p.locator('[data-kitchen-stock-id=rest-test]')).toBeVisible();
  const dialogStart=t.dialogs.length;
  await saved(t);assert.equal(t.dialogs.length,dialogStart,'reuse-only save must not ask about stock');await sameStock(t,before);
  const meals=await t.read(mk);assert.equal(meals.length,41);assert.equal(meals[0].items.length,2);assert.ok(meals[0].items.every(i=>i.source==='reused-meal-text'));assert.deepEqual(meals.slice(1),JSON.parse(before[mk]));passed('meal-specific suggestions, search, favorite and history reuse without stock changes or prompts');
 },
 async manualAndAmount(t){
  const {p}=t;await openActualMeal(t,'Frukost');await search(t).fill('ägg');await p.locator('[data-search-food="Ägg"]').click();await expect(p.locator('#foodQuantityDialog')).toBeVisible();await p.locator('#foodQuantityAmount').fill('1');await p.locator('#foodQuantityForm button[type=submit]').click();
  await p.locator('[data-change-amount]').click();await expect(p.locator('#foodQuantityAmount')).toHaveValue('1');await p.locator('#foodQuantityAmount').fill('2');await p.locator('#foodQuantityForm button[type=submit]').click();await expect(selected(t)).toContainText(/Ägg \(2 /);
  await manual(t,'Syntetisk egen text utan separat Klar');await saved(t);const meals=await t.read(mk);assert.ok(meals[0].food.includes('Syntetisk egen text utan separat Klar'));assert.ok(meals[0].items.some(x=>x.kind==='manual'&&x.text==='Syntetisk egen text utan separat Klar'));assert.ok(meals[0].items.some(x=>x.originalFood==='Ägg'&&String(x.amount)==='2'));assert.equal(meals[0].items.length,2);passed('visible quantity change and pending manual text committed by a single save owner');
 },
 async locksFaultAndAccount(t){
  const {p}=t;await history(t,lockedDay);await expect(p.locator('[data-simple-meal=Lunch]')).toBeDisabled();assert.equal(await p.locator('[data-food-reflection-form]').count(),0);
  await history(t,day);await p.locator('[data-simple-meal=Lunch]').click();await manual(t,'Syntetisk text vid skrivfel');const before=await t.snapshot();await fault(t,mk);await submit(t).click();assert.equal(await p.evaluate(()=>window.undoFault()),1);assert.equal(await t.raw(mk),before[mk]);await sameStock(t,before);await expect(p.locator('#manualMealText')).toHaveValue('Syntetisk text vid skrivfel');await saved(t);assert.equal((await t.read(mk))[0].food,'Syntetisk text vid skrivfel');
  await openActualMeal(t);await manual(t,'Syntetisk osparad kontotext');await logout(p);const other='other-'+randomUUID()+'@example.invalid';await create(other);await login(p,other);await openActualMeal(t);await expect(selected(t)).not.toContainText('Syntetisk osparad kontotext');await expect(p.locator('#manualMealText')).toHaveValue('');await expect(p.locator('#simpleFoodResults')).not.toContainText('Syntetisk historisk måltid');passed('locked day, write failure with retry, and account isolation');
 },
 async screenshotsAndAccessibility(t){
  const {p}=t;
  for(const [name,width,height] of [['desktop',1280,900],['mobile',390,844]]){
   await p.setViewportSize({width,height});await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click();await expect(p.locator('#foodHub .food-entry')).toHaveCount(4);await p.screenshot({path:path.join(artifacts,name+'-food-menu.png'),fullPage:true});
   const noOverflow=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);assert.ok(await noOverflow(),'menu overflow '+name);
   await p.locator('#foodHub .food-entry').first().focus();await p.keyboard.press('Enter');await expect(p.locator('#foodToday')).toBeVisible();await p.locator('#foodToday [data-calm-open=foodLog]').click();await p.locator('[data-simple-meal=Lunch]').click();await expect(search(t)).toBeVisible();assert.ok(await noOverflow(),'meal overflow '+name);
   const buttons=await p.locator('[data-simple-meal]').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().height));assert.ok(buttons.every(x=>x>=44));await p.screenshot({path:path.join(artifacts,name+'-meal-editor.png'),fullPage:true});
   await search(t).focus();await p.keyboard.press('Tab');assert.ok(await p.evaluate(()=>!!document.activeElement&&document.activeElement!==document.body));
  }
  passed('actual desktop/mobile menu and meal screenshots, keyboard activation, touch sizes and no page overflow');
 },
 async historyCorrection(t){
  const {p}=t,before=await t.snapshot();await history(t,'2024-01-01');await expect(p.locator('#calendarDayDetail')).toContainText('Syntetisk historisk måltid 0');
  await p.locator('[data-history-mode=month]').click();await expect(p.locator('#calendarGrid [data-food-day]')).toHaveCount(31);await p.locator('#calendarNext').click();await expect(p.locator('#calendarGrid [data-food-day]')).toHaveCount(29);await p.locator('[data-history-mode=week]').click();await expect(p.locator('#calendarGrid [data-food-day]')).toHaveCount(7);
  await p.locator('#foodLog summary').filter({hasText:/^Tidigare uppskattade måltider$/}).click();await p.locator('[data-liked-next]').click();await p.locator('[data-liked-next]').click();await expect(p.locator('[data-liked]')).toContainText('Syntetisk historisk måltid 0');
  await history(t,'2024-01-01');await p.locator('#calendarDayDetail [data-history-edit]').click();await expect(p.locator('#simpleMealSelected')).toContainText('Syntetisk historisk måltid 0');await expect(p.locator('#manualMealText')).toBeVisible();await expect(p.locator('#manualMealText')).toBeEditable();await expect(p.locator('#manualMealText')).toHaveValue('Syntetisk historisk måltid 0');await p.locator('#manualMealText').fill('Rättad äldre måltid');await p.locator('#saveManualMeal').click();await expect(p.locator('#simpleMealSelected')).toContainText('Rättad äldre måltid');await expect(p.locator('#mealForm button[type=submit]')).toHaveText('Spara ändringar i lunch');await p.locator('#mealForm button[type=submit]').click();await t.ready();const after=await t.read(mk);assert.equal(after.length,40);assert.equal(after[0].food,'Rättad äldre måltid');assert.equal(after[0].date,JSON.parse(before[mk])[0].date);assert.equal(after[0].extra,0);assert.deepEqual(after.slice(1),JSON.parse(before[mk]).slice(1));
  await history(t,'2024-01-01');t.answers.push(true);await p.locator('#calendarDayDetail [data-history-delete]').click();await t.ready();assert.deepEqual(await t.read(mk),JSON.parse(before[mk]).slice(1));assert.equal(await t.raw(kk),before[kk]);assert.equal(await t.raw(ck),before[ck]);assert.equal(await t.raw(oldk),before[oldk]);passed('old history reachable across weeks months and appreciated pages; exact dated edit and delete do not affect stock');
 }
};
async function run(){
 await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch();
 const failures=[];
 for(const [name,fn] of Object.entries(groups)){let t;try{t=await setup(name);await fn(t)}catch(e){failures.push(name);console.error('FAIL '+name,e)}finally{if(t)await t.c.close()}}
 if(failures.length)throw Error('Failed groups: '+failures.join(', '));
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close()});
