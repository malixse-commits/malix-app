// Isolated integration of the actual cloud-sync.js, day modules and real local Supabase.
'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {randomUUID}=require('node:crypto');
const {chromium,expect}=require(path.join(process.env.MALIX_TEST_TOOLS,'node_modules','@playwright','test'));
const {gateway,eq}=require('../architecture/transition-gateway-4b6.cjs');
const api=new URL(process.env.API_URL),db=new URL(process.env.DB_URL);assert.equal(api.origin,'http://127.0.0.1:54321');assert.ok(['127.0.0.1','localhost'].includes(db.hostname));assert.equal(db.port,'54322');
const anon=process.env.ANON_KEY||process.env.PUBLISHABLE_KEY,admin=process.env.SERVICE_ROLE_KEY||process.env.SECRET_KEY;assert.ok(anon&&admin&&anon!==admin);
const root=path.resolve(__dirname,'../..'),sdk=fs.readFileSync(process.env.MALIX_TEST_SDK),cloud=fs.readFileSync(path.join(root,'cloud-sync.js'),'utf8');
const policy=cloud.slice(cloud.indexOf('  const V1_KEY_MODE='),cloud.indexOf('  async function fingerprint('));const merge=new Function(policy+';return mergeSnapshotsV1')(),gw=gateway({api:api.origin,anon,db:process.env.DB_URL,merge});
const tag=randomUUID(),password='Synthetic-only-'+tag,emails=['a-'+tag+'@example.invalid','b-'+tag+'@example.invalid'],TIME='malix-my-time-v1',DAY='malix-my-day-v1',LK='malix-time-day-locks-v1',FL='malix-food-day-locks-v1',d='2026-10-03',other='2026-10-02';
const event=(id,title=id)=>({id,type:'event',title,date:d,start:'09:00',end:'10:00',color:'green',unknown:7});
const original={[TIME]:JSON.stringify([event('original')]),[DAY]:JSON.stringify({[d]:{good:'original',unknown:7},[other]:{good:'other'}}),[LK]:'{}',[FL]:'{}','malix-future-test':' {invalid json'};
const add=(raw,id)=>({...raw,[TIME]:JSON.stringify([...JSON.parse(raw[TIME]),event(id)])});
async function req(endpoint,{key=anon,token=key,method='GET',body,prefer}={}){return fetch(new URL(endpoint,api.origin),{method,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})},body:body===undefined?undefined:JSON.stringify(body),redirect:'error'})}
async function json(r,label){assert.ok(r.ok,label+' '+r.status);return r.json()}
async function create(email){return (await json(await req('/auth/v1/admin/users',{key:admin,method:'POST',body:{email,password,email_confirm:true}}),'create')).id}
async function login(email,secret=password){return (await json(await req('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password:secret}}),'login')).access_token}
async function row(table,id,token){const r=await json(await req('/rest/v1/'+table+'?user_id=eq.'+id+'&select=state,updated_at',{token}),'read');return r[0]||null}
async function seed(id,token,state){return (await json(await req('/rest/v1/user_app_state?select=state,updated_at',{token,method:'POST',body:{user_id:id,state},prefer:'return=representation'}),'seed'))[0]}
let origin,holdResponse=null,held=null,browser;const allowed=new Set(['cloud-sync.js','storage-transaction.js','my-time-mobile.js','my-day-summary.js','food-favorites.js','diary.js','meal-log-polish.js','food-history.js','smart-kitchen.js','meal-stock-bridge.js','recipe-schema.js','ingredient-catalog.js','user-recipes.js','smart-week-plan.js','nutrition-data-v1.js','recipe-nutrition-v1.js','food-day-lock.js','calm-navigation.js','kitchen-item-cleanup.js','nutrition-plus.js','food-preferences.js','food-bank.js']);
const continuationScripts=['recipe-schema.js', 'ingredient-catalog.js', 'recipe-bank.js', 'recipe-legacy-adapter.js', 'food-favorites.js', 'app.js', 'user-recipes.js', 'diary.js', 'finder-v2.js', 'calm-navigation.js', 'my-time-mobile.js', 'my-day-summary.js', 'smart-kitchen.js', 'kitchen-item-cleanup.js', 'meal-stock-bridge.js', 'rescue-plus.js', 'food-preferences.js', 'food-bank.js', 'meal-log-polish.js', 'food-day-lock.js', 'food-history.js', 'diary-history.js', 'food-monthly.js'];
for(const file of continuationScripts)allowed.add(file);
const documents=new Map(); // The full-start offline focus regression uses the same loopback index and migration bridge in both tabs.
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');const n=new URL(req.url,'http://127.0.0.1').pathname;
 if(documents.has(n)){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(documents.get(n))}
 if(n==='/sdk.js'){res.setHeader('Content-Type','text/javascript');return res.end(sdk)}
 if(allowed.has(n.slice(1))){res.setHeader('Content-Type','text/javascript');return fs.createReadStream(path.join(root,n.slice(1))).pipe(res)}
 if(n==='/bridge'&&req.method==='POST'){
  res.setHeader('Content-Type','application/json');let action='unknown';try{
   assert.equal(req.headers.origin,origin);let body='';for await(const chunk of req){body+=chunk;if(body.length>12*1024*1024)throw Error('limit')}
   const token=String(req.headers.authorization||'').replace(/^Bearer /,''),c=JSON.parse(body),id=await gw.identity(token);let out;action=c.action;
   if(c.action==='status')out=await gw.status(token);
   else if(c.action==='initialize')out=await gw.initialize(token);
   else if(c.action==='prepare')out={ok:true,...await gw.prepare(token,c.exported,c.attempt)};
   else if(c.action==='activate'){
    assert.equal(c.readback.token.owner,id.uid);assert.equal(c.readback.token.session,id.sid);
    out=await gw.activate(token,c.prepared,{...c.readback,token:{...c.readback.token,owner:'synthetic-'+id.uid}});
   }else if(c.action==='profile-import'){
    // Reuse the local gateway's authenticated import and verified base.
    const envelope=await gw.issueImport(token,c.exported,c.attempt);
    out=await gw.importLegacy(token,envelope);
   }else if(c.action==='read'){
    const state=await gw.status(token);if(state.phase!=='active')throw Object.assign(Error('phase'),{code:state.phase==='deleted'?'deleted':'phase'});
    const r=await row('malix_4b5_state',id.uid,token);if(!r)throw Error('missing active row');out={ok:true,state:r.state,version:r.updated_at}
   }else if(c.action==='save')out=await gw.save(token,c.expected,c.state);
   else if(c.action==='erase')out=await gw.erase(token);
   else if(c.action==='delete-identity')out=await gw.deleteIdentity(token);
   else if(c.action==='import-conflicts')out={ok:true,entries:await gw.importConflicts(token)};
   else if(c.action==='save-import-copy')out=await gw.saveImportCopy(token,c.attempt,c.digest,c.choice);
   else if(c.action==='list-import-copies')out={ok:true,copies:await gw.listImportCopies(token)};
   else if(c.action==='prepare-recovery')out=await gw.prepareRecovery(token,c.selection);
   else if(c.action==='latest-recovery-preparation')out=await gw.latestRecoveryPreparation(token);
   else if(c.action==='read-recovery-preparation')out=await gw.readRecoveryPreparation(token,c.id);
   else if(c.action==='cancel-recovery-preparation')out=await gw.cancelRecoveryPreparation(token,c.id);
   else if(c.action==='renew-recovery')out=await gw.renewRecovery(token,c.id,c.selection);
   else if(c.action==='confirm-recovery-apply')out=await gw.confirmRecoveryApply(token,c.id,c);
   else if(c.action==='apply-recovery')out=await gw.applyRecovery(token,c.id,c);
   else if(c.action==='read-recovery-result')out=await gw.readRecoveryResult(token,c.id);
   else throw Error('unknown action');
   if(holdResponse===c.action){holdResponse=null;await new Promise(resolve=>{held={action:c.action,resolve}})}
   res.end(JSON.stringify(out))
  }catch(e){console.log('LOCAL BRIDGE RESULT',action,e.code||'test-bridge-error',e.name||'Error');res.writeHead(409);res.end(JSON.stringify({ok:false,code:e.code||'test-bridge-error'}))}
  return
 }
 const remaining=process.env.MALIX_REMAINING_FOOD_ONLY==='1',planning=process.env.MALIX_PLANNING_ONLY==='1',foodMeals=process.env.MALIX_MEALS_ONLY==='1'||planning||remaining;
 const config={url:api.origin,anonKey:anon,bridge:'/bridge',name:'malix-4b7-integration-auth',manualTest:n!=='/automatic',foodMeals,foodKitchen:foodMeals};
 const html=foodMeals?fs.readFileSync(path.join(root,'index.html'),'utf8'):'';
 if(remaining&&n==='/continuation'){
  // Move the detached panel to its own host only in this compatibility fixture.
  const body=html.slice(html.indexOf('<header'),html.indexOf('</main>')+7).replace(/<main[^>]*>/,'<main>');
  assert.ok(body.includes('id="dailyReflection"')&&!body.includes('<script'));
  res.setHeader('Content-Type','text/html');
  return res.end('<!doctype html><meta charset="utf-8">'+body+'<script>document.body.append(document.querySelector(".daily-panel"))</script>'+
   '<script src="/sdk.js"></script><script src="/storage-transaction.js"></script><script>window.MALIX_TRANSACTIONAL_TEST='+JSON.stringify(config)+'</script><script src="/cloud-sync.js"></script>'+
   continuationScripts.map(file=>'<script src="/'+file+'"></script>').join(''));
 }
 const food=foodMeals?html.slice(html.indexOf('<section id="foodLog"'),html.indexOf('<section id="recipeBank"')):'';
 if(foodMeals)assert.ok(food.includes('id="mealForm"')&&food.includes('id="calendarGrid"'));
 const section=id=>{const i=html.indexOf('<section id="'+id+'"');assert.ok(i>=0);return html.slice(i,html.indexOf('</section>',i)+10)};
 const planningSections=planning?section('recipeBank')+section('weekPlan'):'';
 const planningScripts=planning?'<script src="/recipe-schema.js"></script><script src="/ingredient-catalog.js"></script><script src="/user-recipes.js"></script><script src="/smart-week-plan.js"></script><script src="/nutrition-data-v1.js"></script><script src="/recipe-nutrition-v1.js"></script>':'';
 const dashboard=remaining?html.match(/<section class="panel dashboard-panel">[\s\S]*?<\/section>/)?.[0]||'':'';
 if(remaining)assert.ok(dashboard.includes('id="dayLockButton"'));
 const home=remaining?'<section id="home" class="view active-view">'+dashboard+'</section><section id="dayHub" class="view"></section>':'<section id="home"></section><section id="dayHub"></section>';
 const remainingScripts=remaining?'<script src="/calm-navigation.js"></script><script src="/food-preferences.js"></script><script src="/food-bank.js"></script><script src="/nutrition-data-v1.js"></script><script src="/nutrition-plus.js"></script><script src="/food-day-lock.js"></script><script src="/kitchen-item-cleanup.js"></script>':'';
 const foodScripts=foodMeals?'<script src="/diary.js"></script><script src="/meal-log-polish.js"></script><script src="/food-history.js"></script><script src="/smart-kitchen.js"></script><script src="/meal-stock-bridge.js"></script>':'';
 res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><title>Malix actual auth integration</title><main>'+home+food+(foodMeals?'<section id="recipeDetail"><div class="recipe-detail"></div></section>':'') +planningSections+'</main><script src="/sdk.js"></script><script src="/storage-transaction.js"></script><script>window.MALIX_TRANSACTIONAL_TEST='+JSON.stringify(config)+'</script><script src="/cloud-sync.js"></script><script src="/my-time-mobile.js"></script><script src="/my-day-summary.js"></script><script src="/food-favorites.js"></script>'+foodScripts+planningScripts+remainingScripts)
});
const pass=x=>console.log('PASS 4B7B '+x);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitHeld(){for(let i=0;i<200;i++){if(held)return;await sleep(25)}throw Error('bridge response not held')}
function release(){assert.ok(held);const x=held;held=null;x.resolve()}
async function context(){const c=await browser.newContext({serviceWorkers:'block'});await c.route('**/*',r=>[origin,api.origin].includes(new URL(r.request().url()).origin)?r.continue():r.abort());return c}
async function open(c,automatic=false){const p=await c.newPage();await p.goto(origin+(automatic?'/automatic':''));await p.waitForFunction(()=>window.malixTransactionalCloud&&document.querySelector('#myTime'));return p}
const call=(p,fn,...args)=>p.evaluate(async({fn,args})=>window.malixTransactionalCloud[fn](...args),{fn,args});
const view=p=>p.evaluate(()=>malixActiveStorage.syncView());
// Read the authoritative store, resolve only after the actual transaction
// completes, and explicitly await each result in Node. An async predicate
// passed to waitForFunction can resolve the returned handle to false.
const durable=p=>p.evaluate(()=>new Promise((resolve,reject)=>{
 const r=indexedDB.open('malix-4b7-integration-auth',1);r.onerror=()=>reject(r.error);
 r.onsuccess=()=>{const db=r.result,tx=db.transaction('records','readonly'),q=tx.objectStore('records').get('active');let value;
 q.onsuccess=()=>{value=q.result};tx.oncomplete=()=>{db.close();resolve(value)};tx.onabort=()=>{db.close();reject(tx.error)}}
}));
const describe=r=>({mode:r?.mode,revision:r?.revision,lifecycle:r?.lifecycle?.kind,rawKeys:Object.keys(r?.raw||{}).length,hasBase:!!r?.base,conflicts:r?.conflicts?.length||0});
async function awaitEmpty(p,label){
 const start=Date.now();let record,previous='';
 do{record=await durable(p);const state=JSON.stringify(describe(record));if(state!==previous){console.log('ERASE TRACE '+label+' '+state+' elapsed='+String(Date.now()-start));previous=state}
 if(record?.mode==='empty')return record;await sleep(100)}while(Date.now()-start<30000);
 throw Error('durable erase not completed: '+label+' '+JSON.stringify(describe(record)))
}
const identity=p=>call(p,'identity');
const noData=p=>p.evaluate(()=>!malixActiveStorage.ready()&&document.querySelector('#myTime #dayList').textContent.includes('verifierats'));
async function error(p,fn,args,code){const x=await p.evaluate(async({fn,args})=>{try{await malixTransactionalCloud[fn](...args);return 'incorrect-success'}catch(e){return e.code||e.message}},{fn,args});assert.equal(x,code)}
async function fill(p,title){await p.locator('#myTime #pickDay').fill(d);await p.locator('#myTime #pickDay').dispatchEvent('change');await p.locator('#myTime #title').fill(title);await p.locator('#myTime #start').fill('11:00');await p.locator('#myTime #end').fill('12:00');await p.locator('#myTime [data-col="green"]').click()}
async function save(p,title){await fill(p,title);await p.locator('#myTime #save').click();await expect(p.locator('#myTime #status')).toContainText('Sparat')}
async function holdDB(p){await p.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('malix-4b7-integration-auth',1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('records','readwrite'),st=tx.objectStore('records');window.releaseHold=false;window.done=new Promise((res,rej)=>{tx.oncomplete=()=>{db.close();res()};tx.onabort=()=>rej(tx.error)});let once=false;const loop=()=>{const q=st.get('active');q.onsuccess=()=>{if(!once){once=true;resolve()}if(!window.releaseHold)loop()}};loop()}}))}
const releaseDB=p=>p.evaluate(()=>{window.releaseHold=true;return window.done});
async function run(){
 await new Promise((res,rej)=>server.listen(0,'127.0.0.1',res).once('error',rej));origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch();
 const aId=await create(emails[0]),bId=await create(emails[1]),aToken=await login(emails[0]),bToken=await login(emails[1]);
 const aBase=await seed(aId,aToken,original),bBase=await seed(bId,bToken,add(original,'B-only'));
 const exp={owner:aId,marker:aId,journal:null,raw:add(original,'legacy-offline'),base:aBase.state,version:aBase.updated_at};
 const bExport={owner:bId,marker:bId,journal:null,raw:bBase.state,base:bBase.state,version:bBase.updated_at};
 const c=await context(),p=await open(c);
 assert.equal(await call(p,'signIn',emails[0],password),'legacy');assert.equal((await identity(p)).owner,aId);assert.equal(await p.evaluate(()=>malixActiveStorage.ready()),false);
 assert.equal(await call(p,'migrate',exp),'active');let v=await view(p);assert.ok(eq(v.raw,exp.raw));assert.equal(v.dirty,false);
 assert.equal((await gw.status(aToken)).phase,'active');assert.equal((await gw.status(bToken)).phase,'legacy');assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('malix-')).length),0);
 pass('actual GoTrue login, verified migration, authoritative IDB and account-specific server gate');
 const sid=(await identity(p)).session;assert.equal(await call(p,'refreshSession'),'refreshed');assert.equal((await identity(p)).session,sid);
 await p.reload();await p.waitForFunction(()=>window.malixTransactionalCloud);assert.equal(await call(p,'restart'),'active');assert.ok(eq((await view(p)).raw,exp.raw));
 await c.setOffline(true);await save(p,'offline-local');assert.equal((await view(p)).dirty,true);await c.setOffline(false);
 assert.equal(await call(p,'synchronize'),'synced');assert.ok(JSON.parse((await row('malix_4b5_state',aId,aToken)).state[TIME]).some(x=>x.title==='offline-local'));
 pass('real session refresh and reload, verified offline write and reconnect sync');
 // Real separate-device sessions, each owns its own IDB.
 const c2=await context(),q=await open(c2);assert.equal(await call(q,'signIn',emails[0],password),'active');
 await save(p,'device-A');await save(q,'device-B');assert.equal(await call(p,'synchronize'),'synced');assert.equal(await call(q,'synchronize'),'synced');assert.equal(await call(p,'synchronize'),'synced');
 let raw=(await view(p)).raw;for(const title of ['device-A','device-B'])assert.equal(JSON.parse(raw[TIME]).filter(x=>x.title===title).length,1);assert.ok(eq(raw,(await view(q)).raw));
 pass('two actual device sessions, existing three-way merge and CAS retain independent events');
 // Hold response AFTER real remote commit. Local UI may still write while
 // network is in flight. Its newer revision must not be overwritten by ack.
 await save(p,'before-receipt');holdResponse='save';const sync=call(p,'synchronize');await waitHeld();await save(p,'after-receipt');release();assert.equal(await sync,'local-pending');
 assert.ok(JSON.parse((await view(p)).raw[TIME]).some(x=>x.title==='after-receipt'));assert.equal((await view(p)).dirty,true);assert.equal(await call(p,'synchronize'),'synced');
 pass('real committed server response delayed; later local mutation retained and synced');
 // Both devices edit the same date from the same verified base.
 await call(q,'synchronize');for(const [page,text] of [[p,'A conflict'],[q,'B conflict']]){await page.locator('#reflectionPickDay').fill(d);await page.locator('#reflectionPickDay').dispatchEvent('change');await page.locator('#dayGood').fill(text);await page.locator('#saveMyDay').click();await expect(page.locator('#myDayStatus')).toContainText('✓')}
 assert.equal(await call(p,'synchronize'),'synced');assert.equal(await call(q,'synchronize'),'conflict');const conflict=await call(q,'conflict');assert.equal(JSON.parse(conflict.local[DAY])[d].good,'B conflict');assert.equal(JSON.parse(conflict.remote[DAY])[d].good,'A conflict');
 pass('actual conflict preserves local and remote reflection; no silent overwrite');
 const archives=await call(q,'conflicts');assert.equal(archives.length,1);const savedConflict=archives[0];
 assert.equal(JSON.parse(savedConflict.local[DAY])[d].good,'B conflict');
 assert.equal(JSON.parse(savedConflict.remote[DAY])[d].good,'A conflict');
 await error(q,'signOut',[],'unsynced-or-conflict');
 await q.reload();await q.waitForFunction(()=>window.malixTransactionalCloud);assert.equal(await call(q,'restart'),'active');
 assert.deepEqual(await call(q,'conflicts'),archives);
 await save(p,'later-external-version');assert.equal(await call(p,'synchronize'),'synced');
 await call(q,'suspend');assert.equal(await call(q,'signIn',emails[0],password),'active');
 assert.deepEqual(await call(q,'conflicts'),archives);
 assert.equal(await call(q,'synchronize'),'conflict');assert.ok((await call(q,'conflicts')).some(x=>eq(x,savedConflict)));
 pass('durable exact conflict copies across reload, blocked destructive logout, new login and later external edit');
 // G4B7-04: explicitly recover a historical copy without overwriting the
 // later live data or the common sync base. Stale consent must fail.
 const previous=await view(q),beforeRemote=await row('malix_4b5_state',aId,aToken);
 await error(q,'restoreConflictCopy',[savedConflict.id,'local',{...previous.token,revision:previous.token.revision-1}],'stale');
 await error(q,'restoreConflictCopy',['missing','local',previous.token],'archive-not-found');
 const result=await call(q,'restoreConflictCopy',savedConflict.id,'local',previous.token);
 const firstRecovered=await call(q,'recoveryCopies');assert.equal(firstRecovered.length,1);assert.equal(firstRecovered[0].id,result.id);assert.equal(firstRecovered[0].sourceId,savedConflict.id);assert.deepEqual(firstRecovered[0].raw,savedConflict.local);
 for(const choice of ['base','remote'])await call(q,'restoreConflictCopy',savedConflict.id,choice,(await view(q)).token);
 const recovered=await call(q,'recoveryCopies');assert.equal(recovered.length,3);
 for(const choice of ['base','remote','local'])assert.deepEqual(recovered.find(x=>x.choice===choice).raw,savedConflict[choice]);
 const afterRestore=await view(q);assert.deepEqual(afterRestore.raw,previous.raw);assert.deepEqual(afterRestore.base,previous.base);assert.equal(afterRestore.dirty,previous.dirty);
 assert.deepEqual(await row('malix_4b5_state',aId,aToken),beforeRemote);
 await q.reload();await q.waitForFunction(()=>window.malixTransactionalCloud);assert.equal(await call(q,'restart'),'active');assert.deepEqual(await call(q,'recoveryCopies'),recovered);
 assert.ok((await call(q,'conflicts')).some(x=>eq(x,savedConflict)));
 pass('G4B7-04 exact durable recovery copy, stale selection denied, active and cloud snapshots untouched');

 // Separate account cannot adopt the first account's active dirty record.
 await call(q,'suspend');await error(q,'signIn',[emails[1],password],'foreign-local-state').catch(async()=>{ // B is still legacy, so its auth can succeed but no A data can be displayed.
  assert.equal((await identity(q))?.owner,bId);assert.equal(await q.evaluate(()=>malixActiveStorage.ready()),false)
 });
 assert.equal(await q.evaluate(()=>malixActiveStorage.ready()),false);assert.equal((await getCode(q,'recoveryCopies')).ok,false);await c2.close();
 // Pending UI write under real authenticated session is cancelled by an actual
 // SDK signOut before transaction start. A data remains in IDB for re-login.
 await holdDB(p);await fill(p,'queued-before-session-change');
 await p.evaluate(()=>{const orig=IDBDatabase.prototype.transaction;window.queued=0;IDBDatabase.prototype.transaction=function(n,m,...a){const t=orig.call(this,n,m,...a);if(m==='readwrite')window.queued++;return t}});
 const pending=p.locator('#myTime #save').click();await p.waitForFunction(()=>window.queued>0);await call(p,'suspend');await releaseDB(p);await pending;
 await p.waitForFunction(()=>!malixActiveStorage.ready());assert.equal(await call(p,'signIn',emails[0],password),'active');assert.ok(!JSON.parse((await view(p)).raw[TIME]).some(x=>x.title==='queued-before-session-change'));
 pass('real sign-out while IDB write queued; no unauthorized mutation, same owner resumes');
 // Test session boundary AFTER native transaction commit. Wrap oncomplete
 // handler, not put, to let the committed receipt arrive after sign-out.
 await fill(p,'committed-before-session-change');
 await p.evaluate(()=>{const desc=Object.getOwnPropertyDescriptor(IDBTransaction.prototype,'oncomplete');window.completeHeld=false;Object.defineProperty(IDBTransaction.prototype,'oncomplete',{configurable:true,get:desc.get,set(fn){if(this.mode==='readwrite'){desc.set.call(this,e=>{if(!window.completeHeld){window.completeHeld=true;window.releaseComplete=()=>fn.call(this,e)}else fn.call(this,e)})}else desc.set.call(this,fn)}})});
 const click=p.locator('#myTime #save').click();await p.waitForFunction(()=>window.completeHeld===true);await call(p,'suspend');await p.evaluate(()=>releaseComplete());await click;await p.waitForFunction(()=>!document.querySelector('#myTime').inert);
 assert.equal(await call(p,'signIn',emails[0],password),'active');assert.equal(JSON.parse((await view(p)).raw[TIME]).filter(x=>x.title==='committed-before-session-change').length,1);await expect(p.locator('#myTime #title')).toHaveValue('');
 assert.equal(await call(p,'synchronize'),'synced');
 pass('actual committed transaction followed by session loss before receipt; no duplicate or stale UI draft');
 // Clean logout clears local data, then B migration can use the same local DB.
 assert.equal(await call(p,'signOut'),'signed-out');assert.equal(await p.evaluate(()=>malixActiveStorage.ready()),false);
 assert.equal(await call(p,'signIn',emails[1],password),'legacy');assert.equal(await call(p,'migrate',bExport),'active');assert.ok(eq((await view(p)).raw,bExport.raw));
 assert.equal(await call(p,'erase'),'deleted');assert.equal(await row('malix_4b5_state',bId,bToken),null);assert.equal(await row('user_app_state',bId,bToken),null);assert.equal((await gw.status(bToken)).phase,'deleted');assert.ok(await row('malix_4b5_state',aId,aToken));
 pass('clean logout, real different-account login and migration, owner-only erase and tombstone');
 await c.close();
 // Actual existing login view and automatic synchronization. Use fresh accounts
 // and contexts, so prior explicit test assertions are retained unchanged.
 const ae='auto-'+tag+'@example.invalid',aid=await create(ae);let at=await login(ae);const ab=await seed(aid,at,original);
 const ac=await context(),ap=await open(ac,true);
 await ap.locator('[data-gate-email]').fill(ae);await ap.locator('[data-gate-password]').fill(password);await ap.locator('[data-gate-signin]').click();
 await ap.waitForFunction(()=>malixTransactionalCloud.identity()!==null);
 await ap.waitForFunction(()=>document.querySelector('[data-gate-status]')!==null);
 // Migration stays an explicit verified transition in this isolated boot.
 for(let i=0;i<80;i++){try{assert.equal(await call(ap,'migrate',{owner:aid,marker:aid,journal:null,raw:ab.state,base:ab.state,version:ab.updated_at}),'active');break}catch(e){if(i===79||!String(e).includes('migration-state'))throw e;await sleep(50)}}
 await expect(ap.locator('#malixAuthGate')).toBeHidden();
 await save(ap,'auto-save');
 async function serverHas(title){for(let i=0;i<160;i++){const r=await row('malix_4b5_state',aid,at);if(r&&JSON.parse(r.state[TIME]).filter(x=>x.title===title).length===1)return;await sleep(100)}throw Error('automatic sync not observed '+title)}
 // A server read can observe the row before confirmActive and settleSync
 // have committed its receipt. Check both sides before starting a new draft.
 async function settledReceipt(title){
  await serverHas(title);
  await expect.poll(async()=>{
   const r=await durable(ap);
   return r?.mode==='active'&&r.owner===aid&&r.dirty===false&&r.base?.raw[TIME]===r.raw[TIME]&&
    JSON.parse(r.raw[TIME]).filter(x=>x.title===title).length===1;
  }).toBe(true);
 }
 await settledReceipt('auto-save');
 await ac.setOffline(true);await save(ap,'auto-offline');assert.equal((await view(ap)).dirty,true);await ac.setOffline(false);await settledReceipt('auto-offline');
 await ap.reload();await ap.waitForFunction(()=>window.malixTransactionalCloud&&malixActiveStorage.ready());
 assert.ok(JSON.parse((await view(ap)).raw[TIME]).some(x=>x.title==='auto-offline'));
 pass('existing login view, automatic push, offline reconnect and automatic restart');
 const browserToken=page=>page.evaluate(()=>{for(let i=0;i<sessionStorage.length;i++){const k=sessionStorage.key(i);if(/^sb-.*-auth-token$/.test(k)){const v=JSON.parse(sessionStorage.getItem(k));if(v.access_token)return v.access_token}}throw Error('missing SDK session')});
 const jwt=t=>JSON.parse(Buffer.from(t.split('.')[1],'base64url'));
 const first=await browserToken(ap),firstClaim=jwt(first);assert.ok(firstClaim.exp-Math.floor(Date.now()/1000)<150);
 await ap.waitForFunction(first=>{for(let i=0;i<sessionStorage.length;i++){const k=sessionStorage.key(i);if(/^sb-.*-auth-token$/.test(k)){const v=JSON.parse(sessionStorage.getItem(k));if(v.access_token&&v.access_token!==first&&malixActiveStorage.ready())return true}}return false},first,{timeout:150000});
 const renewed=await browserToken(ap);assert.notEqual(renewed,first);assert.equal(jwt(renewed).session_id,firstClaim.session_id);
 assert.equal((await identity(ap)).session,firstClaim.session_id);
 at=await login(ae);await save(ap,'auto-renewed');await settledReceipt('auto-renewed');
 pass('actual SDK automatic token renewal without explicit refresh; same session and automatic cloud write');
 await ac.setOffline(true);await save(ap,'offline-until-real-expiry');const expirySeconds=jwt(await browserToken(ap)).exp;
 await ap.waitForFunction(()=>malixTransactionalCloud.identity()===null&&!malixActiveStorage.ready(),null,{timeout:150000});
 assert.ok(Date.now()/1000>=expirySeconds);const oldAuth=await req('/auth/v1/user',{token:renewed});assert.ok(!oldAuth.ok);
 await expect(ap.locator('#malixAuthGate')).toBeVisible();
 await ac.setOffline(false);await ap.waitForFunction(()=>malixActiveStorage.ready()&&malixTransactionalCloud.identity()!==null,null,{timeout:45000});
 at=await login(ae);await serverHas('offline-until-real-expiry');
 assert.ok(JSON.parse((await view(ap)).raw[TIME]).some(x=>x.title==='offline-until-real-expiry'));
 pass('real access-token expiry while offline gates data, automatic renewal on reconnect retains unsynced write');
 const victim=await browserToken(ap);const revoked=await req('/auth/v1/logout?scope=local',{token:victim,method:'POST'});assert.ok(revoked.ok);
 await ap.waitForFunction(()=>!malixActiveStorage.ready()&&malixTransactionalCloud.identity()===null,null,{timeout:30000});
 await ap.locator('[data-gate-email]').fill(ae);await ap.locator('[data-gate-password]').fill(password);await ap.locator('[data-gate-signin]').click();
 await ap.waitForFunction(()=>malixActiveStorage.ready(),null,{timeout:30000});assert.ok(JSON.parse((await view(ap)).raw[TIME]).some(x=>x.title==='auto-renewed'));
 at=await login(ae);pass('actual external session revocation detected automatically; fresh login resumes same owner');
 // Server erasure commits before the HTTP response is delivered. Close the
 // document at that exact boundary; durable local intent must survive.
 // Independently demonstrate the Promise-predicate issue on pinned Playwright.
 const diagnostic=await ap.waitForFunction(()=>Promise.resolve(false),null,{timeout:1500});
 assert.equal(await diagnostic.jsonValue(),false);
 console.log('ERASE TRACE pinned Playwright resolved false async predicate without polling');
 holdResponse='erase';const deletion=call(ap,'erase').catch(()=>null);await waitHeld();assert.equal((await gw.status(at)).phase,'deleted');
 const beforeReload=await durable(ap);assert.equal(beforeReload.mode,'active');assert.equal(beforeReload.lifecycle.kind,'erase');assert.ok(Object.keys(beforeReload.raw).length>0);
 console.log('ERASE TRACE server committed before HTTP receipt '+JSON.stringify(describe(beforeReload)));
 console.log('ERASE TRACE auth before reload present='+Boolean(await browserToken(ap)));
 await ap.reload();release();await deletion;
 await ap.waitForFunction(()=>window.malixTransactionalCloud&&!malixActiveStorage.ready());
 await ap.waitForFunction(()=>malixTransactionalCloud.identity()===null);
 const local=await awaitEmpty(ap,'restart after committed server erase');
 console.log('ERASE TRACE cleanup committed '+JSON.stringify(describe(local)));
 assert.equal(local.mode,'empty');assert.deepEqual(local.raw,{});assert.equal(local.conflicts,undefined);assert.equal(local.base,null);assert.equal(local.lifecycle,undefined);assert.equal(await row('malix_4b5_state',aid,at),null);assert.equal(await row('user_app_state',aid,at),null);assert.equal((await gw.status(at)).phase,'deleted');
 await ac.close();pass('server erase committed, page reload before receipt, tombstone verified and local copy cleared');
 console.log('4B7B COMPLETE '+JSON.stringify({actualCloudModule:true,actualAuth:true,actualLocalSupabase:true,fullApp:false,physicalMobile:false}));
}

