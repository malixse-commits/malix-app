(() => {
  const escFood=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const form = document.querySelector('#mealForm');
  if (!form) return;
  const localKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const mealDateKey = meal => meal.date ? localKey(new Date(meal.date)) : localKey(new Date());
  const todayKey = () => localKey(new Date());
  const activeKey = () => window.malixSelectedDateKey || todayKey();
  const isLocked = key => window.malixFoodDayLocked ? window.malixFoodDayLocked(key) : localStorage.getItem(`malix-day-finalized-${key}`) === 'true';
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
  function addFood(food){if(food==='Maträtt från receptbanken'){window.malixRecipeReturnToFoodLog=true;window.malixRecipeLogMealType=mealSelect.value;window.malixRecipeLogDateKey=activeKey();if(typeof show==='function')show('recipeBank');return}const i=selected.findIndex(item=>item.food===food);if(i>=0){selected.splice(i,1);renderSelected();renderGroups();return}const quantity=prompt(`Hur mycket ${food.toLowerCase()}?\nDu kan skriva t.ex. 200 g, 1 msk, 2 tsk, 0,5 dl eller 1 portion.`,defaultAmount(food));if(quantity===null)return;selected.push({food,quantity:quantity.trim()||'1 portion'});renderSelected();renderGroups()}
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
        if(legacyText)window.malixMealDraftUpsertManual(form,legacyText);
        const manualInput=form.querySelector('#manualMealText');
        if(manualInput)manualInput.value=legacyText;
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
  window.malixAddRecipeToMealLog=(recipeName,recipeId='')=>{
    if(!recipeName)return;
    const key=window.malixRecipeLogDateKey||activeKey();
    if(isLocked(key)){alert('Den här dagen är låst och kan inte ändras.');return}
    const mealType=window.malixRecipeLogMealType||mealSelect.value||'Middag';
    const meals=window.malixFoodStorage.read('malix-meals');
    const date=new Date(`${key}T12:00:00`);
    const duplicate=meals.some(meal=>mealDateKey(meal)===key&&String(meal.meal||'')===mealType&&String(meal.food||'')===String(recipeName));
    if(!duplicate){
      meals.unshift({meal:mealType,food:recipeName,portion:'1 portion',taste:'',satiety:'',recipeId:recipeId||undefined,source:'receptbank',date:date.toISOString()});
      window.malixFoodStorage.write('malix-meals',meals);
    }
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
  };
  const kitchenNorm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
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
  function currentKitchenStock(){
    return typeof window.malixGetKitchenStock==='function'?window.malixGetKitchenStock():[];
  }
  function exactKitchenMatches(name){
    const wanted=kitchenNorm(name);if(!wanted)return[];
    return currentKitchenStock().filter(item=>kitchenNorm(item?.item)===wanted);
  }
  function resolveMealInsufficient(row,stockItem,result){
    if(!row?.stockId||!stockItem){pushKitchenResult(result,row?.item||'','insufficient_stock',row||{});return}
    const useZero=window.confirm(`Lagret visar ${row.currentAmount||stockItem.amount||'okänd mängd'} ${stockItem.item}, men måltiden använder ${row.requestedAmount||'mer'}.\n\nOK: Sätt lagret till 0 och lägg varan på PLUS-listan.\nAvbryt: Lämna lagret oförändrat.`);
    if(useZero&&typeof window.malixEmptyKitchenStockById==='function'){
      mergeKitchenResult(result,window.malixEmptyKitchenStockById(row.stockId,'Tog slut efter måltid'));
    }else{
      pushKitchenResult(result,stockItem.item,'user_left_unchanged',{stockId:row.stockId,requestedAmount:row.requestedAmount,currentAmount:row.currentAmount,reason:'insufficient_stock'});
    }
  }
  function offerNoMatchShopping(itemName,row,result,askedNoMatch){
    const clean=String(itemName||'').trim(),key=kitchenNorm(clean);
    if(!clean||!key||askedNoMatch.has(key))return;
    askedNoMatch.add(key);
    const add=window.confirm(`${clean} finns inte registrerad i Kyl, frys & skafferi.\n\nVill du lägga ${clean} på PLUS-listan?\n\nOK: Lägg på PLUS-listan.\nAvbryt: Gör inget.`);
    if(!add){
      pushKitchenResult(result,clean,'no_match',{requestedAmount:row?.requestedAmount,shoppingAction:'declined'});
      return;
    }
    if(typeof window.malixAddPlusShoppingItem!=='function'){
      result.unavailable=true;
      pushKitchenResult(result,clean,'no_match',{requestedAmount:row?.requestedAmount,shoppingAction:'unavailable'});
      return;
    }
    const shopping=window.malixAddPlusShoppingItem(clean,{source:'Tillagd efter måltid'});
    pushKitchenResult(result,clean,'no_match',{requestedAmount:row?.requestedAmount,shoppingAction:shopping?.added?'added':shopping?.duplicate?'duplicate':'not_added'});
  }
  function deductStructuredMealItems(items,result,askedNoMatch){
    if(typeof window.malixDeductStructuredMealItems!=='function'){result.unavailable=true;return}
    for(const entry of items.filter(item=>item?.kind==='structured'&&item?.source==='food-bank')){
      const part=window.malixDeductStructuredMealItems([entry]);
      const row=part?.results?.[0];
      if(row?.status==='insufficient_stock'){
        const stockItem=currentKitchenStock().find(item=>String(item.id)===String(row.stockId));
        resolveMealInsufficient(row,stockItem,result);
      }else if(row?.status==='no_match'){
        offerNoMatchShopping(entry.originalFood,row,result,askedNoMatch);
      }else mergeKitchenResult(result,part);
    }
  }
  function deductSemiStructuredMealItems(items,result,askedNoMatch){
    for(const entry of items.filter(item=>item?.kind==='semi-structured')){
      const name=String(entry?.originalFood||'').trim(),rawQuantity=String(entry?.rawQuantity||'').trim();
      if(!name){pushKitchenResult(result,entry?.displayFood||'','skipped_unstructured');continue}
      if(typeof window.malixParseStrictKitchenAmount!=='function'||!window.malixParseStrictKitchenAmount(rawQuantity)){
        pushKitchenResult(result,name,'invalid_amount',{requestedAmount:rawQuantity});
        continue;
      }
      const candidates=exactKitchenMatches(name);
      if(!candidates.length){offerNoMatchShopping(name,{requestedAmount:rawQuantity},result,askedNoMatch);continue}
      if(candidates.length!==1){pushKitchenResult(result,name,'multiple_matches',{requestedAmount:rawQuantity});continue}
      if(typeof window.malixDeductKitchenStockById!=='function'){result.unavailable=true;continue}
      const stockItem=candidates[0],part=window.malixDeductKitchenStockById(stockItem.id,rawQuantity,null,{source:'Tog slut efter måltid'}),row=part?.results?.[0];
      if(row?.status==='insufficient_stock')resolveMealInsufficient(row,stockItem,result);
      else mergeKitchenResult(result,part);
    }
  }
  function manualStockAdjustment(items,result){
    const manualItems=items.filter(item=>item?.kind==='manual'&&item?.source==='manual');
    if(!manualItems.length)return;
    if(!window.confirm('Måltiden är sparad. Vill du också uppdatera något i Kyl, frys & skafferi?')){
      pushKitchenResult(result,manualItems.map(x=>x.text).filter(Boolean).join(', '),'user_left_unchanged',{reason:'manual_declined'});
      return;
    }
    const stock=currentKitchenStock();
    if(!stock.length){pushKitchenResult(result,'','no_match',{reason:'no_stock_available'});return}
    const list=stock.map((item,index)=>`${index+1}. ${item.item} · ${item.place||''} · ${item.amount||''}`).join('\n');
    const answer=window.prompt(`Vilken lagerpost vill du justera?\nSkriv numret.\n\n${list}`,'');
    if(answer===null||!String(answer).trim()){pushKitchenResult(result,'','user_left_unchanged',{reason:'manual_cancelled'});return}
    const choice=Number(String(answer).trim())-1,stockItem=Number.isInteger(choice)?stock[choice]:null;
    if(!stockItem){pushKitchenResult(result,'','no_match',{reason:'invalid_stock_selection'});return}
    const amount=window.prompt(`Hur mycket använde du av ${stockItem.item}?\nSkriv mängd och enhet, till exempel 2 dl eller 200 g.`,'');
    if(amount===null||!String(amount).trim()){pushKitchenResult(result,stockItem.item,'user_left_unchanged',{stockId:stockItem.id,reason:'manual_amount_cancelled'});return}
    const amountText=String(amount).trim();
    if(typeof window.malixParseStrictKitchenAmount!=='function'||!window.malixParseStrictKitchenAmount(amountText)){
      pushKitchenResult(result,stockItem.item,'invalid_amount',{stockId:stockItem.id,requestedAmount:amountText,currentAmount:stockItem.amount});
      return;
    }
    if(typeof window.malixDeductKitchenStockById!=='function'){result.unavailable=true;return}
    const part=window.malixDeductKitchenStockById(stockItem.id,amountText,null,{source:'Tog slut efter måltid'}),row=part?.results?.[0];
    if(row?.status==='insufficient_stock')resolveMealInsufficient(row,stockItem,result);
    else mergeKitchenResult(result,part);
  }
  function processNewMealKitchen(items){
    const result=kitchenResult(),rows=Array.isArray(items)?items:[],askedNoMatch=new Set();
    deductStructuredMealItems(rows,result,askedNoMatch);
    deductSemiStructuredMealItems(rows,result,askedNoMatch);
    manualStockAdjustment(rows,result);
    for(const entry of rows){
      if(entry?.kind==='structured'&&entry?.source==='food-bank')continue;
      if(entry?.kind==='semi-structured')continue;
      if(entry?.kind==='manual'&&entry?.source==='manual')continue;
      pushKitchenResult(result,entry?.originalFood||entry?.displayFood||entry?.text||'','skipped_unstructured');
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
  form.addEventListener('submit',event=>{
    event.preventDefault();event.stopImmediatePropagation();
    if(editingStorageIndex!==null&&!validToken(editingToken)){staleMeal();return}
    const key=editingStorageIndex!==null?mealDateKey(JSON.parse(editingToken.raw)[editingStorageIndex]):activeKey();if(isLocked(key)){alert('Den här dagen är låst och kan inte ändras.');return}
    const textarea=form.querySelector('textarea[name="food"]'),ownText=textarea.value.trim(),pickedText=selected.map(item=>`${item.food} (${item.quantity})`).join(', '),foodText=[pickedText,ownText].filter(Boolean).join(', ');
    if(!foodText){alert('Välj minst ett livsmedel eller skriv vad du åt.');return}
    const values=Object.fromEntries(new FormData(form).entries());values.food=foodText;
    const items=typeof window.malixMealDraftGet==='function'?window.malixMealDraftGet(form):[];
    let meals;try{meals=window.malixFoodStorage.read('malix-meals')}catch(e){window.malixFoodStorage.report(e,'#mealSaved');return}
    if(editingStorageIndex!==null&&meals[editingStorageIndex]){
      const original=meals[editingStorageIndex];
      meals[editingStorageIndex]={...original,...values,items,date:original.date};
      // Historical corrections describe what happened; never replay a past stock debit.
      try{window.malixFoodStorage.commit([['malix-meals',meals]])}catch(e){window.malixFoodStorage.report(e,'#mealSaved');return}
      showEditedMealStatus(values.meal,{results:[]});
    }else{
      const date=new Date(`${key}T12:00:00`),store=window.malixFoodStorage;
      try{
        const changes=[['malix-meals',meals]],linked=items.filter(x=>x?.source==='smart-kitchen-stock');
        let kitchenResult={updated:0,emptied:0,results:[]};
        if(linked.length){const stock=store.read('malix-smart-kitchen-v1');kitchenResult=window.malixStageMealStock(stock,linked);changes.push(['malix-smart-kitchen-v1',stock])}
        meals.unshift({...values,items,date:date.toISOString(),stockEffects:kitchenResult.results});
        store.commit(changes);
        if(linked.length){window.malixRenderSmartKitchen?.();document.dispatchEvent(new CustomEvent('malix-smart-kitchen-updated'))}
        showNewMealSavedStatus(kitchenResult);
      }catch(e){store.report(e,'#mealSaved');return}
    }
    form.reset();selected.length=0;stopEditing();renderSelected();renderGroups();renderActiveDate();window.renderMeals();document.dispatchEvent(new CustomEvent('malix-day-changed'));
  },true);
  const mealToken=()=>({raw:localStorage.getItem('malix-meals'),owner:localStorage.getItem('malixLocalOwnerV1')});
  const validToken=t=>!!t?.owner&&window.malixAccountDataReady?.(true)===true&&t.owner===localStorage.getItem('malixLocalOwnerV1')&&t.raw===localStorage.getItem('malix-meals');
  const staleMeal=()=>alert('Måltidshistoriken har ändrats. Öppna den igen innan du ändrar något.');
  window.editMeal=(storageIndex,token=historyToken)=>{if(!validToken(token)){staleMeal();return}const meals=window.malixFoodStorage.read('malix-meals'),meal=meals[storageIndex];if(!meal)return;const key=mealDateKey(meal);if(isLocked(key)){alert('Den här dagen är låst och kan inte ändras.');return}window.malixSelectedDateKey=key;editingStorageIndex=storageIndex;editingToken=token;loadMealIntoPicker(meal);if(submitButton)submitButton.textContent=`Spara ändringar i ${meal.meal.toLowerCase()}`;editNotice.textContent=`✏️ Du redigerar ${meal.meal.toLowerCase()}. Lägg till eller ta bort val ovan och spara sedan ändringarna.`;form.scrollIntoView({behavior:'smooth',block:'start'})};
  window.deleteMeal=(storageIndex,token=historyToken)=>{if(!validToken(token)){staleMeal();return}const meals=window.malixFoodStorage.read('malix-meals'),meal=meals[storageIndex];if(!meal)return;const key=mealDateKey(meal);if(isLocked(key)){alert('Den här dagen är låst och kan inte ändras.');return}if(!confirm(`Ta bort ${meal.meal.toLowerCase()} – ${escFood(meal.food)}?`))return;if(!validToken(token)||isLocked(key)){staleMeal();return}meals.splice(storageIndex,1);window.malixFoodStorage.write('malix-meals',meals);stopEditing();window.renderMeals();document.dispatchEvent(new CustomEvent('malix-day-changed'))};
  window.renderMeals=()=>{const history=document.querySelector('#mealHistory');if(!history)return;let meals;try{meals=window.malixFoodStorage.read('malix-meals')}catch(e){history.textContent=e.message;historyToken=null;return}const token=window.malixFoodStorage.token(meals);historyToken=token;const key=activeKey(),shown=meals.map((meal,storageIndex)=>({meal,storageIndex})).filter(x=>mealDateKey(x.meal)===key);history.innerHTML=shown.length?shown.map(({meal,storageIndex})=>`<article class="recipe-card"><h3>${escFood(meal.meal)}</h3><p>${escFood(meal.food)}</p><small>${escFood([meal.portion,meal.taste,meal.satiety].filter(Boolean).join(' · '))}</small>${isLocked(key)?'<div class="badge">🔒 Låst dag</div>':`<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="secondary" data-meal-edit="${storageIndex}">✏️ Öppna ${escFood(meal.meal.toLowerCase())}</button><button type="button" class="secondary" data-meal-delete="${storageIndex}">Ta bort måltiden</button></div>`}</article>`).join(''):`<div class="empty">Ingen måltid sparad på ${activeDateLabel()} ännu.</div>`;history.querySelectorAll('[data-meal-edit]').forEach(b=>b.onclick=()=>window.editMeal(Number(b.dataset.mealEdit),token));history.querySelectorAll('[data-meal-delete]').forEach(b=>b.onclick=()=>window.deleteMeal(Number(b.dataset.mealDelete),token));renderActiveDate()};
  document.addEventListener('malix-log-date-changed',()=>{selected.length=0;stopEditing();renderSelected();renderGroups();window.renderMeals();renderActiveDate()});renderGroups();renderSelected();renderActiveDate();window.renderMeals();document.addEventListener('malix-account-data-ready',()=>{stopEditing();window.renderMeals()});
})();