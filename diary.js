(() => {
  const escFood=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const form = document.querySelector('#mealForm');
  if (!form) return;
  const localKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const mealDateKey = meal => meal.date ? localKey(new Date(meal.date)) : window.malixActiveStorage?null:localKey(new Date());
  const todayKey = () => localKey(new Date());
  const activeKey = () => window.malixSelectedDateKey || todayKey();
  const transactional=window.malixActiveStorage,storage=transactional||window.malixFoodStorage;
  const session=()=>transactional?.sessionIdentity()||null;
  let pending=false,shownSession=session();
  const isLocked = key => transactional?transactional.foodDateLocked(key):window.malixFoodDayLocked ? window.malixFoodDayLocked(key) : localStorage.getItem(`malix-day-finalized-${key}`) === 'true';
  const commonVegetables = ['Tomat','Gurka','Gul lök','Rödlök','Vitlök','Purjolök','Sallad','Paprika','Morot','Broccoli','Blomkål','Vitkål','Rödkål','Spetskål','Spenat','Ärtor','Majs','Zucchini','Aubergine','Champinjoner','Selleri','Sockerärtor','Haricots verts','Rödbetor','Avokado','Wokgrönsaker'];
  const saucesSides = ['Sås','Tzatziki','Fetaostkräm','Filmjölkssås','Potatissallad','Coleslaw','Rödbetssallad','Inlagd gurka','Smörgåsgurka','Lingonsylt','Jordgubbssylt','Hallonsylt','Blåbärssylt','Blandsylt','Marmelad','Ketchup','Senap','Dijonsenap','Dressing','Vitlöksdressing','Caesardressing','Rhode Island-dressing','Hamburgerdressing','Majonnäs','Remouladsås'];
  const breakfastCatalog = {'Bröd & gryn':['Brödskiva','Knäckebröd','Rostat bröd','Müsli','Havregrynsgröt','Overnight oats'],'Mejeri':['Mjölk','Filmjölk','Yoghurt','Kvarg','Turkisk yoghurt'],'Pålägg':['Ostskiva','Ägg','Skinka','Kalkon','Brieost','Färskost','Kaviar','Leverpastej','Makrill i tomatsås','Salami','Mjukost','Messmör','Jordnötssmör','Marmelad','Lingonsylt','Jordgubbssylt','Hallonsylt','Blåbärssylt','Blandsylt','Honung','Avokado','Hummus'],'Frukt & grönt':['Banan','Äpple','Päron','Apelsin','Bär','Tomat','Gurka','Paprika','Sallad','Avokado','Rödlök'],'Dryck':['Kaffe','Te','Vatten','Juice']};
  const catalog = {
    Frukost: breakfastCatalog,
    Lunch:{'Maträtt':['Maträtt från receptbanken','Soppa','Sallad','Smörgåsmåltid','Gryta'],'Protein':['Fisk','Kyckling','Kött','Köttfärs','Ägg','Bönor/linser','Tofu'],'Tillbehör':['Potatis','Ris','Pasta','Bröd','Bulgur','Couscous'],'Grönsaker':commonVegetables,'🥫 Såser, röror & tillbehör':saucesSides,'Dryck':['Vatten','Mjölk']},
    Middag:{'Maträtt':['Maträtt från receptbanken','Gryta','Soppa','Ugnsrätt','Pasta','Wok'],'Protein':['Fisk','Kyckling','Kött','Köttfärs','Ägg','Bönor/linser','Tofu'],'Tillbehör':['Potatis','Ris','Pasta','Rotfrukter','Bröd','Bulgur','Couscous'],'Grönsaker':commonVegetables,'🥫 Såser, röror & tillbehör':saucesSides,'Dryck':['Vatten','Mjölk']},
    Mellanmål:{'Snabbt':['Frukt','Yoghurt','Kvarg','Smörgås','Ägg','Smoothie'],'Till':['Müsli','Bär','Ostskiva','Tomat','Gurka','Paprika','Morot','Marmelad','Jordgubbssylt','Hallonsylt'],'Dryck':['Kaffe','Te','Vatten','Mjölk']},
    Kvällsmål: breakfastCatalog
  };
  const selected=[]; let editingStorageIndex=null, editingToken=null, historyToken=null; const submitButton=form.querySelector('button[type="submit"]');
  const firstLabel=form.querySelector('label'); const topDate=document.createElement('div'); topDate.id='activeLogDateTop'; topDate.className='active-log-date'; form.insertBefore(topDate,firstLabel);
  const textareaLabel=form.querySelector('textarea[name="food"]').closest('label'); const picker=document.createElement('section'); picker.className='meal-picker'; picker.innerHTML=`<h3>Välj det som ingick</h3><p class="note">Tryck på det som ingick i måltiden. När du redigerar en sparad frukost, lunch eller middag visas samma val igen så att du kan lägga till det du glömde.</p><div id="foodGroups"></div><div class="panel calm" style="margin:12px 0"><strong>Din måltid</strong><div id="selectedFoods" class="chips"><span class="note">Inget valt ännu.</span></div></div><p id="editMealNotice" class="status"></p>`; form.insertBefore(picker,textareaLabel);
  textareaLabel.querySelector('textarea').required=false; textareaLabel.querySelector('textarea').placeholder='Skriv här om något saknas i listan'; textareaLabel.firstChild.textContent='Något annat?';
  const mealSelect=form.querySelector('select[name="meal"]'), groupsEl=picker.querySelector('#foodGroups'), selectedEl=picker.querySelector('#selectedFoods'), editNotice=picker.querySelector('#editMealNotice');
  function activeDateLabel(){const d=new Date(`${activeKey()}T12:00:00`);return new Intl.DateTimeFormat('sv-SE',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(d)}
  function renderActiveDate(){const key=activeKey();topDate.innerHTML=isLocked(key)?`<strong>🔒 ${activeDateLabel()}</strong><span>Dagen är låst.</span>`:`<strong>📅 ${activeDateLabel()}</strong><span>Det är den här dagen du loggar på.</span>`;[...form.elements].forEach(el=>el.disabled=isLocked(key))}
  function isFoodSelected(food){return selected.some(item=>item.food===food)}
  function renderGroups(){groupsEl.innerHTML='';Object.entries(catalog[mealSelect.value]||{}).forEach(([group,foods])=>{const block=document.createElement('fieldset');block.innerHTML=`<legend>${group}</legend><div class="chips">${foods.map(food=>`<button type="button" class="${isFoodSelected(food)?'active':''}" data-food="${food}" aria-pressed="${isFoodSelected(food)}">${food}</button>`).join('')}</div>`;groupsEl.appendChild(block)});groupsEl.querySelectorAll('[data-food]').forEach(button=>button.addEventListener('click',()=>addFood(button.dataset.food)))}
  function addFood(food){if(food==='Maträtt från receptbanken'){if(transactional)recipeOrigin=storage.capture('malix-meals');window.malixRecipeReturnToFoodLog=true;window.malixRecipeLogMealType=mealSelect.value;window.malixRecipeLogDateKey=activeKey();if(typeof show==='function')show('recipeBank');return}const i=selected.findIndex(item=>item.food===food);if(i>=0){selected.splice(i,1);renderSelected();renderGroups();return}const quantity=prompt(`Hur mycket ${food.toLowerCase()}?\nDu kan skriva t.ex. 200 g, 1 msk, 2 tsk, 0,5 dl eller 1 portion.`,defaultAmount(food));if(quantity===null)return;selected.push({food,quantity:quantity.trim()||'1 portion'});renderSelected();renderGroups()}
  function defaultAmount(food){if(/potatissallad|coleslaw|rödbetssallad/i.test(food))return '200 g';if(/ketchup|senap|dressing|majonnäs|remoulad|sylt|marmelad|inlagd gurka|smörgåsgurka|tzatziki|fetaostkräm|filmjölkssås|sås/i.test(food))return '1 msk';if(/bröd|knäcke|ost|kaviar|pastej|makrill|salami|mjukost|messmör|honung|hummus/i.test(food))return '1 portion';if(/kaffe|te/i.test(food))return '1 kopp';if(/mjölk|fil|yoghurt|kvarg/i.test(food))return '2 dl';if(/müsli|gröt|oats/i.test(food))return '1 dl';if(/frukt|banan|äpple|päron|apelsin|ägg/i.test(food))return '1 st';return '1 portion'}
  function renderSelected(){selectedEl.innerHTML=selected.length?selected.map((item,index)=>`<button type="button" data-remove="${index}" class="active">${escFood(item.food)}: ${escFood(item.quantity)} ×</button>`).join(''):'<span class="note">Inget valt ännu.</span>';selectedEl.querySelectorAll('[data-remove]').forEach(button=>button.addEventListener('click',()=>{selected.splice(Number(button.dataset.remove),1);renderSelected();renderGroups()}))}
  function knownFoodsForMeal(type){return Object.values(catalog[type]||{}).flat().filter(x=>x!=='Maträtt från receptbanken')}
  function loadMealIntoPicker(meal){
    selected.length=0;
    mealSelect.value=meal.meal||'Middag';
    const textarea=form.querySelector('textarea[name="food"]');
    textarea.value='';
    const simpleFlow=form.querySelector('#simpleMealFlow');
    const canUseDraft=simpleFlow&&typeof window.malixMealDraftReset==='function'&&typeof window.malixMealDraftAdd==='function'&&typeof window.malixMealDraftGet==='function';
    if(canUseDraft){
      const mealButton=[...simpleFlow.querySelectorAll('[data-simple-meal]')].find(button=>button.dataset.simpleMeal===mealSelect.value);
      mealButton?.click();
      window.malixMealDraftReset(form);
      const savedItems=Array.isArray(meal.items)?meal.items.filter(item=>item&&typeof item==='object'):[];
      if(savedItems.length){
        savedItems.forEach(item=>window.malixMealDraftAdd(form,{...item}));
      }else{
        const otherButton=simpleFlow.querySelector('[data-simple-action="other"]');
        otherButton?.click();
        const legacyText=String(meal.food||'').trim();
        const manualId=legacyText?window.malixMealDraftUpsertManual(form,legacyText):null;
        const manualInput=form.querySelector('#manualMealText');
        if(manualInput){manualInput.value=legacyText;manualInput.dataset.editManualId=manualId?String(manualId):'';}
      }
    }else{
      const parts=String(meal.food||'').split(/,\s*/).filter(Boolean),known=knownFoodsForMeal(mealSelect.value),unknown=[];
      parts.forEach(part=>{const match=part.match(/^(.*?)\s*\((.*?)\)$/),food=(match?match[1]:part).trim(),quantity=match?match[2].trim():'';if(known.includes(food)||(meal.recipeId&&part===meal.food))selected.push({food,quantity:quantity||meal.portion||'1 portion'});else unknown.push(part)});
      if(!selected.length&&meal.food){if(meal.recipeId)selected.push({food:meal.food,quantity:meal.portion||'1 portion'});else textarea.value=unknown.join(', ')}else textarea.value=unknown.join(', ');
    }
    form.querySelector('input[name="portion"]').value=meal.portion||'';
    form.querySelector('select[name="taste"]').value=meal.taste||'';
    form.querySelector('select[name="satiety"]').value=meal.satiety||'';
    renderGroups();renderSelected();renderActiveDate();
  }
  function stopEditing(){editingStorageIndex=null;editingToken=null;if(submitButton)submitButton.textContent='Spara måltid';editNotice.textContent=''}
  let recipeOrigin=null;
  window.malixAddRecipeToMealLog=(recipeName,recipeId='')=>{
    if(!recipeName)return;

    const key=window.malixRecipeLogDateKey||activeKey();
    if(isLocked(key)){alert('Den här dagen är låst och kan inte ändras.');return}
    const mealType=window.malixRecipeLogMealType||mealSelect.value||'Middag';
    if(transactional){
      if(pending||!storage.ready()||editingStorageIndex!==null)return false;
      const owner=session(),expected=recipeOrigin||storage.capture('malix-meals');
      pending=true;form.inert=true;
      return storage.logRecipeMeal({date:key,name:recipeName,recipeId,meal:mealType},expected).then(added=>{
        if(owner===session()&&storage.ready()){recipeOrigin=null;finish(!added)}
        return added;
      }).catch(e=>{if(owner===session()){storage.report(e,'#mealSaved');recipeOrigin=null}return false})
        .finally(()=>{pending=false;form.inert=false});
    }
    const meals=storage.read('malix-meals');
    const date=new Date(`${key}T12:00:00`);
    const duplicate=meals.some(meal=>mealDateKey(meal)===key&&String(meal.meal||'')===mealType&&String(meal.food||'')===String(recipeName));
    if(!duplicate){
      meals.unshift({meal:mealType,food:recipeName,portion:'1 portion',taste:'',satiety:'',recipeId:recipeId||undefined,source:'receptbank',date:date.toISOString()});
      storage.write('malix-meals',meals);
    }
    finish(duplicate);
    function finish(duplicate){
    window.malixSelectedDateKey=key;
    mealSelect.value=mealType;
    selected.length=0;
    renderSelected();renderGroups();renderActiveDate();
    window.malixRecipeReturnToFoodLog=false;
    window.malixRecipeLogMealType=null;
    window.malixRecipeLogDateKey=null;
    window.renderMeals();
    document.dispatchEvent(new CustomEvent('malix-day-changed'));
    document.dispatchEvent(new CustomEvent('malix-meals-updated'));
    const saved=document.querySelector('#mealSaved');if(saved)saved.textContent=duplicate?`${recipeName} finns redan i ${mealType.toLowerCase()} för den här dagen.`:`${recipeName} lades till i ${mealType.toLowerCase()} ✓`;
    if(typeof show==='function')show('foodLog');
    }
  };
  const kitchenNorm=s=>window.malixKitchenIdentityName(s);
  const kitchenResult=()=>({updated:0,emptied:0,results:[]});
  function mergeKitchenResult(target,part){
    target.updated+=Number(part?.updated||0);
    target.emptied+=Number(part?.emptied||0);
    if(Array.isArray(part?.results))target.results.push(...part.results);
    if(part?.unavailable)target.unavailable=true;
    return target;
  }
  function pushKitchenResult(target,item,status,extra={}){
    target.results.push({item:String(item||''),status,...extra});
    return target;
  }
  // All meal-related changes are staged on the exact read kitchen object.
  function processNewMealKitchen(items,stock){
    const result=window.malixStageMealStock(stock,items),asked=new Set();
    const stage=(item,quantity)=>{
      const parsed=window.malixParseStrictKitchenAmount(quantity),available=window.malixParseStrictKitchenAmount(item.amount);
      if(!parsed||!available||parsed.group!==available.group){pushKitchenResult(result,item.item,'invalid_amount');return}
      if(parsed.ticks>available.ticks){
        if(confirm('Lagret visar '+item.amount+' '+item.item+'. Vill du markera just den lagerposten som förbrukad?'))mergeKitchenResult(result,window.malixStageMealEmpty(stock,item.id));
        else pushKitchenResult(result,item.item,'user_left_unchanged');
        return;
      }
      mergeKitchenResult(result,window.malixStageKitchenDeduction(stock,item.id,quantity,item.amount));
    };
    for(const entry of items){
      if(entry?.source==='smart-kitchen-stock'||entry?.kind==='manual')continue;
      if(!(entry?.kind==='structured'&&entry.source==='food-bank')&&entry?.kind!=='semi-structured')continue;
      const name=String(entry.displayFood||entry.originalFood||'').trim(),quantity=entry.kind==='structured'?entry.amount+' '+entry.unit:entry.rawQuantity;
      if(!name||!window.malixParseStrictKitchenAmount(quantity)){pushKitchenResult(result,name,'invalid_amount');continue}
      const candidates=window.malixKitchenCandidates(stock,name,{ingredientId:entry.ingredientId});
      if(candidates.length){const chosen=window.malixChooseKitchenCandidate(candidates,name);if(chosen)stage(chosen,quantity);else pushKitchenResult(result,name,'user_left_unchanged');continue}
      const key=kitchenNorm(name);
      // A cooked dish or a previously consumed linked row must not become an automatic shopping entry.
      if(items.some(x=>x.source==='smart-kitchen-stock'&&kitchenNorm(x.originalFood)===key)){pushKitchenResult(result,name,'user_left_unchanged');continue}
      if(!asked.has(key)&&confirm(name+' finns inte registrerad hemma. Vill du lägga den på PLUS-listan?')){
        asked.add(key);pushKitchenResult(result,name,'no_match',{shoppingAction:window.malixStageMealShopping(stock,name)?'added':'duplicate'});
      }else{asked.add(key);pushKitchenResult(result,name,'no_match',{shoppingAction:'declined'})}
    }
    if(items.some(x=>x?.kind==='manual'&&x.source==='manual')&&stock.stock.length&&confirm('Vill du också justera en lagerpost för det du skrev?')){
      const list=stock.stock.map((x,i)=>(i+1)+'. '+x.item+' · '+x.place+' · '+x.amount).join('\n');
      const answer=prompt('Välj lagerpostens nummer.\n\n'+list,'');
      if(answer!==null&&/^\d+$/.test(answer.trim())){
        const item=stock.stock[Number(answer)-1];
        if(item){const quantity=prompt('Hur mycket använde du av '+item.item+'? Ange mängd och enhet.','');if(quantity!==null)stage(item,quantity)}
      }
    }
    return result;
  }
  function mealKitchenFeedback(result){
    if(result?.unavailable)return'Kyl, frys & skafferi kunde inte uppdateras just nu.';
    const rows=result?.results||[],handledNoMatch=rows.filter(row=>row.status==='no_match'&&row.shoppingAction),genericUnresolved=rows.filter(row=>['no_match','multiple_matches','invalid_amount','incompatible_unit','insufficient_stock','skipped_unstructured'].includes(row.status)&&!row.shoppingAction),left=rows.filter(row=>row.status==='user_left_unchanged').length;
    const parts=[];
    if(result?.updated)parts.push(`Lagret uppdaterades för ${result.updated} vara${result.updated===1?'':'or'}.`);
    if(result?.emptied)parts.push(`${result.emptied} lagerpost${result.emptied===1?'':'er'} tog slut.`);
    handledNoMatch.forEach(row=>{
      if(row.shoppingAction==='added')parts.push(`${row.item} finns inte registrerad i Kyl, frys & skafferi. ${row.item} lades på PLUS-listan.`);
      else if(row.shoppingAction==='duplicate')parts.push(`${row.item} finns inte registrerad i Kyl, frys & skafferi. ${row.item} finns redan på PLUS-listan.`);
      else if(row.shoppingAction==='declined')parts.push(`${row.item} finns inte registrerad i Kyl, frys & skafferi.`);
    });
    if(genericUnresolved.length){
      if(!result?.updated&&!result?.emptied)parts.push('Kyl, frys & skafferi ändrades inte eftersom varorna inte kunde uppdateras säkert.');
      else parts.push(`${genericUnresolved.length} vara${genericUnresolved.length===1?'':'or'} kunde inte uppdateras säkert.`);
    }
    if(left&&!result?.updated&&!result?.emptied&&!genericUnresolved.length&&!handledNoMatch.length)parts.push('Kyl, frys & skafferi lämnades oförändrat.');
    else if(left)parts.push(`${left} lagerjustering${left===1?'':'ar'} lämnades oförändrad${left===1?'':'e'}.`);
    return parts.join(' ');
  }
  function showNewMealSavedStatus(result){
    const saved=document.querySelector('#mealSaved');if(!saved)return;
    const mealMessage=`Måltiden är sparad på ${activeDateLabel()} ✓`,kitchenMessage=mealKitchenFeedback(result);
    saved.style.whiteSpace='pre-line';
    saved.textContent=kitchenMessage?`${mealMessage}\n${kitchenMessage}`:mealMessage;
  }
  function resolveEditInsufficient(row,stockItem,result){
    if(!row?.stockId||!stockItem){pushKitchenResult(result,row?.item||'','insufficient_stock',row||{});return}
    const useZero=window.confirm(`Lagret visar ${row.currentAmount||stockItem.amount||'okänd mängd'} ${stockItem.item}. Du vill justera med ${row.requestedAmount||'mer'}.\n\nOK: Sätt lagret till 0 och lägg varan på PLUS-listan.\nAvbryt: Lämna lagret oförändrat.`);
    if(useZero&&typeof window.malixEmptyKitchenStockById==='function'){
      mergeKitchenResult(result,window.malixEmptyKitchenStockById(row.stockId,'Tog slut efter lagerjustering'));
    }else{
      pushKitchenResult(result,stockItem.item,'user_left_unchanged',{stockId:row.stockId,requestedAmount:row.requestedAmount,currentAmount:row.currentAmount,reason:'edit_insufficient_stock'});
    }
  }
  function adjustCurrentStockAfterEdit(){
    const result=kitchenResult();
    if(!window.confirm('Måltiden är uppdaterad.\n\nVill du också justera något i Kyl, frys & skafferi?')){
      pushKitchenResult(result,'','user_left_unchanged',{reason:'edit_declined'});
      return result;
    }
    const stock=currentKitchenStock();
    if(!stock.length){pushKitchenResult(result,'','no_match',{reason:'no_stock_available'});return result}
    const list=stock.map((item,index)=>`${index+1}. ${item.item} · ${item.place||''} · ${item.amount||''}`).join('\n');
    const answer=window.prompt(`Vilken lagerpost vill du justera?\nSkriv numret.\n\n${list}`,'');
    if(answer===null||!String(answer).trim()){pushKitchenResult(result,'','user_left_unchanged',{reason:'edit_stock_cancelled'});return result}
    const choice=Number(String(answer).trim())-1,stockItem=Number.isInteger(choice)?stock[choice]:null;
    if(!stockItem){pushKitchenResult(result,'','no_match',{reason:'invalid_stock_selection'});return result}
    const amount=window.prompt(`Hur mycket vill du justera bort från ${stockItem.item} nu?\nSkriv mängd och enhet, till exempel 2 dl eller 200 g.`,'');
    if(amount===null||!String(amount).trim()){pushKitchenResult(result,stockItem.item,'user_left_unchanged',{stockId:stockItem.id,reason:'edit_amount_cancelled'});return result}
    const amountText=String(amount).trim();
    if(typeof window.malixParseStrictKitchenAmount!=='function'||!window.malixParseStrictKitchenAmount(amountText)){
      pushKitchenResult(result,stockItem.item,'invalid_amount',{stockId:stockItem.id,requestedAmount:amountText,currentAmount:stockItem.amount});
      return result;
    }
    if(typeof window.malixDeductKitchenStockById!=='function'){result.unavailable=true;return result}
    const part=window.malixDeductKitchenStockById(stockItem.id,amountText,null,{source:'Tog slut efter lagerjustering'}),row=part?.results?.[0];
    if(row?.status==='insufficient_stock')resolveEditInsufficient(row,stockItem,result);
    else mergeKitchenResult(result,part);
    return result;
  }
  function showEditedMealStatus(mealType,result){
    const saved=document.querySelector('#mealSaved');if(!saved)return;
    const mealMessage=`${mealType} är uppdaterad ✓`,kitchenMessage=mealKitchenFeedback(result);
    saved.style.whiteSpace='pre-line';
    saved.textContent=kitchenMessage?`${mealMessage}\n${kitchenMessage}`:mealMessage;
  }

  mealSelect.addEventListener('change',()=>{if(editingStorageIndex!==null)return;selected.length=0;renderGroups();renderSelected()});
  form.addEventListener('submit',async event=>{
    event.preventDefault();event.stopImmediatePropagation();
    if(pending)return;
    if(editingStorageIndex!==null&&!validToken(editingToken)){staleMeal();return}
    const key=editingStorageIndex!==null?mealDateKey(JSON.parse(editingToken.raw)[editingStorageIndex]):activeKey();if(isLocked(key)){alert('Den här dagen är låst och kan inte ändras.');return}
    if(window.malixAccountDataReady?.(true)!==true){staleMeal();return}
    if(window.malixPrepareMealDraftForSave?.(form)===false)return;
    const textarea=form.querySelector('textarea[name="food"]'),ownText=textarea.value.trim(),pickedText=selected.map(item=>`${item.food} (${item.quantity})`).join(', '),foodText=[pickedText,ownText].filter(Boolean).join(', ');
    if(!foodText){alert('Välj minst ett livsmedel eller skriv vad du åt.');return}
    const values=Object.fromEntries(new FormData(form).entries());values.food=foodText;
    const items=typeof window.malixMealDraftGet==='function'?window.malixMealDraftGet(form):[];
    let meals;try{meals=storage.read('malix-meals')}catch(e){storage.report(e,'#mealSaved');return}
    if(transactional){
      const started=session(),editing=editingStorageIndex!==null;
      const expected=editing?editingToken:storage.token(meals);
      // The exact history token and selected day are passed into the
      // authoritative transaction; the PLUS path commits all affected keys.
      pending=true;form.inert=true;document.querySelector('#mealSaved').textContent='';
      try{
        let kitchenResult={results:[],updated:0,emptied:0};
        if(!editing&&storage.foodPlan()==='plus'){
          const stock=storage.read('malix-smart-kitchen-v1'),kt=storage.token(stock);
          kitchenResult=processNewMealKitchen(items,stock);
          await storage.registerFoodOperation({kind:'meal',id:crypto.randomUUID(),date:key,plus:true,values,items,effects:kitchenResult.results},{meals:expected,kitchen:kt});
        }else await storage.mutateMeal({action:editing?'edit':'add',date:key,index:editingStorageIndex,values,items},expected);
        if(session()!==started||!storage.ready()||activeKey()!==key)return;
        if(editing)showEditedMealStatus(values.meal,{results:[]});else showNewMealSavedStatus(kitchenResult);
        form.reset();selected.length=0;stopEditing();renderSelected();renderGroups();
        document.dispatchEvent(new CustomEvent('malix-day-changed'));
        document.dispatchEvent(new CustomEvent('malix-meals-updated'));
      }catch(e){if(session()===started&&storage.ready())storage.report(e,'#mealSaved')}
      finally{pending=false;form.inert=false;window.renderMeals()}
      return;
    }
    if(editingStorageIndex!==null&&meals[editingStorageIndex]){
      const original=meals[editingStorageIndex];
      meals[editingStorageIndex]={...original,...values,items,date:original.date};
      // Historical corrections describe what happened; never replay a past stock debit.
      try{storage.commit([['malix-meals',meals]])}catch(e){storage.report(e,'#mealSaved');return}
      showEditedMealStatus(values.meal,{results:[]});
    }else{
      const date=new Date(`${key}T12:00:00`),store=storage;
      try{
        const changes=[['malix-meals',meals]],linked=items.filter(x=>x?.source==='smart-kitchen-stock');
        let kitchenResult={updated:0,emptied:0,results:[]};
        const plus=window.malixHasKitchenAccess?.()===true;
        if(linked.length&&!plus)throw Error('PLUS-behörigheten är inte redo. Ta bort lagerposten eller öppna måltiden igen. Inget har sparats.');
        if(items.length&&plus){const stock=store.read('malix-smart-kitchen-v1'),before=JSON.stringify(stock);kitchenResult=processNewMealKitchen(items,stock);if(window.malixHasKitchenAccess?.()!==true)throw Error('PLUS-behörigheten har ändrats. Inget har sparats.');if(JSON.stringify(stock)!==before)changes.push(['malix-smart-kitchen-v1',stock]);else store.requireCurrent(store.token(stock))}
        meals.unshift({...values,items,date:date.toISOString(),stockEffects:kitchenResult.results});
        if(isLocked(key))throw Error('Dagen är låst.');store.commit(changes);
        if(changes.length>1){window.malixRenderSmartKitchen?.();document.dispatchEvent(new CustomEvent('malix-smart-kitchen-updated'))}
        showNewMealSavedStatus(kitchenResult);
      }catch(e){store.report(e,'#mealSaved');return}
    }
    form.reset();selected.length=0;stopEditing();renderSelected();renderGroups();renderActiveDate();window.renderMeals();document.dispatchEvent(new CustomEvent('malix-day-changed'));
  },true);
  const validToken=t=>!!t?.owner&&window.malixAccountDataReady?.(true)===true&&storage.current(t);
  const staleMeal=()=>alert('Måltidshistoriken har ändrats. Öppna den igen innan du ändrar något.');
  window.editMeal=(storageIndex,token=historyToken)=>{if(pending)return;if(!validToken(token)){staleMeal();return}const meals=storage.read('malix-meals'),meal=meals[storageIndex];if(!meal)return;const key=mealDateKey(meal);if(isLocked(key)){alert('Den här dagen är låst och kan inte ändras.');return}window.malixSelectedDateKey=key;editingStorageIndex=storageIndex;editingToken=token;loadMealIntoPicker(meal);if(submitButton)submitButton.textContent=`Spara ändringar i ${meal.meal.toLowerCase()}`;editNotice.textContent=`✏️ Du redigerar ${meal.meal.toLowerCase()}. Lägg till eller ta bort val ovan och spara sedan ändringarna.`;form.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'})};
  window.deleteMeal=(storageIndex,token=historyToken)=>{if(pending)return;if(!validToken(token)){staleMeal();return}const meals=storage.read('malix-meals'),meal=meals[storageIndex];if(!meal)return;const key=mealDateKey(meal);if(isLocked(key)){alert('Den här dagen är låst och kan inte ändras.');return}if(!confirm(`Ta bort ${meal.meal.toLowerCase()} – ${escFood(meal.food)}?`))return;if(!validToken(token)||isLocked(key)){staleMeal();return}if(transactional)return (async()=>{
 const started=session();pending=true;form.inert=true;
 try{await storage.mutateMeal({action:'delete',date:key,index:storageIndex},token);if(session()!==started||!storage.ready())return;stopEditing();document.dispatchEvent(new CustomEvent('malix-day-changed'))}
 catch(e){if(session()===started&&storage.ready())storage.report(e,'#mealSaved')}
 finally{pending=false;form.inert=false;window.renderMeals()}
 return
 })();meals.splice(storageIndex,1);storage.write('malix-meals',meals);stopEditing();window.renderMeals();document.dispatchEvent(new CustomEvent('malix-day-changed'))};
  window.renderMeals=()=>{const history=document.querySelector('#mealHistory');if(!history)return;if(transactional&&!storage.ready()){history.textContent='Historiken visas när kontot är redo.';historyToken=null;renderActiveDate();return}let meals;try{meals=storage.read('malix-meals')}catch(e){history.textContent=e.message;historyToken=null;return}const token=storage.token(meals);historyToken=token;const key=activeKey(),shown=meals.map((meal,storageIndex)=>({meal,storageIndex})).filter(x=>mealDateKey(x.meal)===key);history.innerHTML=shown.length?shown.map(({meal,storageIndex})=>`<article class="recipe-card"><h3>${escFood(meal.meal)}</h3><p>${escFood(meal.food)}</p><small>${escFood([meal.portion,meal.taste,meal.satiety].filter(Boolean).join(' · '))}</small>${isLocked(key)?'<div class="badge">🔒 Låst dag</div>':`<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="secondary" data-meal-edit="${storageIndex}">✏️ Öppna ${escFood(meal.meal.toLowerCase())}</button><button type="button" class="secondary" data-meal-delete="${storageIndex}">Ta bort måltiden</button></div>`}</article>`).join(''):`<div class="empty">Ingen måltid sparad på ${activeDateLabel()} ännu.</div>`;history.querySelectorAll('[data-meal-edit]').forEach(b=>b.onclick=()=>window.editMeal(Number(b.dataset.mealEdit),token));history.querySelectorAll('[data-meal-delete]').forEach(b=>b.onclick=()=>window.deleteMeal(Number(b.dataset.mealDelete),token));renderActiveDate()};
  document.addEventListener('malix-log-date-changed',()=>{selected.length=0;stopEditing();renderSelected();renderGroups();window.renderMeals();renderActiveDate()});renderGroups();renderSelected();renderActiveDate();window.renderMeals();document.addEventListener('malix-account-data-ready',()=>{stopEditing();window.renderMeals()});
  if(transactional)document.addEventListener('malix-transactional-updated',()=>{
    const now=session();
    if(now!==shownSession||!storage.ready()){shownSession=now;recipeOrigin=null;window.malixRecipeReturnToFoodLog=false;window.malixRecipeLogMealType=null;window.malixRecipeLogDateKey=null;selected.length=0;stopEditing();form.reset();renderSelected();renderGroups();document.querySelector('#mealSaved').textContent=''}
    if(!pending||!storage.ready())window.renderMeals()
  });
})();
