(() => {
  const KEY = 'malix-cleaning-square-v2';
  const PAGE_SIZE = 14;
  // View state only, never persisted. Scope to the current history element.
  const viewStates = new WeakMap();
  function viewState(history) {
    if (!viewStates.has(history)) viewStates.set(history, {limits:new Map(), otherOpen:false});
    return viewStates.get(history);
  }
  const roomKey = room => 'room:' + room;
  const limitFor = (view,key) => view.limits.get(key) || PAGE_SIZE;
  function pageHtml(view,key,items,render) {
    const limit = limitFor(view,key);
    const shown = items.slice(0,limit);
    const label = items.length > limit ? 'Visa äldre historik' : 'All sparad historik visas';
    return `<div data-history-page="${esc(key)}"><div data-history-items>${shown.map(render).join('')}</div><p class="note" role="status" data-history-status>${shown.length} av ${items.length} datum visas.</p>${items.length>PAGE_SIZE?`<button type="button" class="secondary" data-history-more ${items.length<=limit?'disabled':''}>${label}</button>`:''}</div>`;
  }
  const DAY_ORDER = [1,2,3,4,5,6,0];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const load = () => window.malixCleaningData.read();
  const tx=window.malixActiveStorage;
  const save = state => window.malixCleaningData.save(state,'history');
  const weekdayName = day => ['Söndag','Måndag','Tisdag','Onsdag','Torsdag','Fredag','Lördag'][Number(day)] || '';

  const own = (o,k) => Object.prototype.hasOwnProperty.call(o||{},k);
  function validHistoryDate(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const time=Date.parse(date+'T00:00:00Z');
    const now=new Date(), today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
    return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===date&&date<=today;
  }
  // Existing false values cannot be distinguished from previous unchecked tasks.
  // Show them explicitly as not marked, never as completed or newly undone.
  function completionEntriesForDay(state, key) {
    return Object.entries(state.done?.[key] || {})
      .filter(([, value]) => typeof value==='boolean')
      .map(([id,marked]) => {
        const raw = String(id);
        const alias = window.malixCleaningData?.describeCompletion?.(state, raw);
        if (alias) return {type:'task', room:alias.room, task:alias.task, id:raw, marked};
        if (raw.startsWith('Dagens egna::')) {
          const dailyId = raw.slice('Dagens egna::'.length);
          const item = (state.dailyTasks?.[key] || []).find(x => String(x.id) === dailyId);
          return item
            ? {type:'daily', text:String(item.text ?? ''), id:raw, marked}
            : {type:'ambiguous', raw};
        }
        const parts = raw.split('::');
        if (parts.length === 2 && parts[0] && parts[1]) {
          return {type:'task', room:parts[0], task:parts[1], id:raw, marked};
        }
        return {type:'ambiguous', raw};
      }).filter(entry=>entry.type!=='ambiguous'||state.done[key][entry.raw]===true);
  }

  function buildHistoryModel(state) {
    const roomDates = new Map();
    const unmarkedDates = new Map();
    const dailyDates = new Map();
    const ambiguousDates = new Map();

    Object.keys(state.done || {}).forEach(key => {
      completionEntriesForDay(state, key).forEach(entry => {
        if(entry.type!=='ambiguous' && !entry.marked){
          if(!unmarkedDates.has(key))unmarkedDates.set(key,[]);
          unmarkedDates.get(key).push(entry);return;
        }
        if (entry.type === 'task') {
          if (!roomDates.has(entry.room)) roomDates.set(entry.room, new Map());
          const dates = roomDates.get(entry.room);
          if (!dates.has(key)) dates.set(key, []);
          dates.get(key).push(entry);
        } else if (entry.type === 'daily') {
          if (!dailyDates.has(key)) dailyDates.set(key, []);
          dailyDates.get(key).push(entry);
        } else if (entry.type === 'ambiguous') {
          if (!ambiguousDates.has(key)) ambiguousDates.set(key, []);
          ambiguousDates.get(key).push(entry.raw);
        }
      });
    });

    const historyByRoom = new Map();
    roomDates.forEach((dates, room) => {
      const recent = [...dates.keys()].sort().reverse();
      historyByRoom.set(room, recent.map(date => ({date, tasks:[...dates.get(date)]})));
    });

    const scheduleByRoom = new Map();
    DAY_ORDER.forEach(day => {
      const room = String(state.schedule?.[day] ?? '').trim();
      if (!room || room === 'Vila / valfritt') return;
      if (!scheduleByRoom.has(room)) scheduleByRoom.set(room, []);
      scheduleByRoom.get(room).push(weekdayName(day));
    });

    const currentRooms = new Set(Object.keys(state.rooms || {}));
    const scheduledRooms = new Set(scheduleByRoom.keys());
    const historyRooms = new Set(historyByRoom.keys());

    const currentSchedule = [...scheduleByRoom.entries()].map(([room, weekdays]) => ({
      room,
      weekdays:[...weekdays],
      history:historyByRoom.get(room) || []
    }));
    const outsideSchedule = [...historyRooms]
      .filter(room => currentRooms.has(room) && !scheduledRooms.has(room))
      .sort((a,b) => a.localeCompare(b, 'sv-SE'))
      .map(room => ({room, history:historyByRoom.get(room) || []}));
    const historicalRooms = [...historyRooms]
      .filter(room => !currentRooms.has(room) && !scheduledRooms.has(room))
      .sort((a,b) => a.localeCompare(b, 'sv-SE'))
      .map(room => ({room, history:historyByRoom.get(room) || []}));

    const recentMap = map => [...map.keys()].sort().reverse()
      .map(date => ({date, entries:[...(map.get(date) || [])]}));

    const legacy = Object.entries(state.activityLog || {})
      .filter(([, entries]) => Array.isArray(entries) && entries.length)
      .sort(([a],[b]) => b.localeCompare(a))
      .map(([date, entries]) => ({date, entries}));

    const reflections = Object.entries(state.reflections || {})
      .sort(([a],[b]) => b.localeCompare(a))
      .map(([date, reflection]) => ({date, reflection}));

    return {
      currentSchedule,
      outsideSchedule,
      historicalRooms,
      daily:recentMap(dailyDates),
      unmarked:recentMap(unmarkedDates),
      ambiguous:recentMap(ambiguousDates),
      legacy,
      reflections
    };
  }

  // Bind controls to the exact raw snapshot and DOM instance, not inferred names.
  const correctionTokens = new WeakMap();
  const verifiedOwner = () => tx?(tx.ready()&&tx.foodPlan()==='plus'?tx.sessionIdentity():null):window.malixAccountDataReady?.()===true ? localStorage.getItem('malixLocalOwnerV1') : null;
  function markHtml(entry,date) {
    const label=entry.task??entry.text;
    const action=entry.marked?'Ångra markering':'Återställ markering';
    const context=[date,entry.room||'Dagens egna',label].join(' · ');
    return `<li><span>${esc(label)}</span> <span class="note">${entry.marked?'Markerad som genomförd':'Inte markerad som genomförd'}</span>${validHistoryDate(date)?` <button type="button" class="secondary" data-history-correct="${esc(entry.id)}" data-history-expected="${entry.marked}" aria-label="${esc(action+' – '+context)}">${action}</button><span class="status" role="status" data-correction-status></span>`:''}</li>`;
  }
  function bindCorrections(history,snapshot) {
    const {source,owner}=snapshot;
    for(const button of history.querySelectorAll('[data-history-correct]')) {
      if(!correctionTokens.has(button)) correctionTokens.set(button,{source,owner});
    }
  }
  function roomHistoryHtml(item, weekdays = [], view) {
    const days = weekdays.length ? `<p class="eyebrow">${esc(weekdays.join(' · '))}</p>` : '';
    const dates = item.history.length
      ? pageHtml(view,roomKey(item.room),item.history,day => `<div data-history-date="${esc(day.date)}" tabindex="-1" data-clean-room-date="${esc(day.date)}" style="margin-top:10px"><strong>${esc(day.date)}</strong><ul>${day.tasks.map(task => markHtml(task,day.date)).join('')}</ul></div>`)
      : '<p class="note">Ingen registrerad historik för rummet ännu.</p>';
    return `<article class="recipe-card" data-clean-room="${esc(item.room)}">${days}<h4>${esc(item.room)}</h4>${dates}</article>`;
  }

  function roomGroupHtml(title, items, withWeekdays = false, view) {
    if (!items.length) return '';
    return `<section data-clean-room-group style="margin-top:16px"><h3>${esc(title)}</h3><div class="recipe-grid">${items.map(item => roomHistoryHtml(item, withWeekdays ? item.weekdays : [], view)).join('')}</div></section>`;
  }

  function datedListHtml(title, items, renderEntry, attrs = '', view, key) {
    if (!items.length) return '';
    return `<section ${attrs} style="margin-top:18px"><h3>${esc(title)}</h3><div class="recipe-grid">${pageHtml(view,key,items,item => `<article class="recipe-card" data-history-date="${esc(item.date)}" tabindex="-1"><strong>${esc(item.date)}</strong><ul>${item.entries.map(entry=>renderEntry(entry,item.date)).join('')}</ul></article>`)}</div></section>`;
  }

  const legacyTokens = new WeakMap();
  function legacyEntryHtml(entry,date,index,total) {
    const identifiable=typeof entry?.text==='string' && entry.text.trim()!=='' &&
      (entry.room==null||typeof entry.room==='string') && validHistoryDate(date);
    const description=[date,'Registrering '+(index+1)+' av '+total,entry?.room,entry?.text].filter(Boolean).join(' · ');
    const controls=identifiable?`<p class="note">Registrering ${index+1} av ${total}</p><button type="button" class="secondary" data-legacy-remove="${index}" aria-label="${esc('Ta bort registrering – '+description)}">Ta bort registrering</button><span data-legacy-status role="status"></span>`:'';
    return `<li data-legacy-entry>${legacyEntryContent(entry)}${controls}</li>`;
  }
  function legacyEntryContent(entry) {
    const room = entry?.room == null ? '' : String(entry.room);
    const text = entry?.text == null ? '' : String(entry.text);
    if (room && text) return `<strong>${esc(room)}</strong>: ${esc(text)}`;
    if (room) return `<strong>Rum/område:</strong> ${esc(room)}`;
    if (text) return esc(text);
    return '<span class="note">Registreringen saknar sparad rum- och textuppgift.</span>';
  }

  function newReflectionHtml(reflection) {
    const lines = window.malixCleaningData.takeawayLines(reflection);
    return lines.length ? `<h4>Det jag tar med mig</h4><ul>${lines.map(line => `<li>${esc(line)}</li>`).join('')}</ul>` : '';
  }
  function reflectionHistoryHtml(reflection) {
    if (!reflection) return '';
    return `<section data-clean-reflection style="margin-top:10px"><h4>Reflektion</h4>${reflection.managed ? `<p><strong>Orkade jag?</strong> ${esc(reflection.managed)}</p>` : ''}${reflection.feeling ? `<p><strong>Hur blev det?</strong> ${esc(reflection.feeling)}</p>` : ''}${reflection.helped ? `<p><strong>Det här hjälpte mig:</strong> ${esc(reflection.helped)}</p>` : ''}${reflection.notice ? `<p><strong>Jag märkte:</strong> ${esc(reflection.notice)}</p>` : ''}${reflection.note ? `<p><strong>Tar med mig:</strong> ${esc(reflection.note)}</p>` : ''}${reflection.energy ? `<p><strong>Utrymme efteråt:</strong> ${esc(reflection.energy)}</p>` : ''}${reflection.extra ? `<p><strong>Övrigt:</strong> ${esc(reflection.extra)}</p>` : ''}${newReflectionHtml(reflection)}${!window.malixCleaningData.hasReflectionContent(reflection)?'<p class="note">Inga sparade svar.</p>':''}</section>`;
  }

  function todayRoomName(state, now = new Date()) {
    const room = String(state.schedule?.[now.getDay()] ?? '').trim();
    if (!room || room === 'Vila / valfritt') return null;
    return Object.prototype.hasOwnProperty.call(state.rooms || {}, room) ? room : null;
  }

  function readSnapshot(){
    const owner=verifiedOwner(), api=window.malixCleaningData;
    if(!owner)throw Error('Kontot är inte verifierat.');
    const state=api.read(),source=api.sourceOf(state);
    if(owner!==verifiedOwner()||source!==api.raw())throw Error('Historiken har ändrats. Öppna den igen.');
    return {state,source,owner};
  }
  function renderHistoryMvp(force = false) {
    const history = document.querySelector('#cleanHistory');
    if (!history || (!force && ['1','error'].includes(history.dataset.cleanHistoryMvp) && viewState(history).owner===verifiedOwner())) return;
    const view = viewState(history);
    const owner=verifiedOwner();
    const sameOwner=view.owner===owner;
    if(!sameOwner){view.limits.clear();view.otherOpen=false;view.owner=owner;}
    if(!owner){if(history.childNodes.length)history.replaceChildren();delete history.dataset.cleanHistoryMvp;return;}
    const snapshot=readSnapshot(),state=snapshot.state;
    const model=buildHistoryModel(state);
    const todayRoom = todayRoomName(state);
    const todayItem = todayRoom
      ? model.currentSchedule.find(item => item.room === todayRoom) || null
      : null;
    const remainingCurrent = todayItem
      ? model.currentSchedule.filter(item => item.room !== todayRoom)
      : [...model.currentSchedule];

    const primary = todayItem
      ? roomGroupHtml('Dagens städhistorik', [todayItem], true, view)
      : '';
    const otherParts = [
      roomGroupHtml('Övrig aktuell städvecka', remainingCurrent, true, view),
      roomGroupHtml('Rum utanför städveckan', model.outsideSchedule, false, view),
      roomGroupHtml('Historiska rum', model.historicalRooms, false, view),
      datedListHtml('Dagens egna', model.daily, markHtml, 'data-clean-daily-history', view, 'daily'),
      datedListHtml('Osäkra äldre registreringar', model.ambiguous, raw => `<li><strong>Äldre registrering – kan inte delas upp säkert:</strong> ${esc(raw)}</li>`, 'data-clean-ambiguous-history', view, 'ambiguous'),
      model.unmarked.length ? `<details data-clean-unmarked-history ${sameOwner&&history.querySelector('[data-clean-unmarked-history]')?.open?'open':''}><summary>Visa avmarkerade uppgifter</summary><p class="note">Dessa räknas inte som genomförda.</p>${pageHtml(view,'unmarked',model.unmarked,item=>`<article class="recipe-card" data-history-date="${esc(item.date)}" tabindex="-1"><strong>${esc(item.date)}</strong><ul>${item.entries.map(entry=>markHtml({...entry,task:(entry.room||'Dagens egna')+' – '+(entry.task??entry.text)},item.date)).join('')}</ul></article>`)}</details>` : '',
      model.legacy.length ? `<section data-clean-legacy-history style="margin-top:18px"><h3>Äldre registreringar</h3><p class="note">Dessa visas separat och har inte slagits ihop med övrig historik.</p><div class="recipe-grid">${pageHtml(view,'legacy',model.legacy,item => `<article class="recipe-card" data-history-date="${esc(item.date)}" tabindex="-1"><strong>${esc(item.date)}</strong><ul>${item.entries.map((entry,index)=>legacyEntryHtml(entry,item.date,index,item.entries.length)).join('')}</ul></article>`)}</div></section>` : '',
      model.reflections.length ? `<section data-clean-reflection-history style="margin-top:18px"><h3>Städreflektioner</h3><div class="recipe-grid">${pageHtml(view,'reflections',model.reflections,item => `<article class="recipe-card" data-history-date="${esc(item.date)}" tabindex="-1" data-clean-reflection-date="${esc(item.date)}"><strong>${esc(item.date)}</strong><div data-clean-reflection-body>${reflectionHistoryHtml(item.reflection)}</div></article>`)}</div></section>` : ''
    ].filter(Boolean);
    const wasOpen = sameOwner ? (history.querySelector('[data-clean-other-history]')?.open ?? view.otherOpen) : false;
    view.otherOpen = wasOpen;
    const other = `<details data-clean-other-history style="margin-top:18px" ${wasOpen?'open':''}><summary><strong>Visa övrig historik</strong></summary><div style="margin-top:12px">${otherParts.length ? otherParts.join('') : '<p class="note">Ingen övrig städhistorik ännu.</p>'}</div></details>`;

    history.innerHTML = `<p data-history-feedback role="status" aria-live="polite"></p>${primary}${other}`;
    history.dataset.cleanHistoryMvp = '1';
    bindCorrections(history,snapshot);
    bindLegacy(history,snapshot);
  }

  function legacyOptions(options,value){
    const choices=typeof value==='string'&&value&&!options.includes(value)?[...options,value]:options;
    return choices.map(v=>`<option value="${esc(v)}" ${value===v?'selected':''}>${esc(v)}</option>`).join('');
  }
  function editForm(key, reflection) {
    return `<form class="record-form" data-clean-history-edit-form="${esc(key)}" style="margin-top:12px">
      <label>Orkade jag det jag tänkte?
        <select name="managed">
          <option value="">Välj om du vill</option>
          ${legacyOptions(['Ja','Delvis','Nej, jag behövde stanna tidigare','Jag hade ingen tydlig plan – jag började bara'],reflection.managed)}
        </select>
      </label>
      <label>Hur blev det för mig?
        <select name="feeling">
          <option value="">Välj om du vill</option>
          ${legacyOptions(['Det gick lättare än jag trodde','Det var lagom','Det tog mycket energi','Jag kom igång, och det känns bra'],reflection.feeling)}
        </select>
      </label>
      <label>Vad hjälpte mig att komma igång idag?<textarea name="helped" rows="2">${esc(reflection.helped)}</textarea></label>
      <label>Vad märker jag nu?<textarea name="notice" rows="2">${esc(reflection.notice)}</textarea></label>
      <label>Vad tar jag med mig till nästa gång?<textarea name="note" rows="2">${esc(reflection.note)}</textarea></label>
      <label>Finns det utrymme för något mer just nu?
        <select name="energy">
          <option value="">Välj om du vill</option>
          ${legacyOptions(['Ja, jag vill fortsätta','Kanske en liten sak','Nej, det räcker nu'],reflection.energy)}
        </select>
      </label>
      ${Object.prototype.hasOwnProperty.call(reflection,'extra')?`<label>Övrigt<textarea name="extra" rows="2">${esc(reflection.extra)}</textarea></label>`:''}
      <div class="chips"><button type="submit">Spara ändringar</button><button type="button" class="secondary" data-clean-history-cancel>Avbryt</button></div>
      <p class="status" data-clean-history-status></p>
    </form>`;
  }

  function enhanceHistory() {
    renderHistoryMvp();
    const history = document.querySelector('#cleanHistory');
    if (!history) return;
    if(!verifiedOwner())return;
    const state = load();
    const cards = Array.from(history.querySelectorAll('article.recipe-card[data-clean-reflection-date]'));
    cards.forEach(card => {
      const key = card.dataset.cleanReflectionDate;
      const reflection = state.reflections?.[key];
      if (!key || !reflection || card.dataset.cleanHistoryBound) return;
      card.dataset.cleanHistoryBound = '1';
      const buttons=[];
      const makeButton=(label,kind)=>{
        const button=document.createElement('button');
        button.type='button';button.className='secondary';button.dataset.cleanHistoryEdit=key;button.dataset.cleanHistoryKind=kind;button.textContent=label;
        buttons.push(button);card.appendChild(button);return button;
      };
      const hideButtons=hidden=>buttons.forEach(b=>b.hidden=hidden);
      const closeEditor=holder=>{holder.remove();hideButtons(false);refreshHistoryAfterDataChange()};
      if(window.malixCleaningData.hasLegacyReflection(reflection)||!reflection.takeawaysV1){
        const button=makeButton('✏️ Redigera äldre reflektion','legacy');
        button.addEventListener('click', () => {
          let original;
          try { original = load(); } catch { return; }
          if (!original.reflections?.[key]) return;
          hideButtons(true);
          const holder = document.createElement('div');
          holder.dataset.cleanHistoryEditor = key;
          holder.innerHTML = editForm(key, original.reflections[key]);
          card.appendChild(holder);
          const form = holder.querySelector('form');
          form.addEventListener('submit', async event => {
            event.preventDefault();
            const status = form.querySelector('[data-clean-history-status]');
            try {
              const values = Object.fromEntries(new FormData(form).entries()),previous=original.reflections[key],next={...previous};
              for(const [field,value] of Object.entries(values))if(String(previous[field]??'')!==value)next[field]=value;
              original.reflections[key]=next;
              if(tx)await save(original);else save(original);
            } catch {
              if (status) status.textContent = 'Reflektionen kunde inte sparas. Inga uppgifter skrevs över. Öppna den igen för att läsa aktuell version.';
              return;
            }
            if (status) status.textContent = 'Ändringarna är sparade.';
            closeEditor(holder);
            window.malixOpenCleaning?.('cleaningStructure');
          });
          holder.querySelector('[data-clean-history-cancel]')?.addEventListener('click', () => closeEditor(holder));
        });
      }
      if(reflection.takeawaysV1){
        const button=makeButton('✏️ Ändra det jag tar med mig','takeaways');
        button.addEventListener('click',()=>{
          const root=document.querySelector('#cleaningStructure');
          if(!root||!root.contains(card))return;
          let current;try{current=load()}catch{return}
          if(!current.reflections?.[key])return;
          hideButtons(true);
          const holder=document.createElement('div');
          holder.dataset.cleanHistorySimpleEditor=key;
          holder.innerHTML=window.malixCleaningData.takeawayFields(current.reflections[key])+'<button type="button" class="secondary" data-clean-history-simple-close>Klart</button>';
          card.appendChild(holder);
          window.malixCleaningData.bindTakeaways(root,holder,key,true,next=>{
            const body=card.querySelector('[data-clean-reflection-body]');
            if(body)body.innerHTML=reflectionHistoryHtml(next);
          });
          holder.querySelector('[data-clean-history-simple-close]')?.addEventListener('click',()=>closeEditor(holder));
        });
      }
    });
  }

  // Expand in place: preserve open groups and any existing reflection editor.
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-history-more]');
    const page = button?.closest('[data-history-page]');
    const history = page?.closest('#cleanHistory');
    if (!history || button.disabled) return;
    if (window.malixAccountDataReady?.() !== true) return;
    const view = viewState(history), key = page.dataset.historyPage;
    if(!view.owner||view.owner!==verifiedOwner())return;
    const previous = limitFor(view,key);
    let snapshot;
    try{snapshot=readSnapshot()}catch{page.querySelector('[data-history-status]').textContent='Historiken har ändrats. Öppna den igen.';return;}
    const model = buildHistoryModel(snapshot.state);
    let items, render;
    if (key.startsWith('room:')) {
      const room = [...model.currentSchedule,...model.outsideSchedule,...model.historicalRooms].find(x=>roomKey(x.room)===key);
      if (!room) return;
      items=room.history;
      render=day=>`<div data-history-date="${esc(day.date)}" tabindex="-1" data-clean-room-date="${esc(day.date)}" style="margin-top:10px"><strong>${esc(day.date)}</strong><ul>${day.tasks.map(task=>markHtml(task,day.date)).join('')}</ul></div>`;
    } else {
      items=model[key];
      if (!Array.isArray(items)) return;
      render=item=>key==='reflections'
        ? `<article class="recipe-card" data-history-date="${esc(item.date)}" tabindex="-1" data-clean-reflection-date="${esc(item.date)}"><strong>${esc(item.date)}</strong><div data-clean-reflection-body>${reflectionHistoryHtml(item.reflection)}</div></article>`
        : `<article class="recipe-card" data-history-date="${esc(item.date)}" tabindex="-1"><strong>${esc(item.date)}</strong><ul>${item.entries.map((entry,index)=>key==='unmarked'?markHtml({...entry,task:(entry.room||'Dagens egna')+' – '+(entry.task??entry.text)},item.date):key==='daily'?markHtml(entry,item.date):key==='legacy'?legacyEntryHtml(entry,item.date,index,item.entries.length):key==='ambiguous'?`<li><strong>Äldre registrering – kan inte delas upp säkert:</strong> ${esc(entry)}</li>`:`<li>${esc(entry)}</li>`).join('')}</ul></article>`;
    }
    const host=page.querySelector('[data-history-items]');
    const existing=[...host.children].map(el=>el.dataset.historyDate);
    // A changed dataset must not cause duplicates or skip dates.
    if (existing.length!==Math.min(previous,items.length) || existing.some((date,i)=>date!==items[i]?.date)) {
      if (!history.querySelector('[data-clean-history-edit-form],[data-clean-history-simple-editor]')) {
        renderHistoryMvp(true); enhanceHistory();
        [...history.querySelectorAll('[data-history-page]')].find(el=>el.dataset.historyPage===key)?.querySelector('[data-history-more]')?.focus();
      }
      return;
    }
    const added=items.slice(previous,previous+PAGE_SIZE);
    if (!added.length) return;
    const firstIndex=host.children.length;
    host.insertAdjacentHTML('beforeend',added.map(render).join(''));
    bindCorrections(history,snapshot);
    bindLegacy(history,snapshot);
    view.limits.set(key,previous+PAGE_SIZE);
    page.querySelector('[data-history-status]').textContent=`${host.children.length} av ${items.length} datum visas.`;
    if (host.children.length>=items.length) { button.disabled=true; button.textContent='All sparad historik visas'; }
    enhanceHistory();
    host.children[firstIndex]?.focus();
  });

  document.addEventListener('click',async event=>{
    const button=event.target.closest('[data-history-correct]');
    const history=button?.closest('#cleanHistory'), row=button?.closest('[data-history-date]');
    if(!history||!row)return;
    const status=button.parentElement.querySelector('[data-correction-status]');
    const date=row.dataset.historyDate,id=button.dataset.historyCorrect,expected=button.dataset.historyExpected==='true';
    try {
      if(window.malixAccountDataReady?.(true)!==true)throw Error('Kontot eller synkningen är inte redo. Försök igen.');
      if(history.querySelector('[data-clean-history-edit-form],[data-clean-history-simple-editor]'))throw Error('Avsluta den öppna reflektionen först.');
      const api=window.malixCleaningData;
      const token=correctionTokens.get(button);
      if(!token?.owner||token.owner!==verifiedOwner()||api.raw()!==token.source)throw Error('Historiken har ändrats. Öppna den igen innan du ändrar.');
      const snapshot=readSnapshot();
      if(snapshot.source!==token.source||snapshot.owner!==token.owner)throw Error('Historiken har ändrats. Öppna den igen innan du ändrar.');
      const state=snapshot.state, entries=state.done?.[date];
      const entry=completionEntriesForDay(state,date).find(x=>x.type!=='ambiguous'&&x.id===id);
      if(!validHistoryDate(date)||!own(entries,id)||entries[id]!==expected||!entry)throw Error('Registreringen kan inte identifieras säkert.');
      entries[id]=!expected;
      if(api.raw()!==token.source||verifiedOwner()!==token.owner||window.malixAccountDataReady?.(true)!==true)throw Error('Historiken har ändrats. Öppna den igen.');
      if(tx)await save(state);else save(state);
      renderHistoryMvp(true); enhanceHistory();
      const next=[...history.querySelectorAll('[data-history-correct]')].find(b=>b.dataset.historyCorrect===id&&b.closest('[data-history-date]')?.dataset.historyDate===date);
      history.querySelector('[data-history-feedback]').textContent='Markeringen är sparad.';
      if(next&&!expected){next.closest('[data-clean-other-history]')?.setAttribute('open','');next.focus();next.parentElement.querySelector('[data-correction-status]').textContent='Markeringen är sparad.';}else if(next){const details=next.closest('[data-clean-unmarked-history]');details?.closest('[data-clean-other-history]')?.setAttribute('open','');details?.querySelector('summary')?.focus();}else{const summary=history.querySelector('[data-clean-unmarked-history] summary');if(summary){summary.closest('[data-clean-other-history]')?.setAttribute('open','');summary.focus();}}
    } catch(error) {
      if(status)status.textContent=error?.message||'Markeringen kunde inte sparas.';
    }
  });
  function bindLegacy(history,snapshot){
    const {owner,source,state}=snapshot;
    if(!owner||typeof source!=='string')return;
    for(const button of history.querySelectorAll('[data-legacy-remove]')){
      if(legacyTokens.has(button))continue;
      const date=button.closest('[data-history-date]')?.dataset.historyDate;
      const index=Number(button.dataset.legacyRemove);
      const entry=state.activityLog?.[date]?.[index];
      if(!Number.isSafeInteger(index)||index<0||!entry)continue;
      legacyTokens.set(button,{owner,source,date,index,entry:JSON.stringify(entry)});
    }
  }
  function checkLegacy(button){
    const token=legacyTokens.get(button),api=window.malixCleaningData;
    if(window.malixAccountDataReady?.(true)!==true||!token?.owner||token.owner!==verifiedOwner()||api.raw()!==token.source)
      throw Error('Historiken eller kontot har ändrats. Öppna historiken igen.');
    const snapshot=readSnapshot();
    if(snapshot.source!==token.source||snapshot.owner!==token.owner)throw Error('Historiken har ändrats. Öppna den igen.');
    const state=snapshot.state,entries=state.activityLog?.[token.date],entry=entries?.[token.index];
    if(!validHistoryDate(token.date)||!Array.isArray(entries)||!own(entries,token.index)||JSON.stringify(entry)!==token.entry||typeof entry?.text!=='string'||!entry.text.trim()||(entry.room!=null&&typeof entry.room!=='string'))
      throw Error('Registreringen kan inte identifieras säkert.');
    return {state,entries,token};
  }
  document.addEventListener('click',async event=>{
    const button=event.target.closest('[data-legacy-remove],[data-legacy-confirm],[data-legacy-cancel]');
    const row=button?.closest('[data-legacy-entry]'),history=row?.closest('#cleanHistory');
    if(!history)return;
    const initial=row.querySelector('[data-legacy-remove]'),status=row.querySelector('[data-legacy-status]');
    const confirmation=row.querySelector('[data-legacy-confirmation]');
    if(button.hasAttribute('data-legacy-cancel')){
      confirmation?.remove();initial.hidden=false;initial.focus();return;
    }
    try{
      if(history.querySelector('[data-clean-history-edit-form],[data-clean-history-simple-editor]'))throw Error('Avsluta den öppna reflektionen först.');
      const {state,entries,token}=checkLegacy(initial);
      if(button===initial){
        if(confirmation)return;
        const holder=document.createElement('div');
        holder.dataset.legacyConfirmation='';
        holder.innerHTML='<p>Vill du ta bort just den här registreringen? Övrig historik behålls.</p><button type="button" class="secondary" data-legacy-cancel>Avbryt</button> <button type="button" class="secondary" data-legacy-confirm>Ta bort denna registrering</button>';
        row.appendChild(holder);initial.hidden=true;holder.querySelector('[data-legacy-confirm]').setAttribute('aria-label',initial.getAttribute('aria-label').replace(/^Ta bort registrering/,'Ta bort denna registrering'));holder.querySelector('[data-legacy-cancel]').focus();return;
      }
      if(!confirmation||!confirmation.contains(button))return;
      entries.splice(token.index,1);
      if(window.malixCleaningData.raw()!==token.source||verifiedOwner()!==token.owner||window.malixAccountDataReady?.(true)!==true)throw Error('Historiken har ändrats. Öppna den igen.');
      if(tx)await save(state);else save(state);
      renderHistoryMvp(true);enhanceHistory();
      const target=history.querySelector('[data-clean-legacy-history] h3')||history.querySelector('[data-clean-other-history] summary');
      if(target){target.setAttribute('tabindex','-1');target.focus();}
      history.querySelector('[data-history-feedback]').textContent='Registreringen har tagits bort.';
    }catch(error){if(status)status.textContent=error?.message||'Registreringen kunde inte tas bort.';}
  });
  let scheduled = false;
  function scheduleEnhance() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => {
      scheduled = false;
      try { enhanceHistory(); } catch {
        const history = document.querySelector('#cleanHistory');
        if (history && history.dataset.cleanHistoryMvp !== 'error') {
          history.dataset.cleanHistoryMvp = 'error';
          history.textContent = 'Städhistoriken kunde inte läsas. Inga uppgifter har ändrats.';
        }
      }
    }, 0);
  }

  document.addEventListener('click', event => {
    if (event.target.closest('[data-open-cleaning="cleaningStructure"], [data-calm-open="cleaningStructure"]')) scheduleEnhance();
  }, true);
  function refreshHistoryAfterDataChange() {
    if (document.querySelector('[data-clean-history-edit-form]') || document.querySelector('[data-clean-history-simple-editor]')) return;
    const history = document.querySelector('#cleanHistory');
    if (history) delete history.dataset.cleanHistoryMvp;
    scheduleEnhance();
  }
  document.addEventListener('malix-cleaning-changed', refreshHistoryAfterDataChange);
  document.addEventListener('malix-cloud-updated', refreshHistoryAfterDataChange);
  if(tx)document.addEventListener('malix-transactional-updated', refreshHistoryAfterDataChange);
  document.addEventListener('malix-account-data-ready', refreshHistoryAfterDataChange);
  const observer = new MutationObserver(scheduleEnhance);
  observer.observe(document.body, {childList:true, subtree:true});
  scheduleEnhance();
})();
