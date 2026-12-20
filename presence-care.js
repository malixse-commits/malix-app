(() => {
 const tx=window.malixActiveStorage;
 const KEY='malix-presence-reflections-v1',DONE='malix-presence-done-v1';
 let currentView=null;
 const MONTHS=['januari','februari','mars','april','maj','juni','juli','augusti','september','oktober','november','december'];
 const exercises=[
  ['👣','Känn steget','Gå långsamt några steg. Lägg märke till hur foten möter golvet. Känn hälen, fotsulan och tårna. Du behöver inte förändra något – bara lägg märke till.'],
  ['🫶','Känn kroppen','Stanna upp. Hur känns kroppen just nu? Lägg märke till om någon del känns varm, kall, tung, lätt eller avslappnad. Du behöver inte ändra känslan.'],
  ['🌬️','Tre andetag','Lägg märke till tre vanliga andetag. Du behöver inte andas på något särskilt sätt. Följ bara andetaget in och ut.'],
  ['👂','Vad hör du?','Stanna en stund och lägg märke till tre ljud. Ett nära, ett längre bort och kanske ett du inte lade märke till först.'],
  ['🌳','Ute en minut','Känn temperaturen och luften mot huden. Titta på något omkring dig. Du behöver inte göra något mer just nu.'],
  ['☕','Här är jag','Om du har en kopp kaffe, te eller något annat: känn koppen i handen, lägg märke till doften och smaken av nästa klunk.']
 ];
 const load=()=>{if(tx){const raw=tx.get(KEY),list=raw===null?[]:JSON.parse(raw);if(!Array.isArray(list)||!list.every(x=>x&&typeof x==='object'&&!Array.isArray(x)))throw Error('Sparade närvarouppgifter kunde inte läsas.');return list}try{return JSON.parse(localStorage.getItem(KEY)||'[]')}catch{return []}};
 const save=a=>localStorage.setItem(KEY,JSON.stringify(a));
 const safe=s=>String(s||'').replace(/[<>]/g,'');
 const monthKey=d=>{const x=new Date(d);return Number.isNaN(x.getTime())?'':`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}`};
 const monthLabel=k=>{const [y,m]=k.split('-').map(Number);return `${MONTHS[m-1]} ${y}`};
 function init(){
  const hub=document.querySelector('#careRecoverHub');if(!hub)return;
  let btn=hub.querySelector('[data-care="carePresence"]');if(!btn){const grid=hub.querySelector('.choice-grid');if(!grid)return;btn=document.createElement('button');btn.type='button';btn.className='choice-card';btn.dataset.care='carePresence';btn.innerHTML='<span>🌱</span><strong>Närvaro</strong><small>Korta övningar mitt i vardagen. Ingen prestation.</small>';grid.appendChild(btn)}
  let s=document.querySelector('#carePresence');if(!s){s=document.createElement('section');s.id='carePresence';s.className='view';document.querySelector('main').appendChild(s)}
  if(tx&&currentView&&currentView.element===s){currentView.refresh();return}
  s.innerHTML=`<button class="back" type="button" data-presence-back>← Återhämtning</button><p class="eyebrow">En sak i taget</p><h2>🌱 Närvaro</h2><p class="subtitle">Du behöver inte kunna meditera. Välj en mycket liten övning och lägg bara märke till det som redan finns.</p><div class="choice-grid">${exercises.map((x,i)=>`<button class="choice-card" type="button" data-presence="${i}"><span>${x[0]}</span><strong>${x[1]}</strong><small>En kort stund</small></button>`).join('')}</div><section id="presenceExercise" class="panel calm" style="margin-top:20px"><h3>🌿 Välj en övning</h3><p>Det räcker med en liten stund.</p></section><section id="presenceHistory" class="panel calm" style="margin-top:20px"></section><section class="panel calm" style="margin-top:20px"><p class="eyebrow">Tips för dig som vill fortsätta</p><h3>🌿 Hitta tillbaka till dig själv</h3><p>Om du tycker om de korta närvaroövningarna finns kursen <strong>Hitta tillbaka till dig själv</strong> på Malix. Där kan du arbeta vidare med närvaro och reflektion i din egen takt.</p><p><a class="primary" href="https://malix.se/hitta-tillbaka-till-dig-sjalv/" target="_blank" rel="noopener">Läs mer om kursen →</a></p></section>`;
  let owner=null,historyRaw,historyOwner=null,exerciseOwner=null,busy=false;
  const identity=()=>tx?.ready()?tx.sessionIdentity():null;
  const defaultExercise='<h3>🌿 Välj en övning</h3><p>Det räcker med en liten stund.</p>';
  function clearPrivate(){
   exerciseOwner=null;historyRaw=undefined;historyOwner=null;
   const box=s.querySelector('#presenceExercise');box.innerHTML=defaultExercise;delete box.dataset.exercise;delete box.dataset.feel;
   s.querySelectorAll('[data-presence]').forEach(x=>x.classList.remove('selected'));
   const h=s.querySelector('#presenceHistory');h.replaceChildren();delete h.dataset.presenceMonth;
  }
  function status(box,message){
   let el=box.querySelector('#presenceStatus');if(!el){el=document.createElement('p');el.id='presenceStatus';el.className='status';box.append(el)}
   el.style.display='block';el.setAttribute('role','status');el.textContent=message;
  }
  function refresh(){
   const next=identity();
   if(next!==owner||!next){clearPrivate();owner=next}
   if(!next){s.querySelector('#presenceHistory').textContent='Närvarouppgifterna kan inte visas just nu.';return}
   try{if(historyRaw!==tx.get(KEY)||historyOwner!==next)renderHistory()}catch{clearPrivate();s.querySelector('#presenceHistory').textContent='Sparade närvarouppgifter kunde inte läsas. Inga uppgifter ändrades.'}
  }
  function show(){if(tx)refresh();document.querySelectorAll('main > .view').forEach(v=>v.classList.remove('active-view'));s.classList.add('active-view');window.scrollTo({top:0,behavior:'smooth'})}
  btn.onclick=e=>{e.preventDefault();e.stopPropagation();show()};
  s.querySelector('[data-presence-back]').onclick=e=>{e.preventDefault();document.querySelectorAll('main > .view').forEach(v=>v.classList.remove('active-view'));document.querySelector('#careRecoverHub')?.classList.add('active-view')};
  function renderHistory(){
   const box=s.querySelector('#presenceHistory');
   if(tx){if(!identity()){refresh();return}historyRaw=tx.get(KEY);historyOwner=identity()}
   const all=load().map((x,index)=>({...x,_index:index}));
   const displayedRaw=historyRaw,displayedOwner=historyOwner;
   if(!all.length){box.innerHTML='<h3>🌱 Mina stunder</h3><p class="note">När du sparar en reflektion kan du se dina senaste stunder här.</p>';return}
   const groups={};all.forEach(x=>{const k=monthKey(x.date);if(k)(groups[k]||(groups[k]=[])).push(x)});
   const keys=Object.keys(groups).sort().reverse();
   const now=new Date(),current=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
   const selected=box.dataset.presenceMonth&&groups[box.dataset.presenceMonth]?box.dataset.presenceMonth:(groups[current]?current:keys[0]);
   box.dataset.presenceMonth=selected;
   const a=(groups[selected]||[]).sort((x,y)=>new Date(y.date)-new Date(x.date));
   box.innerHTML=`<h3>🌱 Mina stunder</h3><label style="display:block;margin:12px 0">Visa månad <select id="presenceHistoryMonth">${keys.map(k=>`<option value="${k}"${k===selected?' selected':''}>${monthLabel(k)}</option>`).join('')}</select></label>${a.map(x=>`<div style="padding:10px 0;border-bottom:1px solid rgba(0,0,0,.08)"><strong>${safe(x.exercise)}</strong> <small>${new Date(x.date).toLocaleDateString('sv-SE')}</small>${x.feel?`<p>${safe(x.feel)}</p>`:''}${x.notice?`<p class="note">Jag märkte: ${safe(x.notice)}</p>`:''}${x.feeling?`<p class="note">Hur jag mådde/kände: ${safe(x.feeling)}</p>`:''}<button type="button" class="secondary" data-presence-delete-index="${x._index}">Ta bort</button></div>`).join('')}<p class="note" style="margin-top:14px">För helhetsbilden finns Månadens återblick på Ta hand om mig-sidan.</p>`;
   box.querySelector('#presenceHistoryMonth')?.addEventListener('change',e=>{box.dataset.presenceMonth=e.target.value;renderHistory()});
   box.querySelectorAll('[data-presence-delete-index]').forEach(b=>b.onclick=async ()=>{
    if(busy||!confirm('Ta bort den här närvaroreflektionen?'))return;
    const index=Number(b.dataset.presenceDeleteIndex);
    if(!tx){const list=load();if(Number.isInteger(index)&&index>=0&&index<list.length){list.splice(index,1);save(list)}renderHistory();return}
    try{
     if(!identity()||displayedOwner!==identity()||displayedRaw!==tx.get(KEY))throw Error('Historiken har ändrats. Öppna den igen innan du tar bort något.');
     busy=true;await tx.mutatePresence({action:'delete',index},tx.capture(KEY));refresh();
    }catch(e){if(displayedOwner!==identity())refresh();else{let msg=box.querySelector('[data-presence-history-status]');if(!msg){msg=document.createElement('p');msg.dataset.presenceHistoryStatus='1';msg.setAttribute('role','status');box.prepend(msg)}msg.textContent=e.message||'Reflektionen kunde inte tas bort.'}}
    finally{busy=false}
   })
  }
  if(tx){
   currentView={element:s,refresh};
   for(const event of ['malix-transactional-updated','malix-cloud-updated','malix-account-data-ready'])document.addEventListener(event,refresh);
   window.addEventListener('focus',refresh);
   document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh()});
   setInterval(refresh,30000);refresh();
  }else renderHistory();
  s.querySelectorAll('[data-presence]').forEach(b=>b.addEventListener('click',async e=>{e.preventDefault();e.stopPropagation();if(tx&&(busy||!identity())){refresh();return}const x=exercises[+b.dataset.presence],box=s.querySelector('#presenceExercise');box.dataset.exercise=x[1];box.dataset.feel='';if(tx)exerciseOwner=identity();s.querySelectorAll('[data-presence]').forEach(q=>q.classList.toggle('selected',q===b));box.innerHTML=`<p class="eyebrow">${x[0]} En liten stund</p><h3>${x[1]}</h3><p>${x[2]}</p><hr><h3>Hur är det för mig just nu?</h3><p class="note">Stanna kvar ett ögonblick efter övningen. Du behöver inte hitta något särskilt.</p><div class="chips"><button type="button" data-feel="Lugnare">Lugnare</button><button type="button" data-feel="Annorlunda">Annorlunda</button><button type="button" data-feel="Ungefär samma">Ungefär samma</button><button type="button" data-feel="Mer orolig">Mer orolig</button><button type="button" data-feel="Vet inte">Vet inte</button></div><label style="display:block;margin-top:14px">Vad märkte jag?<textarea id="presenceNotice" rows="3" placeholder="Kanske något i kroppen, en tanke, en känsla, ett ljud eller något helt annat …"></textarea></label><label style="display:block;margin-top:12px">Hur mår jag? Vad känner jag?<textarea id="presenceFeeling" rows="3" placeholder="Några ord räcker. Du kan också lämna det tomt."></textarea></label><button type="button" class="primary" id="savePresence">Spara min reflektion</button><div class="panel calm" id="presenceStatus" style="display:none;margin-top:12px"></div><p class="note">Det finns inget rätt svar. Övningen handlade bara om att vara här en liten stund.</p>`;box.querySelectorAll('[data-feel]').forEach(f=>f.onclick=()=>{box.dataset.feel=f.dataset.feel;box.querySelectorAll('[data-feel]').forEach(q=>q.classList.toggle('selected',q===f))});const saveButton=box.querySelector('#savePresence'),origin=exerciseOwner;
   saveButton.onclick=async ()=>{
    if(saveButton.disabled||busy)return;
    const record={exercise:x[1],feel:box.dataset.feel,notice:box.querySelector('#presenceNotice').value.trim(),feeling:box.querySelector('#presenceFeeling').value.trim()};
    if(tx){
     if(!origin||origin!==identity()){refresh();return}
     busy=true;saveButton.disabled=true;
     try{await tx.mutatePresence({action:'add',...record},tx.capture(KEY));if(origin!==identity()||!saveButton.isConnected){refresh();return}}
     catch(e){if(origin!==identity()){refresh();return}status(box,e.message||'Reflektionen kunde inte sparas. Din text finns kvar.');saveButton.disabled=false;return}
     finally{busy=false}
    }else{const a=load();a.unshift({id:'presence-'+Date.now(),date:new Date().toISOString(),...record});save(a)}
    const el=box.querySelector('#presenceStatus');el.style.display='block';el.innerHTML='<strong>✓ Reflektionen är sparad.</strong><p class="note">Du behöver inte göra något mer med den nu.</p>';saveButton.disabled=true;saveButton.textContent='✓ Sparad';
    if(tx)refresh();else renderHistory();
   };
   if(tx){
    busy=true;saveButton.disabled=true;
    try{await tx.mutatePresence({action:'done',exercise:x[1]},tx.capture(DONE))}
    catch(e){if(origin===identity()&&saveButton.isConnected)status(box,'Övningen kunde inte registreras. Du kan fortfarande välja att spara en reflektion.');else refresh()}
    finally{busy=false;if(origin===identity()&&saveButton.isConnected)saveButton.disabled=false}
   }}))
 }
 setTimeout(init,100);document.addEventListener('click',e=>{if(e.target.closest('[data-care="careRecoverHub"]'))setTimeout(init,50)},true)
})();