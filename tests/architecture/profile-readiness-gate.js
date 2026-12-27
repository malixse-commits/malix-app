/* P1-R2-GATE: verified isolated review only. Never starts app storage. */
(()=>{
 'use strict';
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
 function start(config){
  if(location.hostname!=='127.0.0.1'||config.generation!==generation||!navigator.onLine)throw Error('gate-environment');
  const panel=document.createElement('section');panel.id='malixReadinessGate';panel.style.cssText='max-width:560px;margin:6vh auto;padding:24px;background:white;color:#24322c;border-radius:16px';
  panel.innerHTML='<h2>Granska kontot före övergången</h2><p>Isolerat säkerhetsprov. Ingen migrering kommer att startas.</p><form data-ready-login><label>E-post <input type="email" name="email" required autocomplete="username"></label><label>Lösenord <input type="password" name="password" required autocomplete="current-password"></label><button>Verifiera konto</button></form><p data-ready-status role="status">EJ GRANSKAD</p><p data-ready-detail></p><button type="button" data-ready-review disabled>Granska underlaget</button> <button type="button" data-ready-approve disabled>Bekräfta granskningen</button> <button type="button" data-ready-decline disabled>Avstå – behåll uppgifterna</button>';
  document.body.prepend(panel);
  const form=panel.querySelector('form'),status=panel.querySelector('[data-ready-status]'),detail=panel.querySelector('[data-ready-detail]'),reviewButton=panel.querySelector('[data-ready-review]'),approve=panel.querySelector('[data-ready-approve]'),decline=panel.querySelector('[data-ready-decline]');
  let epoch=0,session=null,review=null,busy=false;
  const messages={'verified-fixture':'De verifierade syntetiska källorna stämmer. Du kan bekräfta granskningen eller avstå.','approved-fixture':'Granskningen är godkänd. Ingen övergång startas.','declined':'Du har valt att vänta. Inga uppgifter har ändrats av valet.','source-offline':'En känd enhet är frånkopplad. Vänta tills den kan granskas.','review-changed':'Underlaget ändrades. Granska igen.','review-required':'Granska underlaget innan du väljer.'};
  function show(r){status.textContent=r.status;detail.textContent=(messages[r.reason]||'Underlaget är inte tillräckligt verifierat. Uppgifterna lämnas kvar.')+(r.summary&&['verified-fixture','approved-fixture'].includes(r.reason)?' '+r.summary.verifiedSources+' granskade källor stämmer med serverversionen.':'');approve.disabled=busy||!review||r.reason!=='verified-fixture';decline.disabled=busy||!review;reviewButton.disabled=busy||!session}
  function invalidate(){epoch++;review=null;busy=false;show({status:'BLOCKERAD',reason:'review-changed'})}
  async function send(s,action,args={}){
   const r=await fetch(config.bridge,{method:'POST',headers:{Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,...args}),cache:'no-store',redirect:'error'});
   const body=await r.json();if(!r.ok||!body.ok||body.activationAllowed!==false)throw Error('gate-response');return body;
  }
  async function operation(action,choice){
   if(busy||!session||!navigator.onLine)return;
   const g=++epoch,s=session,old=review;busy=true;reviewButton.disabled=approve.disabled=decline.disabled=true;
   // Clear any displayed READY immediately while rechecking.
   if(action==='gate-review'||action==='gate-decision')status.textContent='EJ GRANSKAD';
   try{
    const e=await evidence(s.user.id);if(g!==epoch)return;
    const args=action==='gate-review'?{evidence:e}:{evidence:e,review:old,...(choice?{choice}:{})};
    const r=await send(s,action,args);
    const fresh=await evidence(s.user.id);if(g!==epoch)return;
    if(!eq(e,fresh)||!navigator.onLine){invalidate();return}
    review=r.review||null;busy=false;show(r);
   }catch{if(g===epoch)invalidate()}
  }
  form.addEventListener('submit',async ev=>{
   ev.preventDefault();const g=++epoch;review=null;session=null;busy=true;show({status:'EJ GRANSKAD',reason:'review-required'});
   const email=form.elements.email.value,password=form.elements.password.value;form.elements.password.value='';
   try{
    // Sign-in uses memory only: no persistence, no automatic logout or
    // storage mutation. A new login discards old in-memory review state.
    const sdk=window.supabase.createClient(config.url,config.anonKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    const r=await sdk.auth.signInWithPassword({email,password});if(r.error||!r.data.session)throw Error('authentication');
    const s=r.data.session,response=await send(s,'gate-status');if(g!==epoch)return;
    session=s;busy=false;show(response);
   }catch{if(g===epoch){busy=false;show({status:'BLOCKERAD',reason:'authentication'})}}
  });
  reviewButton.addEventListener('click',()=>operation('gate-review'));
  approve.addEventListener('click',()=>operation('gate-decision','approve'));
  decline.addEventListener('click',()=>operation('gate-decision','decline'));
  // Old approvals are never stored. Reload is always unreviewed.
  window.addEventListener('storage',invalidate);window.addEventListener('offline',invalidate);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)invalidate()});
  setInterval(()=>{if(session&&review&&!busy&&navigator.onLine)operation('gate-check')},3000);
 }
 window.MalixReadinessGate=Object.freeze({start});
})();
