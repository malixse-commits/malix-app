(() => {
  'use strict';
  const transactional=window.malixActiveStorage,store=transactional||window.malixFoodStorage,DAY='malix-my-day-v1',MEALS='malix-meals',LEGACY='malix-reflection-diary-v2';
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const key=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const valid=k=>typeof k==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(k)&&key(new Date(k+'T12:00:00'))===k;
  const mealKey=m=>{if(!m.date)return null;const k=window.malixMealDateKey?.(m)||key(new Date(m.date));return valid(k)?k:null};
  const label=k=>new Date(k+'T12:00:00').toLocaleDateString('sv-SE',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const shift=(k,n)=>{const d=new Date(k+'T12:00:00');d.setDate(d.getDate()+n);return key(d)};
  const monday=k=>shift(k,-(new Date(k+'T12:00:00').getDay()+6)%7);
  const fields={liked:'Vad tyckte jag om idag?',pleasant:'Var det något som gjorde matstunden trevlig?',again:'Finns det något jag gärna skulle vilja laga igen?',easier:'Vad skulle kunna göra nästa matstund enklare?'};
  const oldFields={good:'Vad blev bra idag?',different:'Vad ville jag göra annorlunda?',keep:'Vad ville jag behålla?'};
  const ready=()=>window.malixAccountDataReady?.(true)===true;
  const locked=k=>{if(transactional)return transactional.foodDateLocked(k);try{const raw=localStorage.getItem('malix-time-day-locks-v1'),v=raw===null?{}:JSON.parse(raw);return !v||typeof v!=='object'||Array.isArray(v)||!!v[k]||window.malixFoodDayLocked?.(k)!==false}catch{return true}};
  const plain=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
  let selected=key(new Date()),cursor=selected,mode='week',appPage=0,grid,title,detail,controls,appreciated,reflectionHost;
  const drafts=new Map();let draftOwner=null,pendingReflection=null;
  function syncDraftOwner(){const owner=transactional?(transactional.ready()?transactional.sessionIdentity():null):localStorage.getItem('malixLocalOwnerV1');if(owner!==draftOwner){drafts.clear();draftOwner=owner}return owner}
  function legacy(){const raw=transactional?transactional.get(LEGACY):localStorage.getItem(LEGACY);if(raw===null)return{};const v=JSON.parse(raw);if(!plain(v))throw Error('Äldre reflektioner kunde inte läsas säkert.');return v}
  function state(){const meals=store.read(MEALS),days=store.read(DAY);return{meals,days,old:legacy(),token:store.token(meals),dayToken:store.token(days)}}
  const textFields=(v,labels)=>Object.entries(labels).filter(([k])=>typeof v?.[k]==='string'&&v[k].trim()).map(([k,l])=>'<p><strong>'+esc(l)+'</strong><br>'+esc(v[k])+'</p>').join('');
  function choose(k){if(!valid(k)||pendingReflection)return;selected=k;cursor=k;window.malixSelectedDateKey=k;document.dispatchEvent(new CustomEvent('malix-log-date-changed'));render()}
  function mealCard(m,i,token,k){const el=document.createElement('article');el.className='recipe-card';el.innerHTML='<strong>'+esc(m.meal||'Måltid')+'</strong><p>'+esc(m.food||'')+'</p>'+([m.portion,m.taste].filter(Boolean).length?'<small>'+esc([m.portion,m.taste].filter(Boolean).join(' · '))+'</small>':'');
    if(k&& !locked(k)){for(const [action,caption] of [['edit','Rätta måltiden'],['delete','Ta bort måltiden']]){const b=document.createElement('button');b.type='button';b.className='secondary';b.dataset['history'+(action==='edit'?'Edit':'Delete')]=String(i);b.textContent=caption;b.onclick=async()=>{try{store.requireCurrent(token);if(!b.isConnected)throw Error('Öppna historiken igen.');if(action==='edit'){choose(k);window.editMeal(i,token)}else{await window.deleteMeal(i,token);render()}}catch(e){store.report(e,controls.querySelector('[data-history-status]'))}};el.append(b)}}return el}
  function renderReflection(st){
    const k=selected,entry=st.days[k]||{},food=entry.foodReflection;
    const owner=syncDraftOwner(),savedRaw=JSON.stringify(food??null),draft=drafts.get(k);
    if(food!==undefined&&!plain(food))throw Error('Matreflektionen kunde inte läsas säkert.');
    reflectionHost.innerHTML='<h3>Min matstund</h3><p>Du kan skriva om du vill, även om ingen måltid är registrerad.</p>';
    const earlier=textFields(entry,oldFields),old=textFields(st.old[k],oldFields);
    if(earlier||old){const d=document.createElement('details');d.innerHTML='<summary>Tidigare reflektioner</summary>'+earlier+(old?'<h4>Äldre sparad reflektion</h4>'+old:'');reflectionHost.append(d)}
    if(locked(k)){reflectionHost.insertAdjacentHTML('beforeend',textFields(food,fields)+'<p>Dagen är låst. Du kan läsa sparade reflektioner.</p>');return}
    const form=document.createElement('form');form.className='record-form';form.dataset.foodReflectionForm='1';
    form.innerHTML=Object.entries(fields).map(([name,q])=>'<label>'+esc(q)+'<textarea name="'+name+'" rows="2"></textarea></label>').join('')+'<button type="submit">Spara reflektion</button><button type="button" class="secondary" data-reflection-delete>Ta bort matreflektionen</button><p role="status" data-food-reflection-status></p>';
    for(const name of Object.keys(fields))form.elements[name].value=draft?draft.values[name]:typeof food?.[name]==='string'?food[name]:'';
    const valuesOf=()=>Object.fromEntries(Object.keys(fields).map(n=>[n,form.elements[n].value]));
    form.oninput=()=>{if(owner&&owner===syncDraftOwner())drafts.set(k,{values:valuesOf(),base:draft?.base??savedRaw})};
    const msg=form.querySelector('[data-food-reflection-status]'),guard=()=>{if(!form.isConnected||selected!==k||!owner||owner!==syncDraftOwner()||locked(k))throw Error('Dagen har ändrats eller är låst. Öppna den igen.');store.requireCurrent(st.dayToken)};
    if(draft&&draft.base!==savedRaw){msg.textContent='En sparad matreflektion har ändrats. Din osparade text finns kvar. Kontrollera båda versionerna innan du sparar.';const d=document.createElement('details');d.innerHTML='<summary>Visa senast sparad matreflektion</summary>'+textFields(food,fields);form.prepend(d);const b=document.createElement('button');b.type='button';b.textContent='Använd min text efter kontroll';b.onclick=()=>{try{guard();drafts.set(k,{values:valuesOf(),base:savedRaw});render()}catch(e){msg.textContent=e.message}};form.append(b)}
    const save=async(remove=false)=>{
      if(pendingReflection)return;
      try{
        guard();if(drafts.get(k)&&drafts.get(k).base!==savedRaw)throw Error('Kontrollera den ändrade matreflektionen först.');
        const values=Object.fromEntries(Object.keys(fields).map(n=>[n,form.elements[n].value.trim()]));
        if(!remove&&!food&&!Object.values(values).some(Boolean)){msg.textContent='Inget behöver sparas.';return}
        if(transactional){
          pendingReflection={owner,date:k};form.inert=true;msg.textContent='';
          await store.saveFoodReflection(k,values,remove,st.dayToken);
          if(owner!==syncDraftOwner()||selected!==k)return;
        }else{
          const next={...st.days},day={...entry};if(remove)delete day.foodReflection;else day.foodReflection={...food,...values};next[k]=day;guard();store.write(DAY,next,st.dayToken);
        }
        pendingReflection=null;drafts.delete(k);
        document.dispatchEvent(new CustomEvent('malix-food-reflection-changed',{detail:{date:k}}));
        render();reflectionHost.querySelector('[data-food-reflection-status]')?.append(document.createTextNode(remove?'Matreflektionen är borttagen.':'Matreflektionen är sparad.'));
      }catch(e){if(owner===syncDraftOwner()&&form.isConnected)msg.textContent=e.message}
      finally{if(pendingReflection?.owner===owner){pendingReflection=null;form.inert=false;if(owner!==syncDraftOwner())render()}}
    };
    form.onsubmit=e=>{e.preventDefault();save()};const del=form.querySelector('[data-reflection-delete]');del.hidden=!food;del.onclick=()=>{try{guard();if(confirm('Ta bort endast matreflektionen för den här dagen?'))save(true)}catch(e){msg.textContent=e.message}};reflectionHost.append(form)
  }
  function render(){
    if(!grid)return;
    const owner=syncDraftOwner();
    if(pendingReflection&&owner===pendingReflection.owner&&ready())return;
    if(!ready()){grid.replaceChildren();detail.textContent='Historiken visas när kontot är redo.';appreciated.replaceChildren();reflectionHost.replaceChildren();controls.querySelector('[data-undated]').hidden=true;controls.querySelector('[data-undated] div').replaceChildren();return}
    try{const st=state();controls.querySelector('[data-history-date]').value=selected;controls.querySelectorAll('[data-history-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.historyMode===mode)));
      const days=mode==='week'?Array.from({length:7},(_,i)=>shift(monday(cursor),i)):Array.from({length:new Date(new Date(cursor+'T12:00:00').getFullYear(),new Date(cursor+'T12:00:00').getMonth()+1,0).getDate()},(_,i)=>cursor.slice(0,7)+'-'+String(i+1).padStart(2,'0'));
      title.textContent=mode==='week'?label(days[0])+' – '+label(days[6]):new Date(cursor+'T12:00:00').toLocaleDateString('sv-SE',{month:'long',year:'numeric'});
      grid.replaceChildren();for(const k of days){const b=document.createElement('button');b.type='button';b.className='calendar-day';b.dataset.foodDay=k;b.setAttribute('aria-pressed',String(k===selected));b.setAttribute('aria-label',label(k));b.textContent=new Date(k+'T12:00:00').toLocaleDateString('sv-SE',{weekday:'short',day:'numeric'});b.onclick=()=>{choose(k);Array.from(grid.querySelectorAll('[data-food-day]')).find(node=>node.dataset.foodDay===k)?.focus()};grid.append(b)}
      detail.innerHTML='<h4>'+esc(label(selected))+'</h4>';let any=false;st.meals.forEach((m,i)=>{if(mealKey(m)===selected){any=true;detail.append(mealCard(m,i,st.token,selected))}});if(!any)detail.insertAdjacentHTML('beforeend','<p>Här finns inga sparade måltider för dagen.</p>');
      renderReflection(st);
      const liked=st.meals.map((m,i)=>({m,i,k:mealKey(m)})).filter(x=>x.m.taste==='😋 Väldigt gott').sort((a,b)=>String(b.k||'').localeCompare(String(a.k||''))||b.i-a.i);
      const count=Math.ceil(liked.length/14);appPage=Math.max(0,Math.min(appPage,count-1));appreciated.replaceChildren();for(const x of liked.slice(appPage*14,appPage*14+14)){const card=mealCard(x.m,x.i,st.token,x.k);if(x.k){const b=document.createElement('button');b.type='button';b.textContent=label(x.k);b.onclick=()=>choose(x.k);card.prepend(b)}appreciated.append(card)}if(!liked.length)appreciated.textContent='Här visas måltider som du själv beskrivit som väldigt goda.';
      const nav=controls.querySelector('[data-liked-nav]');nav.hidden=count<2;nav.querySelector('[data-liked-prev]').disabled=appPage===0;nav.querySelector('[data-liked-next]').disabled=appPage+1>=count;
      const unknown=st.meals.filter(m=>!mealKey(m));const undated=controls.querySelector('[data-undated]');undated.hidden=!unknown.length;undated.querySelector('div').replaceChildren();st.meals.forEach((m,i)=>{if(!mealKey(m))undated.querySelector('div').append(mealCard(m,i,st.token,null))});
    }catch(e){grid.replaceChildren();detail.textContent=e.message;reflectionHost.replaceChildren();appreciated.replaceChildren()}
  }
  function init(){grid=document.querySelector('#calendarGrid');title=document.querySelector('#calendarMonth');detail=document.querySelector('#calendarDayDetail');if(!grid||!title||!detail)return;
    controls=document.createElement('section');controls.className='panel calm';controls.innerHTML='<label>Visa datum<input type="date" data-history-date></label><div class="chips"><button type="button" data-history-mode="week">Vecka</button><button type="button" data-history-mode="month">Månad</button><button type="button" data-history-today>Idag</button></div><p role="status" data-history-status></p><details><summary>Tidigare uppskattade måltider</summary><div data-liked></div><div class="chips" data-liked-nav><button type="button" data-liked-prev>Nyare</button><button type="button" data-liked-next>Äldre</button></div></details><details data-undated hidden><summary>Måltider utan tydligt datum</summary><div></div></details>';title.before(controls);
    appreciated=controls.querySelector('[data-liked]');reflectionHost=document.createElement('section');reflectionHost.className='panel calm';reflectionHost.id='foodMomentReflection';detail.after(reflectionHost);
    controls.querySelector('[data-history-date]').onchange=e=>choose(e.target.value);controls.querySelector('[data-history-today]').onclick=()=>choose(key(new Date()));controls.querySelectorAll('[data-history-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.historyMode;render()});
    const step=n=>{if(mode==='week')cursor=shift(cursor,n*7);else{const d=new Date(cursor.slice(0,7)+'-01T12:00:00');d.setMonth(d.getMonth()+n);cursor=key(d)}render()};
    document.querySelector('#calendarPrev').onclick=()=>step(-1);document.querySelector('#calendarNext').onclick=()=>step(1);
    controls.querySelector('[data-liked-prev]').onclick=()=>{appPage--;render()};controls.querySelector('[data-liked-next]').onclick=()=>{appPage++;render()};
    for(const e of ['malix-meals-updated','malix-day-changed','malix-cloud-updated','malix-account-data-ready','malix-day-lock-changed'])document.addEventListener(e,render);
    if(transactional)document.addEventListener('malix-transactional-updated',render);else window.addEventListener('storage',render);render();
  }
  window.malixOpenFoodHistoryDate=k=>{
    if(!valid(k)||!ready())return;
    if(typeof window.malixShowFoodHistoryView==='function')window.malixShowFoodHistoryView();
    else document.querySelectorAll('main>.view').forEach(v=>v.classList.toggle('active-view',v.id==='foodLog'));
    choose(k);
    // Explicit history navigation opens every enclosing disclosure, not inner optional sections.
    for(let node=detail?.parentElement;node;node=node.parentElement){if(node.tagName==='DETAILS')node.open=true}
    const heading=detail?.querySelector('h4');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}detail?.scrollIntoView({block:'start',behavior:'instant'});
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
