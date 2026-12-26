(()=>{
  const PREFIX='malix-', META='malix-cloud-meta-v2', LOGOUT_FLAG='malix-explicit-logout-v1', RECOVERY_BACKUP='malixRecoveryBackupV1', OWNER='malixLocalOwnerV1', JOURNAL='malixSnapshotJournalV1', OLDREF='en-sak-i-taget-mat-reflections', CONFIG=window.MALIX_CLOUD||{};
  // Older releases stored recovery archives both with and without an account suffix.
  // Treat every suffix (including unknown or damaged keys) as retained data.
  const isLegacyRecoveryKey=k=>String(k)===RECOVERY_BACKUP||String(k).startsWith(RECOVERY_BACKUP+':');
  const isAppKey=k=>String(k).startsWith(PREFIX)&&!String(k).startsWith('malix-cloud-meta')&&String(k)!==LOGOUT_FLAG;
  const esc=s=>String(s||'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot',"'":'&#39;'}[m]));
  const CONFLICT_STATUS='Synkningen är pausad eftersom uppgifterna på den här enheten skiljer sig från molnet. Inga uppgifter har skrivits över.';
  let client=null,user=null,syncTimer=null,applying=false,syncing=false,pendingLocal=false,localGeneration=0,conflictStatus=false,recoveryMode=false,legacyRecoveryState=null,legacyRecoveryBusy=false;
  let logoutInProgress=false,logoutAuthStarted=false,authBusy=false,authInterrupted=false,authRecoverySeen=false,syncOwner=null,reloadRequired=false,accountDataReady=false,refreshNeeded=false;
  let authReady=false,entitlementGeneration=0,entitlementTimer=null,entitlementChecking=false,entitlementRerun=false;
  const entitlementSnapshot=(status='checking',isPlus=false,error=null)=>Object.freeze({authReady,status,isPlus:!!isPlus,error:error==null?null:String(error)});
  function publishEntitlement(status,isPlus=false,error=null){const next=entitlementSnapshot(status,isPlus,error),current=window.malixEntitlement;if(current&&current.authReady===next.authReady&&current.status===next.status&&current.isPlus===next.isPlus&&current.error===next.error)return current;window.malixEntitlement=next;document.dispatchEvent(new CustomEvent('malix-entitlement-changed',{detail:next}));return next}
  function invalidateEntitlement(){entitlementGeneration++;if(entitlementTimer!==null){clearTimeout(entitlementTimer);entitlementTimer=null}entitlementRerun=false}
  function scheduleEntitlementCheck(){if(!authReady)return;if(entitlementChecking){entitlementRerun=true;return}if(entitlementTimer!==null)return;entitlementTimer=setTimeout(()=>{entitlementTimer=null;checkPlus().catch(console.error)},0)}
  function setCurrentUser(next){const nextUser=next||null,previousId=user?.id||null,nextId=nextUser?.id||null;if(previousId!==nextId){accountDataReady=false;refreshNeeded=false;invalidateEntitlement();localGeneration++;clearTimeout(syncTimer);pendingLocal=false;legacyRecoveryState=null;conflictStatus=false;}user=nextUser;if(!authReady){publishEntitlement('checking',false,null);return}if(!user){publishEntitlement('free',false,null);return}publishEntitlement('checking',false,null);scheduleEntitlementCheck()}
  function setAuthReady(){if(authReady)return;authReady=true;if(!user)publishEntitlement('free',false,null);else{publishEntitlement('checking',false,null);scheduleEntitlementCheck()}}
  async function checkPlus(){if(!authReady){publishEntitlement('checking',false,null);return'checking'}if(!user){publishEntitlement('free',false,null);return'free'}if(!client){publishEntitlement('error',false,'Supabase-klienten är inte tillgänglig.');return'error'}if(entitlementChecking){entitlementRerun=true;return'checking'}const generation=entitlementGeneration,userId=user.id;entitlementChecking=true;publishEntitlement('checking',false,null);try{const {data,error}=await client.from('user_plus_entitlements').select('user_id').eq('user_id',userId).maybeSingle();if(generation!==entitlementGeneration||user?.id!==userId||!authReady)return'stale';if(error)throw error;const isPlus=!!data;publishEntitlement(isPlus?'plus':'free',isPlus,null);return isPlus?'plus':'free'}catch(error){if(generation!==entitlementGeneration||user?.id!==userId||!authReady)return'stale';publishEntitlement('error',false,error?.message||String(error));return'error'}finally{entitlementChecking=false;if(entitlementRerun){entitlementRerun=false;scheduleEntitlementCheck()}}}
  window.malixEntitlement=entitlementSnapshot();
  function snapshot(){const d={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(isAppKey(k))d[k]=localStorage.getItem(k)}return d}
  function appSnapshot(data){const d={};Object.entries(data||{}).forEach(([k,v])=>{if(isAppKey(k)&&v!=null)d[k]=String(v)});return d}
  function snapshotEmpty(data){return Object.keys(appSnapshot(data)).length===0}
  function snapshotsEqual(a,b){const x=appSnapshot(a),y=appSnapshot(b),kx=Object.keys(x).sort(),ky=Object.keys(y).sort();return kx.length===ky.length&&kx.every((k,i)=>k===ky[i]&&x[k]===y[k])}

  // Säkerhetsmetadata ligger utanför appens synkprefix. Gamla lagringsnycklar bevaras.
  // Only the explicit loopback migration experiment may fence legacy UI writes.
  const PROFILE_FENCE='malixProfileMigrationV1';
  const profileLegacyTest=()=>CONFIG.profileMigrationTest===true&&location.hostname==='127.0.0.1'&&CONFIG.url==='http://127.0.0.1:54321';
  function profileLegacyBlocked(){return profileLegacyTest()&&localStorage.getItem(PROFILE_FENCE)!==null}
  const profileBlockedMessage='Synkningen är stoppad. Lokala osynkade uppgifter finns kvar. Öppna den nya testversionen med samma konto.';
  const ownershipMessage='De sparade uppgifterna på den här enheten kan inte säkert kopplas till det här kontot. Inga uppgifter raderas. Logga in med det tidigare kontot eller kontakta support.';
  const journalMessage='Synkningen är pausad. En lokal återställning behöver slutföras innan nya uppgifter kan sparas. Dina tidigare uppgifter finns i återställningsjournalen.';
  const logoutMessage='Utloggningen kunde inte slutföras säkert. Osynkade uppgifter rensas inte. Försök igen när synkningen är klar eller logga in med samma konto.';
  function ownerInfo(){
    const marker=localStorage.getItem(OWNER),raw=localStorage.getItem(META);
    let id=null;
    if(raw!==null){let value;try{value=JSON.parse(raw)}catch{throw new Error(ownershipMessage)}if(!isPlainObject(value))throw new Error(ownershipMessage);if(own(value,'userId')){if(typeof value.userId!=='string'||!value.userId)throw new Error(ownershipMessage);id=value.userId}}
    if(marker!==null&&(!marker||id&&marker!==id))throw new Error(ownershipMessage);
    return marker||id;
  }
  function claimAccount(id){
    if(typeof id!=='string'||!id)throw new Error(ownershipMessage);
    if(profileLegacyBlocked()){
      let receipt;try{receipt=JSON.parse(localStorage.getItem(PROFILE_FENCE))}catch{}
      if(['retiring','retired'].includes(receipt?.state)||localStorage.getItem('malixOriginalRetirementV1')!==null)throw new Error(profileBlockedMessage);
    }
    const known=ownerInfo();
    if(known&&known!==id||!known&&(!snapshotEmpty(snapshot())||localStorage.getItem(JOURNAL)!==null))throw new Error(ownershipMessage);
    if(localStorage.getItem(OWNER)!==id){localStorage.setItem(OWNER,id);if(localStorage.getItem(OWNER)!==id)throw new Error(ownershipMessage)}
    return id;
  }
  function assertAccount(id=user?.id,allowJournal=false){
    if(!id||user?.id!==id||ownerInfo()!==id||localStorage.getItem(OWNER)!==id||syncOwner&&syncOwner!==id||authInterrupted)throw new Error(ownershipMessage);
    if(!allowJournal&&localStorage.getItem(JOURNAL)!==null)throw new Error(journalMessage);
    return id;
  }
  function strictSnapshot(data){
    if(!isPlainObject(data))throw new Error('Molndata kunde inte läsas säkert.');
    const clean={};
    for(const [k,v] of Object.entries(data))if(isAppKey(k)){if(typeof v!=='string')throw new Error('Molndata kunde inte läsas säkert.');clean[k]=v}
    return clean;
  }
  function readJournal(){
    const raw=localStorage.getItem(JOURNAL);if(raw===null)return null;
    let j;try{j=JSON.parse(raw)}catch{throw new Error(journalMessage)}
    if(!isPlainObject(j)||j.version!==1||typeof j.userId!=='string'||!j.userId||!isPlainObject(j.before)||!isPlainObject(j.after))throw new Error(journalMessage);
    if(!snapshotsEqual(j.before,strictSnapshot(j.before))||!snapshotsEqual(j.after,strictSnapshot(j.after))||Object.keys(j.before).some(k=>!isAppKey(k))||Object.keys(j.after).some(k=>!isAppKey(k)))throw new Error(journalMessage);
    return {raw,j};
  }
  function verifyJournal(raw,id){
    assertAccount(id,true);
    if(localStorage.getItem(JOURNAL)!==raw)throw new Error(journalMessage);
  }
  // Ett avbrott kan lämna en blandning av före/efter. Skriv inte över en tredje version.
  function compatibleJournalState(current,j){
    return [...new Set([...Object.keys(current),...Object.keys(j.before),...Object.keys(j.after)])].every(k=>stateEqual(rawState(current,k),rawState(j.before,k))||stateEqual(rawState(current,k),rawState(j.after,k)));
  }
  function writeSnapshotExact(target,raw,id,current=strictSnapshot(snapshot())){
    if(!snapshotsEqual(snapshot(),current))throw new Error(journalMessage);
    for(const k of Object.keys(current))if(!own(target,k)){
      verifyJournal(raw,id);if(localStorage.getItem(k)!==current[k])throw new Error(journalMessage);localStorage.removeItem(k)
    }
    for(const [k,v] of Object.entries(target)){
      verifyJournal(raw,id);
      const previous=own(current,k)?current[k]:null;
      if(localStorage.getItem(k)!==previous)throw new Error(journalMessage);
      if(previous!==v)localStorage.setItem(k,v)
    }
    verifyJournal(raw,id);
    if(!snapshotsEqual(snapshot(),target))throw new Error(journalMessage);
  }
  function releaseJournal(raw,id){
    verifyJournal(raw,id);localStorage.removeItem(JOURNAL);
    if(localStorage.getItem(JOURNAL)!==null)throw new Error(journalMessage);
  }
  function recoverJournal(id){
    assertAccount(id,true);
    const entry=readJournal();if(!entry)return;
    const {raw,j}=entry;
    if(j.userId!==id||!compatibleJournalState(strictSnapshot(snapshot()),j))throw new Error(journalMessage);
    applying=true;
    try{writeSnapshotExact(j.before,raw,id);releaseJournal(raw,id)}
    finally{applying=false}
    refreshNeeded=true;
    document.dispatchEvent(new CustomEvent('malix-cloud-updated'));
  }
  function replaceLocalSnapshot(data,expected=null){
    const id=assertAccount(),before=strictSnapshot(snapshot()),after=strictSnapshot(data);
    if(expected!==null&&!snapshotsEqual(before,expected))throw new Error('Dina lokala uppgifter ändrades. Synkningen avbröts utan att skriva över dem.');
    if(snapshotsEqual(before,after))return;
    const raw=JSON.stringify({version:1,userId:id,before,after,createdAt:new Date().toISOString()});
    // Journalen måste få plats och läsas tillbaka innan första appnyckeln ändras.
    try{localStorage.setItem(JOURNAL,raw);verifyJournal(raw,id)}catch{throw new Error('Det finns inte tillräckligt med säker lokal lagring för återställningen. Inga appuppgifter har ändrats.')}
    if(!snapshotsEqual(snapshot(),before))throw new Error(journalMessage);
    applying=true;
    try{writeSnapshotExact(after,raw,id,before);releaseJournal(raw,id)}
    catch(error){
      try{
        if(localStorage.getItem(JOURNAL)!==raw||!compatibleJournalState(strictSnapshot(snapshot()),{before,after}))throw new Error(journalMessage);
        writeSnapshotExact(before,raw,id);releaseJournal(raw,id);
      }catch{throw new Error(journalMessage)}
      throw new Error('Molndata kunde inte sparas fullständigt. Den tidigare lokala versionen är återställd.');
    }finally{applying=false}
  }
  // Local food transaction uses the same durable journal and recovery path as snapshot replacement.
  window.malixCommitFoodChanges=changes=>{
    if(!accountReady(true))throw Error('Kontot är inte redo. Försök igen.');
    const id=assertAccount(),before=strictSnapshot(snapshot()),after={...before};
    const allowed=new Set(['malix-meals','malix-cooked-recipes','malix-smart-kitchen-v1','malix-inventory-v1']);
    if(!Array.isArray(changes)||!changes.length||new Set(changes.map(c=>c.key)).size!==changes.length)throw Error('Matändringen kunde inte verifieras.');
    for(const c of changes){
      if(!allowed.has(c.key)||c.owner!==id||(before[c.key]??null)!==c.raw||typeof c.encoded!=='string')throw Error('Matuppgifterna har ändrats. Öppna vyn igen.');
      after[c.key]=c.encoded;
    }
    try{replaceLocalSnapshot(after,before)}
    catch(e){pauseForJournal();throw e}
    queuePush();
    return true;
  };
  function pauseForJournal(){
    if(localStorage.getItem(JOURNAL)===null)return false;
    clearTimeout(syncTimer);pendingLocal=false;conflictStatus=true;showGate();setStatus(journalMessage);return true;
  }
  function activateAccount(next){
    const id=claimAccount(next?.id);
    setCurrentUser(next);
    try{recoverJournal(id)}catch(error){showGate();setStatus(journalMessage);throw error}
    return id;
  }
  function assertLocalMutation(){
    if(profileLegacyBlocked())throw new Error(profileBlockedMessage);
    if(localStorage.getItem(JOURNAL)!==null)throw new Error(journalMessage);
    assertAccount();
  }
  // Läsning av ägarlös legacy-reflektion är aldrig en del av aktivt applager.
  const legacyReflectionMessage='Äldre matreflektioner har okänt kontoägarskap och lämnas orörda.';
  function accountReady(automatic=false){
    if(!accountDataReady||authBusy||recoveryMode||logoutInProgress||reloadRequired)return false;
    try{assertAccount();return !automatic||(!syncing&&!applying&&!authBusy&&!legacyRecoveryBusy&&!legacyRecoveryState&&!conflictStatus)}catch{return false}
  }
  window.malixAccountDataReady=accountReady;
  function notifyAccountReady(){
    if(!refreshNeeded||!accountReady()||authBusy||syncing||applying)return;
    refreshNeeded=false;
    document.dispatchEvent(new CustomEvent('malix-account-data-ready'));
  }

  // A no-change legacy sync still ends a temporary read gate.
  // Refresh only listeners which explicitly track that transition.
  function notifyLegacySyncSettled(){
    notifyAccountReady();
    if(accountReady(true))document.dispatchEvent(new CustomEvent('malix-legacy-sync-settled'));
  }

  const V1_KEY_MODE=Object.freeze({'malix-food-preferences-v1':'fields','malix-water-v1':'date-map','malix-inner-compass-v1':'compass-map','malix-my-time-v1':'id-array-time','malix-self-care-v1':'id-array-self-care','malix-presence-reflections-v1':'id-array-presence','malix-shopping-list-v1':'id-array-shopping','malix-daily-compass-v2':'date-map','malix-my-day-v1':'date-map'});
  const V1_ATOMIC_CROSS_KEY_GROUPS=Object.freeze([Object.freeze(['malix-meals','malix-smart-kitchen-v1','malix-cooked-recipes','malix-inventory-v1'])]);
  const V1_LOCK_CONTENT=Object.freeze([Object.freeze({lock:'malix-food-day-locks-v1',content:Object.freeze(['malix-meals','malix-my-day-v1'])}),Object.freeze({lock:'malix-time-day-locks-v1',content:Object.freeze(['malix-my-time-v1'])})]);
  function own(o,k){return Object.prototype.hasOwnProperty.call(o,k)}
  function stableJson(v){if(Array.isArray(v))return'['+v.map(stableJson).join(',')+']';if(v&&typeof v==='object')return'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stableJson(v[k])).join(',')+'}';return JSON.stringify(v)}
  function valueEqual(a,b){return stableJson(a)===stableJson(b)}
  function rawState(data,key){return own(data,key)?{has:true,value:data[key]}:{has:false,value:undefined}}
  function stateEqual(a,b,eq=(x,y)=>x===y){return a.has===b.has&&(!a.has||eq(a.value,b.value))}
  function putState(target,key,state){if(state.has)target[key]=state.value}
  function changedKeys(base,side){const keys=new Set([...Object.keys(base||{}),...Object.keys(side||{})]),out=new Set();keys.forEach(k=>{if(!stateEqual(rawState(base||{},k),rawState(side||{},k)))out.add(k)});return out}
  function crossKeyConflict(base,local,remote){const lc=changedKeys(base,local),rc=changedKeys(base,remote);for(const group of V1_ATOMIC_CROSS_KEY_GROUPS){const l=group.some(k=>lc.has(k)),r=group.some(k=>rc.has(k));if(l&&r&&group.some(k=>!stateEqual(rawState(local,k),rawState(remote,k))))return true}for(const rule of V1_LOCK_CONTENT){const localLock=lc.has(rule.lock),remoteLock=rc.has(rule.lock),localContent=rule.content.some(k=>lc.has(k)),remoteContent=rule.content.some(k=>rc.has(k));if((localLock&&remoteContent)||(remoteLock&&localContent))return true}return false}
  function parseJsonState(state,empty){if(!state.has)return{ok:true,value:empty};try{return{ok:true,value:JSON.parse(state.value)}}catch{return{ok:false}}}
  function isPlainObject(v){return!!v&&typeof v==='object'&&!Array.isArray(v)}
  function mergeObjectUnits(base,local,remote,resolver=null){if(!isPlainObject(base)||!isPlainObject(local)||!isPlainObject(remote))return{conflict:true};const out={},keys=[...new Set([...Object.keys(base),...Object.keys(local),...Object.keys(remote)])].sort();for(const key of keys){const b=rawState(base,key),l=rawState(local,key),r=rawState(remote,key);if(stateEqual(l,b,valueEqual)){putState(out,key,r);continue}if(stateEqual(r,b,valueEqual)){putState(out,key,l);continue}if(stateEqual(l,r,valueEqual)){putState(out,key,l);continue}if(!resolver)return{conflict:true};const resolved=resolver(key,b,l,r);if(!resolved||resolved.conflict)return{conflict:true};putState(out,key,resolved.state)}return{conflict:false,value:out}}
  function itemId(item,mode){if(!item||typeof item!=='object')return null;const id=item.id;if(id===undefined||id===null||String(id)==='')return null;const s=String(id);if(mode==='compass')return s.startsWith('compass-')?s:null;if(mode==='presence')return s.startsWith('presence-')?s:null;if(mode==='shopping')return s.startsWith('shop-')?s:null;if(mode==='time')return item.type==='event'?s:null;if(mode==='self-care')return s;return null}
  function partitionItems(items,mode){const map=new Map(),unsafe=[];for(const item of items){const id=itemId(item,mode);if(!id){unsafe.push(item);continue}if(map.has(id))return{ok:false};map.set(id,item)}return{ok:true,map,unsafe}}
  function mergeIdArray(base,local,remote,mode,allowUnchangedUnsafe=false){if(!Array.isArray(base)||!Array.isArray(local)||!Array.isArray(remote))return{conflict:true};const pb=partitionItems(base,mode),pl=partitionItems(local,mode),pr=partitionItems(remote,mode);if(!pb.ok||!pl.ok||!pr.ok)return{conflict:true};const hasUnsafe=pb.unsafe.length||pl.unsafe.length||pr.unsafe.length;if(hasUnsafe){if(!allowUnchangedUnsafe)return{conflict:true};if(!valueEqual(pb.unsafe,pl.unsafe)||!valueEqual(pb.unsafe,pr.unsafe))return{conflict:true}}const ids=[...new Set([...pb.map.keys(),...pl.map.keys(),...pr.map.keys()])].sort(),merged=new Map();for(const id of ids){const b=pb.map.has(id)?{has:true,value:pb.map.get(id)}:{has:false},l=pl.map.has(id)?{has:true,value:pl.map.get(id)}:{has:false},r=pr.map.has(id)?{has:true,value:pr.map.get(id)}:{has:false};if(stateEqual(l,b,valueEqual)){if(r.has)merged.set(id,r.value);continue}if(stateEqual(r,b,valueEqual)){if(l.has)merged.set(id,l.value);continue}if(stateEqual(l,r,valueEqual)){if(l.has)merged.set(id,l.value);continue}return{conflict:true}}const result=[],baseIds=new Set(pb.map.keys()),newIds=[...merged.keys()].filter(id=>!baseIds.has(id)).sort().reverse();newIds.forEach(id=>result.push(merged.get(id)));for(const item of base){const id=itemId(item,mode);if(id){if(merged.has(id))result.push(merged.get(id))}else result.push(item)}return{conflict:false,value:result}}
  function mergeCompassMap(base,local,remote){return mergeObjectUnits(base,local,remote,(_date,b,l,r)=>{const normalize=s=>{if(!s.has)return{ok:true,value:[]};if(Array.isArray(s.value))return{ok:true,value:s.value};if(isPlainObject(s.value))return{ok:true,value:[s.value]};return{ok:false}},nb=normalize(b),nl=normalize(l),nr=normalize(r);if(!nb.ok||!nl.ok||!nr.ok)return{conflict:true};const merged=mergeIdArray(nb.value,nl.value,nr.value,'compass',false);return merged.conflict?{conflict:true}:{conflict:false,state:{has:true,value:merged.value}}})}
  function mergeChangedKeyV1(key,b,l,r){const mode=V1_KEY_MODE[key];if(!mode)return{conflict:true};if(mode==='fields'||mode==='date-map'||mode==='compass-map'){const pb=parseJsonState(b,{}),pl=parseJsonState(l,{}),pr=parseJsonState(r,{});if(!pb.ok||!pl.ok||!pr.ok)return{conflict:true};const merged=mode==='compass-map'?mergeCompassMap(pb.value,pl.value,pr.value):mergeObjectUnits(pb.value,pl.value,pr.value);if(merged.conflict)return{conflict:true};return{conflict:false,state:{has:true,value:JSON.stringify(merged.value)}}}const pb=parseJsonState(b,[]),pl=parseJsonState(l,[]),pr=parseJsonState(r,[]);if(!pb.ok||!pl.ok||!pr.ok)return{conflict:true};const idMode=mode==='id-array-time'?'time':mode==='id-array-self-care'?'self-care':mode==='id-array-presence'?'presence':'shopping',merged=mergeIdArray(pb.value,pl.value,pr.value,idMode,idMode==='self-care');if(merged.conflict)return{conflict:true};return{conflict:false,state:{has:true,value:JSON.stringify(merged.value)}}}
  function mergeSnapshotsV1(base,local,remote){base=base||{};local=local||{};remote=remote||{};if(crossKeyConflict(base,local,remote))return{status:'conflict',reason:'cross-key'};const out={},keys=[...new Set([...Object.keys(base),...Object.keys(local),...Object.keys(remote)])].sort();for(const key of keys){const b=rawState(base,key),l=rawState(local,key),r=rawState(remote,key);if(stateEqual(l,b)){putState(out,key,r);continue}if(stateEqual(r,b)){putState(out,key,l);continue}if(stateEqual(l,r)){putState(out,key,l);continue}const merged=mergeChangedKeyV1(key,b,l,r);if(merged.conflict)return{status:'conflict',key};putState(out,key,merged.state)}return{status:'merged',state:out}}
  async function fingerprint(data){const entries=Object.entries(appSnapshot(data)).sort(([a],[b])=>a<b?-1:a>b?1:0),bytes=new TextEncoder().encode(JSON.stringify(entries)),digest=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')}
  function baseMeta(){const m=meta();return m.userId===user?.id&&m.lastSeenRemoteAt&&m.lastSyncedSnapshotHash?m:null}
  function baseSnapshot(){const b=baseMeta();return b&&b.lastSyncedSnapshot&&typeof b.lastSyncedSnapshot==='object'?appSnapshot(b.lastSyncedSnapshot):null}
  async function saveBase(at,data){const id=assertAccount(),clean=appSnapshot(data),hash=await fingerprint(clean);assertAccount(id);saveMeta({userId:id,lastSeenRemoteAt:at,lastSyncedSnapshotHash:hash,lastSyncedSnapshot:clean})}
  async function syncDecision(local,r){const remote=r?.state||{},b=baseMeta();if(r&&snapshotsEqual(local,remote))return'none';if(!r){if(b)return'conflict';return snapshotEmpty(local)?'none':'insert'}if(!b)return snapshotEmpty(local)?'pull':'conflict';const localIsBase=(await fingerprint(local))===b.lastSyncedSnapshotHash,remoteIsBase=r.updated_at===b.lastSeenRemoteAt;if(localIsBase&&!remoteIsBase)return'pull';if(!localIsBase&&remoteIsBase)return'push';const base=baseSnapshot();if(!base||(await fingerprint(base))!==b.lastSyncedSnapshotHash)return'conflict';const merged=mergeSnapshotsV1(base,appSnapshot(local),appSnapshot(remote));return merged.status==='merged'?{action:'merge',state:merged.state}:'conflict'}
  const decisionAction=decision=>typeof decision==='string'?decision:decision?.action;
  async function legacyRecoveryEligible(local,r,decision){if(decisionAction(decision)!=='conflict'||!user||!r?.updated_at)return false;const m=meta();if(m.userId!==user.id||!m.lastSyncedSnapshotHash||!m.lastSeenRemoteAt||own(m,'lastSyncedSnapshot'))return false;if((await fingerprint(local))===m.lastSyncedSnapshotHash)return false;if(r.updated_at===m.lastSeenRemoteAt)return false;return true}
  function newRecoveryId(){return crypto.randomUUID?crypto.randomUUID():'recovery-'+Date.now()+'-'+Math.random().toString(36).slice(2)}
  async function enterLegacyRecovery(local,r,decision){if(!(await legacyRecoveryEligible(local,r,decision)))return false;clearTimeout(syncTimer);pendingLocal=false;conflictStatus=true;legacyRecoveryState={userId:user.id,recoveryId:newRecoveryId(),local:appSnapshot(local),remote:appSnapshot(r.state||{}),remoteAt:r.updated_at,localGeneration};renderAccount();setStatus('Synkningen är pausad. Välj vilken version du vill behålla.');return true}
  function recoveryBackupKey(id){return RECOVERY_BACKUP+':'+encodeURIComponent(id)}
  function recoveryBackup(){if(!user)return null;try{assertAccount();const ownRaw=localStorage.getItem(recoveryBackupKey(user.id)),old=ownRaw===null?localStorage.getItem(RECOVERY_BACKUP):ownRaw;const b=JSON.parse(old||'null');return b?.userId===user.id&&Array.isArray(b.backups)&&b.backups.every(x=>x.userId===user.id)?b:null}catch{return null}}
  function saveRecoveryBackup(state,local,remote,remoteAt){const id=assertAccount();if(state.userId!==id)throw new Error(ownershipMessage);const createdAt=new Date().toISOString(),bundle={version:1,recoveryId:state.recoveryId,userId:user.id,createdAt,backups:[{recoveryId:state.recoveryId,userId:user.id,createdAt,source:'LOCAL',snapshot:appSnapshot(local),remoteUpdatedAt:remoteAt},{recoveryId:state.recoveryId,userId:user.id,createdAt,source:'REMOTE',snapshot:appSnapshot(remote),remoteUpdatedAt:remoteAt}]},raw=JSON.stringify(bundle);localStorage.setItem(recoveryBackupKey(id),raw);if(localStorage.getItem(recoveryBackupKey(id))!==raw)throw new Error('Säkerhetskopian kunde inte verifieras.');return bundle}
  function downloadRecoveryBackup(){assertAccount();const b=recoveryBackup();if(!b||b.userId!==user?.id)throw new Error('Det finns ingen recovery-säkerhetskopia att ladda ner för det här kontot.');const blob=new Blob([JSON.stringify(b,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='malix-legacy-recovery-'+b.recoveryId+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),0)}
  function recoveryUnchanged(state,local,r){return !!state&&user?.id===state.userId&&localGeneration===state.localGeneration&&snapshotsEqual(local,state.local)&&r?.updated_at===state.remoteAt&&snapshotsEqual(r.state||{},state.remote)}
  async function refreshRecoveryAfterChange(message){legacyRecoveryState=null;conflictStatus=true;pendingLocal=false;const local=snapshot(),r=await remoteRow(),decision=await syncDecision(local,r);if(await enterLegacyRecovery(local,r,decision)){setStatus(message);return'conflict'}return stopConflict()}
  async function rollbackLocalRecoveryWrite(state,writeAt){const rollback=await updateConditionalAt(state.remote,writeAt,false);if(rollback.result!=='pushed'){legacyRecoveryState=null;conflictStatus=true;pendingLocal=false;setStatus('Uppgifterna på den här enheten ändrades under recovery. Molnversionen kunde inte återställas automatiskt. Båda tidigare versionerna finns kvar i recovery-säkerhetskopian och synkningen är pausad.');return'conflict'}const verify=await remoteRow();if(!verify||verify.updated_at!==rollback.at||!snapshotsEqual(verify.state||{},state.remote)){legacyRecoveryState=null;conflictStatus=true;pendingLocal=false;setStatus('Recovery stoppades efter en samtidig ändring. Båda tidigare versionerna finns kvar i recovery-säkerhetskopian och synkningen är pausad.');return'conflict'}return await refreshRecoveryAfterChange('Uppgifterna på den här enheten ändrades under recovery. Den tidigare molnversionen återställdes säkert och recovery måste börja om.')}
  async function runLegacyRecovery(choice){const state=legacyRecoveryState;if(!state||legacyRecoveryBusy||!user||syncing||logoutInProgress||authBusy)return'conflict';const id=assertAccount();if(state.userId!==id)return'conflict';legacyRecoveryBusy=true;syncing=true;syncOwner=id;try{let local=snapshot(),r=await remoteRow();if(!recoveryUnchanged(state,local,r))return await refreshRecoveryAfterChange('Uppgifterna ändrades. Recovery måste börja om.');let backup;try{backup=saveRecoveryBackup(state,local,r.state||{},r.updated_at)}catch(e){setStatus('Säkerhetskopian kunde inte sparas. Inga uppgifter ändrades.');return'conflict'}if(localGeneration!==state.localGeneration||!snapshotsEqual(snapshot(),state.local))return await refreshRecoveryAfterChange('Uppgifterna på den här enheten ändrades. Recovery måste börja om.');const freshRemote=await remoteRow();if(!recoveryUnchanged(state,snapshot(),freshRemote))return await refreshRecoveryAfterChange('Molnversionen ändrades. Recovery måste börja om.');r=freshRemote;
      const verifiedBackup=()=>{assertAccount(id);if(localStorage.getItem(recoveryBackupKey(id))!==JSON.stringify(backup))throw new Error('Säkerhetskopian kunde inte verifieras.')};
      verifiedBackup();
      if(choice==='local'){const write=await updateConditionalAt(state.local,state.remoteAt,false);if(write.result!=='pushed')return await refreshRecoveryAfterChange('Molnversionen ändrades. Recovery måste börja om.');if(localGeneration!==state.localGeneration||!snapshotsEqual(snapshot(),state.local))return await rollbackLocalRecoveryWrite(state,write.at);const verify=await remoteRow();if(!verify||verify.updated_at!==write.at||!snapshotsEqual(verify.state||{},state.local))return await refreshRecoveryAfterChange('Molnversionen kunde inte verifieras. Recovery stoppades.');if(localGeneration!==state.localGeneration||!snapshotsEqual(snapshot(),state.local))return await rollbackLocalRecoveryWrite(state,write.at);await saveBase(write.at,state.local);if(localGeneration!==state.localGeneration||!snapshotsEqual(snapshot(),state.local)){pendingLocal=true;legacyRecoveryState=null;setStatus('Uppgifterna ändrades under recovery. Den nya ändringen är bevarad men status är inte Synkad ännu.');return'local-changed'}if(!baseSnapshot()||!snapshotsEqual(baseSnapshot(),state.local))return stopConflict();legacyRecoveryState=null;pendingLocal=false;clearConflictStatus();renderAccount();setStatus('Synkad');return'recovered'}
      if(choice==='remote'){if(localGeneration!==state.localGeneration||!snapshotsEqual(snapshot(),state.local))return await refreshRecoveryAfterChange('Uppgifterna på den här enheten ändrades. Recovery måste börja om.');const verify=await remoteRow();if(!verify||verify.updated_at!==state.remoteAt||!snapshotsEqual(verify.state||{},state.remote))return await refreshRecoveryAfterChange('Molnversionen ändrades. Recovery måste börja om.');if(!recoveryUnchanged(state,snapshot(),verify))return await refreshRecoveryAfterChange('Uppgifterna ändrades. Recovery måste börja om.');verifiedBackup();applySnapshot(state.remote,state.local);if(!snapshotsEqual(snapshot(),state.remote)){setStatus('Uppgifterna kunde inte återställas lokalt. Synkningen är fortsatt pausad.');return'conflict'}await saveBase(state.remoteAt,state.remote);if(localGeneration!==state.localGeneration||!snapshotsEqual(snapshot(),state.remote)){pendingLocal=true;legacyRecoveryState=null;setStatus('Uppgifterna ändrades under recovery. Den nya ändringen är bevarad men status är inte Synkad ännu.');return'local-changed'}if(!baseSnapshot()||!snapshotsEqual(baseSnapshot(),state.remote))return stopConflict();legacyRecoveryState=null;pendingLocal=false;clearConflictStatus();renderAccount();setStatus('Synkad');return'recovered'}
      return'conflict'
    }catch(e){console.error(e);conflictStatus=true;setStatus('Recovery kunde inte slutföras. Synkningen är fortsatt pausad.');return'conflict'}finally{syncing=false;syncOwner=null;legacyRecoveryBusy=false;if(!pauseForJournal()&&pendingLocal&&user&&!explicitlyLoggedOut()&&!logoutInProgress)schedulePush();notifyAccountReady()}}
  function stopConflict(){clearTimeout(syncTimer);pendingLocal=false;setStatus(CONFLICT_STATUS);return'conflict'}
  // Rensning används endast efter verifierad utloggning eller uttrycklig radering.
  function clearAppData(id,expected){
    assertAccount(id);replaceLocalSnapshot({},expected);
    if(!snapshotEmpty(snapshot())||localStorage.getItem(JOURNAL)!==null)throw new Error(logoutMessage);
    localStorage.removeItem(META);localStorage.removeItem(OWNER);
    if(localStorage.getItem(META)!==null||localStorage.getItem(OWNER)!==null)throw new Error(logoutMessage);
    pendingLocal=false;
  }
  function applySnapshot(data,expected=null){
    replaceLocalSnapshot(data,expected);pendingLocal=false;refreshNeeded=true;
    document.dispatchEvent(new CustomEvent('malix-cloud-updated'));
  }
  function meta(){try{return JSON.parse(localStorage.getItem(META)||'{}')}catch{return{}}}function saveMeta(x){const raw=JSON.stringify(x);localStorage.setItem(META,raw);if(localStorage.getItem(META)!==raw)throw new Error('Synkversionen kunde inte verifieras lokalt.')}
  function configured(){return !!(CONFIG.url&&CONFIG.anonKey&&window.supabase?.createClient)}
  function setStatus(t){if(t===CONFLICT_STATUS||t===profileBlockedMessage){conflictStatus=true;document.querySelectorAll('[data-cloud-summary-status]').forEach(x=>x.textContent='Pausad')}document.querySelectorAll('[data-cloud-status],[data-gate-status]').forEach(x=>x.textContent=t)}
  function clearConflictStatus(){if(profileLegacyBlocked()){setStatus(profileBlockedMessage);return}if(conflictStatus)refreshNeeded=true;conflictStatus=false;document.querySelectorAll('[data-cloud-summary-status]').forEach(x=>x.textContent='Synkad')}
  function explicitlyLoggedOut(){return localStorage.getItem(LOGOUT_FLAG)==='1'}
  function setExplicitLogout(v){if(v)localStorage.setItem(LOGOUT_FLAG,'1');else localStorage.removeItem(LOGOUT_FLAG)}
  async function remoteRow(){const id=assertAccount();if(!client)throw new Error('Molnet är inte tillgängligt.');const {data,error}=await client.from('user_app_state').select('state,updated_at').eq('user_id',id).maybeSingle();assertAccount(id);if(error)throw error;if(data){strictSnapshot(data.state);if(!data.updated_at)throw new Error('Molnversionen kunde inte verifieras.')}return data}
  async function insertInitial(local){const id=assertAccount();const {data,error}=await client.from('user_app_state').insert({user_id:id,state:local}).select('updated_at');assertAccount(id);if(error){const r=await remoteRow().catch(()=>null);if(r)return{result:stopConflict()};throw error}if(!Array.isArray(data)||data.length!==1)return{result:stopConflict()};const at=data[0]?.updated_at;if(!at)return{result:stopConflict()};await saveBase(at,local);return{result:'pushed',at}}
  async function updateConditionalAt(local,expectedAt,saveAsBase=true){const id=assertAccount();const {data,error}=await client.from('user_app_state').update({state:local}).eq('user_id',id).eq('updated_at',expectedAt).select('updated_at');assertAccount(id);if(error)throw error;if(!Array.isArray(data)||data.length!==1)return{result:stopConflict()};const at=data[0]?.updated_at;if(!at)return{result:stopConflict()};if(saveAsBase)await saveBase(at,local);return{result:'pushed',at}}
  async function updateConditional(local,b){return updateConditionalAt(local,b.lastSeenRemoteAt)}
  function rebaseConcurrentLocal(localAtStart,currentLocal,merged){return mergeSnapshotsV1(appSnapshot(localAtStart),appSnapshot(currentLocal),appSnapshot(merged))}
  async function finishMergedLocal(merged,baseAt,generationAtStart,localAtStart){const current=snapshot();if(localGeneration!==generationAtStart||!snapshotsEqual(current,localAtStart)){const rebased=rebaseConcurrentLocal(localAtStart,current,merged);if(rebased.status!=='merged')return stopConflict();applySnapshot(rebased.state,current);await saveBase(baseAt,merged);pendingLocal=true;return'local-changed'}applySnapshot(merged,localAtStart);await saveBase(baseAt,merged);if(localGeneration!==generationAtStart){pendingLocal=true;return'local-changed'}clearConflictStatus();return'merged'}
  async function reconcileMerged(merged,r,generationAtStart,localAtStart){if(!r?.updated_at)return stopConflict();if(snapshotsEqual(merged,r.state||{}))return finishMergedLocal(merged,r.updated_at,generationAtStart,localAtStart);const write=await updateConditionalAt(merged,r.updated_at,false);if(write.result!=='pushed')return write.result;const result=await finishMergedLocal(merged,write.at,generationAtStart,localAtStart);if(result==='merged')setStatus('Synkad '+new Date(write.at).toLocaleTimeString('sv-SE',{hour:'2-digit',minute:'2-digit'}));return result}
  function schedulePush(){clearTimeout(syncTimer);if(logoutInProgress||authBusy||localStorage.getItem(JOURNAL)!==null)return;syncTimer=setTimeout(()=>{syncTimer=null;if(!user||explicitlyLoggedOut()||!pendingLocal||logoutInProgress||authBusy||localStorage.getItem(JOURNAL)!==null)return;if(syncing){schedulePush();return}const owner=user?.id;push().catch(e=>{
    if(profileLegacyTest()&&owner&&user?.id===owner&&e?.code==='42501'){
      try{localStorage.setItem(PROFILE_FENCE,JSON.stringify({owner:user?.id,state:'blocked'}))}catch{}
      setStatus(profileBlockedMessage);
    }else setStatus(e.message||'Kunde inte synka')
  })},700)}
  async function push(forLogout=false){if(profileLegacyBlocked()){setStatus(profileBlockedMessage);return'conflict'}if(!client||!user||applying||syncing||logoutInProgress&&!forLogout)return'busy';if(pauseForJournal())return'conflict';if(legacyRecoveryState)return'legacy-recovery';const id=assertAccount(),generationAtStart=localGeneration;syncing=true;syncOwner=id;try{const local=snapshot(),r=await remoteRow();if(localGeneration!==generationAtStart||!snapshotsEqual(snapshot(),local)){pendingLocal=true;return'local-changed'}const decision=await syncDecision(local,r),action=decisionAction(decision);if(localGeneration!==generationAtStart||!snapshotsEqual(snapshot(),local)){pendingLocal=true;return'local-changed'}if(action==='conflict')return await enterLegacyRecovery(local,r,decision)?'legacy-recovery':stopConflict();if(action==='merge')return await reconcileMerged(decision.state,r,generationAtStart,local);if(action==='none'){if(r)await saveBase(r.updated_at,local);if(localGeneration!==generationAtStart){pendingLocal=true;return'local-changed'}pendingLocal=false;clearConflictStatus();return'none'}if(action==='pull'){applySnapshot(r.state||{},local);await saveBase(r.updated_at,r.state||{});if(localGeneration!==generationAtStart){pendingLocal=true;return'local-changed'}pendingLocal=false;clearConflictStatus();return'pulled'}if(action==='insert'){const write=await insertInitial(local);if(write.result!=='pushed')return write.result;const changed=localGeneration!==generationAtStart;pendingLocal=changed;if(changed)return'local-changed';clearConflictStatus();setStatus('Synkad '+new Date(write.at).toLocaleTimeString('sv-SE',{hour:'2-digit',minute:'2-digit'}));return'pushed'}if(action==='push'){const b=baseMeta();if(!b)return stopConflict();const write=await updateConditional(local,b);if(write.result!=='pushed')return write.result;const changed=localGeneration!==generationAtStart;pendingLocal=changed;if(changed)return'local-changed';clearConflictStatus();setStatus('Synkad '+new Date(write.at).toLocaleTimeString('sv-SE',{hour:'2-digit',minute:'2-digit'}));return'pushed'}return stopConflict()}catch(e){if(profileLegacyTest()&&user?.id===id&&e?.code==='42501'){localStorage.setItem(PROFILE_FENCE,JSON.stringify({owner:id,state:'blocked'}));pendingLocal=false;setStatus(profileBlockedMessage);return'conflict'}throw e}finally{syncing=false;syncOwner=null;if(!pauseForJournal()&&pendingLocal&&user&&!explicitlyLoggedOut()&&!logoutInProgress&&!authBusy)schedulePush();notifyLegacySyncSettled()}}
  async function pull(force=false){if(profileLegacyBlocked()){setStatus(profileBlockedMessage);return'conflict'}if(!client||!user||syncing||logoutInProgress||authBusy)return'busy';if(pauseForJournal())return'conflict';if(legacyRecoveryState)return'legacy-recovery';if(pendingLocal&&!force)return'local-pending';const id=assertAccount(),generationAtStart=localGeneration;syncing=true;syncOwner=id;try{const r=await remoteRow(),local=snapshot();if(localGeneration!==generationAtStart||!snapshotsEqual(snapshot(),local)){pendingLocal=true;return'local-changed'}const decision=await syncDecision(local,r),action=decisionAction(decision);if(localGeneration!==generationAtStart||!snapshotsEqual(snapshot(),local)){pendingLocal=true;return'local-changed'}if(action==='conflict')return await enterLegacyRecovery(local,r,decision)?'legacy-recovery':stopConflict();if(action==='merge')return await reconcileMerged(decision.state,r,generationAtStart,local);if(action==='none'){if(r)await saveBase(r.updated_at,local);if(localGeneration!==generationAtStart){pendingLocal=true;return'local-changed'}pendingLocal=false;clearConflictStatus();return'same'}if(action==='pull'){applySnapshot(r.state||{},local);await saveBase(r.updated_at,r.state||{});if(localGeneration!==generationAtStart){pendingLocal=true;return'local-changed'}pendingLocal=false;clearConflictStatus();return'remote'}if(action==='push'||action==='insert')return'local';return stopConflict()}finally{syncing=false;syncOwner=null;if(!pauseForJournal()&&pendingLocal&&user&&!explicitlyLoggedOut()&&!logoutInProgress&&!authBusy)schedulePush();notifyLegacySyncSettled()}}
  function queuePush(){if(!user||applying)return;localGeneration++;pendingLocal=true;if(!explicitlyLoggedOut()&&!logoutInProgress&&!authBusy)schedulePush()}
  // Samma serialiserade synkväg för första synk och senare sparning.
  async function firstSync(){return push()}
  async function verifiedSession(expected){
    const {data,error}=await client.auth.getSession();
    if(error||data?.session?.user?.id!==expected)throw new Error(ownershipMessage);
    return data.session.user;
  }
  async function finishAuthentication(next){
    const current=await verifiedSession(next?.id);
    activateAccount(current);setExplicitLogout(false);
    let syncError=null,result;
    try{result=await firstSync()}catch(error){syncError=error}
    // Endast en redan verifierad kontoägare får använda sin lokala kopia utan nät.
    // En ofullständig återställningsjournal eller ett kontobyte håller fortfarande vyn stängd.
    if(result==='busy')throw new Error('En synkning pågår redan. Logga in igen när den är klar.');
    assertAccount(current.id);await verifiedSession(current.id);assertAccount(current.id);
    accountDataReady=true;refreshNeeded=true;hideGate();renderAccount();
    if(syncError){document.querySelectorAll('[data-cloud-summary-status]').forEach(x=>x.textContent='Inte verifierad');setStatus('Molnet kunde inte verifieras just nu. Du kan använda dina lokala uppgifter. Försök synka igen när anslutningen fungerar.');}
  }
  function blockAuthentication(error){
    setCurrentUser(null);showGate();renderAccount();setStatus(error?.message||ownershipMessage);
  }
  async function signIn(email,password){
    if(reloadRequired){setStatus('Ladda om sidan innan du loggar in igen.');return}
    if(authBusy||syncing||logoutInProgress)return;
    authBusy=true;authInterrupted=false;showGate();
    try{const {data,error}=await client.auth.signInWithPassword({email,password});if(error)throw error;await finishAuthentication(data.user)}
    catch(error){blockAuthentication(error)}finally{authBusy=false;if(pendingLocal&&user&&!explicitlyLoggedOut())schedulePush();notifyAccountReady()}
  }
  async function signUp(email,password){
    if(reloadRequired){setStatus('Ladda om sidan innan du skapar ett konto.');return}
    if(authBusy||syncing||logoutInProgress)return;
    authBusy=true;authInterrupted=false;
    try{const {data,error}=await client.auth.signUp({email,password});if(error)throw error;if(!data.session){setCurrentUser(null);setStatus('Kontrollera din e-post och bekräfta kontot.');return}await finishAuthentication(data.user)}
    catch(error){blockAuthentication(error)}finally{authBusy=false;if(pendingLocal&&user&&!explicitlyLoggedOut())schedulePush();notifyAccountReady()}
  }
  function logoutBlocked(){setStatus(logoutMessage);return'blocked'}
  // Supabase SIGNED_OUT är inte i sig ett kvitto på att appdata har synkats.
  async function finishLogoutAuth(){
    logoutAuthStarted=true;
    const {error}=await client.auth.signOut({scope:'local'});if(error)throw error;
    const session=await client.auth.getSession();if(session.error||session.data?.session)throw new Error(logoutMessage);
  }
  function completeLogout(id,expected){
    setExplicitLogout(true);clearAppData(id,expected);setCurrentUser(null);clearConflictStatus();renderAccount();showGate();
    document.dispatchEvent(new CustomEvent('malix-cloud-updated'));
    // Bygg om vyerna från tomt lokalt applager innan nästa konto kan visas.
    reloadRequired=true;
    try{window.location?.reload?.()}catch{setStatus('Ladda om sidan innan du loggar in igen.')}
  }
  async function retainAfterLogoutError(id){
    // Misslyckad eller delvis lyckad autentiseringsutloggning: rensa aldrig appdata.
    try{
      const current=await verifiedSession(id);assertAccount(id);setCurrentUser(current);setExplicitLogout(false);
    }catch{setCurrentUser(null);showGate();renderAccount()}
    pauseForJournal();setStatus(logoutMessage);
    return'blocked';
  }
  async function signOut(){
    if(!client||!user||syncing||applying||legacyRecoveryBusy||authBusy||logoutInProgress||conflictStatus||legacyRecoveryState||localStorage.getItem(JOURNAL)!==null)return logoutBlocked();
    let id;try{id=assertAccount()}catch{return logoutBlocked()}
    logoutInProgress=true;authInterrupted=false;clearTimeout(syncTimer);
    const generation=localGeneration;
    let authStarted=false;
    try{
      const result=await push(true);
      if(!['none','pushed','pulled','merged'].includes(result)||conflictStatus||legacyRecoveryState||pendingLocal||localGeneration!==generation)return logoutBlocked();
      const verified=strictSnapshot(snapshot()),r=await remoteRow();
      if(localGeneration!==generation||pendingLocal||!snapshotsEqual(snapshot(),verified)||!snapshotsEqual(verified,r?.state||{})||conflictStatus||legacyRecoveryState)return logoutBlocked();
      assertAccount(id);authStarted=true;await finishLogoutAuth();
      assertAccount(id);
      if(localGeneration!==generation||pendingLocal||!snapshotsEqual(snapshot(),verified))throw new Error(logoutMessage);
      completeLogout(id,verified);return'logged-out';
    }catch(error){console.error(error);if(authStarted)return await retainAfterLogoutError(id);pauseForJournal();return logoutBlocked()}
    finally{logoutInProgress=false;logoutAuthStarted=false;authInterrupted=false;if(pendingLocal&&user&&!explicitlyLoggedOut()&&!conflictStatus)schedulePush();notifyAccountReady()}
  }
  async function deleteSyncedData(){
    if(!client||!user||syncing||logoutInProgress||authBusy||conflictStatus||legacyRecoveryState||localStorage.getItem(JOURNAL)!==null)return logoutBlocked();
    const id=assertAccount();
    const ok=window.confirm('Detta raderar alla synkade appuppgifter från molnet och från den här webbläsaren. Ditt inloggningskonto finns kvar. Vill du fortsätta?');
    if(!ok)return;
    clearTimeout(syncTimer);logoutInProgress=true;syncing=true;syncOwner=id;authInterrupted=false;
    const generation=localGeneration,local=snapshot();let authStarted=false;
    try{
      const {error}=await client.from('user_app_state').delete().eq('user_id',id);assertAccount(id);if(error)throw error;
      if(generation!==localGeneration||!snapshotsEqual(snapshot(),local))throw new Error(logoutMessage);
      authStarted=true;await finishLogoutAuth();assertAccount(id);
      if(generation!==localGeneration||!snapshotsEqual(snapshot(),local))throw new Error(logoutMessage);
      completeLogout(id,local);setStatus('Dina synkade appuppgifter är raderade. Kontot finns kvar och du kan logga in igen.');
    }catch(error){console.error(error);if(authStarted)await retainAfterLogoutError(id);else logoutBlocked()}
    finally{syncing=false;syncOwner=null;logoutInProgress=false;logoutAuthStarted=false;authInterrupted=false}
  }

  function gate(){let g=document.querySelector('#malixAuthGate');if(!g){g=document.createElement('div');g.id='malixAuthGate';g.style.cssText='position:fixed;inset:0;z-index:99999;background:#f7f4ed;padding:20px;overflow:auto';document.body.appendChild(g)}return g}
  function setGateOpen(open){const main=document.querySelector('main');if(main){main.hidden=open;main.inert=open;if(open)main.setAttribute('aria-hidden','true');else main.removeAttribute('aria-hidden')}gate().style.display=open?'block':'none'}
  function showGate(){const g=gate();setGateOpen(true);g.innerHTML=`<div style="max-width:520px;margin:6vh auto;background:#fff;padding:24px;border-radius:18px;box-shadow:0 8px 30px rgba(0,0,0,.08)"><p style="font-size:2rem;margin:0">🌿</p><h1>En sak i taget</h1><h2>Logga in</h2><p>Dina registreringar visas först när du är inloggad.</p><label>E-post<input type="email" data-gate-email autocomplete="email"></label><label>Lösenord<input type="password" data-gate-password autocomplete="current-password" minlength="8"></label><div class="chips"><button type="button" class="primary" data-gate-signin>Logga in</button><button type="button" class="secondary" data-gate-signup>Skapa konto</button></div><p><button type="button" class="secondary" data-gate-forgot>Glömt lösenord?</button></p><p class="status" data-gate-status></p></div>`}
  function showForgotPassword(){const g=gate();setGateOpen(true);g.innerHTML=`<div style="max-width:520px;margin:6vh auto;background:#fff;padding:24px;border-radius:18px;box-shadow:0 8px 30px rgba(0,0,0,.08)"><p style="font-size:2rem;margin:0">🌿</p><h1>En sak i taget</h1><h2>Återställ lösenord</h2><p>Skriv e-postadressen för kontot. Om adressen kan användas för återställning får du ett mejl med nästa steg.</p><label>E-post<input type="email" data-reset-email autocomplete="email"></label><div class="chips"><button type="button" class="primary" data-reset-send>Skicka återställningsmejl</button><button type="button" class="secondary" data-reset-back>Tillbaka</button></div><p class="status" data-gate-status></p></div>`}
  function showRecoveryPassword(message=''){const g=gate();setGateOpen(true);g.innerHTML=`<div style="max-width:520px;margin:6vh auto;background:#fff;padding:24px;border-radius:18px;box-shadow:0 8px 30px rgba(0,0,0,.08)"><p style="font-size:2rem;margin:0">🌿</p><h1>En sak i taget</h1><h2>Välj nytt lösenord</h2><p>Välj ett nytt lösenord med minst 8 tecken.</p><label>Nytt lösenord<input type="password" data-recovery-password autocomplete="new-password" minlength="8"></label><label>Upprepa nytt lösenord<input type="password" data-recovery-password-again autocomplete="new-password" minlength="8"></label><button type="button" class="primary" data-recovery-save>Spara nytt lösenord</button><p class="status" data-gate-status>${esc(message)}</p></div>`}
  function showRecoveryError(){const g=gate();setGateOpen(true);g.innerHTML=`<div style="max-width:520px;margin:6vh auto;background:#fff;padding:24px;border-radius:18px;box-shadow:0 8px 30px rgba(0,0,0,.08)"><p style="font-size:2rem;margin:0">🌿</p><h1>En sak i taget</h1><h2>Återställningslänken fungerar inte</h2><p>Länken kan vara ogiltig eller ha gått ut. Begär ett nytt återställningsmejl och försök igen.</p><button type="button" class="primary" data-recovery-restart>Begär nytt återställningsmejl</button><p class="status" data-gate-status></p></div>`}
  function recoveryHint(){const u=location.href;return /(?:[?#&])type=recovery(?:[&#]|$)/.test(u)}
  function hideGate(){setGateOpen(false)}
  async function requestPasswordReset(email){const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:'https://app.malix.se/'});if(error)throw error;setStatus('Om adressen kan användas för återställning har ett mejl skickats. Kontrollera din inkorg och skräppost.')}
  async function finishPasswordRecovery(password){if(authBusy||syncing||logoutInProgress)return;const before=assertAccount();authBusy=true;authInterrupted=false;try{const {data,error}=await client.auth.updateUser({password});if(error)throw error;if(data.user?.id!==before)throw new Error(ownershipMessage);assertAccount(before);recoveryMode=false;await finishAuthentication(data.user)}catch(error){blockAuthentication(error)}finally{authBusy=false;if(pendingLocal&&user&&!explicitlyLoggedOut())schedulePush();notifyAccountReady()}}
  function accountPanel(){let p=document.querySelector('#malixCloudPanel');const host=document.querySelector('#settingsCloudHost')||document.querySelector('#settingsHub');if(p){if(host&&!host.contains(p))host.appendChild(p);return p}p=document.createElement('section');p.id='malixCloudPanel';p.className='panel calm';p.style.margin='16px 0';host?.appendChild(p);return p}
  function renderAccount(){const p=accountPanel();if(!p)return;if(!configured()){p.innerHTML='<details><summary><strong>☁️ Konto & synkning</strong></summary><p class="note">Synkning förberedd.</p></details>';return}if(!user||explicitlyLoggedOut()){p.innerHTML='<details><summary><strong>☁️ Konto & synkning · Utloggad</strong></summary><p>Logga in för att se dina uppgifter.</p></details>';return}const storedBackup=recoveryBackup(),backup=storedBackup&&storedBackup.userId===user.id?storedBackup:null,recovery=legacyRecoveryState&&legacyRecoveryState.userId===user.id?'<div data-legacy-recovery style="margin:14px 0;padding:14px;border:1px solid currentColor;border-radius:12px"><h3>Synkningen är pausad</h3><p>Vi kan inte säkert avgöra vilken version som ska användas eftersom den äldre gemensamma synkversionen saknas.</p><p>Välj hur du vill fortsätta:</p><div class="chips"><button type="button" class="secondary" data-recovery-local>Behåll den här enheten</button><button type="button" class="secondary" data-recovery-remote>Behåll molnet</button><button type="button" class="secondary" data-recovery-not-now>Inte nu</button></div></div>':'';p.innerHTML=`<details open><summary><strong>☁️ Konto & synkning · <span data-cloud-summary-status>${conflictStatus||profileLegacyBlocked()?'Pausad':'Synkad'}</span></strong></summary><div style="margin-top:14px"><p>Inloggad som <strong>${esc(user.email||'')}</strong>.</p>${recovery}<div class="chips"><button type="button" class="secondary" data-cloud-pull>Hämta från molnet</button><button type="button" class="secondary" data-cloud-push>Spara till molnet</button><button type="button" class="secondary" data-cloud-logout>Logga ut</button></div><details style="margin-top:14px"><summary>Hantera mina uppgifter</summary><p class="note">Du kan radera dina synkade appuppgifter. Det raderar appens data i molnet och på den här enheten, men inte själva inloggningskontot.</p><button type="button" class="secondary" data-cloud-delete>Radera mina synkade uppgifter</button>${backup?'<p><button type="button" class="secondary" data-recovery-export>Ladda ner senaste recovery-säkerhetskopian</button></p>':''}</details><p class="status" data-cloud-status>${profileLegacyBlocked()?esc(profileBlockedMessage):''}</p></div></details>`}
  function wire(){document.addEventListener('click',async e=>{try{if(e.target.closest('[data-recovery-export]')){downloadRecoveryBackup();return}if(e.target.closest('[data-recovery-not-now]')){setStatus('Inga uppgifter ändrades. Synkningen är fortsatt pausad.');return}if(e.target.closest('[data-recovery-local]')){if(!legacyRecoveryState)return;const ok=window.confirm('Du har valt att behålla uppgifterna på den här enheten.\n\nMolnversionen kommer att ersättas.\n\nEn säkerhetskopia av båda versionerna sparas först.\n\nVill du fortsätta?');if(ok)await runLegacyRecovery('local');return}if(e.target.closest('[data-recovery-remote]')){if(!legacyRecoveryState)return;const ok=window.confirm('Du har valt att behålla uppgifterna i molnet.\n\nUppgifterna på den här enheten kommer att ersättas.\n\nEn säkerhetskopia av båda versionerna sparas först.\n\nVill du fortsätta?');if(ok)await runLegacyRecovery('remote');return}if(e.target.closest('[data-gate-forgot]')){showForgotPassword();return}if(e.target.closest('[data-reset-back]')){showGate();return}if(e.target.closest('[data-recovery-restart]')){recoveryMode=false;showForgotPassword();return}if(e.target.closest('[data-reset-send]')){const email=gate().querySelector('[data-reset-email]')?.value.trim();if(!email){setStatus('Fyll i din e-postadress.');return}setStatus('Skickar…');await requestPasswordReset(email);return}if(e.target.closest('[data-recovery-save]')){const g=gate(),password=g.querySelector('[data-recovery-password]')?.value||'',again=g.querySelector('[data-recovery-password-again]')?.value||'';if(password.length<8){setStatus('Lösenordet måste innehålla minst 8 tecken.');return}if(password!==again){setStatus('Lösenorden stämmer inte överens.');return}setStatus('Sparar…');await finishPasswordRecovery(password);return}if(e.target.closest('[data-gate-signin],[data-gate-signup]')){const g=gate(),email=g.querySelector('[data-gate-email]')?.value.trim(),password=g.querySelector('[data-gate-password]')?.value||'';if(!email||password.length<8){setStatus('Fyll i e-post och minst 8 tecken i lösenordet.');return}if(e.target.closest('[data-gate-signin]'))await signIn(email,password);else await signUp(email,password);return}if(e.target.closest('[data-cloud-pull]')){setStatus('Hämtar…');const result=await pull(true);if(result==='remote')setStatus('Molndata hämtad.');else if(result==='merged')setStatus('Ändringar från båda enheterna har förenats och synkats.');else if(result==='same')setStatus('Dina uppgifter är redan synkade.');else if(result==='local')setStatus('Ingen molndata att hämta.');else if(result==='local-changed')setStatus('Hämtningen avbröts eftersom uppgifterna ändrades. Försök igen.');else if(result==='busy')setStatus('En synkning pågår redan. Försök igen om en stund.');return}if(e.target.closest('[data-cloud-push]')){setStatus('Sparar…');const result=await push();if(result==='pulled')setStatus('Molndata hämtad. Inget behövde sparas.');else if(result==='merged')setStatus('Ändringar från båda enheterna har förenats och synkats.');else if(result==='none')setStatus('Dina uppgifter är redan synkade.');else if(result==='local-changed')setStatus('Uppgifterna ändrades under synkningen. En ny synkning väntar.');else if(result===undefined)setStatus('Kunde inte spara till molnet just nu. Försök igen om en stund.');return}if(e.target.closest('[data-cloud-delete]')){await deleteSyncedData();return}if(e.target.closest('[data-cloud-logout]')){await signOut();return}}catch(err){console.error(err);setStatus(err?.message||'Något gick fel. Inga uppgifter har raderats.')}});const og=Storage.prototype.getItem,os=Storage.prototype.setItem,or=Storage.prototype.removeItem;Storage.prototype.getItem=function(k){if(this===localStorage&&String(k)===OLDREF)return null;return og.call(this,k)};Storage.prototype.setItem=function(k,v){if(this===localStorage&&String(k)===OLDREF)throw new Error(legacyReflectionMessage);if(this===localStorage&&isAppKey(k)&&profileLegacyBlocked())throw new Error(profileBlockedMessage);const app=this===localStorage&&isAppKey(k)&&!applying;if(app)assertLocalMutation();const r=os.call(this,k,v);if(app)queuePush();return r};Storage.prototype.removeItem=function(k){if(this===localStorage&&String(k)===OLDREF)throw new Error(legacyReflectionMessage);if(this===localStorage&&isAppKey(k)&&profileLegacyBlocked())throw new Error(profileBlockedMessage);const app=this===localStorage&&isAppKey(k)&&!applying;if(app)assertLocalMutation();const r=or.call(this,k);if(app)queuePush();return r};window.addEventListener('storage',e=>{if(e.key===PROFILE_FENCE&&profileLegacyBlocked()){setStatus(profileBlockedMessage);return}if(e.key===OWNER||e.key===META||e.key===JOURNAL||e.key===null){if(user){try{assertAccount()}catch(error){if(!pauseForJournal())blockAuthentication(error)}}}if(user&&(e.key===null||isAppKey(e.key)))queuePush()});window.addEventListener('focus',()=>{if(user&&!explicitlyLoggedOut()){pull().catch(console.error);scheduleEntitlementCheck()}});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&user&&!explicitlyLoggedOut()){pull().catch(console.error);scheduleEntitlementCheck()}})}
  function handleAuthEvent(ev,session){
    const next=session?.user||null;
    if(ev==='PASSWORD_RECOVERY')authRecoverySeen=true;
    if(logoutInProgress){if(next&&next.id!==user?.id||!next&&!logoutAuthStarted){authInterrupted=true;blockAuthentication(new Error(ownershipMessage))}return}
    if(authBusy){if(user&&next?.id!==user.id){authInterrupted=true;setCurrentUser(null);showGate()}return}
    if(ev==='PASSWORD_RECOVERY'){
      try{authInterrupted=false;activateAccount(next);recoveryMode=true;setExplicitLogout(false);showRecoveryPassword()}catch(error){blockAuthentication(error)}
      return;
    }
    if(!next){setCurrentUser(null);renderAccount();showGate();return}
    if(user?.id===next.id){try{assertAccount(next.id);setCurrentUser(next);if(recoveryMode)showRecoveryPassword()}catch(error){blockAuthentication(error)}return}
    // Vid sessionsbyte i annan flik: dölj data och kräv ny verifierad inloggning.
    setCurrentUser(null);renderAccount();showGate();
    setStatus('Logga in igen för att läsa uppgifterna säkert.');
  }
  async function init(){
    wire();showGate();renderAccount();if(!configured()){setStatus('Kontot kan inte verifieras just nu. Dina uppgifter visas först när säker inloggning är tillgänglig.');return}
    authBusy=true;authInterrupted=false;
    try{
      client=window.supabase.createClient(CONFIG.url,CONFIG.anonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
      const hintedRecovery=recoveryHint();client.auth.onAuthStateChange(handleAuthEvent);
      if(explicitlyLoggedOut()&&!hintedRecovery){try{await client.auth.signOut({scope:'local'})}catch{}setCurrentUser(null);setAuthReady();renderAccount();showGate();return}
      const {data,error}=await client.auth.getSession();if(error)throw error;
      setAuthReady();const next=data?.session?.user||null;
      if(hintedRecovery||authRecoverySeen){if(next){activateAccount(next);recoveryMode=true;setExplicitLogout(false);showRecoveryPassword()}else showRecoveryError();return}
      if(!next){setCurrentUser(null);renderAccount();showGate();return}
      await finishAuthentication(next);
    }catch(error){console.error(error);blockAuthentication(error)}
    finally{authBusy=false;if(pendingLocal&&user&&!explicitlyLoggedOut())schedulePush();notifyAccountReady()}
  }
  // 4B.7b: explicit isolated integration boot, not enabled by index.html.
  // Reuse the exact existing mergeSnapshotsV1 policy above.
  function startTransactionalIntegration(config){
    if(location.hostname!=='127.0.0.1'||new URL(config.url).origin!=='http://127.0.0.1:54321'||new URL(config.bridge,location.origin).origin!==location.origin||!window.MalixTransactionalStorage||!window.supabase)throw Error('integration-only');
    if(config.profileRelease&&(!window.MalixProfileRelease?.ready()||window.MalixProfileRelease.generation!==config.profileRelease))throw Error('profile-release-unverified');
    const sdk=window.supabase.createClient(config.url,config.anonKey,{auth:{persistSession:true,autoRefreshToken:!config.manualTest,detectSessionInUrl:false,storage:sessionStorage}});
    let proof=null,access=null,generation=0,busy=false,conflict=null,expiryTimer=null,syncTimer=null,gateOpen=null,refreshing=false,waking=false,offlineInterval=!navigator.onLine;const automatic=!config.manualTest;
    const store=window.MalixTransactionalStorage.mountForIntegration({name:config.name,profileMigration:config.profileMigration===true,session:()=>proof,cloudMerge:mergeSnapshotsV1,refreshFoodPlan:config.foodKitchen===true?refreshKitchenPlan:null});
    const profile=config.profileMigration===true;
    let profileVerified=!profile,profileModulesReady=!profile,profileLoad=null,profileRetryBlocked=false;
    let profileSync='Kontot verifieras.',challenge=null,archiveView=null,importPause=null,missingOriginalReview=null,recoveryPanelRefresh=null,logoutFinishing=false;
    const deleteMarker='malix-isolated-identity-removal';
    const pendingIdentity=()=>profile&&proof&&sessionStorage.getItem(deleteMarker)===proof.owner;
    const sourceGet=Storage.prototype.getItem,sourceSet=Storage.prototype.setItem,sourceRemove=Storage.prototype.removeItem;
    const retirementKey='malixOriginalRetirementV1';
    const sourceRead=k=>sourceGet.call(localStorage,k);
    const profileLoginFailure=()=>sourceRead(retirementKey)!==null?'Övergången är inte klar. En tidigare originalradering kunde inte verifieras. Logga in med samma konto och försök igen.':sourceRead(PROFILE_FENCE)!==null&&sourceRead(OWNER)===null?'Övergången är inte klar. Det äldre lokala originalet saknas eller kan inte verifieras. Befintliga kopior lämnas orörda. Kontakta support.':'Övergången är inte klar. Inga äldre uppgifter raderades. Logga in med samma konto och försök igen.';
    if(profile){
      const privateKey=k=>isAppKey(k)||isLegacyRecoveryKey(k)||[META,OWNER,JOURNAL,OLDREF,LOGOUT_FLAG,retirementKey].includes(String(k));
      Storage.prototype.getItem=function(k){if(this===localStorage&&privateKey(k))return null;return sourceGet.call(this,k)};
      for(const action of ['setItem','removeItem']){
        const original=Storage.prototype[action];
        Storage.prototype[action]=function(k,...args){if(this===localStorage&&privateKey(k))throw Error('profile-legacy-fenced');return original.call(this,k,...args)};
      }
      const clear=Storage.prototype.clear;Storage.prototype.clear=function(){if(this===localStorage)throw Error('profile-legacy-fenced');return clear.call(this)};
      window.addEventListener('storage',e=>{if(e.storageArea===localStorage&&(e.key===null||privateKey(e.key))&&profileVerified)invalidate('profile-source-changed')});
    }
    const fail=code=>Object.assign(Error(code),{code});
    const require=(v,code)=>{if(!v)throw fail(code)};
    const active=()=>proof&&Date.now()<proof.expires;
    const notify=()=>{if(profile)renderProfileAccount();document.dispatchEvent(new CustomEvent('malix-transactional-updated'));if(automatic){const open=!active()||!store.ready()||!profileVerified||!profileModulesReady;if(open!==gateOpen){gateOpen=open;if(open)showGate();else hideGate()}reflectLogoutGate()}};
    // SIGNED_OUT hides the old account before the async logout coordinator
    // returns. Keep the newly visible gate honest until the coordinator unlocks.
    function reflectLogoutGate(){
      if(!profile||gateOpen!==true||(!logoutFinishing&&proof))return;
      const host=document.querySelector('#malixAuthGate');if(!host)return;
      const message='Utloggningen slutförs. Vänta ett ögonblick.';
      for(const button of host.querySelectorAll('[data-gate-signin],[data-gate-signup],[data-gate-forgot]')){
        if(logoutFinishing){button.disabled=true;button.dataset.logoutPending=''}
        else if(button.hasAttribute('data-logout-pending')){button.disabled=false;delete button.dataset.logoutPending}
      }
      const status=host.querySelector('[data-gate-status]');
      if(status){if(logoutFinishing)status.textContent=message;else if(status.textContent===message)status.textContent=''}
    }
    const traceAvailability=(event,detail)=>{if(config.traceAvailability===true)console.info('4B7 availability',event,detail??'',navigator.onLine)};
    function invalidate(reason='lifecycle'){const clearPausedGate=profile&&(!!importPause||!!missingOriginalReview||!!document.querySelector('[data-profile-finish-identity]'));profileVerified=!profile;challenge=null;archiveView=null;importPause=null;missingOriginalReview=null;recoveryPanelRefresh=null;profileSync='Kontot verifieras.';traceAvailability('invalidate',reason);offlineInterval=false;generation++;clearTimeout(expiryTimer);clearTimeout(syncTimer);expiryTimer=null;syncTimer=null;proof=null;access=null;conflict=null;store.invalidate();renderProfileAccount();notify();if(clearPausedGate&&automatic){showGate();gateOpen=true}}
    function claims(session){const x=session.access_token.split('.')[1];return JSON.parse(atob(x.replace(/-/g,'+').replace(/_/g,'/')))}
    function guard(g){require(g===generation&&active(),'account-or-session')}
    async function bridge(token,action,args={}){
      const response=await fetch(config.bridge,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({action,...args}),cache:'no-store',redirect:'error'});
      const data=await response.json();if(!response.ok||!data.ok)throw fail(data.code||'server-error');return data
    }
    async function confirmActive(g){
      guard(g);const current=await bridge(access,'status');guard(g);
      require(current.phase!=='deleted','deleted');require(current.phase==='active','phase');return current
    }
    function rawRow(r){require(r&&typeof r.version==='string'&&r.state&&typeof r.state==='object'&&!Array.isArray(r.state),'invalid-remote');return{version:r.version,raw:r.state}}
    async function verify(session,g,background=false){
      require(session?.access_token,'signed-out');
      const {data,error}=await sdk.auth.getUser(session.access_token);
      if(error){
        traceAvailability('verify-error',String(error.name||'unknown')+' '+String(error.status??'unknown'));
        // A transport failure during a known offline interval is not a
        // successful verification. Do not change the existing proof, access
        // credential, deadline, entitlement, or generation. Explicit sign-in
        // and refresh, expired proofs and server denials still fail closed.
        if(background&&offlineInterval&&g===generation&&active()&&store.ready()&&
           error.name==='AuthRetryableFetchError'&&error.status===0)
          throw fail('offline-transport');
        throw fail('authentication')
      }
      const c=claims(session);
      if(profile)require(!!data.user?.email_confirmed_at,'email-unconfirmed');
      require(g===generation&&data.user?.id===c.sub&&typeof c.session_id==='string'&&c.exp*1000>Date.now(),'authentication');
      const status=await bridge(session.access_token,'status');
      require(g===generation,'account-or-session');
      // The isolated meal slice requires an actual account-scoped entitlement
      // read. No synthetic default and no changes to the ordinary app boot.
      let foodPlan=null;
      if(config.foodMeals===true||config.foodKitchen===true){
        const entitlement=await sdk.from('user_plus_entitlements').select('user_id').eq('user_id',data.user.id).maybeSingle();
        require(g===generation,'account-or-session');
        if(!entitlement.error)foodPlan=entitlement.data?'plus':'free';
      }
      proof={owner:data.user.id,session:c.session_id,verified:true,expires:c.exp*1000,foodPlan};access=session.access_token;offlineInterval=false;
      clearTimeout(expiryTimer);expiryTimer=setTimeout(()=>{if(g===generation)invalidate('expired')},Math.max(0,proof.expires-Date.now()));
      return status
    }
    // Refresh the account-scoped entitlement before manual kitchen writes.
    // During a genuinely offline interval retain only the last verified plan
    // in the still-valid in-memory account/session proof; never persist a lease.
    async function refreshKitchenPlan(){
      const g=generation,previous=proof;guard(g);
      if(navigator.onLine===false)return {...previous};
      let plan=null;
      try{
        const result=await sdk.from('user_plus_entitlements').select('user_id').eq('user_id',previous.owner).maybeSingle();
        guard(g);require(proof.owner===previous.owner&&proof.session===previous.session,'account-or-session');
        if(!result.error)plan=result.data?'plus':'free';
      }catch(e){guard(g)}
      guard(g);require(proof.owner===previous.owner&&proof.session===previous.session,'account-or-session');
      const changed=proof.foodPlan!==plan;proof={...proof,foodPlan:plan};
      if(changed)notify();
      return {...proof};
    }
    // Read the original browser profile only after server-verified identity.
    // Never delete its raw source during review or migration, even if a
    // receipt is lost or a newer version cannot be reconciled. The marker is not a session credential.
    async function profileSource(g,preserved=null){
      guard(g);
      const read=preserved?k=>own(preserved,k)?preserved[k]:null:sourceRead;
      const keys=Object.keys(preserved||localStorage).filter(isAppKey);
      let m;try{m=JSON.parse(read(META)||'{}')}catch{throw fail('profile-base')}
      const marker=read(OWNER),journal=read(JOURNAL);
      const existing=localStorage.getItem(PROFILE_FENCE);
      let receipt=null;
      if(existing!==null){try{receipt=JSON.parse(existing)}catch{throw fail('profile-marker')}}
      if(!preserved&&receipt?.state==='retiring')throw fail('profile-retirement-pending');
      if(!preserved&&receipt?.state==='retired'){require(retiredFence()&&!originalDataPresent()&&sourceRead(retirementKey)===null,'profile-retirement-pending');return null}
      if(!marker&&!m.userId&&!keys.length&&!journal&&!receipt)return null;
      require(marker===proof.owner&&m.userId===proof.owner&&journal===null&&
        (!receipt||receipt.owner===proof.owner)&&m.lastSyncedSnapshot&&
        typeof m.lastSeenRemoteAt==='string','profile-owner-or-journal');
      const raw={};for(const k of keys)raw[k]=read(k);
      const base=appSnapshot(m.lastSyncedSnapshot);
      require(await fingerprint(base)===m.lastSyncedSnapshotHash,'profile-base');
      guard(g);
      const exported={owner:proof.owner,marker,journal,raw,base,version:m.lastSeenRemoteAt};
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stableJson(exported)))),b=>b.toString(16).padStart(2,'0')).join('');
      guard(g);
      return {exported,digest,receipt};
    }
    function profileFence(x,state){
      const value=JSON.stringify({owner:x.exported.owner,state,digest:x.digest});
      localStorage.setItem(PROFILE_FENCE,value);
      require(localStorage.getItem(PROFILE_FENCE)===value,'profile-fence');
    }
    async function sameSource(x,g){
      const fresh=await profileSource(g);
      require(fresh&&fresh.digest===x.digest&&stableJson(fresh.exported)===stableJson(x.exported),'profile-source-changed');
    }
    // Exact 07-A boundary: legacy logout removed the ordinary application
    // source, but not its verified migration marker or retained archives.
    // Incomplete/foreign sources are never interpreted as an empty profile.
    function missingOriginalSource(g){
      guard(g);
      if(sourceRead(PROFILE_FENCE)===null||sourceRead(OWNER)!==null||sourceRead(META)!==null||sourceRead(JOURNAL)!==null||sourceRead(retirementKey)!==null||sourceRead(LOGOUT_FLAG)!=='1'||Object.keys(localStorage).some(isAppKey))return null;
      let marker;try{marker=JSON.parse(sourceRead(PROFILE_FENCE))}catch{return null}
      if(marker?.state!=='verified')return null;
      require(marker?.owner===proof.owner&&marker.state==='verified'&&/^[a-f0-9]{64}$/.test(marker.digest)&&Object.keys(marker).length===3,'missing-original-marker');
      require(!Object.keys(localStorage).some(k=>k.startsWith('malix-cloud-meta')),'missing-original-partial');
      const retained=Object.fromEntries(Object.keys(localStorage).filter(k=>k===PROFILE_FENCE||k===LOGOUT_FLAG||k===OLDREF||isLegacyRecoveryKey(k)).sort().map(k=>[k,sourceRead(k)]));
      return {marker,retained};
    }
    async function readMissingOriginal(g,status,source){
      guard(g);require(status.phase==='active'&&typeof status.attempt==='string','missing-original-phase');
      const r=await bridge(access,'missing-original-review');guard(g);
      require(r.owner===proof.owner&&r.attempt===status.attempt&&stableJson(r.candidate)===stableJson(r.legacyBase),'missing-original-evidence');
      // Reconstruct ONLY the digest input from the independently frozen
      // server base. No source bytes or retired marker are written locally.
      const exported={owner:proof.owner,marker:proof.owner,journal:null,raw:r.legacyBase,base:r.legacyBase,version:r.legacyVersion};
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stableJson(exported)))),b=>b.toString(16).padStart(2,'0')).join('');guard(g);
      require(digest===source.marker.digest,'missing-original-digest');
      const local=await store.reviewMissingOriginal(r.attempt);guard(g);
      require(stableJson(missingOriginalSource(g))===stableJson(source),'missing-original-changed');
      return {source,local,evidence:{owner:r.owner,attempt:r.attempt,digest,legacyVersion:r.legacyVersion,activatedVersion:r.activatedVersion,remote:rawRow(r),recovery:r.recovery},legacy:r.legacyBase};
    }
    function cleanMissingOriginal(review){
      const {local,evidence}=review;
      return !local.dirty&&local.base.version===evidence.remote.version&&stableJson(local.raw)===stableJson(local.base.raw)&&stableJson(local.raw)===stableJson(evidence.remote.raw)&&evidence.recovery===null;
    }
    function showMissingOriginal(review,g){
      guard(g);missingOriginalReview={review,g};const host=gate();setGateOpen(true);gateOpen=true;
      host.innerHTML='<div style="max-width:640px;margin:auto;background:white;padding:24px"><h2>Det äldre lokala originalet saknas</h2><p>En äldre appversion kan ha rensat sin kopia. Det bevarade migreringskvittot, den lokala IndexedDB-versionen och serverns version har verifierats. Ingen äldre kopia återskapas eller raderas.</p><div data-missing-original-versions></div><p>Du kan fortsätta med den redan verifierade versionen. Befintliga återställningskopior lämnas orörda. Detta bekräftar inte att alla andra enheters uppgifter har importerats.</p><button type="button" data-missing-original-confirm>Bekräfta och fortsätt</button><button type="button" data-missing-original-exit>Avstå och logga ut</button><p data-gate-status role="status"></p></div>';
      const list=host.querySelector('[data-missing-original-versions]');
      for(const [label,raw] of [['Fryst äldre serverversion',review.legacy],['Bevarad lokal IndexedDB-version',review.local.raw],['Aktuell serverversion',review.evidence.remote.raw]]){
        const detail=document.createElement('details'),summary=document.createElement('summary'),pre=document.createElement('pre');summary.textContent=label;pre.textContent=JSON.stringify(raw,null,2);detail.append(summary,pre);list.append(detail)
      }
    }
    async function finishMissingOriginal(review,g,explicit){
      guard(g);require(stableJson(missingOriginalSource(g))===stableJson(review.source)&&cleanMissingOriginal(review),'missing-original-changed');
      // A delayed response may describe a version already superseded on
      // the server. Re-read before committing the local receipt.
      const current=await readMissingOriginal(g,await confirmActive(g),review.source);
      require(stableJson(current)===stableJson(review)&&cleanMissingOriginal(current),'missing-original-changed');
      const accepted=await store.acceptMissingOriginal(current.local,current.evidence,explicit);guard(g);
      // The server and IndexedDB cannot share a transaction. The receipt
      // is historical; it must never alone open the gate. Check the
      // authoritative version and exact committed local revision again.
      const checked=await readMissingOriginal(g,await confirmActive(g),review.source);
      require(stableJson(checked.evidence)===stableJson(current.evidence)&&cleanMissingOriginal(checked)&&
        ['owner','session','epoch','revision'].every(k=>checked.local[k]===accepted[k]),'missing-original-changed');
      await store.acceptMissingOriginal(checked.local,checked.evidence,false);guard(g);
      require(stableJson(missingOriginalSource(g))===stableJson(review.source),'missing-original-changed');
      return checked.evidence.remote;
    }
    async function confirmMissingOriginal(){
      require(!busy&&missingOriginalReview,'missing-original-state');const {review,g}=missingOriginalReview;busy=true;
      try{
        guard(g);const status=await confirmActive(g),fresh=await readMissingOriginal(g,status,review.source);
        require(stableJson(fresh)===stableJson(review)&&cleanMissingOriginal(fresh),'missing-original-changed');
        await finishMissingOriginal(fresh,g,true);guard(g);
        missingOriginalReview=null;profileRetryBlocked=false;profileVerified=true;await loadProfileModules(g);guard(g);renderProfileAccount();notify();
      }catch(e){if(g===generation){profileRetryBlocked=true;invalidate(e.code);setStatus('Övergången är inte klar. Granskade uppgifter ändrades eller kunde inte verifieras. Befintliga kopior lämnas orörda. Logga in igen.')}}finally{busy=false;scheduleSync()}
    }
    async function prepareProfile(status,g){
      // A confirmed but interrupted local deletion must never be treated as
      // an import. Its complete original remains in the retirement journal.
      if(sourceRead(retirementKey)!==null){
        await readRetirement(g);guard(g);require(status.phase==='active','profile-retirement-pending');
        return rawRow(await bridge(access,'read'));
      }
      const missing=config.missingOriginalRecovery===true?missingOriginalSource(g):null;
      if(missing){
        const review=await readMissingOriginal(g,status,missing);
        require(cleanMissingOriginal(review),'missing-original-diverged');
        if(review.local.missingOriginal)return await finishMissingOriginal(review,g,false);
        showMissingOriginal(review,g);throw fail('missing-original-confirmation');
      }
      const source=await profileSource(g);guard(g);
      if(!source){
        if(status.phase==='legacy'){
          require(!retiredFence()||JSON.parse(sourceRead(PROFILE_FENCE)).owner!==proof.owner,'profile-retirement-pending');
          // Only a genuinely empty account may initialize. The trusted local
          // gateway refuses all existing legacy/transactional rows.
          await bridge(access,'initialize');guard(g);await confirmActive(g);
        }else require(status.phase==='active','profile-source-required');
        return rawRow(await bridge(access,'read'))
      }
      if(source.receipt?.state!=='verified'||source.receipt.digest!==source.digest)profileFence(source,'pending');
      if(status.phase==='legacy'||status.phase==='prepared'){
        const prepared=await bridge(access,'prepare',{exported:source.exported,
          ...(status.phase==='prepared'?{attempt:status.attempt}:{})});guard(g);
        const staged=await store.prepareVerified(prepared.candidate,prepared.attempt);guard(g);
        await sameSource(source,g);
        await bridge(access,'activate',{prepared,readback:staged});guard(g);
        status=await confirmActive(g);
      }
      require(status.phase==='active','phase');
      let remoteResponse=await bridge(access,'read');guard(g);let remote=rawRow(remoteResponse);
      await sameSource(source,g);
      if(source.receipt?.state!=='verified'||source.receipt.digest!==source.digest){
        if(stableJson(remote.raw)!==stableJson(source.exported.raw)){
          // Prior activation or independently disconnected legacy client:
          // the local trusted gateway authenticates the old base, merges or
          // preserves a conflict. Refused imports leave this profile locked.
          const imported=await bridge(access,'profile-import',{exported:source.exported,attempt:status.attempt});guard(g);
          if(imported.status==='conflict'){
            importPause={generation:g,owner:proof.owner};throw fail('profile-import-conflict');
          }
          require(imported.status==='merged','profile-import-conflict');
          remoteResponse=await bridge(access,'read');guard(g);remote=rawRow(remoteResponse);
        }
      }
      await sameSource(source,g);
      // Mark only after an authoritative cloud read and verified local IDB
      // receipt. If either fails the original profile remains recoverable.
      await store.resumeVerified(remote);guard(g);
      const start=await store.syncView();guard(g);
      if(!start.dirty&&start.base.version!==remote.version&&(!remoteResponse.recovery||start.receivedRecovery?.id===remoteResponse.recovery.id)){
        const result=await store.settleSync(start,remote);guard(g);
        require(result.status==='synced','profile-local-conflict');
      }
      await sameSource(source,g);profileFence(source,'verified');
      return remote;
    }
    async function loadProfileModules(g){
      if(!profile||profileModulesReady)return;
      if(!profileLoad){
        profileLoad=(async()=>{
          require(Array.isArray(config.profileModules)&&config.profileModules.every(x=>typeof x==='string'&&/^[a-z0-9-]+\.js(?:\?v=[a-zA-Z0-9-]+)?$/.test(x)),'profile-modules');
          if(document.readyState==='loading')await new Promise(r=>document.addEventListener('DOMContentLoaded',r,{once:true}));
          for(const src of config.profileModules){
            guard(g);
            await new Promise((resolve,reject)=>{const script=document.createElement('script');if(config.profileRelease)script.dataset.releaseFile=src.split('?')[0];script.src=config.profileRelease?window.MalixProfileRelease.url(src):src;script.onload=resolve;script.onerror=()=>reject(fail('profile-module-load'));document.body.appendChild(script)});
          }
          if(config.profileModules.some(x=>x.split('?')[0]==='recipe-catalog.js')){
            await new Promise((resolve,reject)=>{
              const ready=()=>{clearTimeout(timer);resolve()};
              const timer=setTimeout(()=>{document.removeEventListener('malix-profile-recipe-ready',ready);reject(fail('profile-recipe-load'))},20000);
              document.addEventListener('malix-profile-recipe-ready',ready,{once:true});
              document.dispatchEvent(new Event('malix-profile-static-ready'));
            });
          }
          guard(g);profileModulesReady=true;
        })();
      }
      await profileLoad;guard(g);
    }
    function profileStatus(message){
      profileSync=message;
      document.querySelectorAll('#malixCloudPanel [data-cloud-status]').forEach(x=>x.textContent=message);
    }
    function renderProfileAccount(){
      if(!profile||!profileModulesReady)return;
      const p=accountPanel();
      if(!active()||!profileVerified||!store.ready()){archiveView=null;p.replaceChildren();return}
      if(!p.querySelector('[data-cloud-logout]')){
        p.innerHTML='<details><summary>Konto &amp; synkning</summary><p data-profile-plan></p><p data-cloud-status role="status"></p><button type="button" data-cloud-push>Synkronisera</button> <button type="button" data-cloud-logout>Logga ut</button><details><summary>Konflikter och återställningskopior</summary><p>Granska sparade kopior. Aktiva uppgifter ändras först efter en separat bekräftelse.</p><button type="button" data-profile-conflicts>Visa sparade kopior</button><div data-profile-archives></div></details><details><summary>Äldre sparade original</summary><p>Granska originalet från den äldre lagringen på den här enheten. Uppgifterna visas utan att ändras.</p><button type="button" data-profile-originals>Visa äldre original</button><div data-profile-original-preview aria-live="polite"></div><p>Radering av äldre original gäller endast den här enheten. Nuvarande appuppgifter och andra återställningskopior omfattas inte.</p><button type="button" data-profile-delete-original>Kontrollera och radera äldre original</button><p data-profile-retirement-status role="status"></p></details><details><summary>Hantera appuppgifter</summary><p>Radering gäller synkade appuppgifter, inte själva inloggningskontot. Äldre original eller återställningsdata i enheten kräver separat beslut.</p><button type="button" data-cloud-delete>Radera mina appuppgifter</button><p>Permanent kontoradering tar även bort inloggningskontot. Kopior på andra enheter kan finnas kvar.</p><button type="button" data-profile-delete-identity>Radera hela kontot permanent</button></details></details>';
      }
      p.querySelector('[data-profile-plan]').textContent=proof.foodPlan==='plus'?'PLUS – verifierad behörighet':proof.foodPlan==='free'?'FREE – verifierad behörighet':'Behörighet kan inte verifieras';
      p.querySelector('[data-cloud-status]').textContent=profileSync;
    }
    // Review only a retained source whose owner, base and exact digest were
    // verified by the completed profile transition. Do not expose a source
    // from a paused or foreign profile, and never write any storage.
    async function showProfileOriginal(button){
      if(!profile||!profileVerified||!active()||!store.ready()||button.disabled)return;
      const host=button.parentElement?.querySelector('[data-profile-original-preview]');
      if(!host)return;
      const g=generation,owner=proof.owner,session=proof.session;
      const scope=()=>{
        guard(g);require(profileVerified&&store.ready()&&proof.owner===owner&&proof.session===session&&
          host.isConnected&&button.isConnected&&button.parentElement.contains(host),'profile-review-state');
      };
      button.disabled=true;host.textContent='Kontrollerar originalet…';
      try{
        scope();await confirmActive(g);scope();
        const source=await profileSource(g);scope();
        if(!source){host.textContent='Inga äldre original finns på den här enheten.';return}
        require(source.receipt?.owner===owner&&source.receipt.state==='verified'&&
          source.receipt.digest===source.digest,'profile-review-receipt');
        await sameSource(source,g);scope();
        const receipt=JSON.parse(localStorage.getItem(PROFILE_FENCE));
        require(receipt?.owner===owner&&receipt.state==='verified'&&receipt.digest===source.digest,'profile-review-receipt');
        const label=document.createElement('p');label.textContent='Endast granskning – detta är det bevarade originalet, inte dina nuvarande uppgifter.';
        const pre=document.createElement('pre');
        pre.style.cssText='max-height:22rem;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text';
        pre.tabIndex=0;pre.setAttribute('aria-label','Äldre originaluppgifter');
        pre.textContent=JSON.stringify(source.exported.raw,null,2);
        scope();host.replaceChildren(label,pre);
      }catch{
        // A delayed response may not render into a different session.
        try{scope();host.textContent='Originalet kunde inte verifieras. Inga uppgifter har ändrats. Försök igen.'}catch{}
      }finally{
        if(button.isConnected&&g===generation)button.disabled=false;
      }
    }
    // Retirement is deliberately narrower than migration. Uncertain sources,
    // unrelated old archives and any not-yet-settled data remain protected.
    function originalKeys(){return Object.keys(localStorage).filter(k=>isAppKey(k)||k===META||k===OWNER).sort()}
    function originalExtras(){return [JOURNAL,OLDREF,RECOVERY_BACKUP].some(k=>sourceRead(k)!==null)||
      Object.keys(localStorage).some(k=>isLegacyRecoveryKey(k)||(k.startsWith('malix-cloud-meta')&&k!==META))}
    function originalDataPresent(){return originalKeys().length>0||originalExtras()}
    function retiredFence(){
      try{const r=JSON.parse(sourceRead(PROFILE_FENCE));return r?.state==='retired'&&typeof r.owner==='string'&&!!r.owner&&/^[a-f0-9]{64}$/.test(r.digest)&&Object.keys(r).length===3}catch{return false}
    }
    function retirementRemaining(entries){
      require(!originalExtras()&&originalKeys().every(k=>own(entries,k)&&sourceRead(k)===entries[k]),'profile-retirement-changed');
    }
    async function readRetirement(g){
      guard(g);const value=sourceRead(retirementKey);
      let j;try{j=JSON.parse(value)}catch{throw fail('profile-retirement-journal')}
      require(j?.owner===proof.owner&&/^[a-f0-9]{64}$/.test(j.digest)&&isPlainObject(j.entries)&&
        j.entries[OWNER]===proof.owner&&typeof j.entries[META]==='string'&&
        Object.entries(j.entries).every(([k,v])=>(isAppKey(k)||k===META||k===OWNER)&&typeof v==='string'),'profile-retirement-journal');
      const source=await profileSource(g,j.entries);guard(g);
      require(source?.digest===j.digest&&source.receipt?.owner===j.owner&&source.receipt.digest===j.digest&&
        ['verified','retiring','retired'].includes(source.receipt.state)&&sourceRead(retirementKey)===value,'profile-retirement-journal');
      retirementRemaining(j.entries);return {value,j,source};
    }
    async function retirementCheck(g){
      guard(g);require(profileVerified&&store.ready()&&navigator.onLine&&!originalExtras(),'profile-retirement-state');
      const saved=sourceRead(retirementKey)!==null?await readRetirement(g):null;
      const source=saved?saved.source:await profileSource(g);guard(g);
      if(!source)return null;
      require(saved||source.receipt?.state==='verified'&&source.receipt.owner===proof.owner&&source.receipt.digest===source.digest,'profile-retirement-receipt');
      const entries=saved?saved.j.entries:Object.fromEntries(originalKeys().map(k=>[k,sourceRead(k)]));
      require(entries[OWNER]===proof.owner&&typeof entries[META]==='string'&&
        stableJson(Object.fromEntries(Object.entries(entries).filter(([k])=>isAppKey(k))))===stableJson(source.exported.raw),'profile-retirement-changed');
      const checked=await profileSource(g,entries);guard(g);
      require(checked.digest===source.digest,'profile-retirement-changed');
      const start=await store.syncView();guard(g);
      const conflicts=await store.listConflicts();guard(g);
      const imports=await bridge(access,'import-conflicts');guard(g);
      const recovery=await bridge(access,'latest-recovery-preparation');guard(g);
      const response=await bridge(access,'read');guard(g);const remote=rawRow(response);
      const status=await confirmActive(g);guard(g);
      const last=await store.syncView();guard(g);
      require(Array.isArray(conflicts)&&!conflicts.length&&Array.isArray(imports.entries)&&!imports.entries.length&&
        recovery.receipt===null&&recovery.current===false&&recovery.version===remote.version&&
        !response.recovery&&!status.recovery_result_id&&!start.dirty&&start.base.version===remote.version&&
        status.new_version===remote.version&&stableJson(start)===stableJson(last)&&
        stableJson(start.raw)===stableJson(remote.raw)&&stableJson(start.base.raw)===stableJson(remote.raw)&&
        stableJson(source.exported.raw)===stableJson(remote.raw),'profile-retirement-unsettled');
      const fence=sourceRead(PROFILE_FENCE);
      require(fence!==null&&stableJson(JSON.parse(fence))===stableJson(source.receipt),'profile-retirement-changed');
      retirementRemaining(entries);
      if(!saved)require(originalKeys().length===Object.keys(entries).length&&sourceRead(retirementKey)===null,'profile-retirement-changed');
      return {source,entries,saved,fence,remaining:originalKeys(),token:last.token};
    }
    async function deleteProfileOriginal(button){
      if(!profile||!profileVerified||!active()||!store.ready()||busy||button.disabled)return;
      const host=button.parentElement.querySelector('[data-profile-retirement-status]');
      const g=generation,owner=proof.owner,session=proof.session;
      const scope=()=>{guard(g);require(profileVerified&&store.ready()&&proof.owner===owner&&proof.session===session&&host?.isConnected,'profile-retirement-state')};
      button.disabled=true;busy=true;host.textContent='Kontrollerar originalet och synkningen…';
      try{
        require(navigator.locks?.request,'profile-retirement-lock');
        await navigator.locks.request('malix-original-retirement',{ifAvailable:true},async lock=>{
          scope();require(lock,'profile-retirement-lock');
          const before=await retirementCheck(g);scope();
          if(!before){host.textContent='Inga äldre original finns på den här enheten.';return}
          const keys=Object.keys(before.entries).filter(isAppKey).sort();
          if(!window.confirm('Radera det verifierade äldre originalet på den här enheten?\n\nOmfattar '+keys.length+' äldre datagrupper samt deras äldre konto- och synkmetadata:\n'+keys.join('\n')+'\n\nEfter genomförd radering går originalet inte att återställa från den här enheten. Nuvarande appuppgifter, serveruppgifter och andra återställningskopior raderas inte.')){host.textContent='Raderingen avbröts. Inga ytterligare uppgifter raderades.';return}
          const fresh=await retirementCheck(g);scope();
          require(fresh&&fresh.fence===before.fence&&stableJson(fresh.entries)===stableJson(before.entries)&&
            fresh.saved?.value===before.saved?.value&&stableJson(fresh.remaining)===stableJson(before.remaining)&&stableJson(fresh.token)===stableJson(before.token)&&
            stableJson(store.version())===stableJson(fresh.token),'profile-retirement-changed');
          // Durable exact before-image before the first removal. No old
          // import path may consume a partial original; no automatic retry.
          const journal=fresh.saved?.value||JSON.stringify({owner,digest:fresh.source.digest,entries:fresh.entries});
          scope();retirementRemaining(fresh.entries);require(stableJson(originalKeys())===stableJson(fresh.remaining),'profile-retirement-changed');
          require(sourceRead(PROFILE_FENCE)===fresh.fence&&sourceRead(retirementKey)===(fresh.saved?.value||null),'profile-retirement-changed');
          if(!fresh.saved)sourceSet.call(localStorage,retirementKey,journal);
          require(sourceRead(retirementKey)===journal,'profile-retirement-journal');
          profileFence(fresh.source,'retiring');
          const retiring=sourceRead(PROFILE_FENCE);
          for(const [k,v] of Object.entries(fresh.entries)){
            scope();require(sourceRead(retirementKey)===journal&&sourceRead(PROFILE_FENCE)===retiring,'profile-retirement-changed');
            const current=sourceRead(k);require(current===null||current===v,'profile-retirement-changed');
            if(current!==null)sourceRemove.call(localStorage,k);
            require(sourceRead(k)===null,'profile-retirement-removal');
          }
          scope();require(!originalDataPresent()&&sourceRead(retirementKey)===journal&&sourceRead(PROFILE_FENCE)===retiring,'profile-retirement-changed');
          // Keep the fence even when there is no original left. The journal
          // is removed last, so a failed multi-key operation retains its copy.
          profileFence(fresh.source,'retired');
          require(retiredFence()&&!originalDataPresent()&&sourceRead(retirementKey)===journal,'profile-retirement-changed');
          sourceRemove.call(localStorage,retirementKey);
          require(sourceRead(retirementKey)===null&&retiredFence()&&!originalDataPresent(),'profile-retirement-removal');
          button.parentElement.querySelector('[data-profile-original-preview]').replaceChildren();
          host.textContent='Äldre original på den här enheten är raderade. Nuvarande appuppgifter har inte ändrats.';
        });
      }catch{try{scope();host.textContent=sourceRead(retirementKey)!==null?'Raderingen kunde inte slutföras. En skyddad originalkopia finns kvar. Bekräfta på nytt först när uppgifterna kan verifieras.':'Raderingen kunde inte bekräftas. Kontrollera synkning, konflikter och originalet innan du försöker igen.'}catch{}}
      finally{busy=false;if(button.isConnected&&g===generation)button.disabled=false;scheduleSync()}
    }
    // Render raw user text only as textContent. A selection creates a durable
    // separate copy under the same verified owner and revision; no apply action.
    // Preview only: read the saved copies for the current verified session.
    // No active data, revision, archive, or original is written by selection.
    async function savedRecoveryCopies(g,paused){
      guard(g);
      const owner=proof.owner,session=proof.session;
      const checkScope=()=>{
        guard(g);require(proof.owner===owner&&proof.session===session,'account-or-session');
        require(paused?importPause?.owner===owner&&importPause.generation===g:profileVerified&&store.ready(),'recovery-state');
      };
      checkScope();
      const local=paused?[]:await store.recoveryCopies();checkScope();
      const remote=await bridge(access,'list-import-copies');checkScope();
      require(Array.isArray(local)&&Array.isArray(remote.copies)&&[...local,...remote.copies].every(x=>x.owner===owner),'foreign-archive');
      return [...local.map(x=>({...x,selectionKey:'local:'+x.id,label:'Lokal kopia – '+x.createdAt.slice(0,10)})),
        ...remote.copies.map(x=>({...x,selectionKey:'import:'+x.attempt+':'+x.digest+':'+x.choice,label:'Importerad kopia – '+({'local':'Äldre enhet','remote':'Molnets version','base':'Tidigare gemensam version'}[x.choice])}))];
    }
    function renderSavedRecoveryCopies(host,copies,g,paused){
      host.replaceChildren();
      const elem=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};
      const button=(text,key)=>{const b=elem('button',text);b.type='button';b.dataset[key]='';return b};
      host.append(elem('h3','Tidigare sparade återställningskopior'));
      host.append(elem('p','Välj en kopia för att granska innehållet. Valet i sig ändrar ingenting.'));
      const selected=elem('div','');selected.dataset.recoverySelection='';selected.setAttribute('role','status');
      const status=elem('div','');status.dataset.recoveryPreparationStatus='';status.setAttribute('role','status');
      const controls=elem('div','');controls.dataset.recoveryPreparationControls='';
      const refresh=button('Kontrollera serverstatus','recoveryPreparationRefresh');
      const owner=proof.owner,session=proof.session;
      let request=0,working=false,selection=null,verified=null;
      function scope(){
        guard(g);require(host.isConnected&&proof.owner===owner&&proof.session===session,'account-or-session');
        require(paused?importPause?.owner===owner&&importPause.generation===g:profileVerified&&store.ready(),'recovery-state');
      }
      function check(n){scope();require(n===request&&navigator.onLine,'recovery-state')}
      function disable(message){verified=null;controls.replaceChildren();status.textContent=message}
      function label(choice){return ({local:'Äldre enhet',remote:'Molnets version',base:'Tidigare gemensam version'})[choice]||'Importerad kopia'}
      async function digestRaw(raw){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stableJson(raw)))),b=>b.toString(16).padStart(2,'0')).join('')}
      async function fresh(n){
        check(n);
        // Never render a mutation response or a cached receipt. Read the
        // server-owned leaf again, even if a previous status reply was delayed.
        await bridge(access,'latest-recovery-preparation');check(n);
        const result=await bridge(access,'latest-recovery-preparation');check(n);
        require(typeof result.version==='string'&&typeof result.current==='boolean'&&
          (result.receipt===null||result.receipt?.user_id===owner),'invalid-preparation');
        return result;
      }
      async function display(result,n){
        verified=result;controls.replaceChildren();status.replaceChildren();
        const r=result.receipt;
        if(r?.status==='applied'){
          const evidence=await bridge(access,'read-recovery-reception');check(n);
          require(evidence.result?.user_id===owner&&evidence.result.preparation_id===r.id&&evidence.preparation?.id===r.id&&stableJson(evidence.result.raw)===stableJson(r.raw),'invalid-recovery-result');
          status.append(elem('p','Serveråterställningen är verifierad.'),elem('p','Resultatkvitto: '+evidence.result.id));
          if(paused){status.append(elem('p','Lokal mottagning är inte verifierad här. Originalen finns kvar. Öppna en verifierad, migrerad enhet för att slutföra.'));return}
          const local=await store.syncView();check(n);
          if(local.receivedRecovery?.id===evidence.result.id&&local.receivedRecovery.preparationId===r.id&&local.receivedRecovery.version===evidence.result.applied_version){
            status.append(elem('p',local.receivedRecovery.receptionVersion
              ?'Mottagningen av nyare serveruppgifter är genomförd på denna enhet. Det historiska återställningsresultatet har inte tillämpats lokalt. Tidigare lokala uppgifter finns kvar i en separat kopia.'
              :'Återställningen är genomförd på denna enhet. Serverns resultat och den lokala mottagningen är verifierade. Tidigare uppgifter finns kvar i en separat kopia.'));
            if(local.receivedRecovery.receptionVersion)status.append(elem('p','Mottagen serverversion: '+local.receivedRecovery.receptionVersion));
            if(evidence.version!==evidence.result.applied_version)status.append(elem('p','Nyare serveruppgifter finns. Resultatkvittot gäller den tidigare återställningen.'));
            if(selection?.selectionKey.startsWith('import:')&&selection.version===result.version){
              const prepare=button('Förbered en ny återställning','recoveryPrepare');prepare.onclick=()=>mutate('prepare',result);controls.append(prepare);
            }
          }else{
            status.append(elem('p','Återställningen är ofullständig på denna enhet. Lokala uppgifter har bevarats.'));
            if(evidence.version===evidence.result.applied_version&&(local.receivedRecovery?.id??null)===r.prior_result_id){
              const resume=button('Slutför lokal mottagning','recoveryReceive');resume.onclick=()=>receive(result);controls.append(resume);
            }else{
              status.append(elem('p',evidence.version!==evidence.result.applied_version?'Serverversionen har ändrats. Ingen äldre kopia tillämpas.':'Föregående återställning är inte verifierad på denna enhet. Ingen kopia tillämpas.'));
              if(evidence.version!==evidence.result.applied_version&&(local.receivedRecovery?.id??null)===r.prior_result_id){
                const review=button('Granska nyare serveruppgifter','recoveryAdvancedReview');review.onclick=()=>reviewAdvanced(result);controls.append(review);
              }
            }
          }
          return;
        }
        status.append(elem('p',!r?'Ingen förberedelse finns på servern.':r.status==='cancelled'?'Avbruten förberedelse – '+label(r.choice):result.current?'Förberedd (senast verifierad på servern) – '+label(r.choice):'Inaktuell förberedelse – '+label(r.choice)+'. Serverversionen har ändrats.'));
        if(r)status.append(elem('p','Kvitto: '+r.id),elem('p','Serverversion vid förberedelse: '+r.server_version));
        status.append(elem('p',r?.prior_result_id?'Ingen ny återställning har skett. Föregående resultatkvitto: '+r.prior_result_id:'Ingen faktisk återställning har skett.'));
        if(r?.status==='prepared'){
          const cancel=button('Avbryt förberedelsen','recoveryCancel');cancel.onclick=()=>mutate('cancel',result);controls.append(cancel);
          if(!paused&&result.current){
            const review=button('Granska återställning','recoveryReview');review.onclick=()=>reviewApply(result);controls.append(review);
          }else if(paused&&result.current)status.append(elem('p','Aktiv återställning kräver en verifierad, migrerad enhet.'));
        }else if(selection?.selectionKey.startsWith('import:')&&selection.version===result.version){
          if(r?.prior_result_id){
            if(paused)return;
            const local=await store.syncView();check(n);
            if(local.receivedRecovery?.id!==r.prior_result_id)return;
          }
          const prepare=button(r?'Förbered den nya kopian':'Förbered vald kopia','recoveryPrepare');prepare.onclick=()=>mutate('prepare',result);controls.append(prepare);
        }else if(selection?.selectionKey.startsWith('import:'))status.append(elem('p','Välj kopian på nytt innan du förbereder den.'));
      }
      async function update(){
        if(working)return;
        const n=++request;disable('Kontrollerar serverstatus…');
        try{const head=await fresh(n);check(n);await display(head,n)}
        catch{if(n===request&&g===generation&&host.isConnected)disable('Serverstatus kan inte verifieras. Inga uppgifter återställs. Kontrollera serverstatus igen.')}
      }
      async function mutate(kind,shown){
        if(working||verified!==shown)return;
        const n=++request;working=true;disable('Kontrollerar behörighet och serverstatus…');refresh.disabled=true;
        try{
          const now=await fresh(n);check(n);
          require(stableJson(now)===stableJson(shown),'stale');
          if(kind==='cancel'){
            require(now.receipt?.status==='prepared','stale');
            await bridge(access,'cancel-recovery-preparation',{id:now.receipt.id});
          }else{
            const chosen=selection;
            require(chosen?.selectionKey.startsWith('import:')&&chosen.version===now.version&&(!now.receipt||['cancelled','applied'].includes(now.receipt.status)),'stale');
            const current=await savedRecoveryCopies(g,paused);check(n);
            const match=current.find(x=>x.selectionKey===chosen.selectionKey&&x.owner===owner);
            require(match&&stableJson(match.raw)===stableJson(chosen.raw),'stale');
            const copyHash=await digestRaw(match.raw);check(n);
            const args={selection:{attempt:match.attempt,digest:match.digest,choice:match.choice,copyHash,expected:now.version}};
            if(now.receipt)args.id=now.receipt.id;
            let action=now.receipt?'renew-recovery':'prepare-recovery';
            if(now.receipt?.status==='applied'||now.receipt?.prior_result_id){
              require(!paused,'recovery-generation');
              const local=await store.syncView();check(n);
              const remote=await bridge(access,'read');check(n);
              require(remote.version===now.version&&local.receivedRecovery?.id===remote.recovery?.id&&!!remote.recovery?.id,'recovery-generation');
              if(now.receipt.status==='applied'){
                require(local.receivedRecovery.preparationId===now.receipt.id,'recovery-generation');action='start-next-recovery';
              }else require(local.receivedRecovery.id===now.receipt.prior_result_id,'recovery-generation');
              args.receivedRecovery=local.receivedRecovery.id;
            }
            await bridge(access,action,args);
          }
          check(n);selection=null;selected.replaceChildren();
          const head=await fresh(n);check(n);await display(head,n);
        }catch{
          if(n===request&&g===generation&&host.isConnected){selection=null;selected.replaceChildren();disable('Åtgärden kunde inte verifieras. Kontrollera serverstatus igen. Ingen ny återställning har startats av denna åtgärd.')}
        }finally{working=false;if(host.isConnected)refresh.disabled=false}
      }
      // Explicit review and confirmation are separate. No write can be
      // triggered by selection, panel refresh, reload or a lost apply reply.
      async function reviewApply(shown){
        if(working||verified!==shown||paused)return;
        const n=++request;working=true;disable('Kontrollerar vad som kommer att ersättas…');refresh.disabled=true;
        try{
          const now=await fresh(n);check(n);require(now.current&&now.receipt?.status==='prepared'&&stableJson(now)===stableJson(shown),'stale');
          const remote=await bridge(access,'read');check(n);
          require(remote.version===now.version&&remote.version===now.receipt.server_version,'stale');
          const local=await store.syncView();check(n);
          require((local.receivedRecovery?.id??null)===now.receipt.prior_result_id&&(remote.recovery?.id??null)===now.receipt.prior_result_id,'recovery-generation');
          status.replaceChildren(elem('p','Vald serverkopia – '+label(now.receipt.choice)),elem('pre',JSON.stringify(now.receipt.raw,null,2)),elem('p','Aktiva serveruppgifter som ersätts:'),elem('pre',JSON.stringify(remote.state,null,2)),elem('p','Aktiva lokala uppgifter som ersätts vid mottagning:'),elem('pre',JSON.stringify(local.raw,null,2)),elem('p','Både den tidigare serverversionen och de lokala uppgifterna bevaras separat. Ingen sammanfogning sker. Bekräfta endast om du vill ersätta de aktiva uppgifterna med den valda kopian.'));
          const apply=button('Bekräfta och återställ','recoveryApply');apply.onclick=()=>applyReviewed(now,local,n);controls.append(apply);
          const back=button('Avstå','recoveryReviewBack');back.onclick=update;controls.append(back);
        }catch{if(n===request&&g===generation&&host.isConnected)disable('Förhandsvisningen kunde inte verifieras. Kontrollera serverstatus igen.')}
        finally{working=false;if(host.isConnected)refresh.disabled=false}
      }
      async function applyReviewed(shown,local,reviewRequest){
        if(working||paused||reviewRequest!==request)return;
        const n=++request;working=true;disable('Kontrollerar bekräftelsen…');refresh.disabled=true;
        let locked=false,applyAttempted=false;
        try{
          const now=await fresh(n);check(n);require(now.current&&now.receipt?.status==='prepared'&&stableJson(now)===stableJson(shown),'stale');
          require(!busy,'recovery-state');busy=true;locked=true;
          const before=await store.syncView();check(n);require(stableJson(before)===stableJson(local),'stale');
          const r=now.receipt,intent={id:r.id,copyHash:r.copy_hash,expected:r.server_version,confirm:true};
          const confirmation=await bridge(access,'confirm-recovery-apply',intent);check(n);
          require(confirmation.confirmation?.user_id===owner&&confirmation.confirmation.session_id===session&&confirmation.confirmation.preparation_id===r.id,'invalid-confirmation');
          const head=await fresh(n);check(n);require(stableJson(head)===stableJson(now),'stale');
          const reviewedAgain=await store.syncView();check(n);require(stableJson(reviewedAgain)===stableJson(local),'stale');
          applyAttempted=true;
          await bridge(access,'apply-recovery',{...intent,confirmationId:confirmation.confirmation.id});check(n);
          busy=false;locked=false;
          const applied=await fresh(n);check(n);require(applied.receipt?.id===r.id&&applied.receipt.status==='applied','invalid-recovery-result');
          // A local write after server application must not be silently
          // replaced. A later explicitly chosen reception may preserve it.
          const currentLocal=await store.syncView();check(n);
          if(stableJson(currentLocal)!==stableJson(local)){await display(applied,n);return}
          await receiveRecoveryResult(local,r.id);check(n);
          await display(await fresh(n),n);
        }catch(e){
          if(n===request&&g===generation&&host.isConnected)disable(applyAttempted?'Återställningen är ofullständig eller resultatet kunde inte verifieras. Lokala uppgifter har bevarats. Kontrollera serverstatus igen.':'Åtgärden kunde inte verifieras. Ingen återställning startades. Kontrollera serverstatus igen.');
        }finally{if(locked)busy=false;working=false;if(host.isConnected)refresh.disabled=false}
      }
      // A newer server revision is not the historical recovery result.
      // Review both exact snapshots, then confirm a local-only reception.
      async function reviewAdvanced(shown){
        if(working||verified!==shown||paused)return;
        const n=++request;working=true;disable('Kontrollerar nyare serveruppgifter…');refresh.disabled=true;
        try{
          const now=await fresh(n);check(n);
          require(now.receipt?.status==='applied'&&stableJson(now)===stableJson(shown),'stale');
          const local=await store.syncView();check(n);
          const evidence=await verifiedReception(g,now.receipt.id,true);check(n);
          require(evidence.version===now.version&&evidence.version!==evidence.result.applied_version&&
            local.receivedRecovery?.id!==evidence.result.id&&(local.receivedRecovery?.id??null)===evidence.preparation.prior_result_id,'recovery-generation');
          const current=await bridge(access,'read');check(n);
          require(current.recovery?.id===evidence.result.id&&current.recovery.version===evidence.result.applied_version&&current.version===evidence.version&&stableJson(current.state)===stableJson(evidence.state),'stale');
          require(stableJson(await store.syncView())===stableJson(local),'stale');check(n);
          status.replaceChildren(elem('p','Serveråterställningen är verifierad. Resultatkvitto: '+evidence.result.id),
            elem('p','Historiskt återställningsresultat – tillämpas inte:'),elem('pre',JSON.stringify(evidence.result.raw,null,2)),
            elem('p','Nyare serveruppgifter som tas emot lokalt:'),elem('pre',JSON.stringify(evidence.state,null,2)),
            elem('p','Lokala uppgifter som bevaras i en separat kopia:'),elem('pre',JSON.stringify(local.raw,null,2)),
            elem('p','Ingen serveruppgift ändras. Ingen sammanfogning sker. Bekräfta endast om du vill använda den granskade serverversionen lokalt och behålla nuvarande lokala uppgifter separat.'));
          const confirm=button('Bekräfta och ta emot nyare serveruppgifter','recoveryAdvancedConfirm');confirm.onclick=()=>confirmAdvanced(now,local,evidence,n);controls.append(confirm);
          const back=button('Avstå','recoveryAdvancedBack');back.onclick=update;controls.append(back);
        }catch{if(n===request&&g===generation&&host.isConnected)disable('Förhandsvisningen kunde inte verifieras. Inga uppgifter ändrades. Kontrollera serverstatus igen.')}
        finally{working=false;if(host.isConnected)refresh.disabled=false}
      }
      async function confirmAdvanced(shown,local,evidence,reviewRequest){
        if(working||paused||reviewRequest!==request)return;
        const n=++request;working=true;disable('Kontrollerar den bekräftade serverversionen…');refresh.disabled=true;
        try{
          const now=await fresh(n);check(n);require(now.receipt?.status==='applied'&&stableJson(now)===stableJson(shown),'stale');
          await receiveRecoveryInternal(local,now.receipt.id,evidence,()=>check(n));check(n);
          await display(await fresh(n),n);
        }catch{if(n===request&&g===generation&&host.isConnected)disable('Mottagningen kunde inte verifieras. Lokala uppgifter har bevarats. Kontrollera serverstatus och granska på nytt.')}
        finally{working=false;if(host.isConnected)refresh.disabled=false}
      }
      async function receive(shown){
        if(working||verified!==shown||paused)return;
        const n=++request;working=true;disable('Kontrollerar serverresultat och lokal mottagning…');refresh.disabled=true;
        try{
          const now=await fresh(n);check(n);require(now.receipt?.id===shown.receipt?.id&&now.receipt.status==='applied','stale');
          await receiveRecoveryResult(null,now.receipt.id);check(n);await display(await fresh(n),n);
        }catch{if(n===request&&g===generation&&host.isConnected)disable('Återställningen är ofullständig. Lokala uppgifter har bevarats. Kontrollera serverstatus igen.')}
        finally{working=false;if(host.isConnected)refresh.disabled=false}
      }
      if(!copies.length)host.append(elem('p','Inga sparade återställningskopior för det här kontot.'));
      for(const copy of copies){
        const choose=button(copy.label+' – välj','recoverySelect');
        choose.addEventListener('click',async()=>{
          if(working)return;
          const n=++request;selection=null;selected.replaceChildren();disable('Kontrollerar vald kopia…');
          try{
            const current=await savedRecoveryCopies(g,paused);check(n);
            const match=current.find(x=>x.selectionKey===copy.selectionKey&&x.owner===owner);
            require(match&&stableJson(match.raw)===stableJson(copy.raw),'stale');
            const head=await fresh(n);check(n);selection={...match,version:head.version};
            selected.append(elem('p','Vald kopia (endast förhandsvisning). Aktiva uppgifter är oförändrade.'),elem('pre',JSON.stringify(match.raw,null,2)));
            if(!match.selectionKey.startsWith('import:'))selected.append(elem('p','Endast lokal kopia – kan inte förberedas på servern.'));
            await display(head,n);
          }catch{if(n===request&&g===generation&&host.isConnected){selection=null;selected.textContent='Kopian kunde inte verifieras. Läs in listan igen. Inga uppgifter ändrades.';disable('Serverstatus behöver kontrolleras igen.')}}
        });
        host.append(choose);
      }
      host.append(selected,status,controls,refresh);
      refresh.onclick=update;
      recoveryPanelRefresh=(offline=false)=>{
        if(!host.isConnected||g!==generation)return;
        if(offline){++request;disable('Offline – serverstatus kan inte verifieras.');return}
        if(!working)update();
      };
      update();
    }
    async function showProfileArchives(){
      require(profile&&profileVerified&&active()&&store.ready(),'recovery-state');
      const host=document.querySelector('#malixCloudPanel [data-profile-archives]');require(host,'recovery-state');
      archiveView=null;host.replaceChildren();
      const g=generation, before=await store.syncView();guard(g);
      const entries=await store.listConflicts();guard(g);
      const copies=await savedRecoveryCopies(g,false);guard(g);
      const after=await store.syncView();guard(g);
      require(stableJson(before.token)===stableJson(after.token),'stale');
      require(host.isConnected,'recovery-state');host.replaceChildren();
      archiveView={generation:g,version:after.token,ids:new Set(entries.map(x=>x.id))};
      const elem=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node};
      const variants=[['local','På den här enheten'],['remote','I molnet'],['base','Tidigare gemensam version']];
      if(!entries.length&&!copies.length)host.append(elem('p','Inga sparade konflikt- eller återställningskopior.'));
      for(const entry of entries){
        const group=elem('details','');group.append(elem('summary','Konflikt – '+entry.createdAt.slice(0,10)));
        for(const [choice,label] of variants){
          const detail=elem('details','');detail.append(elem('summary',label),elem('pre',JSON.stringify(entry[choice],null,2)));
          const button=elem('button','Spara som separat återställningskopia');button.type='button';button.dataset.profileRestore=entry.id;button.dataset.profileChoice=choice;detail.append(button);group.append(detail)
        }
        host.append(group)
      }
      const saved=elem('section','');saved.dataset.savedRecoveryCopies='';host.append(saved);renderSavedRecoveryCopies(saved,copies,g,false);
    }
    async function chooseProfileCopy(button){
      const selection=archiveView;
      require(selection&&selection.generation===generation&&selection.ids.has(button.dataset.profileRestore),'stale');
      await restoreConflictCopy(button.dataset.profileRestore,button.dataset.profileChoice,selection.version);
      guard(selection.generation);await showProfileArchives();guard(selection.generation);
      profileStatus('Återställningskopia sparad. Aktiva uppgifter och båda konfliktversionerna finns kvar.');
    }
    async function showImportPause(g){
      guard(g);require(importPause?.generation===g&&importPause.owner===proof.owner,'account-or-session');
      const result=await bridge(access,'import-conflicts');guard(g);
      const host=gate();setGateOpen(true);
      host.innerHTML='<div style="max-width:640px;margin:auto;background:white;padding:24px"><h2>Övergången är pausad</h2><p>Två versioner skiljer sig åt. Ingen har skrivits över. Välj en separat kopia; appen förblir pausad.</p><div data-import-entries></div><section data-saved-recovery-copies></section><button type="button" data-import-exit>Logga ut utan att ändra uppgifter</button><p data-gate-status role="status"></p></div>';
      const list=host.querySelector('[data-import-entries]');
      const elem=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};
      for(const entry of result.entries){
        const group=elem('details','');group.append(elem('summary','Sparad importkonflikt'));
        for(const [choice,label] of [['local','Äldre enhet'],['remote','Molnets version'],['base','Tidigare gemensam version']]){
          const detail=elem('details','');detail.append(elem('summary',label),elem('pre',JSON.stringify(entry[choice],null,2)));
          const btn=elem('button','Spara separat återställningskopia');btn.type='button';btn.dataset.importCopy=choice;btn.dataset.attempt=entry.attempt;btn.dataset.digest=entry.digest;detail.append(btn);group.append(detail)
        }
        list.append(group)
      }
      if(!result.entries.length)list.append(elem('p','Ingen verifierad kopia kunde hittas. Originalen bevaras.'));
      await refreshImportSavedCopies(g);
    }
    async function refreshImportSavedCopies(g){
      const host=gate().querySelector('[data-saved-recovery-copies]');require(host,'recovery-state');host.replaceChildren();
      try{const copies=await savedRecoveryCopies(g,true);guard(g);require(host.isConnected,'recovery-state');renderSavedRecoveryCopies(host,copies,g,true)}
      catch{if(g===generation&&host.isConnected){host.textContent='Sparade kopior kunde inte verifieras. Originalen finns kvar.';const retry=document.createElement('button');retry.type='button';retry.textContent='Försök läsa kopior igen';retry.onclick=()=>refreshImportSavedCopies(g);host.append(retry)}}
    }
    function showIdentityPending(){
      const host=gate();setGateOpen(true);
      host.innerHTML='<div style="max-width:520px;margin:auto;background:white;padding:24px"><h2>Kontoradering pågår</h2><p>Appuppgifterna är raderade på servern och den här verifierade lagringen. Otillgängliga enheter kan fortfarande ha kopior. Bekräfta för att radera inloggningskontot permanent.</p><button type="button" data-profile-finish-identity>Bekräfta permanent radering</button><p data-gate-status role="status"></p></div>';
    }
    async function finishIdentity(g){
      guard(g);require(pendingIdentity()&&!retainedProfileData(),'profile-original-retained');
      const receipt=await bridge(access,'delete-identity');guard(g);require(receipt.phase==='identity-deleted','identity-receipt');
      sessionStorage.removeItem(deleteMarker);
      await sdk.auth.signOut({scope:'local'});invalidate();showGate();setStatus('Inloggningskontot och verifierade appuppgifter är raderade. Otillgängliga kopior omfattas inte.');
    }
    async function beginIdentityDeletion(){
      require(profile&&profileVerified&&active()&&store.ready()&&!busy&&!retainedProfileData(),'profile-original-retained');
      const g=generation;busy=true;
      try{
        sessionStorage.setItem(deleteMarker,proof.owner);
        await store.beginLifecycle('erase');guard(g);notify();await finishErase(g);
      }finally{busy=false}
    }
    function retainedProfileData(){
      // Retain original, journals, unowned reflections and old recovery
      // archives. No destructive operation is licensed by a migration marker.
      return originalDataPresent()||sourceRead(retirementKey)!==null||(sourceRead(PROFILE_FENCE)!==null&&!retiredFence())
    }
    function showCodeChallenge(kind,email){
      challenge={kind,email};const g=gate();setGateOpen(true);
      g.innerHTML='<div style="max-width:520px;margin:6vh auto;background:#fff;padding:24px;border-radius:18px"><h2></h2><p>Om adressen kan användas skickas en engångskod. Kontrollera e-post och skräppost.</p><label>Engångskod<input data-profile-code inputmode="numeric" autocomplete="one-time-code"></label><div data-profile-password-fields></div><button type="button" data-profile-verify>Bekräfta</button> <button type="button" data-reset-back>Tillbaka</button><p data-gate-status role="status"></p></div>';
      g.querySelector('h2').textContent=kind==='signup'?'Bekräfta e-postadress':'Välj nytt lösenord';
      if(kind==='recovery')g.querySelector('[data-profile-password-fields]').innerHTML='<label>Nytt lösenord<input type="password" data-profile-new autocomplete="new-password" minlength="8"></label><label>Upprepa lösenord<input type="password" data-profile-again autocomplete="new-password" minlength="8"></label>';
    }
    function ephemeralAuth(){
      // Recovery and unconfirmed signup never populate the app session.
      return window.supabase.createClient(config.url,config.anonKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'malix-isolated-email-challenge'}}).auth
    }
    async function startEmailChallenge(kind,email,password){
      require(profile&&!busy&&!proof&&email,'challenge-state');
      busy=true;profileRetryBlocked=true;const g=++generation;
      try{
        const auth=ephemeralAuth();
        const result=kind==='signup'?await auth.signUp({email,password}):await auth.resetPasswordForEmail(email);
        require(g===generation,'account-or-session');
        // If a server is misconfigured to issue unconfirmed sessions,
        // refuse to use that session for account registration.
        if(kind==='signup'&&result.data?.session){await auth.signOut({scope:'local'});require(g===generation,'account-or-session');throw fail('confirmation-required')}
        // Identical user-facing response for existing/unknown addresses.
        showCodeChallenge(kind,email)
      }finally{busy=false}
    }
    async function finishEmailChallenge(code,password){
      require(profile&&!busy&&!proof&&challenge&&/^\d{6,10}$/.test(code),'challenge-state');
      const pending=challenge;busy=true;const g=++generation;
      try{
        if(pending.kind==='signup'){
          const r=await sdk.auth.verifyOtp({email:pending.email,token:code,type:'signup'});
          require(g===generation&&!r.error&&r.data.session,'confirmation');
          challenge=null;profileRetryBlocked=false;return await openVerified(r.data.session,g)
        }
        const auth=ephemeralAuth();
        const r=await auth.verifyOtp({email:pending.email,token:code,type:'recovery'});
        require(g===generation&&!r.error&&r.data.session,'recovery');
        try{
          const checked=await auth.getUser();require(g===generation&&!checked.error&&checked.data.user?.id===r.data.user?.id&&checked.data.user?.email_confirmed_at,'recovery');
          const updated=await auth.updateUser({password});require(g===generation&&!updated.error&&updated.data.user?.id===checked.data.user.id,'recovery');
        }finally{const signedOut=await auth.signOut({scope:'local'});require(!signedOut.error,'recovery-logout')}
        require(g===generation,'account-or-session');challenge=null;showGate();setStatus('Lösenordet är ändrat. Logga in med det nya lösenordet.');
      }catch(e){if(proof&&g===generation)invalidate('challenge');throw e}
      finally{busy=false}
    }
    async function openVerified(session,g){
      const status=await verify(session,g);guard(g);
      if(status.phase==='deleted'){await store.clearDeleted({phase:'deleted',owner:proof.owner});guard(g);
        if(pendingIdentity()&&!retainedProfileData()){profileRetryBlocked=true;showIdentityPending();return 'delete-pending'}
        invalidate();throw fail('deleted')}
      if(status.phase==='active'||status.phase==='prepared'){
        const intent=await store.lifecycleView();guard(g);
        if(intent?.kind==='erase'){await finishErase(g);return 'deleted'}
        if(intent?.kind==='logout'){await finishLogout(g);return 'signed-out'}
      }
      if(profile){
        let remote;
        try{remote=await prepareProfile(status,g)}catch(e){if(e.code==='profile-import-conflict'){profileRetryBlocked=true;await showImportPause(g);return 'import-paused'}if(e.code==='missing-original-confirmation'){profileRetryBlocked=true;return 'missing-original-paused'}throw e}
        guard(g);
        if(!store.ready())await store.resumeVerified(remote);guard(g);
        profileVerified=true;
        await loadProfileModules(g);guard(g);renderProfileAccount();notify();scheduleSync();return 'active'
      }
      if(status.phase==='active'){
        const row=await bridge(access,'read');guard(g);await store.resumeVerified(rawRow(row));guard(g);notify();scheduleSync();return 'active'
      }
      notify();return status.phase
    }
    // Supabase auth callbacks must not await SDK calls while its lock is held.
    sdk.auth.onAuthStateChange((ev,session)=>{
      if(ev==='SIGNED_OUT'){invalidate('signed-out');return}
      if(proof&&session){try{const c=claims(session);if(c.sub!==proof.owner||c.session_id!==proof.session)invalidate()}catch{invalidate()}}
      if(automatic&&ev==='TOKEN_REFRESHED'&&session)setTimeout(()=>acceptRefresh(session).catch(()=>{}),0);
    });
    async function transactionSignIn(email,password){
      require(!busy&&!proof,'sign-in-state');profileRetryBlocked=false;busy=true;const g=++generation;
      try{const r=await sdk.auth.signInWithPassword({email,password});if(r.error)throw fail('authentication');return await openVerified(r.data.session,g)}
      catch(e){if(g===generation){if(profile)profileRetryBlocked=true;invalidate()}throw e}finally{busy=false}
    }
    async function restart(){
      require(!busy&&!proof,'restart-state');busy=true;const g=++generation;
      try{const r=await sdk.auth.getSession();if(r.error||!r.data.session)throw fail('authentication');return await openVerified(r.data.session,g)}
      catch(e){if(g===generation){if(profile)profileRetryBlocked=true;invalidate()}throw e}finally{busy=false}
    }
    async function refreshSession(){
      require(!busy&&proof,'refresh-state');busy=true;const g=generation,previous=proof;
      try{const r=await sdk.auth.refreshSession();if(r.error)throw fail('authentication');const status=await verify(r.data.session,g);guard(g);require(previous.owner===proof.owner&&previous.session===proof.session,'session-changed');if(status.phase==='deleted'){await store.clearDeleted({phase:'deleted',owner:proof.owner});invalidate();throw fail('deleted')}notify();return 'refreshed'}
      catch(e){if(g===generation)invalidate();throw e}finally{busy=false}
    }
    async function migrate(exported){
      require(!profile&&!busy&&active(),'migration-state');busy=true;const g=generation;
      try{
        const prepared=await bridge(access,'prepare',{exported});guard(g);
        const staged=await store.prepareVerified(prepared.candidate,prepared.attempt);guard(g);
        const result=await bridge(access,'activate',{prepared,readback:staged});guard(g);
        // Activation receipt can be delayed past a newer server tombstone.
        await confirmActive(g);await store.resumeVerified(rawRow(result));guard(g);notify();return 'active'
      }catch(e){if(g===generation&&e.code==='deleted'){await store.clearDeleted({phase:'deleted',owner:proof.owner});invalidate()}throw e}finally{busy=false;scheduleSync()}
    }
    function recoveryFence(start,remote){
      conflict={owner:proof.owner,session:proof.session,local:start.raw,remote:remote.raw,base:start.base?.raw||{}};
      if(profile)profileStatus('Konflikt – serveråterställningen väntar på säker lokal mottagning. Dina lokala uppgifter finns kvar.');
      return 'conflict';
    }
    // Isolated integration only. The recovery panel invokes this after
    // explicit confirmation or explicit reception. Reading does not write.
    async function verifiedReception(g,expectedPreparation=null,exactCurrent=false){
        const first=await bridge(access,'read-recovery-reception');guard(g);
        const latest=await bridge(access,'read-recovery-reception');guard(g);
        const r=latest.result,b=latest.backup,p=latest.preparation;
        require(r&&b&&p&&r.user_id===proof.owner&&b.user_id===proof.owner&&p.user_id===proof.owner&&r.preparation_id===p.id&&b.preparation_id===p.id&&r.backup_id===b.id&&p.status==='applied'&&first.result?.id===r.id&&stableJson(first.result)===stableJson(r)&&stableJson(r.raw)===stableJson(p.raw),'invalid-recovery-result');
        const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stableJson(r.raw)))),x=>x.toString(16).padStart(2,'0')).join('');guard(g);
        require(hash===p.copy_hash&&b.server_version===p.server_version&&(!expectedPreparation||p.id===expectedPreparation)&&first.preparation?.prior_result_id===p.prior_result_id,'invalid-recovery-result');
        if(exactCurrent)require(stableJson(first)===stableJson(latest),'stale');
        return latest;
    }
    // The exported first-generation/coordinator entry retains its original
    // fence. Only the private reviewed UI path can request advanced reception.
    async function receiveRecoveryResult(expectedLocal=null,expectedPreparation=null){
      return receiveRecoveryInternal(expectedLocal,expectedPreparation);
    }
    async function receiveRecoveryInternal(expectedLocal,expectedPreparation,advanced=null,reviewScope=null){
      require(!busy&&active()&&store.ready()&&profileVerified&&navigator.onLine,'recovery-state');busy=true;const g=generation;
      let start=null,remote=null;
      try{
        start=await store.syncView();guard(g);
        require(!expectedLocal||stableJson(start)===stableJson(expectedLocal),'stale');
        const latest=await verifiedReception(g,expectedPreparation,!!advanced);guard(g);
        const r=latest.result,p=latest.preparation;
        const evidence={id:r.id,owner:proof.owner,preparationId:p.id,version:r.applied_version,raw:r.raw,previousResultId:p.prior_result_id};
        remote={version:latest.version,raw:latest.state};
        if(advanced){
          require(reviewScope&&stableJson(latest)===stableJson(advanced)&&latest.version!==r.applied_version&&start.receivedRecovery?.id!==r.id,'stale');
          evidence.current=remote;
          reviewScope();
        }else if(start.receivedRecovery?.id!==r.id&&(latest.version!==r.applied_version||stableJson(latest.state)!==stableJson(r.raw))){
          recoveryFence(start,remote);throw fail('recovery-server-advanced')
        }
        // Check the authority again after hashing. A newer server write is
        // never treated as the historical restoration. A local CAS rejects
        // a competing tab/session change, even after the response arrived.
        const checked=await bridge(access,'read');guard(g);
        require(checked.recovery?.id===r.id,'invalid-recovery-result');
        if(advanced){
          require(checked.recovery.version===r.applied_version&&checked.version===remote.version&&stableJson(checked.state)===stableJson(remote.raw),'stale');reviewScope();
        }else if(start.receivedRecovery?.id!==r.id&&(checked.version!==r.applied_version||stableJson(checked.state)!==stableJson(r.raw))){
          recoveryFence(start,rawRow(checked));throw fail('recovery-server-advanced')
        }
        require(navigator.onLine,'recovery-state');
        const receipt=await store.receiveRecovery(start,evidence);guard(g);conflict=null;
        if(profile)profileStatus(advanced||start.receivedRecovery?.receptionVersion?'Nyare serveruppgifter mottagna. Tidigare lokala uppgifter finns kvar i en separat kopia.':'Serveråterställningen mottagen. Tidigare lokala uppgifter finns kvar i en separat kopia.');
        return receipt;
      }catch(e){
        if(g===generation&&active()&&e.code==='recovery-local-conflict'){
          const current=await store.syncView();guard(g);recoveryFence(current,remote);
        }else if(g===generation&&['authentication','session','deleted'].includes(e.code))invalidate(e.code);
        throw e;
      }finally{busy=false;if(advanced)scheduleSync()}
    }
    async function synchronize(){
      require(!busy&&active()&&store.ready()&&profileVerified,'sync-state');busy=true;const g=generation;if(profile)profileStatus('Synkroniserar…');
      try{
        const start=await store.syncView();guard(g);const read=await bridge(access,'read');guard(g);const remote=rawRow(read);
        if(read.recovery&&start.receivedRecovery?.id!==read.recovery.id)return recoveryFence(start,remote);
        require(start.base,'missing-base');
        const result=mergeSnapshotsV1(start.base.raw,start.raw,remote.raw);
        if(result.status!=='merged'){await store.recordConflict(start,remote);guard(g);conflict={owner:proof.owner,session:proof.session,local:start.raw,remote:remote.raw,base:start.base.raw};if(profile)profileStatus('Konflikt – båda versionerna finns kvar.');return 'conflict'}
        const same=stableJson(result.state)===stableJson(remote.raw);
        const accepted=same?remote:rawRow(await bridge(access,'save',{expected:remote.version,state:result.state,...(start.receivedRecovery?{receivedRecovery:start.receivedRecovery.id}:{})}));
        // Do not settle a delayed successful server reply after an account
        // tombstone. The server remains the authority for deletion, while
        // the local transaction still compares owner/session/epoch/base.
        const authority=await confirmActive(g);
        if(authority.recovery_result_id&&authority.recovery_result_id!==start.receivedRecovery?.id){const latest=rawRow(await bridge(access,'read'));guard(g);return recoveryFence(start,latest)}
        if(same&&!start.dirty&&start.base.version===remote.version){
          if(profile){const latest=await store.syncView();guard(g);if(latest.dirty||latest.base.version!==remote.version){profileStatus('Lokala ändringar väntar på synk.');return 'local-pending'}profileStatus('Synkad')}
          return 'synced'
        }
        guard(g);const settled=await store.settleSync(start,accepted);guard(g);
        if(settled.status==='conflict'){conflict={owner:proof.owner,session:proof.session,local:(await store.syncView()).raw,remote:accepted.raw,base:start.raw};if(profile)profileStatus('Konflikt – båda versionerna finns kvar.');return 'conflict'}
        conflict=null;if(profile){
          const latest=await store.syncView();guard(g);
          if(latest.dirty||latest.base.version!==accepted.version){profileStatus('Lokala ändringar väntar på synk.');return 'local-pending'}
          profileStatus(settled.status==='synced'?'Synkad':'Lokala ändringar väntar på synk.')
        }return settled.status
      }catch(e){if(profile&&g===generation)profileStatus('Synkningen är inte klar. Uppgifterna finns kvar lokalt.');if(g===generation&&e.code==='deleted'){await store.clearDeleted({phase:'deleted',owner:proof.owner});invalidate()}else if(['authentication','session'].includes(e.code)&&g===generation)invalidate();throw e}finally{busy=false}
    }
    async function restoreConflictCopy(id,choice,expected){
      require(!busy&&active()&&store.ready(),'recovery-state');busy=true;const g=generation;
      try{guard(g);const result=await store.restoreConflictCopy(id,choice,expected);guard(g);return result}
      finally{busy=false}
    }
    async function suspend(){
      // Explicit lock, e.g. external auth change: hide immediately and retain
      // prior account's local state, never silently delete unsynced data.
      invalidate();const r=await sdk.auth.signOut({scope:'local'});if(r.error)throw fail('logout-failed');return 'locked'
    }
    async function finishLogout(g){
      guard(g);await store.releaseClean();guard(g);
      // Keep the existing SDK session until the server has acknowledged
      // revocation of this exact session. SDK signOut may remove its local
      // credential before a network receipt; a reload would then be unable
      // to resume the durable logout intent. Do not copy tokens to IDB.
      const token=access,owner=proof.owner,sid=proof.session;
      const response=await fetch(new URL('/auth/v1/logout?scope=local',config.url),{
        method:'POST',headers:{apikey:config.anonKey,Authorization:'Bearer '+token},cache:'no-store',redirect:'error'
      });
      guard(g);require(response.ok,'logout-failed');
      // Only after the server receipt may the SDK clear its local session.
      // Never use a delayed receipt to sign out a newly authenticated account.
      const current=await sdk.auth.getSession();guard(g);
      require(!current.error,'logout-failed');
      if(current.data.session){
        const c=claims(current.data.session);require(c.sub===owner&&c.session_id===sid,'account-or-session');
        const r=await sdk.auth.signOut({scope:'local'});if(r.error)throw fail('logout-failed');
      }
      invalidate();return 'signed-out'
    }
    async function transactionSignOut(){
      require(!busy&&active(),'logout-state');
      // When the older source has disappeared, releasing the only verified
      // IDB record would destroy the evidence needed for the next login.
      // Sign out without local cleanup instead; foreign identities remain
      // unable to open this retained owner-bound record.
      if(profile&&config.missingOriginalRecovery===true){
        const g=generation;busy=true;
        try{const local=await store.syncView();guard(g);if(local.missingOriginal)return await suspend()}
        finally{busy=false}
      }
      const result=await synchronize();
      require(result==='synced','unsynced-or-conflict');
      const g=generation;busy=true;logoutFinishing=profile;
      try{guard(g);await store.beginLifecycle('logout');guard(g);notify();return await finishLogout(g)}
      finally{busy=false;logoutFinishing=false;reflectLogoutGate()}
    }
    async function finishErase(g){
      guard(g);require(!profile||!retainedProfileData(),'profile-original-retained');const receipt=await bridge(access,'erase');guard(g);
      await store.clearDeleted({phase:receipt.phase,owner:proof.owner});guard(g);
      if(pendingIdentity()&&!retainedProfileData()){profileRetryBlocked=true;showIdentityPending();return 'delete-pending'}
      await sdk.auth.signOut({scope:'local'});invalidate();return 'deleted'
    }
    async function erase(){
      require(!profile||profileVerified&&!retainedProfileData(),'profile-original-retained');require(!busy&&active(),'delete-state');busy=true;const g=generation;
      try{await store.beginLifecycle('erase');guard(g);notify();return await finishErase(g)}
      finally{busy=false}
    }
    function scheduleSync(delay=300){
      if(!automatic||busy||!active()||!store.ready()||!profileVerified||!profileModulesReady||syncTimer!==null||!navigator.onLine)return;
      syncTimer=setTimeout(async()=>{syncTimer=null;if(busy||!active()||!store.ready())return;
        try{const result=await synchronize();if(result==='local-pending')scheduleSync()}catch(e){if(e.code==='stale')scheduleSync(1000)}
      },delay)
    }
    async function acceptRefresh(session){
      if(!automatic||busy||refreshing||!navigator.onLine)return;refreshing=true;const g=generation;
      try{
        const c=claims(session);
        if(proof&&proof.owner===c.sub&&proof.session===c.session_id){
          const status=await verify(session,g,true);guard(g);
          if(status.phase==='deleted'){await store.clearDeleted({phase:'deleted',owner:proof.owner});invalidate();return}
          // Retry a pending logout after a transient network failure, even
          // when the page was not reloaded. Do not reopen an empty record.
          if(!store.ready()){
            const intent=await store.lifecycleView();guard(g);
            if(intent?.kind==='logout'){await finishLogout(g);return}
          }
          notify()
        }else if(!proof){await openVerified(session,g)}
        scheduleSync()
      }catch(e){if(g===generation&&profile&&!profileVerified){profileRetryBlocked=true;invalidate(e.code);setStatus(profileLoginFailure())}else if(g===generation&&['authentication','session','deleted','foreign-local-state'].includes(e.code))invalidate(e.code);else if(e.code==='offline-transport')traceAvailability('deferred','offline-transport')}
      finally{refreshing=false}
    }
    async function wake(){
      if(!automatic||busy||refreshing||waking||profileRetryBlocked||!navigator.onLine)return;
      waking=true;
      try{
        const r=await sdk.auth.getSession();
        if(r.error||!r.data.session){if(proof)invalidate('get-session');return}
        // Focus, visibility and SDK callbacks can overlap a network change.
        // Never start a new verification when the browser is already offline.
        if(!navigator.onLine)return;
        await acceptRefresh(r.data.session)
      }catch{}finally{waking=false}
    }
    if(automatic){
      // Existing login gate markup, not a second visual design. Account creation
      // and password recovery remain disabled in this isolated integration.
      showGate();gateOpen=true;
      document.addEventListener('click',async e=>{
        const target=e.target;
        if(target.closest('[data-gate-signin]')){
          const g=gate(),email=g.querySelector('[data-gate-email]')?.value.trim(),password=g.querySelector('[data-gate-password]')?.value||'';
          if(!email||!password){setStatus('Fyll i e-post och lösenord.');return}
          try{setStatus('Loggar in…');await transactionSignIn(email,password)}catch{setStatus(profile?profileLoginFailure():'Kontot kunde inte verifieras.')}
        }else if(profile&&target.closest('[data-gate-signup]')){
          const g=gate(),email=g.querySelector('[data-gate-email]')?.value.trim(),password=g.querySelector('[data-gate-password]')?.value||'';
          if(!email||password.length<8){setStatus('Fyll i e-post och minst åtta tecken i lösenordet.');return}
          try{await startEmailChallenge('signup',email,password)}catch{setStatus('Registreringen kunde inte slutföras. Försök igen.')}
        }else if(profile&&target.closest('[data-gate-forgot]')){if(!busy&&!proof){challenge=null;showForgotPassword()}}
        else if(profile&&target.closest('[data-reset-back]')){if(!busy&&!proof){challenge=null;showGate()}}
        else if(profile&&target.closest('[data-reset-send]')){
          const email=gate().querySelector('[data-reset-email]')?.value.trim();
          if(!email){setStatus('Fyll i din e-postadress.');return}
          try{await startEmailChallenge('recovery',email)}catch{setStatus('Begäran kunde inte slutföras. Försök igen.')}
        }else if(profile&&target.closest('[data-profile-verify]')){
          const code=gate().querySelector('[data-profile-code]')?.value.trim(),password=gate().querySelector('[data-profile-new]')?.value||'';
          if(challenge?.kind==='recovery'&&(password.length<8||password!==gate().querySelector('[data-profile-again]')?.value)){setStatus('Ange samma nya lösenord (minst åtta tecken) två gånger.');return}
          try{await finishEmailChallenge(code,password)}catch{setStatus('Koden eller begäran kunde inte verifieras. Begär vid behov en ny kod.')}
        }else if(profile&&target.closest('[data-missing-original-confirm]')){
          if(!busy&&missingOriginalReview)await confirmMissingOriginal();
        }else if(profile&&target.closest('[data-missing-original-exit]')){
          if(!busy&&missingOriginalReview){await suspend().catch(()=>{});showGate()}
        }else if(profile&&target.closest('[data-import-copy]')){
          if(busy||!importPause)return;const button=target.closest('[data-import-copy]'),g=generation;busy=true;
          try{guard(g);require(importPause.owner===proof.owner&&importPause.generation===g,'account-or-session');const r=await bridge(access,'save-import-copy',{attempt:button.dataset.attempt,digest:button.dataset.digest,choice:button.dataset.importCopy});guard(g);require(r.saved,'copy-receipt');await refreshImportSavedCopies(g);guard(g);setStatus('Separat återställningskopia sparad. Övergången är fortfarande pausad.')}catch{setStatus('Kopian kunde inte bekräftas. Originalen finns kvar. Försök igen.')}finally{busy=false}
        }else if(profile&&target.closest('[data-import-exit]')){
          if(!busy){await suspend().catch(()=>{});showGate()}
        }else if(profile&&target.closest('[data-profile-delete-identity]')){
          if(window.confirm('Radera hela ditt konto permanent? Appuppgifter, konfliktkopior och inloggning tas bort. Otillgängliga kopior kan finnas kvar.')){
            try{await beginIdentityDeletion()}catch(e){profileStatus(e.code==='profile-original-retained'?'Radering stoppad: äldre original eller återställningsdata finns kvar. Ingen radering genomfördes.':'Raderingen behöver verifieras igen.')}
          }
        }else if(profile&&target.closest('[data-profile-finish-identity]')){
          if(busy)return;busy=true;const g=generation;
          try{await finishIdentity(g)}catch{invalidate();showGate();setStatus('Slutförandet kunde inte bekräftas. Försök logga in igen för att kontrollera status.')}finally{busy=false}
        }else if(profile&&target.closest('[data-profile-delete-original]')){await deleteProfileOriginal(target.closest('[data-profile-delete-original]'))}
        else if(profile&&target.closest('[data-profile-originals]')){await showProfileOriginal(target.closest('[data-profile-originals]'))}
        else if(profile&&target.closest('[data-profile-conflicts]')){try{await showProfileArchives()}catch{profileStatus('Kopiorna kunde inte läsas. Försök igen.')}} 
        else if(profile&&target.closest('[data-profile-restore]')){try{await chooseProfileCopy(target.closest('[data-profile-restore]'))}catch{profileStatus('Kopian sparades inte. Läs in listan igen.')}} 
        else if(target.closest('[data-gate-signup],[data-gate-forgot]'))setStatus('Den funktionen är inte ansluten i testmiljön.')
        else if(target.closest('[data-cloud-pull],[data-cloud-push]')){try{await synchronize()}catch{if(profile)profileStatus('Synkningen är inte klar. Uppgifterna finns kvar lokalt.')}}
        else if(target.closest('[data-cloud-logout]')){try{await transactionSignOut()}catch{if(profile)profileStatus('Synkningen måste slutföras innan utloggning. Konfliktkopior raderas inte.');else setStatus('Synkningen måste slutföras innan utloggning.')}}
        else if(target.closest('[data-cloud-delete]')&&window.confirm(profile?'Radera dina appuppgifter och konfliktkopior i den nya lagringen? Detta går inte att ångra. Äldre original raderas inte.':'Radera dina synkade uppgifter?')){try{await erase()}catch(e){if(profile&&e.code==='profile-original-retained')profileStatus('Radering stoppad: äldre original eller återställningsdata finns kvar. Ingen radering genomfördes.');else setStatus('Raderingen behöver återupptas.')}}
      });
      document.addEventListener('malix-transactional-updated',()=>{if(profile&&!busy&&active()&&store.ready())profileStatus(navigator.onLine?'Lokala ändringar kan vänta på synk.':'Offline – uppgifterna finns kvar lokalt.');if(!busy)scheduleSync()});
      window.addEventListener('offline',()=>{offlineInterval=true;recoveryPanelRefresh?.(true);if(profile&&active())profileStatus('Offline – uppgifterna finns kvar lokalt.')});
      window.addEventListener('online',()=>{wake();recoveryPanelRefresh?.()});window.addEventListener('focus',()=>{wake();recoveryPanelRefresh?.()});
      document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){wake();recoveryPanelRefresh?.()}else recoveryPanelRefresh?.(true)});
      setInterval(wake,5000);
      setTimeout(()=>restart().catch(()=>{}),0)
    }
    // No implicit migration, no localStorage app writes, no automatic
    // activation of any remaining legacy writer. The test boot owns this path.
    window.malixAccountDataReady=()=>!!active()&&store.ready()&&profileVerified;
    window.malixCommitFoodChanges=()=>{throw fail('unsupported-writer')};
    window.malixTransactionalCloud=Object.freeze({signIn:transactionSignIn,restart,refreshSession,refreshKitchenPlan:config.foodKitchen===true?refreshKitchenPlan:undefined,migrate,synchronize,receiveRecoveryResult,signOut:transactionSignOut,suspend,erase,conflicts:()=>store.listConflicts(),restoreConflictCopy,recoveryCopies:()=>store.recoveryCopies(),identity:()=>active()?{owner:proof.owner,session:proof.session}:null,conflict:()=>active()&&conflict?.owner===proof.owner&&conflict.session===proof.session?structuredClone(conflict):null});
  }
  if(window.MALIX_TRANSACTIONAL_TEST){startTransactionalIntegration(window.MALIX_TRANSACTIONAL_TEST);return;}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();

