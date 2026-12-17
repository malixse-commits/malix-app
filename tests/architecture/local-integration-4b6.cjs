// 4B.6: test-only server integration. All HTTP/database endpoints must be loopback.
// Real Supabase auth/RLS, actual legacy app and isolated IndexedDB prototype.
'use strict';
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {randomUUID,createHmac}=require('node:crypto'),{spawnSync}=require('node:child_process');
const {chromium,expect}=require(path.join(process.env.MALIX_TEST_TOOLS,'node_modules','@playwright','test'));
const api=new URL(process.env.API_URL||'invalid'),db=new URL(process.env.DB_URL||'invalid');
assert.equal(api.origin,'http://127.0.0.1:54321');assert.ok(['127.0.0.1','localhost'].includes(db.hostname));assert.equal(db.port,'54322');
const anon=process.env.ANON_KEY||process.env.PUBLISHABLE_KEY,admin=process.env.SERVICE_ROLE_KEY||process.env.SECRET_KEY;assert.ok(anon&&admin&&anon!==admin);
const root=path.resolve(__dirname,'../..'),legacyRoot=path.resolve(process.env.MALIX_LEGACY_ROOT||root),sdk=fs.readFileSync(process.env.MALIX_TEST_SDK),prototype=fs.readFileSync(path.join(__dirname,'idb-prototype-4b4.js'));
const cloud=fs.readFileSync(path.join(root,'cloud-sync.js'),'utf8'),policy=cloud.slice(cloud.indexOf('  const V1_KEY_MODE='),cloud.indexOf('  async function fingerprint('));assert.ok(policy.length>1000);
const merge=new Function(policy+';return mergeSnapshotsV1')();
const {gateway,hash,eq}=require('./transition-gateway-4b6.cjs');const gw=gateway({api:api.origin,anon,db:process.env.DB_URL,merge});
const tag=randomUUID(),password='Synthetic-only-'+tag,emails=['a-'+tag+'@example.invalid','b-'+tag+'@example.invalid'],TIME='malix-my-time-v1',DAY='malix-my-day-v1',date='2026-10-03';
const event=id=>({id,type:'event',date,title:'synthetic '+id,start:'09:00',end:'10:00',color:'green'});
const original={[TIME]:JSON.stringify([event('initial')]),[DAY]:JSON.stringify({[date]:{good:'original',unknown:7}}),'malix-future-test':' {invalid json'};
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp'};
const oldServer=http.createServer((req,res)=>{try{
 const name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);res.setHeader('Cache-Control','no-store');
 if(name==='/cloud-config.js'){res.setHeader('Content-Type',mime['.js']);return res.end('window.MALIX_CLOUD='+JSON.stringify({url:api.origin,anonKey:anon})+';')}
 const f=path.resolve(legacyRoot,'.'+(name==='/'?'/index.html':name));if(!f.startsWith(legacyRoot+path.sep)||name.split('/').some(v=>v.startsWith('.'))||!fs.existsSync(f)||!fs.statSync(f).isFile()){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res);
}catch{res.writeHead(400);res.end()}});
const newServer=http.createServer((req,res)=>{res.setHeader('Cache-Control','no-store');
 if(req.url==='/prototype.js'){res.setHeader('Content-Type',mime['.js']);return res.end(prototype)}
 if(req.url==='/policy.js'){res.setHeader('Content-Type',mime['.js']);return res.end('(()=>{'+policy+';window.syntheticMergePolicy=mergeSnapshotsV1})()')}
 if(req.url==='/sdk.js'){res.setHeader('Content-Type',mime['.js']);return res.end(sdk)}
 res.setHeader('Content-Type',mime['.html']);res.end('<!doctype html><meta charset="utf-8"><title>4B6 isolated integration</title><script src="/sdk.js"></script><script src="/prototype.js"></script><script src="/policy.js"></script>')});