async function newFixture(label,raw=original){
 const email=label+'-'+randomUUID()+'@example.invalid',id=await create(email),token=await login(email),base=await seed(id,token,raw);
 return {email,id,token,exported:{owner:id,marker:id,journal:null,raw:base.state,base:base.state,version:base.updated_at}}
}
async function autoLogin(p,f){
 await p.locator('[data-gate-email]').fill(f.email);await p.locator('[data-gate-password]').fill(password);await p.locator('[data-gate-signin]').click();
 await p.waitForFunction(()=>malixTransactionalCloud.identity()!==null);
}
async function migrateWhenIdle(p,f){
 for(let i=0;i<80;i++){try{return await call(p,'migrate',f.exported)}catch(e){if(i===79||!String(e).includes('migration-state'))throw e;await sleep(50)}}
}
async function startFixture(f,automatic=false,migrate=true){
 const c=await context(),p=await open(c,automatic);
 if(automatic)await autoLogin(p,f);else assert.equal(await call(p,'signIn',f.email,password),'legacy');
 if(migrate){assert.equal(await migrateWhenIdle(p,f),'active');await p.waitForFunction(()=>malixActiveStorage.ready())}
 return {c,p}
}
async function exactErased(p,f,label){
 const local=await awaitEmpty(p,label);
 assert.equal(local.mode,'empty');assert.deepEqual(local.raw,{});assert.equal(local.base,null);
 assert.equal(local.conflicts,undefined);assert.equal(local.lifecycle,undefined);
 assert.equal(await row('malix_4b5_state',f.id,f.token),null);assert.equal(await row('user_app_state',f.id,f.token),null);
 assert.equal((await gw.status(f.token)).phase,'deleted');
}
async function rejectOldWrite(f){
 const result=await req('/rest/v1/user_app_state',{token:f.token,method:'POST',body:{user_id:f.id,state:original}});
 assert.equal(result.status,403);assert.equal(await row('user_app_state',f.id,f.token),null)
}
async function getCode(p,fn,...args){return p.evaluate(async({fn,args})=>{try{return {ok:true,result:await malixTransactionalCloud[fn](...args)}}catch(e){return {ok:false,code:e.code||e.message}}},{fn,args})}
async function withFixture(label,automatic,fn){
 const f=await newFixture(label),{c,p}=await startFixture(f,automatic);
 try{await fn(f,c,p)}finally{if(held)release();await c.close()}
}
async function watchQueue(p){
 return p.evaluate(()=>{if(!window.queueObserved){const original=IDBDatabase.prototype.transaction;window.queuedWrites=0;IDBDatabase.prototype.transaction=function(n,m,...args){const tx=original.call(this,n,m,...args);if(m==='readwrite'&&this.name==='malix-4b7-integration-auth')window.queuedWrites++;return tx};window.queueObserved=true}return window.queuedWrites})
}
const awaitQueue=(p,n)=>p.waitForFunction(n=>window.queuedWrites>n,n);
const accessToken=p=>p.evaluate(()=>{for(let i=0;i<sessionStorage.length;i++){const k=sessionStorage.key(i);if(/^sb-.*-auth-token$/.test(k)){const v=JSON.parse(sessionStorage.getItem(k));if(v.access_token)return v.access_token}}return null});
async function runLifecycle(){
 await new Promise((res,rej)=>server.listen(0,'127.0.0.1',res).once('error',rej));origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch();
 const groups={
  async eraseDuringMigration(){
   const f=await newFixture('erase-migration'),{c,p}=await startFixture(f,true,false);
   try{
    holdResponse='prepare';const migration=getCode(p,'migrate',f.exported);await waitHeld();
    assert.equal((await gw.status(f.token)).phase,'prepared');
    assert.equal((await gw.erase(f.token)).phase,'deleted');release();
    const result=await migration;assert.equal(result.ok,false);assert.equal(result.code,'deleted');
    await exactErased(p,f,'erase during prepared migration');await rejectOldWrite(f);
    assert.equal(await p.evaluate(()=>malixActiveStorage.ready()),false)
   }finally{if(held)release();await c.close()}
  },
  async eraseDuringLocalWrite(){
   await withFixture('erase-local',false,async(f,c,p)=>{
    await fill(p,'must-not-reappear');const before=await durable(p);await holdDB(p);
    const q=await watchQueue(p);holdResponse='erase';const deletion=getCode(p,'erase');await awaitQueue(p,q);
    const q2=await watchQueue(p);const saveClick=p.locator('#myTime #save').click();await awaitQueue(p,q2);
    await releaseDB(p);await waitHeld();await saveClick;await p.waitForFunction(()=>!document.querySelector('#myTime').inert);
    const staged=await durable(p);assert.equal(staged.lifecycle.kind,'erase');assert.deepEqual(staged.raw,before.raw);
    assert.ok(!(await p.locator('#myTime #status').textContent()).includes('Sparat.'));
    release();assert.deepEqual(await deletion,{ok:true,result:'deleted'});await exactErased(p,f,'erase wins queued local write');await rejectOldWrite(f)
   })
  },
  async eraseDuringSyncOtherDevice(){
   await withFixture('erase-sync',false,async(f,c,p)=>{
    const oc=await context(),op=await open(oc,true);
    try{
     await autoLogin(op,f);await op.waitForFunction(()=>malixActiveStorage.ready());
     await oc.setOffline(true);await save(op,'offline-after-remote-erase');
     await save(p,'server-save-before-erase');holdResponse='save';const pending=getCode(p,'synchronize');await waitHeld();
     assert.equal((await gw.erase(f.token)).phase,'deleted');release();
     const result=await pending;console.log('LIFECYCLE STALE RECEIPT '+JSON.stringify(result));
     // A server-confirmed tombstone must defeat the delayed save receipt.
     assert.equal(result.ok,false);assert.equal(result.code,'deleted');
     await exactErased(p,f,'stale save receipt after erase');
     await oc.setOffline(false);await exactErased(op,f,'offline second device reconnects');
     assert.equal(await op.evaluate(()=>malixActiveStorage.ready()),false);await rejectOldWrite(f)
    }finally{await oc.close()}
   })
  },
  async accountSwitchWhileMigrating(){
   const a=await newFixture('switch-a'),b=await newFixture('switch-b'),{c,p}=await startFixture(a,false,false);
   try{
    holdResponse='activate';const pending=getCode(p,'migrate',a.exported);await waitHeld();
    const staged=await durable(p);assert.equal(staged.mode,'prepared');assert.equal(staged.owner,a.id);
    assert.equal(await call(p,'suspend'),'locked');
    // The coordinator deliberately blocks another sign-in until the old
    // operation has unwound; no B identity can be attached to A's request.
    await error(p,'signIn',[b.email,password],'sign-in-state');
    release();const result=await pending;assert.equal(result.ok,false);assert.equal(result.code,'account-or-session');
    assert.equal(await call(p,'signIn',b.email,password),'legacy');assert.equal((await identity(p)).owner,b.id);
    assert.equal(await p.evaluate(()=>malixActiveStorage.ready()),false);
    const foreign=await getCode(p,'migrate',b.exported);assert.equal(foreign.ok,false);
    assert.equal((await durable(p)).owner,a.id);assert.deepEqual((await durable(p)).raw,staged.raw);
    await call(p,'suspend');assert.equal(await call(p,'signIn',a.email,password),'active');
    assert.ok(eq((await view(p)).raw,a.exported.raw))
   }finally{if(held)release();await c.close()}
  },
  async interruptedLogout(){
   await withFixture('interrupted-logout',true,async(f,c,p)=>{
    const victim=await accessToken(p);assert.ok(victim);
    let heldRoute=null,unlock=null,once=false,logoutRequests=0;
    await p.route('**/auth/v1/logout*',async route=>{
     logoutRequests++;console.log('LOGOUT TRACE network request '+logoutRequests);if(once)return route.continue();once=true;heldRoute=route;
     await new Promise(r=>unlock=r);try{await route.abort()}catch{}
    });
    let pending;
    for(let i=0;i<40;i++){const tryLogout=getCode(p,'signOut');const first=await Promise.race([tryLogout,sleep(100).then(()=>null)]);if(first?.code==='logout-state'){await sleep(100);continue}pending=tryLogout;break}
    assert.ok(pending);for(let i=0;i<100&&!heldRoute;i++)await sleep(50);assert.ok(heldRoute);
    const marker=await durable(p);assert.equal(marker.mode,'empty');assert.equal(marker.lifecycle.kind,'logout');assert.deepEqual(marker.raw,{});
    assert.equal((await gw.status(victim)).phase,'active');
    const retained=await accessToken(p);
    assert.ok(retained,'SDK credential must remain available until server receipt');
    const sidOf=jwt=>JSON.parse(Buffer.from(jwt.split('.')[1],'base64url')).session_id;
    assert.equal(sidOf(retained),sidOf(victim));
    console.log('LOGOUT TRACE before reload '+JSON.stringify({record:describe(marker),sessionPresent:!!retained}));
    await p.reload();unlock();await pending.catch(()=>null);
    console.log('LOGOUT TRACE after reload '+JSON.stringify({record:describe(await durable(p)),sessionPresent:!!(await accessToken(p)),requests:logoutRequests}));
    const deadline=Date.now()+30000;let revoked=false;
    do{try{await gw.status(victim)}catch(e){if(['session','authentication'].includes(e.code)){revoked=true;break}throw e}await sleep(100)}while(Date.now()<deadline);
    console.log('LOGOUT TRACE final '+JSON.stringify({revoked,record:describe(await durable(p)),sessionPresent:!!(await accessToken(p)),requests:logoutRequests,identity:!!(await identity(p))}));
    assert.equal(revoked,true);assert.ok(logoutRequests>=2,'reload must resume the original logout');
    await p.waitForFunction(()=>malixTransactionalCloud.identity()===null);
    await p.waitForFunction(()=>!Array.from({length:sessionStorage.length},(_,i)=>sessionStorage.key(i)).some(k=>/^sb-.*-auth-token$/.test(k)));
    const local=await durable(p);assert.equal(local.mode,'empty');assert.deepEqual(local.raw,{});assert.equal(await p.evaluate(()=>malixActiveStorage.ready()),false);
    assert.ok(await row('malix_4b5_state',f.id,f.token))
   })
  },
  async reflectionReceiptAccountSwitch(){
   await withFixture('reflection-switch',false,async(a,c,p)=>{
    const b=await newFixture('reflection-other');
    await p.locator('#reflectionPickDay').fill(d);await p.locator('#reflectionPickDay').dispatchEvent('change');
    await p.locator('#dayGood').fill('A private committed reflection');
    await p.evaluate(()=>{const desc=Object.getOwnPropertyDescriptor(IDBTransaction.prototype,'oncomplete');window.completeHeld=false;Object.defineProperty(IDBTransaction.prototype,'oncomplete',{configurable:true,get:desc.get,set(fn){if(this.mode==='readwrite'){desc.set.call(this,e=>{if(!window.completeHeld){window.completeHeld=true;window.releaseComplete=()=>fn.call(this,e)}else fn.call(this,e)})}else desc.set.call(this,fn)}})});
    const click=p.locator('#saveMyDay').click();await p.waitForFunction(()=>window.completeHeld===true);
    assert.equal(JSON.parse((await durable(p)).raw[DAY])[d].good,'A private committed reflection');
    await call(p,'suspend');assert.equal(await call(p,'signIn',b.email,password),'legacy');assert.equal((await identity(p)).owner,b.id);
    await p.evaluate(()=>releaseComplete());await click;
    assert.equal(await p.evaluate(()=>malixActiveStorage.ready()),false);assert.equal(await p.evaluate(()=>document.querySelector('#dayGood')?.value==='A private committed reflection'),false);
    await call(p,'suspend');assert.equal(await call(p,'signIn',a.email,password),'active');
    assert.equal(JSON.parse((await view(p)).raw[DAY])[d].good,'A private committed reflection');
    assert.equal(await call(p,'synchronize'),'synced');
    assert.equal(JSON.parse((await row('malix_4b5_state',a.id,a.token)).state[DAY])[d].good,'A private committed reflection');
    assert.equal(JSON.parse((await row('user_app_state',b.id,b.token)).state[DAY])[d].good,'original')
   })
  }
 };
 const passed=[],failed=[];
 for(const [name,fn] of Object.entries(groups)){try{await fn();passed.push(name);console.log('LIFECYCLE PASS '+name)}catch(e){failed.push(name);console.error('LIFECYCLE FAIL '+name,e);if(held)release();holdResponse=null}}
 console.log('4B7B3 LIFECYCLE '+JSON.stringify({passed,failed}));assert.equal(failed.length,0)
}
async function runFoodFavorites(){
 await new Promise((res,rej)=>server.listen(0,'127.0.0.1',res).once('error',rej));origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch();
 const key='malix-recipe-favorites-v1',legacy=[{recipeId:'existing',createdAt:'2026-01-02T03:04:05Z',unknown:{old:7}}];
 const a=await newFixture('favorites-a',{...original,[key]:JSON.stringify(legacy)}),b=await newFixture('favorites-b');
 const {c,p}=await startFixture(a);
 const button=async page=>{await page.evaluate(()=>{const el=document.createElement('button'),status=document.createElement('p');el.id='favorite-under-test';status.id='favorite-status';document.body.append(el,status);malixBindRecipeFavorite(el,status,'new-recipe')});return page.locator('#favorite-under-test')};
 const favorite=await button(p);
 const before=await view(p),stale=await p.evaluate(k=>malixActiveStorage.capture(k),key);
 await c.setOffline(true);
 // Hold an actual IDB write transaction. The existing button must stay
 // unconfirmed until the queued favorite command commits.
 await holdDB(p);await favorite.click();await expect(favorite).toBeDisabled();
 await expect(favorite).toHaveAttribute('aria-pressed','false');
 await releaseDB(p);await expect(favorite).toHaveAttribute('aria-pressed','true');
 const after=await durable(p),items=JSON.parse(after.raw[key]);
 assert.deepEqual(items[0],legacy[0]);assert.equal(items[1].recipeId,'new-recipe');assert.equal(after.dirty,true);
 assert.deepEqual(Object.fromEntries(Object.entries(after.raw).filter(([k])=>k!==key)),Object.fromEntries(Object.entries(before.raw).filter(([k])=>k!==key)));
 assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),null);
 assert.equal(await p.evaluate(async t=>{try{await malixToggleRecipeFavorite('wrong',t);return 'incorrect-success'}catch(e){return e.code}},stale),'stale');
 assert.deepEqual((await durable(p)).raw,after.raw);
 console.log('4B7C PASS favorites actual shared button, delayed IDB receipt, offline commit, exact old fields, stale token rejection, no legacy copy');
 await c.setOffline(false);assert.equal(await call(p,'synchronize'),'synced');
 assert.deepEqual(JSON.parse((await row('malix_4b5_state',a.id,a.token)).state[key]),items);
 await p.reload();await p.waitForFunction(()=>window.malixTransactionalCloud);assert.equal(await call(p,'restart'),'active');
 const again=await button(p);await expect(again).toHaveAttribute('aria-pressed','true');
 await again.click();await expect(again).toHaveAttribute('aria-pressed','false');
 assert.deepEqual(JSON.parse((await durable(p)).raw[key]),legacy);
 assert.equal(await call(p,'synchronize'),'synced');
 console.log('4B7C PASS favorites cloud round trip, reload and removal preserve unrelated row');
 const old=await p.evaluate(k=>malixActiveStorage.capture(k),key);
 assert.equal(await call(p,'signOut'),'signed-out');await expect(again).toBeDisabled();
 assert.equal(await call(p,'signIn',b.email,password),'legacy');assert.equal(await migrateWhenIdle(p,b),'active');
 assert.equal(await p.evaluate(async t=>{try{await malixToggleRecipeFavorite('wrong',t);return 'incorrect-success'}catch(e){return e.code}},old),'stale');
 assert.equal((await durable(p)).raw[key],undefined);
 assert.deepEqual(JSON.parse((await row('malix_4b5_state',a.id,a.token)).state[key]),legacy);
 console.log('4B7C PASS favorites old account token rejected after verified account switch');
 await c.close();
}
async function runFoodMeals(){
 await new Promise((res,rej)=>server.listen(0,'127.0.0.1',res).once('error',rej));origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch();
 const mk='malix-meals',kk='malix-smart-kitchen-v1';
 const oldMeal={meal:'Lunch',food:'Äldre måltid',portion:'',taste:'',satiety:'',date:new Date(d+'T12:00:00').toISOString(),unknown:{keep:7},items:[{id:'old-item',kind:'manual',source:'manual',text:'Äldre måltid',extra:42}]};
 const undated={meal:'Middag',food:'Utan datum',extra:9},oldReflection={liked:'Tidigare',pleasant:'',again:'',easier:'',unknown:8};
 const raw={...original,[mk]:JSON.stringify([oldMeal,undated]),[DAY]:JSON.stringify({...JSON.parse(original[DAY]),[d]:{good:'original',unknown:7,foodReflection:oldReflection}}),[FL]:JSON.stringify({[other]:{locked:true}}),[kk]:JSON.stringify({stock:[{id:'untouched',amount:'2 l'}],shopping:[],unknown:9})};
 const a=await newFixture('meals-a',raw),b=await newFixture('meals-plus',raw);
 await json(await req('/rest/v1/user_plus_entitlements',{key:admin,method:'POST',body:{user_id:b.id},prefer:'return=representation'}),'synthetic plus setup');
 const {c,p}=await startFixture(a);p.on('dialog',dlg=>dlg.accept());
 const pick=async(page,date)=>{await page.evaluate(date=>{malixOpenFoodHistoryDate(date);document.querySelectorAll('#foodLog details').forEach(x=>x.open=true)},date);await page.waitForFunction(()=>document.querySelector('#mealForm')&&!document.querySelector('#mealForm').inert)};
 const manual=async(page,food)=>{await page.locator('[data-simple-meal="Lunch"]').click();await page.locator('[data-simple-action="other"]').click();await page.locator('#manualMealText').fill(food);await page.locator('#saveManualMeal').click()};
 await pick(p,d);await manual(p,'Syntetisk ny måltid');await c.setOffline(true);
 await holdDB(p);await p.locator('#mealForm button[type=submit]').click();await p.waitForFunction(()=>document.querySelector('#mealForm').inert);
 assert.ok(!(await p.locator('#mealSaved').textContent()).includes('✓'));await releaseDB(p);
 await expect(p.locator('#mealSaved')).toContainText('Måltiden är sparad');
 let snap=(await durable(p)).raw,rows=JSON.parse(snap[mk]);
 assert.equal(rows[0].food,'Syntetisk ny måltid');assert.deepEqual(rows.slice(1),[oldMeal,undated]);assert.equal(snap[kk],raw[kk]);assert.equal(snap[DAY],raw[DAY]);
 assert.equal(await p.evaluate(k=>localStorage.getItem(k),mk),null);
 console.log('4B7C2 PASS actual meal form offline with delayed commit and unchanged older meals and stock');
 await p.locator('#mealHistory [data-meal-edit="1"]').click();await p.locator('#mealNotes').evaluate(x=>x.open=true);await p.locator('#mealForm select[name=taste]').selectOption('😋 Väldigt gott');
 await p.locator('#mealForm button[type=submit]').click();await expect(p.locator('#mealSaved')).toContainText('är uppdaterad');
 rows=JSON.parse((await durable(p)).raw[mk]);assert.equal(rows[1].date,oldMeal.date);assert.deepEqual(rows[1].unknown,oldMeal.unknown);assert.equal(rows[1].items[0].extra,42);assert.equal(rows[1].taste,'😋 Väldigt gott');assert.equal((await durable(p)).raw[kk],raw[kk]);
 await p.locator('#mealHistory [data-meal-delete="0"]').click();await expect(p.locator('#mealHistory')).not.toContainText('Syntetisk ny måltid');assert.equal(JSON.parse((await durable(p)).raw[mk]).length,2);
 console.log('4B7C2 PASS actual historical edit and delete preserve original date, unknown fields and stock');
 const reflection=p.locator('[data-food-reflection-form]');await reflection.locator('[name=liked]').fill('Ny matreflektion');
 await reflection.locator('button[type=submit]').click();await expect(p.locator('[data-food-reflection-status]')).toContainText('Matreflektionen är sparad');
 let days=JSON.parse((await durable(p)).raw[DAY]);assert.equal(days[d].foodReflection.liked,'Ny matreflektion');assert.equal(days[d].foodReflection.unknown,8);assert.equal(days[d].good,'original');assert.equal(days[d].unknown,7);assert.deepEqual(days[other],JSON.parse(raw[DAY])[other]);
 await c.setOffline(false);assert.equal(await call(p,'synchronize'),'synced');assert.equal((await row('malix_4b5_state',a.id,a.token)).state[DAY],(await durable(p)).raw[DAY]);
 await p.reload();await p.waitForFunction(()=>window.malixTransactionalCloud);assert.equal(await call(p,'restart'),'active');await pick(p,d);
 await expect(p.locator('[data-food-reflection-form] [name=liked]')).toHaveValue('Ny matreflektion');
 await p.locator('[data-reflection-delete]').click();await expect(p.locator('[data-food-reflection-status]')).toContainText('Matreflektionen är borttagen');
 assert.equal(JSON.parse((await durable(p)).raw[DAY])[d].foodReflection,undefined);assert.equal(JSON.parse((await durable(p)).raw[DAY])[d].good,'original');
 console.log('4B7C2 PASS actual food reflection save, cloud persistence, reload and scoped delete preserving Min dag');
 // Inject a single abort into the disposable browser's real IDB write,
 // after the put request is enqueued, and prove that the UI retains the
 // draft, shows no success and can retry the same meal exactly once.
 await manual(p,'Avbruten syntetisk måltid');
 const beforeAbort=(await durable(p)).raw;
 await p.evaluate(()=>{const original=IDBObjectStore.prototype.put;window.undoMealAbort=()=>{IDBObjectStore.prototype.put=original};IDBObjectStore.prototype.put=function(...args){const result=original.apply(this,args);if(this.name==='records'&&args[1]==='active'){window.undoMealAbort();this.transaction.abort()}return result}});
 await p.locator('#mealForm button[type=submit]').click();
 await expect(p.locator('#mealSaved')).toContainText('Uppgifterna kunde inte sparas');
 assert.ok(!(await p.locator('#mealSaved').textContent()).includes('✓'));
 assert.deepEqual((await durable(p)).raw,beforeAbort);
 assert.ok(await p.evaluate(()=>malixMealDraftGet(document.querySelector('#mealForm')).some(x=>x.text==='Avbruten syntetisk måltid')));
 await p.locator('#mealForm button[type=submit]').click();await expect(p.locator('#mealSaved')).toContainText('Måltiden är sparad');
 assert.equal(JSON.parse((await durable(p)).raw[mk]).filter(x=>x.food==='Avbruten syntetisk måltid').length,1);
 console.log('4B7C2 PASS actual transaction abort rolls back whole meal, draft retained and successful single retry');

 const status=await p.evaluate(async({mk,other})=>{const t=malixActiveStorage.capture(mk);try{await malixActiveStorage.mutateMeal({action:'add',date:other,values:{meal:'Lunch',food:'Locked',portion:'',taste:'',satiety:''},items:[]},t);return 'incorrect-success'}catch(e){return e.code}},{mk,other});assert.equal(status,'day-locked');
 await pick(p,other);await expect(p.locator('#mealForm button[type=submit]')).toBeDisabled();assert.equal(await p.locator('[data-food-reflection-form]').count(),0);
 await pick(p,d);
 const outcomes=await p.evaluate(async({mk,d})=>{const t=malixActiveStorage.capture(mk),op={action:'add',date:d,values:{meal:'Lunch',food:'Concurrent',portion:'',taste:'',satiety:''},items:[]};return (await Promise.allSettled([malixActiveStorage.mutateMeal(op,t),malixActiveStorage.mutateMeal(op,t)])).map(x=>x.status==='fulfilled'?'committed':x.reason.code)},{mk,d});
 assert.deepEqual(outcomes.sort(),['committed','stale']);assert.equal(JSON.parse((await durable(p)).raw[mk]).filter(x=>x.food==='Concurrent').length,1);
 console.log('4B7C2 PASS locked day rejected and concurrent same-revision command commits exactly once');
 await call(p,'synchronize');const stale=await p.evaluate(k=>malixActiveStorage.capture(k),mk);
 assert.equal(await call(p,'signOut'),'signed-out');assert.equal(await call(p,'signIn',b.email,password),'legacy');assert.equal(await migrateWhenIdle(p,b),'active');await pick(p,d);
 const denied=await p.evaluate(async({mk,d,stale})=>{const op={action:'add',date:d,values:{meal:'Lunch',food:'PLUS blocked',portion:'',taste:'',satiety:''},items:[]};const invoke=async t=>{try{await malixActiveStorage.mutateMeal(op,t);return 'incorrect-success'}catch(e){return e.code}};return [await invoke(stale),await invoke(malixActiveStorage.capture(mk))]},{mk,d,stale});
 assert.deepEqual(denied,['stale','food-dependency']);assert.equal((await durable(p)).raw[mk],raw[mk]);assert.equal((await durable(p)).raw[kk],raw[kk]);
 console.log('4B7C2 PASS verified different account and PLUS dependency fail closed with no partial writes');
 // Real existing kitchen form, still isolated from ordinary app startup.
 const statusBox=p.locator('#plusKitchenStatus'),form=p.locator('#plusStockForm');
 await p.locator('[data-plus-stock-form-toggle]').click();
 await form.locator('[name=item]').fill('Syntetisk potatis');
 await form.locator('[name=kind]').selectOption('raw');
 await form.locator('[name=amount]').fill('2 kg');
 await holdDB(p);await form.locator('button').click();
 await p.waitForFunction(()=>document.querySelector('#smartKitchen').inert);
 assert.ok(!(await statusBox.textContent()).includes('Varan är sparad'));
 await releaseDB(p);await expect(statusBox).toContainText('Varan är sparad');
 let kitchen=JSON.parse((await durable(p)).raw[kk]);
 assert.deepEqual(kitchen.stock[0],JSON.parse(raw[kk]).stock[0]);assert.equal(kitchen.unknown,9);assert.equal(kitchen.stock[1].amount,'2 kg');
 assert.equal((await durable(p)).raw[mk],raw[mk]);assert.equal(await p.evaluate(k=>localStorage.getItem(k),kk),null);
 console.log('4B7C3 PASS actual stock registration with delayed durable receipt and unknown old fields retained');
 // Inject a single real write abort after IDB put. The form draft must survive.
 await form.locator('[name=item]').fill('Syntetiska rester');await form.locator('[name=kind]').selectOption('leftover');await form.locator('[name=amount]').fill('3 portion');
 const beforeKitchenAbort=(await durable(p)).raw;
 await p.evaluate(()=>{const original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const result=original.apply(this,args);if(this.name==='records'&&args[1]==='active'){IDBObjectStore.prototype.put=original;this.transaction.abort()}return result}});
 await form.locator('button').click();await expect(statusBox).toContainText('Uppgifterna kunde inte sparas');
 assert.deepEqual((await durable(p)).raw,beforeKitchenAbort);await expect(form.locator('[name=item]')).toHaveValue('Syntetiska rester');
 await form.locator('button').click();await expect(statusBox).toContainText('Varan är sparad');
 kitchen=JSON.parse((await durable(p)).raw[kk]);assert.equal(kitchen.stock.filter(x=>x.item==='Syntetiska rester').length,1);
 console.log('4B7C3 PASS real abort preserves kitchen form draft and retry creates one leftover row');
 await p.evaluate(()=>malixRenderSmartKitchen('shopping'));
 const shop=p.locator('#plusShoppingForm');await shop.locator('[name=item]').fill('Syntetisk mjölk');await shop.locator('button').click();await expect(statusBox).toContainText('Listan är uppdaterad');
 const bought=p.locator('[data-plus-shop-bought]');
 // Previous generic dialog handler is replaced by explicit purchase choices.
 p.removeAllListeners('dialog');let answers=['1 l','Kyl'];p.on('dialog',dlg=>dlg.accept(answers.shift()));
 await bought.click();await expect(statusBox).toContainText('Inköpet är sparat');
 kitchen=JSON.parse((await durable(p)).raw[kk]);assert.equal(kitchen.shopping.length,0);assert.ok(kitchen.stock.some(x=>x.item==='Syntetisk mjölk'&&x.amount==='1 l'));
 assert.equal(await call(p,'synchronize'),'synced');assert.equal((await row('malix_4b5_state',b.id,b.token)).state[kk],(await durable(p)).raw[kk]);
 console.log('4B7C3 PASS purchase changes shopping and stock together and persists to real local cloud');
 const results=await p.evaluate(async k=>{const a=malixActiveStorage.read(k),b=malixActiveStorage.read(k),t=malixActiveStorage.token(a);a.stock.push({id:'simultaneous-a',item:'A',amount:'1 st',place:'Kyl'});b.stock.push({id:'simultaneous-b',item:'B',amount:'1 st',place:'Kyl'});return (await Promise.allSettled([malixActiveStorage.saveManualKitchen(a,t),malixActiveStorage.saveManualKitchen(b,t)])).map(x=>x.status==='fulfilled'?'committed':x.reason.code)},kk);
 assert.deepEqual(results.sort(),['committed','stale']);
 console.log('4B7C3 PASS two same-revision kitchen commands cannot both commit');
 // Exercise the existing cooked-recipe panel against a synthetic recipe.
 await p.evaluate(()=>{window.recipes=[{id:'synthetic-cook',name:'Syntetisk gryta',servings:3,ingredients:['500 g Syntetisk potatis','100 g Syntetisk morot']}];MalixRecipeCookedActions.mountCookedActions('synthetic-cook')});
 const panel=p.locator('[data-recipe-cooked-actions]'),cookStatus=p.locator('#recipeCookStatus');
 const cookButton=panel.getByRole('button',{name:'✓ Jag lagade detta'}),missing=panel.getByRole('button',{name:'Lägg saknade ingredienser på PLUS-listan'});
 p.removeAllListeners('dialog');p.on('dialog',dlg=>dlg.accept());
 await missing.click();await expect(cookStatus).toContainText('ingredienser lades');
 assert.ok(JSON.parse((await durable(p)).raw[kk]).shopping.some(x=>x.item==='Syntetisk morot'&&x.requestedAmount==='100 g'));
 console.log('4B7C3 PASS actual recipe missing ingredient button uses durable PLUS shopping transaction');
 const ck='malix-cooked-recipes',beforeCook=(await durable(p)).raw;
 const cookAnswers=()=>{p.removeAllListeners('dialog');let answers=['Middag','2','Kyl'];p.on('dialog',dlg=>dlg.type()==='prompt'?dlg.accept(answers.shift()):dlg.accept())};
 cookAnswers();
 await p.evaluate(()=>{const original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const result=original.apply(this,args);if(this.name==='records'&&args[1]==='active'){IDBObjectStore.prototype.put=original;this.transaction.abort()}return result}});
 await cookButton.click();await expect(cookStatus).toContainText('Uppgifterna kunde inte sparas');assert.deepEqual((await durable(p)).raw,beforeCook);await expect(panel.locator('#recipeKitchenServings')).toHaveValue('3');
 cookAnswers();await cookButton.evaluate(b=>{b.click();b.click()});await expect(cookStatus).toContainText('Lagat ✓');
 let cookedRaw=(await durable(p)).raw;let cooked=JSON.parse(cookedRaw[ck]),foodRows=JSON.parse(cookedRaw[mk]),stockRows=JSON.parse(cookedRaw[kk]).stock;
 assert.equal(cooked.length,1);assert.equal(cooked[0].leftoverPortions,2);assert.equal(foodRows[0].operationId,cooked[0].operationId);assert.equal(await p.evaluate(v=>malixParseStrictKitchenAmount(v).base,stockRows.find(x=>x.item==='Syntetisk potatis').amount),1500);
 const rest=stockRows.find(x=>x.cookedOperationId===cooked[0].operationId);assert.equal(rest.amount,'2 portion');
 console.log('4B7C3 PASS actual cooking abort and retry atomically commit cooking, meal, raw-food debit and one leftover batch');
 // Use the existing meal search and stock picker to consume a portion.
 await pick(p,d);await p.locator('[data-simple-meal="Lunch"]').click();await p.locator('#simpleFoodSearch').fill('Syntetisk gryta');
 p.removeAllListeners('dialog');p.on('dialog',dlg=>dlg.type()==='prompt'?dlg.accept('1 portion'):dlg.accept());
 await p.locator('[data-kitchen-stock-id="'+rest.id+'"]').click();await p.locator('#mealForm button[type=submit]').click();await expect(p.locator('#mealSaved')).toContainText('Måltiden är sparad');
 let afterMeal=(await durable(p)).raw;stockRows=JSON.parse(afterMeal[kk]).stock;assert.equal(stockRows.find(x=>x.id===rest.id).amount,'1 portion');assert.equal(await p.evaluate(v=>malixParseStrictKitchenAmount(v).base,stockRows.find(x=>x.item==='Syntetisk potatis').amount),1500);assert.equal(afterMeal[ck],cookedRaw[ck]);
 console.log('4B7C3 PASS actual PLUS meal consumes one leftover portion without repeating raw ingredient debit');
 // Existing historical edit/delete must never replay or refund the earlier debit.
 await p.locator('#mealHistory [data-meal-edit="0"]').click();await p.locator('#mealNotes').evaluate(x=>x.open=true);await p.locator('#mealForm select[name=taste]').selectOption('😋 Väldigt gott');
 await p.locator('#mealForm button[type=submit]').click();await expect(p.locator('#mealSaved')).toContainText('är uppdaterad');
 assert.equal((await durable(p)).raw[kk],afterMeal[kk]);assert.equal((await durable(p)).raw[ck],afterMeal[ck]);
 await p.locator('#mealHistory [data-meal-delete="0"]').click();await p.waitForFunction(()=>!document.querySelector('#mealForm').inert);
 assert.equal((await durable(p)).raw[kk],afterMeal[kk]);assert.equal((await durable(p)).raw[ck],afterMeal[ck]);
 console.log('4B7C3 PASS actual historical linked meal edit and delete never replay or refund a stock debit');
 // G4B7C-02: exercise the unchanged quantity engine through the actual
 // cooked-recipe panel, including scaling, kg/g conversion and fractional
 // leftover portions, while holding an already verified offline session.
 await p.evaluate(()=>{window.recipes.push({id:'synthetic-scaled-cook',name:'Syntetisk portionsgryta',servings:2,ingredients:['250 g Syntetisk potatis']});MalixRecipeCookedActions.mountCookedActions('synthetic-scaled-cook')});
 await panel.locator('#recipeKitchenServings').fill('4');
 const scaledBefore=(await durable(p)).raw;
 p.removeAllListeners('dialog');let scaledAnswers=['Middag','1,5','Frys'];p.on('dialog',dlg=>dlg.type()==='prompt'?dlg.accept(scaledAnswers.shift()):dlg.accept());
 await c.setOffline(true);
 await cookButton.click();await expect(cookStatus).toContainText('Lagat ✓');
 const scaled=(await durable(p)).raw,scaledCook=JSON.parse(scaled[ck])[0],scaledMeal=JSON.parse(scaled[mk])[0],scaledStock=JSON.parse(scaled[kk]).stock;
 assert.equal(scaledCook.servings,4);assert.equal(scaledCook.leftoverPortions,1.5);assert.equal(scaledMeal.operationId,scaledCook.operationId);
 assert.equal(await p.evaluate(v=>malixParseStrictKitchenAmount(v).base,scaledStock.find(x=>x.item==='Syntetisk potatis').amount),1000);
 const scaledRest=scaledStock.filter(x=>x.cookedOperationId===scaledCook.operationId);
 assert.equal(scaledRest.length,1);assert.equal(scaledRest[0].place,'Frys');assert.equal(await p.evaluate(v=>malixParseStrictKitchenAmount(v).base,scaledRest[0].amount),1.5);
 assert.equal(scaled[DAY],scaledBefore[DAY]);assert.equal(scaled[FL],scaledBefore[FL]);assert.ok((await durable(p)).dirty);
 await c.setOffline(false);assert.equal(await call(p,'synchronize'),'synced');
 const scaledCloud=(await row('malix_4b5_state',b.id,b.token)).state;
 for(const key of [mk,kk,ck])assert.equal(scaledCloud[key],scaled[key]);
 console.log('4B7C3 PASS actual offline scaled cooking preserves exact kg/g deduction, fractional frozen remainder and cloud transaction');
 // Lock an existing day through the real time module and confirm PLUS
 // cooking and the PLUS meal form cannot change any of the three food keys.
 const today=await p.evaluate(()=>{const t=new Date();return [t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-')});
 await p.locator('#myTime #pickDay').fill(today);await p.locator('#myTime #pickDay').dispatchEvent('change');
 await p.locator('#myTime #lock').click();await expect(p.locator('#myTime #lock')).toBeDisabled();
 const lockedFood=(await durable(p)).raw;
 await cookButton.click();await expect(cookStatus).toContainText('Dagen är låst');
 await pick(p,today);await expect(p.locator('#mealForm button[type=submit]')).toBeDisabled();
 assert.deepEqual((await durable(p)).raw,lockedFood);
 assert.equal(await call(p,'synchronize'),'synced');
 console.log('4B7C3 PASS actual PLUS cooking and meal UI respect the real day lock without any food changes');
 // A verified, unexpired PLUS session may write locally when explicitly offline.
 await p.evaluate(()=>malixRenderSmartKitchen('stock'));await p.locator('[data-plus-stock-form-toggle]').click();await form.locator('[name=item]').fill('Syntetisk offlinevara');await form.locator('[name=kind]').selectOption('raw');await form.locator('[name=amount]').fill('1 kg');
 await c.setOffline(true);await form.locator('button').click();await expect(statusBox).toContainText('Varan är sparad');
 assert.ok(JSON.parse((await durable(p)).raw[kk]).stock.some(x=>x.item==='Syntetisk offlinevara'));assert.ok((await durable(p)).dirty);
 await c.setOffline(false);assert.equal(await call(p,'synchronize'),'synced');assert.equal((await row('malix_4b5_state',b.id,b.token)).state[kk],(await durable(p)).raw[kk]);
 await p.reload();await p.waitForFunction(()=>window.malixTransactionalCloud);assert.equal(await call(p,'restart'),'active');assert.ok(JSON.parse((await durable(p)).raw[kk]).stock.some(x=>x.item==='Syntetisk offlinevara'));
 console.log('4B7C3 PASS actual offline stock form, reconnect, cloud persistence and verified reload');
 // Same-origin popup inherits the synthetic sessionStorage of its opener,
 // uses the same durable IDB, and must not overwrite a newer stock revision.
 const popupEvent=p.waitForEvent('popup');await p.evaluate(()=>{window.open(location.href,'_blank')});
 const tab=await popupEvent;await tab.waitForFunction(()=>window.malixTransactionalCloud);
 // A fresh tab has no verified in-memory plan while offline, even if a
 // different tab has a verified session and persisted food data.
 const beforeCold=(await durable(p)).raw;
 await c.setOffline(true);await tab.waitForFunction(()=>navigator.onLine===false);
 const offlineRestart=await getCode(tab,'restart');
 assert.equal(offlineRestart.ok,false);
 assert.equal(await tab.evaluate(()=>malixActiveStorage.ready()),false);
 assert.equal(await tab.evaluate(()=>malixHasKitchenAccess()),false);
 assert.deepEqual((await durable(p)).raw,beforeCold);
 await c.setOffline(false);assert.equal(await call(tab,'restart'),'active');
 console.log('4B7C3 PASS fresh offline tab requires new verification and retains existing durable data');
 const formTab=tab.locator('#plusStockForm');
 await tab.locator('[data-plus-stock-form-toggle]').click();await formTab.locator('[name=item]').fill('Gammalt flikutkast');await formTab.locator('[name=kind]').selectOption('raw');await formTab.locator('[name=amount]').fill('1 kg');
 await p.evaluate(()=>malixRenderSmartKitchen('stock'));await p.locator('[data-plus-stock-form-toggle]').click();await form.locator('[name=item]').fill('Nyare flik');await form.locator('[name=kind]').selectOption('raw');await form.locator('[name=amount]').fill('1 kg');
 await form.locator('button').click();await expect(statusBox).toContainText('Varan är sparad');
 await formTab.locator('button').click();await expect(tab.locator('#plusKitchenStatus')).toContainText('Uppgifterna har ändrats');
 await expect(formTab.locator('[name=item]')).toHaveValue('Gammalt flikutkast');
 assert.ok(!JSON.parse((await durable(p)).raw[kk]).stock.some(x=>x.item==='Gammalt flikutkast'));
 await tab.close();assert.equal(await call(p,'synchronize'),'synced');
 console.log('4B7C3 PASS actual stale same-origin tab kitchen form retains its draft without overriding newer data');
 // Independent device contexts preserve entire conflicting kitchen versions.
 const dc=await context(),dp=await open(dc);
 assert.equal(await call(dp,'signIn',b.email,password),'active');
 async function fillKitchen(page,name){
   await page.evaluate(()=>malixRenderSmartKitchen('stock'));
   const f=page.locator('#plusStockForm');
   if(!(await f.isVisible()))await page.locator('[data-plus-stock-form-toggle]').click();
   await f.locator('[name=item]').fill(name);await f.locator('[name=kind]').selectOption('raw');await f.locator('[name=amount]').fill('1 kg');
   await f.locator('button').click();await expect(page.locator('#plusKitchenStatus')).toContainText('Varan är sparad');
 }
 await c.setOffline(true);await dc.setOffline(true);
 await fillKitchen(p,'Enhet A');await fillKitchen(dp,'Enhet B');
 const deviceB=(await durable(dp)).raw;
 await c.setOffline(false);assert.equal(await call(p,'synchronize'),'synced');
 await dc.setOffline(false);assert.equal(await call(dp,'synchronize'),'conflict');
 assert.deepEqual((await durable(dp)).raw,deviceB);
 assert.ok(JSON.parse((await row('malix_4b5_state',b.id,b.token)).state[kk]).stock.some(x=>x.item==='Enhet A'));
 await dc.close();
 console.log('4B7C3 PASS two actual independent device kitchen forms diverge offline and conflict preserves both entire versions');
 await c.setOffline(true);await fillKitchen(p,'Osynkad före indragning');
 const offlineAccepted=(await durable(p)).raw;
 const revoked=await req('/rest/v1/user_plus_entitlements?user_id=eq.'+b.id,{key:admin,method:'DELETE'});assert.ok(revoked.ok);
 await c.setOffline(false);
 await call(p,'refreshKitchenPlan');assert.equal(await p.evaluate(()=>malixHasKitchenAccess()),false);
 assert.deepEqual((await durable(p)).raw,offlineAccepted);
 assert.equal(await call(p,'synchronize'),'synced');
 assert.equal((await row('malix_4b5_state',b.id,b.token)).state[kk],offlineAccepted[kk]);
 const beforeRevoke=(await durable(p)).raw;
 const blocked=await p.evaluate(async k=>{const a=malixActiveStorage.read(k),t=malixActiveStorage.token(a);a.stock.push({id:'denied',item:'Denied',amount:'1 st',place:'Kyl'});try{await malixActiveStorage.saveManualKitchen(a,t);return 'incorrect-success'}catch(e){return e.code}},kk);
 assert.equal(blocked,'food-entitlement');assert.deepEqual((await durable(p)).raw,beforeRevoke);assert.equal(await p.evaluate(()=>malixHasKitchenAccess()),false);
 console.log('4B7C3 PASS real entitlement revocation during active session prevents manual kitchen write');
 // Account change must remove the old recipe controls. The new verified
 // FREE account can register a recipe without touching its kitchen.
 await p.evaluate(()=>{window.recipes=[{id:'synthetic-free-cook',name:'Syntetisk fri måltid',servings:2,ingredients:['100 g Potatis']}];MalixRecipeCookedActions.mountCookedActions('synthetic-free-cook')});
 await expect(p.locator('[data-recipe-cooked-actions]')).toHaveCount(1);
 const bFinal=(await row('malix_4b5_state',b.id,b.token)).state;
 const aBefore=(await row('malix_4b5_state',a.id,a.token)).state;
 assert.equal(await call(p,'signOut'),'signed-out');await expect(p.locator('[data-recipe-cooked-actions]')).toHaveCount(0);
 assert.equal(await call(p,'signIn',a.email,password),'active');
 assert.deepEqual((await durable(p)).raw,aBefore);
 await p.evaluate(()=>MalixRecipeCookedActions.mountCookedActions('synthetic-free-cook'));
 p.removeAllListeners('dialog');p.on('dialog',dlg=>dlg.type()==='prompt'?dlg.accept('Lunch'):dlg.accept());
 await cookButton.click();await expect(cookStatus).toContainText('Lagat ✓');
 const freeCook=(await durable(p)).raw;
 assert.equal(freeCook[kk],aBefore[kk]);assert.equal(freeCook[DAY],aBefore[DAY]);
 const freeRow=JSON.parse(freeCook[ck])[0];assert.equal(freeRow.leftoverPortions,0);
 assert.equal(JSON.parse(freeCook[mk])[0].operationId,freeRow.operationId);
 assert.equal(await call(p,'synchronize'),'synced');
 assert.deepEqual((await row('malix_4b5_state',b.id,b.token)).state,bFinal);
 console.log('4B7C3 PASS verified account change removes prior recipe controls and FREE cooking leaves both kitchens intact');
 await c.close();
}

async function runFoodPlanning(){
 await new Promise((res,rej)=>server.listen(0,'127.0.0.1',res).once('error',rej));origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch();
 const rk='malix-user-recipes-v1',wk='malix-week-plan-v1',kk='malix-smart-kitchen-v1';
 const oldRecipe={id:'user-recipe-old',schemaVersion:1,name:'Tidigare eget recept',language:'sv',tags:[],ingredients:[{rawText:'100 g Potatis',ingredientId:'potatis',amount:100,unit:'g',unknown:7}],steps:['Koka'],servings:2,source:{kind:'user-created'},media:[],createdAt:'2026-10-01T10:00:00Z',updatedAt:'2026-10-01T10:00:00Z',unknown:9};
 const oldPlan={id:'old-plan',date:d,meal:'Lunch',kind:'text',name:'Tidigare plan',unknown:8};
 const raw={...original,[rk]:JSON.stringify([oldRecipe]),[wk]:JSON.stringify([oldPlan]),[kk]:JSON.stringify({stock:[{id:'raw-potatis',item:'Potatis',ingredientId:'potatis',kind:'raw',amount:'350 g',place:'Skafferi'},{id:'rest',item:'Syntetisk rest',kind:'leftover',amount:'2 portion',place:'Kyl'}],shopping:[],unknown:5})};
 const a=await newFixture('planning-plus',raw),b=await newFixture('planning-free',original);
 await json(await req('/rest/v1/user_plus_entitlements',{key:admin,method:'POST',body:{user_id:a.id},prefer:'return=representation'}),'synthetic plus setup');
 const {c,p}=await startFixture(a);p.on('dialog',dlg=>dlg.accept());
 await expect(p.locator('#userRecipeResults')).toContainText('Tidigare eget recept');
 await p.locator('[data-user-new]').click();const form=p.locator('#userRecipeForm');
 await form.locator('[name=name]').fill('Syntetisk potatisgryta');
 await form.locator('[name=servings]').fill('2');
 await form.locator('[name=ingredients]').fill('500 g Potatis');
 await form.locator('[name=steps]').fill('Koka potatisen');
 await c.setOffline(true);
 await form.locator('button[type=submit]').click();await expect(p.locator('#userRecipeResults')).toContainText('Syntetisk potatisgryta');
 const newRaw=(await durable(p)).raw,created=JSON.parse(newRaw[rk])[0],id=created.id;
 assert.deepEqual(JSON.parse(newRaw[rk])[1],oldRecipe);assert.equal(newRaw[wk],raw[wk]);assert.equal(newRaw[kk],raw[kk]);assert.equal(await p.evaluate(k=>localStorage.getItem(k),rk),null);
 console.log('4B7C4 PASS actual own-recipe form saves offline with exact older data retained');
 await p.locator('[data-user-open="'+id+'"]').click();await expect(p.locator('#recipeDetail')).toContainText('Syntetisk potatisgryta');
 await p.locator('[data-user-edit="'+id+'"]').click();await form.locator('[name=tags]').fill('middag');
 const beforeAbort=(await durable(p)).raw;
 await p.evaluate(()=>{const original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const result=original.apply(this,args);if(this.name==='records'&&args[1]==='active'){IDBObjectStore.prototype.put=original;this.transaction.abort()}return result}});
 await form.locator('button[type=submit]').click();await expect(form.locator('[data-user-status]')).toContainText('Uppgifterna kunde inte sparas');
 await expect(form.locator('[name=tags]')).toHaveValue('middag');assert.deepEqual((await durable(p)).raw,beforeAbort);
 await form.locator('button[type=submit]').click();await expect(p.locator('#userRecipeForm')).toHaveCount(0);
 assert.deepEqual(JSON.parse((await durable(p)).raw[rk])[0].tags,['middag']);
 console.log('4B7C4 PASS actual own-recipe edit abort retains draft and retry commits once');
 const nutrition=await p.evaluate(async id=>MalixUserRecipes.updateIngredientNutrition(id,0,{nutritionGrams:500}),id);assert.equal(nutrition.saved,true);
 assert.equal(JSON.parse((await durable(p)).raw[rk])[0].ingredients[0].nutritionGrams,500);
 console.log('4B7C4 PASS existing nutrition update preserves own recipe and unrelated data with verified PLUS');
 const addButton=p.locator('[data-week-add]').first(),date=await addButton.getAttribute('data-week-add');
 await addButton.click();const plan=p.locator('[data-week-form]');
 await plan.locator('[name=kind]').selectOption('recipe');await plan.locator('[name=recipeId]').selectOption(id);
 await plan.locator('[name=servings]').fill('4');await plan.locator('button[type=submit]').click();await expect(p.locator('[data-week-status]')).toHaveText('Planeringen är sparad.');
 const planned=(await durable(p)).raw,entry=JSON.parse(planned[wk]).find(x=>x.recipeId===id);assert.equal(entry.servings,4);assert.deepEqual(JSON.parse(planned[wk]).find(x=>x.id===oldPlan.id),oldPlan);
 assert.equal(planned[kk],raw[kk]);assert.equal(planned['malix-meals'],raw['malix-meals']);
 await p.locator('[data-week-edit="'+entry.id+'"]').click();await plan.locator('[name=meal]').selectOption('Lunch');await plan.locator('button[type=submit]').click();await expect(p.locator('[data-week-editor] form')).toHaveCount(0);
 assert.equal(JSON.parse((await durable(p)).raw[wk]).find(x=>x.id===entry.id).meal,'Lunch');
 console.log('4B7C4 PASS actual planning selects saved own recipe and edits without reserving or debiting stock');
 await p.locator('[data-week-calculate]').click();await expect(p.locator('[data-week-preview]')).toContainText('Saknas 650 g');
 await p.locator('[data-week-transfer]').click();await expect(p.locator('[data-week-status]')).toContainText('Inköpslistan är uppdaterad.');
 let kitchen=JSON.parse((await durable(p)).raw[kk]);assert.deepEqual(kitchen.stock,JSON.parse(raw[kk]).stock);assert.equal(kitchen.shopping.length,1);assert.equal(kitchen.shopping[0].requestedAmount,'650 g');assert.equal(kitchen.unknown,5);
 await p.locator('[data-week-calculate]').click();await p.locator('[data-week-transfer]').click();await expect(p.locator('[data-week-status]')).toContainText('Inga nya inköpsposter.');
 assert.equal(JSON.parse((await durable(p)).raw[kk]).shopping.length,1);
 console.log('4B7C4 PASS actual scaled weekly shopping transfer preserves stock and avoids duplicate entries');
 await p.locator('[data-week-add="'+date+'"]').click();await plan.locator('[name=kind]').selectOption('leftover');await plan.locator('[name=stockId]').selectOption('rest');await plan.locator('button[type=submit]').click();await expect(p.locator('[data-week-editor] form')).toHaveCount(0);
 const rest=JSON.parse((await durable(p)).raw[wk]).find(x=>x.stockId==='rest');assert.ok(rest);
 await p.locator('[data-week-delete="'+rest.id+'"]').click();await expect(p.locator('[data-week-delete="'+rest.id+'"]')).toHaveCount(0);
 assert.deepEqual(JSON.parse((await durable(p)).raw[kk]).stock,JSON.parse(raw[kk]).stock);
 await c.setOffline(false);assert.equal(await call(p,'synchronize'),'synced');
 const aState=(await row('malix_4b5_state',a.id,a.token)).state;for(const k of [rk,wk,kk])assert.equal(aState[k],(await durable(p)).raw[k]);
 console.log('4B7C4 PASS leftover planning and removal have no stock effects; offline changes sync exact data');
 // Same-origin stale editor after another legitimate save.
 const ev=p.waitForEvent('popup');await p.evaluate(()=>window.open(location.href,'_blank'));const tab=await ev;await tab.waitForFunction(()=>window.malixTransactionalCloud);
 assert.equal(await call(tab,'restart'),'active');
 await tab.locator('[data-user-new]').click();await tab.locator('#userRecipeForm [name=name]').fill('Gammalt utkast');await tab.locator('#userRecipeForm [name=ingredients]').fill('100 g Potatis');await tab.locator('#userRecipeForm [name=steps]').fill('Koka');
 await p.locator('[data-week-add]').first().click();await plan.locator('[name=name]').fill('Nyare plan');await plan.locator('button[type=submit]').click();await expect(p.locator('[data-week-editor] form')).toHaveCount(0);
 await tab.locator('#userRecipeForm button[type=submit]').click();await expect(tab.locator('[data-user-status]')).toContainText('Uppgifterna har ändrats');await expect(tab.locator('#userRecipeForm [name=name]')).toHaveValue('Gammalt utkast');
 assert.ok(!JSON.parse((await durable(p)).raw[rk]).some(x=>x.name==='Gammalt utkast'));await tab.close();
 assert.equal(await call(p,'synchronize'),'synced');
 console.log('4B7C4 PASS stale same-origin editor keeps draft and cannot overwrite a newer revision');
 // Divergence on two independent devices: preserve both whole versions.
 const dc=await context(),dp=await open(dc);assert.equal(await call(dp,'signIn',a.email,password),'active');
 async function planText(page,name){await page.locator('[data-week-add]').first().click();const f=page.locator('[data-week-form]');await f.locator('[name=name]').fill(name);await f.locator('button[type=submit]').click();await expect(page.locator('[data-week-editor] form')).toHaveCount(0)}
 await c.setOffline(true);await dc.setOffline(true);await planText(p,'Plan enhet A');await planText(dp,'Plan enhet B');
 const deviceB=(await durable(dp)).raw;await c.setOffline(false);assert.equal(await call(p,'synchronize'),'synced');await dc.setOffline(false);assert.equal(await call(dp,'synchronize'),'conflict');assert.deepEqual((await durable(dp)).raw,deviceB);await dc.close();
 console.log('4B7C4 PASS independent offline planning versions preserve conflict copies');
 // Entitlement revocation preserves existing data and account switch clears UI.
 await req('/rest/v1/user_plus_entitlements?user_id=eq.'+a.id,{key:admin,method:'DELETE'});await call(p,'refreshKitchenPlan');
 assert.equal(await p.evaluate(()=>malixHasKitchenAccess()),false);await expect(p.locator('[data-week-calculate]')).toBeHidden();
 const beforeRevoke=(await durable(p)).raw;await p.locator('[data-week-add]').first().click();await expect(plan.locator('[name=kind] option[value=leftover]')).toHaveCount(0);
 assert.deepEqual((await durable(p)).raw,beforeRevoke);
 await p.locator('[data-user-new]').click();await form.locator('[name=name]').fill('Privat utkast');
 assert.equal(await call(p,'signOut'),'signed-out');await expect(p.locator('#userRecipeForm')).toHaveCount(0);await expect(p.locator('[data-week-form]')).toHaveCount(0);
 assert.equal(await call(p,'signIn',b.email,password),'legacy');assert.equal(await migrateWhenIdle(p,b),'active');
 assert.equal((await durable(p)).raw[rk],undefined);assert.equal((await durable(p)).raw[wk],undefined);
 await expect(p.locator('#userRecipeResults')).not.toContainText('Syntetisk potatisgryta');
 assert.deepEqual((await row('malix_4b5_state',a.id,a.token)).state,beforeRevoke);
 console.log('4B7C4 PASS revoked PLUS and verified account change preserve data and clear old drafts');
 await c.close();
 await verifyPlanningReview();
}

async function verifyPlanningReview(){
 // A separate synthetic account and source snapshot for the three reviewer
 // cases. Keep the nine original planning checks intact.
 const rk='malix-user-recipes-v1',wk='malix-week-plan-v1',kk='malix-smart-kitchen-v1',fk='malix-recipe-favorites-v1',mk='malix-meals',ck='malix-cooked-recipes';
 const id='user-recipe-review-target',createdAt='2026-10-01T10:00:00Z';
 const target={id,schemaVersion:1,name:'Syntetiskt granskningsrecept',language:'sv',tags:['middag'],ingredients:[{rawText:'1 st Potatis',ingredientId:'potatis',amount:1,unit:'st',unknown:7},{rawText:'100 g Potatis',ingredientId:'potatis',amount:100,unit:'g',unknown:8}],steps:['Koka'],servings:2,source:{kind:'user-created'},media:[],createdAt,updatedAt:createdAt,unknown:9};
 const keep={...target,id:'user-recipe-review-keep',name:'Annat eget recept'};
 const olderPlan={id:'review-plan-old',date:d,meal:'Lunch',kind:'text',name:'Äldre plan',unknown:8};
 const meal={meal:'Lunch',food:target.name,portion:'',taste:'',satiety:'',date:new Date(d+'T12:00:00').toISOString(),recipeId:id,unknown:7,items:[{id:'review-item',kind:'recipe',source:'user-recipe',text:target.name,recipeId:id,extra:42}]};
 const cooked={id:'review-cooked',recipeId:id,name:target.name,date:new Date(d+'T12:00:00').toISOString(),unknown:8};
 const raw={...original,[rk]:JSON.stringify([target,keep]),[wk]:JSON.stringify([olderPlan]),[fk]:JSON.stringify([{recipeId:id,createdAt,unknown:5},{recipeId:keep.id,createdAt}]),[mk]:JSON.stringify([meal]),[ck]:JSON.stringify([cooked]),[kk]:JSON.stringify({stock:[{id:'review-potatis',item:'Potatis',ingredientId:'potatis',kind:'raw',amount:'350 g',place:'Skafferi'}],shopping:[],unknown:5})};
 const f=await newFixture('planning-review',raw);
 await json(await req('/rest/v1/user_plus_entitlements',{key:admin,method:'POST',body:{user_id:f.id},prefer:'return=representation'}),'synthetic plus setup');
 const {c,p}=await startFixture(f);
 const dialogs=[],answers=[];
 p.on('dialog',async dlg=>{dialogs.push({type:dlg.type(),message:dlg.message()});if(dlg.type()==='prompt'){const answer=answers.shift();if(answer===undefined)await dlg.dismiss();else await dlg.accept(answer)}else await dlg.accept()});
 const snapshot=async()=>(await durable(p)).raw;
 const unchangedExcept=(before,after,key)=>assert.deepEqual(Object.fromEntries(Object.entries(after).filter(([k])=>k!==key)),Object.fromEntries(Object.entries(before).filter(([k])=>k!==key)));
 const readRecipe=async()=>JSON.parse((await snapshot())[rk]).find(r=>r.id===id);
 const openTarget=async()=>{await p.locator('[data-user-open="'+id+'"]').click();await expect(p.locator('#recipeDetail [data-user-recipe-id]')).toHaveAttribute('data-user-recipe-id',id)};
 const syncExact=async()=>{assert.equal(await call(p,'synchronize'),'synced');assert.deepEqual((await row('malix_4b5_state',f.id,f.token)).state,await snapshot())};
 try{
  // G4B7C-04. Move via the existing date field; compare whole snapshots.
  const dayButtons=p.locator('[data-week-add]');await expect(dayButtons).toHaveCount(7);
  const from=await dayButtons.nth(1).getAttribute('data-week-add'),to=await dayButtons.nth(4).getAttribute('data-week-add');assert.notEqual(from,to);
  await dayButtons.nth(1).click();const form=p.locator('[data-week-form]');
  await form.locator('[name=kind]').selectOption('recipe');await form.locator('[name=recipeId]').selectOption(id);
  await form.locator('[name=servings]').fill('3');await form.locator('button[type=submit]').click();await expect(p.locator('[data-week-status]')).toHaveText('Planeringen är sparad.');
  const beforeMove=await snapshot(),oldRows=JSON.parse(beforeMove[wk]),entry=oldRows.find(r=>r.recipeId===id);assert.equal(entry.date,from);
  await p.locator('[data-week-edit="'+entry.id+'"]').click();await form.locator('[name=date]').fill(to);
  await form.locator('button[type=submit]').click();await expect(p.locator('[data-week-editor] form')).toHaveCount(0);await expect(p.locator('[data-week-status]')).toHaveText('Planeringen är sparad.');
  const moved=await snapshot(),movedRows=JSON.parse(moved[wk]);assert.deepEqual(movedRows,oldRows.map(r=>r.id===entry.id?{...r,date:to}:r));unchangedExcept(beforeMove,moved,wk);
  await expect(p.locator('[data-week-edit="'+entry.id+'"]')).toHaveCount(1);
  await expect(p.locator('[data-week-add="'+to+'"]').locator('..')).toContainText(target.name);
  await expect(p.locator('[data-week-add="'+from+'"]').locator('..')).not.toContainText(target.name);
  await syncExact();
  console.log('G4B7C-04 PASS actual date move preserves identity, serving count, recipe reference, other plan rows, stock and history; exact cloud state');

  // G4B7C-05. Actual existing recipe controls and both real prompt
  // sequences; use the repository's local SLV data, not a mocked result.
  assert.equal(await p.evaluate(()=>malixHasKitchenAccess()),true);
  await openTarget();const details=p.locator('[data-recipe-nutrition-v1] details');
  await expect(details).toHaveCount(1);
  const expand=async()=>{if(!await details.evaluate(el=>el.open))await details.locator('summary').click()};
  await expand();const beforeLink=await snapshot();
  const expectedFood=await p.evaluate(()=>{const data=MalixNutritionDataV1,food=data.search('Potatis',8)[0];return food?{foodNumber:food.foodNumber,name:food.name,version:data.datasetVersion}:null});assert.ok(expectedFood);
  let count=dialogs.length;answers.push('Potatis','1');await details.locator('[data-recipe-nutrition-link="0"]').click();
  await expect.poll(()=>dialogs.length).toBe(count+2);assert.equal(answers.length,0);
  assert.match(dialogs[count].message,/Sök i Livsmedelsverkets/);assert.match(dialogs[count+1].message,/Välj exakt livsmedel/);assert.ok(dialogs[count+1].message.includes(expectedFood.name));
  await expect(details).toContainText('Kopplat: '+expectedFood.name+' · SLV '+expectedFood.foodNumber);
  const linked=await snapshot(),linkedRecipe=await readRecipe();assert.deepEqual(linkedRecipe.ingredients[0],{...target.ingredients[0],nutritionRef:{source:'livsmedelsverket',foodNumber:expectedFood.foodNumber,sourceVersion:String(expectedFood.version)}});assert.deepEqual(linkedRecipe.ingredients[1],target.ingredients[1]);assert.deepEqual(JSON.parse(linked[rk]).find(r=>r.id===keep.id),keep);unchangedExcept(beforeLink,linked,rk);
  await expand();count=dialogs.length;answers.push('125');await details.locator('[data-recipe-nutrition-grams="0"]').click();
  await expect.poll(()=>dialogs.length).toBe(count+1);assert.match(dialogs[count].message,/faktiska vikten i gram/);assert.equal(answers.length,0);
  await expect(details).toContainText('125 g');await expect(details.locator('[data-recipe-nutrition-grams="0"]')).toHaveCount(0);
  const weighed=await snapshot(),weighedRecipe=await readRecipe();assert.deepEqual(weighedRecipe.ingredients[0],{...linkedRecipe.ingredients[0],nutritionGrams:125});assert.deepEqual(weighedRecipe.ingredients[1],target.ingredients[1]);assert.deepEqual(JSON.parse(weighed[rk]).find(r=>r.id===keep.id),keep);unchangedExcept(linked,weighed,rk);
  await syncExact();
  await p.reload();await p.waitForFunction(()=>window.malixTransactionalCloud);assert.equal(await call(p,'restart'),'active');assert.deepEqual(await snapshot(),weighed);
  await openTarget();await expect(details).toContainText('Kopplat: '+expectedFood.name+' · SLV '+expectedFood.foodNumber);await expect(details).toContainText('125 g');
  await req('/rest/v1/user_plus_entitlements?user_id=eq.'+f.id,{key:admin,method:'DELETE'});await call(p,'refreshKitchenPlan');
  assert.equal(await p.evaluate(()=>malixHasKitchenAccess()),false);await expect(details).toHaveCount(0);assert.deepEqual(await snapshot(),weighed);
  console.log('G4B7C-05 PASS actual SLV search, selection, grams prompts and durable UI readback, unrelated ingredient intact, exact reload/cloud state and verified PLUS revocation');

  // G4B7C-03. Delete the same recipe while actual references exist.
  // A single real local transaction abort must leave every key unchanged.
  const beforeDelete=await snapshot(),deleteButton=p.locator('[data-user-delete="'+id+'"]');
  await expect(deleteButton).toBeVisible();count=dialogs.length;
  await p.evaluate(()=>{const original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const result=original.apply(this,args);if(this.name==='records'&&args[1]==='active'){IDBObjectStore.prototype.put=original;this.transaction.abort()}return result}});
  await deleteButton.click();await expect.poll(()=>dialogs.length).toBe(count+2);
  assert.equal(dialogs[count].type,'confirm');assert.match(dialogs[count].message,/Radera receptet/);
  assert.equal(dialogs[count+1].type,'alert');assert.match(dialogs[count+1].message,/Uppgifterna kunde inte sparas/);
  assert.deepEqual(await snapshot(),beforeDelete);await expect(deleteButton).toBeVisible();
  count=dialogs.length;await deleteButton.click();await expect(p.locator('[data-user-open="'+id+'"]')).toHaveCount(0);assert.equal(dialogs.length,count+1);
  const deleted=await snapshot();assert.deepEqual(JSON.parse(deleted[rk]),[keep]);unchangedExcept(beforeDelete,deleted,rk);
  assert.ok(JSON.parse(deleted[wk]).some(r=>r.id===entry.id&&r.recipeId===id&&r.date===to));assert.ok(JSON.parse(deleted[fk]).some(r=>r.recipeId===id));assert.equal(JSON.parse(deleted[mk])[0].recipeId,id);assert.equal(JSON.parse(deleted[ck])[0].recipeId,id);
  await expect(p.locator('[data-user-open="'+keep.id+'"]')).toHaveCount(1);await syncExact();
  await p.reload();await p.waitForFunction(()=>window.malixTransactionalCloud);assert.equal(await call(p,'restart'),'active');assert.deepEqual(await snapshot(),deleted);
  await expect(p.locator('[data-user-open="'+id+'"]')).toHaveCount(0);await expect(p.locator('[data-user-open="'+keep.id+'"]')).toHaveCount(1);
  await expect(p.locator('[data-week-edit="'+entry.id+'"]')).toHaveCount(1);
  console.log('G4B7C-03 PASS actual confirmed deletion abort and safe retry, only target removed, all reference keys preserved, exact reload/cloud state');
 }finally{await c.close()}
}


