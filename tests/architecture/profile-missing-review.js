/* P2-R1 isolated review ONLY. Never starts the app or writes app data. */
(()=>{
 'use strict';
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
 function start(config){
  need(location.hostname==='127.0.0.1'&&config.generation===generation);
  const panel=document.createElement('section');panel.id='malixMissingReview';panel.style.cssText='max-width:680px;margin:6vh auto;padding:24px;background:white;color:#24322c;border-radius:16px';
  panel.innerHTML='<h2>Vi behöver granska dina uppgifter</h2><p>Det äldre originalet saknas. Ingen version ersätts genom granskningen.</p><form><label>E-post <input type="email" name="email" required autocomplete="username"></label><label>Lösenord <input type="password" name="password" required autocomplete="current-password"></label><button>Verifiera konto</button></form><p data-review-status role="status">EJ GRANSKAD</p><p data-review-detail></p><button type="button" data-review-read disabled>Granska verifierade versioner</button> <button type="button" data-review-wait disabled>Vänta – behåll uppgifterna</button><div data-review-versions></div>';
  document.body.prepend(panel);
  const form=panel.querySelector('form'),status=panel.querySelector('[data-review-status]'),detail=panel.querySelector('[data-review-detail]'),versions=panel.querySelector('[data-review-versions]'),read=panel.querySelector('[data-review-read]'),wait=panel.querySelector('[data-review-wait]');
  let epoch=0,session=null,active=null,busy=false;
  function show(state,message=''){status.textContent=state;detail.textContent=message;read.disabled=busy||!session;wait.disabled=!session}
  function clear(state='PAUSAD',message='Vi kan inte verifiera uppgifterna på ett säkert sätt. Låt dem ligga kvar.'){epoch++;active=null;busy=false;versions.replaceChildren();show(state,message)}
  async function send(s,args){
   const r=await fetch(config.bridge,{method:'POST',headers:{Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store',redirect:'error'}),data=await r.json();need(r.ok&&data.ok);return data
  }
  function sid(s){const c=JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));need(c.sub===s.user.id&&uuid(c.session_id)&&c.exp*1000>Date.now());return c.session_id}
  function display(l,s){
   versions.replaceChildren();
   for(const [name,value] of [['På den här enheten',l.record.raw],['I molnet',s.remote],['Tidigare gemensam version',l.record.base.raw]]){
    const d=document.createElement('details'),h=document.createElement('summary'),p=document.createElement('pre');h.textContent=name;p.textContent=JSON.stringify(value,null,2);d.append(h,p);versions.append(d)
   }
   show('GRANSKAD – PAUSAD',l.record.dirty?'Det finns uppgifter på den här enheten som ännu inte har kunnat bekräftas i molnet. Ingen version har ersatts.':'Versionerna skiljer sig åt. Ingen version har ersatts.');
  }
  async function review(){
   if(busy||!session||!navigator.onLine)return;clear('KONTROLLERAR');const g=epoch,s=session;busy=true;show('KONTROLLERAR');
   try{
    const owner=s.user.id,sessionId=sid(s),l=await local(owner);if(g!==epoch)return;
    const args={owner,attempt:l.record.attempt,marker:l.marker.digest};
    const r=await send(s,{action:'review',...args});if(g!==epoch)return;
    verify(l,r,owner,sessionId);const fingerprint=await digest(l);
    await send(s,{action:'check',...args,stamp:r.stamp});
    need(fingerprint===await digest(await local(owner)));if(g!==epoch)return;
    active={args,stamp:r.stamp,fingerprint};busy=false;display(l,r)
   }catch{if(g===epoch)clear()}
  }
  async function check(){
   if(!active||!session||busy)return;const g=epoch,s=session,a=active;busy=true;
   try{need(navigator.onLine&&sid(s)&&a.fingerprint===await digest(await local(s.user.id)));await send(s,{action:'check',...a.args,stamp:a.stamp});need(a.fingerprint===await digest(await local(s.user.id)));if(g===epoch)busy=false}
   catch{if(g===epoch)clear()}
  }
  form.addEventListener('submit',async e=>{
   e.preventDefault();session=null;clear('EJ GRANSKAD');const g=epoch;busy=true;show('KONTROLLERAR');
   const email=form.elements.email.value,password=form.elements.password.value;form.elements.password.value='';
   try{
    const sdk=window.supabase.createClient(config.url,config.anonKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    const r=await sdk.auth.signInWithPassword({email,password});need(!r.error&&r.data.session);if(g!==epoch)return;
    session=r.data.session;sid(session);busy=false;show('EJ GRANSKAD','Du kan granska verifierade uppgifter eller välja att vänta.')
   }catch{if(g===epoch){session=null;clear()}}
  });
  read.addEventListener('click',review);wait.addEventListener('click',()=>clear('AVSTÅTT','Du har valt att vänta. Inga uppgifter har ändrats av ditt val.'));
  window.addEventListener('storage',()=>clear());window.addEventListener('offline',()=>clear());document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});
  try{const channel=new BroadcastChannel(dbName);channel.onmessage=()=>clear()}catch{}
  setInterval(check,2000);
 }
 window.MalixMissingReview=Object.freeze({start});
})();
