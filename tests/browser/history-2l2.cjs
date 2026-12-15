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
 const id=await create(emails[0]),access=await token(emails[0]);
 const d1='2026-11-01',d2='2026-12-10',task='Kök::Plocka undan',alias='malix-task@old-1';
 const fixture={rooms:{Kök:{tasks:['Plocka undan'],priority:[]}},schedule:{0:'Kök',1:'Kök',2:'Kök',3:'Kök',4:'Kök',5:'Kök',6:'Kök'},done:{[d1]:{[task]:true},[d2]:{[task]:true,[alias]:true,'unknown-id':true,'Dagens egna::a':true}},dailyTasks:{[d2]:[{id:'a',text:'Egen uppgift'}]},taskAliases:{[alias]:{room:'Borttaget rum',task:'Gammal uppgift',extra:42}},taskSettings:{[JSON.stringify(['Kök','Plocka undan'])]:{interval:{kind:'weekly'}}},activityLog:{[d1]:[{text:'Äldre text',unknown:8}]},reflections:{[d1]:{note:'Reflektion',unknown:7}},unknown:{keep:true}};
 assert.ok((await req('/rest/v1/user_app_state',{token:access,method:'POST',body:{user_id:id,state:{[cleaning]:JSON.stringify(fixture)}}})).ok);
 browser=await chromium.launch();
 const a=await context(),b=await context(),p=await a.newPage(),q=await b.newPage();
 await login(p,emails[0]);await login(q,emails[0]);
 async function open(p){
  await p.waitForFunction(()=>window.malixAccountDataReady?.(true)===true);
  await p.evaluate(()=>window.malixOpenCleaning('cleaningStructure'));
  const history=p.locator('#cleaningStructure details').filter({hasText:'Min städhistorik'}).first();if(!await history.evaluate(e=>e.open))await history.locator('summary').first().click();
  await p.locator('#cleanHistory [data-history-correct]').first().waitFor({state:'visible'});
 }
 const btn=(p,date,key)=>p.locator('[data-history-date="'+date+'"] [data-history-correct="'+key+'"]');
 const read=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),cleaning);
 const remote=async()=>JSON.parse((await row(id,access)).state[cleaning]);
 async function waitRemote(key,value){await eventually(async()=>(await remote()).done[d2][key]===value,'remote correction')}
 await open(p); const before=await read(p);
 assert.equal(await btn(p,d2,'unknown-id').count(),0);
 await btn(p,d2,task).click();
 const expected=structuredClone(before);expected.done[d2][task]=false;
 assert.deepEqual(await read(p),expected);await waitRemote(task,false);
 passed('exact correction persisted through real API and real local Supabase');
 await settings(q);await q.locator('[data-cloud-pull]').click();
 await eventually(async()=>(await read(q)).done[d2][task]===false,'second device sees correction');
 await open(q);const outerQ=q.locator('[data-clean-other-history]');if(!await outerQ.evaluate(e=>e.open))await outerQ.locator('summary').first().click();const unmarkedQ=q.locator('[data-clean-unmarked-history]');if(!await unmarkedQ.evaluate(e=>e.open))await unmarkedQ.locator('summary').first().click();await btn(q,d2,task).click();await waitRemote(task,true);
 assert.deepEqual(await remote(),before);
 passed('restore on second device, full original state preserved');
 await settings(p);await p.locator('[data-cloud-pull]').click();
 await eventually(async()=>(await read(p)).done[d2][task]===true,'first device sees restoration');
 await open(p);
 const outer=p.locator('[data-clean-other-history]');if(!await outer.evaluate(e=>e.open))await outer.locator('summary').first().click();
 await btn(p,d2,alias).click();await waitRemote(alias,false);
 assert.equal((await remote()).taskAliases[alias].extra,42);
 const unmarked=p.locator('[data-clean-unmarked-history]');if(await unmarked.count()&&!await unmarked.evaluate(e=>e.open))await unmarked.locator('summary').first().click();await btn(p,d2,alias).click();await waitRemote(alias,true);
 passed('historical alias retains exact identity and metadata');
 await p.waitForFunction(()=>window.malixAccountDataReady?.(true)===true);
 await p.evaluate(k=>{const old=Storage.prototype.setItem;window.restoreTestStorage=()=>{Storage.prototype.setItem=old};Storage.prototype.setItem=function(key,value){if(key===k)throw new DOMException('synthetic quota','QuotaExceededError');return old.call(this,key,value)}},cleaning);
 const snapshot=await read(p);await btn(p,d2,task).click();assert.deepEqual(await read(p),snapshot);
 await p.evaluate(()=>window.restoreTestStorage());passed('storage failure leaves data unchanged');
 await p.evaluate(k=>{const state=JSON.parse(localStorage.getItem(k));state.unknown.concurrent=true;localStorage.setItem(k,JSON.stringify(state))},cleaning);
 await btn(p,d2,task).click();assert.equal((await read(p)).done[d2][task],true);assert.equal((await read(p)).unknown.concurrent,true);
 passed('stale correction rejected after concurrent storage change');
 console.log('PASS 2L.2 focused integration');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close()});
