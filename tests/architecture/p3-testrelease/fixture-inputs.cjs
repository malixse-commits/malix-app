'use strict';
// Test-runner data only. This module has no browser, HTTP or database writes.
// Never serve it as a web asset or use it with real user data.
const {hash}=require('./gate.cjs');
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
function syntheticInputs(owner,attempt,recordId){
 if(![owner,attempt,recordId].every(uuid))throw Error('synthetic identifiers required');
 const version='2026-01-01T00:00:00Z';
 const raw={'malix-test':JSON.stringify('synthetic baseline')},remote={'malix-test':JSON.stringify('synthetic server')};
 const localBytes={malixLocalOwnerV1:owner,'malix-test':raw['malix-test'],'malix-cloud-meta-v2':JSON.stringify({userId:owner,lastSeenRemoteAt:version,lastSyncedSnapshot:raw,lastSyncedSnapshotHash:hash(Object.entries(raw))})};
 const evidence={owner,generation:'idb-4b-p1-r2-gate-v1',digest:hash(localBytes),clean:true};
 const marker=hash({owner,marker:owner,journal:null,raw,base:raw,version});
 const p2Bytes={malixProfileMigrationV1:JSON.stringify({owner,state:'verified',digest:marker}),'malix-explicit-logout-v1':'1'};
 const record={owner,mode:'active',attempt,epoch:recordId,session:recordId,revision:1,raw:{'malix-test':JSON.stringify('synthetic local')},base:{version,raw},dirty:true};
 return {version,raw,remote,localBytes,evidence,marker,p2Bytes,record};
}
module.exports={syntheticInputs};
