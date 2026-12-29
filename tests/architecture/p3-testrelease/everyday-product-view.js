/* PRODUKT-02: no independent storage, no network, only verified P3 projection. */
(()=>{
 'use strict';
 const model=window.MalixProduct02Model,store=window.malixActiveStorage,main=document.querySelector('main'),home=document.querySelector('#home');
 if(!model||!store||!main||!home||!window.MalixP3Everyday)return;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n};
 const btn=(text,action,cls='secondary')=>{const b=el('button',text,cls);b.type='button';b.addEventListener('click',action);return b};
 const ready=()=>window.malixAccountDataReady?.()===true&&store.ready();
 const today=()=>model.dateKey(new Date());
 const dateLabel=d=>new Date(d+'T12:00:00').toLocaleDateString('sv-SE',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
 const monthLabel=m=>new Date(m+'-01T12:00:00').toLocaleDateString('sv-SE',{month:'long',year:'numeric'});
 let anchor=today(),mode='week',lastIdentity=null,lastCount=null,lastView='',limit=14,rewardFailure=false;
 const hero=home.querySelector('.hero-card');hero?.classList.add('product02-hero');
 if(hero){hero.querySelector('.eyebrow')?.remove();const p=hero.querySelector('p');if(p)p.textContent='Små steg räknas. Vad behöver du just nu?'}
 const strip=el('section','','product02-strip'),coin=el('div','','product02-coin'),cup=el('div','','product02-coin');
 coin.append(el('span','Malixmynt denna månad'),el('strong','–'));cup.append(el('span','Mina pokaler'),el('strong','–'));
 const open=el('button','Min historia →','product02-history-link');open.type='button';open.dataset.calmOpen='product02History';
 strip.append(coin,cup,open);hero?.after(strip);
 const history=el('section','','view product02-history');history.id='product02History';main.append(history);
 const back=el('button','← Hem','back');back.type='button';back.dataset.calmOpen='home';
 const heading=el('h2','Min historia');heading.tabIndex=-1;
 const lead=el('p','Se tillbaka på det du valt att spara. Det här är ingen bedömning av din dag.','subtitle');
 const controls=el('section','','panel product02-controls'),tabs=el('div','','product02-tabs'),date=el('input');date.type='date';date.value=anchor;date.setAttribute('aria-label','Välj datum');
 const dateNav=el('div','','product02-date'),period=el('p','','product02-period');period.setAttribute('aria-live','polite');
 const prev=btn('← Föregående',()=>move(-1)),next=btn('Nästa →',()=>move(1)),now=btn('Idag',()=>{anchor=today();limit=14;draw()});
 for(const [id,label] of [['day','Dag'],['week','Vecka'],['month','Månad']]){const b=btn(label,()=>{mode=id;limit=14;draw()});b.dataset.period=id;tabs.append(b)}
 date.addEventListener('change',()=>{if(model.valid(date.value)){anchor=date.value;limit=14;draw()}});
 dateNav.append(prev,date,next);controls.append(tabs,dateNav,now,period);
 const body=el('div','','product02-days'),awards=el('section','','panel product02-awards');
 history.append(back,heading,lead,controls,body,awards);
 const applause=el('p','','product02-applause');applause.setAttribute('role','status');applause.setAttribute('aria-live','polite');main.prepend(applause);
 let clapTimer;
 function move(delta){if(mode==='month'){const d=new Date(anchor.slice(0,7)+'-01T12:00:00');d.setMonth(d.getMonth()+delta);anchor=model.dateKey(d)}else anchor=model.shift(anchor,delta*(mode==='week'?7:1));limit=14;draw()}
 function clear(){coin.querySelector('strong').textContent='–';cup.querySelector('strong').textContent='–';body.replaceChildren(el('p','Dina uppgifter visas när testkontot är verifierat.','note'));awards.replaceChildren();applause.textContent='';lastIdentity=null;lastCount=null}
 function draw(){
  if(!ready()){clear();return}
  let raw,owner;try{owner=store.sessionIdentity();raw=store.snapshot();if(!owner||owner!==store.sessionIdentity())throw Error()}catch{clear();return}
  // A read-only view over the existing exact account snapshot.
  const [start,end]=model.range(anchor,mode);date.value=anchor;period.textContent=start===end?dateLabel(start):dateLabel(start)+' – '+dateLabel(end);
  for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.period===mode));
  try{
   const days=model.history(raw,(data,id)=>window.malixCleaningData?.describeCompletion?.(data,id)).filter(d=>d.date>=start&&d.date<=end);
   body.replaceChildren();
   if(!days.length)body.append(el('p','Inga sparade registreringar för den här perioden. Det är helt okej.','note'));
   for(const day of days.slice(0,limit)){
    const card=el('article','','panel product02-day'),title=el('h3',dateLabel(day.date));card.append(title);
    const groups=new Map();for(const e of day.entries){if(!groups.has(e.area))groups.set(e.area,[]);groups.get(e.area).push(e)}
    for(const [area,rows] of groups){const group=el('details','','product02-area'),sum=el('summary',area+' · '+rows.length+' '+(rows.length===1?'post':'poster'));group.append(sum);for(const r of rows){const row=el('div','','product02-row');row.append(el('strong',r.title));if(r.detail)row.append(el('p',r.detail));group.append(row)}card.append(group)}
    if(mode==='day')for(const g of card.querySelectorAll('details'))g.open=true;
    body.append(card);
   }
   if(days.length>limit)body.append(btn('Visa fler dagar',()=>{limit+=14;draw()}));
  }catch{body.replaceChildren(el('p','Alla uppgifter kunde inte läsas säkert. Ingen historik har ändrats.','note'))}
  try{
   const r=model.rewards(raw,today());
   coin.querySelector('strong').textContent='🪙 '+r.coins;cup.querySelector('strong').textContent='🏆 '+r.trophies.length;
   if(lastIdentity===owner&&lastCount!==null&&r.registrations>lastCount){
    applause.textContent='👏 En liten stund för dig. Fint att du tog ett steg!';
    clearTimeout(clapTimer);clapTimer=setTimeout(()=>{applause.textContent=''},4000);
   }
   lastIdentity=owner;lastCount=r.registrations;
   awards.replaceChildren(el('h3','Mina Malixmynt och pokaler'),el('p',r.coins+' Malixmynt denna månad','product02-balance'),el('p','Ett mynt per aktiv dag. Dagarna behöver inte ligga i följd. Pokalerna finns kvar mellan månaderna.'));
   const grid=el('div','','product02-trophies');for(const t of r.trophies){const card=el('article','','product02-trophy '+t.kind);card.append(el('span',t.kind==='gold'?'🏆':t.kind==='silver'?'🥈':'🥉'),el('strong',t.label),el('small',monthLabel(t.month)+' · '+t.days+' dagar'));grid.append(card)}
   if(r.trophies.length)awards.append(grid);else awards.append(el('p','Dina pokaler visas här när de har tjänats in. Ingen brådska.','note'));
   awards.append(el('small','Testregler: 7 och 14 dagar brons, 21 silver, 28 guld. Äldre registreringar ger ännu inte retroaktiva mynt. Liv är inte aktiverade.'));
  }catch{coin.querySelector('strong').textContent='–';cup.querySelector('strong').textContent='–';awards.replaceChildren(el('p','Belöningarna kan inte visas just nu. Dina uppgifter finns kvar.','note'));lastCount=null}
 }
 function refresh(){if(!ready()){clear();return}const active=history.classList.contains('active-view');if(active||lastView!=='history'){draw();lastView=active?'history':'home'}}
 for(const e of ['malix-transactional-updated','malix-account-data-ready'])document.addEventListener(e,refresh);
 // Existing calm navigation owns route changes. Only refresh this new view.
 open.addEventListener('click',()=>{draw();heading.focus({preventScroll:true})});
 window.addEventListener('focus',refresh);window.addEventListener('offline',clear);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh()});
 setInterval(()=>{if(!ready())clear()},1000);
 draw();
})();
