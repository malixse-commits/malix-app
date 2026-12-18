(() => {
  const escFood=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const KEY='malix-smart-kitchen-v1';
  const transactional=window.malixActiveStorage,store=transactional||window.malixFoodStorage,load=()=>store.read(KEY);
  const owner=()=>transactional?transactional.sessionIdentity():localStorage.getItem('malixLocalOwnerV1');
  let manualPending=false;
  async function saveManual(st){
    if(manualPending)throw Error('En sparning pågår.');
    const started=owner(),view=document.querySelector('#smartKitchen');manualPending=true;if(view)view.inert=true;
    try{await transactional.saveManualKitchen(st,store.token(st));if(owner()!==started||!store.ready())throw Object.assign(Error('Kontot har ändrats.'),{code:'kitchen-session-ended'});document.dispatchEvent(new CustomEvent('malix-smart-kitchen-updated'))}
    catch(e){if(owner()!==started||!store.ready())throw Object.assign(Error('Kontot har ändrats.'),{code:'kitchen-session-ended'});throw e}
    finally{manualPending=false;if(view)view.inert=false}
  }
  const save=s=>{requireKitchenAccess();if(transactional)throw Error('Den här skrivvägen är ännu inte integrerad. Inget har sparats.');store.write(KEY,s);document.dispatchEvent(new CustomEvent('malix-smart-kitchen-updated'))};
  const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\b(kg|g|dl|ml|l|tsk|msk|st|styck|stycken|skiva|skivor|bit|bitar|portion|portioner|paket|burk|burkar)\b/g,' ').replace(/\d+[\d,.]*/g,' ').replace(/[^a-zåäö ]/gi,' ').replace(/\s+/g,' ').trim();
  const identityName=s=>String(s??'').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('sv-SE');
  const kindOf=row=>row?.kind||'legacy';
  const kindLabel=row=>({raw:'Råvara',prepared:'Färdiglagad mat',leftover:'Rester',legacy:'Typ inte angiven'})[kindOf(row)]||'Typ inte angiven';
  window.malixKitchenKindLabel=kindLabel;
  const sameIdentity=(a,b)=>identityName(a.item)===identityName(b.item)&&String(a.place)===String(b.place)&&kindOf(a)===kindOf(b)&&String(a.ingredientId||'')===String(b.ingredientId||'')&&String(a.recipeId||'')===String(b.recipeId||'');
  const words=s=>norm(s).split(' ').filter(w=>w.length>2&&!['eller','valfri','valfria','garna','lite','eventuellt','med','och','for'].includes(w));
  const aliases={
    'brodskiva':['brod'],'rostat brod':['brod'],'knackebrod':['knackebrod','brod'],'ostskiva':['ost'],'filmjolk':['filmjolk','fil'],
    'turkisk yoghurt':['turkisk yoghurt','yoghurt'],'kyckling':['kyckling','kycklingfile'],'fisk':['fisk','lax','torsk','sej'],
    'kottfars':['kottfars','fars'],'kott':['kott'],'makrill i tomatsas':['makrill'],'tomater':['tomat'],'tomat':['tomat'],
    'aggs':['agg'],'agg':['agg'],'bananer':['banan'],'applen':['apple'],'potatisar':['potatis'],'morotter':['morot'],
    'korv':['korv','grillkorv','kokkorv','kottkorv','flaskkorv','falukorv','wienerkorv','prinskorv','chorizo','salsiccia','kycklingkorv','vegetarisk korv'],
    'grillkorv':['grillkorv','korv'],'kokkorv':['kokkorv','korv'],'kottkorv':['kottkorv','korv'],'flaskkorv':['flaskkorv','korv'],
    'falukorv':['falukorv','korv'],'wienerkorv':['wienerkorv','korv'],'prinskorv':['prinskorv','korv'],'chorizo':['chorizo','korv'],
    'salsiccia':['salsiccia','korv'],'kycklingkorv':['kycklingkorv','korv'],'vegetarisk korv':['vegetarisk korv','korv']
  };
  const sausageVariants=new Set(['grillkorv','kokkorv','kottkorv','flaskkorv','falukorv','wienerkorv','prinskorv','chorizo','salsiccia','kycklingkorv','vegetarisk korv']);
  const namesFor=value=>{const n=norm(value),set=new Set([n,...(aliases[n]||[]).map(norm)]);return [...set].filter(Boolean)};
  const matches=(stockItem,ingredient)=>{
    const stock=norm(stockItem),food=norm(ingredient);if(!stock||!food)return false;
    if(stock===food)return true;
    if(sausageVariants.has(stock)&&sausageVariants.has(food))return false;
    if(stock==='korv'&&sausageVariants.has(food))return true;
    if(food==='korv'&&sausageVariants.has(stock))return true;
    const a=namesFor(stock),b=namesFor(food);if(a.some(x=>b.includes(x)))return true;
    const aw=words(stock),bw=words(food);return aw.some(x=>bw.some(y=>x===y||(x.length>4&&y.length>4&&(x.includes(y)||y.includes(x)))));
  };
  const categoryFor=item=>{const n=norm(item);if(/tomat|gurka|paprika|morot|potatis|lok|vitlok|kal|broccoli|sallad|spenat|frukt|apple|banan|citron|lime|avokado|zucchini|aubergine|selleri|rodbet|palsternack/.test(n))return'🥦 Frukt & grönt';if(/kott|kottfars|kyckling|fisk|lax|torsk|sej|rak|mussl|korv|agg|tofu/.test(n))return'🥩 Protein';if(/mjolk|gradde|yoghurt|filmjolk|kvarg|ost|smor|creme|feta/.test(n))return'🥛 Mejeri';if(/toalett|disk|tvatt|papper|schampo|tval/.test(n))return'🧻 Övrigt';return'🥫 Skafferi & övrigt'};
  // Fixed precision in base units: one millionth of a gram/ml/count.
  // Reject unrepresentable or unsafe values rather than round a stored quantity.
  const scale=1000000;
  const units={kg:['weight',1000,'kg'],g:['weight',1,'g'],l:['volume',1000,'l'],dl:['volume',100,'dl'],ml:['volume',1,'ml'],msk:['volume',15,'msk'],tsk:['volume',5,'tsk'],st:['count',1,'st'],styck:['count',1,'st'],stycken:['count',1,'st'],skiva:['slice',1,'skiva'],skivor:['slice',1,'skiva'],bit:['piece',1,'bit'],bitar:['piece',1,'bit'],portion:['portion',1,'portion'],portioner:['portion',1,'portion']};
  function parseAmount(value){
    const m=String(value??'').trim().toLowerCase().match(/^(\d+)(?:[.,](\d{1,6}))?\s*(kg|g|l|dl|ml|tsk|msk|st|styck|stycken|skiva|skivor|bit|bitar|portion|portioner)$/i);
    if(!m||m[1].length>15)return null;
    const [group,factor,unit]=units[m[3]],ticks=(BigInt(m[1])*1000000n+BigInt((m[2]||'').padEnd(6,'0')))*BigInt(factor);
    if(ticks<=0n||ticks>BigInt(Number.MAX_SAFE_INTEGER))return null;
    return {group,unit,ticks:Number(ticks),base:Number(ticks)/scale};
  }
  const parseStrictAmount=parseAmount;
  function decimal(ticks,divisor=1){
    const n=BigInt(ticks),d=BigInt(scale)*BigInt(divisor),whole=n/d;let rem=n%d,frac='';
    while(rem&&frac.length<12){rem*=10n;frac+=String(rem/d);rem%=d}
    if(rem)throw Error('Mängden kan inte uttryckas exakt.');
    return String(whole)+(frac?','+frac:'');
  }
  function formatAmount(parsed,preferred){
    const ticks=parsed.ticks;if(!Number.isSafeInteger(ticks)||ticks<0)throw Error('Mängden är för stor eller ogiltig.');
    const base=({weight:'g',volume:'ml',count:'st',slice:'skiva',piece:'bit',portion:'portion'})[parsed.group];
    const factor=units[preferred]?.[1]||1;
    // Prefer original units only when the exact result can be read by the same parser.
    if(units[preferred]?.[0]===parsed.group&&ticks>=factor*scale&&ticks%factor===0)return decimal(ticks,factor)+' '+preferred;
    return decimal(ticks)+' '+base;
  }
  function combineAmounts(current,extra){const a=parseAmount(current),b=parseAmount(extra);if(!a||!b||a.group!==b.group||!Number.isSafeInteger(a.ticks+b.ticks))return null;return formatAmount({...a,ticks:a.ticks+b.ticks},a.unit)}
  function subtractAmounts(current,used){const a=parseAmount(current),b=parseAmount(used);if(!a||!b||a.group!==b.group||b.ticks>a.ticks)return null;const ticks=a.ticks-b.ticks;return {amount:formatAmount({...a,ticks},a.unit),empty:ticks===0}}
  const DEDUCTION_STATUSES=Object.freeze(['updated','emptied','no_match','multiple_matches','invalid_amount','incompatible_unit','insufficient_stock','skipped_unstructured','user_left_unchanged']);
  const resultEnvelope=()=>({updated:0,emptied:0,results:[]});
  function pushResult(result,item,status,extra={}){
    const row={item:String(item||''),status,...extra};
    result.results.push(row);
    if(status==='updated'||status==='emptied')result.updated++;
    if(status==='emptied')result.emptied++;
    return row;
  }
  const shoppingIdentity=(a,b)=>identityName(a.item)===identityName(b.item)&&kindOf(a)===kindOf(b)&&String(a.ingredientId||'')===String(b.ingredientId||'')&&String(a.recipeId||'')===String(b.recipeId||'');
  function hasOpenShoppingItem(st,item,metadata={}){return !!String(item||'').trim()&&st.shopping.some(x=>!x.done&&shoppingIdentity(x,{item,...metadata}))}
  function addEmptyShopping(st,item,source='Tog slut i lagret',metadata={}){
    const clean=String(item||'').trim();if(!clean||hasOpenShoppingItem(st,clean,metadata))return false;
    const identity={kind:kindOf(metadata),...(metadata.ingredientId?{ingredientId:metadata.ingredientId}:{}),...(metadata.recipeId?{recipeId:metadata.recipeId}:{}),...(metadata.place?{preferredPlace:metadata.place}:{})};
    st.shopping.push({id:'empty-shop-'+crypto.randomUUID(),item:clean,source,category:categoryFor(clean),done:false,...identity});
    return true;
  }
  function finalizeEmptyStock(st,stockItem,source){
    if(!stockItem)return false;
    st.stock=st.stock.filter(x=>String(x.id)!==String(stockItem.id));
    if(!['leftover','prepared'].includes(stockItem.kind))addEmptyShopping(st,stockItem.item,source,stockItem);
    return true;
  }
  function analyzeDeduction(stockAmount,requestedText){
    const requested=parseAmount(requestedText),current=parseAmount(stockAmount);
    if(!requested||!current)return {status:'invalid_amount',requested,current};
    if(current.group!==requested.group)return {status:'incompatible_unit',requested,current};
    if(requested.ticks>current.ticks)return {status:'insufficient_stock',requested,current};
    const ticks=current.ticks-requested.ticks;
    return {status:ticks===0?'emptied':'updated',requested,current,amount:formatAmount({...current,ticks},current.unit)};
  }
  function deductSelectedStock(st,stockItem,requestedText,{strictRequested=true,strictStock=true,source='Tog slut efter lagerjustering'}={}){
    const result=resultEnvelope();
    if(!stockItem){pushResult(result,'','no_match');return result}
    const analysis=analyzeDeduction(stockItem.amount,requestedText,{strictRequested,strictStock});
    const extra={stockId:stockItem.id,requestedAmount:String(requestedText||''),currentAmount:String(stockItem.amount||'')};
    if(analysis.status==='updated'){stockItem.amount=analysis.amount;pushResult(result,stockItem.item,'updated',extra);return result}
    if(analysis.status==='emptied'){finalizeEmptyStock(st,stockItem,source);pushResult(result,stockItem.item,'emptied',extra);return result}
    pushResult(result,stockItem.item,analysis.status,extra);return result;
  }
  function addShoppingBecauseEmpty(st,item){return addEmptyShopping(st,item,'Tog slut när du lagade mat')}
  function addStructuredShoppingBecauseEmpty(st,item){return addEmptyShopping(st,item,'Tog slut efter måltid')}
  function clearCoveredAutoShopping(st,item,added){
    const bought=parseAmount(added);
    st.shopping=st.shopping.filter(x=>{
      if(!x.source||!shoppingIdentity(x,item))return true;
      if(!x.requestedAmount)return false;
      const need=parseAmount(x.requestedAmount);
      if(!need||!bought||need.group!==bought.group)return true;
      if(bought.ticks>=need.ticks)return false;
      x.requestedAmount=formatAmount({...need,ticks:need.ticks-bought.ticks},need.unit);return true;
    });
  }
  function addStock(st,item,place,amount,metadata={}){
    const clean=String(item??'').trim(),text=String(amount??'').trim(),kind=metadata.kind||'legacy';
    if(!clean||!['Kyl','Frys','Skafferi'].includes(place)||!parseStrictAmount(text))throw Error('Ange en tydlig vara, förvaringsplats och mängd med enhet.');
    if(!['legacy','raw','prepared','leftover'].includes(kind))throw Error('Välj typ av mat.');
    const incoming={item:clean,place,amount:text,kind,...(metadata.ingredientId?{ingredientId:metadata.ingredientId}:{}),...(metadata.recipeId?{recipeId:metadata.recipeId}:{})};
    // Leftovers remain distinct batches. Unclassified legacy rows stay unclassified.
    const candidates=kind==='leftover'?[]:st.stock.filter(x=>sameIdentity(x,incoming));
    const target=candidates.length?window.malixChooseKitchenCandidate(candidates,clean):null;
    if(candidates.length&&!target)throw Error('Ingen lagerpost valdes. Inget har ändrats.');
    if(target){
      const combined=combineAmounts(target.amount,text);
      if(combined===null)throw Error('Mängderna har olika eller oklara enheter. Den tidigare mängden är kvar.');
      target.amount=combined;
    }else st.stock.push({...incoming,id:'stock-'+crypto.randomUUID()});
    if(!metadata.skipShopping&&kind!=='leftover'&&kind!=='prepared')clearCoveredAutoShopping(st,incoming,text);
  }
  // Moves and corrections change one verified kitchen snapshot, never the shopping list.
  function exactRow(st,id){const rows=st.stock.filter(x=>String(x.id)===String(id));if(rows.length!==1)throw Error('Lagerposten är inte entydig. Öppna lagret igen.');return rows[0]}
  function stageMove(st,id,destination,quantity){
    const row=exactRow(st,id);
    if(!['Kyl','Frys','Skafferi'].includes(destination)||destination===row.place)throw Error('Välj en annan förvaringsplats.');
    const current=parseAmount(row.amount),used=quantity==='all'?current:parseAmount(quantity);
    if(!current||!used||used.group!==current.group||used.ticks>current.ticks)throw Error('Mängden måste vara tydlig, kompatibel och finnas i lagret.');
    if(used.ticks===current.ticks){row.place=destination;return}
    const moved={...row,id:'stock-'+crypto.randomUUID(),place:destination,amount:formatAmount(used,current.unit),splitFromStockId:row.id};
    if(kindOf(row)==='leftover'){
      // Existing recipe operation IDs are unchanged. Older batches receive a stable lineage only when split.
      const batch=row.stockBatchId||row.cookedOperationId||row.id;
      row.stockBatchId=batch;moved.stockBatchId=batch;
    }
    row.amount=formatAmount({...current,ticks:current.ticks-used.ticks},current.unit);
    st.stock.push(moved);
  }
  function stageCorrection(st,id,quantity){
    const row=exactRow(st,id),text=String(quantity??'').trim();
    if(/^0(?:[,.]0+)?(?:\s+(?:kg|g|l|dl|ml|tsk|msk|st|styck|stycken|skiva|skivor|bit|bitar|portion|portioner))?$/i.test(text)){
      st.stock=st.stock.filter(x=>x!==row);return;
    }
    if(!parseAmount(text))throw Error('Ange den faktiska mängden med enhet, eller 0 om inget finns kvar.');
    row.amount=text;
  }
  async function adjustRenderedStock(button,token,mode){
    const status=document.querySelector('#plusKitchenStatus');
    if(manualPending)return;
    if(status)status.textContent='';
    try{
      requireKitchenAccess();if(!button.isConnected)return;
      store.requireCurrent(token);
      const st=load(),id=mode==='move'?button.dataset.plusStockMove:button.dataset.plusStockCorrect,row=exactRow(st,id);
      if(mode==='move'){
        const destination=choosePlace(row.item,row.place);if(destination===null)return;
        if(destination===row.place)throw Error('Välj en annan förvaringsplats.');
        const amount=window.prompt('Hur mycket av '+row.item+' vill du flytta från '+row.place+' till '+destination+'?\\nSkriv hela mängden eller ange mängd med enhet.',row.amount);
        if(amount===null)return;
        stageMove(st,id,destination,amount.trim().toLocaleLowerCase('sv-SE')==='hela mängden'?'all':amount);
      }else{
        const amount=window.prompt('Hur mycket '+row.item+' finns faktiskt kvar i '+row.place+'?\\nAnge mängd och enhet, eller 0 om inget finns kvar.',row.amount);
        if(amount===null)return;
        if(!window.confirm('Ändra bara denna lagerpost från '+row.amount+' till '+amount+'? Ingen inköpspost skapas.'))return;
        stageCorrection(st,id,amount);
      }
      requireKitchenAccess();store.requireCurrent(token);
      if(transactional)await saveManual(st);else save(st);renderData();
      const selector=mode==='move'?'[data-plus-stock-move]':'[data-plus-stock-correct]';const next=Array.from(document.querySelectorAll(selector)).find(b=>b.getAttribute(selector.slice(1,-1))===String(id)&&b.getClientRects().length);(next||document.querySelector('[data-kitchen-filter][aria-pressed=true]'))?.focus();
      if(status)status.textContent=mode==='move'?'Varan har flyttats.':'Mängden är korrigerad.';
    }catch(e){if(e?.code!=='kitchen-session-ended')store.report(e,'#plusKitchenStatus')}
  }
  const kitchenAccess=()=>window.malixAccountDataReady?.(true)===true&&(transactional?transactional.foodPlan()==='plus':window.malixEntitlement?.status==='plus'&&window.malixEntitlement.isPlus===true);
  window.malixHasKitchenAccess=kitchenAccess;
  function requireKitchenAccess(){if(!kitchenAccess())throw Error('Kontot eller PLUS-behörigheten är inte redo. Inget har ändrats.');}
  let kitchenMode='stock',stockFilter='all',kitchenOwner=owner();
  function syncKitchenOwner(){const currentOwner=owner();if(currentOwner!==kitchenOwner){kitchenOwner=currentOwner;stockFilter='all';kitchenMode='stock';const view=document.querySelector('#smartKitchen');const form=view?.querySelector('#plusStockForm');if(form){form.reset();form.hidden=true;form.style.display='none';const toggle=view.querySelector('[data-plus-stock-form-toggle]');if(toggle){toggle.setAttribute('aria-expanded','false');toggle.textContent='+ Lägg till vara hemma'}}view?.querySelector('#plusShoppingForm')?.reset()}}
  const kitchenPlaces=['Kyl','Frys','Skafferi'];
  const isReadyFood=row=>['prepared','leftover'].includes(kindOf(row));
  const placeIcons={Kyl:'🧊',Frys:'❄️',Skafferi:'🥫',ready:'🍲',all:'🧺'};
  function ensureView(){let s=document.querySelector('main > #smartKitchen');if(!s){s=document.createElement('section');s.id='smartKitchen';s.className='view';document.querySelector('main')?.appendChild(s)}return s}
  function setKitchenMode(mode){
    syncKitchenOwner();kitchenMode=mode==='shopping'?'shopping':'stock';
    const view=ensureView(),form=view.querySelector('#plusStockForm');
    if(form&&!form.hidden){form.reset();view.querySelector('[data-plus-stock-form-toggle]')?.click()}
    renderData();
  }
  function applyKitchenMode(view,allowed){
    const buying=kitchenMode==='shopping';
    view.querySelector('h2').textContent=buying?'Automatisk PLUS-lista':'Mitt förråd';
    const back=view.querySelector('[data-kitchen-back]');
    back.dataset.navBack=buying?'freeShoppingList':'kitchenHub';back.dataset.baseBackText=buying?'← Jag ska handla':'← Mitt kök';
    back.textContent=buying?'← Jag ska handla':'← Mitt kök';
    view.querySelector('[data-kitchen-stock-panel]').hidden=!allowed||buying;
    view.querySelector('[data-kitchen-shopping-panel]').hidden=!allowed||!buying;
    view.querySelector('[data-kitchen-access]').hidden=allowed;
    view.querySelector('[data-kitchen-access-text]').textContent=(transactional?(window.malixAccountDataReady?.(true)&&transactional.foodPlan()==='free'):window.malixEntitlement?.status==='free')?'Förråd och automatisk handlingslista ingår i PLUS. Din manuella handlingslista finns kvar.':'Kontot eller PLUS-behörigheten är inte klar just nu.';
  }
  function renderView(){
    const s=ensureView();
    s.innerHTML=`<button type="button" class="back" data-kitchen-back data-nav-back="kitchenHub">← Mitt kök</button>
    <p class="eyebrow">PLUS</p><h2>Mitt förråd</h2><p id="plusKitchenStatus" role="status"></p>
    <section class="panel calm" data-kitchen-access hidden><p data-kitchen-access-text></p><button type="button" class="secondary" data-calm-open="freeShoppingList">Min manuella handlingslista</button></section>
    <section data-kitchen-stock-panel>
      <p class="subtitle">Se vad som finns hemma, en plats i taget.</p>
      <div class="kitchen-place-grid" aria-label="Välj förvaringsplats">${[['all','Hela förrådet'],['Kyl','Kyl'],['Frys','Frys'],['Skafferi','Skafferi'],['ready','Färdigt & rester']].map(([key,title])=>'<button type="button" class="secondary" data-kitchen-filter="'+key+'" aria-pressed="false"><span aria-hidden="true">'+placeIcons[key]+'</span><strong>'+title+'</strong><small data-kitchen-count="'+key+'"></small></button>').join('')}</div>
      <section class="panel kitchen-stock-panel"><h3 data-kitchen-heading>Det jag har hemma</h3><button type="button" class="primary" data-plus-stock-form-toggle aria-expanded="false" aria-controls="plusStockForm">+ Lägg till vara hemma</button>
      <form id="plusStockForm" class="record-form" hidden style="display:none"><label>Vara<input name="item" placeholder="t.ex. mjölk eller potatis" required></label><label>Typ av mat<select name="kind"><option value="legacy">Inte angivet</option><option value="raw">Råvara</option><option value="prepared">Färdiglagad mat</option><option value="leftover">Rester</option></select></label><label>Var finns den?<select name="place"><option>Kyl</option><option>Frys</option><option>Skafferi</option></select></label><label>Mängd<input name="amount" placeholder="t.ex. 1 kg eller 6 st" required></label><button class="primary">Lägg till hemma</button></form>
      <div id="plusStockList"></div></section>
      <div class="kitchen-list-links"><button type="button" class="secondary" data-calm-open="foodHelpHub">Inspirera mig</button><button type="button" class="secondary" data-calm-open="smartKitchen" data-kitchen-mode="shopping">Öppna PLUS-listan</button></div>
      <button type="button" class="secondary" data-calm-open="foodHelpHub" data-kitchen-inspiration="home">Förslag från mitt förråd</button>
    </section>
    <section data-kitchen-shopping-panel hidden>
      <p class="subtitle">Här finns inköpsbehov från köket och recept. Bekräfta vad du faktiskt har handlat för att fylla på hemma.</p>
      <div class="kitchen-list-links"><button type="button" class="secondary" data-calm-open="freeShoppingList">Min manuella lista · GRATIS</button><button type="button" class="secondary" data-calm-open="smartKitchen" data-kitchen-mode="stock">Mitt förråd</button></div>
      <section class="panel"><h3>Att handla</h3><div id="plusShoppingList"></div><form id="plusShoppingForm" class="record-form"><label>Lägg till på PLUS-listan<input name="item" placeholder="t.ex. kaffe" required></label><button class="secondary">Lägg till</button></form></section>
    </section>`;
    wireForms(s);
    s.querySelectorAll('[data-kitchen-filter]').forEach(button=>button.onclick=()=>{
      if(!kitchenAccess())return;stockFilter=button.dataset.kitchenFilter;renderData();
      if(kitchenPlaces.includes(stockFilter)){const form=s.querySelector('#plusStockForm');if(form.hidden)form.elements.place.value=stockFilter}
    });
    renderData();document.dispatchEvent(new CustomEvent('malix-plus-view-ready'));
  }
  function stockMarkup(rows){
    if(!rows.length)return '<p class="empty">Här finns inget registrerat ännu.</p>';
    const card=x=>`<article class="history-meal kitchen-stock-row"><div><strong>${escFood(x.item)}</strong><small>${escFood(kindLabel(x))} · ${escFood(x.place)} · ${escFood(x.amount)}</small></div><div class="chips"><button type="button" class="secondary" data-plus-stock-add="${escFood(x.id)}" aria-label="${escFood('Lägg till mer: '+x.item)}">+ Fyll på</button><button type="button" class="secondary" data-plus-stock-move="${escFood(x.id)}" aria-label="${escFood('Flytta: '+x.item)}">Flytta</button><button type="button" class="secondary" data-plus-stock-correct="${escFood(x.id)}" aria-label="${escFood('Korrigera mängd: '+x.item)}">Korrigera mängd</button><button type="button" class="secondary" data-plus-stock-remove="${escFood(x.id)}" aria-label="${escFood('Ta bort: '+x.item)}">Ta bort</button></div></article>`;
    const groups=[...kitchenPlaces,...new Set(rows.map(x=>String(x.place||'Okänd plats')).filter(x=>!kitchenPlaces.includes(x)))];
    return groups.map(place=>{
      const items=rows.filter(x=>String(x.place||'Okänd plats')===place).sort((a,b)=>Number(isReadyFood(b))-Number(isReadyFood(a)));
      return items.length?'<section class="kitchen-place-group"><h4>'+escFood(place)+'</h4>'+items.map(card).join('')+'</section>':'';
    }).join('');
  }
  function wireForms(s){const report=e=>{if(e?.code!=='kitchen-session-ended')store.report(e,'#plusKitchenStatus')};let formToken=null;const stockForm=s.querySelector('#plusStockForm'),stockFormToggle=s.querySelector('[data-plus-stock-form-toggle]');stockFormToggle?.addEventListener('click',()=>{if(!stockForm)return;const willShow=stockForm.style.display==='none';if(willShow){try{requireKitchenAccess();formToken=store.token(load());if(kitchenPlaces.includes(stockFilter))stockForm.elements.place.value=stockFilter}catch(e){report(e);return}}stockForm.style.display=willShow?'grid':'none';stockForm.hidden=!willShow;stockFormToggle.setAttribute('aria-expanded',String(willShow));stockFormToggle.textContent=willShow?'Dölj formulär':'+ Lägg till vara hemma'});stockForm?.addEventListener('submit',async e=>{e.preventDefault();if(manualPending)return;try{requireKitchenAccess();if(stockForm.hidden)throw Error('Öppna formuläret igen.');const d=new FormData(e.target),item=String(d.get('item')||''),place=String(d.get('place')||''),amount=String(d.get('amount')||''),st=load();store.requireCurrent(formToken);addStock(st,item,place,amount,{kind:String(d.get('kind')||'legacy')});store.requireCurrent(formToken);requireKitchenAccess();if(transactional)await saveManual(st);else save(st);formToken=null;e.target.reset();e.target.elements.place.value=place;formToken=store.token(load());renderData();e.target.elements.namedItem('item').focus();s.querySelector('#plusKitchenStatus').textContent='Varan är sparad.'}catch(e){report(e)}});s.querySelector('#plusShoppingForm')?.addEventListener('submit',async e=>{e.preventDefault();if(manualPending)return;try{requireKitchenAccess();if(kitchenMode!=='shopping')throw Error('Öppna PLUS-listan igen.');const d=new FormData(e.target),item=String(d.get('item')||'').trim();if(!item)return;const st=load();if(!st.shopping.some(x=>identityName(x.item)===identityName(item)&&!x.done))st.shopping.push({id:'manual-shop-'+Date.now(),item,source:'',category:categoryFor(item),done:false});if(transactional)await saveManual(st);else save(st);e.target.reset();renderData();e.target.elements.namedItem('item').focus();s.querySelector('#plusKitchenStatus').textContent='Listan är uppdaterad.'}catch(e){report(e)}})}
  const baseUnit={weight:'g',volume:'ml',count:'st',slice:'skiva',piece:'bit',portion:'portion'};
  function recipeNeeds(recipe,servings=recipe?.servings,{includeOptional=false}={}){
    const original=recipe?.servings,knownScale=Number.isSafeInteger(original)&&original>0&&Number.isSafeInteger(servings)&&servings>0;
    const rows=[];
    for(const entry of recipe?.ingredients||[]){
      const raw=typeof entry==='string'?entry:String(entry?.rawText||'');
      const optional=entry?.optional===true||/^(eventuellt|gärna|valfri|valfria)\b/i.test(raw.trim());if(optional&&!includeOptional)continue;
      let food='',ingredientId='',amount=null;
      if(typeof entry==='object'&&entry?.ingredientId){
        const found=window.MalixIngredientCatalog?.getById?.(entry.ingredientId);
        food=found?.name||'';ingredientId=found?.id||'';
        if(food){
          amount=parseAmount(String(entry.amount)+' '+entry.unit);
          // Imported catalog rows may have an exact raw quantity but no structured amount.
          // Only recover it when both fields are absent and the raw name exactly matches
          // this catalog identity. Never override inconsistent or invalid structured values.
          if(entry.amount==null&&entry.unit==null){
            const m=raw.trim().match(/^(\d+(?:[.,]\d+)?)\s*(kg|g|l|dl|ml|tsk|msk|st|styck|stycken|skiva|skivor|bit|bitar|portion|portioner)\s+(.+)$/i);
            if(m&&identityName(m[3])===identityName(food))amount=parseAmount(m[1]+' '+m[2]);
          }
        }
      }else{
        const m=raw.trim().match(/^(\d+(?:[.,]\d+)?)\s*(kg|g|l|dl|ml|tsk|msk|st|styck|stycken|skiva|skivor|bit|bitar|portion|portioner)\s+(.+)$/i);
        if(m){food=m[3].trim();amount=parseAmount(m[1]+' '+m[2])}
      }
      if(!food)food=raw.trim()||'Okänd ingrediens';
      const adapted=window.malixAdaptRecipeIngredient?.(food)||food;
      if(adapted!==food){food=adapted;ingredientId='';}
      // A quantity without a known recipe yield may only be used as written, not scaled.
      let ticks=amount?.ticks??null;
      if(amount&&servings!==original){
        if(!knownScale)ticks=null;
        else{const n=BigInt(ticks)*BigInt(servings),d=BigInt(original);ticks=n%d===0n&&n/d<=BigInt(Number.MAX_SAFE_INTEGER)?Number(n/d):null}
      }
      rows.push({food,ingredientId,optional,group:amount?.group||null,ticks,raw,quantity:ticks===null?null:decimal(ticks)+' '+baseUnit[amount.group]});
    }
    return rows;
  }
  function combinedRecipeNeeds(recipe,servings){return combineRecipeRows(recipeNeeds(recipe,servings))}
  function combineRecipeRows(needs){
    const groups=new Map(),unknown=[];
    // Exact names and compatible dimensions only. A missing catalog ID can
    // join a single explicit identity, never choose between conflicting IDs.
    for(const need of needs){
      if(need.ticks===null){unknown.push(need);continue}
      const key=JSON.stringify([identityName(need.food),need.group]);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(need);
    }
    const combined=[];
    for(const list of groups.values()){
      const ids=new Set(list.map(x=>x.ingredientId).filter(Boolean));
      if(ids.size>1){combined.push({...list[0],ticks:null,quantity:null,ingredientId:'',raw:list.map(x=>x.raw).join(' / ')});continue}
      const row={...list[0],ingredientId:[...ids][0]||''};
      const total=list.reduce((n,x)=>n+BigInt(x.ticks),0n);
      row.ticks=total<=BigInt(Number.MAX_SAFE_INTEGER)?Number(total):null;
      row.quantity=row.ticks===null?null:decimal(row.ticks)+' '+baseUnit[row.group];
      combined.push(row);
    }
    return [...combined,...unknown];
  }
  function assessRecipe(recipe,stock,servings=recipe?.servings){return assessNeeds(combinedRecipeNeeds(recipe,servings),stock)}
  function assessNeeds(needs,stock){
    const remaining=new Map(),rows=[];
    for(const row of stock){const p=parseAmount(row.amount);if(p)remaining.set(row.id,p.ticks)}
    for(const need of needs){
      const candidates=window.malixKitchenCandidates({stock},need.food,{ingredientId:need.ingredientId,recipe:true});
      const ids=new Set(candidates.map(x=>String(x.id)));
      // An untyped legacy recipe name cannot authorize combining rows with
      // contradictory explicit identities. Exact catalog identity is evidence,
      // not a reason to silently reinterpret an existing stock record.
      const explicitIds=new Set(candidates.map(x=>String(x.ingredientId||'')).filter(Boolean));
      const exactId=need.ingredientId||window.MalixIngredientCatalog?.resolveExact?.(need.food)?.id||'';
      const identityConflict=explicitIds.size>1||!!exactId&&[...explicitIds].some(id=>id!==exactId);
      const compatible=candidates.filter(x=>parseAmount(x.amount)?.group===need.group);
      const total=compatible.reduce((n,x)=>n+BigInt(remaining.get(x.id)||0),0n);
      let status=need.ticks===null?'unknown':!candidates.length?'missing':identityConflict||ids.size!==candidates.length?'unknown':total>=BigInt(need.ticks)?'enough':compatible.length!==candidates.length?'unknown':'short';
      const allocation=[];
      if(status==='enough'||status==='short'){
        let left=need.ticks;
        for(const row of compatible){const take=Math.min(left,remaining.get(row.id)||0);if(take){allocation.push({id:row.id,item:row.item,place:row.place,quantity:decimal(take)+' '+baseUnit[need.group]});remaining.set(row.id,remaining.get(row.id)-take);left-=take}if(!left)break}
      }
      rows.push({...need,status,allocation,available:!identityConflict&&ids.size===candidates.length&&total<=BigInt(Number.MAX_SAFE_INTEGER)&&need.group?decimal(Number(total))+' '+baseUnit[need.group]:null,missingQuantity:status==='short'?decimal(need.ticks-Number(total))+' '+baseUnit[need.group]:status==='missing'?need.quantity:null});
    }
    return rows;
  }
  const statusLabel={enough:'Tillräcklig mängd',short:'För lite hemma',missing:'Saknas',unknown:'Mängd eller identitet okänd'};
  window.malixRecipeNeeds=recipeNeeds;
  window.malixAssessRecipe=(recipe,servings)=>kitchenAccess()?assessRecipe(recipe,load().stock,servings):[];
  window.malixAssessRecipeSnapshot=(recipe,stock,servings)=>assessRecipe(recipe,stock,servings);
  window.malixRecipeAvailabilityText=rows=>rows.length&&rows.every(x=>x.status==='enough')?'Alla angivna nödvändiga ingredienser räcker.':rows.map(x=>x.food+': '+statusLabel[x.status]).join(' · ')||'Ingrediensmängder saknas.';
  function choosePlace(item,preferred){const guess=preferred||(/mjölk|grädde|yoghurt|filmjölk|kvarg|ost|smör|kött|kyckling|fisk|korv|ägg|tofu|tomat|gurka|paprika|sallad|spenat/i.test(item)?'Kyl':'Skafferi');const answer=window.prompt(`Var vill du lägga ${item}?\nSkriv Kyl, Frys eller Skafferi.`,guess);if(answer===null)return null;const clean=String(answer).trim().toLowerCase();if(clean==='kyl')return'Kyl';if(clean==='frys')return'Frys';if(clean==='skafferi')return'Skafferi';window.alert('Skriv Kyl, Frys eller Skafferi.');return choosePlace(item,preferred)}
  function renderData(){const view=document.querySelector('#smartKitchen');if(!view)return;syncKitchenOwner();const allowed=kitchenAccess();applyKitchenMode(view,allowed);if(!allowed){for(const id of ['#plusStockList','#plusShoppingList'])view.querySelector(id)?.replaceChildren();view.querySelectorAll('[data-kitchen-count]').forEach(b=>b.textContent='');const stockForm=view.querySelector('#plusStockForm');if(!transactional){if(stockForm&&!stockForm.hidden){stockForm.reset();view.querySelector('[data-plus-stock-form-toggle]')?.click()}view.querySelector('#plusShoppingForm')?.reset();}view.querySelector('#plusKitchenStatus').textContent='';return}let st;try{st=load()}catch(e){for(const id of ['#plusStockList','#plusShoppingList']){const el=document.querySelector(id);if(el)el.textContent=e.message}return}const viewToken=store.token(st),stock=document.querySelector('#plusStockList'),shop=document.querySelector('#plusShoppingList');if(stock){
      const filtered=stockFilter==='ready'?st.stock.filter(isReadyFood):stockFilter==='all'?st.stock:st.stock.filter(x=>x.place===stockFilter);
      view.querySelector('[data-kitchen-heading]').textContent=stockFilter==='ready'?'Färdiglagad mat och rester':stockFilter==='all'?'Det jag har hemma':stockFilter;
      view.querySelectorAll('[data-kitchen-filter]').forEach(b=>{const key=b.dataset.kitchenFilter,n=key==='all'?st.stock.length:key==='ready'?st.stock.filter(isReadyFood).length:st.stock.filter(x=>x.place===key).length;b.setAttribute('aria-pressed',String(key===stockFilter));b.querySelector('small').textContent=n+' '+(n===1?'post':'poster')});
      stock.innerHTML=stockMarkup(filtered);stock.querySelectorAll('[data-plus-stock-move]').forEach(b=>b.onclick=()=>adjustRenderedStock(b,viewToken,'move'));stock.querySelectorAll('[data-plus-stock-correct]').forEach(b=>b.onclick=()=>adjustRenderedStock(b,viewToken,'correct'));stock.querySelectorAll('[data-plus-stock-add]').forEach(b=>b.onclick=async()=>{if(manualPending)return;try{requireKitchenAccess();if(!b.isConnected)return;if(!store.current(viewToken)){store.report(Error('Lagret har ändrats. Öppna vyn igen.'),'#plusKitchenStatus');return}const s=load(),item=s.stock.find(x=>String(x.id)===String(b.dataset.plusStockAdd));if(!item)return;const extra=window.prompt(`Hur mycket vill du lägga till av ${item.item}?\nDu har nu: ${item.amount}`,'');if(extra===null||!String(extra).trim())return;const combined=combineAmounts(item.amount,extra);if(combined===null)throw Error('Mängderna har olika eller oklara enheter. Den tidigare mängden är kvar.');requireKitchenAccess();store.requireCurrent(viewToken);item.amount=combined;if(!['leftover','prepared'].includes(kindOf(item)))clearCoveredAutoShopping(s,item,extra);if(transactional)await saveManual(s);else save(s);renderData();Array.from(stock.querySelectorAll('[data-plus-stock-add]')).find(node=>node.dataset.plusStockAdd===b.dataset.plusStockAdd)?.focus();view.querySelector('#plusKitchenStatus').textContent='Varan är påfylld.'}catch(e){if(e?.code!=='kitchen-session-ended')store.report(e,'#plusKitchenStatus')}});stock.querySelectorAll('[data-plus-stock-remove]').forEach(b=>b.onclick=async()=>{if(manualPending)return;try{requireKitchenAccess();if(!b.isConnected)return;if(!store.current(viewToken)){store.report(Error('Lagret har ändrats. Öppna vyn igen.'),'#plusKitchenStatus');return}const s=load();s.stock=s.stock.filter(x=>String(x.id)!==String(b.dataset.plusStockRemove));if(transactional)await saveManual(s);else save(s);renderData();view.querySelector('[data-kitchen-filter][aria-pressed=true]')?.focus();view.querySelector('#plusKitchenStatus').textContent='Varan är borttagen.'}catch(e){if(e?.code!=='kitchen-session-ended')store.report(e,'#plusKitchenStatus')}})}if(shop){const groups=Object.create(null);st.shopping.forEach(x=>(groups[x.category||categoryFor(x.item)]||(groups[x.category||categoryFor(x.item)]=[])).push(x));shop.innerHTML=st.shopping.length?Object.entries(groups).map(([cat,items])=>`<div class="shopping-group"><h4>${escFood(cat)}</h4>${items.map(x=>`<div class="history-meal"><strong>${escFood(x.item)}</strong>${x.requestedAmount?`<small>Beräknat inköpsbehov: ${escFood(x.requestedAmount)}</small>`:''}${x.source?`<small>${escFood(x.source)}</small>`:''}<div class="chips"><button type="button" class="primary" data-plus-shop-bought="${escFood(x.id)}">✓ Handlat – lägg hemma</button><button type="button" class="secondary" data-plus-shop-remove="${escFood(x.id)}">Ta bort från listan</button></div></div>`).join('')}</div>`).join(''):'<p class="empty">PLUS-listan är tom.</p>';shop.querySelectorAll('[data-plus-shop-bought]').forEach(b=>b.onclick=async()=>{if(manualPending)return;try{requireKitchenAccess();if(!b.isConnected)return;if(!store.current(viewToken)){store.report(Error('Lagret har ändrats. Öppna vyn igen.'),'#plusKitchenStatus');return}const s=load(),item=s.shopping.find(x=>String(x.id)===String(b.dataset.plusShopBought));if(!item)return;const amount=window.prompt(`Hur mycket ${item.item} har du handlat?`,item.requestedAmount||'');if(amount===null||!String(amount).trim())return;const place=choosePlace(item.item,item.preferredPlace);if(!place)return;requireKitchenAccess();store.requireCurrent(viewToken);const bought=parseAmount(amount),need=item.requestedAmount?parseAmount(item.requestedAmount):null;
if(!bought||item.requestedAmount&&(!need||need.group!==bought.group))throw Error('Ange en giltig mängd med kompatibel enhet. Inköpsbehovet är kvar.');
addStock(s,item.item,place,String(amount).trim(),{kind:item.kind||'legacy',ingredientId:item.ingredientId,recipeId:item.recipeId,skipShopping:true});
if(need&&bought.ticks<need.ticks)item.requestedAmount=formatAmount({...need,ticks:need.ticks-bought.ticks},need.unit);
else s.shopping=s.shopping.filter(x=>String(x.id)!==String(item.id));
requireKitchenAccess();store.requireCurrent(viewToken);if(transactional)await saveManual(s);else save(s);renderData();(Array.from(shop.querySelectorAll('[data-plus-shop-bought]')).find(node=>node.dataset.plusShopBought===b.dataset.plusShopBought)||view.querySelector('#plusShoppingForm input'))?.focus();view.querySelector('#plusKitchenStatus').textContent='Inköpet är sparat i förrådet.'}catch(e){if(e?.code!=='kitchen-session-ended')store.report(e,'#plusKitchenStatus')}});shop.querySelectorAll('[data-plus-shop-remove]').forEach(b=>b.onclick=async()=>{if(manualPending)return;try{requireKitchenAccess();if(!b.isConnected)return;if(!store.current(viewToken)){store.report(Error('Lagret har ändrats. Öppna vyn igen.'),'#plusKitchenStatus');return}const s=load();s.shopping=s.shopping.filter(x=>String(x.id)!==String(b.dataset.plusShopRemove));if(transactional)await saveManual(s);else save(s);renderData();view.querySelector('#plusShoppingForm input')?.focus();view.querySelector('#plusKitchenStatus').textContent='Varan är borttagen från listan.'}catch(e){if(e?.code!=='kitchen-session-ended')store.report(e,'#plusKitchenStatus')}})}}
  // Stage confirmed deductions only; no storage or rendering until the journal commits.
  window.malixKitchenIdentityName=identityName;
  window.malixKitchenCandidates=(st,name,{ingredientId,recipe=false}={})=>st.stock.filter(row=>{
    if(recipe&&['prepared','leftover'].includes(kindOf(row)))return false;
    if(!recipe&&kindOf(row)==='leftover')return false;
    if(identityName(row.item)!==identityName(name))return false;
    return !ingredientId||!row.ingredientId||row.ingredientId===ingredientId;
  });
  window.malixChooseKitchenCandidate=(rows,name)=>{
    if(rows.length===1)return rows[0];if(!rows.length)return null;
    const labels={raw:'Råvara',prepared:'Färdiglagad mat',leftover:'Rester',legacy:'Typ inte angiven'};
    const list=rows.map((row,i)=>(i+1)+'. '+row.item+' · '+labels[kindOf(row)]+' · '+row.place+' · '+row.amount).join('\n');
    const chosen=window.prompt('Vilken lagerpost menar du för '+name+'? Skriv nummer eller avbryt.\n\n'+list,'');
    return chosen!==null&&/^\d+$/.test(chosen.trim())?rows[Number(chosen)-1]||null:null;
  };
  window.malixStageKitchenDeduction=(st,id,quantity,expectedAmount=null)=>{
    const matches=st.stock.filter(x=>String(x.id)===String(id));
    if(matches.length!==1||expectedAmount!==null&&String(matches[0].amount)!==String(expectedAmount))throw Error('Lagerposten har ändrats. Välj den igen.');
    const result=deductSelectedStock(st,matches[0],quantity,{source:'Tog slut efter måltid'});
    if(!['updated','emptied'].includes(result.results[0]?.status))throw Error('Mängden kan inte dras av säkert. Kontrollera lagret.');
    return result;
  };
  window.malixStageMealShopping=(st,item)=>addEmptyShopping(st,item,'Tillagd efter måltid');
  window.malixStageMealEmpty=(st,id)=>{const rows=st.stock.filter(x=>String(x.id)===String(id));if(rows.length!==1)throw Error('Lagerposten har ändrats.');const result=resultEnvelope();finalizeEmptyStock(st,rows[0],'Tog slut efter måltid');pushResult(result,rows[0].item,'emptied',{stockId:id});return result};
  window.malixStageMealStock=(st,items)=>{
    const groups=new Map(),unit={weight:'g',volume:'ml',count:'st',slice:'skiva',piece:'bit',portion:'portion'};
    for(const row of items||[]){
      if(row.source!=='smart-kitchen-stock')continue;
      if(!row.stockId)throw Error('Välj en lagerpost igen.');
      const p=parseStrictAmount(row.amount+' '+row.unit),id=String(row.stockId),old=groups.get(id);
      if(!p||old&&(old.group!==p.group||old.expected!==row.stockAmountAtSelection))throw Error('Mängderna kan inte användas säkert.');
      const ticks=p.ticks+(old?.ticks||0);if(!Number.isSafeInteger(ticks))throw Error('Mängden är för stor.');groups.set(id,{group:p.group,ticks,expected:row.stockAmountAtSelection});
    }
    const result=resultEnvelope();
    for(const [id,g] of groups){const part=window.malixStageKitchenDeduction(st,id,decimal(g.ticks)+' '+unit[g.group],g.expected??null);result.updated+=part.updated;result.emptied+=part.emptied;result.results.push(...part.results)}
    return result;
  };
  window.malixRenderSmartKitchen=(mode)=>{if(!document.querySelector('main > #smartKitchen'))renderView();if(mode==='stock'||mode==='shopping')setKitchenMode(mode);else renderData();document.querySelector('#recipeDetail [data-recipe-cooked-actions]')?.refreshKitchenAvailability?.()};
  window.malixKitchenHasStock=food=>{try{if(!kitchenAccess())return false;return load().stock.some(x=>identityName(x.item)===identityName(food))}catch{return false}};
  window.malixGetKitchenStock=()=>{try{if(!kitchenAccess())return [];return load().stock.map(x=>({...x}))}catch{return []}};
  window.malixAddKitchenItem=(item,place='Kyl',amount='1 portion',metadata={})=>{requireKitchenAccess();const st=load();addStock(st,item,place,amount,metadata);save(st);renderData();return true};
  window.malixAddPlusShoppingItem=(item,options={})=>{requireKitchenAccess();
    const clean=String(item||'').trim(),source=String(options?.source||'Tillagd efter måltid').trim()||'Tillagd efter måltid';
    if(!clean)return {added:false,duplicate:false,invalid:true,item:''};
    const st=load();
    if(hasOpenShoppingItem(st,clean))return {added:false,duplicate:true,invalid:false,item:clean};
    const added=addEmptyShopping(st,clean,source);
    if(!added)return {added:false,duplicate:hasOpenShoppingItem(st,clean),invalid:false,item:clean};
    save(st);renderData();
    return {added:true,duplicate:false,invalid:false,item:clean};
  };
  window.malixAddCanonicalPlusShoppingItem=(input={})=>{requireKitchenAccess();
    const catalog=window.MalixIngredientCatalog;
    const ingredientId=String(input?.ingredientId||'').trim();
    const source=String(input?.source||'Tillagd från recept').trim()||'Tillagd från recept';
    if(!catalog||typeof catalog.getById!=='function'||typeof catalog.resolveExact!=='function'||!ingredientId){
      return {added:false,duplicate:false,invalid:true,ingredientId:ingredientId||null,item:''};
    }
    const ingredient=catalog.getById(ingredientId);
    if(!ingredient){
      return {added:false,duplicate:false,invalid:true,ingredientId,item:''};
    }
    const st=load();
    const duplicate=st.shopping.some(row=>{
      if(row?.done)return false;
      const persistedId=String(row?.ingredientId||'').trim();
      if(persistedId)return persistedId===ingredient.id;
      const derived=catalog.resolveExact(row?.item);
      return derived?.id===ingredient.id;
    });
    if(duplicate){
      return {added:false,duplicate:true,invalid:false,ingredientId:ingredient.id,item:ingredient.name};
    }
    st.shopping.push({
      id:'canonical-shop-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),
      item:ingredient.name,
      ingredientId:ingredient.id,
      source,
      category:categoryFor(ingredient.name),
      done:false
    });
    save(st);renderData();
    return {added:true,duplicate:false,invalid:false,ingredientId:ingredient.id,item:ingredient.name};
  };

  window.malixKitchenDeductionStatuses=Object.freeze([...DEDUCTION_STATUSES]);
  window.malixParseStrictKitchenAmount=value=>{const parsed=parseStrictAmount(value);return parsed?{...parsed}:null};
  window.malixDeductKitchenStockById=(stockId,amount,unit,options={})=>{requireKitchenAccess();
    const st=load(),stockItem=st.stock.find(x=>String(x.id)===String(stockId)),requestedText=unit==null?String(amount??''):`${amount} ${unit}`;
    const result=deductSelectedStock(st,stockItem,requestedText,{strictRequested:true,strictStock:true,source:String(options?.source||'Tog slut efter lagerjustering')});
    if(result.updated){save(st);renderData()}
    return result;
  };
  window.malixEmptyKitchenStockById=(stockId,source='Tog slut efter lagerjustering')=>{requireKitchenAccess();
    const st=load(),stockItem=st.stock.find(x=>String(x.id)===String(stockId)),result=resultEnvelope();
    if(!stockItem){pushResult(result,'','no_match',{stockId});return result}
    finalizeEmptyStock(st,stockItem,String(source||'Tog slut efter lagerjustering'));
    pushResult(result,stockItem.item,'emptied',{stockId:stockItem.id,currentAmount:String(stockItem.amount||'')});
    save(st);renderData();return result;
  };
  // Legacy name-matching wrapper kept compatible until the recipe caller is moved in Unit 2.
  window.malixDeductKitchenItems=items=>{requireKitchenAccess();const st=load(),result=resultEnvelope();let unmatched=0;for(const entry of items||[]){const food=entry?.food,quantity=entry?.quantity;if(!food){unmatched++;pushResult(result,'','skipped_unstructured');continue}const candidates=st.stock.filter(x=>identityName(x.item)===identityName(food));if(!candidates.length){unmatched++;pushResult(result,food,'no_match',{requestedAmount:String(quantity||'')});continue}if(candidates.length!==1){unmatched++;pushResult(result,food,'multiple_matches',{requestedAmount:String(quantity||'')});continue}const item=candidates[0],currentAmount=String(item.amount||''),analysis=analyzeDeduction(item.amount,quantity);if(analysis.status==='invalid_amount'||analysis.status==='incompatible_unit'){unmatched++;pushResult(result,item.item,analysis.status,{stockId:item.id,requestedAmount:String(quantity||''),currentAmount});continue}if(analysis.status==='insufficient_stock'){unmatched++;pushResult(result,item.item,'insufficient_stock',{stockId:item.id,requestedAmount:String(quantity||''),currentAmount});continue}if(analysis.status==='emptied'){finalizeEmptyStock(st,item,'Tog slut när du lagade mat');pushResult(result,item.item,'emptied',{stockId:item.id,requestedAmount:String(quantity||''),currentAmount});continue}item.amount=analysis.amount;pushResult(result,item.item,'updated',{stockId:item.id,requestedAmount:String(quantity||''),currentAmount})}if(result.updated){save(st);renderData()}return {changed:result.updated,unmatched,emptied:result.emptied,updated:result.updated,results:result.results}};
  window.malixDeductStructuredMealItems=items=>{requireKitchenAccess();const st=load(),preferenceVariants={musli:['glutenfri müsli'],havregryn:['glutenfria havregryn'],filmjolk:['laktosfri filmjölk'],yoghurt:['laktosfri yoghurt'],kvarg:['laktosfri kvarg'],gradfil:['laktosfri gräddfil'],gradde:['laktosfri grädde'],mjolk:['laktosfri mjölk'],farskost:['laktosfri färskost'],'riven ost':['laktosfri riven ost']},result=resultEnvelope();let skipped=0;for(const entry of items||[]){if(entry?.kind!=='structured'||entry?.source!=='food-bank'||!String(entry?.originalFood||'').trim()||entry?.amount==null||!String(entry?.unit||'').trim()){skipped++;pushResult(result,entry?.originalFood||entry?.displayFood||entry?.text||'','skipped_unstructured');continue}const usedText=`${entry.amount} ${entry.unit}`,used=parseAmount(usedText);if(!used||used.base<=0){skipped++;pushResult(result,entry.originalFood,'invalid_amount',{requestedAmount:usedText});continue}const originalName=norm(entry.originalFood),allowedNames=new Set([entry.originalFood,entry.displayFood,...(preferenceVariants[originalName]||[])].map(norm).filter(Boolean)),candidates=st.stock.filter(stockItem=>identityName(stockItem.item)===identityName(entry.displayFood||entry.originalFood)&&!['prepared','leftover'].includes(kindOf(stockItem)));if(!candidates.length){skipped++;pushResult(result,entry.originalFood,'no_match',{requestedAmount:usedText});continue}if(candidates.length!==1){skipped++;pushResult(result,entry.originalFood,'multiple_matches',{requestedAmount:usedText});continue}const stockItem=candidates[0],currentAmount=String(stockItem.amount||''),analysis=analyzeDeduction(stockItem.amount,usedText);if(analysis.status==='invalid_amount'||analysis.status==='incompatible_unit'||analysis.status==='insufficient_stock'){skipped++;pushResult(result,stockItem.item,analysis.status,{stockId:stockItem.id,requestedAmount:usedText,currentAmount});continue}if(analysis.status==='emptied'){finalizeEmptyStock(st,stockItem,'Tog slut efter måltid');pushResult(result,stockItem.item,'emptied',{stockId:stockItem.id,requestedAmount:usedText,currentAmount});continue}stockItem.amount=analysis.amount;pushResult(result,stockItem.item,'updated',{stockId:stockItem.id,requestedAmount:usedText,currentAmount})}if(result.updated){save(st);renderData()}return {changed:result.updated,skipped,emptied:result.emptied,updated:result.updated,results:result.results}};
  window.malixAssessPlannedRecipes=(plans,stock)=>assessNeeds(combineRecipeRows(plans.flatMap(x=>recipeNeeds(x.recipe,x.servings))),stock);
  window.malixAddRecipeMissingToPlusShopping=(recipe,servings)=>addAssessedShopping(st=>assessRecipe(recipe,st.stock,servings));
  window.malixAddPlannedMissingToPlusShopping=(plans,guard)=>{
    if(window.malixEntitlement?.status!=='plus'||!window.malixEntitlement.isPlus)throw Error('PLUS behövs för den här inköpsfunktionen.');
    return addAssessedShopping(st=>window.malixAssessPlannedRecipes(plans,st.stock),guard,true);
  };
  function addAssessedShopping(assess,guard=()=>{},requirePlus=false){requireKitchenAccess();
    guard();
    const st=load(),token=store.token(st),rows=assess(st).filter(x=>['missing','short'].includes(x.status)&&x.missingQuantity);
    if(!rows.length)return 0;
    if(!window.confirm('Lägg följande på PLUS-listan?\n'+rows.map(x=>x.food+' · '+x.missingQuantity).join('\n')))return 0;
    store.requireCurrent(token);let count=0;
    for(const row of rows){
      const candidates=window.malixKitchenCandidates(st,row.food,{ingredientId:row.ingredientId,recipe:true});
      const chosen=candidates.length?window.malixChooseKitchenCandidate(candidates,row.food):null;
      if(candidates.length&&!chosen)return 0;
      const metadata=chosen||{kind:'raw',ingredientId:row.ingredientId};
      const identity={item:row.food,...metadata};
      const existing=st.shopping.filter(x=>!x.done&&shoppingIdentity(x,identity));
      if(existing.length>1)throw Error('Flera inköpsposter passar. Kontrollera PLUS-listan först.');
      if(existing.length===1){
        const old=existing[0],previous=parseAmount(old.requestedAmount),need=parseAmount(row.missingQuantity);
        if(previous&&previous.group!==need.group)throw Error('Inköpsposten har en annan enhet. Kontrollera mängden på PLUS-listan.');
        if(!previous||previous.ticks<need.ticks){
          if(old.requestedAmount&&!previous&&!window.confirm('Ersätt den oklara inköpsmängden för '+row.food+' med '+row.missingQuantity+'?'))return 0;
          old.requestedAmount=row.missingQuantity;count++;
        }
      }else if(addEmptyShopping(st,row.food,'Saknas till recept',metadata)){st.shopping[st.shopping.length-1].requestedAmount=row.missingQuantity;count++}
    }
    if(count){guard();if(requirePlus&&(window.malixEntitlement?.status!=='plus'||!window.malixEntitlement.isPlus))throw Error('PLUS behövs för den här inköpsfunktionen.');store.requireCurrent(token);if(transactional){if(requirePlus)throw Error('Veckoplaneringens skrivväg är ännu inte integrerad.');return saveManual(st).then(()=>{renderData();return count})}save(st);renderData()}return count;
  }
  renderView();
  document.addEventListener('malix-food-preferences-changed',renderData);document.addEventListener('malix-account-data-ready',renderData);document.addEventListener('malix-cloud-updated',renderData);document.addEventListener('malix-entitlement-changed',renderData);if(transactional){document.addEventListener('malix-transactional-updated',renderData);const recheck=()=>{if(window.malixAccountDataReady?.(true))window.malixTransactionalCloud?.refreshKitchenPlan?.().catch(()=>{})};window.addEventListener('online',recheck);window.addEventListener('focus',recheck)}
})();
