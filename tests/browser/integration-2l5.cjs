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
 // Keep the original weekly 'wait' assertion meaningful on every run.
 // December 10 became due on December 17; it is not a permanent recent date.
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const prior=n=>new Date(Date.parse(today+'T12:00:00Z')-n*86400000).toISOString().slice(0,10);
 const d=prior(1),task='Kök::Plocka undan';
 console.log('2L5 weekly fixture '+JSON.stringify({today,completed:d,elapsedCalendarDays:1}));
 const fixture={rooms:{Kök:{tasks:['Plocka undan','Torka bord'],priority:['Plocka undan']}},schedule:{0:'Kök',1:'Kök',2:'Kök',3:'Kök',4:'Kök',5:'Kök',6:'Kök'},done:{[d]:{[task]:true}},taskSettings:{[JSON.stringify(['Kök','Plocka undan'])]:{interval:{kind:'weekly'}}},activityLog:{[d]:[{text:'Ta bort denna testpost'},{text:'Behåll denna testpost',unknown:8}]},reflections:{[d]:{note:'Tidigare reflektion',unknown:7}},unknown:{keep:true}};
 for(let i=1;i<=20;i++)fixture.done[prior(30+i)]={[task]:true};
 for(let i=0;i<2;i++)assert.ok((await req('/rest/v1/user_app_state',{token:access[i],method:'POST',body:{user_id:ids[i],state:{[cleaning]:JSON.stringify(fixture)}}})).ok);
 browser=await chromium.launch();
 const a=await context({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}),b=await context(),p=await a.newPage(),q=await b.newPage();
 const ready=p=>p.waitForFunction(()=>window.malixAccountDataReady?.(true)===true,{},{timeout:20000});
 const read=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),cleaning);
 const remote=async(i=0)=>JSON.parse((await row(ids[i],access[i])).state[cleaning]);
 async function open(p){
  await ready(p);await p.evaluate(()=>window.malixOpenCleaning('cleaningStructure'));
  const details=p.locator('#cleaningStructure details').filter({hasText:'Min städhistorik'}).first();
  if(!await details.evaluate(e=>e.open))await details.locator('summary').first().click();
  await p.locator('#cleanHistory [data-history-correct]').first().waitFor({state:'visible'});
 }
 const btn=p=>p.locator('#cleanHistory [data-history-date="'+d+'"] [data-history-correct="'+task+'"]');
 await login(p,emails[0]);
 assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('script[src],link[rel=stylesheet]')].map(e=>e.getAttribute('src')||e.getAttribute('href')).filter(s=>/^(styles.css|cleaning-square.js|cleaning-reflection-history-edit.js)/.test(s))),["styles.css?v=20261215-3i-b",'cleaning-square.js?v=20261211-2l5','cleaning-reflection-history-edit.js?v=20261211-2l5']);
 assert.equal(await p.evaluate(()=>typeof window.malixCleaningData.sourceOf),'function');
 await open(p);
 await p.locator('#cleaningStructure > details').first().evaluate(e=>e.open=true);
 await expect(p.locator('[data-schedule-day="1"]')).toHaveValue('Kök');
 await p.locator('#cleaningStructure > details').nth(1).evaluate(e=>e.open=true);
 const kitchenInterval=p.locator('#cleaningStructure [data-interval-choice][data-interval-room="K%C3%B6k"][data-interval-task="Plocka%20undan"]');
 await expect(kitchenInterval).toHaveCount(1);
 await kitchenInterval.locator('xpath=ancestor::details[contains(@class,"recipe-card")][1]').evaluate(e=>e.open=true);
 await expect(kitchenInterval).toBeVisible();
 await expect(kitchenInterval).toHaveValue('weekly');
 passed('actual full app startup, versioned assets, room structure and weekly schedule');
 const more=p.locator('[data-history-page="room:Kök"] [data-history-more]');
 await more.focus();await p.keyboard.press('Enter');
 assert.equal(await p.locator('[data-history-page="room:Kök"] [data-history-date]').count(),21);
 assert.ok(await p.evaluate(()=>document.activeElement.hasAttribute('data-history-date')));
 await btn(p).click();await ready(p);
 assert.equal((await read(p)).done[d][task],false);
 const outer=p.locator('[data-clean-other-history]');if(!await outer.evaluate(e=>e.open))await outer.locator('summary').first().click();
 await p.locator('[data-clean-unmarked-history] summary').click();await btn(p).click();await ready(p);
 assert.equal((await read(p)).done[d][task],true);
 passed('full history pagination and keyboard focus, correction and restoration with exact snapshot API');
 if(!await outer.evaluate(e=>e.open))await outer.locator('summary').first().click();
 const legacyEntry=p.locator('#cleanHistory [data-clean-legacy-history] [data-history-date="'+d+'"] [data-legacy-entry]').filter({hasText:'Ta bort denna testpost'});
 await expect(legacyEntry).toHaveCount(1);
 await legacyEntry.locator('[data-legacy-remove]').click();await legacyEntry.locator('[data-legacy-confirm]').click();await ready(p);
 assert.deepEqual((await read(p)).activityLog[d],[fixture.activityLog[d][1]]);
 if(!await outer.evaluate(e=>e.open))await outer.locator('summary').first().click();
 await p.locator('#cleanHistory [data-clean-history-edit="'+d+'"][data-clean-history-kind="legacy"]').click();
 const form=p.locator('#cleanHistory [data-clean-history-edit-form="'+d+'"]');
 await form.locator('[name=note]').fill('Ändrad syntetisk reflektion');
 await form.locator('button[type=submit]').click();await ready(p);
 const expected=structuredClone(fixture);expected.activityLog[d].splice(0,1);expected.reflections[d].note='Ändrad syntetisk reflektion';
 assert.deepEqual(await read(p),expected);
 await eventually(async()=>JSON.stringify(await remote())===JSON.stringify(expected),'all combined edits synced');
 passed('single legacy deletion and real reflection editor preserve other records and unknown fields');
 await login(q,emails[0]);assert.deepEqual(await read(q),expected);
 await q.evaluate(date=>{const el=document.querySelector('#reflectionPickDay');el.value=date;el.dispatchEvent(new Event('change',{bubbles:true}))},d);
 assert.match(await q.locator('#reflectionDay').textContent(),/1 saker markerade som gjorda/);
 assert.match(await q.locator('#weekSummaryBody [data-week-day="'+d+'"]').locator('..').textContent(),/🧹 1 ·/);
 await openCleaning(q);
 const check=checked(q,encodeURIComponent(task));
 assert.equal(await check.evaluate(e=>e.closest('[data-clean-group]').dataset.cleanGroup),'wait');
 await open(p);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'whole app mobile horizontal overflow');
 await logout(p);await login(p,emails[1]);assert.deepEqual(await read(p),fixture);assert.deepEqual(await remote(1),fixture);
 assert.deepEqual(await remote(0),expected);
 assert.deepEqual(errors,[]);
 passed('second browser sync, live day/week and interval, mobile viewport, isolated account B, no page errors');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close()});
