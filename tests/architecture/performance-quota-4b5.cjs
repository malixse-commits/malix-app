// Isolated 4B.5 measurement and native quota research. Synthetic data only.
'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium,firefox,webkit,devices}=require(path.join(process.env.MALIX_TEST_TOOLS,'node_modules','@playwright','test'));
const profile=process.env.MALIX_BROWSER||'chromium',config={chromium:[chromium,{}],firefox:[firefox,{}],webkit:[webkit,{}],'android-emulated':[chromium,devices['Pixel 7']],'ios-emulated':[webkit,devices['iPhone 13']]}[profile];assert.ok(config);
const source=fs.readFileSync(path.join(__dirname,'idb-prototype-4b4.js'),'utf8'),cloud=fs.readFileSync(path.join(__dirname,'../../cloud-sync.js'),'utf8'),policy=cloud.slice(cloud.indexOf('  const V1_KEY_MODE='),cloud.indexOf('  async function fingerprint('));assert.ok(policy.length>1000);
const server=http.createServer((req,res)=>{res.setHeader('Cache-Control','no-store');if(req.url==='/prototype.js'){res.setHeader('Content-Type','text/javascript');return res.end(source)}if(req.url==='/policy.js'){res.setHeader('Content-Type','text/javascript');return res.end('(()=>{'+policy+';window.syntheticMergePolicy=mergeSnapshotsV1})()')}res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><title>4B5 synthetic performance</title><script src="/prototype.js"></script><script src="/policy.js"></script>')});
const A={owner:'synthetic-bench-A',session:'session-A',verified:true},TIME='malix-my-time-v1',DAY='malix-my-day-v1',OWNER='malixLocalOwnerV1';
function fixture(years){
 const n=365*years,events=[],days={},meals=[],water={},compass={};
 for(let i=0;i<n;i++){
  const d=new Date(Date.UTC(2020,0,i+1)).toISOString().slice(0,10);
  for(let j=0;j<4;j++)events.push({id:'day-'+i+'-'+j,type:'event',date:d,title:'Syntetisk vardagsregistrering '+i+' '+j,start:'09:00',end:'10:00',color:['green','red','yellow','blue'][j]});
  days[d]={good:'Syntetisk reflektion: dagens aktiviteter och vad som fungerade. '+i,different:'Anteckning om vad som kunde göras annorlunda.',need:'Det jag behöver idag.',keep:'En sak i taget.',foodReflection:{note:'Syntetisk matreflektion',unknown:7}};
  for(let j=0;j<2;j++)meals.push({id:'meal-'+i+'-'+j,date:d,title:'Syntetisk måltid',mealType:j?'Middag':'Lunch',amount:1,taste:'Gott'});
  water[d]={glasses:5};compass[d]={color:'green',text:'Syntetisk avstämning'};
 }
 const raw={[TIME]:JSON.stringify(events),[DAY]:JSON.stringify(days),'malix-meals':JSON.stringify(meals),'malix-water-v1':JSON.stringify(water),'malix-inner-compass-v1':JSON.stringify(compass),'malix-future-test':' {invalid json'};
 return {raw,n,events:events.length,meals:meals.length};
}
let origin,browser;
async function setup(p,name,raw){
 return p.evaluate(({A,name,raw})=>{for(const [k,v] of Object.entries(raw))localStorage.setItem(k,v);localStorage.setItem('malixLocalOwnerV1',A.owner);window.store=Malix4B4Synthetic.factory({name,mergePolicy:syntheticMergePolicy})},{A,name,raw})
}
const median=a=>{const b=[...a].sort((x,y)=>x-y);return +b[Math.floor(b.length/2)].toFixed(2)};
async function measure(years){
 const f=fixture(years),c=await browser.newContext({...config[1],serviceWorkers:'block'}),a=await c.newPage();const begin=Date.now();await a.goto(origin);const loadMs=Date.now()-begin;
 try{
  const name='malix-4b4-synthetic-bench-'+years;await setup(a,name,f.raw);
  const out=await a.evaluate(async ({A,TIME,DAY})=>{
   const t=performance.now();let v=await store.migrate(A,{quiescent:true});const migrationMs=performance.now()-t;
   const check=JSON.stringify(v.raw)===JSON.stringify(Malix4B4Synthetic.legacySnapshot().raw)||Object.entries(v.raw).every(([k,x])=>localStorage.getItem(k)===x);if(!check)throw Error('migration bytes differ');
   const add=[],edit=[],read=[],sync=[],d='2030-01-01';
   for(let i=0;i<12;i++){
    let t=performance.now();v=await store.mutate(A,v.token,[{kind:'time-add',date:d,id:'bench-'+i,title:'synthetic add',start:'10:00',end:'11:00',color:'green'}]);add.push(performance.now()-t);
    t=performance.now();v=await store.mutate(A,v.token,[{kind:'time-edit',date:d,id:'bench-'+i,title:'synthetic edit'}]);edit.push(performance.now()-t);
    t=performance.now();v=await store.read(A);read.push(performance.now()-t);
    t=performance.now();const body=JSON.stringify(v.raw);const decoded=JSON.parse(body);v=await store.acknowledge(A,v.token,{owner:A.owner,version:'synthetic-'+i,raw:decoded});sync.push(performance.now()-t);
   }
   const t2=performance.now(),backup=await store.exportBackup(A,v.token),exportMs=performance.now()-t2;
   const estimate=typeof navigator.storage?.estimate==='function'?await navigator.storage.estimate():{},heap=performance.memory?.usedJSHeapSize??null;
   return {migrationMs,add,edit,read,sync,exportMs,estimate,heap,backup,token:v.token,raw:v.raw};
  },{A,TIME,DAY});
  const b=await c.newPage();await b.goto(origin);await b.evaluate(name=>window.store=Malix4B4Synthetic.factory({name}),name);
  let t=Date.now();const results=await Promise.all([a,b].map((p,i)=>p.evaluate(async({A,token,i})=>{try{const v=await store.mutate(A,token,[{kind:'time-add',date:'2030-01-01',id:'race-'+i,title:'race',start:'10:00',end:'11:00',color:'blue'}]);return {ok:true,token:v.token}}catch(e){return {ok:false,code:e.code}}},{A,token:out.token,i})));const contentionMs=Date.now()-t;
  assert.equal(results.filter(x=>x.ok).length,1);assert.equal(results.filter(x=>x.code==='stale').length,1);
  const latest=await a.evaluate(async A=>{const v=await store.read(A);return {v,backup:await store.exportBackup(A,v.token)}},A);
  const fresh=await browser.newContext({...config[1],serviceWorkers:'block'});let restoreMs;
  try{const p=await fresh.newPage();await p.goto(origin);const r=await p.evaluate(async ({A,backup,token})=>{const st=Malix4B4Synthetic.factory({name:'malix-4b4-synthetic-restored'});const t=performance.now();const x=await st.restore(A,backup,{token,digest:backup.digest});return {ms:performance.now()-t,raw:x.raw}},{A,backup:latest.backup,token:latest.v.token});restoreMs=r.ms;assert.deepEqual(r.raw,latest.v.raw)}finally{await fresh.close()}
  // Actual reload from IDB, not only a script load.
  t=Date.now();await a.reload();const reloaded=await a.evaluate(async({A,name})=>{const st=Malix4B4Synthetic.factory({name});return (await st.read(A)).raw},{A,name});const reloadMs=Date.now()-t;assert.deepEqual(reloaded,latest.v.raw);
  assert.equal(JSON.parse(reloaded[TIME]).length,f.events+13);assert.equal(Object.keys(JSON.parse(reloaded[DAY])).length,f.n);
  const report={profile,years,days:f.n,events:f.events,meals:f.meals,rawUtf8Bytes:Buffer.byteLength(JSON.stringify(f.raw)),backupUtf8Bytes:Buffer.byteLength(JSON.stringify(out.backup)),storageEstimateUsage:out.estimate.usage??null,storageEstimateQuota:out.estimate.quota??null,heapSampleBytes:out.heap,scriptLoadMs:loadMs,migrationMs:+out.migrationMs.toFixed(2),addMedianMs:median(out.add),addMaxMs:+Math.max(...out.add).toFixed(2),editMedianMs:median(out.edit),editMaxMs:+Math.max(...out.edit).toFixed(2),readMedianMs:median(out.read),localSyncPreparationAndAckMedianMs:median(out.sync),contentionMs,exportMs:+out.exportMs.toFixed(2),restoreMs:+restoreMs.toFixed(2),reloadAndReadMs:reloadMs};
  console.log('BENCH 4B5 '+JSON.stringify(report));return report;
 }finally{await c.close()}
}
async function quota(){
 // Firefox's own temporary-storage cap in a separate disposable persistent
 // profile; no monkeypatched errors or filling runner disk. Maximum test payload 4 MiB.
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'malix-4b5-quota-'));
 let c;
 try{
  c=await firefox.launchPersistentContext(dir,{headless:true,firefoxUserPrefs:{'dom.quotaManager.temporaryStorage.fixedLimit':2048}});
  const p=c.pages()[0]||await c.newPage();await p.goto(origin);
  const report=await p.evaluate(async A=>{
   const name='malix-4b4-synthetic-native-quota';localStorage.setItem('malixLocalOwnerV1',A.owner);localStorage.setItem('malix-my-time-v1','[]');localStorage.setItem('malix-my-day-v1','{}');
   const s=Malix4B4Synthetic.factory({name}),v=await s.migrate(A,{quiescent:true});
   const parts=[];for(let i=0;i<48;i++){const bytes=crypto.getRandomValues(new Uint8Array(65536));parts.push(btoa(String.fromCharCode(...bytes)))}const large=parts.join('');
   let failure=null;try{await s.mutate(A,v.token,[{kind:'day-patch',date:'2030-01-01',fields:{good:large}}])}catch(e){failure={code:e.code||e.name,message:e.message}}
   const after=await s.read(A);const retained=JSON.stringify(after.raw)===JSON.stringify(v.raw)&&JSON.stringify(after.token)===JSON.stringify(v.token);
   const usage=await navigator.storage.estimate();return {failure,retained,usage,payloadChars:large.length,originalTime:localStorage.getItem('malix-my-time-v1')};
  },A);console.log('NATIVE QUOTA 4B5 '+JSON.stringify(report));
  assert.equal(report.failure?.code,'quota','real browser quota must fail; no injected failure accepted');assert.equal(report.retained,true);assert.equal(report.originalTime,'[]');
  // Separate profile: write original legacy data under normal quota, then
  // restart with a bounded real browser quota, simulating a device that has
  // less storage available when it attempts the migration.
  const migrationDir=fs.mkdtempSync(path.join(os.tmpdir(),'malix-4b5-migration-quota-'));let mc;
  try{
   mc=await firefox.launchPersistentContext(migrationDir,{headless:true});
   const q=mc.pages()[0]||await mc.newPage();await q.goto(origin);
   const seeded=await q.evaluate(async A=>{
    const parts=[];for(let i=0;i<36;i++){const bytes=crypto.getRandomValues(new Uint8Array(65536));parts.push(btoa(String.fromCharCode(...bytes)))}const raw=parts.join('');
    localStorage.setItem('malixLocalOwnerV1',A.owner);localStorage.setItem('malix-quota-migration',raw);
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),x=>x.toString(16).padStart(2,'0')).join('');return {length:raw.length,digest};
   },A);await mc.close();mc=null;
   mc=await firefox.launchPersistentContext(migrationDir,{headless:true,firefoxUserPrefs:{'dom.quotaManager.temporaryStorage.fixedLimit':2048}});
   const p2=mc.pages()[0]||await mc.newPage();await p2.goto(origin);
   const migration=await p2.evaluate(async({A,seeded})=>{
    const raw=localStorage.getItem('malix-quota-migration');if(!raw||raw.length!==seeded.length)throw Error('legacy source missing after constrained restart');
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),x=>x.toString(16).padStart(2,'0')).join('');if(digest!==seeded.digest)throw Error('legacy source digest mismatch');
    const s=Malix4B4Synthetic.factory({name:'malix-4b4-synthetic-native-quota-migration'});
    let failure=null;try{await s.migrate(A,{quiescent:true})}catch(e){failure={code:e.code||e.name,message:e.message}}
    let empty=false;try{await s.read(A)}catch(e){empty=e.code==='no-active-state'}return {failure,empty,retained:localStorage.getItem('malix-quota-migration')===raw,sourceBytes:raw.length};
   },{A,seeded});console.log('NATIVE MIGRATION QUOTA 4B5 '+JSON.stringify(migration));assert.equal(migration.failure?.code,'quota');assert.equal(migration.empty,true);assert.equal(migration.retained,true);
  }finally{if(mc)await mc.close();fs.rmSync(migrationDir,{recursive:true,force:true})}
 }finally{if(c)await c.close();fs.rmSync(dir,{recursive:true,force:true})}
}
async function run(){
 await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));origin='http://127.0.0.1:'+server.address().port;
 if(process.env.MALIX_NATIVE_QUOTA==='1'){await quota();console.log('NATIVE QUOTA PASS');return}
 browser=await config[0].launch();for(const n of [1,3,5])await measure(n);console.log('BENCH COMPLETE '+profile);
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close()});
