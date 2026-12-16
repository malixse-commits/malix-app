// 4B.6 native Firefox migration quota only. Disposable loopback profiles.
// The ordinary native write-quota case is already verified in 4B.5.
'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {firefox}=require(path.join(process.env.MALIX_TEST_TOOLS,'node_modules','@playwright','test'));
const source=fs.readFileSync(path.join(__dirname,'idb-prototype-4b4.js'),'utf8');
const server=http.createServer((req,res)=>{res.setHeader('Cache-Control','no-store');if(req.url==='/prototype.js'){res.setHeader('Content-Type','text/javascript');return res.end(source)}res.setHeader('Content-Type','text/html');res.end('<!doctype html><meta charset="utf-8"><title>4B6 native migration quota only</title><script src="/prototype.js"></script>')});
const A={owner:'synthetic-quota-A',session:'session-A',verified:true};
let origin;
const open=(dir,limited=false)=>firefox.launchPersistentContext(dir,{headless:true,...(limited?{firefoxUserPrefs:{'dom.quotaManager.temporaryStorage.fixedLimit':2048}}:{})});
async function page(c){const p=c.pages()[0]||await c.newPage();await p.goto(origin);return p}
async function inspect(p){return p.evaluate(async()=>{const v=localStorage.getItem('malix-quota-migration');return {origin:location.origin,length:v?.length??null,digest:v===null?null:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,'0')).join(''),owner:localStorage.getItem('malixLocalOwnerV1'),estimate:await navigator.storage.estimate()}})}
async function seed(p,blocks){return p.evaluate(({A,blocks})=>{const parts=[];for(let i=0;i<blocks;i++){const bytes=crypto.getRandomValues(new Uint8Array(65536));parts.push(btoa(String.fromCharCode(...bytes)))}const raw=parts.join('');localStorage.setItem('malixLocalOwnerV1',A.owner);localStorage.setItem('malix-my-time-v1','[]');localStorage.setItem('malix-my-day-v1','{}');localStorage.setItem('malix-quota-migration',raw);return raw.length},{A,blocks})}
async function diagnostic(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'malix-4b6-restart-'));let c;
 try{
  c=await open(dir);let p=await page(c);await seed(p,36);const before=await inspect(p);
  // Observe after a normal restart first, independently of any quota change.
  await p.waitForTimeout(1500);await c.close();c=null;
  c=await open(dir);p=await page(c);const normal=await inspect(p);await c.close();c=null;
  c=await open(dir,true);p=await page(c);const constrained=await inspect(p);
  const normalPreserved=normal.digest===before.digest&&normal.owner===before.owner;
  const constrainedPreserved=constrained.digest===before.digest&&constrained.owner===before.owner;
  console.log('RESTART DIAGNOSTIC '+JSON.stringify({before,normal,constrained,normalPreserved,constrainedPreserved,interpretation:!normalPreserved?'source unavailable even after normal restart; cannot attribute to quota':!constrainedPreserved?'source unavailable after lowering quota; mechanism not proven':'source persisted across both restarts'}));
 }finally{if(c)await c.close();fs.rmSync(dir,{recursive:true,force:true})}
}
async function nativeMigration(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'malix-4b6-limited-'));let c;
 try{
  c=await open(dir,true);const p=await page(c);
  // Seed under the final quota, no restart/eviction confound. At most ~1.23MiB
  // legacy payload and 0.53MiB filler; bounded, no uncontrolled disk filling.
  await seed(p,14);
  const before=await inspect(p);assert.ok(before.digest&&before.owner===A.owner);assert.equal(before.estimate.quota,2097152);
  const result=await p.evaluate(async A=>{
   const original=Malix4B4Synthetic.legacySnapshot();
   const filler=await new Promise((resolve,reject)=>{const r=indexedDB.open('malix-4b6-bounded-filler',1);r.onupgradeneeded=()=>r.result.createObjectStore('records');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('records','readwrite');const parts=[];for(let i=0;i<6;i++){const bytes=crypto.getRandomValues(new Uint8Array(65536));parts.push(btoa(String.fromCharCode(...bytes)))}tx.objectStore('records').put(parts.join(''),'filler');tx.oncomplete=()=>{db.close();resolve(true)};tx.onabort=()=>{db.close();reject(tx.error)}}});
   const before=await navigator.storage.estimate(),s=Malix4B4Synthetic.factory({name:'malix-4b4-synthetic-4b6-quota-migration'});
   let failure=null;try{await s.migrate(A,{quiescent:true})}catch(e){failure={code:e.code||e.name,message:e.message}}
   let empty=false;try{await s.read(A)}catch(e){empty=e.code==='no-active-state'}
   const exact=Object.entries(original.raw).every(([k,v])=>localStorage.getItem(k)===v)&&original.owner===localStorage.getItem('malixLocalOwnerV1');
   const after=await navigator.storage.estimate();
   return {filler,before,after,failure,empty,exact,sourceChars:original.raw['malix-quota-migration'].length};
  },A);console.log('NATIVE MIGRATION 4B6 '+JSON.stringify(result));assert.equal(result.failure?.code,'quota','actual IndexedDB quota error required');assert.equal(result.empty,true);assert.equal(result.exact,true);
  const after=await inspect(p);assert.equal(after.digest,before.digest);assert.equal(after.owner,before.owner);
  console.log('PASS 4B6 native migration quota: entire source and owner retained, no active partial migration');
 }finally{if(c)await c.close();fs.rmSync(dir,{recursive:true,force:true})}
}
async function run(){await new Promise((res,rej)=>server.listen(0,'127.0.0.1',res).once('error',rej));origin='http://127.0.0.1:'+server.address().port;await diagnostic();await nativeMigration()}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