async function runRemainingFood(){
 await new Promise((res,rej)=>server.listen(0,'127.0.0.1',res).once('error',rej));origin='http://127.0.0.1:'+server.address().port;browser=await chromium.launch();
 const sk='malix-shopping-list-v1',kk='malix-smart-kitchen-v1',pk='malix-food-preferences-v1',mk='malix-meals',legacyKey='malix-day-finalized-'+d;
 const oldShop={id:'old-shopping',text:'Tidigare vara',done:false,source:'egen',createdAt:'2026-10-01T10:00:00Z',unknown:9};
 const oldStock={id:'old-stock',item:'200 g Potatis',amount:'500 g',place:'Skafferi',unknown:8},protectedStock={id:'protected',item:'100 g Skyddad identitet',amount:'100 g',place:'Kyl',kind:'raw',unknown:7},oldAuto={id:'old-auto',item:'2 st Äpple',requestedAmount:'2 st',unknown:6};
 const kitchen={stock:[oldStock,protectedStock],shopping:[oldAuto],unknown:5};
 const raw={...original,[sk]:JSON.stringify([oldShop]),[kk]:JSON.stringify(kitchen),[pk]:JSON.stringify({glutenFree:false,lactoseFree:false,unknown:8}),[FL]:JSON.stringify({[other]:{locked:true,unknown:7}}),[LK]:JSON.stringify({[other]:{lockedAt:'2026-10-02T10:00:00Z'}}),[legacyKey]:'true'};
 const a=await newFixture('remaining-free',raw),b=await newFixture('remaining-plus',raw);
 await json(await req('/rest/v1/user_plus_entitlements',{key:admin,method:'POST',body:{user_id:b.id},prefer:'return=representation'}),'synthetic plus setup');
 const snapshot=async p=>(await durable(p)).raw,unchanged=(before,after,k)=>assert.deepEqual(Object.fromEntries(Object.entries(after).filter(([x])=>x!==k)),Object.fromEntries(Object.entries(before).filter(([x])=>x!==k)));
 const sync=async(p,f)=>{assert.equal(await call(p,'synchronize'),'synced');assert.deepEqual((await row('malix_4b5_state',f.id,f.token)).state,await snapshot(p))};
 const abortNext=async p=>p.evaluate(()=>{const original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const result=original.apply(this,args);if(this.name==='records'&&args[1]==='active'){IDBObjectStore.prototype.put=original;this.transaction.abort()}return result}});
 const pick=async(p,date)=>{await p.evaluate(date=>{malixOpenFoodHistoryDate(date);document.querySelectorAll('#foodLog details').forEach(x=>x.open=true)},date);await p.waitForFunction(date=>window.malixSelectedDateKey===date,date)};
 const openShop=async p=>{await p.locator('#home [data-calm-open="foodHub"]').click();await p.locator('#foodHub [data-calm-open="freeShoppingList"]').click();await expect(p.locator('#freeShoppingList')).toHaveClass(/active-view/)};
 const {c,p}=await startFixture(a);p.on('dialog',dlg=>dlg.accept());
 try{
  await openShop(p);const input=p.locator('#freeShoppingInput'),status=p.locator('#freeShoppingStatus');
  await expect(p.locator('#freeShoppingItems')).toContainText(oldShop.text);const before=await snapshot(p);
  assert.equal(before[kk],raw[kk]);await c.setOffline(true);
  await input.fill('Syntetisk mjölk');await abortNext(p);await p.locator('#freeShoppingAdd').click();
  await expect(status).toContainText('Uppgifterna kunde inte sparas');await expect(input).toHaveValue('Syntetisk mjölk');assert.deepEqual(await snapshot(p),before);
  await p.locator('#freeShoppingAdd').click();await expect(status).toContainText('Tillagt');const created=JSON.parse((await snapshot(p))[sk]).find(x=>x.text==='Syntetisk mjölk');assert.ok(created);
  await input.fill('syntetisk mjölk');await p.locator('#freeShoppingAdd').click();await expect(status).toContainText('finns redan');
  await p.locator('[data-free-shop-check="'+created.id+'"]').check();await expect(status).toContainText('uppdaterad');
  assert.equal(JSON.parse((await snapshot(p))[sk]).find(x=>x.id===created.id).done,true);
  await p.locator('[data-free-shop-delete="'+created.id+'"]').click();await expect(status).toContainText('Borttaget');
  assert.deepEqual(JSON.parse((await snapshot(p))[sk]),[oldShop]);unchanged(before,await snapshot(p),sk);
  await input.fill('Sparad FREE-vara');await p.locator('#freeShoppingAdd').click();await expect(status).toContainText('Tillagt');await c.setOffline(false);await sync(p,a);
  const saved=await snapshot(p);await p.reload();await p.waitForFunction(()=>window.malixTransactionalCloud);assert.equal(await call(p,'restart'),'active');assert.deepEqual(await snapshot(p),saved);await openShop(p);await expect(p.locator('#freeShoppingItems')).toContainText('Sparad FREE-vara');assert.equal(await p.evaluate(k=>localStorage.getItem(k),sk),null);
  console.log('4B7C5 PASS actual FREE list add, duplicate check, durable abort/retry, checkbox and delete; exact kitchen unchanged and offline sync/reload');

  await pick(p,d);const lock=p.locator('#dayLockButton'),lockStatus=p.locator('#dayLockStatus');
  await expect(lock).toContainText('Lås upp');const beforeLock=await snapshot(p);
  await lock.click();await expect(lock).toContainText('Avsluta och lås');let after=await snapshot(p);
  assert.equal(JSON.parse(after[FL])[d].locked,false);assert.deepEqual(JSON.parse(after[FL])[other],JSON.parse(beforeLock[FL])[other]);unchanged(beforeLock,after,FL);
  await lock.click();await expect(lock).toContainText('Lås upp');await expect(p.locator('#mealForm button[type=submit]')).toBeDisabled();assert.equal(JSON.parse((await snapshot(p))[FL])[d].locked,true);
  const locked=await snapshot(p);await abortNext(p);await lock.click();await expect(lockStatus).toContainText('Uppgifterna kunde inte sparas');assert.deepEqual(await snapshot(p),locked);await expect(lock).toContainText('Lås upp');
  await lock.click();await expect(lock).toContainText('Avsluta och lås');await expect(p.locator('#mealForm button[type=submit]')).toBeEnabled();
  await pick(p,other);await lock.click();await expect(lock).toContainText('Avsluta och lås');await expect(p.locator('#mealForm button[type=submit]')).toBeDisabled();assert.equal((await snapshot(p))[LK],raw[LK]);assert.deepEqual(JSON.parse((await snapshot(p))[FL])[other],{locked:false,unknown:7});await sync(p,a);
  console.log('4B7C5 PASS actual food day lock/unlock, legacy marker override, abort/retry, meal disabled by either lock and time lock unchanged');

  const prefsBefore=await snapshot(p);await p.locator('#home [data-calm-open="settingsHub"]').click();await p.locator('#foodPreferences summary').click();await expect(p.locator('#glutenFreeChoice')).toBeEnabled();
  await p.locator('#glutenFreeChoice').check();await expect.poll(async()=>JSON.parse((await snapshot(p))[pk]).glutenFree).toBe(true);
  assert.deepEqual(JSON.parse((await snapshot(p))[pk]),{glutenFree:true,lactoseFree:false,unknown:8});unchanged(prefsBefore,await snapshot(p),pk);await sync(p,a);
  console.log('4B7C5 PASS actual preferences checkbox writes only preference key and keeps older fields');
 }finally{await c.close()}

 const {c:pc,p:pp}=await startFixture(b);const prompts=[],answers=[];
 pp.on('dialog',async dlg=>{prompts.push({type:dlg.type(),message:dlg.message()});if(dlg.type()==='prompt'){const answer=answers.shift();if(answer===undefined)await dlg.dismiss();else await dlg.accept(answer)}else if(dlg.type()==='confirm'&&/PLUS-listan|justera en lagerpost/.test(dlg.message()))await dlg.dismiss();else await dlg.accept()});
 try{
  await expect.poll(async()=>JSON.parse((await snapshot(pp))[kk]).stock[0].item).toBe('Potatis');
  const cleaned=await snapshot(pp),cleanKitchen=JSON.parse(cleaned[kk]);assert.deepEqual(cleanKitchen,{...kitchen,stock:[{...oldStock,item:'Potatis'},protectedStock],shopping:[{...oldAuto,item:'Äpple'}]});
  unchanged(raw,cleaned,kk);await sync(pp,b);
  console.log('4B7C5 PASS automatic legacy kitchen name cleanup changes names only, preserves identity-tagged rows and exact cloud state; free account untouched');

  await pick(pp,d);await pp.locator('#dayLockButton').click();await expect(pp.locator('#dayLockButton')).toContainText('Avsluta och lås');
  await pp.locator('[data-simple-meal="Lunch"]').click();await pp.locator('#simpleFoodSearch').fill('Äpple');await pp.locator('[data-search-food="Äpple"]').click();
  await pp.locator('#foodQuantityAmount').fill('1');await pp.locator('#foodQuantityUnit').selectOption('st');await pp.locator('#foodQuantityForm button[type=submit]').click();
  const panel=pp.locator('#nutritionPlusDraft'),details=panel.locator('details');
  await expect(panel).toBeVisible();if(!await details.evaluate(x=>x.open))await details.locator('summary').click();await expect(panel.locator('[data-nutrition-link]')).toBeVisible();
  const expected=await pp.evaluate(()=>{const data=MalixNutritionDataV1,f=data.search('Äpple',8)[0];return f?{foodNumber:f.foodNumber,name:f.name,version:data.datasetVersion}:null});assert.ok(expected);
  const starting=await snapshot(pp),n=prompts.length;answers.push('Äpple','1');await panel.locator('[data-nutrition-link]').click();await expect.poll(()=>prompts.length).toBe(n+2);await expect(panel).toContainText('Kopplat: '+expected.name+' · SLV '+expected.foodNumber);
  if(!await details.evaluate(x=>x.open))await details.locator('summary').click();answers.push('125');await panel.locator('[data-nutrition-grams]').click();await expect(panel).toContainText('125 g');assert.deepEqual(await snapshot(pp),starting);
  await abortNext(pp);await pp.locator('#mealForm button[type=submit]').click();await expect(pp.locator('#mealSaved')).toContainText('Uppgifterna kunde inte sparas');assert.deepEqual(await snapshot(pp),starting);await expect(panel).toContainText('125 g');
  await pp.locator('#mealForm button[type=submit]').click();await expect(pp.locator('#mealSaved')).toContainText('Måltiden är sparad');const saved=await snapshot(pp),meals=JSON.parse(saved[mk]),item=meals[0].items[0];assert.deepEqual(item.nutritionRef,{source:'livsmedelsverket',foodNumber:expected.foodNumber,sourceVersion:expected.version});assert.equal(item.nutritionGrams,125);assert.equal(item.amount,'1');assert.equal(item.unit,'st');assert.equal(saved[kk],starting[kk]);await sync(pp,b);
  await pp.reload();await pp.waitForFunction(()=>window.malixTransactionalCloud);assert.equal(await call(pp,'restart'),'active');assert.deepEqual(await snapshot(pp),saved);await pick(pp,d);await pp.locator('#mealHistory [data-meal-edit="0"]').click();await expect(panel).toContainText('125 g');
  console.log('4B7C5 PASS actual meal nutrition search, selection, grams, transaction abort/draft retry and exact cloud/reload readback without new nutrition totals');
  // New nutrition must not be persisted after verified PLUS revocation;
  // previously committed nutrition references remain intact.
  if(!await details.evaluate(x=>x.open))await details.locator('summary').click();
  answers.push('Potatis','1');await panel.locator('[data-nutrition-link]').click();
  await expect(panel).not.toContainText('Kopplat: '+expected.name+' · SLV '+expected.foodNumber);
  await req('/rest/v1/user_plus_entitlements?user_id=eq.'+b.id,{key:admin,method:'DELETE'});await call(pp,'refreshKitchenPlan');await expect(panel).toBeHidden();
  const beforeRevoke=await snapshot(pp);await pp.locator('#mealForm button[type=submit]').click();await expect(pp.locator('#mealSaved')).toContainText('PLUS-behörigheten har ändrats');assert.deepEqual(await snapshot(pp),beforeRevoke);
  console.log('4B7C5 PASS verified entitlement revocation rejects changed nutrition draft without altering previously saved meal');
 }finally{await pc.close()}
 await continueFood();
 const grant=async id=>json(await req('/rest/v1/user_plus_entitlements',{key:admin,method:'POST',body:{user_id:id},prefer:'return=representation'}),'full-start upgrade from FREE to PLUS after source shutdown');
 // A boolean from the disposable auth database distinguishes a repeated
 // SDK cleanup request from a failed first logout. Never log session IDs.
 const sessionExists=({owner,session})=>{
  for(const id of [owner,session])assert.match(id,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i);
  const sql="select exists(select 1 from auth.sessions where user_id='"+owner+"' and id='"+session+"')";
  const r=require('node:child_process').spawnSync('psql',[db.href,'-XAt','-v','ON_ERROR_STOP=1','-c',sql],{encoding:'utf8'});
  assert.equal(r.status,0,'local session check');const result=r.stdout.trim();assert.ok(['t','f'].includes(result));return result==='t';
 };
 const revoke=async id=>{const result=await req('/rest/v1/user_plus_entitlements?user_id=eq.'+id,{key:admin,method:'DELETE'});assert.ok(result.ok)};
 await require('./full-food-start-4b7.cjs')({sessionExists,root,origin,documents,api,anon,sdk,browser,expect,newFixture,grant,revoke,call,durable,row,password,autoLogin,migrateWhenIdle,login,holdProfileResponse:action=>{holdResponse=action},waitHeld,release,
 recoveryTestFault:enabled=>{require('node:child_process').execFileSync('psql',[db.toString(),'-XqAt','-v','ON_ERROR_STOP=1','-c',enabled?
   "create function malix_4b6_private.test_recovery_failure() returns trigger language plpgsql as $test$ begin raise exception 'synthetic result insert failure'; end; $test$; create trigger test_recovery_failure before insert on malix_4b6_private.recovery_results for each row execute function malix_4b6_private.test_recovery_failure(); select to_json(true)":
   "drop trigger test_recovery_failure on malix_4b6_private.recovery_results; drop function malix_4b6_private.test_recovery_failure(); select to_json(true)"],{stdio:'pipe'});return true},
 recoveryTestCounts:receiptId=>{assert.match(receiptId,/^[0-9a-f-]{36}$/i);return gw.sql("select jsonb_build_object('originals',(select count(*) from malix_4b6_private.recovery_originals where preparation_id='"+receiptId+"'::uuid),'results',(select count(*) from malix_4b6_private.recovery_results where preparation_id='"+receiptId+"'::uuid))")},
 recoveryTestExpire:receiptId=>{assert.match(receiptId,/^[0-9a-f-]{36}$/i);return gw.sql("with changed as (update malix_4b6_private.recovery_confirmations set confirmed_at=now()-interval '3 minutes',expires_at=now()-interval '1 minute' where preparation_id='"+receiptId+"'::uuid returning id) select to_json(count(*)) from changed")}
 });
}

