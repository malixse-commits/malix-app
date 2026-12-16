// Real browsers, synthetic fixtures only. Does not load the Malix application.
'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium,firefox,webkit,devices}=require(path.join(process.env.MALIX_TEST_TOOLS,'node_modules','@playwright','test'));
const profile=process.env.MALIX_BROWSER||'chromium',config={chromium:[chromium,{}],firefox:[firefox,{}],webkit:[webkit,{}],'android-emulated':[chromium,devices['Pixel 7']],'ios-emulated':[webkit,devices['iPhone 13']]}[profile];
assert.ok(config);
const source=fs.readFileSync(path.join(__dirname,'idb-prototype-4b4.js'),'utf8');
// Extract only the existing pure merge policy, never execute auth, cloud or app initialization.
const cloudSource=fs.readFileSync(path.join(__dirname,'../../cloud-sync.js'),'utf8'),startPolicy=cloudSource.indexOf('  const V1_KEY_MODE='),endPolicy=cloudSource.indexOf('  async function fingerprint(');
assert.ok(startPolicy>=0&&endPolicy>startPolicy);const policy=cloudSource.slice(startPolicy,endPolicy);const merge=new Function(policy+';return mergeSnapshotsV1')();
const server=http.createServer((req,res)=>{res.setHeader('Cache-Control','no-store');if(req.url==='/policy.js'){res.setHeader('Content-Type','text/javascript');return res.end('(()=>{'+policy+';window.syntheticMergePolicy=mergeSnapshotsV1})()')}if(req.url==='/prototype.js'){res.setHeader('Content-Type','text/javascript');return res.end(source)}res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><title>4B4 synthetic test only</title><script src="/policy.js"></script><script src="/prototype.js"></script>')});
const TIME='malix-my-time-v1',DAY='malix-my-day-v1',TL='malix-time-day-locks-v1',FL='malix-food-day-locks-v1',OWNER='malixLocalOwnerV1',META='malix-cloud-meta-v2',JOURNAL='malixSnapshotJournalV1',OLD='en-sak-i-taget-mat-reflections',d='2026-10-03';
const A={owner:'synthetic-A',session:'session-A-1',verified:true},B={owner:'synthetic-B',session:'session-B-1',verified:true},A2={...A,session:'session-A-2'};
const legacy={id:'legacy',type:'event',title:'Äldre <text> & "citat"',date:d,start:'09:00',end:'10:00',color:'red',extra:{keep:7}},old={type:'reflection',localDate:d,text:'Äldre rad',unknown:true},future={type:'future-record',metadata:[1,2]};
const raw={[TIME]:'  '+JSON.stringify([legacy,old,future])+'\n',[DAY]:JSON.stringify({[d]:{good:'Tidigare',foodReflection:{note:'Matstund',extra:8},unknown:[1,2]},'2026-10-02':{good:'Annan dag'}}),[TL]:'{}',[FL]:'{}','malix-future-v99':' {invalid json','malix-unknown-v1':'\u0000\r\n 😀  åäö \ud800','malix-day-finalized-2026-10-02':'true'};
const meta=JSON.stringify({userId:A.owner,lastSeenRemoteAt:'synthetic-remote-1',unknown:{keep:true}});
const seed={...raw,[OWNER]:A.owner,[META]:meta,[OLD]:'Ägarlös anteckning - får inte tilldelas'};
const time=(id,title=id)=>({kind:'time-add',date:d,id,title,start:'11:00',end:'12:00',color:'green'});
const day=(good)=>({kind:'day-patch',date:d,fields:{good}});
const food=(note)=>({kind:'food-patch',date:d,fields:{note}});
const lock={kind:'time-lock',date:d};
let browser,origin,seq=0;
const evaluate=(p,method,...args)=>p.evaluate(async ({method,args})=>{try{return {ok:true,value:await window.store[method](...args)}}catch(e){return {ok:false,code:e.code||e.name,message:e.message}}},{method,args});
const good=async(p,m,...a)=>{const r=await evaluate(p,m,...a);assert.ok(r.ok,m+' '+JSON.stringify(r));return r.value};
const bad=async(p,m,code,...a)=>{const r=await evaluate(p,m,...a);assert.equal(r.ok,false,m+' must reject');assert.equal(r.code,code,m+' '+JSON.stringify(r));return r};
const legacyRaw=p=>p.evaluate(()=>window.Malix4B4Synthetic.legacySnapshot());
const fullSource=p=>p.evaluate(()=>Object.fromEntries(Array.from({length:localStorage.length},(_,i)=>{const k=localStorage.key(i);return [k,localStorage.getItem(k)]})));
const log=(msg,details)=>console.log('CHECK '+profile+' '+msg+(details?' '+JSON.stringify(details):''));
async function addPage(c,name,options={}){
 const p=await c.newPage();await p.goto(origin);await p.evaluate(({name,options})=>{window.store=window.Malix4B4Synthetic.factory({name,mergePolicy:window.syntheticMergePolicy,...options})},{name,options});return p;
}
async function setup({source=seed,pages=1,preMigrate=false}={}){
 const name='malix-4b4-synthetic-'+(++seq),c=await browser.newContext({...config[1],serviceWorkers:'block'}),a=await addPage(c,name);
 await a.evaluate(s=>{for(const [k,v] of Object.entries(s))localStorage.setItem(k,v)},source);
 const ps=[a];for(let i=1;i<pages;i++)ps.push(await addPage(c,name));
 for(const p of ps)await p.waitForFunction(s=>Object.entries(s).every(([k,v])=>localStorage.getItem(k)===v),source);
 const initial=preMigrate?await good(a,'migrate',A,{quiescent:true}):null;
 return {name,c,a,ps,initial,source};
}
async function withSetup(fn,options){const t=await setup(options);try{await fn(t)}finally{await t.c.close()}}
const groups={
 async migration(){
  await withSetup(async({a})=>{
   const before=await fullSource(a);
   await bad(a,'migrate','legacy-writers-not-fenced',A);
   const v=await good(a,'migrate',A,{quiescent:true});
   assert.deepEqual(v.raw,raw);assert.equal(v.already,false);assert.deepEqual(await fullSource(a),before);
   const saved=await good(a,'mutate',A,v.token,[time('new',' Ny \n <text> & 😀 ')]);
   const again=await good(a,'migrate',A,{quiescent:true});assert.equal(again.already,true);assert.deepEqual(again.raw,saved.raw);assert.deepEqual(again.token,saved.token);
   const backup=await good(a,'exportBackup',A,saved.token);
   assert.deepEqual(backup.source.raw,raw);assert.equal(Object.hasOwn(backup.source,'ownerless'),false);assert.equal(Object.hasOwn(backup.state.raw,OLD),false);
   const rows=JSON.parse(saved.raw[TIME]);assert.deepEqual(rows.slice(0,3),[legacy,old,future]);assert.equal(rows.at(-1).title,' Ny \n <text> & 😀 ');assert.equal(saved.raw['malix-future-v99'],raw['malix-future-v99']);
   assert.deepEqual(await fullSource(a),before);
   log('migration preserves exact raw strings incl malformed unknown key, Unicode, whitespace; idempotent after writes');
  });
 },
 async ownership(){
  for(const [label,s,code,who] of [
   ['ownerless',{...raw,[OLD]:seed[OLD]},'legacy-owner-unverified',A],
   ['mismatch',{...seed,[OWNER]:B.owner},'legacy-owner-unverified',A],
   ['malformed meta',{...seed,[META]:'{bad'},'legacy-meta-invalid',A],
   ['pending journal',{...seed,[JOURNAL]:'{journal}'},'legacy-journal-pending',A],
   ['wrong verified user',seed,'legacy-owner-unverified',B],
   ['no verified session',seed,'unverified-session',{...A,verified:false}]
  ])await withSetup(async({a})=>{const before=await fullSource(a);await bad(a,'migrate',code,who,{quiescent:true});await bad(a,'read','no-active-state',A);assert.deepEqual(await fullSource(a),before);log('migration blocked '+label)},{source:s});
 },
 async malformed(){
  for(const [key,value,op,code] of [[TIME,'{broken',time('t'),'invalid-raw'],[TIME,'[1]',time('t'),'invalid-shape'],[DAY,'null',day('x'),'invalid-shape'],[DAY,'{broken',day('x'),'invalid-raw'],[TL,'[]',time('t'),'invalid-shape'],[DAY,JSON.stringify({[d]:{foodReflection:'unknown'}}),food('x'),'invalid-shape']])
   await withSetup(async({a})=>{const before=await fullSource(a),v=await good(a,'migrate',A,{quiescent:true});assert.equal(v.raw[key],value);await bad(a,'mutate',code,A,v.token,[op]);assert.deepEqual((await good(a,'read',A)).raw,v.raw);assert.deepEqual(await fullSource(a),before)},{source:{...seed,[key]:value}});
  log('six malformed/unknown typed structures copied unchanged; unsafe mutations rejected');
 },
 async migrationFaults(){
  for(const [fault,code] of [['abort','injected-abort'],['quota','quota'],['request-error','transaction-error']])
   await withSetup(async({a,name})=>{const before=await fullSource(a);await bad(a,'migrate',code,A,{quiescent:true,fault});await bad(a,'read','no-active-state',A);await a.reload();await a.evaluate(name=>window.store=window.Malix4B4Synthetic.factory({name}),name);await bad(a,'read','no-active-state',A);assert.deepEqual(await fullSource(a),before);assert.deepEqual((await good(a,'migrate',A,{quiescent:true})).raw,raw);assert.deepEqual(await fullSource(a),before)});
  log('migration rollback after real abort and real duplicate-key request error; injected quota abort; reload/retry exact');
 },
 async concurrentMigration(){
  await withSetup(async({a,ps})=>{
   const all=await Promise.all(ps.map(p=>good(p,'migrate',A,{quiescent:true})));
   assert.equal(all.filter(v=>!v.already).length,1);assert.ok(all.every(v=>v.token.epoch===all[0].token.epoch));for(const p of ps)assert.deepEqual((await good(p,'read',A)).raw,raw);
   assert.deepEqual(await fullSource(a),seed);
  },{pages:3});log('three simultaneous migration requests: one import, two idempotent reads');
 },
 async contention(){
  await withSetup(async({a,ps})=>{
   let v=await good(a,'read',A);
   for(let i=0;i<30;i++){
    const n=i%2?3:2,ops=ps.slice(0,n).map((_,j)=>time('round-'+i+'-'+j));
    const r=await Promise.all(ps.slice(0,n).map((p,j)=>evaluate(p,'mutate',A,v.token,[ops[j]])));
    assert.equal(r.filter(x=>x.ok).length,1);assert.equal(r.filter(x=>x.code==='stale').length,n-1);
    for(let j=0;j<n;j++)if(!r[j].ok){const fresh=await good(ps[j],'read',A);await good(ps[j],'mutate',A,fresh.token,[ops[j]])}
    v=await good(a,'read',A);const rows=JSON.parse(v.raw[TIME]);assert.deepEqual(rows.slice(0,3),[legacy,old,future]);for(const op of ops)assert.equal(rows.filter(x=>x.id===op.id).length,1);
   }
   assert.equal(JSON.parse(v.raw[TIME]).length,78);
  },{pages:3,preMigrate:true});log('30 rounds two/three tabs; stale transactions rejected; all 75 retries/commits retained exactly once');
 },
 async multiKey(){
  await withSetup(async({a,ps,initial,name})=>{
   const b=ps[1];const batch=[time('multi',' <text> '),day('D'),food('F')];
   await bad(a,'mutate','injected-abort',A,initial.token,batch,{fault:'abort'});assert.deepEqual(await good(a,'read',A),{token:initial.token,raw:initial.raw,base:initial.base,dirty:initial.dirty});
   await bad(a,'mutate','quota',A,initial.token,batch,{fault:'quota'});assert.deepEqual((await good(a,'read',A)).raw,raw);
   await bad(a,'mutate','transaction-error',A,initial.token,batch,{fault:'request-error'});assert.deepEqual((await good(a,'read',A)).raw,raw);
   const v=await good(a,'mutate',A,initial.token,batch);
   assert.equal(JSON.parse(v.raw[TIME]).at(-1).title,' <text> ');const x=JSON.parse(v.raw[DAY])[d];assert.equal(x.good,'D');assert.equal(x.foodReflection.note,'F');assert.equal(x.foodReflection.extra,8);assert.deepEqual(x.unknown,[1,2]);
   const r=await Promise.all([evaluate(a,'mutate',A,v.token,[day('D2')]),evaluate(b,'mutate',A,v.token,[food('F2')])]);assert.equal(r.filter(x=>x.ok).length,1);
   if(!r[0].ok)await good(a,'mutate',A,(await good(a,'read',A)).token,[day('D2')]);if(!r[1].ok)await good(b,'mutate',A,(await good(b,'read',A)).token,[food('F2')]);
   const fresh=await good(b,'read',A);assert.equal(JSON.parse(fresh.raw[DAY])[d].good,'D2');assert.equal(JSON.parse(fresh.raw[DAY])[d].foodReflection.note,'F2');
   await bad(b,'mutate','stale',A,null,[day('no token')]);
   await bad(b,'mutate','duplicate',A,fresh.token,[time('multi')]);assert.deepEqual((await good(b,'read',A)).raw,fresh.raw);
   await b.reload();await b.evaluate(name=>window.store=window.Malix4B4Synthetic.factory({name}),name);assert.deepEqual((await good(b,'read',A)).raw,fresh.raw);
  },{pages:2,preMigrate:true});log('atomic multi-key updates and rollback, food/day conflict, missing token and duplicate protection');
 },
 async locks(){
  await withSetup(async({a,ps,initial})=>{
   const b=ps[1];
   const r=await Promise.all([evaluate(a,'mutate',A,initial.token,[lock]),evaluate(b,'mutate',A,initial.token,[time('race')])]);assert.equal(r.filter(x=>x.ok).length,1);
   let v=await good(a,'read',A);if(!r[0].ok)v=await good(a,'mutate',A,v.token,[lock]);
   await bad(b,'mutate','day-locked',A,v.token,[time('after-lock')]);await bad(b,'mutate','day-locked',A,v.token,[day('after lock')]);await bad(b,'mutate','day-locked',A,v.token,[food('after lock')]);
   assert.deepEqual((await good(a,'read',A)).raw,v.raw);
   await bad(a,'mutate','day-locked',A,v.token,[{...day('legacy locked'),date:'2026-10-02'}]);
  },{pages:2,preMigrate:true});log('lock/save race; lock checked inside transaction; legacy date lock preserved');
 },
 async rollback(){
  await withSetup(async({a,initial})=>{
   const before=await fullSource(a);
   const v=await good(a,'mutate',A,initial.token,[time('after-migration'),day('Latest')]);
   await bad(a,'rollbackPlan','legacy-writers-not-fenced',A,v.token);
   const p=await good(a,'rollbackPlan',A,v.token,{quiescent:true});assert.equal(p.activatesLegacy,false);assert.equal(p.requiresExternalFence,true);assert.deepEqual(p.original,raw);assert.deepEqual(p.latest,v.raw);assert.notDeepEqual(p.latest,raw);
   await bad(a,'rollbackPlan','stale',A,initial.token,{quiescent:true});
   assert.deepEqual(await fullSource(a),before);
   // Deliberate old, non-participating writer. We can detect divergence, NOT
   // force an already-loaded legacy application to stop using its own storage.
   await a.evaluate(k=>localStorage.setItem(k,'legacy client changed this'),TIME);
   await bad(a,'rollbackPlan','legacy-diverged',A,v.token,{quiescent:true});
   await bad(a,'migrate','legacy-diverged',A,{quiescent:true});assert.deepEqual((await good(a,'read',A)).raw,v.raw);
  },{preMigrate:true});log('latest-state rollback export, old snapshot rejected; legacy divergence detected without erasing either version');
 },
 async cloudModel(){
  await withSetup(async({a,initial})=>{
   // Explicit in-memory synthetic server CAS; no Supabase/production network.
   let serverRow={owner:A.owner,version:'v1',raw:copyRaw(raw)};
   const cas=(owner,expected,next)=>{if(owner!==serverRow.owner||expected!==serverRow.version)return {ok:false};serverRow={owner,version:'v'+(Number(serverRow.version.slice(1))+1),raw:copyRaw(next)};return {ok:true,...serverRow}};
   const v=await good(a,'mutate',A,initial.token,[time('offline')]);
   await a.context().setOffline(true);const v2=await good(a,'mutate',A,v.token,[day('offline reflection')]);assert.equal(JSON.parse(v2.raw[DAY])[d].good,'offline reflection');await a.context().setOffline(false);
   const outgoing=await good(a,'read',A);
   assert.equal(cas(B.owner,'v1',outgoing.raw).ok,false);
   const receipt=cas(A.owner,'v1',outgoing.raw);assert.ok(receipt.ok);
   const localNew=await good(a,'mutate',A,outgoing.token,[food('after network capture')]);
   await bad(a,'acknowledge','stale',A,outgoing.token,receipt);assert.deepEqual((await good(a,'read',A)).raw,localNew.raw);
   assert.equal(cas(A.owner,'v1',localNew.raw).ok,false);
   await bad(a,'applyRemote','local-conflict',A,localNew.token,{...receipt,expectedBase:undefined});
   const receipt2=cas(A.owner,receipt.version,localNew.raw);assert.ok(receipt2.ok);const clean=await good(a,'acknowledge',A,localNew.token,receipt2);assert.equal(clean.dirty,false);
   const remoteRaw={...clean.raw,'malix-other-key':' remote change '},receipt3=cas(A.owner,receipt2.version,remoteRaw);
   await bad(a,'applyRemote','stale-remote-base',A,clean.token,{...receipt3,expectedBase:'old'});
   const pulled=await good(a,'applyRemote',A,clean.token,{...receipt3,expectedBase:receipt2.version});assert.deepEqual(pulled.raw,remoteRaw);
   await bad(a,'logout','unsynced',A,pulled.token,{...receipt2});
   await good(a,'logout',A,pulled.token,receipt3);await bad(a,'read','no-active-state',A);
   const bv=await good(a,'startEmpty',B);assert.deepEqual(bv.raw,{});await bad(a,'mutate','account-or-session',A,pulled.token,[day('A only')]);
   const bb=await good(a,'exportBackup',B,bv.token);assert.equal(bb.source,null);
   await bad(a,'rollbackPlan','legacy-diverged',B,bv.token,{quiescent:true});
   await bad(a,'erase','bad-delete-receipt',B,bv.token,{owner:A.owner,deleted:true});
   await good(a,'erase',B,bv.token,{owner:B.owner,deleted:true});await bad(a,'read','no-active-state',B);
   const av=await good(a,'startEmpty',A2);assert.deepEqual(av.raw,{});await bad(a,'mutate','account-or-session',A,pulled.token,[day('stale session')]);
   const ab=await good(a,'exportBackup',A2,av.token);assert.deepEqual(ab.source.raw,raw); // B delete did not remove A original backup.
   await good(a,'erase',A2,av.token,{owner:A.owner,deleted:true});assert.deepEqual(await fullSource(a),seed); // explicitly retained during prototype
  },{preMigrate:true});log('offline actual browser context; synthetic server CAS, stale ack, conflict, logout/erase and account/epoch isolation');
 },
 async mergeContract(){
  const safeRaw={...raw,[TIME]:JSON.stringify([legacy])},safeSeed={...seed,...safeRaw};
  await withSetup(async({a,initial})=>{
   const other=await setup({source:safeSeed,preMigrate:true});
   try{
    const b=other.a;let remote={owner:A.owner,version:'v1',raw:safeRaw};
    const cas=(expected,data)=>{if(expected!==remote.version)return null;remote={owner:A.owner,version:'v'+(Number(remote.version.slice(1))+1),raw:data};return remote};
    const a0=await good(a,'acknowledge',A,initial.token,remote),b0=await good(b,'acknowledge',A,other.initial.token,remote);
    const a1=await good(a,'mutate',A,a0.token,[time('device-A')]),b1=await good(b,'mutate',A,b0.token,[time('device-B')]);
    const ar=cas('v1',a1.raw);assert.ok(ar);const ac=await good(a,'acknowledge',A,a1.token,ar);assert.equal(cas('v1',b1.raw),null);
    const before=remote,decision=merge(safeRaw,b1.raw,before.raw);assert.equal(decision.status,'merged');const final=cas(before.version,decision.state);assert.ok(final);
    const receipt={...final,expectedBase:'v1',remoteBeforeVersion:before.version,remoteBefore:before.raw};
    await bad(b,'reconcile','bad-merge-receipt',A,b1.token,{...receipt,raw:safeRaw});
    const bc=await good(b,'reconcile',A,b1.token,receipt);assert.deepEqual(bc.raw,final.raw);assert.equal(bc.dirty,false);
    const ap=await good(a,'applyRemote',A,ac.token,{...final,expectedBase:ar.version});assert.deepEqual(ap.raw,bc.raw);
    assert.deepEqual(JSON.parse(bc.raw[TIME]).map(x=>x.id).sort(),['device-A','device-B','legacy']);
    const edit=title=>({kind:'time-edit',date:d,id:'legacy',title});
    const a2=await good(a,'mutate',A,ap.token,[edit('edit A')]),b2=await good(b,'mutate',A,bc.token,[edit('edit B')]);
    const a2r=cas(final.version,a2.raw);assert.ok(a2r);
    const conflict=merge(final.raw,b2.raw,a2r.raw);assert.equal(conflict.status,'conflict');
    await bad(b,'reconcile','local-conflict',A,b2.token,{...a2r,expectedBase:final.version,remoteBeforeVersion:a2r.version,remoteBefore:a2r.raw});
    assert.deepEqual((await good(b,'read',A)).raw,b2.raw);assert.deepEqual(remote.raw,a2.raw);
    const legacyConflict=merge(raw,{...raw,[TIME]:JSON.stringify([...JSON.parse(raw[TIME]),{...legacy,id:'A'}])},{...raw,[TIME]:JSON.stringify([...JSON.parse(raw[TIME]),{...legacy,id:'B'}])});assert.equal(legacyConflict.status,'conflict');
    const dayA={...raw,[DAY]:JSON.stringify({...JSON.parse(raw[DAY]),[d]:{good:'A'}})},dayB={...raw,[DAY]:JSON.stringify({...JSON.parse(raw[DAY]),[d]:{foodReflection:{note:'B'}}})};
    assert.equal(merge(raw,dayA,dayB).status,'conflict');
   }finally{await other.c.close()}
  },{source:safeSeed,preMigrate:true});
  log('unchanged cloud-sync.js pure merge policy + two isolated browser contexts + synthetic server CAS; independent event merge, same-event/legacy/same-date conflict preserved');
 },
 async recovery(){
  await withSetup(async({a,initial})=>{
   const oldBackup=await good(a,'exportBackup',A,initial.token);
   const v=await good(a,'mutate',A,initial.token,[time('post-migration'),day('Post migration')]);
   const backup=await good(a,'exportBackup',A,v.token);
   // A new browser context has neither the active IDB nor old localStorage.
   const c2=await browser.newContext({...config[1],serviceWorkers:'block'});try{
    const b=await addPage(c2,'malix-4b4-synthetic-restore-'+(++seq));await bad(b,'read','no-active-state',A);
    const checkpoint={token:v.token,digest:backup.digest};
    await bad(b,'restore','bad-backup',B,backup,checkpoint);await bad(b,'restore','bad-backup',A,oldBackup,checkpoint);
    const tampered={...backup,state:{...backup.state,raw:{...backup.state.raw,[DAY]:'tampered'}}};await bad(b,'restore','bad-backup',A,tampered,checkpoint);
    const restored=await good(b,'restore',A2,backup,checkpoint);assert.deepEqual(restored.raw,v.raw);assert.notEqual(restored.token.epoch,v.token.epoch);assert.equal(restored.token.session,A2.session);
    await bad(b,'restore','restore-target-not-empty',A2,backup,checkpoint);
    await bad(b,'mutate','account-or-session',A,v.token,[time('stale')]);
    assert.deepEqual((await good(b,'read',A2)).raw,v.raw);
   }finally{await c2.close()}
  },{preMigrate:true});log('local storage loss simulated in new browser context; explicit latest-checkpoint restore incl post-migration writes; old/wrong-owner backup refused');
 },
 async openFailures(){
  await withSetup(async({a,name,ps,initial})=>{
   const b=ps[1];await b.evaluate(name=>window.store=window.Malix4B4Synthetic.factory({name,idb:null}),name);await bad(b,'read','idb-unavailable',A);
   await b.evaluate(name=>window.store=window.Malix4B4Synthetic.factory({name,idb:{open(){throw new DOMException('injected open error','SecurityError')}}}),name);await bad(b,'read','open-error',A);
   await a.evaluate(()=>window.store.close());
   // Real connection without onversionchange closure holds v1 open.
   await a.evaluate(name=>new Promise((resolve,reject)=>{const r=indexedDB.open(name,1);r.onsuccess=()=>{window.blocker=r.result;resolve()};r.onerror=()=>reject(r.error)}),name);
   await b.evaluate(name=>window.store=window.Malix4B4Synthetic.factory({name,version:2,timeout:1500}),name);await bad(b,'read','open-blocked',A);
   await a.evaluate(()=>window.blocker.close());
   await b.evaluate(name=>window.store=window.Malix4B4Synthetic.factory({name}),name);const v=await good(b,'read',A);assert.deepEqual(v.raw,initial.raw);
   // A genuine VersionError when trying to open a higher-version DB at v1.
   const higher=name+'-higher';await a.evaluate(name=>new Promise((res,rej)=>{const r=indexedDB.open(name,2);r.onupgradeneeded=()=>r.result.createObjectStore('records');r.onsuccess=()=>{r.result.close();res()};r.onerror=()=>rej(r.error)}),higher);
   await b.evaluate(name=>window.store=window.Malix4B4Synthetic.factory({name}),higher);await bad(b,'read','open-error',A);assert.deepEqual(await fullSource(a),seed);
  },{pages:2,preMigrate:true});log('unsupported and injected opening failure, real blocked upgrade, real VersionError; no fallback writes');
 },
 async closedTab(){
  await withSetup(async({a,ps,name,initial})=>{
   const b=ps[1];
   // Keep a real readwrite transaction alive while another tab queues a write.
   await a.evaluate(name=>new Promise((res,rej)=>{const r=indexedDB.open(name,1);r.onerror=()=>rej(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('records','readwrite'),st=tx.objectStore('records');window.releaseHold=false;window.holderDone=new Promise((resolve,reject)=>{tx.oncomplete=()=>{db.close();resolve()};tx.onabort=()=>{db.close();reject(tx.error)}});let ready=false;function loop(){const q=st.get('active');q.onsuccess=()=>{if(!ready){ready=true;res()}if(!window.releaseHold)loop()}}loop()}}),name);
   await b.evaluate(name=>{window.started=false;window.store.close();window.store=window.Malix4B4Synthetic.factory({name,onBegin:()=>window.started=true})},name);
   const pending=evaluate(b,'mutate',A,initial.token,[time('closed-before-commit')]).catch(e=>({closed:true,message:String(e)}));
   await b.waitForFunction(()=>window.started===true,{},{timeout:5000});await b.close();await a.evaluate(()=>{window.releaseHold=true;return window.holderDone});await pending;
   const v=await good(a,'read',A);assert.deepEqual(v.raw,initial.raw);
   const next=await good(a,'mutate',A,v.token,[time('after-close')]);assert.equal(JSON.parse(next.raw[TIME]).at(-1).id,'after-close');
   await a.reload();await a.evaluate(name=>window.store=window.Malix4B4Synthetic.factory({name}),name);assert.deepEqual((await good(a,'read',A)).raw,next.raw);
  },{pages:2,preMigrate:true});log('actual tab closed while write queued behind transaction; no partial write; later save and reload succeed');
 },
 async nativeQuota(){
  if(profile!=='chromium'){log('native quota override not run (Chromium CDP only); cross-engine injected quota tested separately');return 'not-run'}
  await withSetup(async({a,c,initial})=>{
   const session=await c.newCDPSession(a);
   // This is a deliberately constrained disposable origin, not disk filling.
   await session.send('Storage.overrideQuotaForOrigin',{origin,quotaSize:1024});
   try{
    const q=await session.send('Storage.getUsageAndQuota',{origin});console.log('NATIVE QUOTA LIMIT '+JSON.stringify(q));assert.equal(q.overrideActive,true,'CDP quota override must actually be active');assert.ok(q.quota<=1024,'quota override must be effective');
    const failure=await a.evaluate(async ({A,t,d})=>{const parts=[];for(let i=0;i<32;i++){const bytes=crypto.getRandomValues(new Uint8Array(65536));parts.push(btoa(String.fromCharCode(...bytes)))}try{await window.store.mutate(A,t,[{kind:'day-patch',date:d,fields:{good:parts.join('')}}]);return {ok:true}}catch(e){return {ok:false,code:e.code,message:e.message}}},{A,t:initial.token,d});
    console.log('NATIVE QUOTA '+JSON.stringify({ok:failure.ok,code:failure.code,message:failure.message}));
    assert.equal(failure.ok,false,'browser must reject the constrained-quota transaction');assert.equal(failure.code,'quota');assert.deepEqual((await good(a,'read',A)).raw,initial.raw);
   }finally{await session.send('Storage.overrideQuotaForOrigin',{origin});await session.detach()}
   assert.ok((await good(a,'mutate',A,initial.token,[day('retry after native quota')])).raw[DAY]);
  },{preMigrate:true});log('real Chromium constrained quota rejects transaction; original bytes retained, retry succeeds');
 }
};
const copyRaw=x=>({...x});
async function run(){
 await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));origin='http://127.0.0.1:'+server.address().port;
 browser=await config[0].launch();const pass=[],fail=[],notRun=[];
 for(const [name,fn] of Object.entries(groups)){try{const r=await fn();if(r==='not-run'){notRun.push(name);console.log('NOT RUN '+name)}else{pass.push(name);console.log('GROUP PASS '+name)}}catch(e){fail.push(name);console.error('GROUP FAIL '+name,e)}}
 console.log('4B4 COMPLETE '+JSON.stringify({profile,pass,fail,notRun,prototypeOnly:true,physicalMobile:false,serverModelOnly:true}));
 assert.equal(fail.length,0,'failed groups '+fail.join(', '));
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close()});
