'use strict';
(()=>{
 const $=id=>document.getElementById(id);
 const generation='p3-testrelease-review-v3', evidence=window.P3Evidence;
 let session=null,boundView=null,epoch=0,busy=false,p1=null,p2=null;
 const need=v=>{if(!v)throw Error('unverified')};
 const online=()=>navigator.onLine&&document.visibilityState==='visible';
 const buttons=()=>{ $('p1review').disabled=$('p2review').disabled=busy||!session; $('p1approve').disabled=busy||!p1||p1.reason!=='verified-fixture';$('p1decline').disabled=busy||!p1; };
 function clear(message='Granskningen är pausad för att åtkomsten eller underlaget inte kunde bekräftas. Inga uppgifter har ändrats av granskningen. Ladda om sidan när du vill försöka igen.',hide=true){
  epoch++;busy=false;p1=p2=null;$('versions').replaceChildren();$('p1status').textContent=$('p2status').textContent='PAUSAD';$('p1detail').textContent=$('p2detail').textContent='';
  if(hide){session=null;$('content').hidden=true;}
  $('status').textContent=message;buttons();
 }
 async function request(url,body,s){
  const init={cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(8000)};
  if(body){init.method='POST';init.headers={'Content-Type':'application/json','X-P3-View':s.view,'X-P3-Generation':generation};init.body=JSON.stringify(body)}
  const r=await fetch(url,init);need(r.ok);const data=await r.json();need(data.ok);return data;
 }
 async function verifySession(s){
  const fresh=await request('/session');need(fresh.generation===generation&&fresh.view===s.view&&fresh.owner===s.owner&&fresh.session===s.session&&online());
 }
 async function boot(){
  clear('Kontrollerar teståtkomst …');const g=epoch;
  try{
   need(location.origin==='https://malix-test-p3.onrender.com'&&online()&&evidence);
   const s=await request('/session');need(s.generation===generation&&s.view&&s.owner&&s.session);
   if(g!==epoch||!online())return;need(!boundView||boundView===s.view);boundView=s.view;session=s;$('content').hidden=false;$('status').textContent='Teståtkomst verifierad. Ingen migrering kan starta.';$('p1status').textContent=$('p2status').textContent='EJ GRANSKAD';buttons();
  }catch{if(g===epoch)clear()}
 }
 function showP1(r){
  $('p1status').textContent=r.status;
  const messages={'verified-fixture':'De verifierade syntetiska källorna stämmer. Bekräfta eller avstå.','approved-fixture':'Granskningen är godkänd. Ingen övergång startas.','declined':'Du har valt att vänta. Inga uppgifter har ändrats.','source-offline':'En känd enhet är frånkopplad. Vänta tills den kan granskas.'};
  $('p1detail').textContent=messages[r.reason]||'Underlaget är inte tillräckligt verifierat. Uppgifterna lämnas kvar.';
 }
 function displayP2(l,r){
  $('versions').replaceChildren();
  for(const [name,value] of [['På den här enheten',l.record.raw],['I molnet',r.remote],['Tidigare gemensam version',l.record.base.raw]]){
   const d=document.createElement('details'),h=document.createElement('summary'),p=document.createElement('pre');h.textContent=name;p.textContent=JSON.stringify(value,null,2);d.append(h,p);$('versions').append(d);
  }
  $('p2status').textContent='GRANSKAD – PAUSAD';$('p2detail').textContent='Versionerna visas separat. Ingen version har ersatts.';
 }
 async function run(action,choice){
  if(busy||!session||!online())return;
  const s=session,g=++epoch;busy=true;buttons();
  const alive=()=>need(epoch===g&&session===s&&online());
  try{
   await verifySession(s);alive();
   if(action.startsWith('gate-')){
    const e=await evidence.p1.evidence(s.owner);alive();
    const args=action==='gate-review'?{evidence:e}:{evidence:e,review:p1?.review,...(choice?{choice}:{})};
    const r=await request('/p1',{action,...args},s);need(r.activationAllowed===false);alive();
    need(evidence.p1.eq(e,await evidence.p1.evidence(s.owner)));await verifySession(s);alive();
    p1=r.review?r:null;showP1(r);
   }else if(action==='review'){
    $('versions').replaceChildren();p2=null;
    let l;
    try{l=await evidence.p2.local(s.owner)}catch{
     if(g===epoch)clear('Granskningen är pausad: det lokala testunderlaget saknas eller kunde inte bekräftas. Inga uppgifter har ändrats av granskningen. Ladda om sidan för att försöka igen.');
     return;
    }
    alive();
    const args={owner:s.owner,attempt:l.record.attempt,marker:l.marker.digest};
    const r=await request('/p2',{action:'review',...args},s);alive();
    evidence.p2.verify(l,r,s.owner,s.session);
    const fingerprint=await evidence.p2.digest(l);
    await request('/p2',{action:'check',...args,stamp:r.stamp},s);
    need(fingerprint===await evidence.p2.digest(await evidence.p2.local(s.owner)));await verifySession(s);alive();
    p2={args,stamp:r.stamp,fingerprint};displayP2(l,r);
   }else if(action==='check'){
    if(p1){
     const e=await evidence.p1.evidence(s.owner);alive();
     const r=await request('/p1',{action:'gate-check',evidence:e,review:p1.review},s);
     need(r.activationAllowed===false&&evidence.p1.eq(e,await evidence.p1.evidence(s.owner)));alive();
     p1=r.review?r:null;showP1(r);
    }
    if(p2){
     const a=p2;need(a.fingerprint===await evidence.p2.digest(await evidence.p2.local(s.owner)));alive();
     await request('/p2',{action:'check',...a.args,stamp:a.stamp},s);
     need(a.fingerprint===await evidence.p2.digest(await evidence.p2.local(s.owner)));alive();
    }
    await verifySession(s);alive();
   }
   busy=false;buttons();
  }catch{if(g===epoch)clear()}
 }
 $('p1review').onclick=()=>run('gate-review');
 $('p1approve').onclick=()=>run('gate-decision','approve');
 $('p1decline').onclick=()=>run('gate-decision','decline');
 $('p2review').onclick=()=>run('review');
 $('p2wait').onclick=()=>{clear('Du har valt att vänta. Inga uppgifter har ändrats.',false);$('p2status').textContent='AVSTÅTT'};
 for(const event of ['pagehide','offline','storage'])window.addEventListener(event,()=>clear());
 window.addEventListener('pageshow',boot);window.addEventListener('online',boot);
 document.addEventListener('visibilitychange',()=>document.hidden?clear():boot());
 try{const c=new BroadcastChannel('malix-4b7-integration-auth');c.onmessage=()=>clear()}catch{}
 setInterval(()=>{if(session&&!busy&&online())run('check')},2000);
})();
