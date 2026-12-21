(() => {
  const mealTypes=[['Frukost','🌅'],['Lunch','🥗'],['Middag','🍽️'],['Mellanmål','🍎'],['Kvällsmål','🌙']];
  const fallbackFoods=['Smörgås','Ägg','Kvarg','Yoghurt','Müsli','Äpple','Banan','Kyckling','Fisk','Köttfärs','Potatis','Ris','Pasta','Sallad','Vatten','Kaffe','Te'];
  const adapt=food=>window.malixAdaptFoodText?window.malixAdaptFoodText(food):food;
  const esc=s=>String(s||'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const fallbackQuantity=food=>/kaffe|te|mjölk|juice|vatten|läsk|saft|smoothie/i.test(food)?{units:['dl','ml'],unit:'dl',defaultAmount:'2'}:/smörgås|knäckebröd/i.test(food)?{units:['skiva','st','g'],unit:'skiva',defaultAmount:'1'}:/ägg|banan|äpple|apelsin|päron|kiwi|fralla|croissant/i.test(food)?{units:['st','g'],unit:'st',defaultAmount:'1'}:/müsli|granola|cornflakes|havrefras/i.test(food)?{units:['dl','g'],unit:'dl',defaultAmount:'1'}:/kvarg|yoghurt|filmjölk/i.test(food)?{units:['dl','g'],unit:'dl',defaultAmount:'2'}:{units:['g'],unit:'g',defaultAmount:'100'};
  const quantityFor=food=>window.MalixFoodBank?.getItem?.(food)?.quantity||fallbackQuantity(food);
  const itemId=()=>`meal-item-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
  const stockNorm=s=>String(s||'').toLocaleLowerCase('sv-SE').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9åäö ]/gi,' ').replace(/\s+/g,' ').trim();
  const stockSearch=q=>{const needle=stockNorm(q);if(!needle||typeof window.malixGetKitchenStock!=='function')return[];return window.malixGetKitchenStock().filter(row=>stockNorm(row?.item).includes(needle)).slice(0,8)};
  const strictAmountParts=value=>{const m=String(value||'').trim().match(/^(\d+(?:[.,]\d+)?)\s*(kg|g|l|dl|ml|tsk|msk|st|styck|stycken|skiva|skivor|bit|bitar|portion|portioner)$/i);if(!m)return null;const unit=({styck:'st',stycken:'st',skivor:'skiva',bitar:'bit',portioner:'portion'})[m[2].toLowerCase()]||m[2].toLowerCase();return{amount:m[1].replace(',','.'),unit,text:`${m[1].replace('.',',')} ${unit}`}};
  function addKitchenStockCandidate(form,stock){
    if(!stock?.id)return false;
    const current=typeof window.malixGetKitchenStock==='function'?window.malixGetKitchenStock().find(row=>String(row?.id)===String(stock.id)):null;
    if(!current){window.alert('Den här maten finns inte längre kvar i lagret. Sök igen.');return false}
    const parsedCurrent=window.malixParseStrictKitchenAmount?.(current.amount);
    if(!parsedCurrent){window.alert('Mängden i lagret kan inte användas säkert i matloggen. Justera den först i Mitt kök.');return false}
    const suggested=parsedCurrent.group==='portion'?'1 portion':parsedCurrent.group==='count'?'1 st':parsedCurrent.group==='slice'?'1 skiva':parsedCurrent.group==='piece'?'1 bit':String(current.amount||'');
    const answer=window.prompt(`Hur mycket tog du av ${current.item}?\n${window.malixKitchenKindLabel(current)} · ${current.place}\nDu har nu: ${current.amount}\n\nSkriv mängd och enhet, till exempel 1 portion.`,suggested);
    if(answer===null)return false;
    const requested=strictAmountParts(answer);
    if(!requested){window.alert('Skriv mängd och enhet, till exempel 1 portion, 2 dl eller 100 g.');return false}
    addDraftEntry(form,{kind:'structured',source:'smart-kitchen-stock',originalFood:current.item,displayFood:current.item,amount:requested.amount,unit:requested.unit,rawQuantity:null,text:null,stockId:String(current.id),stockAmountAtSelection:String(current.amount||'')});
    return true;
  }
  const baseUnitForGroup=group=>({weight:'g',volume:'ml',count:'st',slice:'skiva',piece:'bit',portion:'portion'})[group]||null;
  function commitKitchenDraft(form){
    const rows=ensureDraft(form).entries.filter(row=>row?.source==='smart-kitchen-stock'&&row?.stockId);
    if(!rows.length)return true;
    if(typeof window.malixGetKitchenStock!=='function'||typeof window.malixDeductKitchenStockById!=='function'||typeof window.malixParseStrictKitchenAmount!=='function')return false;
    const latest=window.malixGetKitchenStock(),groups=new Map();
    for(const row of rows){
      const stockId=String(row.stockId),requested=window.malixParseStrictKitchenAmount(`${row.amount} ${row.unit}`);
      if(!requested){
        window.alert(`Mängden för ${row.displayFood||'maten'} kan inte tolkas säkert. Måltiden sparades inte.`);
        return false;
      }
      const group=groups.get(stockId);
      if(group&&group.group!==requested.group){
        window.alert(`Mängderna för ${row.displayFood||'maten'} använder inkompatibla enheter. Måltiden sparades inte.`);
        return false;
      }
      if(group)group.base+=requested.base;
      else groups.set(stockId,{stockId,group:requested.group,base:requested.base,label:row.displayFood||row.originalFood||'maten'});
    }
    const deductions=[];
    for(const group of groups.values()){
      const stock=latest.find(item=>String(item?.id)===group.stockId);
      if(!stock){window.alert(`${group.label} finns inte längre kvar i lagret. Måltiden sparades inte.`);return false}
      const stockParsed=window.malixParseStrictKitchenAmount(stock.amount),unit=baseUnitForGroup(group.group);
      if(!stockParsed||!unit||stockParsed.group!==group.group||group.base>stockParsed.base){
        window.alert(`Lagret för ${stock.item} har ändrats och den totala mängden kan inte användas säkert. Måltiden sparades inte.`);
        return false;
      }
      deductions.push({stockId:group.stockId,amount:group.base,unit,label:stock.item});
    }
    for(const deduction of deductions){
      const result=window.malixDeductKitchenStockById(deduction.stockId,deduction.amount,deduction.unit,{source:'Tog slut efter måltid'});
      const status=result?.results?.[0]?.status;
      if(!['updated','emptied'].includes(status)){
        window.alert(`Lagret för ${deduction.label||'maten'} kunde inte uppdateras säkert. Måltiden sparades inte.`);
        return false;
      }
    }
    return true;
  }
  const ensureDraft=form=>{if(!form._malixMealDraft||!Array.isArray(form._malixMealDraft.entries))form._malixMealDraft={entries:[]};return form._malixMealDraft};
  const entryText=entry=>{if(entry?.kind==='manual')return String(entry.text||'').trim();const name=String(entry?.displayFood||entry?.originalFood||'').trim();if(!name)return'';if(entry?.kind==='structured'&&entry.amount!=null&&entry.unit)return`${name} (${entry.amount} ${entry.unit})`;if(entry?.rawQuantity)return`${name} (${entry.rawQuantity})`;return name};
  function draftSnapshot(form){return ensureDraft(form).entries.map(x=>({...x}))}
  function renderDraft(form){
    const ta=form.querySelector('textarea[name="food"]');if(!ta)return;
    ta.value=ensureDraft(form).entries.map(entryText).filter(Boolean).join(', ');
    ta.dispatchEvent(new Event('input',{bubbles:true}));
    form.dispatchEvent(new CustomEvent('malix-meal-draft-changed',{bubbles:true,detail:{entries:draftSnapshot(form)}}));
  }
  function addDraftEntry(form,entry){const row={id:itemId(),...entry};ensureDraft(form).entries.push(row);renderDraft(form);return row.id}
  function updateDraftEntry(form,id,patch){const row=ensureDraft(form).entries.find(x=>String(x.id)===String(id));if(!row||!patch||typeof patch!=='object')return null;Object.assign(row,patch);renderDraft(form);return {...row}}
  function removeDraftEntry(form,id){const draft=ensureDraft(form);draft.entries=draft.entries.filter(x=>String(x.id)!==String(id));renderDraft(form)}
  function resetDraft(form){ensureDraft(form).entries=[];renderDraft(form)}
  function upsertManualEntry(form,text){
    const clean=String(text||'').trim(),draft=ensureDraft(form);if(!clean)return null;
    let row=draft.entries.find(x=>x.kind==='manual'&&x.source!=='reused-meal-text');
    if(row)row.text=clean;
    else{row={id:itemId(),kind:'manual',source:'manual',originalFood:null,displayFood:null,amount:null,unit:null,rawQuantity:null,text:clean};draft.entries.push(row)}
    renderDraft(form);return row.id;
  }
  window.malixMealDraftAdd=addDraftEntry;
  window.malixMealDraftUpdate=updateDraftEntry;
  window.malixMealDraftRemove=removeDraftEntry;
  window.malixMealDraftReset=resetDraft;
  window.malixMealDraftGet=draftSnapshot;
  window.malixMealDraftUpsertManual=upsertManualEntry;

  function ensureQuantityDialog(){
    let dialog=document.querySelector('#foodQuantityDialog');
    if(dialog)return dialog;
    dialog=document.createElement('dialog');
    dialog.id='foodQuantityDialog';
    dialog.className='food-quantity-dialog';
    dialog.innerHTML=`<form method="dialog" id="foodQuantityForm" class="panel calm">
      <h3 id="foodQuantityTitle">Mängd</h3>
      <p class="note" id="foodQuantityHelp">Välj mängd och enhet.</p>
      <div class="food-quantity-grid">
        <label>Mängd<input id="foodQuantityAmount" inputmode="decimal" autocomplete="off"></label>
        <label>Enhet<select id="foodQuantityUnit"></select></label>
      </div>
      <div class="food-quantity-actions">
        <button type="button" class="secondary" id="foodQuantityCancel">Avbryt</button>
        <button type="submit" class="primary" value="save">Lägg till</button>
      </div>
    </form>`;
    document.body.appendChild(dialog);
    dialog.querySelector('#foodQuantityCancel').addEventListener('click',()=>dialog.close('cancel'));
    dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close('cancel')});
    return dialog;
  }

  function addFood(form,food,editing=null){
    const shown=adapt(food),q=quantityFor(food),units=[...(q.units||[q.unit||'g'])],dialog=ensureQuantityDialog();
    const amountInput=dialog.querySelector('#foodQuantityAmount'),unitSelect=dialog.querySelector('#foodQuantityUnit'),title=dialog.querySelector('#foodQuantityTitle'),help=dialog.querySelector('#foodQuantityHelp'),quantityForm=dialog.querySelector('#foodQuantityForm');
    title.textContent=`Hur mycket ${shown.toLowerCase()}?`;
    help.textContent=units.length>1?'Välj den enhet som stämmer bäst med hur du mätte maten.':'Enheten är vald utifrån livsmedlet.';
    amountInput.value=editing?.amount||q.defaultAmount||'1';
    quantityForm.querySelector('[type="submit"]').textContent=editing?'Uppdatera':'Lägg till';
    if(editing?.unit&&!units.includes(editing.unit))units.push(editing.unit);
    unitSelect.innerHTML=units.map(unit=>`<option value="${esc(unit)}"${unit===(editing?.unit||q.unit||units[0])?' selected':''}>${esc(unit)}</option>`).join('');
    unitSelect.disabled=units.length===1;
    const onSubmit=e=>{
      e.preventDefault();
      const amount=String(amountInput.value).trim();
      const unit=unitSelect.value||q.unit||units[0];
      if(!amount){amountInput.focus();return}
      if(editing)updateDraftEntry(form,editing.id,{amount,unit});
      else addDraftEntry(form,{kind:'structured',source:'food-bank',originalFood:food,displayFood:shown,amount,unit,rawQuantity:null,text:null});
      quantityForm.removeEventListener('submit',onSubmit);
      dialog.close('save');
    };
    quantityForm.addEventListener('submit',onSubmit);
    dialog.addEventListener('close',()=>quantityForm.removeEventListener('submit',onSubmit),{once:true});
    dialog.showModal();
    setTimeout(()=>amountInput.select(),0);
  }

  function openManualEditor(form,id=null){
    const panel=form.querySelector('#manualMealEntry'),input=form.querySelector('#manualMealText');if(!panel||!input)return;
    const manual=ensureDraft(form).entries.find(x=>x.kind==='manual'&&(id!==null?String(x.id)===String(id):x.source!=='reused-meal-text'));
    input.dataset.editManualId=manual?String(manual.id):'';
    input.value=manual?.text||'';
    form.dataset.simpleStep='other';panel.hidden=false;
    form.querySelector('input[name="portion"]')?.closest('label')?.removeAttribute('hidden');
    setTimeout(()=>{input.focus();input.select()},0);
  }

  function renderSelected(form){
    const box=form.querySelector('#simpleMealSelected');if(!box)return;
    const entries=ensureDraft(form).entries;
    box.innerHTML=entries.length?`<strong>Det här har du valt:</strong><div class="selected-food-list">${entries.map(entry=>`<div class="selected-food-row"><span>${esc(entryText(entry))}</span><div class="chips">${entry.kind==='manual'?`<button type="button" class="secondary" data-edit-manual="${esc(entry.id)}">Ändra</button>`:entry.source==='food-bank'&&entry.id?`<button type="button" class="secondary" data-change-amount="${esc(entry.id)}">Ändra mängd</button>`:''}<button type="button" class="secondary" data-remove-meal-item="${esc(entry.id)}">Ta bort</button></div></div>`).join('')}</div><button type="button" class="secondary" id="clearSimpleMeal">Börja om</button>`:'<p class="note">Inget valt ännu.</p>';
    box.querySelectorAll('[data-remove-meal-item]').forEach(b=>b.addEventListener('click',()=>removeDraftEntry(form,b.dataset.removeMealItem)));
    box.querySelectorAll('[data-edit-manual]').forEach(b=>b.addEventListener('click',()=>openManualEditor(form,b.dataset.editManual)));
    box.querySelector('#clearSimpleMeal')?.addEventListener('click',()=>resetDraft(form));
    box.querySelectorAll('[data-change-amount]').forEach(b=>b.onclick=()=>{
      const row=entries.find(x=>x.id===b.dataset.changeAmount);
      if(row)addFood(form,row.originalFood,row);
    });
  }

  function collapseHistory(){const view=document.querySelector('#foodLog');if(!view||view.dataset.calmHistory==='1')return;view.dataset.calmHistory='1';const history=document.querySelector('#mealHistory'),heading=history?.previousElementSibling;if(history&&heading){const details=document.createElement('details');details.className='panel';details.style.marginTop='18px';const summary=document.createElement('summary');summary.innerHTML='<strong>✓ Dagens måltider</strong>';heading.replaceWith(details);details.append(summary,history)}const calendar=document.querySelector('#calendarGrid')?.closest('.panel');if(calendar){const details=document.createElement('details');details.dataset.foodHistoryDisclosure='1';details.className='panel';details.style.marginTop='14px';const summary=document.createElement('summary');summary.innerHTML='<strong>📅 Matkalender</strong>';calendar.replaceWith(details);details.append(summary,calendar)}}

  function init(){const form=document.querySelector('#mealForm');if(!form||form.dataset.simpleMealLog==='1')return;form.dataset.simpleMealLog='1';ensureDraft(form);const mealSelect=form.querySelector('select[name="meal"]'),mealLabel=mealSelect?.closest('label'),foodArea=form.querySelector('textarea[name="food"]'),foodLabel=foodArea?.closest('label'),portionLabel=form.querySelector('input[name="portion"]')?.closest('label');if(!mealSelect||!foodArea)return;
    const style=document.createElement('style');style.textContent=`#mealForm > *{display:none !important}#mealForm > #simpleMealFlow{display:block !important}#mealForm [data-ready-foods],#mealForm [data-takeaway-box]{display:none !important}#mealForm #simpleMealFlow .simple-step:not([hidden]){display:block !important}#mealForm #simpleMealFlow .meal-choice-grid{display:grid !important;grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr));gap:10px}#mealForm #simpleMealFlow .meal-choice-grid button{display:block !important;min-height:52px;text-align:left}#mealForm #simpleMealFlow .simple-food-search{display:block !important;width:100%;padding:12px;margin:8px 0}#mealForm #simpleMealFlow .simple-search-results{display:grid !important;grid-template-columns:1fr;gap:8px;margin-top:8px}#mealForm #simpleMealFlow .simple-search-results button{display:block !important;width:100%;text-align:left;min-height:46px}#mealForm #simpleMealFlow #simpleMealSelected{display:block !important;margin:14px 0}#mealForm #simpleMealFlow h3,#mealForm #simpleMealFlow p,#mealForm #simpleMealFlow strong,#mealForm #simpleMealFlow label{display:block !important}#mealForm[data-simple-step="food"] > button[type="submit"],#mealForm[data-simple-step="food"] > label:has(select[name="taste"]),#mealForm[data-simple-step="food"] > label:has(select[name="satiety"]){display:block !important}#mealForm[data-simple-step="other"] > label:has(input[name="portion"]),#mealForm[data-simple-step="other"] > button[type="submit"],#mealForm[data-simple-step="other"] > label:has(select[name="taste"]),#mealForm[data-simple-step="other"] > label:has(select[name="satiety"]){display:block !important}#mealForm[data-simple-step="ready"] [data-ready-foods],#mealForm[data-simple-step="ready"] > button[type="submit"],#mealForm[data-simple-step="ready"] > label:has(select[name="taste"]),#mealForm[data-simple-step="ready"] > label:has(select[name="satiety"]){display:block !important}#simpleMealFlow .simple-step{margin-top:14px}.selected-food-list{display:grid;gap:8px;margin:10px 0}.selected-food-row{display:flex!important;align-items:center;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid rgba(0,0,0,.08)}.selected-food-row span{display:block!important;flex:1}.selected-food-row .chips{display:flex!important;gap:6px}.selected-food-row button{display:block!important;width:auto!important;min-height:44px!important;white-space:nowrap}.manual-meal-actions{display:flex!important;gap:10px;margin-top:10px}.food-quantity-dialog{border:0;border-radius:18px;padding:0;max-width:min(92vw,440px);width:100%;box-shadow:0 20px 60px rgba(0,0,0,.24)}.food-quantity-dialog::backdrop{background:rgba(0,0,0,.35)}.food-quantity-dialog form{margin:0}.food-quantity-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:14px 0}.food-quantity-grid input,.food-quantity-grid select{width:100%;box-sizing:border-box}.food-quantity-actions{display:flex!important;justify-content:flex-end;gap:10px;margin-top:14px}@media(max-width:520px){.food-quantity-grid{grid-template-columns:1fr}.food-quantity-actions{flex-direction:column-reverse}.selected-food-row{align-items:flex-start;flex-direction:column}.manual-meal-actions{flex-direction:column-reverse}}
    #simpleMealFlow button,#simpleMealFlow summary{min-height:44px;overflow-wrap:anywhere}
    #simpleMealFlow .selected-food-row span{overflow-wrap:anywhere;min-width:0}
    #simpleMealFlow .chips{flex-wrap:wrap}
    #simpleMealFlow [hidden]{display:none!important}
    #simpleMealFlow button[aria-pressed=true]{outline:3px solid currentColor}
    #mealForm > #activeLogDateTop{display:grid!important;gap:4px}
    #mealForm:has(#manualMealEntry:not([hidden])) #simpleMealFlow #simpleMealSelected{display:none!important}
    #mealForm:has(#manualMealEntry:not([hidden])) #simpleFoodChoices,
    #mealForm:has(#manualMealEntry:not([hidden])) #simpleMealFlow #simpleExtraChoices{display:none!important}
    #mealForm[data-simple-step] > #mealNotes{display:block!important}
    #mealNotes summary{cursor:pointer;padding:12px 0}
    #simpleMealFlow .simple-food-search{box-sizing:border-box;font-size:1rem}
    `;document.head.appendChild(style);
    const flow=document.createElement('section');flow.id='simpleMealFlow';flow.className='panel calm';flow.innerHTML=`<div id="simpleMealStep1" class="simple-step"><h3>1. Vilken måltid?</h3><div class="meal-choice-grid">${mealTypes.map(([name,emoji])=>`<button type="button" class="secondary" data-simple-meal="${name}">${emoji} ${name}</button>`).join('')}</div></div><div id="simpleMealStep2" class="simple-step" hidden><h3>2. Vad åt du?</h3><p id="simpleMealFor" class="note"></p><div id="simpleFoodChoices"></div><div id="simpleMealSelected" aria-live="polite"></div><div id="simpleExtraChoices" class="meal-choice-grid"></div><div id="manualMealEntry" class="simple-step" hidden><label>Skriv själv<textarea id="manualMealText" rows="3" placeholder="Skriv det du åt eller drack"></textarea></label><div class="manual-meal-actions"><button type="button" class="secondary" id="cancelManualMeal">Avbryt</button><button type="button" class="primary" id="saveManualMeal">Klar</button></div></div></div>`;form.insertBefore(flow,form.querySelector("#activeLogDateTop")?.nextSibling||form.firstChild);if(mealLabel)mealLabel.hidden=true;if(foodLabel)foodLabel.hidden=true;foodArea.readOnly=true;if(portionLabel)portionLabel.hidden=true;
    const step2=flow.querySelector('#simpleMealStep2'),choiceRoot=flow.querySelector('#simpleFoodChoices'),extraRoot=flow.querySelector('#simpleExtraChoices'),mealFor=flow.querySelector('#simpleMealFor'),manualPanel=flow.querySelector('#manualMealEntry'),manualInput=flow.querySelector('#manualMealText');
    const notes=document.createElement('details');
    notes.id='mealNotes';notes.innerHTML='<summary>Smak och mättnad (frivilligt)</summary>';
    const submit=form.querySelector('button[type="submit"]');
    form.insertBefore(notes,submit);
    for(const name of ['taste','satiety']){
      const label=form.querySelector('select[name="'+name+'"]')?.closest('label');
      if(label)notes.append(label);
    }
    // The diary is the sole submit owner; it calls this before reading the draft.
    window.malixPrepareMealDraftForSave=target=>{
      if(target!==form)return false;
      if(!owner||owner!==accountIdentity()){
        window.alert('Kontot har ändrats. Öppna matloggen igen.');
        return false;
      }
      if(manualPanel.hidden)return true;
      if(!manualInput.value.trim()){manualInput.focus();return false}
      const id=manualInput.dataset.editManualId;
      const saved=id?updateDraftEntry(form,id,{text:manualInput.value.trim()}):upsertManualEntry(form,manualInput.value);
      if(!saved){
        window.alert('Valet har ändrats. Kopiera din text och öppna måltiden igen.');
        return false;
      }
      if(!id)manualInput.dataset.editManualId=String(saved);
      return true;
    };
    function searchFoods(query,type){if(window.MalixFoodBank?.search)return window.MalixFoodBank.search(query,type,18);const q=query.toLocaleLowerCase('sv-SE');return fallbackFoods.filter(food=>food.toLocaleLowerCase('sv-SE').includes(q)).slice(0,12)}
    const store=window.malixActiveStorage||window.malixFoodStorage;
    const accountIdentity=()=>window.malixActiveStorage?window.malixActiveStorage.sessionIdentity():localStorage.getItem('malixLocalOwnerV1');
    function renderFoodChoice(type){
      choiceRoot.innerHTML=`
        <label>Sök mat, recept eller rester
          <input id="simpleFoodSearch" class="simple-food-search" type="search" autocomplete="off" placeholder="Till exempel gröt">
        </label>
        <div id="simpleFoodResults" class="simple-search-results"></div>`;
      const input=choiceRoot.querySelector('input'), results=choiceRoot.querySelector('#simpleFoodResults');
      input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)e.preventDefault()};
      input.oninput=()=>{
        results.replaceChildren();
        const q=input.value.trim(),needle=stockNorm(q);
        const note=text=>{
          const p=document.createElement('p');
          p.className='note';p.textContent=text;results.append(p);
        };
        if(q&&(!needle||q.length<2))return note('Skriv minst två bokstäver.');
        const button=(label,action)=>{
          const b=document.createElement('button');
          b.type='button';b.className='secondary';b.textContent=label;
          b.onclick=()=>{if(results.contains(b)&&input.isConnected&&!mealSelect.disabled)action()};
          results.append(b);return b;
        };
        const clear=()=>{input.value='';results.replaceChildren()};
        const matches=name=>stockNorm(name).includes(needle);
        const ready=window.malixAccountDataReady?.(true)===true;
        if(!q&&ensureDraft(form).entries.length)return;
        try{
          if(ready){
            const meals=store.read('malix-meals'), token=store.token(meals);
            const favorites=new Set(window.malixRecipeFavorites().map(x=>String(x.recipeId)));
            const recipes=(window.malixInspirationRecipes?.()||[]).filter(r=>r.name&&(q?matches(r.name):favorites.has(String(r.id))));
            const previous=new Map();
            for(const m of meals){
              const name=String(m.food||'').trim();
              if(!name||(!q&&m.meal!==type)||!matches(name))continue;
              previous.set(name,(previous.get(name)||0)+1);
            }
            const reuse=name=>{
              if(!store.current(token)){clear();return}
              addDraftEntry(form,{kind:'manual',source:'reused-meal-text',text:name,originalFood:null,displayFood:null,amount:null,unit:null,rawQuantity:null});
              clear();
            };
            if(q)for(const row of stockSearch(q)){
              const label=[row.item,window.malixKitchenKindLabel(row),row.place,row.amount].join(' · ');
              button('Mitt kök · '+label,()=>{
                if(store.current(token)&&addKitchenStockCandidate(form,row))clear();
              }).dataset.kitchenStockId=row.id;
            }
            if(previous.size||recipes.length)note('Tidigare måltider och recept kopieras som text utan lagerändring. Andra val kan påverka lagret när du sparar.');
            const names=[...previous.keys()];
            if(!q)names.sort((a,b)=>previous.get(b)-previous.get(a));
            for(const name of names.slice(0,3))button('Tidigare · '+name,()=>reuse(name));
            for(const r of recipes.slice(0,3))button((favorites.has(String(r.id))?'Favorit · ':'Recept · ')+r.name,()=>reuse(r.name));
          }
        }catch(error){store.report(error,'#mealSaved')}
        const foods=q?searchFoods(q,type):({
          Frukost:['Ägg','Yoghurt','Havregrynsgröt'],Lunch:['Kyckling','Ris','Tomat'],
          Middag:['Potatis','Lax','Broccoli'],Mellanmål:['Banan','Kvarg','Äpple'],
          Kvällsmål:['Smörgås','Mjölk','Ägg']
        }[type]||[]);
        if(!q&&results.childElementCount)return;
        if(!q)note('Förslag till '+type.toLowerCase());
        for(const food of foods){
          button(adapt(food),()=>addFood(form,food)).dataset.searchFood=food;
        }
        if(!results.childElementCount)note('Ingen träff. Välj Skriv själv.');
      };
      input.oninput();
    }
    for(const event of ['malix-food-preferences-changed','malix-smart-kitchen-updated','malix-recipe-favorites-changed']){
      document.addEventListener(event,()=>choiceRoot.querySelector('input')?.oninput());
    }
    let owner=accountIdentity();
    const onAccount=()=>{
      const next=accountIdentity();
      if(next===owner){choiceRoot.querySelector('input')?.oninput();return}
      owner=next;
      choiceRoot.replaceChildren();resetDraft(form);manualInput.value='';manualInput.dataset.editManualId='';manualPanel.hidden=true;form.reset();
      document.querySelector('#foodQuantityDialog[open]')?.close();
    };
    document.addEventListener('malix-account-data-ready',onAccount);
    // Legacy search hides private results during sync or entitlement verification.
    // Re-evaluate the existing query when the real gates settle, without weakening them.
    if(!window.malixActiveStorage){
      document.addEventListener('malix-legacy-sync-settled',onAccount);
      document.addEventListener('malix-entitlement-changed',onAccount);
    }
    if(window.malixActiveStorage)document.addEventListener('malix-transactional-updated',()=>{if(owner!==accountIdentity()||!store.ready())onAccount()});
    function chooseMeal(type){
      if(!manualPanel.hidden&&manualInput.value.trim()&&!window.malixPrepareMealDraftForSave(form))return;
      mealSelect.value=type;mealSelect.dispatchEvent(new Event('change',{bubbles:true}));sessionStorage.setItem('malix-selected-meal-type',type);form.dataset.simpleStep='food';mealFor.textContent=`Du loggar: ${type}`;flow.querySelectorAll('[data-simple-meal]').forEach(b=>b.setAttribute('aria-pressed',String(b.classList.toggle('active',b.dataset.simpleMeal===type))));renderFoodChoice(type);const recipeAllowed=mealTypes.some(([name])=>name===type),readyAllowed=['Lunch','Middag'].includes(type);extraRoot.innerHTML=`${recipeAllowed?'<button type="button" class="secondary" data-simple-action="recipe">📖 Välj recept</button>':''}${readyAllowed?'<button type="button" class="secondary" data-simple-action="ready">⚡ Färdigt & enkelt</button>':''}<button type="button" class="secondary" data-simple-action="other">➕ Skriv själv</button>`;step2.hidden=false;manualPanel.hidden=true;renderSelected(form)}
    flow.querySelectorAll('[data-simple-meal]').forEach(b=>b.addEventListener('click',()=>chooseMeal(b.dataset.simpleMeal)));
    form.addEventListener('malix-meal-draft-changed',()=>{
      renderSelected(form);
      const input=choiceRoot.querySelector('input');
      if(input&&ensureDraft(form).entries.length){
        input.value='';choiceRoot.querySelector('#simpleFoodResults').replaceChildren();
      }
    });
    flow.addEventListener('click',e=>{const b=e.target.closest('[data-simple-action]');if(!b)return;const action=b.dataset.simpleAction;if(action==='recipe'){sessionStorage.setItem('malix-selected-meal-type',mealSelect.value);const trigger=document.querySelector('[data-calm-open="recipeBank"]')||document.querySelector('[data-open="recipeBank"]');if(trigger)trigger.click();return}if(action==='other'){openManualEditor(form);if(portionLabel)portionLabel.hidden=false;manualPanel.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});return}form.dataset.simpleStep=action;manualPanel.hidden=true;setTimeout(()=>document.querySelector('[data-ready-foods]')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'}),0)});
    flow.querySelector('#saveManualMeal')?.addEventListener('click',()=>{if(!window.malixPrepareMealDraftForSave(form))return;manualInput.dataset.editManualId='';manualPanel.hidden=true;form.dataset.simpleStep='food';if(portionLabel)portionLabel.hidden=true});
    flow.querySelector('#cancelManualMeal')?.addEventListener('click',()=>{manualPanel.hidden=true;manualInput.value='';manualInput.dataset.editManualId='';form.dataset.simpleStep='food';if(portionLabel)portionLabel.hidden=true});
    // Diary owns coordinated saving; do not deduct from a separate submit listener.
    form.addEventListener('reset',()=>setTimeout(()=>{notes.open=false;choiceRoot.replaceChildren();resetDraft(form);form.removeAttribute('data-simple-step');sessionStorage.removeItem('malix-selected-meal-type');step2.hidden=true;manualPanel.hidden=true;manualInput.value='';foodLabel.hidden=true;if(portionLabel)portionLabel.hidden=true;flow.querySelectorAll('[data-simple-meal]').forEach(b=>{b.classList.remove('active');b.setAttribute('aria-pressed','false')})},0));
    renderSelected(form);collapseHistory()}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
