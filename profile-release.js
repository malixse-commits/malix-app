/* Isolated profile release. Never used by the ordinary index.html startup. */
(()=>{
  'use strict';
  const GENERATION='idb-4b-transition-04-09-v1';
  let verified=null,started=false;
  const require=(condition,code)=>{if(!condition)throw Error(code)};
  const fileOf=src=>String(src).split('?')[0];
  const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
  function block(){
    const main=document.querySelector('main');
    if(main){main.hidden=true;main.inert=true;main.setAttribute('aria-hidden','true')}
    const gate=document.querySelector('#malixAuthGate');
    if(gate)gate.style.display='none';
    let status=document.getElementById('malixReleaseBlocked');
    if(!status){status=document.createElement('section');status.id='malixReleaseBlocked';status.setAttribute('role','alert');document.body.prepend(status)}
    status.textContent='Appstarten stoppades. En fullständig och verifierad programversion kunde inte laddas. Anslut till internet och ladda om sidan. Ingen äldre lagring startas automatiskt.';
    status.hidden=false;
  }
  async function prepare(manifest,sdk){
    require(location.hostname==='127.0.0.1'&&navigator.onLine&&!navigator.serviceWorker?.controller,'release-environment');
    require(manifest?.generation===GENERATION&&Array.isArray(manifest.modules)&&Array.isArray(manifest.imports)&&manifest.files&&typeof manifest.files==='object','release-manifest');
    const names=['storage-transaction.js','cloud-sync.js',...manifest.modules,...manifest.imports];
    require(names.length===new Set(names).size&&names.every(n=>/^[a-z0-9-]+\.js$/.test(n))&&Object.keys(manifest.files).length===names.length,'release-manifest');
    require(sdk?.name==='profile-sdk.js'&&/^[a-f0-9]{64}$/.test(sdk.sha256),'release-sdk');
    const hashes={...manifest.files,[sdk.name]:sdk.sha256};
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
    try{
      const payloads=await Promise.all([...names,sdk.name].map(async name=>{
        require(/^[a-f0-9]{64}$/.test(hashes[name]),'release-digest');
        const address=new URL('/'+name+'?v='+GENERATION,location.origin);
        const response=await fetch(address,{cache:'no-store',redirect:'error',signal:controller.signal});
        require(response.ok&&response.url===address.href,'release-response');
        const bytes=await response.arrayBuffer();
        require(hex(await crypto.subtle.digest('SHA-256',bytes))===hashes[name],'release-content');
        return [name,bytes];
      }));
      require(navigator.onLine&&!controller.signal.aborted,'release-offline');
      // Keep exactly the verified bytes. No second request can replace them
      // between validation and execution, even if a cache changes meanwhile.
      verified=new Map(payloads.map(([name,bytes])=>[name,URL.createObjectURL(new Blob([bytes],{type:'text/javascript'}))]));
    }finally{clearTimeout(timer);controller.abort()}
  }
  function url(src){
    const name=fileOf(src);
    require(verified?.has(name),'release-unverified-file');
    return verified.get(name);
  }
  async function execute(name){
    await new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.dataset.releaseFile=name;
      script.src=url(name);script.onload=resolve;script.onerror=()=>reject(Error('release-script'));
      document.body.appendChild(script);
    });
  }
  async function start(manifest,config,sdk){
    if(started)return false;
    started=true;
    try{
      require(config?.profileMigration===true&&!window.MALIX_TRANSACTIONAL_TEST,'release-config');
      await prepare(manifest,sdk);
      window.MALIX_TRANSACTIONAL_TEST={...config,profileRelease:GENERATION,profileModules:manifest.modules.map(name=>name+'?v='+GENERATION)};
      await execute('storage-transaction.js');
      await execute(sdk.name);
      await execute('cloud-sync.js');
      require(window.malixTransactionalCloud,'release-coordinator');
      const status=document.getElementById('malixReleaseBlocked');if(status)status.hidden=true;
      return true;
    }catch(error){block();return false}
  }
  window.MalixProfileRelease=Object.freeze({generation:GENERATION,ready:()=>verified!==null,url,start});
})();
