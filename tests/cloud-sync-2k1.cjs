// Isolated regression tests for 2K.1. Run: node tests/cloud-sync-2k1.cjs
// No network, Supabase or real user data. Account-panel/status and hash test seams are substituted.
const fs=require('node:fs');
const path=require('node:path');
const suite=async function suite(source,daySource,appSource,kitchenSource,indexSource,lockSource){
 const k="malix-cleaning-square-v2",w="malix-water-v1",t="malix-my-time-v1",META="malix-cloud-meta-v2",OWNER="malixLocalOwnerV1",J="malixSnapshotJournalV1",OLD="malixRecoveryBackupV1",FLAG="malix-explicit-logout-v1",bk=id=>OLD+":"+encodeURIComponent(id);
 const A={id:"synthetic-A",email:"a@example.invalid"},B={id:"synthetic-B",email:"b@example.invalid"},before={[k]:'{"done":{"2026-12-10":{"Kök::Bord":true}},"unknown":{"keep":true}}',[w]:'{"2026-12-10":1}',[t]:'[]'},after={[k]:'{"done":{"2026-12-10":{"Sovrum::Bädda":true}}}',[w]:'{"2026-12-10":2}',"malix-test-new":'{"value":3}'};
 const clone=x=>JSON.parse(JSON.stringify(x)),same=(a,b)=>JSON.stringify(Object.entries(a||{}).sort(([x],[y])=>x.localeCompare(y)))===JSON.stringify(Object.entries(b||{}).sort(([x],[y])=>x.localeCompare(y))),rejects=async fn=>{try{await fn();return false}catch{return true}};
 let m,ls,api,client,remote,session,status,events,fail,reads,log,callbacks,authError,netError,writeError,onSelect,onLogout,onUpdate,onSession,clock,winEvents,docEvents,window,doc,gate,main,reloads,loginCalls;
 class CE{constructor(type,opts={}){this.type=type;this.detail=opts.detail}}
 function makeClient(){
  const req=async(kind,id,payload,expected)=>{
   if(netError)throw Error("synthetic network");
   if(kind==="select"){reads++;if(onSelect)await onSelect(id,reads);if(session?.user?.id!==id)return{data:null,error:Error("synthetic wrong session")};return{data:remote?clone(remote):null,error:null}}
   if(session?.user?.id!==id)return{data:null,error:Error("synthetic wrong session")};
   if(writeError)return{data:null,error:Error("synthetic write")};
   if(kind==="insert"){if(remote)return{data:null,error:Error("duplicate")};remote={state:clone(payload),updated_at:"t"+(++clock)};return{data:[{updated_at:remote.updated_at}],error:null}}
   if(kind==="update"){if(onUpdate)await onUpdate();if(!remote||remote.updated_at!==expected)return{data:[],error:null};remote={state:clone(payload),updated_at:"t"+(++clock)};return{data:[{updated_at:remote.updated_at}],error:null}}
   if(kind==="delete"){remote=null;return{error:null}}
  };
  return{auth:{getSession:async()=>{if(onSession)await onSession();return{data:{session:session?clone(session):null},error:null}},onAuthStateChange:f=>callbacks.push(f),signOut:async()=>{log.push(["auth","signOut"]);if(onLogout)await onLogout();if(authError)return{error:Error("synthetic auth failure")};session=null;callbacks.forEach(f=>f("SIGNED_OUT",null));return{error:null}},signInWithPassword:async()=>{loginCalls++;return{data:{user:session?.user},error:session?null:Error("no synthetic session")}}},from:()=>({select:()=>({eq:(_k,id)=>({maybeSingle:()=>req("select",id)})}),insert:({user_id,state})=>({select:()=>req("insert",user_id,state)}),update:({state})=>({eq:(_k,id)=>({eq:(_t,expected)=>({select:()=>req("update",id,state,expected)})})}),delete:()=>({eq:(_k,id)=>req("delete",id)})})}
 }
 const marker="  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();";
 // The actual sync/auth/gate/storage code is exercised. Only account panel/status and hash are test seams.
 const hook=`renderAccount=()=>{};setStatus=t=>{if(t===CONFLICT_STATUS)conflictStatus=true;report(t)};
 fingerprint=async data=>JSON.stringify(Object.entries(appSnapshot(data)).sort(([a],[b])=>a.localeCompare(b)));
 return {claimAccount,activateAccount,assertAccount,assertLocalMutation,replaceLocalSnapshot,recoverJournal,readJournal,applySnapshot,clearAppData,signOut,signIn,finishAuthentication,handleAuthEvent,runLegacyRecovery,saveRecoveryBackup,recoveryBackup,mergeSnapshotsV1,saveBase,snapshot,baseMeta,push,pull,firstSync,queuePush,stopConflict,wire,init,deleteSyncedData,setUser:u=>{setCurrentUser(u);authInterrupted=false},setClient:c=>{client=c},setBusy:v=>syncing=v,setPending:v=>pendingLocal=v,setLegacy:v=>legacyRecoveryState=v,setConflict:v=>conflictStatus=v,flags:()=>({user,conflictStatus,syncing,pendingLocal,legacyRecoveryState,localGeneration,logoutInProgress,authBusy,authInterrupted,reloadRequired})};`;
 if(!source.includes(marker))throw Error("test hook not found");
 const construct=new Function("window","document","localStorage","Storage","CustomEvent","Date","setTimeout","clearTimeout","crypto","report","console","location","return "+source.replace(marker,hook));
 function setup(v=before,o={}){
  m=new Map(Object.entries(v));if(o.owner!==null)m.set(OWNER,o.owner||A.id);remote=o.remote===undefined?{state:clone(before),updated_at:"t1"}:clone(o.remote);session=o.session===null?null:{user:o.session||A};status="";events=[];fail=null;reads=0;log=[];callbacks=[];authError=false;netError=false;writeError=false;onSelect=null;onLogout=null;onUpdate=null;onSession=null;clock=1;winEvents={};docEvents={};reloads=0;loginCalls=0;
  class Storage{get length(){return m.size}key(i){return [...m.keys()][i]??null}getItem(k){return m.get(String(k))??null}setItem(k,v){k=String(k);v=String(v);log.push(["set",k]);if(fail?.("set",k,v))throw Error("synthetic set failure "+k);m.set(k,v)}removeItem(k){k=String(k);log.push(["remove",k]);if(fail?.("remove",k))throw Error("synthetic remove failure "+k);m.delete(k)}}
  ls=new Storage();client=makeClient();
  gate={id:"malixAuthGate",style:{display:"none"},innerHTML:""};main={inert:false,attrs:{},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]}};
  doc={querySelectorAll:()=>[],querySelector:s=>s==="main"?main:s==="#malixAuthGate"?gate:null,dispatchEvent:e=>{events.push(e.type);for(const f of docEvents[e.type]||[])f(e)},addEventListener:(k,f)=>(docEvents[k]??=[]).push(f),readyState:"complete",visibilityState:"visible"};
  window={MALIX_CLOUD:{url:"synthetic",anonKey:"synthetic"},confirm:()=>true,addEventListener:(k,f)=>(winEvents[k]??=[]).push(f),supabase:{createClient(){return client}},location:{reload(){reloads++}}};
  api=construct(window,doc,ls,Storage,CE,Date,()=>1,()=>{},{randomUUID:()=>"synthetic-recovery"},v=>status=v,{error(){}},{href:"https://synthetic.invalid/"});
  // Load the actual food storage owner and lock implementation. No fake lock,
  // authorization or write seam; only the unused DOM initialization is deferred.
  const start=appSource.indexOf('window.malixFoodStorage=(()=>{'),end=appSource.indexOf('const foodEscape=',start);
  if(start<0||end<=start)throw Error('Actual food storage module not found');
  new Function('window','document','localStorage',appSource.slice(start,end))(window,doc,ls);
  new Function('window','document','localStorage','setTimeout',lockSource)(window,doc,ls,()=>1);
  api.setClient(client);if(o.user!==null)api.setUser(o.user||A);if(!o.init)callbacks.push(api.handleAuthEvent);
 }
 const raw=()=>api.snapshot(),keep=v=>same(raw(),v),has=k=>m.has(k),journal=()=>JSON.parse(m.get(J)),setJournal=(id=A.id)=>m.set(J,JSON.stringify({version:1,userId:id,before,after,createdAt:"test"})),setLegacy=()=>{api.setLegacy({userId:A.id,recoveryId:"r",local:before,remote:after,remoteAt:"t2",localGeneration:api.flags().localGeneration});api.setConflict(true)},base=(v=before,at="t1")=>api.saveBase(at,v),change=(k,v)=>{ls.setItem(k,v);api.queuePush()},blocked=async()=>await api.signOut()==="blocked",locked=()=>gate.style.display==="block"&&main.inert&&main.attrs["aria-hidden"]==="true",open=()=>gate.style.display==="none"&&!main.inert&&!main.attrs["aria-hidden"];
 const results=[];async function test(id,fn){try{const result=await fn();results.push({id,pass:result===true,detail:result===true?undefined:result})}catch(e){results.push({id,pass:false,error:String(e)})}}
 await test("01 syntax and no duplicate safety functions",()=>{new Function(source);return ["signOut","signIn","signUp","deleteSyncedData","finishPasswordRecovery","firstSync","clearAppData","applySnapshot"].every(n=>(source.match(new RegExp("\\bfunction "+n+"\\(","g"))||[]).length===1)});
 await test("02 journal success, raw values exact, unrelated untouched",()=>{setup();m.set("unrelated","keep");api.applySnapshot(after);return keep(after)&&!has(J)&&m.get("unrelated")==="keep"&&events.includes("malix-cloud-updated")&&log.findIndex(x=>x[1]===J)<log.findIndex(x=>x[1]===t)});
 await test("03 full storage before journal leaves originals exact",async()=>{setup();fail=(_op,key)=>key===J;return await rejects(()=>api.applySnapshot(after))&&keep(before)&&!has(J)&&!events.length&&!log.some(x=>x[0]==="remove")});
 await test("04 mid-write one-shot failure rolls back",async()=>{setup();let once=true;fail=(op,key)=>op==="set"&&key===w&&once&&(once=false,true);return await rejects(()=>api.applySnapshot(after))&&keep(before)&&!has(J)&&!events.length});
 await test("05 persistent forward error but rollback succeeds",async()=>{setup();fail=(op,key,v)=>op==="set"&&key===w&&v===after[w];return await rejects(()=>api.applySnapshot(after))&&keep(before)&&!has(J)});
 await test("06 persistent rollback error keeps both copies; same-account retry restores",async()=>{setup();let phase=0;fail=(op,key,v)=>{if(op==="set"&&key===w&&v===after[w]){phase=1;return true}return phase===1&&op==="set"&&key===k&&v===before[k]};if(!await rejects(()=>api.applySnapshot(after))||!has(J)||!same(journal().before,before)||!same(journal().after,after)||events.length)return false;fail=null;api.recoverJournal(A.id);return keep(before)&&!has(J)&&events.includes("malix-cloud-updated")});
 await test("07 interrupted journal before changes",()=>{setup();setJournal();api.recoverJournal(A.id);return keep(before)&&!has(J)});
 await test("08 interrupted journal halfway after restart",()=>{setup();setJournal();m.delete(t);m.set(k,after[k]);api.recoverJournal(A.id);return keep(before)&&!has(J)});
 await test("09 unexpected third version blocks recovery",async()=>{setup();setJournal();const j=m.get(J);m.set(k,'{"concurrent":true}');return await rejects(()=>api.recoverJournal(A.id))&&m.get(k)==='{"concurrent":true}'&&m.get(J)===j});
 await test("10 wrong account cannot recover journal",async()=>{setup();setJournal();return await rejects(()=>api.activateAccount(B))&&keep(before)&&has(J)&&m.get(OWNER)===A.id});
 await test("11 malformed journal blocks actual wrapped mutation",async()=>{setup();api.wire();const malformed="{broken";m.set(J,malformed);return await rejects(()=>ls.setItem(k,after[k]))&&keep(before)&&m.get(J)===malformed});
 await test("12 metadata owner mismatch rejects claim",async()=>{setup();m.set(META,JSON.stringify({userId:B.id}));return await rejects(()=>api.claimAccount(A.id))&&keep(before)&&m.get(OWNER)===A.id});
 await test("13 matching legacy meta adopted, other account blocked",async()=>{setup(before,{owner:null,user:null});m.set(META,JSON.stringify({userId:A.id,lastSeenRemoteAt:"t1",lastSyncedSnapshotHash:"old"}));if(!await rejects(()=>api.activateAccount(B)))return false;api.activateAccount(A);return m.get(OWNER)===A.id&&keep(before)});
 await test("14 unowned nonempty legacy data never silently assigned",async()=>{setup(before,{owner:null,user:null});return await rejects(()=>api.activateAccount(A))&&keep(before)&&!has(OWNER)});
 await test("15 new empty device claims owner without app writes",()=>{setup({}, {owner:null,user:null,remote:null});api.activateAccount(A);return m.get(OWNER)===A.id&&keep({})});
 await test("16 foreign old backup preserved; new backup scoped",()=>{setup();const old=JSON.stringify({version:1,userId:B.id,backups:[{userId:B.id}]});m.set(OLD,old);api.saveRecoveryBackup({userId:A.id,recoveryId:"a"},before,after,"t2");return m.get(OLD)===old&&same(api.recoveryBackup().backups[0].snapshot,before)&&has(bk(A.id))&&!has(bk(B.id))});
 await test("17 matching old backup readable, foreign not returned",()=>{setup();m.set(OLD,JSON.stringify({version:1,userId:A.id,backups:[{userId:A.id,snapshot:before}]}));if(!api.recoveryBackup())return false;api.setUser(B);return api.recoveryBackup()===null});
 await test("18 backup quota fails before data mutation",async()=>{setup();fail=(_op,key)=>key===bk(A.id);return await rejects(()=>api.saveRecoveryBackup({userId:A.id,recoveryId:"a"},before,after,"t2"))&&keep(before)&&!has(bk(A.id))});
 await test("19 busy logout blocked, no auth calls",async()=>{setup();api.setBusy(true);api.setPending(true);return await blocked()&&keep(before)&&reads===0&&!log.some(x=>x[0]==="auth")});
 await test("20 unresolved ordinary and legacy conflicts block logout",async()=>{setup();api.setConflict(true);if(!await blocked())return false;api.setConflict(false);api.setLegacy({userId:A.id});return await blocked()&&keep(before)&&reads===0});
 await test("21 network failure during push blocks logout",async()=>{setup();netError=true;return await blocked()&&keep(before)&&session.user.id===A.id&&!has(FLAG)});
 await test("22 failed remote write during logout preserves pending local",async()=>{setup();await base();change(k,after[k]);writeError=true;return await blocked()&&m.get(k)===after[k]&&session.user.id===A.id&&!has(FLAG)});
 await test("23 successful no-op logout verifies remote and auth before clear",async()=>{setup();await base();return await api.signOut()==="logged-out"&&keep({})&&!has(OWNER)&&!has(META)&&!has(J)&&session===null&&has(FLAG)&&reads===2&&locked()&&reloads===1});
 await test("24 successful pending update verified remote before clear",async()=>{setup();await base();change(k,after[k]);const wanted=raw();return await api.signOut()==="logged-out"&&same(remote.state,wanted)&&keep({})&&!has(OWNER)});
 await test("25 failed auth logout leaves originals and owner",async()=>{setup();await base();authError=true;return await blocked()&&keep(before)&&m.get(OWNER)===A.id&&api.flags().user?.id===A.id&&!has(FLAG)&&reloads===0});
 await test("26 new local change during verification prevents auth logout",async()=>{setup();await base();onSelect=async(_id,n)=>{if(n===2)change(w,'{"changed":true}')};return await blocked()&&m.get(w)==='{"changed":true}'&&session?.user.id===A.id&&!log.some(x=>x[0]==="auth")});
 await test("27 new local change during auth logout retained for A",async()=>{setup();await base();onLogout=async()=>change(w,'{"during":true}');return await blocked()&&m.get(w)==='{"during":true}'&&m.get(OWNER)===A.id&&session===null&&locked()&&!has(FLAG)});
 await test("28 remote change between push and verification blocks logout",async()=>{setup();await base();onSelect=async(_id,n)=>{if(n===2)remote={state:after,updated_at:"t2"}};return await blocked()&&keep(before)&&session.user.id===A.id});
 await test("29 auth switch during logout preserves A and locks views",async()=>{setup();await base();onLogout=async()=>{session={user:B};api.handleAuthEvent("SIGNED_IN",session)};return await blocked()&&keep(before)&&m.get(OWNER)===A.id&&locked()&&!api.flags().user});
 await test("30 unexpected signout preserves local, blocks actual wrapped write",async()=>{setup();api.wire();session=null;api.handleAuthEvent("SIGNED_OUT",null);return await rejects(()=>ls.setItem(k,after[k]))&&keep(before)&&m.get(OWNER)===A.id&&locked()&&!api.flags().user});
 await test("31 account B event hides A without transferring",()=>{setup();session={user:B};api.handleAuthEvent("SIGNED_IN",session);return keep(before)&&m.get(OWNER)===A.id&&locked()&&!api.flags().user});
 await test("32 account change during network read rejects push",async()=>{setup();await base();onSelect=async()=>{session={user:B};api.handleAuthEvent("SIGNED_IN",session)};return await rejects(()=>api.push())&&keep(before)&&m.get(OWNER)===A.id&&locked()});
 await test("33 pull quota preflight leaves data intact",async()=>{setup(before,{remote:{state:after,updated_at:"t2"}});await base();fail=(_op,key)=>key===J;return await rejects(()=>api.pull(true))&&keep(before)&&m.get(OWNER)===A.id&&!has(J)});
 await test("34 pull failure midway rolls back, meta unchanged",async()=>{setup(before,{remote:{state:after,updated_at:"t2"}});await base();const old=m.get(META);let once=true;fail=(op,key)=>op==="set"&&key===w&&once&&(once=false,true);return await rejects(()=>api.pull(true))&&keep(before)&&m.get(META)===old&&!has(J)});
 await test("35 normal pull advances base and emits update",async()=>{setup(before,{remote:{state:after,updated_at:"t2"}});await base();return await api.pull(true)==="remote"&&keep(after)&&api.baseMeta().lastSeenRemoteAt==="t2"&&!has(J)&&events.includes("malix-cloud-updated")});
 await test("36 legacy remote recovery preserves both backups",async()=>{setup(before,{remote:{state:after,updated_at:"t2"}});setLegacy();return await api.runLegacyRecovery("remote")==="recovered"&&keep(after)&&api.recoveryBackup().backups.every((b,i)=>same(b.snapshot,[before,after][i]))&&!has(J)});
 await test("37 legacy local recovery verifies backup and cloud",async()=>{setup(before,{remote:{state:after,updated_at:"t2"}});setLegacy();clock=2;return await api.runLegacyRecovery("local")==="recovered"&&keep(before)&&same(remote.state,before)&&same(api.recoveryBackup().backups[1].snapshot,after)});
 await test("38 legacy backup altered during reread blocks overwrite",async()=>{setup(before,{remote:{state:after,updated_at:"t2"}});setLegacy();onSelect=async(_id,n)=>{if(n===2)m.set(bk(A.id),"bad")};return await api.runLegacyRecovery("remote")==="conflict"&&keep(before)&&same(remote.state,after)});
 await test("39 legacy recovery quota failure blocks local choice",async()=>{setup(before,{remote:{state:after,updated_at:"t2"}});setLegacy();fail=(_op,key)=>key===bk(A.id);return await api.runLegacyRecovery("local")==="conflict"&&keep(before)&&same(remote.state,after)&&!has(bk(A.id))});
 await test("40 legacy status returned by push cannot authorize logout",async()=>{setup(before,{remote:{state:after,updated_at:"t2"}});await base({[k]:'{"base":true}'}, "t1");const old=JSON.parse(m.get(META));delete old.lastSyncedSnapshot;m.set(META,JSON.stringify(old));return await blocked()&&keep(before)&&api.flags().legacyRecoveryState!==null&&session.user.id===A.id});
 await test("41 ordinary conflict preserves both",async()=>{setup(before,{remote:{state:after,updated_at:"t2"}});await base({[k]:'{"base":true}',[w]:before[w],[t]:before[t]},"t1");return await blocked()&&keep(before)&&same(remote.state,after)&&api.flags().conflictStatus});
 await test("42 old backup and unrelated keys retained after logout",async()=>{setup();await base();m.set(OLD,'{"userId":"synthetic-B"}');m.set(bk(A.id),"backup-a");m.set("unrelated","keep");return await api.signOut()==="logged-out"&&m.get(OLD)==='{"userId":"synthetic-B"}'&&m.get(bk(A.id))==="backup-a"&&m.get("unrelated")==="keep"});
 await test("43 clear after auth fails journal preflight, owner/data kept",async()=>{setup();await base();fail=(_op,key)=>key===J;return await blocked()&&keep(before)&&m.get(OWNER)===A.id&&session===null&&locked()});
 await test("44 malformed remote snapshot rejected",async()=>{setup(before,{remote:{state:{[k]:null},updated_at:"t2"}});await base();return await rejects(()=>api.pull(true))&&keep(before)&&!has(J)});
 await test("45 merge still combines independent keys",()=>{setup();const l={...before,[k]:after[k]},rr={...before,[w]:after[w]};const g=api.mergeSnapshotsV1(before,l,rr);return g.status==="merged"&&g.state[k]===after[k]&&g.state[w]===after[w]});
 await test("46 merge still conflicts for different same-key changes",()=>{setup();return api.mergeSnapshotsV1(before,{...before,[k]:'{"a":1}'},{...before,[k]:'{"b":2}'}).status==="conflict"});
 await test("47 journal and backup excluded from cloud payload",()=>{setup();setJournal();m.set(bk(A.id),"backup");return keep(before)});
 await test("48 journal restore rejects unknown extra key",async()=>{setup();setJournal();m.set("malix-third","new");return await rejects(()=>api.recoverJournal(A.id))&&has(J)&&m.get("malix-third")==="new"});
 await test("49 altered journal readback fails before app write",async()=>{setup();const os=ls.setItem.bind(ls);ls.setItem=(key,v)=>os(key,key===J?v+" ":v);return await rejects(()=>api.applySnapshot(after))&&keep(before)&&has(J)});
 await test("50 simultaneous logout attempts: second blocked",async()=>{setup();await base();let release;const blocker=new Promise(r=>release=r);onSelect=async(_id,n)=>{if(n===1)await blocker};const first=api.signOut();const second=await api.signOut();release();return second==="blocked"&&await first==="logged-out"});
 await test("51 raw version changed without event prevents stale push",async()=>{setup();await base();onSelect=async()=>m.set(k,'{"otherTab":true}');return await api.push()==="local-changed"&&m.get(k)==='{"otherTab":true}'&&same(remote.state,before)});
 await test("52 expected local snapshot mismatch prevents replacement",async()=>{setup();m.set(k,'{"changed":true}');return await rejects(()=>api.applySnapshot(after,before))&&m.get(k)==='{"changed":true}'&&!has(J)});
 await test("53 write conflict mid-journal keeps third version and journal",async()=>{setup();const os=ls.setItem.bind(ls);ls.setItem=(key,v)=>{os(key,v);if(key===k&&v===after[k])m.set(w,'{"third":true}')};return await rejects(()=>api.applySnapshot(after))&&has(J)&&m.get(w)==='{"third":true}'&&same(journal().before,before)});
 await test("54 legacy pending prevents automatic push or pull",async()=>{setup(before,{remote:{state:after,updated_at:"t2"}});setLegacy();return await api.push()==="legacy-recovery"&&await api.pull(true)==="legacy-recovery"&&reads===0&&keep(before)});
 await test("55 init without session does not clear local or owner",async()=>{setup(before,{user:null,session:null,init:true});await api.init();return locked()&&keep(before)&&m.get(OWNER)===A.id&&!api.flags().user});
 await test("56 init wrong account gated, no upload",async()=>{setup(before,{user:null,session:B,init:true});await api.init();return locked()&&keep(before)&&m.get(OWNER)===A.id&&!api.flags().user&&reads===0});
 await test("57 startup same account journal recovery and verified sync",async()=>{setup(before,{user:null,init:true});setJournal();m.delete(t);m.set(k,after[k]);await api.init();return open()&&keep(before)&&!has(J)&&api.flags().user.id===A.id});
 await test("58 login after interrupted logout: wrong account blocked",async()=>{setup(before,{user:null,session:B});await api.signIn("synthetic","synthetic");return locked()&&keep(before)&&m.get(OWNER)===A.id&&!api.flags().user&&reads===0});
 await test("59 clean device login and initial cloud pull",async()=>{setup({}, {user:null,owner:null,remote:{state:after,updated_at:"t2"}});await api.signIn("synthetic","synthetic");return open()&&keep(after)&&m.get(OWNER)===A.id&&api.flags().user.id===A.id});
 await test("60 actual wired mutation records change; guard blocks wrong owner",async()=>{setup();api.wire();const g=api.flags().localGeneration;ls.setItem(w,'{"one":1}');if(!api.flags().pendingLocal||api.flags().localGeneration!==g+1)return false;m.set(OWNER,B.id);return await rejects(()=>ls.setItem(w,'{"two":2}'))&&m.get(w)==='{"one":1}'});
 await test("61 logout with empty local/no cloud row succeeds",async()=>{setup({}, {remote:null});return await api.signOut()==="logged-out"&&keep({})&&remote===null&&session===null});
 await test("62 legacy recovery local change during last remote read preserved",async()=>{setup(before,{remote:{state:after,updated_at:"t2"}});setLegacy();onSelect=async(_id,n)=>{if(n===3)change(k,'{"newer":true}')};return await api.runLegacyRecovery("remote")==="conflict"&&m.get(k)==='{"newer":true}'&&same(remote.state,after)});
 await test("63 journal retained when remove fails during rollback",async()=>{setup();fail=(op,key)=>op==="remove"&&key===J;return await rejects(()=>api.applySnapshot(after))&&has(J)&&same(journal().before,before)&&keep(before)});
 await test("64 account switch while verifying logout, before auth call",async()=>{setup();await base();onSelect=async(_id,n)=>{if(n===2){session={user:B};api.handleAuthEvent("SIGNED_IN",session)}};return await blocked()&&keep(before)&&locked()&&!api.flags().user&&!log.some(x=>x[0]==="auth")});
 await test("65 session expires before auth logout, keep data and gate",async()=>{setup();await base();onSelect=async(_id,n)=>{if(n===2){session=null;api.handleAuthEvent("SIGNED_OUT",null)}};return await blocked()&&keep(before)&&locked()&&!api.flags().user});
 await test("66 verified logout reload required before another sign-in",async()=>{setup();await base();if(await api.signOut()!=="logged-out")return false;session={user:B};await api.signIn("synthetic","synthetic");return loginCalls===0&&reloads===1&&api.flags().reloadRequired&&locked()});
 await test("67 blocked logout does not reload",async()=>{setup();api.setBusy(true);return await blocked()&&reloads===0&&!api.flags().reloadRequired&&keep(before)});
 await test("68 explicit data deletion refuses during sync or conflict",async()=>{setup();api.setBusy(true);await api.deleteSyncedData();api.setBusy(false);api.setConflict(true);await api.deleteSyncedData();return keep(before)&&same(remote.state,before)&&reloads===0});
 await test("69 explicit confirmed deletion retains old non-app backup and clears app",async()=>{setup();await base();m.set(OLD,"old-backup");await api.deleteSyncedData();return remote===null&&keep({})&&m.get(OLD)==="old-backup"&&locked()&&reloads===1});
 await test("70 local change during cloud update prevents clear on logout",async()=>{setup();await base();change(k,after[k]);onUpdate=async()=>change(w,'{"duringUpdate":true}');return await blocked()&&m.get(w)==='{"duringUpdate":true}'&&m.get(k)===after[k]&&session?.user.id===A.id&&reloads===0});
 await test("71 scoped backup belongs only to its authenticated owner",()=>{setup();api.saveRecoveryBackup({userId:A.id,recoveryId:"a"},before,after,"t2");const a=m.get(bk(A.id));m.set(OWNER,B.id);api.setUser(B);api.saveRecoveryBackup({userId:B.id,recoveryId:"b"},{},after,"t2");return m.get(bk(A.id))===a&&api.recoveryBackup().userId===B.id&&has(bk(B.id))});
 await test("72 verified owner can work locally when cloud is unavailable",async()=>{setup(before,{user:null,init:true});netError=true;await api.init();return open()&&keep(before)&&m.get(OWNER)===A.id&&api.flags().user.id===A.id&&status.includes("Molnet kunde inte verifieras")});
 await test("73 incomplete journal remains gated even for authenticated owner",async()=>{setup(before,{user:null,init:true});setJournal();m.set(k,after[k]);fail=(op,key,v)=>op==="set"&&key===k&&v===before[k];await api.init();return locked()&&has(J)&&same(journal().before,before)&&!api.flags().user});
 await test("74 wrong account cannot fall back to local use even when offline",async()=>{setup(before,{user:null,session:B,init:true});netError=true;await api.init();return locked()&&keep(before)&&!api.flags().user&&reads===0});

 // 2K.1a: actual day module, old form's actual submit listener and kitchen startup code.
 // The minimal DOM holds rendered HTML and invokes real registered callbacks; it is not a browser.
 const LEGACY='en-sak-i-taget-mat-reflections',DAY='malix-my-day-v1',KITCHEN='malix-smart-kitchen-v1',DATE='2026-12-10',legacyRaw=JSON.stringify([{date:DATE+'T12:00:00Z',good:'PRIVATE-LEGACY-A',different:'LEGACY-PRIVATE-DIFFERENT',keep:'LEGACY-PRIVATE-KEEP'}]),timeRaw=JSON.stringify([{type:'reflection',date:DATE,localDate:DATE,text:'OWN-TIME-A'}]),kitchenRaw=JSON.stringify({stock:[{id:'one',item:'2 dl havregryn'}],shopping:[{id:'two',item:'1 kg äpplen'}],unknown:'keep'});
 class FixedDate extends Date{constructor(...a){super(...(a.length?a:[DATE+'T12:00:00Z']))}}
 const sourceWith=(v,key,value)=>({...v,[key]:value});
 let nodes,submitHandler;
 function loadDay(){
  nodes=new Map();
  function node(id){if(!nodes.has(id))nodes.set(id,{id,innerHTML:'',textContent:'',value:'',addEventListener(k,f){this[k]=f},querySelectorAll:()=>[]});return nodes.get(id)}
  const origQuery=doc.querySelector;
  doc.querySelector=sel=>sel==='main'||sel==='#malixAuthGate'?origQuery(sel):sel.startsWith('#')?node(sel.slice(1)):null;
  window.scrollTo=()=>{};
  new Function('window','document','localStorage','Date','setTimeout',daySource)(window,doc,ls,FixedDate,()=>1);
  return nodes;
 }
 function loadFoodForm(){
  const line=appSource.split('\n').find(x=>x.startsWith("$('#dailyReflection')?.addEventListener"));
  if(!line)throw Error('Actual food form handler not found');
  const st=nodes.get('reflectionSaved')||{textContent:''};nodes.set('reflectionSaved',st);
  const form={addEventListener(k,f){if(k==='submit')submitHandler=f}};
  const $=sel=>sel==='#dailyReflection'?form:sel==='#reflectionSaved'?st:null;
  class FakeFormData{constructor(form){this.values=form.values}entries(){return Object.entries(this.values)[Symbol.iterator]()}}
  new Function('$','window','FormData',line)($,window,FakeFormData);
 }
 function submitFood(values={good:'NEW-OWN',different:'Ny tanke',keep:'Behåll'}){
  submitHandler({preventDefault(){},currentTarget:{values}});
  return nodes.get('reflectionSaved').textContent;
 }
 function loadKitchen(){new Function('window','document','localStorage','setTimeout','console',kitchenSource)(window,doc,ls,fn=>{fn();return 1},{warn(){}})}
 const dayText=()=>nodes.get('reflectionDay').innerHTML;
 const ref=()=>JSON.parse(m.get(DAY)||'{}');
 const event=(type)=>doc.dispatchEvent(new CE(type));
 const readyEvents=()=>events.filter(x=>x==='malix-account-data-ready').length;
 const noneLegacy=()=>!dayText().includes('PRIVATE-LEGACY')&&!dayText().includes('LEGACY-PRIVATE')&&!JSON.stringify(raw()).includes('PRIVATE-LEGACY')&&!JSON.stringify(remote?.state||{}).includes('PRIVATE-LEGACY')&&m.get(LEGACY)===legacyRaw;
 await test("75 original key has no reader/writer in actual reflection modules; main starts hidden",()=>!daySource.includes(LEGACY)&&!appSource.includes(LEGACY)&&indexSource.includes('<main hidden inert aria-hidden="true">'));
 await test("76 before cloud startup, actual day init performs no reads of legacy or writes",()=>{
  setup({...before,[LEGACY]:legacyRaw,[t]:timeRaw},{user:null,init:true});
  delete window.malixAccountDataReady;const og=ls.getItem.bind(ls),access=[];
  ls.getItem=key=>{access.push(key);return og(key)};
  loadDay();loadFoodForm();const result=submitFood();
  return !has(DAY)&&!access.includes(LEGACY)&&!access.includes(t)&&!dayText().includes('OWN-TIME')&&m.get(LEGACY)===legacyRaw&&!result.includes('✓');
 });
 await test("77 known account owner cannot automatically claim unowned legacy food reflection",async()=>{
  setup({...before,[LEGACY]:legacyRaw},{user:null,init:true});loadDay();loadFoodForm();await api.init();
  return open()&&window.malixAccountDataReady()&&!has(DAY)&&noneLegacy()&&readyEvents()===1;
 });
 await test("78 new account can start with unknown legacy bytes on browser without inheriting them",async()=>{
  setup({[LEGACY]:legacyRaw},{owner:null,user:null,session:B,remote:null,init:true});loadDay();await api.init();
  return open()&&m.get(OWNER)===B.id&&keep({})&&noneLegacy()&&remote===null;
 });
 await test("79 legacy reads masked and writes/removals rejected, raw bytes unchanged",async()=>{
  setup({...before,[LEGACY]:legacyRaw},{user:null,init:true});loadDay();await api.init();
  return ls.getItem(LEGACY)===null&&await rejects(()=>ls.setItem(LEGACY,'[]'))&&await rejects(()=>ls.removeItem(LEGACY))&&noneLegacy();
 });
 await test("80 actual food submit writes canonical day, preserves diary, need, metadata and previous dates",async()=>{
  const existing={[DATE]:{diary:'OLD-OWN-DIARY',need:'OLD-OWN-NEED',unknown:{keep:true}},'2026-12-09':{good:'OLDER-OWN'}};
  const v={...before,[DAY]:JSON.stringify(existing)},all={...v,[LEGACY]:legacyRaw};
  setup(all,{user:null,remote:{state:v,updated_at:'t1'},init:true});loadDay();loadFoodForm();await api.init();
  const status=submitFood({good:' NEW-OWN ',different:'Different',keep:'Keep'});
  const data=ref(),d=data[DATE];
  if(!status.includes('✓')||d.good!=='NEW-OWN'||d.diary!==existing[DATE].diary||d.need!==existing[DATE].need||d.unknown?.keep!==true||data['2026-12-09'].good!=='OLDER-OWN'||!noneLegacy())return false;
  return await api.push()==='pushed'&&JSON.parse(remote.state[DAY])[DATE].good==='NEW-OWN'&&!Object.hasOwn(remote.state,LEGACY);
 });
 await test("81 explicit food submit before account verification is blocked honestly",()=>{
  setup({...before,[LEGACY]:legacyRaw},{user:null,init:true});loadDay();loadFoodForm();
  const status=submitFood();return !status.includes('✓')&&!has(DAY)&&noneLegacy();
 });
 await test("82 malformed canonical raw values preserved, no false success",async()=>{
  for(const rawDay of ['{broken','[]','null',JSON.stringify({[DATE]:null})]){
   const v={...before,[DAY]:rawDay};setup({...v,[LEGACY]:legacyRaw},{user:null,remote:{state:v,updated_at:'t1'},init:true});loadDay();loadFoodForm();await api.init();
   if(submitFood().includes('✓')||m.get(DAY)!==rawDay||!noneLegacy())return false;
  }return true;
 });
 await test("83 both day lock types prevent food form changes",async()=>{
  for(const key of ['malix-food-day-locks-v1','malix-time-day-locks-v1']){
   const v={...before,[key]:JSON.stringify({[DATE]:true})};setup({...v,[LEGACY]:legacyRaw},{user:null,remote:{state:v,updated_at:'t1'},init:true});loadDay();loadFoodForm();await api.init();
   if(submitFood().includes('✓')||has(DAY)||m.get(key)!==v[key]||!noneLegacy())return false;
  }return true;
 });
 await test("84 food submit quota error does not report success or change original",async()=>{
  const v={...before,[DAY]:JSON.stringify({[DATE]:{good:'KEEP-OLD'}})};setup({...v,[LEGACY]:legacyRaw},{user:null,remote:{state:v,updated_at:'t1'},init:true});loadDay();loadFoodForm();await api.init();fail=(op,key)=>op==='set'&&key===DAY;
  return !submitFood().includes('✓')&&m.get(DAY)===v[DAY]&&noneLegacy();
 });
 await test("85 actual time migration waits until auth, first sync and base are verified",async()=>{
  const v={...before,[t]:timeRaw};setup({...v,[LEGACY]:legacyRaw},{user:null,remote:{state:v,updated_at:'t1'},init:true});loadDay();let checked=false;
  onSelect=async()=>{checked=!has(DAY)&&!window.malixAccountDataReady(true)&&!dayText().includes('OWN-TIME-A')&&main.hidden&&main.inert};
  await api.init();return checked&&open()&&ref()[DATE]?.diary==='OWN-TIME-A'&&ref()[DATE].migrated===true&&dayText().includes('OWN-TIME-A')&&noneLegacy()&&readyEvents()===1;
 });
 await test("86 time migration after first pull uses fetched owned data, not old local or unknown legacy",async()=>{
  const remoteTime=JSON.stringify([{type:'reflection',localDate:DATE,text:'OWN-REMOTE-TIME'}]),v={...before,[t]:remoteTime};
  setup({[LEGACY]:legacyRaw},{owner:null,user:null,remote:{state:v,updated_at:'t2'},init:true});loadDay();await api.init();
  return ref()[DATE]?.diary==='OWN-REMOTE-TIME'&&dayText().includes('OWN-REMOTE-TIME')&&noneLegacy()&&api.baseMeta()?.lastSeenRemoteAt==='t2';
 });
 await test("87 existing canonical day never overwritten by time migration",async()=>{
  const d=JSON.stringify({[DATE]:{diary:'CANONICAL',unknown:'keep'}}),v={...before,[t]:timeRaw,[DAY]:d};
  setup({...v,[LEGACY]:legacyRaw},{user:null,remote:{state:v,updated_at:'t1'},init:true});loadDay();await api.init();
  return m.get(DAY)===d&&dayText().includes('CANONICAL')&&!dayText().includes('OWN-TIME-A')&&noneLegacy();
 });
 await test("88 conflict blocks startup time migration and kitchen cleanup",async()=>{
  const v={...before,[t]:timeRaw,[KITCHEN]:kitchenRaw};setup({...v,[LEGACY]:legacyRaw},{user:null,remote:{state:{...v,[k]:'{"otherDevice":true}'},updated_at:'t2'},init:true});
  loadDay();loadKitchen();await api.init();
  return open()&&api.flags().conflictStatus&&!window.malixAccountDataReady(true)&&!has(DAY)&&m.get(KITCHEN)===kitchenRaw&&noneLegacy();
 });
 await test("89 later cloud pull migrates time only after base saved; no writes while applying",async()=>{
  setup({...before,[LEGACY]:legacyRaw},{user:null,init:true});loadDay();await api.init();
  remote={state:{...before,[t]:timeRaw},updated_at:'t2'};let during=false;
  doc.addEventListener('malix-cloud-updated',()=>{during=!has(DAY)&&!window.malixAccountDataReady(true)});
  const res=await api.pull(true);return res==='remote'&&during&&ref()[DATE]?.diary==='OWN-TIME-A'&&api.baseMeta()?.lastSeenRemoteAt==='t2'&&noneLegacy()&&readyEvents()===2;
 });
 await test("90 verified owner can save a new food reflection offline without importing legacy",async()=>{
  setup({...before,[LEGACY]:legacyRaw},{user:null,init:true});loadDay();loadFoodForm();netError=true;await api.init();
  return open()&&submitFood().includes('✓')&&ref()[DATE]?.good==='NEW-OWN'&&noneLegacy()&&api.flags().pendingLocal;
 });
 await test("91 kitchen startup waits for account and first sync; actual normalization is preserved",async()=>{
  const v={...before,[KITCHEN]:kitchenRaw};setup({...v,[LEGACY]:legacyRaw},{user:null,remote:{state:v,updated_at:'t1'},init:true});loadKitchen();if(m.get(KITCHEN)!==kitchenRaw)return false;
  let untouchedDuringRead=false;onSelect=async()=>{untouchedDuringRead=m.get(KITCHEN)===kitchenRaw&&!window.malixAccountDataReady(true)};await api.init();
  const q=JSON.parse(m.get(KITCHEN));return untouchedDuringRead&&q.stock[0].item==='havregryn'&&q.shopping[0].item==='äpplen'&&q.unknown==='keep'&&api.flags().pendingLocal&&m.get(LEGACY)===legacyRaw;
 });
 await test("92 kitchen quota failure does not latch busy; later safe event retries",async()=>{
  const v={...before,[KITCHEN]:kitchenRaw};setup({...v,[LEGACY]:legacyRaw},{user:null,remote:{state:v,updated_at:'t1'},init:true});loadKitchen();fail=(op,key)=>op==='set'&&key===KITCHEN;await api.init();
  if(m.get(KITCHEN)!==kitchenRaw)return false;fail=null;event('malix-account-data-ready');return JSON.parse(m.get(KITCHEN)).stock[0].item==='havregryn';
 });
 await test("93 automatic cleanup does not write during sync or after unexpected signout",async()=>{
  setup({...before,[LEGACY]:legacyRaw},{user:null,init:true});loadKitchen();await api.init();m.set(KITCHEN,kitchenRaw);api.setBusy(true);event('malix-smart-kitchen-updated');if(m.get(KITCHEN)!==kitchenRaw)return false;
  api.setBusy(false);api.handleAuthEvent('SIGNED_OUT',null);event('malix-account-data-ready');return m.get(KITCHEN)===kitchenRaw&&main.hidden&&main.inert;
 });
 await test("94 time migration quota failure preserves old source and retries after a safe event",async()=>{
  const v={...before,[t]:timeRaw};setup({...v,[LEGACY]:legacyRaw},{user:null,remote:{state:v,updated_at:'t1'},init:true});loadDay();fail=(op,key)=>op==='set'&&key===DAY;await api.init();
  if(has(DAY)||m.get(t)!==timeRaw||!dayText().includes('Äldre tidsreflektion'))return false;fail=null;event('malix-account-data-ready');return ref()[DATE]?.diary==='OWN-TIME-A'&&noneLegacy();
 });
 await test("95 wrong account blocked before any migration even with its own remote available",async()=>{
  const v={...before,[t]:timeRaw,[KITCHEN]:kitchenRaw};setup({...v,[LEGACY]:legacyRaw},{user:null,session:B,remote:{state:{},updated_at:'t2'},init:true});loadDay();loadKitchen();await api.init();
  return main.hidden&&main.inert&&!has(DAY)&&m.get(KITCHEN)===kitchenRaw&&m.get(OWNER)===A.id&&reads===0&&noneLegacy();
 });
 await test("96 missing cloud client fails closed, no visible data or automatic writes",async()=>{
  const v={...before,[t]:timeRaw,[KITCHEN]:kitchenRaw};setup({...v,[LEGACY]:legacyRaw},{user:null,init:true});loadDay();loadKitchen();delete window.supabase;await api.init();
  return main.hidden&&main.inert&&!has(DAY)&&m.get(KITCHEN)===kitchenRaw&&noneLegacy()&&await rejects(()=>ls.setItem(DAY,'{}'));
 });
 await test("97 regular no-op push does not re-render day via repeated ready event",async()=>{
  setup({...before,[LEGACY]:legacyRaw},{user:null,init:true});loadDay();await api.init();const n=readyEvents();return await api.push()==='none'&&readyEvents()===n&&noneLegacy();
 });
 await test("98 week snapshot not constructed before authenticated readiness",async()=>{
  setup({...before,[LEGACY]:legacyRaw},{user:null,init:true});loadDay();
  return await rejects(()=>window.malixWeekSnapshotBuilder.buildWeekSnapshot(DATE))&&!has(DAY)&&noneLegacy();
 });
 await test("99 malformed legacy raw preserved exactly, never parsed as day data",async()=>{
  const invalid='{not-json';setup({...before,[LEGACY]:invalid},{user:null,init:true});loadDay();await api.init();return open()&&!has(DAY)&&m.get(LEGACY)===invalid&&ls.getItem(LEGACY)===null;
 });
 await test("100 two-account sync flows in mock: A signs out, B signs in, both save own day, A returns",async()=>{
  setup({...before,[LEGACY]:legacyRaw},{user:null,init:true});loadDay();loadFoodForm();await api.init();
  if(!submitFood({good:'OWN-A-REF',different:'A',keep:'A'}).includes('✓'))return false;
  if(await api.signOut()!=='logged-out'||!keep({})||m.get(LEGACY)!==legacyRaw||!main.hidden||reloads!==1)return false;
  const remoteA=clone(remote),remaining=Object.fromEntries(m);
  setup(remaining,{owner:null,user:null,session:B,remote:null});loadDay();loadFoodForm();api.wire();await api.signIn('synthetic-B','synthetic');
  if(!open()||m.get(OWNER)!==B.id||has(DAY)||dayText().includes('OWN-A-REF')||!noneLegacy())return false;
  if(!submitFood({good:'OWN-B-REF',different:'B',keep:'B'}).includes('✓')||await api.signOut()!=='logged-out')return false;
  const remoteB=clone(remote),remainingB=Object.fromEntries(m);
  if(JSON.parse(remoteA.state[DAY])[DATE].good!=='OWN-A-REF'||JSON.parse(remoteB.state[DAY])[DATE].good!=='OWN-B-REF'||JSON.stringify(remoteB.state).includes('OWN-A-REF')||Object.hasOwn(remoteA.state,LEGACY)||Object.hasOwn(remoteB.state,LEGACY))return false;
  setup(remainingB,{owner:null,user:null,session:A,remote:remoteA});loadDay();api.wire();await api.signIn('synthetic-A','synthetic');
  return open()&&dayText().includes('OWN-A-REF')&&!dayText().includes('OWN-B-REF')&&noneLegacy()&&m.get(OWNER)===A.id;
 });
 await test("101 old time migration remains available if food form saved during busy sync",async()=>{
  setup({...before,[LEGACY]:legacyRaw},{user:null,init:true});loadDay();loadFoodForm();await api.init();m.set(t,timeRaw);api.setBusy(true);
  return submitFood().includes('✓')&&ref()[DATE]?.diary==='OWN-TIME-A'&&ref()[DATE]?.good==='NEW-OWN'&&noneLegacy();
 });
 await test("102 session interruption before auth-ready never migrates or shows old entries",async()=>{
  const v={...before,[t]:timeRaw,[KITCHEN]:kitchenRaw};setup({...v,[LEGACY]:legacyRaw},{user:null,remote:{state:v,updated_at:'t1'},init:true});loadDay();loadKitchen();
  onSelect=async()=>{session={user:B};api.handleAuthEvent('SIGNED_IN',session)};
  await api.init();return main.hidden&&main.inert&&!has(DAY)&&m.get(KITCHEN)===kitchenRaw&&noneLegacy()&&!window.malixAccountDataReady();
 });
 await test("103 new canonical food reflection cannot leak through stale account callback",async()=>{
  setup({...before,[LEGACY]:legacyRaw},{user:null,init:true});loadDay();loadFoodForm();await api.init();session={user:B};api.handleAuthEvent('SIGNED_IN',session);
  return !submitFood().includes('✓')&&!has(DAY)&&main.hidden&&noneLegacy();
 });
 await test("104 valid future auth ready signal does not include legacy in snapshot",async()=>{
  setup({...before,[LEGACY]:legacyRaw},{user:null,init:true});loadDay();let ready=false;
  doc.addEventListener('malix-account-data-ready',()=>{ready=window.malixAccountDataReady(true)&&!Object.hasOwn(api.snapshot(),LEGACY)});
  await api.init();return ready&&noneLegacy();
 });
 return results;
};
const root=path.join(__dirname,'..'),read=name=>fs.readFileSync(path.join(root,name),'utf8');
suite(read('cloud-sync.js'),read('my-day-summary.js'),read('app.js'),read('kitchen-item-cleanup.js'),read('index.html'),read('food-day-lock.js')).then(results=>{for(const t of results)console.log((t.pass?'PASS ':'FAIL ')+t.id+(t.error?' '+t.error:''));console.log(results.filter(t=>t.pass).length+'/'+results.length);if(results.some(t=>!t.pass))process.exitCode=1;}).catch(error=>{console.error(error);process.exitCode=1;});