async function req(endpoint,{key=anon,token=key,method='GET',body,prefer}={}){
 const u=new URL(endpoint,api.origin);assert.equal(u.origin,api.origin);
 return fetch(u,{method,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})},body:body===undefined?undefined:JSON.stringify(body),redirect:'error'});
}
async function json(r,label){assert.ok(r.ok,label+' HTTP '+r.status);return r.json()}
async function create(email){return (await json(await req('/auth/v1/admin/users',{key:admin,method:'POST',body:{email,password,email_confirm:true}}),'create local user')).id}
async function loginToken(email){return (await json(await req('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}}),'local sign-in')).access_token}
async function row(table,id,token){const r=await json(await req('/rest/v1/'+table+'?user_id=eq.'+id+'&select=state,updated_at',{token}),'read row');return r[0]||null}
async function write(table,id,token,data,at){const url='/rest/v1/'+table+(at?'?user_id=eq.'+id+'&updated_at=eq.'+encodeURIComponent(at):'')+(at?'&':'?')+'select=state,updated_at';return req(url,{token,method:at?'PATCH':'POST',body:at?{state:data}:{user_id:id,state:data},prefer:'return=representation'})}
let browser,oldOrigin,newOrigin;
const listen=s=>new Promise((resolve,reject)=>s.listen(0,'127.0.0.1',()=>resolve('http://127.0.0.1:'+s.address().port)).once('error',reject));
async function context(){const c=await browser.newContext({serviceWorkers:'block'});await c.route('**/*',async r=>{const u=new URL(r.request().url());if(u.href==='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2')return r.fulfill({status:200,contentType:mime['.js'],body:sdk});if([api.origin,oldOrigin,newOrigin].includes(u.origin))return r.continue();return r.abort()});return c}
const pass=s=>console.log('PASS 4B6 '+s);
const sameRaw=(a,b)=>assert.deepEqual(a,b);
async function oldLogin(p,email){await p.goto(oldOrigin);await expect(p.locator('#malixAuthGate')).toBeVisible();await p.locator('[data-gate-email]').fill(email);await p.locator('[data-gate-password]').fill(password);await p.locator('[data-gate-signin]').click();await expect(p.locator('#malixAuthGate')).toBeHidden({timeout:30000});await p.waitForFunction(()=>window.malixAccountDataReady?.(true)===true,{},{timeout:20000})}
const rawOld=p=>p.evaluate(()=>Object.fromEntries(Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).filter(k=>k.startsWith('malix-')&&!k.startsWith('malix-cloud-meta')&&k!=='malix-explicit-logout-v1').map(k=>[k,localStorage.getItem(k)])));
async function setupNew(p,email,id,raw,name){
 await p.goto(newOrigin);return p.evaluate(async ({api,anon,email,password,id,raw,name})=>{
  window.client=supabase.createClient(api,anon,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data,error}=await client.auth.signInWithPassword({email,password});if(error)throw error;
  const checked=await client.auth.getUser(data.session.access_token);if(checked.error||checked.data.user.id!==id)throw Error('real auth failed');
  const claims=JSON.parse(atob(data.session.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
  window.proof={owner:'synthetic-'+id,session:claims.session_id,verified:true};if(!proof.session)throw Error('missing session id');
  window.realOwner=id;window.actualToken=data.session.access_token;window.store=Malix4B4Synthetic.factory({name,mergePolicy:syntheticMergePolicy});
  // Explicit fixture import after authenticated export from a DIFFERENT origin.
  // Never claim that it proves old writers have stopped.
  for(const [k,v] of Object.entries(raw))localStorage.setItem(k,v);
  localStorage.setItem('malixLocalOwnerV1',proof.owner);
  const migrated=await store.migrate(proof,{quiescent:true});
  // The new origin has no old app scripts. Original source remains on old origin.
  // Remove temporary import transport bytes after exact verification.
  if(Object.keys(raw).some(k=>migrated.raw[k]!==raw[k]))throw Error('import mismatch');
  for(const k of Object.keys(raw))localStorage.removeItem(k);localStorage.removeItem('malixLocalOwnerV1');
  return migrated;
 },{api:api.origin,anon,email,password,id,raw,name});
}
const localRead=p=>p.evaluate(()=>store.read(proof));
const change=(p,t,id)=>p.evaluate(({t,id,date})=>store.mutate(proof,t,[{kind:'time-add',date,id,title:id,start:'10:00',end:'11:00',color:'green'}]),{t,id,date});
const expectReject=async(p,fn,arg,code)=>{const r=await p.evaluate(async({fn,arg})=>{try{await window.store[fn](...arg);return null}catch(e){return e.code||e.name}},{fn,arg});assert.equal(r,code)};
async function acknowledge(p,t,r){return p.evaluate(({t,r})=>store.acknowledge(proof,t,{owner:proof.owner,version:r.updated_at,raw:r.state}),{t,r})}

const fail=async(fn,code)=>{let actual;try{await fn()}catch(e){actual=e.code||e.message}assert.equal(actual,code,'expected '+code)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const authToken=async email=>(await json(await req('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}}),'local sign-in'));
const add=(raw,id)=>({...raw,[TIME]:JSON.stringify([...JSON.parse(raw[TIME]),event(id)])});
const claims=t=>JSON.parse(Buffer.from(t.split('.')[1],'base64url'));
const exportOld=async(p,id,base)=>{const a=await p.evaluate(()=>({marker:localStorage.getItem('malixLocalOwnerV1'),journal:localStorage.getItem('malixSnapshotJournalV1'),meta:JSON.parse(localStorage.getItem('malix-cloud-meta-v2')||'null')}));assert.equal(a.marker,id);assert.equal(a.journal,null);assert.equal(a.meta.userId,id);assert.deepEqual(a.meta.lastSyncedSnapshot,base.state);assert.equal(Date.parse(a.meta.lastSeenRemoteAt),Date.parse(base.updated_at));return {owner:id,marker:a.marker,journal:a.journal,raw:await rawOld(p),base:base.state,version:base.updated_at}};
const syncAck=(p,t,result)=>acknowledge(p,t,{state:result.state,updated_at:result.version});
async function restoreLegacy(p,id,raw,version,base){
 await p.goto(oldOrigin+'/missing-test-page');
 await p.evaluate(async({id,raw,version,base})=>{
  for(const [k,v] of Object.entries(raw))localStorage.setItem(k,v);
  const entries=Object.entries(base).sort(([a],[b])=>a<b?-1:a>b?1:0),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(entries)))),b=>b.toString(16).padStart(2,'0')).join('');
  localStorage.setItem('malixLocalOwnerV1',id);localStorage.setItem('malix-cloud-meta-v2',JSON.stringify({userId:id,lastSeenRemoteAt:version,lastSyncedSnapshotHash:hash,lastSyncedSnapshot:base}));
 },{id,raw,version,base});
}
async function run(){
 oldOrigin=await listen(oldServer);newOrigin=await listen(newServer);browser=await chromium.launch();
 const aId=await create(emails[0]),bId=await create(emails[1]);
 const expired=await authToken(emails[0]); // real GoTrue-issued token, no forged JWT
 const getA=()=>loginToken(emails[0]),getB=()=>loginToken(emails[1]);
 let aToken=await getA(),bToken=await getB();
 const aBase=(await json(await write('user_app_state',aId,aToken,original),'seed legacy A'))[0];
 const bBase=(await json(await write('user_app_state',bId,bToken,original),'seed legacy B'))[0];
 const old=await context(),oldTab=await old.newPage();await oldLogin(oldTab,emails[0]);
 sameRaw((await rawOld(oldTab))[TIME],original[TIME]);
 await old.setOffline(true);
 await oldTab.evaluate(({TIME,record})=>{const a=JSON.parse(localStorage.getItem(TIME));a.push(record);localStorage.setItem(TIME,JSON.stringify(a))},{TIME,record:event('offline-old')});
 let exported=await exportOld(oldTab,aId,aBase);
 let prep=await gw.prepare(aToken,exported);
 assert.equal((await gw.status(aToken)).phase,'prepared');
 assert.equal(await row('malix_4b5_state',aId,aToken),null);
 // Interruption before readback: legacy remains live, other account unaffected.
 const repeat=await gw.prepare(aToken,exported,prep.attempt);assert.equal(repeat.attempt,prep.attempt);
 await fail(()=>gw.activate(aToken,prep,{raw:prep.candidate,token:{owner:'synthetic-'+aId,session:'wrong'}}),'unverified-migration');
 const bWrite=(await json(await write('user_app_state',bId,bToken,add(original,'B-legacy'),bBase.updated_at),'B remains legacy'))[0];assert.ok(bWrite);
 const aRace=(await json(await write('user_app_state',aId,aToken,add(original,'old-remote-race'),aBase.updated_at),'legacy allowed during preparation'))[0];assert.ok(aRace);
 const tmp=await context(),tmpPage=await tmp.newPage(),wrong=await setupNew(tmpPage,emails[0],aId,prep.candidate,'malix-4b4-synthetic-aborted-candidate');
 let actualA=await tmpPage.evaluate(()=>actualToken);
 await fail(()=>gw.activate(actualA,prep,wrong),'activation-stale');assert.equal(await row('malix_4b5_state',aId,actualA),null);
 assert.equal((await gw.status(actualA)).phase,'prepared');
 sameRaw(await rawOld(oldTab),exported.raw);
 await tmp.close();
 pass('interrupted preparation and stale activation fail closed; other account remains writable');
 // Rebase explicitly using verified old base and actual new remote. Preserve both.
 const candidate=merge(exported.base,exported.raw,aRace.state);assert.equal(candidate.status,'merged');
 exported={...exported,base:aRace.state,version:aRace.updated_at,raw:candidate.state};
 aToken=await getA();prep=await gw.prepare(aToken,exported);
 await fail(()=>gw.prepare(bToken,exported),'foreign-or-invalid-export');
 const n=await context(),p=await n.newPage(),v=await setupNew(p,emails[0],aId,prep.candidate,'malix-4b4-synthetic-4b6-a');
 aToken=await p.evaluate(()=>actualToken);
 // Real account change while transition is prepared, no A activation by B.
 await fail(()=>gw.activate(bToken,prep,v),'unverified-migration');
 assert.equal((await gw.status(aToken)).phase,'prepared');
 const active=await gw.activate(aToken,prep,await localRead(p));sameRaw(active.state,prep.candidate);
 const activatedAgain=await gw.activate(aToken,prep,await localRead(p));assert.equal(activatedAgain.already,true);assert.equal(activatedAgain.version,active.version);
 let current=await syncAck(p,v.token,active);
 // Atomic account-specific server gate, no global privilege revoke.
 const denied=await write('user_app_state',aId,aToken,add(active.state,'forbidden'),aRace.updated_at);assert.ok(!denied.ok);
 const newBypass=await write('malix_4b5_state',aId,aToken,{},active.version);assert.ok(!newBypass.ok);
 const b2=(await json(await write('user_app_state',bId,bToken,add(bWrite.state,'B-still-live'),bWrite.updated_at),'B legacy still live'))[0];assert.ok(b2);
 sameRaw((await row('user_app_state',aId,aToken)).state,aRace.state);sameRaw((await row('malix_4b5_state',aId,aToken)).state,active.state);
 pass('verified migration activates per account atomically and idempotently; direct old/new bypass blocked');
 // True already-loaded legacy build attempts its normal sync when reconnected.
 await old.setOffline(false);
 const attemptResponse=oldTab.waitForResponse(r=>r.url().includes('/rest/v1/user_app_state')&&['PATCH','POST'].includes(r.request().method()),{timeout:12000});
 await oldTab.evaluate(({TIME,record})=>{const a=JSON.parse(localStorage.getItem(TIME));a.push(record);localStorage.setItem(TIME,JSON.stringify(a))},{TIME,record:event('late-old')});
 const oldResponse=await attemptResponse.catch(()=>null);
 // A newer remote base can make legacy stop in conflict before PATCH; record
 // the exact UI network outcome rather than claiming a denied request.
 console.log('LEGACY NETWORK '+JSON.stringify({writeAttemptObserved:!!oldResponse,status:oldResponse?.status()??null}));
 sameRaw((await row('malix_4b5_state',aId,aToken)).state,active.state);
 const lateRaw=await rawOld(oldTab);assert.ok(JSON.parse(lateRaw[TIME]).some(x=>x.id==='late-old'));
 // An older device's actual common base must be independently known. This
 // first device diverged from the accepted transition base; reject unknown base.
 const unverified={owner:aId,marker:aId,journal:null,raw:lateRaw,base:aBase.state,version:aBase.updated_at};
 await fail(()=>gw.issueImport(aToken,unverified,prep.attempt),'unverified-base');
 // Create a second actual older app client from the VERIFIED frozen base.
 const lateCtx=await context(),latePage=await lateCtx.newPage();await oldLogin(latePage,emails[0]);await lateCtx.setOffline(true);
 await latePage.evaluate(({TIME,e})=>{const a=JSON.parse(localStorage.getItem(TIME));a.push(e);localStorage.setItem(TIME,JSON.stringify(a))},{TIME,e:event('late-verified')});
 const late=await exportOld(latePage,aId,aRace);
 const signed=await gw.issueImport(aToken,late,prep.attempt);
 await fail(()=>gw.importLegacy(bToken,signed),'foreign-or-invalid-export');
 await fail(()=>gw.importLegacy(aToken,{...signed,raw:add(late.raw,'tampered')}),'signature');
 const unsynced=await change(p,current.token,'new-online');
 let saved=await gw.save(aToken,current.base.version,unsynced.raw);current=await syncAck(p,unsynced.token,saved);
 const imported=await gw.importLegacy(aToken,signed);assert.equal(imported.status,'merged');
 assert.ok(JSON.parse(imported.state[TIME]).some(x=>x.id==='late-verified'));assert.ok(JSON.parse(imported.state[TIME]).some(x=>x.id==='new-online'));assert.ok(JSON.parse(imported.state[TIME]).some(x=>x.id==='offline-old'));
 const replay=await gw.importLegacy(aToken,signed);assert.equal(replay.already,true);assert.equal(replay.version,imported.version);
 assert.equal(JSON.parse(imported.state[TIME]).filter(x=>x.id==='late-verified').length,1);assert.equal(imported.state['malix-future-test'],original['malix-future-test']);
 // Conflicting same DAY object: retain the original envelope and server state.
 const localDay=await p.evaluate(t=>store.mutate(proof,t,[{kind:'day-patch',date:'2026-10-03',fields:{good:'new conflict'}}]),current.token);
 const mergedLocal=merge(saved.state,localDay.raw,imported.state);assert.equal(mergedLocal.status,'merged');
 saved=await gw.save(aToken,imported.version,mergedLocal.state);
 current=await p.evaluate(({t,remote,final,base})=>store.reconcile(proof,t,{owner:proof.owner,version:final.version,raw:final.state,expectedBase:base,remoteBeforeVersion:remote.version,remoteBefore:remote.state}),{t:localDay.token,remote:imported,final:saved,base:current.base.version});
 const conflictSource={...late,raw:{...late.raw,[DAY]:JSON.stringify({[date]:{good:'old conflict',unknown:7}})}};
 const conflict=await gw.importLegacy(aToken,await gw.issueImport(aToken,conflictSource,prep.attempt));assert.equal(conflict.status,'conflict');sameRaw((await row('malix_4b5_state',aId,aToken)).state,saved.state);
 const stored=gw.sql("select jsonb_build_object('count',count(*),'conflicts',count(*) filter(where outcome->>'status'='conflict')) from malix_4b6_private.imports where user_id='"+aId+"'::uuid");assert.deepEqual(stored,{count:2,conflicts:1});
 pass('authenticated late import: unknown base/foreign/tampered rejected, repeated merge idempotent, conflict archived');
 const importCopies=await gw.importConflicts(aToken);assert.equal(importCopies.length,1);
 const archive=importCopies[0];sameRaw(archive.local,conflictSource.raw);sameRaw(archive.base,conflictSource.base);sameRaw(archive.remote,saved.state);
 assert.deepEqual(await gw.importConflicts(bToken),[]);
 await fail(()=>gw.recoverImportConflict(bToken,archive.attempt,archive.digest,'local'),'archive-not-found');
 await fail(()=>gw.recoverImportConflict(aToken,archive.attempt,'0'.repeat(64),'local'),'archive-not-found');
 for(const choice of ['local','base','remote'])sameRaw((await gw.recoverImportConflict(aToken,archive.attempt,archive.digest,choice)).raw,archive[choice]);
 const importRecoveryCtx=await context(),importRecoveryPage=await importRecoveryCtx.newPage();
 const importRecovery=await gw.recoverImportConflict(aToken,archive.attempt,archive.digest,'local');
 const recoveredImport=await setupNew(importRecoveryPage,emails[0],aId,importRecovery.raw,'malix-4b4-synthetic-import-recovery');
 sameRaw(recoveredImport.raw,archive.local);sameRaw((await localRead(importRecoveryPage)).raw,archive.local);
 sameRaw((await row('malix_4b5_state',aId,aToken)).state,saved.state);
 await importRecoveryCtx.close();
 pass('G4B6-03 exact owner-only archived import restored in separate IDB without overwriting active state');

 // Real session refresh during an actual queued IndexedDB transaction. Keep
 // the session id fixed, and verify newly refreshed token against GoTrue.
 const qPage=await n.newPage();await qPage.goto(newOrigin);await qPage.evaluate(async({name,proof})=>{window.proof=proof;window.store=Malix4B4Synthetic.factory({name});await store.read(proof)}, {name:'malix-4b4-synthetic-4b6-a',proof:await p.evaluate(()=>proof)});
 await p.evaluate(async()=>{window.hold=false;window.holding=false;const r=indexedDB.open('malix-4b4-synthetic-4b6-a',1);await new Promise((resolve,reject)=>{r.onerror=()=>reject(r.error);r.onsuccess=()=>{window.holdDb=r.result;const tx=holdDb.transaction('records','readwrite'),st=tx.objectStore('records');const loop=()=>{const req=st.get('active');req.onsuccess=()=>{window.holding=true;if(!window.hold)loop()}};loop();tx.oncomplete=()=>holdDb.close();resolve()}})});
 await p.waitForFunction(()=>window.holding===true);
 const pending=change(qPage,current.token,'queued-refresh');
 const refreshed=await p.evaluate(async()=>{const r=await client.auth.refreshSession();if(r.error)throw r.error;const check=await client.auth.getUser(r.data.session.access_token);if(check.error)throw check.error;return r.data.session.access_token});
 assert.equal(claims(refreshed).session_id,claims(aToken).session_id);assert.equal((await gw.identity(refreshed)).uid,aId);aToken=refreshed;
 await p.evaluate(()=>window.hold=true);const queued=await pending;
 saved=await gw.save(aToken,current.base.version,queued.raw);current=await syncAck(p,queued.token,saved);await qPage.close();
 pass('real refresh during queued IDB write retains session identity; authenticated server save');
 // Local unsynced backup, trusted independent checkpoint and replay rejection.
 const post=await change(p,current.token,'unsynced-before-rollback');
 const backup=await p.evaluate(t=>store.exportBackup(proof,t),post.token);
 const firstCp=await gw.checkpoint(aToken,backup,saved.version);
 let newest=await change(p,post.token,'latest-unsynced');
 let newestBackup=await p.evaluate(t=>store.exportBackup(proof,t),newest.token);
 let cp=await gw.checkpoint(aToken,newestBackup,saved.version);
 // Recreate the gateway instance: neither its original in-memory key nor
 // in-process state is shared. The private DB ledger is the authority.
 const restartedGateway=gateway({api:api.origin,anon,db:process.env.DB_URL,merge});
 assert.deepEqual(await restartedGateway.verifyBackup(aToken,cp,newestBackup),await gw.verifyBackup(aToken,cp,newestBackup));
 assert.deepEqual(await restartedGateway.importConflicts(aToken),importCopies);
 const helper=spawnSync(process.execPath,['-e',`const fs=require('node:fs');const {gateway}=require(process.argv[1]);const input=JSON.parse(fs.readFileSync(0,'utf8'));const gw=gateway({api:new URL(process.env.API_URL).origin,anon:process.env.ANON_KEY||process.env.PUBLISHABLE_KEY,db:process.env.DB_URL,merge:null});gw.verifyBackup(input.token,input.cp,input.bundle).then(v=>process.stdout.write(JSON.stringify(v))).catch(()=>{process.exitCode=1})`,path.join(__dirname,'transition-gateway-4b6.cjs')],{input:JSON.stringify({token:aToken,cp,bundle:newestBackup}),encoding:'utf8'});
 assert.equal(helper.status,0,'separate gateway process failed trusted verification');
 assert.deepEqual(JSON.parse(helper.stdout),await gw.verifyBackup(aToken,cp,newestBackup));

 await fail(()=>restartedGateway.checkpoint(aToken,backup,saved.version),'stale-checkpoint');
 pass('G4B6-02 persistent test ledger signature across gateway recreation and delayed old checkpoint rejected');

 await fail(()=>gw.verifyBackup(aToken,firstCp,backup),'stale-checkpoint');
 await fail(()=>gw.verifyBackup(bToken,cp,newestBackup),'foreign-backup');
 await fail(()=>gw.verifyBackup(aToken,cp,{...newestBackup,state:{...newestBackup.state,raw:{}}}),'backup-integrity');
 await fail(()=>gw.verifyBackup(aToken,{...cp,manifest:{...cp.manifest,digest:'0'.repeat(64)}},newestBackup),'signature');
 // A later unsynced local write makes even the latest server checkpoint
 // unsuitable for rollback of this participating source device.
 newest=await change(p,newest.token,'after-checkpoint-unsynced');
 const advancedSource=await localRead(p);
 await fail(()=>gw.verifyBackup(aToken,cp,newestBackup,advancedSource),'source-advanced');
 newestBackup=await p.evaluate(t=>store.exportBackup(proof,t),newest.token);
 cp=await gw.checkpoint(aToken,newestBackup,saved.version);
 assert.deepEqual(await gw.verifyBackup(aToken,cp,newestBackup,await localRead(p)),await gw.verifyBackup(aToken,cp,newestBackup));
 pass('G4B6-02 later unsynced participating-device revision requires a new trusted checkpoint');
 const expected=await gw.verifyBackup(aToken,cp,newestBackup);
 const restoreCtx=await context(),restorePage=await restoreCtx.newPage();await restorePage.goto(newOrigin);
 const restored=await restorePage.evaluate(async({backup,expected})=>{const s={owner:backup.state.owner,session:'rollback-test',verified:true};const st=Malix4B4Synthetic.factory({name:'malix-4b4-synthetic-rollback-4b6'});return (await st.restore(s,backup,expected)).raw},{backup:newestBackup,expected});
 sameRaw(restored,newest.raw);
 // Authorize only the actual fresh rollback client's session. Previously
 // loaded clients remain fenced even after the legacy server row is active.
 const preRollback=await restoreCtx.newPage();await oldLogin(preRollback,emails[0]);
 const legacyToken=await preRollback.evaluate(()=>{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(/^sb-.*-auth-token$/.test(k)){const x=JSON.parse(localStorage.getItem(k));if(x?.access_token)return x.access_token}}throw Error('missing actual legacy session')});
 assert.equal((await gw.identity(legacyToken)).uid,aId);await preRollback.close();
 await fail(()=>gw.rollback(aToken,cp,newestBackup,restored,bToken,()=>localRead(p)),'rollback-session');
 const roll=await gw.rollback(aToken,cp,newestBackup,restored,legacyToken,()=>localRead(p));assert.equal(roll.phase,'legacy');
 assert.equal(await row('malix_4b5_state',aId,aToken),null);
 await fail(()=>gw.save(aToken,saved.version,newest.raw),'stale');
 const staleOld=await write('user_app_state',aId,aToken,original,roll.version);assert.equal(staleOld.status,403);
 const legacyPage=await restoreCtx.newPage();await restoreLegacy(legacyPage,aId,restored,roll.version,roll.state);await legacyPage.goto(oldOrigin);await expect(legacyPage.locator('#malixAuthGate')).toBeHidden({timeout:30000});await legacyPage.waitForFunction(()=>window.malixAccountDataReady?.(true)===true,{},{timeout:20000});
 sameRaw(await rawOld(legacyPage),restored);
 const next=add(restored,'old-after-rollback');await legacyPage.evaluate(({TIME,raw})=>localStorage.setItem(TIME,raw[TIME]),{TIME,raw:next});
 // Genuine legacy cloud-sync auto push, not a harness POST.
 let synced=null;for(let i=0;i<60;i++){synced=await row('user_app_state',aId,await getA());if(eq(synced?.state,next))break;await sleep(250)}
 sameRaw(synced.state,next);assert.ok(JSON.parse(synced.state[TIME]).some(x=>x.id==='latest-unsynced'));assert.equal(await row('malix_4b5_state',aId,await getA()),null);
 pass('trusted latest checkpoint, actual legacy restart and normal cloud sync after atomic rollback');
 // A new login after rollback has a new server-issued session. It must be
 // writable without reopening the earlier session, even against fresh CAS.
 const freshCtx=await context(),freshPage=await freshCtx.newPage();await oldLogin(freshPage,emails[0]);
 sameRaw(await rawOld(freshPage),next);
 const freshToken=await freshPage.evaluate(()=>{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(/^sb-.*-auth-token$/.test(k)){const x=JSON.parse(localStorage.getItem(k));if(x?.access_token)return x.access_token}}throw Error('missing fresh session')});
 assert.notEqual(claims(freshToken).session_id,claims(legacyToken).session_id);
 const later=add(next,'fresh-after-rollback');await freshPage.evaluate(({TIME,raw})=>localStorage.setItem(TIME,raw[TIME]),{TIME,raw:later});
 let freshSynced=null;for(let i=0;i<60;i++){freshSynced=await row('user_app_state',aId,freshToken);if(eq(freshSynced?.state,later))break;await sleep(250)}
 sameRaw(freshSynced.state,later);
 assert.equal((await write('user_app_state',aId,aToken,original,freshSynced.updated_at)).status,403);
 await fail(()=>gw.prepare(aToken,{owner:aId,marker:aId,journal:null,raw:later,base:later,version:freshSynced.updated_at}),'rollback-session');
 sameRaw((await row('user_app_state',aId,freshToken)).state,later);
 pass('G4B6-01 fresh real legacy login writes after rollback; pre-fence session and gateway reactivation denied');

 // An unsynced prototype logout must refuse. Real logout invalidates session.
 const oldProof=await p.evaluate(()=>proof);await expectReject(p,'logout',[oldProof,newest.token,{owner:oldProof.owner,version:saved.version,raw:saved.state}],'unsynced');
 const revoked=aToken;await p.evaluate(async()=>{const r=await client.auth.signOut({scope:'local'});if(r.error)throw r.error});
 let revokeResult;try{await gw.status(revoked);revokeResult='accepted'}catch(e){revokeResult=e.code}assert.ok(['authentication','session'].includes(revokeResult));
 pass('unsynced logout refused; actual revoked session denied by gateway');
 // Deletion competes with a prepared migration: tombstone is durable and
 // prevents old or new server writes and all retained import/checkpoint data.
 aToken=await getA();const live=(await row('user_app_state',aId,aToken));
 const delPrep=await gw.prepare(aToken,{owner:aId,marker:aId,journal:null,raw:live.state,base:live.state,version:live.updated_at});
 const delCtx=await context(),delPage=await delCtx.newPage(),dv=await setupNew(delPage,emails[0],aId,delPrep.candidate,'malix-4b4-synthetic-delete-race');
 const delToken=await delPage.evaluate(()=>actualToken);
 const er=await gw.erase(delToken);assert.equal(er.phase,'deleted');
 await fail(()=>gw.activate(delToken,delPrep,dv),'deleted');
 await fail(()=>gw.prepare(delToken,{owner:aId,marker:aId,journal:null,raw:live.state,base:live.state,version:live.updated_at}),'unverified-base');
 assert.equal(await row('user_app_state',aId,delToken),null);assert.equal(await row('malix_4b5_state',aId,delToken),null);
 assert.ok(!(await write('user_app_state',aId,delToken,original)).ok);
 const counts=gw.sql("select jsonb_build_object('imports',(select count(*) from malix_4b6_private.imports where user_id='"+aId+"'::uuid),'checkpoints',(select count(*) from malix_4b6_private.checkpoints where user_id='"+aId+"'::uuid),'phase',(select phase from malix_4b6_private.transition where user_id='"+aId+"'::uuid))");assert.deepEqual(counts,{imports:0,checkpoints:0,phase:'deleted'});
 // Explicit cleanup of every participating synthetic browser context. Close
 // older app pages first so timers cannot recreate data. Offline real devices
 // cannot be remotely wiped: tombstone denies their later upload.
 for(const c of [old,n,lateCtx,restoreCtx,freshCtx,delCtx]){await c.setOffline(false);for(const pg of c.pages())await pg.close();for(const o of [oldOrigin,newOrigin]){const pg=await c.newPage();await pg.goto(o+'/missing-test-page');await pg.evaluate(async()=>{localStorage.clear();sessionStorage.clear();if(indexedDB.databases){for(const x of await indexedDB.databases())if(x.name)await new Promise((res,rej)=>{const q=indexedDB.deleteDatabase(x.name);q.onsuccess=res;q.onerror=()=>rej(q.error);q.onblocked=()=>rej(Error('blocked delete'))})}});assert.equal(await pg.evaluate(()=>localStorage.length),0);assert.equal(await pg.evaluate(async()=>indexedDB.databases?(await indexedDB.databases()).length:0),0);await pg.close()}await c.close()}
 sameRaw((await row('user_app_state',bId,await getB())).state,b2.state);
 pass('prepared migration loses to deletion tombstone; all local test contexts and server retained copies cleared; B unchanged');
 // Use an actually issued token past exp (not forged). Local auth lifetime is
 // shortened by CI, do not depend on paid session configuration.
 const exp=claims(expired.access_token).exp;assert.ok(exp-Math.floor(Date.now()/1000)<180,'test auth JWT lifetime not constrained');
 await sleep(Math.max(0,(exp+2)*1000-Date.now()));
 let expiryResult;try{await gw.status(expired.access_token);expiryResult='accepted'}catch(e){expiryResult=e.code}assert.ok(['authentication','session'].includes(expiryResult));assert.ok(Date.now()/1000>exp);
 console.log('REAL EXPIRY '+JSON.stringify({issuedByGoTrue:true,pastExp:true,gateway:expiryResult,authEndpoint:(await req('/auth/v1/user',{token:expired.access_token})).status}));pass('actual GoTrue access token past exp rejected by gateway');
 console.log('4B6 COMPLETE '+JSON.stringify({actualLocalSupabase:true,actualLegacyBuild:process.env.MALIX_LEGACY_SHA||'branch',perAccount:true,realRollbackSync:true,fullProductionMigration:false,physicalMobile:false}));
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();oldServer.close();newServer.close()});
