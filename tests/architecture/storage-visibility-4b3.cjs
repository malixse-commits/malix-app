// Diagnostic experiment only: distinguish mutual exclusion from storage visibility,
// and compare with a single-store IndexedDB transaction. Not an app migration.
'use strict';
const assert=require('node:assert/strict'),http=require('node:http');
const {chromium,firefox,webkit,devices}=require(require('node:path').join(process.env.MALIX_TEST_TOOLS,'node_modules','@playwright','test'));
const profile=process.env.MALIX_BROWSER||'chromium',config={chromium:[chromium,{}],firefox:[firefox,{}],webkit:[webkit,{}],'android-emulated':[chromium,devices['Pixel 7']],'ios-emulated':[webkit,devices['iPhone 13']]}[profile];
const server=http.createServer((_,res)=>{res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});res.end('<!doctype html><meta charset="utf-8"><title>Storage visibility diagnostic</title>')});
function install(){
 let dbPromise;
 window.getDB=()=>dbPromise||(dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open('synthetic-probe',1);r.onupgradeneeded=()=>r.result.createObjectStore('records');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)}));
 window.idb=async(key,mode,operation,expected=null,value=null)=>{
  const db=await getDB();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('records',mode),store=tx.objectStore('records');let result;
   tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error||Error('aborted'));tx.onerror=()=>reject(tx.error||Error('transaction error'));
   if(operation==='seed'){store.put(value,key);result={ok:true};return}
   const r=store.get(key);
   r.onsuccess=()=>{const before=r.result;
    if(operation==='read'){result=before;return}
    if(JSON.stringify(before)!==JSON.stringify(expected)){result={ok:false,before};return}
    store.put([...before,value],key);result={ok:true,before};
   };
  });
 };
}
async function run(){
 await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));const origin='http://127.0.0.1:'+server.address().port;
 const [engine,options]=config,browser=await engine.launch();
 try{
  const c=await browser.newContext({...options,serviceWorkers:'block'});await c.addInitScript(install);
  const a=await c.newPage(),b=await c.newPage(),d=await c.newPage();await Promise.all([a,b,d].map(p=>p.goto(origin)));
  let lsDouble=0,lsLost=0,idbPass=0;
  for(let i=0;i<30;i++){
   const key='fresh-'+i,lockName='probe-'+key,seed=['legacy-'+i],initial=JSON.stringify(seed);
   await a.evaluate(({key,initial})=>localStorage.setItem(key,initial),{key,initial});
   // Establish the exact same initial state in every tab before any mutation.
   await Promise.all([a,b,d].map(p=>p.waitForFunction(({key,initial})=>localStorage.getItem(key)===initial,{key,initial},{timeout:10000})));
   await a.evaluate(name=>{window.release=null;window.held=false;window.holding=navigator.locks.request(name,()=>new Promise(r=>{window.release=r;window.held=true}))},lockName);
   await a.waitForFunction(()=>window.held===true);
   const writes=[b,d].map((p,j)=>p.evaluate(({key,lockName,initial,mark})=>navigator.locks.request(lockName,async lock=>{
     const before=localStorage.getItem(key),held=(await navigator.locks.query()).held.filter(x=>x.name===lockName).length;
     const afterYield=localStorage.getItem(key);
     if(afterYield!==initial)return {ok:false,before,afterYield,held,mark};
     localStorage.setItem(key,JSON.stringify([...JSON.parse(initial),mark]));
     return {ok:true,before,afterYield,held,mark,readback:localStorage.getItem(key)};
   }),{key,lockName,initial,mark:'writer-'+j}));
   await a.waitForFunction(async name=>(await navigator.locks.query()).pending.filter(x=>x.name===name).length===2,lockName,{timeout:10000});
   await a.evaluate(()=>window.release());const outcomes=await Promise.all(writes);
   for(const r of outcomes)assert.equal(r.held,1,'exclusive lock should show exactly one holder');
   // Fresh reader context page after both promises resolve. No reset of this key.
   const fresh=await c.newPage();await fresh.goto(origin);const final=await fresh.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);await fresh.close();
   if(outcomes.filter(r=>r.ok).length>1){lsDouble++;if(outcomes.some(r=>r.ok&&!final.includes(r.mark)))lsLost++;console.log('LS DOUBLE '+JSON.stringify({profile,i,outcomes,final}))}
   const ik='idb-'+i;
   await a.evaluate(({ik,seed})=>window.idb(ik,'readwrite','seed',null,seed),{ik,seed});
   const r=await Promise.all([b,d].map((p,j)=>p.evaluate(({ik,seed,mark})=>window.idb(ik,'readwrite','compare',seed,mark),{ik,seed,mark:'writer-'+j})));
   const f=await a.evaluate(ik=>window.idb(ik,'readonly','read'),ik);
   assert.equal(r.filter(x=>x.ok).length,1);assert.deepEqual(f,[seed[0],r[0].ok?'writer-0':'writer-1']);idbPass++;
  }
  console.log('DIAGNOSTIC COMPLETE '+JSON.stringify({profile,rounds:30,lsDouble,lsLost,idbPass,appIntegration:false,physicalMobile:false}));
  // Do not turn an unsafe localStorage outcome into a passing security result.
  assert.equal(lsDouble,0,'Multiple localStorage commits from identical original revision');
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
