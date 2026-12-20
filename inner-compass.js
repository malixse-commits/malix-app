(()=>{
 const tx=window.malixActiveStorage;
 const KEY='malix-inner-compass-v1',DAYKEY='malix-daily-compass-v2';
 let editingId=null,pendingSystemId=null;
 const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
 const read=()=>readKey(KEY);
 const save=x=>localStorage.setItem(KEY,JSON.stringify(x));
 const readDaily=()=>readKey(DAYKEY);
 function readKey(key){
  if(tx){const raw=tx.get(key),v=raw===null?{}:JSON.parse(raw);if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Sparade kompassuppgifter kunde inte läsas.');return v}
  try{return JSON.parse(localStorage.getItem(key)||'{}')}catch{return{}}
 }
 const saveDaily=x=>localStorage.setItem(DAYKEY,JSON.stringify(x));
 const safe=s=>String(s||'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
 const show=id=>{document.querySelectorAll('main > .view').forEach(v=>v.classList.remove('active-view'));document.querySelector('#'+id)?.classList.add('active-view');window.scrollTo({top:0,behavior:'smooth'})};
 function addView(id,html){let v=document.querySelector('#'+id);if(!v){v=document.createElement('section');v.id=id;v.className='view';document.querySelector('main')?.appendChild(v)}v.innerHTML=html;return v}
 function circleLabel(c){return c==='green'?'🟢 Grön – trygghet och ro':c==='blue'?'🔵 Blå – driv och utforskande':c==='red'?'🔴 Röd – hot och skydd':'⚪ Inget system valt'}
 function dayEntries(d=today()){const raw=read()[d];if(!raw)return[];if(Array.isArray(raw))return raw;if(typeof raw==='object')return[{...raw,id:raw.id||('legacy-'+d),savedAt:raw.savedAt||new Date(d+'T12:00:00').toISOString()}];return[]}
 function writeDay(entries,d=today()){const all=read();all[d]=entries;save(all);document.dispatchEvent(new CustomEvent('malix-compass-updated',{detail:{date:d,entries}}))}
 function clearForm(){editingId=null;['compassCircle','compassWhy','compassNotice','compassNeed','compassCompassion','compassTakeaway'].forEach(id=>{const e=document.getElementById(id);if(e)e.value=''});const b=document.querySelector('#saveCompass');if(b)b.textContent='Spara min avstämning';const cancel=document.querySelector('#cancelCompassEdit');if(cancel)cancel.hidden=true}
 function renderSystemPrompt(){const box=document.querySelector('#compassShiftPrompt');if(!box)return;if(!pendingSystemId){box.hidden=true;box.innerHTML='';return}const entry=dayEntries().find(x=>x.id===pendingSystemId);if(!entry){pendingSystemId=null;box.hidden=true;box.innerHTML='';return}const r=entry.systemReflection||{};box.hidden=false;box.innerHTML=`<p class="eyebrow">🌿 Vill du stanna kvar lite?</p><label><strong>När du ser det du har skrivit – är det något mer du upptäcker om dig själv?</strong><span class="note">Det behöver inte vara något stort. Det är också helt okej om inget mer kommer just nu.</span><textarea id="compassDeeper" rows="4" placeholder="Skriv om du vill">${safe(r.deeper||r.noticed||'')}</textarea></label><button type="button" class="primary" id="saveCompassDepth" style="margin-top:14px">Spara</button><button type="button" class="secondary" id="skipCompassDepth" style="margin-top:14px">Inte nu</button>`}
 function systemReflectionHtml(x){const r=x.systemReflection;if(!r)return'';const deeper=r.deeper||r.noticed||r.understandingText||'';if(!deeper)return'';return `<div class="note" style="margin-top:10px"><strong>🌿 Min fördjupning</strong><br>${safe(deeper)}</div>`}
 function renderDailyCompass(entries){
   const box=document.querySelector('#dailyCompassProcess');if(!box)return;const all=readDaily(),saved=all[today()]||{};
   if(!entries.length){box.innerHTML='<p class="note">När du har gjort en avstämning idag kan du komma tillbaka och se dagen samlad här.</p>';return}
   box.innerHTML=`<h3>Reflektera över dagen</h3><label><strong>När du ser dagens avstämningar tillsammans – är det något du lägger märke till?</strong><textarea id="dailyCompassNoticedToday" rows="3" placeholder="Skriv om du vill">${safe(saved.noticedToday||'')}</textarea></label><label style="margin-top:14px"><strong>Är det något du vill ta med dig från idag?</strong><textarea id="dailyCompassTakeWithMe" rows="3" placeholder="Skriv om du vill">${safe(saved.takeWithMe||'')}</textarea></label><button type="button" class="secondary" id="saveDailyCompassReflection">Spara min reflektion</button>`;
 }
 function renderToday(){const list=document.querySelector('#compassTodayList');if(!list)return;const entries=dayEntries().slice().sort((a,b)=>new Date(a.savedAt)-new Date(b.savedAt));const summary=document.querySelector('#compassDaySummary');if(summary)summary.textContent=entries.length?`Du gjorde ${entries.length} avstämning${entries.length===1?'':'ar'} idag.`:'Ingen avstämning sparad idag ännu.';if(!entries.length){list.innerHTML='<p class="note">När du sparar en avstämning visas den här. Du kan komma tillbaka flera gånger under dagen.</p>';renderDailyCompass([]);renderSystemPrompt();return}list.innerHTML=entries.map(x=>{const t=x.savedAt?new Date(x.savedAt).toLocaleTimeString('sv-SE',{hour:'2-digit',minute:'2-digit'}):'';return `<details class="panel calm compass-entry"><summary><strong>${safe(t)} · ${circleLabel(x.circle)}</strong>${x.why?`<br><span class="note compass-entry-preview">${safe(x.why)}</span>`:''}</summary><div style="margin-top:12px">${x.why?`<p><strong>Vad händer just nu?</strong><br>${safe(x.why)}</p>`:''}${x.notice?`<p><strong>Vad märker jag?</strong><br>${safe(x.notice)}</p>`:''}${x.need?`<p><strong>Vad behöver jag just nu?</strong><br>${safe(x.need)}</p>`:''}${x.compassion?`<p><strong>Hur kan jag möta mig själv med lite mer förståelse?</strong><br>${safe(x.compassion)}</p>`:''}${x.takeaway?`<p><strong>🌱 Är det något jag vill ta med mig från den här stunden?</strong><br>${safe(x.takeaway)}</p>`:''}${systemReflectionHtml(x)}<div class="chips"><button class="secondary" data-compass-edit="${safe(x.id)}">Ändra</button><button class="secondary" data-compass-deepen="${safe(x.id)}">Fördjupa</button><button class="secondary" data-compass-delete="${safe(x.id)}">Ta bort</button></div></div></details>`}).join('');renderDailyCompass(entries);renderSystemPrompt()}
 function loadEntry(id){const x=dayEntries().find(e=>e.id===id);if(!x)return;editingId=id;pendingSystemId=null;renderSystemPrompt();Object.entries({compassCircle:x.circle,compassWhy:x.why,compassNotice:x.notice,compassNeed:x.need,compassCompassion:x.compassion,compassTakeaway:x.takeaway}).forEach(([field,v])=>{const e=document.getElementById(field);if(e)e.value=v||''});document.querySelector('#saveCompass').textContent='Spara ändringen';document.querySelector('#cancelCompassEdit').hidden=false;document.querySelector('#compassReflect')?.scrollIntoView({behavior:'smooth',block:'start'})}
 function init(){const home=document.querySelector('#home'),grid=home?.querySelector('.calm-main-grid');if(!home||!grid)return setTimeout(init,250);if(!grid.querySelector('[data-calm-open="compassHub"]'))grid.insertAdjacentHTML('beforeend','<button type="button" class="choice-card" data-calm-open="compassHub"><span>🌿</span><strong>Min inre kompass</strong><small>Compassion, cirklar och reflektion.</small></button>');addView('compassHub',`<button class="back" data-compass-home>← Hem</button><p class="eyebrow">Compassion i vardagen</p><h2>🌿 Min inre kompass</h2><p class="subtitle">Färgerna hjälper dig att lägga märke till vad som händer. Syftet är att förstå dig själv bättre – inte att hitta rätt färg.</p><div class="choice-grid"><button class="choice-card" data-compass-open="compassAbout"><span>🌿</span><strong>Vad är compassion?</strong></button><button class="choice-card" data-compass-open="compassCircles"><span>🟢 🔵 🔴</span><strong>Mina tre cirklar</strong></button><button class="choice-card" data-compass-open="compassReflect"><span>💚</span><strong>Stanna upp en stund</strong></button></div>`);addView('compassAbout',`<button class="back" data-compass-back>← Min inre kompass</button><h2>🌿 Vad är compassion?</h2><p>Compassion handlar om att våga lägga märke till det som händer, stanna kvar tillräckligt länge för att förstå mer och sedan försöka möta situationen på ett hjälpsamt sätt.</p><p>Det betyder inte att du måste få bort en känsla eller tänka positivt. En reaktion kan bära information om vad som är viktigt, svårt, hotande, lockande eller tryggt för dig.</p><p class="note"><strong>Jag märker → jag undersöker → jag förstår mer → jag kan välja hur jag vill agera.</strong></p>`);addView('compassCircles',`<button class="back" data-compass-back>← Min inre kompass</button><h2>🟢 🔵 🔴 Mina tre cirklar</h2><p><strong>Färgerna är en karta – inte ett facit.</strong> Flera system kan vara aktiva samtidigt och inget system är bättre än något annat.</p><p>🔴 kan hjälpa dig undersöka vad du reagerar på eller försöker skydda dig från.<br>🔵 kan hjälpa dig undersöka vad som väcker driv och nyfikenhet, och när driv börjar kännas som press.<br>🟢 kan hjälpa dig undersöka vad som skapar trygghet, lugn och återhämtning.</p>`);addView('compassReflect',`<button class="back" data-compass-back>← Min inre kompass</button><h2>💚 Stanna upp en stund</h2><section class="panel"><label><strong>1. Vad händer just nu?</strong><span class="note">Vad gjorde att du stannade upp just nu?</span><textarea id="compassWhy"></textarea></label><label><strong>2. Vad märker du?</strong><span class="note">I kroppen, tankarna, känslorna eller impulserna.</span><textarea id="compassNotice"></textarea></label><label><strong>3. Vad behöver du just nu?</strong><textarea id="compassNeed"></textarea></label><label><strong>4. Hur kan du möta dig själv med lite mer förståelse?</strong><textarea id="compassCompassion"></textarea></label><label><strong>5. Är det något du vill ta med dig från den här stunden?</strong><span class="note">Det kan vara något du märkte, något som hjälpte eller något du vill komma ihåg. Du kan hoppa över frågan.</span><textarea id="compassTakeaway" rows="3" placeholder="Skriv om du vill"></textarea></label><label><strong>Vilket system känner du mest igen i det du just beskrev?</strong><span class="note">Färgen är ett sätt att sammanfatta det du märkt – inte ett facit.</span><select id="compassCircle"><option value="">Jag vet inte / vill inte välja</option><option value="green">🟢 Grön – trygghet och ro</option><option value="blue">🔵 Blå – driv och utforskande</option><option value="red">🔴 Röd – hot och skydd</option></select></label><button class="primary" id="saveCompass">Spara min avstämning</button> <button class="secondary" id="cancelCompassEdit" hidden>Avbryt ändring</button><p id="compassStatus" class="status"></p></section><section class="panel calm" id="compassShiftPrompt" hidden></section><details class="panel calm" style="margin-top:18px"><summary><strong>🧭 Dagens avstämningar →</strong></summary><div style="margin-top:12px"><p class="eyebrow">Dagens kompass</p><p id="compassDaySummary" class="note"></p><h3>Mina avstämningar idag</h3><div id="compassTodayList" class="recipe-grid"></div><div id="dailyCompassProcess" class="panel" style="margin:14px 0"></div></div></details>`);if(tx){wireTransactional();refreshCompass(true)}else{wire();clearForm();renderToday()}}
 function wire(){document.addEventListener('click',e=>{const open=e.target.closest('[data-compass-open]');if(open){show(open.dataset.compassOpen);if(open.dataset.compassOpen==='compassReflect'){clearForm();renderToday()}return}if(e.target.closest('[data-compass-back]')){show('compassHub');return}if(e.target.closest('[data-compass-home]')){show('home');return}if(e.target.closest('#saveDailyCompassReflection')){const all=readDaily();all[today()]={...(all[today()]||{}),noticedToday:document.querySelector('#dailyCompassNoticedToday')?.value.trim()||'',takeWithMe:document.querySelector('#dailyCompassTakeWithMe')?.value.trim()||'',updatedAt:new Date().toISOString()};saveDaily(all);renderDailyCompass(dayEntries());return}if(e.target.closest('#saveCompassDepth')){if(!pendingSystemId)return;const entries=dayEntries().map(x=>x.id===pendingSystemId?{...x,systemReflection:{...(x.systemReflection||{}),deeper:document.querySelector('#compassDeeper')?.value.trim()||'',answeredAt:new Date().toISOString()}}:x);writeDay(entries);pendingSystemId=null;renderToday();return}if(e.target.closest('#skipCompassDepth')){pendingSystemId=null;renderSystemPrompt();return}const deepen=e.target.closest('[data-compass-deepen]');if(deepen){pendingSystemId=deepen.dataset.compassDeepen;renderSystemPrompt();document.querySelector('#compassShiftPrompt')?.scrollIntoView({behavior:'smooth',block:'start'});return}const edit=e.target.closest('[data-compass-edit]');if(edit){loadEntry(edit.dataset.compassEdit);return}const del=e.target.closest('[data-compass-delete]');if(del){if(confirm('Ta bort den här avstämningen?')){writeDay(dayEntries().filter(x=>x.id!==del.dataset.compassDelete));renderToday()}return}if(e.target.closest('#cancelCompassEdit')){clearForm();return}if(e.target.closest('#saveCompass')){const entry={circle:document.querySelector('#compassCircle')?.value||'',why:document.querySelector('#compassWhy')?.value.trim()||'',notice:document.querySelector('#compassNotice')?.value.trim()||'',need:document.querySelector('#compassNeed')?.value.trim()||'',compassion:document.querySelector('#compassCompassion')?.value.trim()||'',takeaway:document.querySelector('#compassTakeaway')?.value.trim()||''};if(!Object.values(entry).some(Boolean))return;let entries=dayEntries();if(editingId)entries=entries.map(x=>x.id===editingId?{...x,...entry,editedAt:new Date().toISOString()}:x);else{const savedId='compass-'+Date.now();entries.push({...entry,id:savedId,savedAt:new Date().toISOString(),systemReflection:{}})}writeDay(entries);pendingSystemId=null;clearForm();renderToday();return}},true);document.addEventListener('malix-cloud-updated',renderToday)}
 // Isolated transactional app only. A view token binds a draft to the
 // verified session and exact values it displayed. Never fall back to legacy.
 let view=null,busy=false,lastValues=null;
 const fields={circle:'compassCircle',why:'compassWhy',notice:'compassNotice',need:'compassNeed',compassion:'compassCompassion',takeaway:'compassTakeaway'};
 const value=id=>document.getElementById(id)?.value||'';
 const fieldValues=()=>Object.fromEntries(Object.entries(fields).map(([k,id])=>[k,value(id).trim()]));
 const inputValues=()=>[...Object.values(fields),'dailyCompassNoticedToday','dailyCompassTakeWithMe','compassDeeper'].map(value);
 const identity=()=>tx.ready()?tx.sessionIdentity():null;
 const status=msg=>{const el=document.querySelector('#compassStatus');if(el)el.textContent=msg};
 function eraseView(){
  view=null;lastValues=null;pendingSystemId=null;clearForm();
  for(const id of ['compassTodayList','dailyCompassProcess','compassShiftPrompt','compassDaySummary']){
   const el=document.getElementById(id);if(el)el.replaceChildren();
  }
  const prompt=document.querySelector('#compassShiftPrompt');if(prompt)prompt.hidden=true;
  const saveButton=document.querySelector('#saveCompass');if(saveButton)saveButton.disabled=true;
 }
 function refreshCompass(force=false){
  const owner=identity();
  if(!owner){eraseView();status('Kompassuppgifterna kan inte visas just nu.');return}
  if(view&&owner!==view.owner){eraseView();force=true}
  if(busy&&!force)return;
  try{
   const next={owner,date:today(),entries:tx.get(KEY),daily:tx.get(DAYKEY)};
   if(!force&&view&&JSON.stringify(view)===JSON.stringify(next))return;
   if(!force&&view&&(editingId||pendingSystemId||JSON.stringify(inputValues())!==JSON.stringify(lastValues))){
    status('Kompassuppgifterna har ändrats. Din text finns kvar. Öppna avstämningen igen innan du sparar.');return;
   }
   // Verify both reads before painting any personal data.
   read();readDaily();
   view=next;renderToday();lastValues=inputValues();
   document.querySelector('#saveCompass').disabled=false;status('');
  }catch{eraseView();status('Sparade kompassuppgifter kunde inte läsas. Inga uppgifter ändrades.')}
 }
 function currentView(key){
  if(!view||view.owner!==identity()||view.date!==today()||tx.get(KEY)!==view.entries||tx.get(DAYKEY)!==view.daily)throw Error('Kompassuppgifterna har ändrats eller kontot är inte redo. Din text finns kvar.');
  return tx.capture(key);
 }
 async function mutate(op){
  if(busy)return;
  const origin=view;
  try{
   const key=op.action==='daily'?DAYKEY:KEY,t=currentView(key);
   const submitted=inputValues(),baseline=lastValues?.slice();
   busy=true;
   await tx.mutateCompass(origin.date,op,t);
   if(origin.owner!==identity()){refreshCompass(true);return}
   const after=inputValues();
   if(op.action==='add'||op.action==='edit'){clearForm();pendingSystemId=null}
   if(op.action==='deepen')pendingSystemId=null;
   if(op.action==='delete'){if(editingId===op.id)clearForm();if(pendingSystemId===op.id)pendingSystemId=null}
   refreshCompass(true);
   // A reflection in another field must not be discarded by our redraw.
   const ids=[...Object.values(fields),'dailyCompassNoticedToday','dailyCompassTakeWithMe','compassDeeper'];
   for(let i=0;i<ids.length;i++){
    const isMain=i<6,isDaily=i===6||i===7,belongs=isMain?['add','edit'].includes(op.action):isDaily?op.action==='daily':op.action==='deepen';
    if((!belongs&&submitted[i]!==baseline?.[i])||after[i]!==submitted[i]){
     const el=document.getElementById(ids[i]);if(el&&(!belongs||after[i]!==submitted[i]))el.value=after[i];
    }
   }
   status('Sparat.');
   document.dispatchEvent(new CustomEvent('malix-compass-updated',{detail:{date:origin.date,entries:dayEntries()}}));
  }catch(e){if(!identity()||origin?.owner!==identity())refreshCompass(true);else status(e?.message||'Uppgifterna kunde inte sparas. Din text finns kvar.')}
  finally{busy=false}
 }
 function wireTransactional(){
  document.addEventListener('click',e=>{
   const open=e.target.closest('[data-compass-open]');
   if(open){show(open.dataset.compassOpen);if(open.dataset.compassOpen==='compassReflect'){clearForm();pendingSystemId=null;refreshCompass(true)}return}
   if(e.target.closest('[data-compass-back]')){show('compassHub');return}
   if(e.target.closest('[data-compass-home]')){show('home');return}
   if(!document.querySelector('#compassReflect')?.contains(e.target)||busy||!identity())return;
   try{
    if(e.target.closest('#cancelCompassEdit')){clearForm();refreshCompass(true);return}
    if(e.target.closest('#skipCompassDepth')){pendingSystemId=null;renderSystemPrompt();return}
    if(e.target.closest('#saveDailyCompassReflection')){mutate({action:'daily',noticedToday:value('dailyCompassNoticedToday').trim(),takeWithMe:value('dailyCompassTakeWithMe').trim()});return}
    if(e.target.closest('#saveCompassDepth')){if(pendingSystemId)mutate({action:'deepen',id:pendingSystemId,deeper:value('compassDeeper').trim()});return}
    if(e.target.closest('#saveCompass')){const v=fieldValues();if(Object.values(v).some(Boolean))mutate({action:editingId?'edit':'add',id:editingId,fields:v});return}
    const edit=e.target.closest('[data-compass-edit]'),deepen=e.target.closest('[data-compass-deepen]'),del=e.target.closest('[data-compass-delete]');
    if(edit||deepen||del)currentView(KEY);
    if(edit){loadEntry(edit.dataset.compassEdit);return}
    if(deepen){pendingSystemId=deepen.dataset.compassDeepen;renderSystemPrompt();document.querySelector('#compassShiftPrompt')?.scrollIntoView({behavior:'smooth',block:'start'});return}
    if(del&&confirm('Ta bort den här avstämningen?'))mutate({action:'delete',id:del.dataset.compassDelete});
   }catch(e){status(e.message)}
  },true);
  for(const event of ['malix-transactional-updated','malix-cloud-updated','malix-account-data-ready'])document.addEventListener(event,()=>refreshCompass());
  window.addEventListener('focus',()=>refreshCompass());
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refreshCompass()});
  setInterval(()=>refreshCompass(),30000);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();