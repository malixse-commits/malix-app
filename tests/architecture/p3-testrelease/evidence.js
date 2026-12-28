/* Read-only browser evidence from the approved P1/P2 prototypes at f4b0082. */
'use strict';
window.P3Evidence=Object.freeze({
 p1:(()=>{
 const generation='idb-4b-p1-r2-gate-v1',stable=v=>Array.isArray(v)?'['+v.map(stable).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v);
 const digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stable(v)))),b=>b.toString(16).padStart(2,'0')).join('');
 const fingerprint=async raw=>digest(Object.entries(raw).sort(([a],[b])=>a<b?-1:a>b?1:0));
 const eq=(a,b)=>stable(a)===stable(b);
 const storage=()=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('malix')).sort().map(k=>[k,localStorage.getItem(k)]));
 async function evidence(owner){
  const before=storage(),raw=Object.fromEntries(Object.entries(before).filter(([k])=>k.startsWith('malix-')&&!k.startsWith('malix-cloud-meta')&&k!=='malix-explicit-logout-v1'));
  let clean=false;
  try{
   const m=JSON.parse(before['malix-cloud-meta-v2']||'null');
   // Unknown IndexedDB cannot be certified by this legacy-only prototype;
   // list databases but do not open/create/delete any database.
   const databases=await indexedDB.databases();
   clean=!!(navigator.onLine&&before.malixLocalOwnerV1===owner&&m?.userId===owner&&typeof m.lastSeenRemoteAt==='string'&&
     m.lastSyncedSnapshot&&eq(raw,m.lastSyncedSnapshot)&&await fingerprint(raw)===m.lastSyncedSnapshotHash&&
     !Object.hasOwn(before,'malixSnapshotJournalV1')&&!Object.hasOwn(before,'malixProfileMigrationV1')&&!Object.hasOwn(before,'malix-explicit-logout-v1')&&
     databases.length===0&&eq(before,storage()));
  }catch{}
  return {owner,generation,digest:await digest(before),clean};
 }

return {evidence,eq};})(),
 p2:(()=>{
 const generation='idb-4b-p2-r1-review-v1',dbName='malix-4b7-integration-auth';
 const stable=v=>Array.isArray(v)?'['+v.map(stable).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v);
 const equal=(a,b)=>stable(a)===stable(b);
 const digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stable(v)))),b=>b.toString(16).padStart(2,'0')).join('');
 const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
 const raw=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.entries(x).every(([k,v])=>k.startsWith('malix-')&&!k.startsWith('malix-cloud-meta')&&k!=='malix-explicit-logout-v1'&&typeof v==='string'&&(()=>{try{JSON.parse(v);return true}catch{return false}})());
 const need=x=>{if(!x)throw Error('unverified')};
 const protectedBytes=()=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('malix')).sort().map(k=>[k,localStorage.getItem(k)]));
 async function readExisting(){
  need(typeof indexedDB.databases==='function');
  const dbs=await indexedDB.databases();need(dbs.some(x=>x.name===dbName&&x.version===1));
  return new Promise((resolve,reject)=>{
   let finished=false,connection;const finish=(error,result)=>{if(finished)return;finished=true;clearTimeout(timer);connection?.close();error?reject(error):resolve(result)};
   const timer=setTimeout(()=>finish(Error('unavailable')),4000);
   let req;try{req=indexedDB.open(dbName)}catch(e){finish(e);return}
   // If the database disappeared after listing, abort the creation transaction.
   req.onupgradeneeded=()=>{req.transaction.abort();finish(Error('missing'))};
   req.onerror=()=>finish(Error('unavailable'));req.onblocked=()=>finish(Error('unavailable'));
   req.onsuccess=()=>{
    connection=req.result;if(finished){connection.close();return}
    try{
     need(connection.version===1&&connection.objectStoreNames.length===1&&connection.objectStoreNames.contains('records'));
     connection.onversionchange=()=>finish(Error('changed'));
     const tx=connection.transaction('records','readonly'),r=tx.objectStore('records').get('active');
     tx.onabort=()=>finish(Error('unavailable'));tx.onerror=()=>finish(Error('unavailable'));tx.oncomplete=()=>finish(null,r.result);
    }catch(e){finish(e)}
   };
  });
 }
 async function local(owner){
  const before=protectedBytes(),marker=JSON.parse(before.malixProfileMigrationV1||'null');
  need(marker&&Object.keys(marker).length===3&&marker.owner===owner&&marker.state==='verified'&&/^[a-f0-9]{64}$/.test(marker.digest)&&before['malix-explicit-logout-v1']==='1');
  need(!Object.keys(before).some(k=>k==='malixLocalOwnerV1'||k==='malixSnapshotJournalV1'||k.startsWith('malix-cloud-meta')||k.startsWith('malix-')&&k!=='malix-explicit-logout-v1'||k.toLowerCase().includes('retirement')));
  const r=await readExisting();
  need(r&&r.owner===owner&&r.mode==='active'&&uuid(r.attempt)&&uuid(r.epoch)&&uuid(r.session)&&Number.isSafeInteger(r.revision)&&r.revision>0&&!r.lifecycle&&raw(r.raw)&&r.base&&raw(r.base.raw)&&typeof r.base.version==='string'&&typeof r.dirty==='boolean'&&r.dirty===!equal(r.raw,r.base.raw)&&!r.receivedRecovery);
  if(r.missingOriginal)need(r.missingOriginal.owner===owner&&r.missingOriginal.attempt===r.attempt&&r.missingOriginal.digest===marker.digest);
  need(equal(before,protectedBytes()));
  return {record:r,marker,bytes:before};
 }
 function verify(l,s,owner,session){
  const r=l.record;
  need(s.owner===owner&&s.session===session&&s.attempt===r.attempt&&raw(s.legacyBase)&&raw(s.remote)&&typeof s.version==='string');
  // Conservative scope: only independently verified activation base or
  // exactly current authoritative base. Unknown intervening bases pause.
  need((r.base.version===s.activatedVersion&&equal(r.base.raw,s.legacyBase))||(r.base.version===s.version&&equal(r.base.raw,s.remote)));
  if(r.missingOriginal)need(r.missingOriginal.legacyVersion===s.legacyVersion);
  need(r.dirty||!equal(r.raw,s.remote)||r.base.version!==s.version);
 }

return {local,verify,digest};})()
});

