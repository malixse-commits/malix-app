'use strict';
// Focused test of real release loader; mocked transport/DOM, no real accounts.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {webcrypto,createHash}=require('node:crypto');
const loader=fs.readFileSync(path.join(__dirname,'../../profile-release.js'),'utf8');
const sha=s=>createHash('sha256').update(s).digest('hex');
const generation=require('../../profile-release-manifest.json').generation;
async function run(fault){
 const payloads={'storage-transaction.js':'window.execution.push("storage")','cloud-sync.js':'window.execution.push("cloud");window.malixTransactionalCloud={}', 'app.js':'window.execution.push("app")','recipe-wikibooks-pilot.js':'window.execution.push("recipe")','profile-sdk.js':'window.execution.push("sdk")'};
 const manifest={generation,modules:['app.js'],imports:['recipe-wikibooks-pilot.js'],files:Object.fromEntries(Object.entries(payloads).filter(([k])=>k!=='profile-sdk.js').map(([k,v])=>[k,sha(v)]))};
 const blobMap=new Map(),requests=[],execution=[],status={hidden:false},main={setAttribute(){}};
 class TestURL extends URL{static createObjectURL(blob){const url='blob:verified-'+blobMap.size;blobMap.set(url,blob);return url}}
 const scope={URL:TestURL,Blob,AbortController,crypto:webcrypto,setTimeout,clearTimeout,location:{hostname:'127.0.0.1',origin:'http://127.0.0.1:8080'},navigator:{onLine:fault!=='offline',serviceWorker:{controller:null}},execution};
 scope.window=scope;
 scope.fetch=async (address,options)=>{
  const name=address.pathname.slice(1);requests.push(name);
  assert.equal(address.search,'?v='+generation);assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');
  if(fault==='abort'&&name==='storage-transaction.js')throw Error('interrupted');
  const content=fault==='stale'&&name==='cloud-sync.js'?'window.execution.push("stale")':fault==='import'&&name==='recipe-wikibooks-pilot.js'?'wrong import':payloads[name];
  return {ok:!(fault==='missing'&&name==='app.js'),url:address.href,arrayBuffer:async()=>new TextEncoder().encode(content).buffer};
 };
 const context=vm.createContext(scope);
 scope.document={querySelector:s=>s==='main'?main:null,getElementById:()=>status,createElement:()=>({dataset:{}}),body:{appendChild:async script=>{try{vm.runInContext(await blobMap.get(script.src).text(),context);script.onload()}catch(e){script.onerror(e)}},prepend(){}}};
 vm.runInContext(loader,context);
 const ok=await scope.MalixProfileRelease.start(manifest,{profileMigration:true},{name:'profile-sdk.js',sha256:sha(payloads['profile-sdk.js'])});
 if(fault){assert.equal(ok,false);assert.deepEqual(execution,[]);assert.equal(scope.MALIX_TRANSACTIONAL_TEST,undefined);assert.equal(main.hidden,true);assert.match(status.textContent,/Appstarten stoppades/)}
 else{
  assert.equal(ok,true);assert.deepEqual(execution,['storage','sdk','cloud']);assert.equal(requests.length,5);
  payloads['app.js']='window.execution.push("stale")';
  vm.runInContext(await blobMap.get(scope.MalixProfileRelease.url('app.js?v='+generation)).text(),context);
  assert.deepEqual(execution,['storage','sdk','cloud','app']);assert.equal(requests.length,5);
  assert.throws(()=>scope.MalixProfileRelease.url('unknown.js'));
 }
 console.log('TRANSITION-4B-02 UNIT PASS '+(fault||'verified immutable generation'));
}
(async()=>{for(const fault of [null,'stale','import','missing','abort','offline'])await run(fault)})().catch(error=>{console.error(error);process.exitCode=1});
