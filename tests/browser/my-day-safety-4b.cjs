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

const TIME='malix-my-time-v1', LOCK='malix-time-day-locks-v1', DAY='malix-my-day-v1', date='2026-10-03';
const baseline=process.argv.includes('--baseline');
const findings=[];
function finding(name,unsafe){findings.push({name,unsafe});console.log((unsafe?'REPRODUCED ':'PROTECTED ')+name)}
async function run(){
 await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));origin='http://127.0.0.1:'+server.address().port;
 const ids=[await create(emails[0]),await create(emails[1])],access=[await token(emails[0]),await token(emails[1])];
 const event={id:'legacy-event',type:'event',title:'Syntetisk <text> & "citat"',date,start:'09:00',end:'10:00',color:'red',extra:{keep:7}};
 const old={id:'legacy-ref',type:'reflection',localDate:date,text:'Tidigare anteckning',unknown:true};
 const initial=JSON.stringify([event,old]), emptyLocks='{}', initialDay=JSON.stringify({[date]:{good:'Tidigare',foodReflection:{note:'Matstund'},extra:9}});
 for(let i=0;i<2;i++)assert.ok((await req('/rest/v1/user_app_state',{token:access[i],method:'POST',body:{user_id:ids[i],state:{[TIME]:initial,[LOCK]:emptyLocks,[DAY]:initialDay}}})).ok);
 browser=await chromium.launch();
 const c=await context(),p=await c.newPage();p.on('dialog',d=>d.dismiss());
 await login(p,emails[0]);
 await p.locator('#home [data-calm-open=dayHub]').click();await p.locator('#dayHub [data-calm-open=myTime]').click();await expect(p.locator('#myTime')).toBeVisible();
 const out=await p.evaluate(({TIME,LOCK,DAY,date,initial,emptyLocks,initialDay})=>{
  const root=document.querySelector('#myTime'),q=s=>root.querySelector(s), get=k=>localStorage.getItem(k);
  const put=(k,v)=>localStorage.setItem(k,v);
  const pick=d=>{q('#pickDay').value=d;q('#pickDay').dispatchEvent(new Event('change',{bubbles:true}))};
  const setup=()=>{put(TIME,initial);put(LOCK,emptyLocks);pick(date);q('#cancel').click()};
  const fill=(title='Ny fyrkant')=>{q('#title').value=title;q('#title').dispatchEvent(new Event('input',{bubbles:true}));q('#start').value='11:00';q('#start').dispatchEvent(new Event('input',{bubbles:true}));q('#end').value='12:00';q('#end').dispatchEvent(new Event('input',{bubbles:true}));q('[data-col=red]').click()};
  const a={};
  setup();a.textChanged=!q('#dayList').textContent.includes('Syntetisk <text> & "citat"');
  setup();fill();put(TIME,'{invalid');q('#save').click();a.corruptOverwritten=get(TIME)!=='{invalid';
  setup();fill();const newer=JSON.stringify([...JSON.parse(initial),{type:'reflection',id:'newer',text:'ny'}]);put(TIME,newer);q('#save').click();a.staleFormWrite=get(TIME)!==newer;
  setup();fill();put(LOCK,JSON.stringify({[date]:{lockedAt:'synthetic'}}));q('#save').click();a.lockedSave=get(TIME)!==initial;
  setup();const del=q('[data-del]');put(LOCK,JSON.stringify({[date]:{lockedAt:'synthetic'}}));del.click();a.lockedDelete=get(TIME)!==initial;
  setup();const before=get(TIME),getItem=Storage.prototype.getItem,ready=window.malixAccountDataReady;fill();try{window.malixAccountDataReady=()=>true;Storage.prototype.getItem=function(k){if(this===localStorage&&k==='malixLocalOwnerV1')return 'synthetic-other-owner';return getItem.call(this,k)};q('#save').click();a.staleOwner=get(TIME)!==before}finally{Storage.prototype.getItem=getItem;window.malixAccountDataReady=ready}
  setup();fill();q('#save').click();const follow=q('#follow [data-b="15"]');if(!follow)throw Error('Follow-up control not mounted');follow.click();const after=get(TIME);follow.click();a.duplicateFollow=get(TIME)!==after;
  setup();fill();q('#save').click();const oldFollow=q('#follow [data-a="green:15"]');pick('2026-10-04');const beforeDate=get(TIME);oldFollow.click();a.wrongDate=get(TIME)!==beforeDate;
  setup();const unsafe=JSON.parse(initial);unsafe[0].start='<em data-synthetic-html>09:00</em>';put(TIME,JSON.stringify(unsafe));pick(date);a.html=!!q('#dayList [data-synthetic-html]');
  setup();put(DAY,initialDay);
  return a;
 },{TIME,LOCK,DAY,date,initial,emptyLocks,initialDay});
 for(const [name,unsafe] of Object.entries(out))finding(name,unsafe);
 // Actual day reflection view and a same-account cloud update.
 await p.locator('#myTime [data-back]').click();await p.locator('#dayHub [data-calm-open=reflectionOverview]').click();
 await p.locator('#reflectionPickDay').fill(date);await p.locator('#reflectionPickDay').dispatchEvent('change');
 await expect(p.locator('#dayGood')).toBeVisible();
 await p.locator('#dayGood').fill('OSPARAT SYNTETISKT UTKAST');
 await p.evaluate(()=>document.dispatchEvent(new CustomEvent('malix-cloud-updated')));
 finding('reflectionDraftLost',await p.locator('#dayGood').inputValue()!=='OSPARAT SYNTETISKT UTKAST');
 console.log('BASELINE/CANDIDATE '+JSON.stringify(findings));
 if(baseline)assert.ok(findings.some(x=>x.unsafe),'No baseline findings reproduced');
 else assert.ok(findings.every(x=>!x.unsafe),'Unsafe behavior remains: '+JSON.stringify(findings.filter(x=>x.unsafe)));
 // Independent login proves second synthetic account retains original server data.
 const other=await context(),p2=await other.newPage();await login(p2,emails[1]);const state=await row(ids[1],access[1]);assert.equal(state.state[TIME],initial);assert.equal(state.state[LOCK],emptyLocks);assert.equal(state.state[DAY],initialDay);
 console.log('PASS separate real local account unchanged');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close()});
