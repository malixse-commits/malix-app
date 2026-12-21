(() => {
 const KEY='malix-sleep-reflection-v1',tx=window.malixActiveStorage;
 let currentView=null;
 const load=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'[]')}catch{return []}},save=a=>localStorage.setItem(KEY,JSON.stringify(a));
 const dayKey=d=>{const x=new Date(d);return Number.isNaN(x.getTime())?'':`${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`};
 const today=()=>dayKey(new Date());
 const style=document.createElement('style');style.textContent='#careSleep .chips button{cursor:pointer;position:relative;z-index:2}#careSleep .chips button.selected{outline:3px solid currentColor;outline-offset:2px;font-weight:700;transform:translateY(-1px)}#careSleep .chips button.selected::before{content:"✓ ";font-weight:800}#careSleep .dream-material-link{display:inline-block;margin-top:8px;font-weight:700}#careSleep .sleep-delete{margin-top:8px}';document.head.appendChild(style);
 function init(){const hub=document.querySelector('#careRecoverHub');if(!hub)return;let btn=hub.querySelector('[data-care="careSleep"]');if(!btn){const grid=hub.querySelector('.choice-grid');if(!grid)return;btn=document.createElement('button');btn.type='button';btn.className='choice-card';btn.dataset.care='careSleep';btn.innerHTML='<span>😴</span><strong>Min sömn</strong><small>Hur var natten, hur känns kroppen och vad behöver jag idag?</small>';grid.appendChild(btn)}let s=document.querySelector('#careSleep');if(!s){s=document.createElement('section');s.id='careSleep';s.className='view';document.querySelector('main').appendChild(s)}if(tx&&currentView?.element===s){currentView.refresh();return}if(!tx&&s.classList.contains('active-view')&&s.querySelector('#saveSleep'))return;s.innerHTML=`<button class="back" type="button" data-sleep-back>← Återhämtning</button><p class="eyebrow">En sak i taget</p><h2>😴 Min sömn</h2><p class="subtitle">Inte för att bedöma natten. Bara för att lägga märke till hur du har det idag.</p><section class="panel calm"><h3>Hur känns det när jag vaknar?</h3><div class="chips" data-sleep-group="wake"><button type="button">Utvilad</button><button type="button">Okej</button><button type="button">Trött</button><button type="button">Väldigt trött</button></div><h3>Hur upplevde jag natten?</h3><div class="chips" data-sleep-group="night"><button type="button">Lugn</button><button type="button">Orolig</button><button type="button">Vaknade flera gånger</button><button type="button">Svårt att somna</button><button type="button">Vet inte</button></div><label>Vad märker jag i kroppen just nu?<textarea id="sleepBody" rows="2" placeholder="Frivilligt – några ord räcker"></textarea></label></section><section class="panel calm" style="margin-top:16px"><h3>🌙 Minns du någon dröm från natten?</h3><div class="chips" data-sleep-group="dream"><button type="button">Ja</button><button type="button">Lite grann</button><button type="button">Nej</button></div><div id="dreamWords" style="display:none;margin-top:12px"><label>Skriv några ord innan drömmen försvinner<textarea id="sleepDream" rows="3" placeholder="Vad minns du? Vilken känsla stannade kvar?"></textarea></label><p class="note"><strong>📖 Vill du utforska drömmen vidare?</strong><br>Du kan fortsätta med en compassionfokuserad drömreflektion utan att leta efter ett facit på vad drömmen betyder.</p><a class="dream-material-link" href="https://malix.se/samtal-online/compassionfokuserad-terapi-cft/dromreflektion-med-compassion/" target="_blank" rel="noopener">Fortsätt med Drömreflektion med compassion →</a></div></section><section class="panel calm" style="margin-top:16px"><h3>🌿 En mjuk tanke</h3><p>En dålig natt behöver inte bestämma hur hela dagen blir. <strong>Vad behöver du idag efter den natt du haft?</strong></p><textarea id="sleepNeed" rows="2" placeholder="Kanske frisk luft, vila, rörelse, stillhet …"></textarea><button class="primary" id="saveSleep" type="button">Spara morgonreflektionen</button><p id="sleepStatus" class="status"></p></section><div id="sleepHistory" class="recipe-grid" style="margin-top:18px"></div>`;
 if(tx){mountTransactional(s,btn);return}
 let state={wake:'',night:'',dream:''};s.addEventListener('click',e=>{const del=e.target.closest('[data-sleep-delete]');if(del){e.preventDefault();const index=Number(del.dataset.sleepDelete),a=load();if(Number.isInteger(index)&&a[index]){a.splice(index,1);save(a);s.querySelector('#sleepStatus').textContent='Morgonreflektionen är borttagen.';render()}return}const b=e.target.closest('[data-sleep-group] button');if(!b)return;e.preventDefault();e.stopPropagation();const g=b.closest('[data-sleep-group]'),key=g.dataset.sleepGroup;state[key]=b.textContent.trim();g.querySelectorAll('button').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',x===b?'true':'false')});if(key==='dream')s.querySelector('#dreamWords').style.display=state.dream==='Nej'?'none':'block'});
 s.querySelector('#saveSleep').onclick=()=>{const a=load(),existing=a.findIndex(x=>dayKey(x.date)===today());if(existing!==-1){s.querySelector('#sleepStatus').textContent='Dagens morgonreflektion är redan sparad. Ta bort den nedan om du vill göra om den.';return}const entry={date:new Date().toISOString(),...state,body:s.querySelector('#sleepBody').value.trim(),dreamText:s.querySelector('#sleepDream').value.trim(),need:s.querySelector('#sleepNeed').value.trim()};a.unshift(entry);save(a);s.querySelector('#sleepStatus').textContent='Sparat för idag. Nu får du möta dagen utifrån hur du faktiskt har det.';render()};function render(){const box=s.querySelector('#sleepHistory'),all=load(),a=all.slice(0,7);box.innerHTML=a.length?'<h3>Mina senaste morgnar</h3>'+a.map((x,i)=>`<article class="recipe-card"><p class="eyebrow">${new Date(x.date).toLocaleDateString('sv-SE')}</p><p><strong>${x.wake||'Ingen skattning'}</strong>${x.night?' · '+x.night:''}</p>${x.need?`<p class="note">Behov idag: ${x.need.replace(/[<>]/g,'')}</p>`:''}<button type="button" class="secondary sleep-delete" data-sleep-delete="${i}">Ta bort</button></article>`).join(''):'';const hasToday=all.some(x=>dayKey(x.date)===today()),saveBtn=s.querySelector('#saveSleep');saveBtn.disabled=hasToday;saveBtn.textContent=hasToday?'Dagens morgonreflektion är sparad':'Spara morgonreflektionen'}render();btn.onclick=e=>{e.preventDefault();e.stopPropagation();document.querySelectorAll('main > .view').forEach(v=>v.classList.remove('active-view'));s.classList.add('active-view');window.scrollTo({top:0,behavior:'smooth'})};s.querySelector('[data-sleep-back]').onclick=e=>{e.preventDefault();document.querySelectorAll('main > .view').forEach(v=>v.classList.remove('active-view'));document.querySelector('#careRecoverHub')?.classList.add('active-view')}}
 function mountTransactional(s,btn){
  let state={wake:'',night:'',dream:''},owner=null,busy=false,shownRaw,shownOwner=null,shownDay=null;
  const box=s.querySelector('#sleepHistory'),status=s.querySelector('#sleepStatus'),button=s.querySelector('#saveSleep');
  const identity=()=>tx.ready()?tx.sessionIdentity():null;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function clearPrivate(){
   state={wake:'',night:'',dream:''};shownRaw=undefined;shownOwner=null;shownDay=null;
   s.querySelectorAll('textarea').forEach(x=>x.value='');
   s.querySelectorAll('[data-sleep-group] button').forEach(x=>{x.classList.remove('selected');x.setAttribute('aria-pressed','false')});
   s.querySelector('#dreamWords').style.display='none';status.textContent='';box.replaceChildren();
  }
  function refresh(force=false){
   const next=identity();
   if(next!==owner){clearPrivate();owner=next}
   if(!next){box.textContent='Sömnuppgifterna kan inte visas just nu.';button.disabled=true;button.textContent='Spara morgonreflektionen';return}
   try{
    const raw=tx.get(KEY),all=raw===null?[]:JSON.parse(raw),day=today();
    if(!Array.isArray(all)||!all.every(x=>x&&typeof x==='object'&&!Array.isArray(x)))throw Error('invalid-shape');
    if(force||raw!==shownRaw||shownOwner!==next||day!==shownDay){
     shownRaw=raw;shownOwner=next;shownDay=day;
     const a=all.slice(0,7);
     box.innerHTML=a.length?'<h3>Mina senaste morgnar</h3>'+a.map((x,i)=>`<article class="recipe-card"><p class="eyebrow">${esc(new Date(x.date).toLocaleDateString('sv-SE'))}</p><p><strong>${esc(x.wake||'Ingen skattning')}</strong>${x.night?' · '+esc(x.night):''}</p>${x.need?`<p class="note">Behov idag: ${esc(x.need)}</p>`:''}<button type="button" class="secondary sleep-delete" data-sleep-delete="${i}">Ta bort</button></article>`).join(''):'';
     for(const del of box.querySelectorAll('[data-sleep-delete]'))del.onclick=()=>mutate({action:'delete',index:Number(del.dataset.sleepDelete)},raw,next,del);
    }
    const hasToday=all.some(x=>dayKey(x.date)===day);
    button.disabled=busy||hasToday;button.textContent=hasToday?'Dagens morgonreflektion är sparad':'Spara morgonreflektionen';
    box.querySelectorAll('[data-sleep-delete]').forEach(x=>x.disabled=busy);
   }catch{
    shownRaw=undefined;shownOwner=null;box.textContent='Sparade sömnuppgifter kunde inte läsas. Inga uppgifter ändrades.';button.disabled=true;button.textContent='Spara morgonreflektionen';
   }
  }
  async function mutate(op,displayedRaw,displayedOwner,trigger){
   if(busy)return;
   const origin=identity();if(!origin){refresh();return}
   busy=true;button.disabled=true;if(trigger)trigger.disabled=true;
   try{
    const expected=tx.capture(KEY);
    if(op.action==='delete'&&(origin!==displayedOwner||expected.raw!==displayedRaw))throw Error('Historiken har ändrats. Öppna den igen innan du tar bort något.');
    await tx.mutateSleep(op,expected);
    if(origin===identity())status.textContent=op.action==='delete'?'Morgonreflektionen är borttagen.':'Sparat för idag. Nu får du möta dagen utifrån hur du faktiskt har det.';
   }catch(e){if(origin===identity())status.textContent=e.message||'Uppgifterna kunde inte sparas. Din text finns kvar.'}
   finally{busy=false;if(trigger)trigger.disabled=false;refresh()}
  }
  s.addEventListener('click',e=>{
   const b=e.target.closest('[data-sleep-group] button');if(!b)return;
   e.preventDefault();e.stopPropagation();if(busy||!identity()){refresh();return}
   const g=b.closest('[data-sleep-group]'),key=g.dataset.sleepGroup;state[key]=b.textContent.trim();
   g.querySelectorAll('button').forEach(x=>{x.classList.toggle('selected',x===b);x.setAttribute('aria-pressed',x===b?'true':'false')});
   if(key==='dream')s.querySelector('#dreamWords').style.display=state.dream==='Nej'?'none':'block';
  });
  button.onclick=()=>{if(button.disabled||busy)return;return mutate({action:'add',...state,body:s.querySelector('#sleepBody').value.trim(),dreamText:s.querySelector('#sleepDream').value.trim(),need:s.querySelector('#sleepNeed').value.trim()},null,null,button)};
  btn.onclick=e=>{e.preventDefault();e.stopPropagation();refresh();document.querySelectorAll('main > .view').forEach(v=>v.classList.remove('active-view'));s.classList.add('active-view');window.scrollTo({top:0,behavior:'smooth'})};
  s.querySelector('[data-sleep-back]').onclick=e=>{e.preventDefault();document.querySelectorAll('main > .view').forEach(v=>v.classList.remove('active-view'));document.querySelector('#careRecoverHub')?.classList.add('active-view')};
  currentView={element:s,refresh};
  for(const event of ['malix-transactional-updated','malix-cloud-updated','malix-account-data-ready'])document.addEventListener(event,()=>refresh());
  window.addEventListener('focus',()=>refresh());document.addEventListener('visibilitychange',()=>refresh());setInterval(()=>refresh(),30000);refresh();
 }
 setTimeout(init,120);document.addEventListener('click',e=>{if(e.target.closest('[data-care="careRecoverHub"]')){if(tx)setTimeout(init,50);else init()}},true)
})();