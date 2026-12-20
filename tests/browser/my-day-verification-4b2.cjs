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


const TIME='malix-my-time-v1',LOCK='malix-time-day-locks-v1',DAY='malix-my-day-v1',date='2026-10-03';
const event={id:'legacy-event',type:'event',title:'Äldre <text> & "citat"',date,start:'09:00',end:'10:00',color:'red',extra:{keep:7}};
const old={id:'legacy-ref',type:'reflection',localDate:date,text:'Tidigare anteckning',unknown:true};
const future={type:'future-record',extra:{keep:[1,2]}};
const initial=[event,old,future];
const priorDay={good:'Tidigare',diary:'Äldre dagbok',foodReflection:{note:'Matstund'},extra:{keep:9}};
const initialDays={[date]:priorDay,'2026-10-02':{good:'Annat datum',extra:4}};
const fixture={[TIME]:JSON.stringify(initial),[LOCK]:'{}',[DAY]:JSON.stringify(initialDays)};
let serial=0;
const raw=(p,k)=>p.evaluate(k=>localStorage.getItem(k),k);
const read=async(p,k)=>JSON.parse(await raw(p,k));
const ready=p=>p.waitForFunction(()=>window.malixAccountDataReady?.(true)===true,{},{timeout:20000});
async function open(p,id){
 await p.locator('#homeButton').click();
 await p.locator('#home [data-calm-open=dayHub]').click();
 await p.locator('#dayHub [data-calm-open='+id+']').click();
 await expect(p.locator('#'+id)).toBeVisible();
 const pick=p.locator(id==='myTime'?'#myTime #pickDay':'#reflectionPickDay');
 await pick.fill(date);await pick.dispatchEvent('change');
 await ready(p);
}
const time=p=>p.locator('#myTime');
async function fill(p,title,color='green',start='11:00',end='12:00'){
 await time(p).locator('#title').fill(title);await time(p).locator('#start').fill(start);await time(p).locator('#end').fill(end);await time(p).locator('[data-col='+color+']').click();
}
async function settings(p){
 await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=settingsHub]').click();
 await expect(p.locator('[data-cloud-push]')).toBeVisible();
}
async function flush(t,p=t.p,keys=[TIME,DAY,LOCK]){
 const expected=Object.fromEntries(await Promise.all(keys.map(async k=>[k,await raw(p,k)])));
 await eventually(async()=>{const r=(await row(t.id,t.access))?.state;return keys.every(k=>r?.[k]===expected[k])},'cloud contains exact local bytes');
 return expected;
}
async function setup(seed=fixture){
 const email='test-4b2-'+tag+'-'+(++serial)+'@example.invalid',id=await create(email),access=await token(email);
 assert.ok((await req('/rest/v1/user_app_state',{token:access,method:'POST',body:{user_id:id,state:seed}})).ok);
 const c=await context(),p=await c.newPage();p.on('dialog',d=>d.dismiss());await login(p,email);
 assert.equal(await raw(p,TIME),seed[TIME]);assert.equal(await raw(p,DAY),seed[DAY]);return {email,id,access,c,p};
}
async function fault(p,key,action){
 await p.evaluate(k=>{const orig=Storage.prototype.setItem;window.__faultHits=0;window.__undoFault=()=>{Storage.prototype.setItem=orig;return window.__faultHits};Storage.prototype.setItem=function(name,value){if(this===localStorage&&name===k){window.__faultHits++;throw new DOMException('synthetic quota','QuotaExceededError')}return orig.call(this,name,value)}},key);
 try{await action()}finally{assert.ok(await p.evaluate(()=>window.__undoFault())>0,'must reach real storage write')}
}
const groups={
 async normal(t){
  const {p}=t;await open(p,'myTime');await fill(p,'Ny <fyrkant> & "citat"');
  await time(p).locator('#save').click();
  let a=await read(p,TIME);assert.equal(a.length,4);assert.deepEqual(a.slice(0,3),initial);const added=a[3];assert.equal(added.title,'Ny <fyrkant> & "citat"');assert.equal(added.color,'green');assert.equal(added.date,date);
  await expect(time(p).locator('#dayList')).toContainText(added.title);
  await ready(p);await time(p).locator('[data-ed="legacy-event"]').click();await time(p).locator('#title').fill('Ändrad <text> & "citat"');await time(p).locator('#save').click();
  a=await read(p,TIME);assert.deepEqual(a,[{...event,title:'Ändrad <text> & "citat"'},old,future,added]);
  await ready(p);await time(p).locator('[data-del="'+added.id+'"]').click();a=await read(p,TIME);assert.deepEqual(a,[{...event,title:'Ändrad <text> & "citat"'},old,future]);
  passed('4B2 normal create/edit/delete; exact legacy rows, unknown fields and text retained');
  await open(p,'reflectionOverview');await p.locator('#dayGood').fill('Reflektion <text> & "citat"');await p.locator('#dayNeed').fill('Behov utan krav');await p.locator('#saveMyDay').click();
  const day=await read(p,DAY);assert.equal(day[date].good,'Reflektion <text> & "citat"');assert.equal(day[date].need,'Behov utan krav');assert.equal(day[date].diary,priorDay.diary);assert.deepEqual(day[date].foodReflection,priorDay.foodReflection);assert.deepEqual(day[date].extra,priorDay.extra);assert.deepEqual(day['2026-10-02'],initialDays['2026-10-02']);
  const saved=await flush(t);await p.reload();await ready(p);await open(p,'reflectionOverview');await expect(p.locator('#dayGood')).toHaveValue(day[date].good);assert.equal(await raw(p,DAY),saved[DAY]);assert.equal(await raw(p,TIME),saved[TIME]);
  passed('4B2 day save, server sync, reload and exact historical/food fields');
  const c2=await context();try{const q=await c2.newPage();await login(q,t.email);await open(q,'myTime');assert.equal(await raw(q,TIME),saved[TIME]);assert.equal(await raw(q,DAY),saved[DAY]);await open(q,'reflectionOverview');await expect(q.locator('#dayGood')).toHaveValue(day[date].good)}finally{await c2.close()}
  passed('4B2 independent browser same account reads exact persisted time and reflection');
 },
 async faults(t){
  const {p}=t;await open(p,'myTime');await fill(p,'Behåll utkast <&>');
  await fault(p,TIME,()=>time(p).locator('#save').click());assert.equal(await raw(p,TIME),fixture[TIME]);await expect(time(p).locator('#title')).toHaveValue('Behåll utkast <&>');await expect(time(p).locator('#status')).not.toContainText('Sparat');
  await ready(p);await time(p).locator('#save').click();let a=await read(p,TIME);assert.equal(a.length,4);assert.equal(a[3].title,'Behåll utkast <&>');assert.deepEqual(a.slice(0,3),initial);
  passed('4B2 time quota fault reached; exact bytes and draft retained; retry succeeds once');
  await open(p,'reflectionOverview');await p.locator('#dayGood').fill('Utkast <&>');
  await fault(p,DAY,()=>p.locator('#saveMyDay').click());assert.equal(await raw(p,DAY),fixture[DAY]);await expect(p.locator('#dayGood')).toHaveValue('Utkast <&>');await expect(p.locator('#myDayStatus')).not.toContainText('✓');
  await ready(p);await p.locator('#saveMyDay').click();assert.equal((await read(p,DAY))[date].good,'Utkast <&>');
  passed('4B2 reflection quota fault reached; exact bytes and draft retained; retry succeeds');
  await flush(t);const remoteBefore=(await row(t.id,t.access)).state;
  await open(p,'myTime');await fill(p,'Offline tidsuppgift');let aborted=0;const offline=r=>{aborted++;return r.abort()};
  await t.c.route(api.origin+'/**',offline);await time(p).locator('#save').click();const offlineRaw=await raw(p,TIME);assert.equal(JSON.parse(offlineRaw).at(-1).title,'Offline tidsuppgift');
  await eventually(()=>aborted>0,'actual network interruption reached');assert.equal((await row(t.id,t.access)).state[TIME],remoteBefore[TIME]);assert.equal(await raw(p,TIME),offlineRaw);
  await t.c.unroute(api.origin+'/**',offline);await settings(p);await p.locator('[data-cloud-push]').click();await flush(t);
  passed('4B2 actual interrupted sync retains local data; reconnect publishes exact version');
 },
 async account(t){
  const {p}=t;const other=await setup();
  try{
   await open(p,'myTime');await fill(p,'OSPARAD TID ENDAST A');
   await open(p,'reflectionOverview');await p.locator('#dayGood').fill('OSPARAD DAG ENDAST A');
   await p.evaluate(()=>document.dispatchEvent(new CustomEvent('malix-cloud-updated')));await expect(p.locator('#dayGood')).toHaveValue('OSPARAD DAG ENDAST A');
   await settings(p);await ready(p);await p.locator('[data-cloud-logout]').click();await expect(p.locator('#malixAuthGate')).toBeVisible({timeout:30000});await p.waitForFunction(()=>localStorage.getItem('malixLocalOwnerV1')===null,{},{timeout:20000});
   await login(p,other.email);await open(p,'myTime');await expect(time(p).locator('#title')).toHaveValue('');await open(p,'reflectionOverview');await expect(p.locator('#dayGood')).toHaveValue(priorDay.good);
   assert.equal(await raw(p,TIME),fixture[TIME]);assert.equal(await raw(p,DAY),fixture[DAY]);
   const a=(await row(t.id,t.access)).state,b=(await row(other.id,other.access)).state;
   for(const k of Object.keys(fixture)){assert.equal(a[k],fixture[k]);assert.equal(b[k],fixture[k])}
   passed('4B2 real logout/login with two unsaved drafts; neither account inherits or saves other draft');
  }finally{await other.c.close()}
 },
 async legacyDevices(t){
  const {p}=t;const c2=await context(),q=await c2.newPage();q.on('dialog',d=>d.dismiss());
  try{
   await login(q,t.email);await open(p,'myTime');await open(q,'myTime');await fill(p,'A med äldre data');await fill(q,'B med äldre data');
   await c2.route(api.origin+'/**',r=>r.abort());await time(q).locator('#save').click();const b=await raw(q,TIME);assert.equal(JSON.parse(b).at(-1).title,'B med äldre data');assert.deepEqual(JSON.parse(b).slice(0,3),initial);
   await time(p).locator('#save').click();const a=await raw(p,TIME);assert.equal(JSON.parse(a).at(-1).title,'A med äldre data');assert.deepEqual(JSON.parse(a).slice(0,3),initial);await flush(t);
   await c2.unroute(api.origin+'/**');await settings(q);await q.locator('[data-cloud-push]').click();await eventually(async()=>/Synkningen är pausad|skiljer sig från molnet/i.test(await q.locator('[data-cloud-status]').first().textContent()||''),'legacy concurrent data conflict');
   assert.equal((await row(t.id,t.access)).state[TIME],a);assert.equal(await raw(q,TIME),b);
   passed('4B2 independent device writes with legacy rows pause conservatively and preserve both versions');
  }finally{await c2.close()}
 },
 async devices(t){
  const {p}=t;const c2=await context(),q=await c2.newPage();q.on('dialog',d=>d.dismiss());
  try{
   await login(q,t.email);await open(p,'myTime');await open(q,'myTime');await fill(p,'A tidsändring');await fill(q,'B tidsändring','blue','13:00','14:00');
   await c2.route(api.origin+'/**',r=>r.abort());await time(q).locator('#save').click();const b=await read(q,TIME);assert.equal(b.at(-1).title,'B tidsändring');
   await time(p).locator('#save').click();const a=await read(p,TIME);assert.equal(a.at(-1).title,'A tidsändring');await flush(t);
   await c2.unroute(api.origin+'/**');await settings(q);await q.locator('[data-cloud-push]').click();
   await eventually(async()=>{const r=JSON.parse((await row(t.id,t.access)).state[TIME]);return r.some(x=>x.title==='A tidsändring')&&r.some(x=>x.title==='B tidsändring')},'independent event IDs merged');
   const merged=JSON.parse((await row(t.id,t.access)).state[TIME]);assert.equal(merged.length,3);assert.deepEqual(merged.find(y=>y.id===event.id),event);
   passed('4B2 offline concurrent independent events with unique identities merge without discarding metadata');
   // Both devices start from the merged version, then edit the same identity.
   await settings(p);await p.locator('[data-cloud-pull]').click();await eventually(async()=>JSON.parse(await raw(p,TIME)).length===3,'A receives merged time');await ready(p);await ready(q);
   await open(p,'myTime');await open(q,'myTime');
   await time(p).locator('[data-ed="legacy-event"]').click();await time(q).locator('[data-ed="legacy-event"]').click();await time(p).locator('#title').fill('A ändrar samma');await time(q).locator('#title').fill('B ändrar samma');
   await c2.route(api.origin+'/**',r=>r.abort());await time(q).locator('#save').click();const b2=await raw(q,TIME);assert.equal(JSON.parse(b2).find(x=>x.id===event.id).title,'B ändrar samma');
   await time(p).locator('#save').click();const a2=await raw(p,TIME);assert.equal(JSON.parse(a2).find(x=>x.id===event.id).title,'A ändrar samma');await flush(t);
   await c2.unroute(api.origin+'/**');await settings(q);await q.locator('[data-cloud-push]').click();
   await eventually(async()=>/Synkningen är pausad|skiljer sig från molnet/i.test(await q.locator('[data-cloud-status]').first().textContent()||''),'same-record conflict visible');
   assert.equal((await row(t.id,t.access)).state[TIME],a2);assert.equal(await raw(q,TIME),b2);
   passed('4B2 same event concurrent edit: explicit conflict, both versions preserved');
  }finally{await c2.close()}
 },
 async tabs(t){
  const {p,c}=t;const q=await c.newPage();
  try{
   await q.goto(origin);await ready(q);
   // Account readiness can precede the delayed init() of my-time-mobile.js.
   for(const [label,page] of [['A',p],['B',q]]){
    const mounted=await page.locator('#myTime').count();
    console.log('G4B7-08 before navigation',label,'mounted',mounted);
    await expect(page.locator('#myTime')).toBeAttached();
    await open(page,'myTime');
    console.log('G4B7-08 visible',label);
   }
   await fill(p,'Flik A');await fill(q,'Flik B');
   // No artificial data change between form opening and actual clicks.
   await Promise.all([time(p).locator('#save').click(),time(q).locator('#save').click()]);
   const rows=await read(p,TIME);assert.deepEqual(rows.slice(0,3),initial);
   const titles=rows.slice(3).map(x=>x.title),statuses=await Promise.all([p,q].map(x=>time(x).locator('#status').textContent()));
   assert.ok(titles.length===1||titles.length===2);assert.equal(new Set(titles).size,titles.length);
   for(const [i,title] of ['Flik A','Flik B'].entries()){if(!titles.includes(title)){assert.ok(!/^Sparat/.test(statuses[i]),'lost successful write in tab '+i);await expect(time(i?q:p).locator('#title')).toHaveValue(title)}}
   passed('4B2 two same-origin tabs actual simultaneous clicks: preserved writes or rejected draft');
  }finally{await q.close()}
 },
 async boundary(t){
  // Deterministic scheduling seam, not a second real browser: force a newer
  // write immediately at the actual Storage.setItem call, after all version checks.
  const {p}=t;await open(p,'myTime');await fill(p,'Ursprunglig skrivning');
  const result=await p.evaluate(({TIME,initial})=>{
   const newer=JSON.stringify([...initial,{id:'intervening',type:'event',date:'2026-10-03',title:'Mellanliggande skrivning',start:'15:00',end:'16:00',color:'green'}]);
   const orig=Storage.prototype.setItem;let hit=0;
   try{Storage.prototype.setItem=function(k,v){if(this===localStorage&&k===TIME&&!hit){hit++;orig.call(this,k,newer)}return orig.call(this,k,v)};document.querySelector('#myTime #save').click();const actual=localStorage.getItem(TIME);return {hit,actual,newer,status:document.querySelector('#myTime #status').textContent,draft:document.querySelector('#myTime #title').value}}
   finally{Storage.prototype.setItem=orig}
  },{TIME,initial});
  assert.equal(result.hit,1,'boundary must be reached');
  const survived=JSON.parse(result.actual).some(x=>x.id==='intervening');
  console.log('BOUNDARY TIME '+JSON.stringify({survived,status:result.status,draft:result.draft}));
  assert.ok(survived,'Intervening write lost after version check; storage setter scheduling seam, not proof of actual two-tab incident');
  passed('4B2 time check/write boundary preserves intervening data');
 },
 async reflectionBoundary(t){
  const {p}=t;await open(p,'reflectionOverview');await p.locator('#dayGood').fill('Min egen ändring');
  const result=await p.evaluate(({DAY,date})=>{
   const fresh=JSON.parse(localStorage.getItem(DAY));fresh['2026-10-02']={...fresh['2026-10-02'],extra:'Mellanliggande skrivning'};const newer=JSON.stringify(fresh);
   const orig=Storage.prototype.setItem;let hit=0;
   try{Storage.prototype.setItem=function(k,v){if(this===localStorage&&k===DAY&&!hit){hit++;orig.call(this,k,newer)}return orig.call(this,k,v)};document.querySelector('#saveMyDay').click();return {hit,survived:JSON.parse(localStorage.getItem(DAY))['2026-10-02'].extra==='Mellanliggande skrivning',status:document.querySelector('#myDayStatus').textContent}}
   finally{Storage.prototype.setItem=orig}
  },{DAY,date});assert.equal(result.hit,1);console.log('BOUNDARY REFLECTION '+JSON.stringify(result));assert.ok(result.survived,'Intervening reflection write lost after version check in deterministic scheduling seam');
  passed('4B2 reflection check/write boundary preserves intervening date');
 }
};
async function run(){
 await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch();
 const failures=[];
 for(const [name,fn] of Object.entries(groups)){let t;try{t=await setup(name==='devices'?{...fixture,[TIME]:JSON.stringify([event])}:fixture);await fn(t);console.log('GROUP PASS '+name)}catch(e){failures.push(name);console.error('GROUP FAIL '+name,e)}finally{if(t)await t.c.close()}}
 console.log('4B2 GROUPS '+(Object.keys(groups).length-failures.length)+'/'+Object.keys(groups).length+' '+JSON.stringify(failures));
 if(failures.length)throw Error('Failed groups: '+failures.join(', '));
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close()});
