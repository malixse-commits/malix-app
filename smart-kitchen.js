(() => {
  const escFood=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const KEY='malix-smart-kitchen-v1';
  const store=window.malixFoodStorage,load=()=>store.read(KEY);
  const save=s=>{store.write(KEY,s);document.dispatchEvent(new CustomEvent('malix-smart-kitchen-updated'))};
  const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\b(kg|g|dl|ml|l|tsk|msk|st|styck|stycken|skiva|skivor|bit|bitar|portion|portioner|paket|burk|burkar)\b/g,' ').replace(/\d+[\d,.]*/g,' ').replace(/[^a-zåäö ]/gi,' ').replace(/\s+/g,' ').trim();
  const identityName=s=>String(s??'').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('sv-SE');
  const kindOf=row=>row?.kind||'legacy';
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
  const recipesList=()=>typeof recipes!=='undefined'?recipes:[];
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
  function parseAmount(value){
    const raw=String(value||'').trim().toLowerCase().replace(',','.');
    const m=raw.match(/^(\d+(?:\.\d+)?)\s*(kg|g|l|dl|ml|tsk|msk|st|styck|stycken|skiva|skivor|bit|bitar|portion|portioner)$/i);if(!m)return null;
    const number=Number(m[1]);if(!Number.isFinite(number))return null;const u=m[2].toLowerCase();
    if(u==='kg')return {group:'weight',base:number*1000,unit:'kg'};if(u==='g')return {group:'weight',base:number,unit:'g'};
    if(u==='l')return {group:'volume',base:number*1000,unit:'l'};if(u==='dl')return {group:'volume',base:number*100,unit:'dl'};if(u==='ml')return {group:'volume',base:number,unit:'ml'};if(u==='msk')return {group:'volume',base:number*15,unit:'msk'};if(u==='tsk')return {group:'volume',base:number*5,unit:'tsk'};
    if(['st','styck','stycken'].includes(u))return {group:'count',base:number,unit:'st'};if(['skiva','skivor'].includes(u))return {group:'slice',base:number,unit:'skiva'};if(['bit','bitar'].includes(u))return {group:'piece',base:number,unit:'bit'};if(['portion','portioner'].includes(u))return {group:'portion',base:number,unit:'portion'};return null;
  }
  const tidy=n=>String(Number(n.toPrecision(14))).replace('.',',');
  function formatAmount(parsed,preferred){if(parsed.group==='weight'){if(preferred==='kg'&&parsed.base>=1000)return`${tidy(parsed.base/1000)} kg`;return`${tidy(parsed.base)} g`}if(parsed.group==='volume'){if(preferred==='l'&&parsed.base>=1000)return`${tidy(parsed.base/1000)} l`;if(preferred==='dl'&&parsed.base>=100)return`${tidy(parsed.base/100)} dl`;if(preferred==='msk'&&parsed.base%15===0)return`${tidy(parsed.base/15)} msk`;if(preferred==='tsk'&&parsed.base%5===0)return`${tidy(parsed.base/5)} tsk`;return`${tidy(parsed.base)} ml`}if(parsed.group==='slice')return`${tidy(parsed.base)} skiva`;if(parsed.group==='piece')return`${tidy(parsed.base)} bit`;if(parsed.group==='portion')return`${tidy(parsed.base)} portion`;return`${tidy(parsed.base)} st`}
  function combineAmounts(current,extra){const a=parseStrictAmount(current),b=parseStrictAmount(extra);if(!a||!b||a.group!==b.group)return null;return formatAmount({...a,base:a.base+b.base},a.unit)}
  function subtractAmounts(current,used){const a=parseAmount(current),b=parseAmount(used);if(!a||!b||a.group!==b.group)return null;const base=Math.max(0,a.base-b.base);return {amount:formatAmount({...a,base},a.unit),empty:base<=0}}
  const DEDUCTION_STATUSES=Object.freeze(['updated','emptied','no_match','multiple_matches','invalid_amount','incompatible_unit','insufficient_stock','skipped_unstructured','user_left_unchanged']);
  function parseStrictAmount(value){
    const raw=String(value||'').trim().toLowerCase().replace(',','.');
    const m=raw.match(/^(\d+(?:\.\d+)?)\s*(kg|g|l|dl|ml|tsk|msk|st|styck|stycken|skiva|skivor|bit|bitar|portion|portioner)$/i);
    if(!m)return null;
    const parsed=parseAmount(`${m[1]} ${m[2]}`);
    return parsed&&parsed.base>0?parsed:null;
  }
  const resultEnvelope=()=>({updated:0,emptied:0,results:[]});
  function pushResult(result,item,status,extra={}){
    const row={item:String(item||''),status,...extra};
    result.results.push(row);
    if(status==='updated'||status==='emptied')result.updated++;
    if(status==='emptied')result.emptied++;
    return row;
  }
  function hasOpenShoppingItem(st,item){const clean=String(item||'').trim();return !!clean&&st.shopping.some(x=>!x.done&&identityName(x.item)===identityName(clean))}
  function addEmptyShopping(st,item,source='Tog slut i lagret'){
    const clean=String(item||'').trim();if(!clean||hasOpenShoppingItem(st,clean))return false;
    st.shopping.push({id:'empty-shop-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),item:clean,source,category:categoryFor(clean),done:false});
    return true;
  }
  function finalizeEmptyStock(st,stockItem,source){
    if(!stockItem)return false;
    st.stock=st.stock.filter(x=>String(x.id)!==String(stockItem.id));
    if(!['leftover','prepared'].includes(stockItem.kind))addEmptyShopping(st,stockItem.item,source);
    return true;
  }
  function analyzeDeduction(stockAmount,requestedText,{strictRequested=false,strictStock=false}={}){
    const requested=(strictRequested?parseStrictAmount:parseAmount)(requestedText);
    const current=(strictStock?parseStrictAmount:parseAmount)(stockAmount);
    if(!requested||requested.base<=0||!current||current.base<0)return {status:'invalid_amount',requested,current};
    if(current.group!==requested.group)return {status:'incompatible_unit',requested,current};
    if(requested.base>current.base&&Number((requested.base-current.base).toPrecision(14))>Math.max(requested.base,current.base)*Number.EPSILON*4)return {status:'insufficient_stock',requested,current};
    const base=Math.max(0,Number((current.base-requested.base).toPrecision(14)));
    return {status:base===0?'emptied':'updated',requested,current,amount:formatAmount({...current,base},current.unit)};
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
  function clearCoveredAutoShopping(st,item){st.shopping=st.shopping.filter(x=>!(x.source&&!x.ingredientId&&identityName(item)===identityName(x.item)))}
  function addStock(st,item,place,amount,metadata={}){
    const clean=String(item??'').trim(),text=String(amount??'').trim(),kind=metadata.kind||'legacy';
    if(!clean||!['Kyl','Frys','Skafferi'].includes(place)||!parseStrictAmount(text))throw Error('Ange en tydlig vara, förvaringsplats och mängd med enhet.');
    if(!['legacy','raw','prepared','leftover'].includes(kind))throw Error('Välj typ av mat.');
    const incoming={item:clean,place,amount:text,kind,...(metadata.ingredientId?{ingredientId:metadata.ingredientId}:{}),...(metadata.recipeId?{recipeId:metadata.recipeId}:{})};
    // Leftovers remain distinct batches. Unclassified legacy rows stay unclassified.
    const candidates=kind==='leftover'?[]:st.stock.filter(x=>sameIdentity(x,incoming));
    if(candidates.length>1)throw Error('Flera lagerposter passar. Lägg till mängden på den post du menar.');
    if(candidates.length===1){
      const combined=combineAmounts(candidates[0].amount,text);
      if(combined===null)throw Error('Mängderna har olika eller oklara enheter. Den tidigare mängden är kvar.');
      candidates[0].amount=combined;
    }else st.stock.push({...incoming,id:'stock-'+crypto.randomUUID()});
    if(kind!=='leftover'&&kind!=='prepared')clearCoveredAutoShopping(st,clean);
  }
  function ensureView(){let s=document.querySelector('main > #smartKitchen');if(!s){s=document.createElement('section');s.id='smartKitchen';s.className='view';document.querySelector('main')?.appendChild(s)}return s}
  function renderView(){const s=ensureView();s.innerHTML=`<button type="button" class="back" data-open="home">← Tillbaka</button><p class="eyebrow">PLUS</p><h2>🧊 Kyl, frys & skafferi</h2><p class="subtitle">Att öppna eller läsa ett recept ändrar ingenting. Lagret minskar först när du trycker ”Jag lagade detta”. Om en vara då tar slut läggs den på PLUS-listan.</p><section class="panel calm"><h3>🍲 Vad kan jag laga av det jag har?</h3><p id="plusKitchenStatus" role="status"></p><div id="plusCookFromHome" class="recipe-grid"></div></section><div class="plan-grid"><section class="panel"><h3>🧊 Det jag har hemma</h3><button type="button" class="secondary" data-plus-stock-form-toggle aria-expanded="false">+ Lägg till vara hemma</button><form id="plusStockForm" class="record-form" hidden style="display:none"><label>Vara<input name="item" placeholder="t.ex. mjölk eller potatis" required></label><label>Typ av mat<select name="kind"><option value="legacy">Inte angivet</option><option value="raw">Råvara</option><option value="prepared">Färdiglagad mat</option><option value="leftover">Rester</option></select></label><label>Var finns den?<select name="place"><option>Kyl</option><option>Frys</option><option>Skafferi</option></select></label><label>Mängd<input name="amount" placeholder="t.ex. 1 kg eller 6 st" required></label><button class="primary">Lägg till hemma</button></form><div id="plusStockList"></div></section><section class="panel"><h3>🛒 PLUS-lista</h3><p class="note">Varor läggs automatiskt här endast när de tar slut efter att du markerat ett recept som lagat. Du kan också lägga till något själv.</p><form id="plusShoppingForm" class="record-form"><label>Lägg till något<input name="item" placeholder="t.ex. kaffe" required></label><button class="primary">Lägg till</button></form><div id="plusShoppingList"></div></section></div>`;wireForms(s);renderData();document.dispatchEvent(new CustomEvent('malix-plus-view-ready'))}
  function wireForms(s){const report=e=>store.report(e,'#plusKitchenStatus');const stockForm=s.querySelector('#plusStockForm'),stockFormToggle=s.querySelector('[data-plus-stock-form-toggle]');stockFormToggle?.addEventListener('click',()=>{if(!stockForm)return;const willShow=stockForm.style.display==='none';stockForm.style.display=willShow?'grid':'none';stockForm.hidden=!willShow;stockFormToggle.setAttribute('aria-expanded',String(willShow));stockFormToggle.textContent=willShow?'Dölj formulär':'+ Lägg till vara hemma'});stockForm?.addEventListener('submit',e=>{e.preventDefault();try{const d=new FormData(e.target),item=String(d.get('item')||''),place=String(d.get('place')||''),amount=String(d.get('amount')||''),st=load();addStock(st,item,place,amount,{kind:String(d.get('kind')||'legacy')});save(st);e.target.reset();renderData()}catch(e){report(e)}});s.querySelector('#plusShoppingForm')?.addEventListener('submit',e=>{e.preventDefault();try{const d=new FormData(e.target),item=String(d.get('item')||'').trim();if(!item)return;const st=load();if(!st.shopping.some(x=>identityName(x.item)===identityName(item)&&!x.done))st.shopping.push({id:'manual-shop-'+Date.now(),item,source:'',category:categoryFor(item),done:false});save(st);e.target.reset();renderData()}catch(e){report(e)}})}
  function recipeScore(r,stock){const ing=r.ingredients||[],found=ing.filter(i=>stock.some(s=>matches(s.item,i))).length;return {found,total:ing.length,ratio:ing.length?found/ing.length:0}}
  function renderSuggestions(st){const root=document.querySelector('#plusCookFromHome');if(!root)return;if(!st.stock.length){root.innerHTML='<p class="empty">Lägg in några saker i kyl, frys eller skafferi så visas recept som passar.</p>';return}const ranked=recipesList().map(r=>({r,...recipeScore(r,st.stock)})).filter(x=>x.found>0).sort((a,b)=>b.ratio-a.ratio||b.found-a.found).slice(0,8);root.innerHTML=ranked.length?ranked.map(x=>`<article class="recipe-card"><h3>${escFood(x.r.emoji||'🍲')} ${escFood(x.r.name)}</h3><p><strong>${x.found} av ${x.total}</strong> ingredienser matchar det du har hemma.</p><button type="button" class="primary" data-plus-open="${escFood(x.r.id)}">Öppna recept</button></article>`).join(''):'<p class="empty">Inget recept matchar ännu.</p>';root.querySelectorAll('[data-plus-open]').forEach(b=>b.onclick=()=>window.openRecipe?.(b.dataset.plusOpen))}
  function choosePlace(item){const guess=/mjölk|grädde|yoghurt|filmjölk|kvarg|ost|smör|kött|kyckling|fisk|korv|ägg|tofu|tomat|gurka|paprika|sallad|spenat/i.test(item)?'Kyl':'Skafferi';const answer=window.prompt(`Var vill du lägga ${item}?\nSkriv Kyl, Frys eller Skafferi.`,guess);if(answer===null)return null;const clean=String(answer).trim().toLowerCase();if(clean==='kyl')return'Kyl';if(clean==='frys')return'Frys';if(clean==='skafferi')return'Skafferi';window.alert('Skriv Kyl, Frys eller Skafferi.');return choosePlace(item)}
  function renderData(){let st;try{st=load()}catch(e){for(const id of ['#plusStockList','#plusShoppingList','#plusCookFromHome']){const el=document.querySelector(id);if(el)el.textContent=e.message}return}const viewToken=store.token(st),stock=document.querySelector('#plusStockList'),shop=document.querySelector('#plusShoppingList');renderSuggestions(st);if(stock){stock.innerHTML=st.stock.length?st.stock.map(x=>`<div class="history-meal"><strong>${escFood(x.item)}</strong><small>${escFood(x.place)} · ${escFood(x.amount)}</small><div class="chips"><button type="button" class="secondary" data-plus-stock-add="${escFood(x.id)}">+ Lägg till mer</button><button type="button" class="secondary" data-plus-stock-remove="${escFood(x.id)}">Ta bort</button></div></div>`).join(''):'<p class="empty">Inget inlagt hemma ännu.</p>';stock.querySelectorAll('[data-plus-stock-add]').forEach(b=>b.onclick=()=>{try{if(!store.current(viewToken)){store.report(Error('Lagret har ändrats. Öppna vyn igen.'),'#plusKitchenStatus');return}const s=load(),item=s.stock.find(x=>String(x.id)===String(b.dataset.plusStockAdd));if(!item)return;const extra=window.prompt(`Hur mycket vill du lägga till av ${item.item}?\nDu har nu: ${item.amount}`,'');if(extra===null||!String(extra).trim())return;const combined=combineAmounts(item.amount,extra);if(combined===null)throw Error('Mängderna har olika eller oklara enheter. Den tidigare mängden är kvar.');item.amount=combined;if(!['leftover','prepared'].includes(kindOf(item)))clearCoveredAutoShopping(s,item.item);save(s);renderData()}catch(e){store.report(e,'#plusKitchenStatus')}});stock.querySelectorAll('[data-plus-stock-remove]').forEach(b=>b.onclick=()=>{try{if(!store.current(viewToken)){store.report(Error('Lagret har ändrats. Öppna vyn igen.'),'#plusKitchenStatus');return}const s=load();s.stock=s.stock.filter(x=>String(x.id)!==String(b.dataset.plusStockRemove));save(s);renderData()}catch(e){store.report(e,'#plusKitchenStatus')}})}if(shop){const groups=Object.create(null);st.shopping.forEach(x=>(groups[x.category||categoryFor(x.item)]||(groups[x.category||categoryFor(x.item)]=[])).push(x));shop.innerHTML=st.shopping.length?Object.entries(groups).map(([cat,items])=>`<div class="shopping-group"><h4>${escFood(cat)}</h4>${items.map(x=>`<div class="history-meal"><strong>${escFood(x.item)}</strong>${x.source?`<small>${escFood(x.source)}</small>`:''}<div class="chips"><button type="button" class="primary" data-plus-shop-bought="${escFood(x.id)}">✓ Handlat – lägg hemma</button><button type="button" class="secondary" data-plus-shop-remove="${escFood(x.id)}">Ta bort från listan</button></div></div>`).join('')}</div>`).join(''):'<p class="empty">PLUS-listan är tom.</p>';shop.querySelectorAll('[data-plus-shop-bought]').forEach(b=>b.onclick=()=>{try{if(!store.current(viewToken)){store.report(Error('Lagret har ändrats. Öppna vyn igen.'),'#plusKitchenStatus');return}const s=load(),item=s.shopping.find(x=>String(x.id)===String(b.dataset.plusShopBought));if(!item)return;const amount=window.prompt(`Hur mycket ${item.item} har du handlat?`,'1 st');if(amount===null||!String(amount).trim())return;const place=choosePlace(item.item);if(!place)return;addStock(s,item.item,place,String(amount).trim(),{kind:item.kind||'legacy',ingredientId:item.ingredientId});s.shopping=s.shopping.filter(x=>String(x.id)!==String(item.id));save(s);renderData()}catch(e){store.report(e,'#plusKitchenStatus')}});shop.querySelectorAll('[data-plus-shop-remove]').forEach(b=>b.onclick=()=>{try{if(!store.current(viewToken)){store.report(Error('Lagret har ändrats. Öppna vyn igen.'),'#plusKitchenStatus');return}const s=load();s.shopping=s.shopping.filter(x=>String(x.id)!==String(b.dataset.plusShopRemove));save(s);renderData()}catch(e){store.report(e,'#plusKitchenStatus')}})}}
  // Stage confirmed deductions only; no storage or rendering until the journal commits.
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
      groups.set(id,{group:p.group,base:p.base+(old?.base||0),expected:row.stockAmountAtSelection});
    }
    const result=resultEnvelope();
    for(const [id,g] of groups){const part=window.malixStageKitchenDeduction(st,id,g.base+' '+unit[g.group],g.expected??null);result.updated+=part.updated;result.emptied+=part.emptied;result.results.push(...part.results)}
    return result;
  };
  window.malixRenderSmartKitchen=()=>{if(!document.querySelector('main > #smartKitchen'))renderView();else renderData()};
  window.malixKitchenHasStock=food=>{try{return load().stock.some(x=>identityName(x.item)===identityName(food))}catch{return false}};
  window.malixGetKitchenStock=()=>{try{return load().stock.map(x=>({...x}))}catch{return []}};
  window.malixAddKitchenItem=(item,place='Kyl',amount='1 portion',metadata={})=>{const st=load();addStock(st,item,place,amount,metadata);save(st);renderData();return true};
  window.malixAddPlusShoppingItem=(item,options={})=>{
    const clean=String(item||'').trim(),source=String(options?.source||'Tillagd efter måltid').trim()||'Tillagd efter måltid';
    if(!clean)return {added:false,duplicate:false,invalid:true,item:''};
    const st=load();
    if(hasOpenShoppingItem(st,clean))return {added:false,duplicate:true,invalid:false,item:clean};
    const added=addEmptyShopping(st,clean,source);
    if(!added)return {added:false,duplicate:hasOpenShoppingItem(st,clean),invalid:false,item:clean};
    save(st);renderData();
    return {added:true,duplicate:false,invalid:false,item:clean};
  };
  window.malixAddCanonicalPlusShoppingItem=(input={})=>{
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
  window.malixDeductKitchenStockById=(stockId,amount,unit,options={})=>{
    const st=load(),stockItem=st.stock.find(x=>String(x.id)===String(stockId)),requestedText=unit==null?String(amount??''):`${amount} ${unit}`;
    const result=deductSelectedStock(st,stockItem,requestedText,{strictRequested:true,strictStock:true,source:String(options?.source||'Tog slut efter lagerjustering')});
    if(result.updated){save(st);renderData()}
    return result;
  };
  window.malixEmptyKitchenStockById=(stockId,source='Tog slut efter lagerjustering')=>{
    const st=load(),stockItem=st.stock.find(x=>String(x.id)===String(stockId)),result=resultEnvelope();
    if(!stockItem){pushResult(result,'','no_match',{stockId});return result}
    finalizeEmptyStock(st,stockItem,String(source||'Tog slut efter lagerjustering'));
    pushResult(result,stockItem.item,'emptied',{stockId:stockItem.id,currentAmount:String(stockItem.amount||'')});
    save(st);renderData();return result;
  };
  // Legacy name-matching wrapper kept compatible until the recipe caller is moved in Unit 2.
  window.malixDeductKitchenItems=items=>{const st=load(),result=resultEnvelope();let unmatched=0;for(const entry of items||[]){const food=entry?.food,quantity=entry?.quantity;if(!food){unmatched++;pushResult(result,'','skipped_unstructured');continue}const candidates=st.stock.filter(x=>matches(x.item,food));if(!candidates.length){unmatched++;pushResult(result,food,'no_match',{requestedAmount:String(quantity||'')});continue}if(candidates.length!==1){unmatched++;pushResult(result,food,'multiple_matches',{requestedAmount:String(quantity||'')});continue}const item=candidates[0],currentAmount=String(item.amount||''),analysis=analyzeDeduction(item.amount,quantity);if(analysis.status==='invalid_amount'||analysis.status==='incompatible_unit'){unmatched++;pushResult(result,item.item,analysis.status,{stockId:item.id,requestedAmount:String(quantity||''),currentAmount});continue}if(analysis.status==='insufficient_stock'){finalizeEmptyStock(st,item,'Tog slut när du lagade mat');pushResult(result,item.item,'emptied',{stockId:item.id,requestedAmount:String(quantity||''),currentAmount,legacyOverdraw:true});continue}if(analysis.status==='emptied'){finalizeEmptyStock(st,item,'Tog slut när du lagade mat');pushResult(result,item.item,'emptied',{stockId:item.id,requestedAmount:String(quantity||''),currentAmount});continue}item.amount=analysis.amount;pushResult(result,item.item,'updated',{stockId:item.id,requestedAmount:String(quantity||''),currentAmount})}if(result.updated){save(st);renderData()}return {changed:result.updated,unmatched,emptied:result.emptied,updated:result.updated,results:result.results}};
  window.malixDeductStructuredMealItems=items=>{const st=load(),preferenceVariants={musli:['glutenfri müsli'],havregryn:['glutenfria havregryn'],filmjolk:['laktosfri filmjölk'],yoghurt:['laktosfri yoghurt'],kvarg:['laktosfri kvarg'],gradfil:['laktosfri gräddfil'],gradde:['laktosfri grädde'],mjolk:['laktosfri mjölk'],farskost:['laktosfri färskost'],'riven ost':['laktosfri riven ost']},result=resultEnvelope();let skipped=0;for(const entry of items||[]){if(entry?.kind!=='structured'||entry?.source!=='food-bank'||!String(entry?.originalFood||'').trim()||entry?.amount==null||!String(entry?.unit||'').trim()){skipped++;pushResult(result,entry?.originalFood||entry?.displayFood||entry?.text||'','skipped_unstructured');continue}const usedText=`${entry.amount} ${entry.unit}`,used=parseAmount(usedText);if(!used||used.base<=0){skipped++;pushResult(result,entry.originalFood,'invalid_amount',{requestedAmount:usedText});continue}const originalName=norm(entry.originalFood),allowedNames=new Set([entry.originalFood,entry.displayFood,...(preferenceVariants[originalName]||[])].map(norm).filter(Boolean)),candidates=st.stock.filter(stockItem=>allowedNames.has(norm(stockItem.item)));if(!candidates.length){skipped++;pushResult(result,entry.originalFood,'no_match',{requestedAmount:usedText});continue}if(candidates.length!==1){skipped++;pushResult(result,entry.originalFood,'multiple_matches',{requestedAmount:usedText});continue}const stockItem=candidates[0],currentAmount=String(stockItem.amount||''),analysis=analyzeDeduction(stockItem.amount,usedText);if(analysis.status==='invalid_amount'||analysis.status==='incompatible_unit'||analysis.status==='insufficient_stock'){skipped++;pushResult(result,stockItem.item,analysis.status,{stockId:stockItem.id,requestedAmount:usedText,currentAmount});continue}if(analysis.status==='emptied'){finalizeEmptyStock(st,stockItem,'Tog slut efter måltid');pushResult(result,stockItem.item,'emptied',{stockId:stockItem.id,requestedAmount:usedText,currentAmount});continue}stockItem.amount=analysis.amount;pushResult(result,stockItem.item,'updated',{stockId:stockItem.id,requestedAmount:usedText,currentAmount})}if(result.updated){save(st);renderData()}return {changed:result.updated,skipped,emptied:result.emptied,updated:result.updated,results:result.results}};
  window.malixAddRecipeMissingToPlusShopping=()=>0;
  renderView();
  document.addEventListener('malix-account-data-ready',renderData);document.addEventListener('malix-cloud-updated',renderData);
})();