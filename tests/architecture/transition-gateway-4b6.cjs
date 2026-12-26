// Trusted LOCAL TEST gateway. Never expose the DB credential/HMAC key to browsers.
'use strict';
const {spawnSync}=require('node:child_process'),{createHash,createHmac,randomUUID,timingSafeEqual}=require('node:crypto');
const stable=v=>Array.isArray(v)?'['+v.map(stable).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v);
const hash=v=>createHash('sha256').update(stable(v)).digest('hex');
const eq=(a,b)=>stable(a)===stable(b);
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const rawMap=v=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.entries(v).every(([k,s])=>k.startsWith('malix-')&&!k.startsWith('malix-cloud-meta')&&k!=='malix-explicit-logout-v1'&&typeof s==='string')&&Buffer.byteLength(JSON.stringify(v))<8*1024*1024;
const err=code=>Object.assign(new Error(code),{code});
const must=(x,code)=>{if(!x)throw err(code)};
const sqlJson=v=>"convert_from(decode('"+Buffer.from(JSON.stringify(v)).toString('base64')+"','base64'),'UTF8')::jsonb";
function gateway({api,anon,db,merge,restricted=false}){
 const endpoint=new URL(api),dsn=new URL(db);
 must(endpoint.href==='http://127.0.0.1:54321/'&&['postgresql:','postgres:'].includes(dsn.protocol)&&['127.0.0.1','localhost'].includes(dsn.hostname)&&dsn.port==='54322'&&dsn.pathname==='/postgres'&&!dsn.search&&!dsn.hash&&dsn.username&&dsn.password&&(!restricted||dsn.username==='malix_4b03_bridge'),'local-only');
 // Do not let inherited libpq settings override the isolated connection.
 const pgEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('PG')));
 pgEnv.PGCONNECT_TIMEOUT='5';
 const secret=sql(restricted?'select malix_4b6_private.bridge_key_4b03()':"select to_json(signing_key) from malix_4b6_private.gateway_secret where singleton");
 must(typeof secret==='string'&&/^[0-9a-f]{64}$/.test(secret),'trusted-key');
 const key=Buffer.from(secret,'hex');
 const sign=v=>createHmac('sha256',key).update(stable(v)).digest('hex');
 function seal(v){return {...v,signature:sign(v)}}
 function unseal(v){must(v&&typeof v==='object'&&typeof v.signature==='string'&&/^[0-9a-f]{64}$/.test(v.signature),'signature');const {signature,...payload}=v;must(timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(sign(payload),'hex')),'signature');return payload}
 function sql(query){
  const r=spawnSync('psql',[db,'-XAt','-v','ON_ERROR_STOP=1','-c',query],{encoding:'utf8',maxBuffer:24*1024*1024,env:pgEnv,timeout:30000});
  must(r.status===0,'database-command');try{return JSON.parse(r.stdout.trim())}catch{throw err('database-response')}
 }
 async function identity(token){
  const r=await fetch(api+'/auth/v1/user',{headers:{apikey:anon,Authorization:'Bearer '+token},redirect:'error'});must(r.ok,'authentication');const user=await r.json();
  let claims;try{claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url'))}catch{throw err('authentication')}
  must(uuid(user.id)&&claims.sub===user.id&&uuid(claims.session_id)&&Number.isSafeInteger(claims.exp)&&claims.exp>Math.floor(Date.now()/1000),'authentication');
  return {uid:user.id,sid:claims.session_id,exp:claims.exp};
 }
 function command(id,c){
  must(uuid(id.uid)&&uuid(id.sid)&&Number.isSafeInteger(id.exp),'identity');
  return sql("select malix_4b6_private.command('"+id.uid+"'::uuid,'"+id.sid+"'::uuid,"+id.exp+","+sqlJson(c)+")");
 }
 const checked=r=>{must(r.ok,r.code||'command');return r};
 async function current(id,table){
  must(['user_app_state','malix_4b5_state'].includes(table),'table');
  return sql(restricted?"select malix_4b6_private.bridge_state_4b03('"+id.uid+"'::uuid,'"+table+"')":"select coalesce((select jsonb_build_object('state',state,'version',updated_at) from public."+table+" where user_id='"+id.uid+"'::uuid),'null'::jsonb)");
 }
 function validateExport(id,e){
  must(e&&e.owner===id.uid&&e.marker===id.uid&&e.journal===null&&rawMap(e.raw)&&rawMap(e.base)&&typeof e.version==='string','foreign-or-invalid-export');
 }
 async function prepare(token,e,attempt=randomUUID()){
  const id=await identity(token);validateExport(id,e);must(uuid(attempt),'attempt');
  const remote=await current(id,'user_app_state');must(remote&&remote.version&&eq(remote.state,e.base)&&Date.parse(remote.version)===Date.parse(e.version),'unverified-base');
  // Local source may have unsynced data. Never take a stale server base.
  const decision=merge(e.base,e.raw,remote.state);must(decision.status==='merged','conflict');
  return {...checked(command(id,{action:'prepare',attempt,legacy_version:remote.version,legacy_base:remote.state,candidate:decision.state})),candidate:decision.state,owner:id.uid};
 }
 async function activate(token,p,readback){
  const id=await identity(token);must(p.owner===id.uid&&uuid(p.attempt)&&readback?.token?.owner==='synthetic-'+id.uid&&readback.token.session===id.sid&&eq(readback.raw,p.candidate),'unverified-migration');
  return checked(command(id,{action:'activate',attempt:p.attempt,verified_raw:readback.raw}));
 }
 async function initialize(token){return checked(command(await identity(token),{action:'initialize'}))}
 async function status(token){return checked(command(await identity(token),{action:'status'}))}
 async function save(token,expected,state,receivedRecovery){const id=await identity(token);must(rawMap(state)&&(receivedRecovery===undefined||uuid(receivedRecovery)),'invalid-state');return checked(command(id,{action:'save',expected,state,receivedRecovery}))}
 async function syncRead(token){const id=await identity(token),r=checked(command(id,{action:'sync-read'}));must(rawMap(r.state)&&typeof r.version==='string'&&(r.recovery===null||uuid(r.recovery?.id)&&typeof r.recovery.version==='string'),'invalid-state');return r}
 async function missingOriginalReview(token){
  const id=await identity(token),r=checked(command(id,{action:'missing-original-review'}));
  must(r.owner===id.uid&&uuid(r.attempt)&&typeof r.legacyVersion==='string'&&typeof r.activatedVersion==='string'&&rawMap(r.legacyBase)&&rawMap(r.candidate)&&rawMap(r.state)&&typeof r.version==='string'&&(r.recovery===null||uuid(r.recovery?.id)&&typeof r.recovery.version==='string'),'missing-original-evidence');
  return r;
 }
 async function readRecoveryReception(token){const id=await identity(token),r=checked(command(id,{action:'read-recovery-reception'}));verifiedRecoveryResult(id,r.result?.preparation_id,r);const prep=recoveryReceipt(id,{receipt:r.preparation,current:false}).receipt;must(prep.status==='applied'&&prep.id===r.result.preparation_id&&hash(r.result.raw)===prep.copy_hash&&eq(prep.raw,r.result.raw)&&rawMap(r.state)&&typeof r.version==='string','invalid-result');return r}
 async function issueImport(token,e,attempt){
  const id=await identity(token);validateExport(id,e);must(uuid(attempt),'attempt');
  // Verify independent old server base; never trust a base embedded by a client.
  const t=sql(restricted?"select malix_4b6_private.bridge_transition_4b03('"+id.uid+"'::uuid)":"select coalesce((select jsonb_build_object('attempt',attempt,'phase',phase,'base',legacy_base,'version',legacy_version) from malix_4b6_private.transition where user_id='"+id.uid+"'::uuid),'null'::jsonb)");
  must(t?.phase==='active'&&t.attempt===attempt&&eq(t.base,e.base)&&Date.parse(t.version)===Date.parse(e.version),'unverified-base');
  return seal({kind:'legacy-import',owner:id.uid,attempt,base:e.base,raw:e.raw,sourceVersion:e.version});
 }
 async function importLegacy(token,envelope){
  const id=await identity(token),e=unseal(envelope);must(e.kind==='legacy-import'&&e.owner===id.uid&&rawMap(e.raw)&&rawMap(e.base)&&uuid(e.attempt),'foreign-or-invalid-export');
  const remote=await current(id,'malix_4b5_state');must(remote,'phase');const result=merge(e.base,remote.state,e.raw);
  // A repeated exact envelope returns recorded outcome, never reapplies it.
  return checked(command(id,{action:'import',attempt:e.attempt,digest:hash(e),envelope,base:e.base,expected:remote.version,decision:result.status,merged:result.state??null}));
 }
 async function importConflicts(token){
  const id=await identity(token),r=checked(command(id,{action:'list-import-conflicts'}));
  return r.entries.map(entry=>{const e=unseal(entry.envelope);
   must(e.owner===id.uid&&e.attempt===entry.attempt&&hash(e)===entry.digest&&rawMap(e.raw)&&rawMap(e.base)&&rawMap(entry.outcome.state),'invalid-archive');
   return {attempt:entry.attempt,digest:entry.digest,local:e.raw,base:e.base,remote:entry.outcome.state,remoteVersion:entry.outcome.version};
  });
 }
 async function recoverImportConflict(token,attempt,digest,choice){
  must(uuid(attempt)&&typeof digest==='string'&&/^[0-9a-f]{64}$/.test(digest)&&['local','base','remote'].includes(choice),'invalid-recovery');
  const entries=await importConflicts(token),entry=entries.find(x=>x.attempt===attempt&&x.digest===digest);
  must(entry,'archive-not-found');
  // Return an exact separate recovery copy. Never replace the active row.
  return {attempt,digest,choice,raw:entry[choice],remoteVersion:entry.remoteVersion};
 }
 async function saveImportCopy(token,attempt,digest,choice){
  const id=await identity(token),copy=await recoverImportConflict(token,attempt,digest,choice);
  return checked(command(id,{action:'save-import-copy',...copy}));
 }
 async function listImportCopies(token){
  const id=await identity(token),r=checked(command(id,{action:'list-import-copies'}));
  must(Array.isArray(r.copies)&&r.copies.every(c=>c.owner===id.uid&&uuid(c.attempt)&&typeof c.digest==='string'&&/^[0-9a-f]{64}$/.test(c.digest)&&['local','base','remote'].includes(c.choice)&&rawMap(c.raw)),'invalid-archive');
  return r.copies;
 }
 // Only stored, authenticated import copies can be prepared. No client
 // snapshot is accepted as the archive contents and no active-state write.
 function recoveryReceipt(id,r){
  const c=r.receipt;
  must(c&&c.user_id===id.uid&&uuid(c.id)&&uuid(c.prepared_session)&&uuid(c.attempt)&&typeof c.digest==='string'&&/^[0-9a-f]{64}$/.test(c.digest)&&['local','base','remote'].includes(c.choice)&&rawMap(c.raw)&&hash(c.raw)===c.copy_hash&&typeof c.server_version==='string'&&typeof c.created_at==='string'&&typeof r.current==='boolean','invalid-preparation');
  must((c.prior_result_id===null||uuid(c.prior_result_id))&&(c.predecessor===null||uuid(c.predecessor))&&((['prepared','applied'].includes(c.status)&&c.cancelled_at===null&&c.cancelled_session===null&&(c.status!=='applied'||r.current===false))||(c.status==='cancelled'&&typeof c.cancelled_at==='string'&&uuid(c.cancelled_session)&&r.current===false)),'invalid-preparation');
  return {ok:true,receipt:c,current:r.current};
 }
 async function prepareRecovery(token,selection,predecessor=null,receivedRecovery=undefined,next=false){
  const id=await identity(token);
  must((predecessor===null||uuid(predecessor))&&(receivedRecovery===undefined||uuid(receivedRecovery))&&(!next||uuid(receivedRecovery)),'invalid-preparation');
  const {attempt,digest,choice,copyHash,expected}=selection||{};
  must(uuid(attempt)&&typeof digest==='string'&&/^[0-9a-f]{64}$/.test(digest)&&['local','base','remote'].includes(choice)&&typeof copyHash==='string'&&/^[0-9a-f]{64}$/.test(copyHash)&&typeof expected==='string'&&Number.isFinite(Date.parse(expected)),'invalid-preparation');
  const copies=await listImportCopies(token),saved=copies.find(c=>c.attempt===attempt&&c.digest===digest&&c.choice===choice);
  must(saved&&saved.owner===id.uid,'archive-not-found');
  const original=await recoverImportConflict(token,attempt,digest,choice);
  must(eq(saved.raw,original.raw)&&hash(saved.raw)===copyHash,'copy-mismatch');
  return recoveryReceipt(id,checked(command(id,{action:next?'start-next-recovery':predecessor===null?'prepare-recovery':'renew-recovery',predecessor,receivedRecovery,attempt,digest,choice,copyHash,expected,raw:saved.raw})));
 }
 async function renewRecovery(token,receiptId,selection,receivedRecovery){
  must(uuid(receiptId),'invalid-preparation');
  return prepareRecovery(token,selection,receiptId,receivedRecovery);
 }
 async function startNextRecovery(token,receiptId,selection,receivedRecovery){
  must(uuid(receiptId)&&uuid(receivedRecovery),'invalid-preparation');
  return prepareRecovery(token,selection,receiptId,receivedRecovery,true);
 }
 async function cancelRecoveryPreparation(token,receiptId){
  const id=await identity(token);must(uuid(receiptId),'invalid-preparation');
  return recoveryReceipt(id,checked(command(id,{action:'cancel-recovery-preparation',id:receiptId})));
 }
 async function readRecoveryPreparation(token,receiptId){
  const id=await identity(token);must(uuid(receiptId),'invalid-preparation');
  return recoveryReceipt(id,checked(command(id,{action:'read-recovery-preparation',id:receiptId})));
 }
 async function latestRecoveryPreparation(token){
  const id=await identity(token),r=checked(command(id,{action:'latest-recovery-preparation'}));
  must(typeof r.version==='string'&&Number.isFinite(Date.parse(r.version)),'invalid-preparation');
  if(r.receipt===null){must(r.current===false,'invalid-preparation');return {ok:true,receipt:null,current:false,version:r.version}}
  return {...recoveryReceipt(id,r),version:r.version};
 }
 // Separate explicit confirmation, then application. The local gateway
 // accepts only the prepared identity, hash and version, never client raw.
 function applyIntent(id,input){
  const {expected,copyHash,confirm}=input||{};
  must(uuid(id)&&confirm===true&&typeof expected==='string'&&Number.isFinite(Date.parse(expected))&&typeof copyHash==='string'&&/^[0-9a-f]{64}$/.test(copyHash),'invalid-confirmation');
  return {id,expected,copyHash,confirm};
 }
 async function confirmRecoveryApply(token,receiptId,input){
  const id=await identity(token),intent=applyIntent(receiptId,input);
  const r=checked(command(id,{action:'confirm-recovery-apply',...intent})),c=r.confirmation;
  must(c&&c.user_id===id.uid&&c.session_id===id.sid&&c.preparation_id===receiptId&&uuid(c.id)&&c.copy_hash===intent.copyHash&&Date.parse(c.expected_version)===Date.parse(intent.expected)&&Number.isFinite(Date.parse(c.expires_at)),'invalid-confirmation');
  return r;
 }
 function verifiedRecoveryResult(id,receiptId,r){
  const result=r.result,backup=r.backup;
  must(result&&backup&&result.user_id===id.uid&&backup.user_id===id.uid&&result.preparation_id===receiptId&&backup.preparation_id===receiptId&&uuid(result.id)&&uuid(result.confirmation_id)&&uuid(backup.id)&&result.backup_id===backup.id&&rawMap(result.raw)&&rawMap(backup.raw)&&typeof result.applied_version==='string'&&typeof backup.server_version==='string','invalid-result');
  return r;
 }
 async function applyRecovery(token,receiptId,input){
  const id=await identity(token),intent=applyIntent(receiptId,input),confirmationId=input?.confirmationId;
  must(uuid(confirmationId),'invalid-confirmation');
  const r=verifiedRecoveryResult(id,receiptId,checked(command(id,{action:'apply-recovery',...intent,confirmationId})));
  must(r.result.confirmation_id===confirmationId&&hash(r.result.raw)===intent.copyHash&&Date.parse(r.backup.server_version)===Date.parse(intent.expected),'invalid-result');
  return r;
 }
 async function readRecoveryResult(token,receiptId){
  const id=await identity(token);must(uuid(receiptId),'invalid-confirmation');
  return verifiedRecoveryResult(id,receiptId,checked(command(id,{action:'read-recovery-result',id:receiptId})));
 }
 async function deleteIdentity(token){return checked(command(await identity(token),{action:'delete-identity'}))}
 async function checkpoint(token,bundle,expected){
  const id=await identity(token);must(bundle?.format==='malix-4b4-synthetic-v1'&&bundle.state?.owner==='synthetic-'+id.uid&&bundle.state.session===id.sid&&uuid(bundle.state.epoch)&&Number.isSafeInteger(bundle.state.revision)&&bundle.state.revision>0&&rawMap(bundle.state.raw),'foreign-backup');
  const {digest,...payload}=bundle;must(digest===hash(payload),'backup-integrity');
  const remote=await current(id,'malix_4b5_state');must(remote&&Date.parse(remote.version)===Date.parse(expected)&&Date.parse(bundle.state.base?.version)===Date.parse(expected)&&eq(bundle.state.base?.raw,remote.state),'checkpoint-base');
  const manifest=seal({kind:'checkpoint',owner:id.uid,token:{owner:bundle.state.owner,session:bundle.state.session,epoch:bundle.state.epoch,revision:bundle.state.revision},digest,expected:remote.version,checkpointId:randomUUID()});
  const res=checked(command(id,{action:'checkpoint',expected:remote.version,manifest,bundle}));return {seq:res.seq,manifest};
 }
 async function latest(token){const id=await identity(token),r=checked(command(id,{action:'latest'})),m=unseal(r.manifest);must(m.owner===id.uid&&m.digest===r.bundle.digest,'foreign-backup');return r}
 async function verifyBackup(token,checkpoint,bundle,source){
  const id=await identity(token),m=unseal(checkpoint.manifest);must(m.owner===id.uid,'foreign-backup');
  const trusted=await latest(token);must(trusted.seq===checkpoint.seq&&eq(trusted.manifest,checkpoint.manifest),'stale-checkpoint');
  const {digest,...payload}=bundle;must(hash(payload)===digest&&digest===m.digest&&eq(bundle,trusted.bundle),'backup-integrity');
  const remote=await current(id,'malix_4b5_state');
  must(remote&&Date.parse(remote.version)===Date.parse(m.expected)&&eq(remote.state,bundle.state.base.raw),'stale-checkpoint');
  // Source evidence must be freshly read from the participating device by
  // the trusted test orchestrator. This does not attest disconnected devices.
  if(source!==undefined)must(eq(source?.token,m.token)&&eq(source?.raw,bundle.state.raw),'source-advanced');
  return {token:m.token,digest};
 }
 async function rollback(token,checkpoint,bundle,readback,legacyToken,readSource){
  const id=await identity(token),legacy=await identity(legacyToken);must(legacy.uid===id.uid&&legacy.sid!==id.sid,'rollback-session');await verifyBackup(token,checkpoint,bundle);const m=unseal(checkpoint.manifest);
  must(eq(readback,bundle.state.raw),'rollback-readback');
  must(typeof readSource==='function','source-required');
  const source=await readSource();must(eq(source?.token,m.token)&&eq(source?.raw,bundle.state.raw),'source-advanced');
  return checked(command(id,{action:'rollback',seq:checkpoint.seq,manifest:checkpoint.manifest,expected:m.expected,verified_raw:readback,rollback_session:legacy.sid}));
 }
 async function erase(token){return checked(command(await identity(token),{action:'erase'}))}
 return {identity,prepare,activate,initialize,status,save,syncRead,missingOriginalReview,readRecoveryReception,issueImport,importLegacy,importConflicts,recoverImportConflict,saveImportCopy,listImportCopies,prepareRecovery,renewRecovery,startNextRecovery,cancelRecoveryPreparation,readRecoveryPreparation,latestRecoveryPreparation,confirmRecoveryApply,applyRecovery,readRecoveryResult,deleteIdentity,checkpoint,latest,verifyBackup,rollback,erase,sql};
}
module.exports={gateway,hash,stable,eq};
