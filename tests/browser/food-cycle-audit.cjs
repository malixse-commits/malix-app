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
 const ids=[await create(emails[0]),await create(emails[1])],access=[await token(emails[0]),await token(emails[1])];
 const key='malix-smart-kitchen-v1',mk='malix-meals',shop='malix-shopping-list-v1';
 const fixture={stock:[{id:'raw-milk',item:'Mjölk',place:'Kyl',amount:'1 l'},{id:'rest-soup',item:'Syntetisk sopprest',place:'Kyl',amount:'2 portion',kind:'leftover'}],shopping:[],unknown:{keep:true}};
 const history=Array.from({length:520},(_,i)=>({id:'old-'+i,meal:'Lunch',food:'Syntetisk historik '+i,date:'2026-10-01T10:00:00Z'}));
 const initial={[key]:JSON.stringify(fixture),[mk]:JSON.stringify(history),[shop]:'[]'};
 for(let i=0;i<2;i++)assert.ok((await req('/rest/v1/user_app_state',{token:access[i],method:'POST',body:{user_id:ids[i],state:initial}})).ok);
 browser=await chromium.launch();
 const a=await context(),b=await context(),p=await a.newPage(),q=await b.newPage();
 const findings=[];
 const record=(name,expected,observed)=>{findings.push({name,expected,observed,match:JSON.stringify(expected)===JSON.stringify(observed)});console.log('AUDIT '+JSON.stringify(findings.at(-1)))};
 const state=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
 assert.ok((await req('/rest/v1/user_plus_entitlements',{key:admin,method:'POST',body:{user_id:ids[0]}})).ok);
 await login(p,emails[0]);await p.waitForFunction(()=>window.malixEntitlement?.status==='plus');
 // Accept only scripted synthetic UI prompts; never guess unspecified amounts.
 let answers=[];p.on('dialog',async d=>{const answer=answers.shift();if(d.type()==='prompt'){if(answer==null)await d.dismiss();else await d.accept(answer)}else if(d.type()==='confirm'){if(answer===true)await d.accept();else await d.dismiss()}else await d.accept()});
 await p.evaluate(()=>{window.malixRenderSmartKitchen();document.querySelectorAll('main>.view').forEach(v=>v.classList.toggle('active-view',v.id==='smartKitchen'))});
 await p.locator('[data-plus-stock-form-toggle]').click();
 await p.locator('#plusStockForm [name=item]').fill('Mjölk');
 await p.locator('#plusStockForm [name=place]').selectOption('Kyl');
 await p.locator('#plusStockForm [name=amount]').fill('500 ml');
 await p.locator('#plusStockForm button[type=submit],#plusStockForm button.primary').click();
 record('inventory UI compatible addition','1500 ml base',await p.evaluate(()=>window.malixParseStrictKitchenAmount(window.malixGetKitchenStock().find(x=>x.id==='raw-milk').amount).base+' ml base'));
 record('unknown top-level field retained',true,!!(await state()).unknown);
 await p.locator('#smartKitchen [data-kitchen-stock-panel] [data-kitchen-mode=shopping]').click();await p.locator('#plusShoppingForm [name=item]').fill('Mjölk');await p.locator('#plusShoppingForm button.primary').click();
 const purchase=p.locator('#plusShoppingList [data-plus-shop-bought]').first();answers=['500 ml','Kyl'];await purchase.click();await eventually(async()=>!(await state()).shopping.length,'purchase moved from list');
 record('PLUS purchase adds compatible stock',2000,await p.evaluate(()=>window.malixParseStrictKitchenAmount(window.malixGetKitchenStock().find(x=>x.id==='raw-milk').amount).base));
 await p.evaluate(()=>window.malixShoppingList.add(['Syntetisk inköpsvara'],'egen'));await p.evaluate(()=>window.malixShoppingList.open());
 await p.locator('[data-free-shop-check]').first().check();
 record('manual free list is separate from inventory',false,(await state()).stock.some(x=>x.item==='Syntetisk inköpsvara'));
 await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click();await p.locator('#foodHub [data-calm-open=foodToday]').click();await p.locator('#foodToday [data-calm-open=foodLog]').click();
 await p.locator('[data-simple-meal=Lunch]').click();await p.locator('#simpleFoodSearch').fill('Syntetisk sopprest');
 answers=['1 portion'];await p.locator('[data-kitchen-stock-id=rest-soup]').click();
 await p.locator('#mealForm button[type=submit]').click();
 await eventually(async()=>JSON.parse(await p.evaluate(k=>localStorage.getItem(k),mk))[0].food.includes('Syntetisk sopprest'),'meal saved');
 record('selected leftover decreases after actual meal submit','1 portion',(await state()).stock.find(x=>x.id==='rest-soup')?.amount||null);
 record('old meal history preserved',521,JSON.parse(await p.evaluate(k=>localStorage.getItem(k),mk)).length);
 await p.locator('[data-simple-meal=Lunch]').click();await p.locator('#simpleFoodSearch').fill('Syntetisk sopprest');
 answers=['1 portion'];await p.locator('[data-kitchen-stock-id=rest-soup]').click();await p.locator('#mealForm button[type=submit]').click();
 await eventually(async()=>!(await state()).stock.some(x=>x.id==='rest-soup'),'leftover exhausted');
 record('exhausted leftover absent from shopping',false,(await state()).shopping.some(x=>x.item==='Syntetisk sopprest'));
 await p.evaluate(()=>{try{window.malixAddKitchenItem('Mjölk','Kyl','2 paket')}catch(e){if(!/mängd|enhet/i.test(e.message))throw e}});
 record('incompatible purchase preserves prior quantity',true,(await state()).stock.some(x=>x.id==='raw-milk'&&/2\s*l|2000\s*ml/.test(x.amount)));
 const current=await p.evaluate(k=>localStorage.getItem(k),key);
 await eventually(async()=> (await row(ids[0],access[0])).state[key]===current,'audit changes synced');
 await login(q,emails[0]);record('second browser reads same kitchen',current,await q.evaluate(k=>localStorage.getItem(k),key));
 const other=await row(ids[1],access[1]);record('account B untouched',initial[key],other.state[key]);
 console.log('AUDIT COMPLETE '+JSON.stringify({cases:findings.length,matched:findings.filter(x=>x.match).length,observedDeviations:findings.filter(x=>!x.match).length}));
 assert.ok(findings.length>=9);assert.equal(findings.filter(x=>!x.match).length,0,'all current audited requirements must match');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close()});