async function continueFood(){
 const kk='malix-smart-kitchen-v1',ik='malix-inventory-v1',mk='malix-meals',sk='malix-shopping-list-v1',pk='malix-food-preferences-v1';
 const now=new Date(),date=now.toISOString(),stock={id:'rest-synthetic',item:'Syntetisk soppa',place:'Kyl',amount:'2 portion',kind:'leftover',unknown:37};
 const old={name:'Provvara',unit:'g',location:'Kylskåp',quantity:50,extra:17};
 const raw={...original,[ik]:JSON.stringify([old]),[kk]:JSON.stringify({stock:[stock],shopping:[],extra:14}),
  [mk]:JSON.stringify([{meal:'Lunch',food:'Dagens testmat',date,taste:'😋 Väldigt gott'},{meal:'Middag',food:'Utan datum'},{meal:'Lunch',food:'Tidigare testmat',date:'2020-03-01T12:00:00Z'}]),
  'malix-cooked-recipes':JSON.stringify([{recipeId:'kyckling-ugn',date}]),[sk]:'[]',[pk]:JSON.stringify({glutenFree:false,lactoseFree:false,extra:9})};
 const f=await newFixture('continuation',raw);
 const grant=async()=>json(await req('/rest/v1/user_plus_entitlements',{key:admin,method:'POST',body:{user_id:f.id},prefer:'return=representation'}),'synthetic plus');
 await grant();
 const c=await context(),p=await c.newPage(),errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error('food page error',e.message)});
 p.on('dialog',dlg=>dlg.accept());
 const snapshot=async page=>(await durable(page)).raw;
 const sync=async()=>{assert.equal(await call(p,'synchronize'),'synced');assert.deepEqual((await row('malix_4b5_state',f.id,f.token)).state,await snapshot(p))};
 try{
  await p.goto(origin+'/continuation');await p.waitForFunction(()=>window.malixTransactionalCloud&&document.querySelector('#myTime'));
  assert.equal(await call(p,'signIn',f.email,password),'legacy');assert.equal(await migrateWhenIdle(p,f),'active');
  await p.waitForFunction(()=>malixActiveStorage.ready()&&malixHasKitchenAccess());
  assert.deepEqual(errors,[]);
  const menu=async()=>{await p.locator('#homeButton').click();await p.locator('#home [data-calm-open=foodHub]').click()};
  await menu();await p.locator('#foodHub [data-calm-open=foodToday]').click();
  for(const id of ['#foodTodayMeals','#homeMealStatus']){
   await expect(p.locator(id)).toContainText('Dagens testmat');
   await expect(p.locator(id)).not.toContainText(/Utan datum|Tidigare testmat/);
  }
  assert.equal(await p.evaluate(()=>window.malixFoodStorage===undefined&&localStorage.getItem('malix-meals')===null),true);
  assert.deepEqual(await snapshot(p),raw);
  console.log('4B7C5 PASS both actual overview panels read IDB only and exclude old and undated meals');
  await p.locator('#foodToday [data-food-history-open]').click();await expect(p.locator('#calendarDayDetail')).toContainText('Dagens testmat');
  await p.locator('[data-history-tab=food]').click();
  const dates=p.locator('[data-history-panel=food] > div').first().locator('button');
  await expect(dates).toHaveCount(2);await dates.last().click();await expect(p.locator('#calendarDayDetail')).toContainText('Tidigare testmat');
  await p.evaluate(()=>malixOpenFoodMonth());await expect(p.locator('#foodMonth')).toContainText('Dagens testmat');await expect(p.locator('#foodMonth')).not.toContainText('Utan datum');
  assert.deepEqual(await snapshot(p),raw);
  console.log('4B7C5 PASS actual calendar, compatibility history dates and optional month use the same meal records');
  await menu();await p.locator('#foodHub [data-calm-open=foodHelpHub]').click();await p.locator('#foodHelpHub [data-book=home]').click();
  await expect(p.locator('#foodHelpHub .book-results')).toContainText(stock.item);
  await p.locator('#foodHelpHub [data-choose]').click();await p.locator('#foodHelpHub [data-calm-open=finder]').click();
  await p.locator('[data-inspiration-mode=appreciated]').click();await expect(p.locator('#suggestions')).toContainText('Dagens testmat');
  assert.equal(await p.evaluate(()=>malixPreviouslyCookedIds().has('kyckling-ugn')),true);
  await p.locator('#ingredient [data-stock-place=Kyl]').click();await expect(p.locator('#ingredient [data-stock-choice]')).toContainText(stock.item);
  await p.locator('#leftovers [data-stock-place=Kyl]').click();await expect(p.locator('#leftovers [data-stock-choice]')).toContainText(stock.item);
  assert.deepEqual(await snapshot(p),raw);
  console.log('4B7C5 PASS home inspiration, previously cooked, appreciated meals and both PLUS stock choosers');
  await p.evaluate(()=>show('inventory'));
  const form=p.locator('#inventoryForm'),status=p.locator('#inventoryStatus'),name=form.locator('[name=name]');
  const add=async(page,text,n)=>{const f=page.locator('#inventoryForm');await f.locator('[name=name]').fill(text);await f.locator('[name=quantity]').fill(String(n));await f.locator('[name=unit]').selectOption('g');await f.locator('[type=submit]').click()};
  await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const result=put.apply(this,args);if(this.name==='records'&&args[1]==='active'){IDBObjectStore.prototype.put=put;this.transaction.abort()}return result}});
  await add(p,old.name,25);await expect(status).toContainText('Uppgifterna kunde inte sparas');await expect(name).toHaveValue(old.name);assert.deepEqual(await snapshot(p),raw);
  await form.locator('[type=submit]').click();await expect(status).toContainText('Sparat');
  const changed={...raw,[ik]:JSON.stringify([{...old,quantity:75}])};assert.deepEqual(await snapshot(p),changed);
  await add(p,'Testvara',3);await expect(p.locator('#inventoryList article')).toHaveCount(2);
  await p.locator('#inventoryList article').filter({hasText:'Testvara'}).locator('button').click();await expect(status).toContainText('Borttaget');
  assert.deepEqual(await snapshot(p),changed);await sync();
  console.log('4B7C5 PASS older inventory abort and retry, quantity merge, add and delete preserve metadata, modern stock and cloud state');
  await req('/rest/v1/user_plus_entitlements?user_id=eq.'+f.id,{key:admin,method:'DELETE'});await call(p,'refreshKitchenPlan');
  await expect(p.locator('#inventoryList')).toBeEmpty();await expect(form).toHaveJSProperty('inert',true);
  assert.equal(await p.evaluate(()=>malixGetKitchenStock().length),0);
  assert.equal(await p.evaluate(async k=>{try{await malixActiveStorage.mutateLegacyInventory({action:'delete',index:0},malixActiveStorage.capture(k));return 'unexpected'}catch(e){return e.code}},ik),'food-entitlement');
  await menu();await p.locator('#foodHub [data-calm-open=freeShoppingList]').click();await p.locator('#freeShoppingInput').fill('FREE under uppehåll');await p.locator('#freeShoppingAdd').click();
  await expect(p.locator('#freeShoppingStatus')).toContainText('Tillagt');
  const free=await snapshot(p);assert.deepEqual({...free,[sk]:raw[sk]},changed);await sync();
  await grant();await call(p,'refreshKitchenPlan');await expect(p.locator('#inventoryList')).toContainText('Provvara');assert.deepEqual(await p.evaluate(()=>malixGetKitchenStock()),[stock]);
  await p.reload();assert.equal(await call(p,'restart'),'active');await expect(p.locator('#inventoryList')).toContainText('Provvara');assert.deepEqual(await snapshot(p),free);
  assert.deepEqual(await p.evaluate(()=>malixGetKitchenStock()),[stock]);
  console.log('4B7C5 PASS PLUS revocation blocks inventory edits, FREE continues, both stocks survive reactivation, sync and reload');
  const log=()=>p.evaluate(()=>{window.malixRecipeLogDateKey='2020-03-01';window.malixRecipeLogMealType='Lunch';return malixAddRecipeToMealLog('Testrecept','synthetic-recipe')});
  assert.equal(await log(),true);assert.equal(await log(),false);
  const added=await snapshot(p);assert.deepEqual({...added,[mk]:free[mk]},free);const meals=JSON.parse(added[mk]);assert.equal(meals.length,4);assert.equal(meals[0].date.slice(0,10),'2020-03-01');assert.equal(meals[0].recipeId,'synthetic-recipe');assert.equal(meals[0].source,'receptbank');assert.deepEqual(meals.slice(1),JSON.parse(raw[mk]));
  await p.evaluate(d=>malixActiveStorage.setFoodDayLock(d,true,malixActiveStorage.capture('malix-food-day-locks-v1'),malixActiveStorage.capture('malix-day-finalized-'+d)),'2020-03-01');
  const locked=await snapshot(p);await p.evaluate(()=>{window.malixRecipeLogDateKey='2020-03-01';return malixAddRecipeToMealLog('Ska stoppas','other')});assert.deepEqual(await snapshot(p),locked);await sync();
  console.log('4B7C5 PASS explicit legacy recipe meal preserves original date, deduplicates and respects food lock without stock deductions');
  const ev=p.waitForEvent('popup');await p.evaluate(()=>{window.open(location.href,'_blank')});const tab=await ev;await tab.waitForFunction(()=>window.malixTransactionalCloud);
  assert.equal(await call(tab,'restart'),'active');
  for(const key of [sk,pk,ik,FL]){
   const token=await p.evaluate(async k=>{await malixActiveStorage.refresh();return malixActiveStorage.capture(k)},key);
   const write=(page,n)=>page.evaluate(async({key,token,n,sk,pk,ik})=>{
    const db=malixActiveStorage;
    try{
     if(key===sk)await db.mutateFreeShopping({action:'add',items:['Flik '+n],source:'egen'},token);
     else if(key===pk)await db.setFoodPreferences({glutenFree:n===1,lactoseFree:n===2},token);
     else if(key===ik)await db.mutateLegacyInventory({action:'add',name:'Provvara',quantity:n,location:'Kylskåp',unit:'g'},token);
     else {const day='2020-04-0'+n;await db.setFoodDayLock(day,true,token,{...token,key:'malix-day-finalized-'+day,raw:null})}
     return 'ok';
    }catch(e){return e.code}
   },{key,token,n,sk,pk,ik});
   const before=await snapshot(p),result=await Promise.all([write(p,1),write(tab,2)]);
   assert.deepEqual([...result].sort(),['ok','stale']);const winner=result.indexOf('ok')+1;
   const after=await snapshot(p);assert.deepEqual({...after,[key]:before[key]},before);
   const data=JSON.parse(after[key]);
   if(key===sk)assert.deepEqual(data.map(x=>x.text),['FREE under uppehåll','Flik '+winner]);
   if(key===pk)assert.deepEqual(data,{glutenFree:winner===1,lactoseFree:winner===2,extra:9});
   if(key===ik)assert.deepEqual(data,[{...old,quantity:75+winner}]);
   if(key===FL){assert.equal(data['2020-04-0'+winner].locked,true);assert.equal(Object.keys(data).length,2)}
   console.log('4B7C5 PASS two tabs from same revision, one durable winner and one stale rejection '+key);
  }
  await tab.close();await sync();
  const dc=await context(),dp=await dc.newPage();
  try{
   await dp.goto(origin+'/continuation');assert.equal(await call(dp,'signIn',f.email,password),'active');
   await c.setOffline(true);await dc.setOffline(true);
   for(const [page,n] of [[p,11],[dp,22]]){await page.evaluate(()=>show('inventory'));await add(page,old.name,n);await expect(page.locator('#inventoryStatus')).toContainText('Sparat')}
   const ra=await snapshot(p),rb=await snapshot(dp);assert.notEqual(ra[ik],rb[ik]);await c.setOffline(false);await sync();
   await dc.setOffline(false);assert.equal(await call(dp,'synchronize'),'conflict');const conflict=await call(dp,'conflict');
   assert.equal(conflict.local[ik],rb[ik]);assert.equal(conflict.remote[ik],ra[ik]);assert.deepEqual(await snapshot(dp),rb);
   console.log('4B7C5 PASS separate devices preserve both divergent offline inventory quantities on reconnect');
  }finally{await dc.close()}
  await p.evaluate(()=>malixOpenFoodMonth());await call(p,'suspend');
  for(const id of ['#foodTodayMeals','#homeMealStatus','#calendarDayDetail','#foodMonth','#inventoryList','#suggestions','#foodHelpHub .book-page','#ingredient','#leftovers'])await expect(p.locator(id)).not.toContainText(/Dagens testmat|Provvara|Syntetisk soppa|Testrecept|Tidigare testmat/);
  assert.deepEqual(errors,[]);
  console.log('4B7C5 PASS session suspension clears personal history, inspiration, inventory and overview');
 }finally{await c.close()}
}

(process.env.MALIX_REMAINING_FOOD_ONLY==='1'?runRemainingFood():process.env.MALIX_PLANNING_ONLY==='1'?runFoodPlanning():process.env.MALIX_MEALS_ONLY==='1'?runFoodMeals():process.env.MALIX_FAVORITES_ONLY==='1'?runFoodFavorites():process.env.MALIX_LIFECYCLE_ONLY==='1'?runLifecycle():run()).catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(held)release();if(browser)await browser.close();server.close()});


