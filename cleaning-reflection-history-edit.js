(() => {
  const KEY = 'malix-cleaning-square-v2';
  const DAY_ORDER = [1,2,3,4,5,6,0];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const load = () => window.malixCleaningData.read();
  const save = state => window.malixCleaningData.save(state);
  const weekdayName = day => ['Söndag','Måndag','Tisdag','Onsdag','Torsdag','Fredag','Lördag'][Number(day)] || '';

  function completionEntriesForDay(state, key) {
    return Object.entries(state.done?.[key] || {})
      .filter(([, value]) => !!value)
      .map(([id]) => {
        const raw = String(id);
        const alias = window.malixCleaningData?.describeCompletion?.(state, raw);
        if (alias) return {type:'task', room:alias.room, task:alias.task};
        if (raw.startsWith('Dagens egna::')) {
          const dailyId = raw.slice('Dagens egna::'.length);
          const item = (state.dailyTasks?.[key] || []).find(x => String(x.id) === dailyId);
          return item
            ? {type:'daily', text:String(item.text ?? '')}
            : {type:'ambiguous', raw};
        }
        const parts = raw.split('::');
        if (parts.length === 2 && parts[0] && parts[1]) {
          return {type:'task', room:parts[0], task:parts[1]};
        }
        return {type:'ambiguous', raw};
      });
  }

  function buildHistoryModel(state) {
    const roomDates = new Map();
    const dailyDates = new Map();
    const ambiguousDates = new Map();

    Object.keys(state.done || {}).forEach(key => {
      completionEntriesForDay(state, key).forEach(entry => {
        if (entry.type === 'task') {
          if (!roomDates.has(entry.room)) roomDates.set(entry.room, new Map());
          const dates = roomDates.get(entry.room);
          if (!dates.has(key)) dates.set(key, []);
          dates.get(key).push(entry.task);
        } else if (entry.type === 'daily') {
          if (!dailyDates.has(key)) dailyDates.set(key, []);
          dailyDates.get(key).push(entry.text);
        } else if (entry.type === 'ambiguous') {
          if (!ambiguousDates.has(key)) ambiguousDates.set(key, []);
          ambiguousDates.get(key).push(entry.raw);
        }
      });
    });

    const historyByRoom = new Map();
    roomDates.forEach((dates, room) => {
      const recent = [...dates.keys()].sort().reverse().slice(0, 14);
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

    const recentMap = map => [...map.keys()].sort().reverse().slice(0, 14)
      .map(date => ({date, entries:[...(map.get(date) || [])]}));

    const legacy = Object.entries(state.activityLog || {})
      .filter(([, entries]) => Array.isArray(entries) && entries.length)
      .sort(([a],[b]) => b.localeCompare(a))
      .slice(0, 14)
      .map(([date, entries]) => ({date, entries}));

    const reflections = Object.entries(state.reflections || {})
      .sort(([a],[b]) => b.localeCompare(a))
      .map(([date, reflection]) => ({date, reflection}));

    return {
      currentSchedule,
      outsideSchedule,
      historicalRooms,
      daily:recentMap(dailyDates),
      ambiguous:recentMap(ambiguousDates),
      legacy,
      reflections
    };
  }

  function roomHistoryHtml(item, weekdays = []) {
    const days = weekdays.length ? `<p class="eyebrow">${esc(weekdays.join(' · '))}</p>` : '';
    const dates = item.history.length
      ? item.history.map(day => `<div data-clean-room-date="${esc(day.date)}" style="margin-top:10px"><strong>${esc(day.date)}</strong><ul>${day.tasks.map(task => `<li>${esc(task)}</li>`).join('')}</ul></div>`).join('')
      : '<p class="note">Ingen registrerad historik för rummet ännu.</p>';
    return `<article class="recipe-card" data-clean-room="${esc(item.room)}">${days}<h4>${esc(item.room)}</h4>${dates}</article>`;
  }

  function roomGroupHtml(title, items, withWeekdays = false) {
    if (!items.length) return '';
    return `<section data-clean-room-group style="margin-top:16px"><h3>${esc(title)}</h3><div class="recipe-grid">${items.map(item => roomHistoryHtml(item, withWeekdays ? item.weekdays : [])).join('')}</div></section>`;
  }

  function datedListHtml(title, items, renderEntry, attrs = '') {
    if (!items.length) return '';
    return `<section ${attrs} style="margin-top:18px"><h3>${esc(title)}</h3><div class="recipe-grid">${items.map(item => `<article class="recipe-card"><strong>${esc(item.date)}</strong><ul>${item.entries.map(renderEntry).join('')}</ul></article>`).join('')}</div></section>`;
  }

  function legacyEntryHtml(entry) {
    const room = entry?.room == null ? '' : String(entry.room);
    const text = entry?.text == null ? '' : String(entry.text);
    if (room && text) return `<li><strong>${esc(room)}</strong>: ${esc(text)}</li>`;
    if (room) return `<li><strong>Rum/område:</strong> ${esc(room)}</li>`;
    if (text) return `<li>${esc(text)}</li>`;
    return '<li><span class="note">Registreringen saknar sparad rum- och textuppgift.</span></li>';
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

  function renderHistoryMvp(force = false) {
    const history = document.querySelector('#cleanHistory');
    if (!history || (!force && ['1','error'].includes(history.dataset.cleanHistoryMvp))) return;
    const state = load();
    const model = buildHistoryModel(state);
    const todayRoom = todayRoomName(state);
    const todayItem = todayRoom
      ? model.currentSchedule.find(item => item.room === todayRoom) || null
      : null;
    const remainingCurrent = todayItem
      ? model.currentSchedule.filter(item => item.room !== todayRoom)
      : [...model.currentSchedule];

    const primary = todayItem
      ? roomGroupHtml('Dagens städhistorik', [todayItem], true)
      : '';
    const otherParts = [
      roomGroupHtml('Övrig aktuell städvecka', remainingCurrent, true),
      roomGroupHtml('Rum utanför städveckan', model.outsideSchedule),
      roomGroupHtml('Historiska rum', model.historicalRooms),
      datedListHtml('Dagens egna', model.daily, text => `<li>${esc(text)}</li>`, 'data-clean-daily-history'),
      datedListHtml('Osäkra äldre registreringar', model.ambiguous, raw => `<li><strong>Äldre registrering – kan inte delas upp säkert:</strong> ${esc(raw)}</li>`, 'data-clean-ambiguous-history'),
      model.legacy.length ? `<section data-clean-legacy-history style="margin-top:18px"><h3>Äldre registreringar</h3><p class="note">Dessa visas separat och har inte slagits ihop med övrig historik.</p><div class="recipe-grid">${model.legacy.map(item => `<article class="recipe-card"><strong>${esc(item.date)}</strong><ul>${item.entries.map(legacyEntryHtml).join('')}</ul></article>`).join('')}</div></section>` : '',
      model.reflections.length ? `<section data-clean-reflection-history style="margin-top:18px"><h3>Städreflektioner</h3><div class="recipe-grid">${model.reflections.map(item => `<article class="recipe-card" data-clean-reflection-date="${esc(item.date)}"><strong>${esc(item.date)}</strong><div data-clean-reflection-body>${reflectionHistoryHtml(item.reflection)}</div></article>`).join('')}</div></section>` : ''
    ].filter(Boolean);
    const wasOpen = history.querySelector('[data-clean-other-history]')?.open;
    const other = `<details data-clean-other-history style="margin-top:18px" ${wasOpen?'open':''}><summary><strong>Visa övrig historik</strong></summary><div style="margin-top:12px">${otherParts.length ? otherParts.join('') : '<p class="note">Ingen övrig städhistorik ännu.</p>'}</div></details>`;

    history.innerHTML = `${primary}${other}`;
    history.dataset.cleanHistoryMvp = '1';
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
          form.addEventListener('submit', event => {
            event.preventDefault();
            const status = form.querySelector('[data-clean-history-status]');
            try {
              const values = Object.fromEntries(new FormData(form).entries()),previous=original.reflections[key],next={...previous};
              for(const [field,value] of Object.entries(values))if(String(previous[field]??'')!==value)next[field]=value;
              original.reflections[key]=next;
              save(original);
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
  const observer = new MutationObserver(scheduleEnhance);
  observer.observe(document.body, {childList:true, subtree:true});
  scheduleEnhance();
})();
