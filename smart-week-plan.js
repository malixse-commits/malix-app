(() => {
  'use strict';
  const KEY='malix-week-plan-v1',KITCHEN='malix-smart-kitchen-v1',transactional=window.malixActiveStorage,store=transactional||window.malixFoodStorage;
  const meals=['Frukost','Lunch','Middag','Mellanmål','Kvällsmål'];
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const dateValid=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&dateKey(new Date(s+'T12:00:00'))===s;
  function monday(d){const n=new Date(d);n.setHours(12,0,0,0);n.setDate(n.getDate()-(n.getDay()+6)%7);return n}
  const plus=()=>transactional?ready()&&transactional.foodPlan()==='plus':window.malixEntitlement?.status==='plus'&&window.malixEntitlement.isPlus===true;
  const ready=()=>window.malixAccountDataReady?.(true)===true;
  const identity=()=>transactional?transactional.sessionIdentity():localStorage.getItem('malixLocalOwnerV1');
  let start=monday(new Date()),view,panel,editor,grid,status,preview,renderToken=null,editorOwner=null,visibleOwner=null,pending=false;
  const read=()=>{const rows=store.read(KEY),ids=new Set();for(const r of rows){if(typeof r.id!=='string'||!r.id||ids.has(r.id)||!dateValid(r.date)||!meals.includes(r.meal)||!['recipe','leftover','text'].includes(r.kind)||typeof r.name!=='string'||!r.name.trim()||(r.kind==='recipe'&&(typeof r.recipeId!=='string'||!r.recipeId)))throw Error('Planeringen innehåller oklara uppgifter. Inget har ändrats.');ids.add(r.id)}return rows};
  const recipes=()=>window.malixInspirationRecipes?.()||[...(window.recipes||[]),...(window.MalixUserRecipes?.list?.()||[])];
  const resolve=id=>window.MalixRecipeCookedActions?.resolveRecipe(id);
  function save(rows,token,op){const notify=()=>document.dispatchEvent(new CustomEvent('malix-week-plan-changed'));if(!transactional){store.write(KEY,rows,token);notify();return}const started=identity();return transactional.mutateWeekPlan(op,token).then(()=>{if(started===identity()&&ready())notify()})}
  function weekDates(){return Array.from({length:7},(_,i)=>{const d=new Date(start);d.setDate(d.getDate()+i);return dateKey(d)})}
  function setStatus(s){status.textContent=s}
  function render(){
    if(!grid)return;preview.replaceChildren();renderToken=null;
    if(!ready()){grid.textContent='Planeringen visas när kontot är redo.';editor.replaceChildren();return}
    try{
      const rows=read();renderToken=store.token(rows);const dates=weekDates();
      panel.querySelector('[data-week-range]').textContent=dates[0]+' – '+dates[6];
      grid.innerHTML=dates.map(date=>{
        const day=new Date(date+'T12:00:00').toLocaleDateString('sv-SE',{weekday:'long',day:'numeric',month:'short'});
        const entries=rows.filter(x=>x.date===date);
        return '<article class="recipe-card"><h3>'+esc(day)+'</h3>'+(entries.length?entries.map(x=>'<div class="panel"><p>'+esc(x.meal)+' · '+esc(x.name)+(x.kind==='recipe'&&x.servings!=null?' · '+esc(x.servings)+' portioner':'')+'</p>'+(x.kind==='recipe'?'<button type="button" class="secondary" data-week-open="'+esc(x.id)+'" aria-label="Se recept: '+esc(x.name)+'">Se recept</button>':'')+'<button type="button" class="secondary" data-week-edit="'+esc(x.id)+'" aria-label="Ändra eller flytta '+esc(x.name)+'">Ändra / flytta</button><button type="button" class="secondary" data-week-delete="'+esc(x.id)+'" aria-label="Ta bort '+esc(x.name)+'">Ta bort</button></div>').join(''):'<p>Öppet för vad som passar.</p>')+'<button type="button" class="secondary" data-week-add="'+date+'" aria-label="Planera en måltid '+esc(day)+'">Planera en måltid</button></article>'
      }).join('');
      panel.querySelector('[data-week-calculate]').hidden=!plus();
      panel.querySelector('[data-week-plus-note]').hidden=plus();
    }catch(e){grid.textContent=e.message}
  }
  function edit(date,id=null){
    if(!ready())throw Error('Kontot är inte redo.');
    editorOwner=identity();const rows=read(),token=store.token(rows),old=id?rows.find(x=>x.id===id):null;if(id&&!old)throw Error('Måltiden finns inte längre.');
    const all=recipes(),favoriteIds=new Set(window.malixRecipeFavorites().map(x=>String(x.recipeId)));
    const stock=plus()?store.read(KITCHEN).stock:[],rests=stock.filter(x=>x.kind==='leftover'||x.kind==='prepared');
    const options=all.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+(favoriteIds.has(String(r.id))?' · Favorit':'')+'</option>').join('');
    editor.innerHTML='<form data-week-form class="record-form"><h3>'+(old?'Ändra planerad måltid':'Planera om du vill')+'</h3><label>Datum<input name="date" type="date" required></label><label>Måltid<select name="meal">'+meals.map(x=>'<option>'+x+'</option>').join('')+'</select></label><label>Välj sätt<select name="kind"><option value="text">Skriv egen maträtt</option><option value="recipe">Recept / eget recept / favorit</option>'+(plus()?'<option value="leftover">Färdig mat eller rester hemma</option>':'')+'</select></label><label data-week-text>Maträtt<input name="name"></label><label data-week-recipe>Recept<select name="recipeId"><option value="">Välj recept</option>'+options+'</select></label><label data-week-rest>Färdig mat<select name="stockId"><option value="">Välj</option>'+rests.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.item+' · '+x.place+' · '+x.amount)+'</option>').join('')+'</select></label><label data-week-servings>Portioner (valfritt om okänt)<input name="servings" type="number" min="1" step="1"></label><p data-week-availability class="note"></p><button type="submit" class="primary">Spara planering</button><button type="button" class="secondary" data-week-cancel>Avbryt</button></form>';
    const form=editor.querySelector('form'),fields=form.elements;
    fields.date.value=old?.date||date;fields.meal.value=old?.meal||'Middag';fields.kind.value=old?.kind||'text';if(!fields.kind.value)fields.kind.value='text';fields.name.value=old?.name||'';fields.recipeId.value=old?.recipeId||'';fields.stockId.value=old?.stockId||'';fields.servings.value=old?.servings??'';
    const update=()=>{const kind=fields.kind.value;for(const [attr,on] of [['text',kind==='text'],['recipe',kind==='recipe'],['rest',kind==='leftover'],['servings',kind==='recipe']])form.querySelector('[data-week-'+attr+']').hidden=!on;const r=resolve(fields.recipeId.value);form.querySelector('[data-week-availability]').textContent=kind==='recipe'&&r&&plus()?window.malixRecipeAvailabilityText(window.malixAssessRecipeSnapshot(r,store.read(KITCHEN).stock,fields.servings.value?Number(fields.servings.value):r.servings)):''};
    fields.kind.onchange=update;fields.servings.oninput=update;fields.recipeId.onchange=()=>{const r=resolve(fields.recipeId.value);fields.servings.value=Number.isSafeInteger(r?.servings)&&r.servings>0?r.servings:'';update()};update();
    form.querySelector('[data-week-cancel]').onclick=()=>editor.replaceChildren();
    form.onsubmit=async e=>{e.preventDefault();if(pending||!form.isConnected||editorOwner!==identity()||!ready())return;const started=identity();pending=true;if(transactional)form.inert=true;try{
      store.requireCurrent(token);const v=Object.fromEntries(new FormData(form)),kind=v.kind;let name=String(v.name||'').trim(),extra={};
      if(kind==='recipe'){const r=resolve(v.recipeId);if(!r)throw Error('Välj ett tillgängligt recept.');name=r.name;const n=v.servings===''?null:Number(v.servings);if(n!==null&&(!Number.isSafeInteger(n)||n<=0))throw Error('Ange ett giltigt portionsantal.');extra={recipeId:r.id,servings:n}}
      if(kind==='leftover'){if(!plus())throw Error('Mitt kök är inte tillgängligt.');const x=store.read(KITCHEN).stock.find(x=>String(x.id)===v.stockId&&['leftover','prepared'].includes(x.kind));if(!x)throw Error('Den valda maten finns inte längre i förrådet.');name=x.item;extra={stockId:x.id}}
      if(!name||!dateValid(v.date)||!meals.includes(v.meal)||!['recipe','leftover','text'].includes(kind))throw Error('Välj datum, måltid och maträtt.');
      const next={...old,id:old?.id||crypto.randomUUID(),date:v.date,meal:v.meal,kind,name,...extra};if(kind!=='recipe'){delete next.recipeId;delete next.servings}if(kind!=='leftover')delete next.stockId;
      if(old)rows[rows.findIndex(x=>x.id===id)]=next;else rows.push(next);const receipt=save(rows,token,{action:old?'edit':'add',id:next.id,row:next});if(transactional)await receipt;if(started!==identity()||!ready()||!form.isConnected)return;editor.replaceChildren();start=monday(new Date(v.date+'T12:00:00'));render();setStatus('Planeringen är sparad.');
    }catch(e){if(started===identity()&&ready())setStatus(e.message)}finally{pending=false;form.inert=false}};
  }
  function calculate(){
    if(!plus())throw Error('PLUS behövs för inköpsberäkningen.');
    const rows=read(),token=store.token(rows),dates=weekDates(),stock=store.read(KITCHEN),stockToken=store.token(stock);
    const selected=rows.filter(x=>dates.includes(x.date)&&x.kind==='recipe'),plans=[],unresolved=[];
    for(const x of selected){const recipe=resolve(x.recipeId);if(!recipe||!Number.isSafeInteger(x.servings)||x.servings<=0||!Number.isSafeInteger(recipe.servings)||recipe.servings<=0){unresolved.push(x.name);continue}plans.push({recipe,servings:x.servings})}
    const recipeToken=store.capture('malix-user-recipes-v1'),prefToken=store.capture('malix-food-preferences-v1');
    const recipeSignature=JSON.stringify(selected.map(x=>resolve(x.recipeId)||null));
    const result=window.malixAssessPlannedRecipes(plans,stock.stock);
    preview.innerHTML='<h3>Beräknat behov för veckans planerade recept</h3><p>Inga mängder reserveras eller dras från förrådet.</p>'+result.map(x=>'<p>'+esc(x.food+' · '+(x.missingQuantity?'Saknas '+x.missingQuantity:x.status==='enough'?'Finns hemma':'Mängd eller identitet okänd'))+'</p>').join('')+(unresolved.length?'<p>Kan inte beräknas: '+esc(unresolved.join(', '))+'</p>':'')+'<p>Egna maträttsnamn och rester beräknas inte som råvaror.</p>';
    if(result.some(x=>x.missingQuantity)){const b=document.createElement('button');b.type='button';b.className='primary';b.textContent='Lägg beräknat behov på PLUS-listan';b.dataset.weekTransfer='1';b.onclick=async()=>{if(pending||!ready())return;const started=identity();pending=true;b.disabled=true;try{const guard=()=>{if(!b.isConnected||!plus()||JSON.stringify(weekDates())!==JSON.stringify(dates))throw Error('Beräkningen är inte längre aktuell. Beräkna igen.');store.requireCurrent(token);store.requireCurrent(stockToken);store.requireCurrent(recipeToken);store.requireCurrent(prefToken);if(JSON.stringify(selected.map(x=>resolve(x.recipeId)||null))!==recipeSignature)throw Error('Receptet har ändrats. Beräkna igen.');};let n=window.malixAddPlannedMissingToPlusShopping(plans,guard);if(transactional)n=await n;if(started!==identity()||!ready())return;setStatus(n?'Inköpslistan är uppdaterad.':'Inga nya inköpsposter.');calculate()}catch(e){if(started===identity()&&ready())setStatus(e.message)}finally{pending=false;b.disabled=false}};preview.append(b)}
  }
  function init(){
    view=document.querySelector('#weekPlan');if(!view||view.dataset.smartWeek==='1')return;panel=view.querySelector('.panel');if(!panel)return;view.dataset.smartWeek='1';view.querySelector('h2').textContent='Min veckomat';view.querySelector('p').textContent='Planera en måltid, flera dagar eller ingenting alls. Du får ändra dig.';
    panel.innerHTML='<div class="chips"><button type="button" data-week-prev>Föregående vecka</button><button type="button" data-week-today>Denna vecka</button><button type="button" data-week-next>Nästa vecka</button></div><p data-week-range></p><p data-week-status role="status"></p><div data-week-editor></div><div class="recipe-grid" id="smartWeekGrid"></div><button type="button" data-week-calculate>Beräkna inköpsbehov</button><p data-week-plus-note>Inköpsberäkning från förrådet ingår i PLUS.</p><div data-week-preview></div>';
    grid=panel.querySelector('#smartWeekGrid');editor=panel.querySelector('[data-week-editor]');status=panel.querySelector('[data-week-status]');preview=panel.querySelector('[data-week-preview]');
    panel.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b||pending)return;const started=identity();try{
      if(b.hasAttribute('data-week-prev')||b.hasAttribute('data-week-next')||b.hasAttribute('data-week-today')){if(b.hasAttribute('data-week-today'))start=monday(new Date());else start.setDate(start.getDate()+(b.hasAttribute('data-week-next')?7:-7));editor.replaceChildren();render();return}
      if(b.hasAttribute('data-week-calculate')){calculate();return}
      if(b.dataset.weekAdd){edit(b.dataset.weekAdd);return}
      if(b.dataset.weekEdit||b.dataset.weekDelete||b.dataset.weekOpen){store.requireCurrent(renderToken);const rows=read(),x=rows.find(x=>x.id===(b.dataset.weekEdit||b.dataset.weekDelete||b.dataset.weekOpen));if(!x)throw Error('Planeringen har ändrats.');if(b.dataset.weekEdit)edit(x.date,x.id);else if(b.dataset.weekOpen)window.openRecipe?.(x.recipeId);else if(confirm('Ta bort den planerade måltiden?')){store.requireCurrent(renderToken);pending=true;try{const receipt=save(rows.filter(r=>r.id!==x.id),renderToken,{action:'delete',id:x.id});if(transactional)await receipt;if(started===identity()&&ready()){render();setStatus('Planeringen är ändrad.')}}finally{pending=false}} }
    }catch(e){if(started===identity()&&ready())setStatus(e.message)}});
    for(const event of ['malix-account-data-ready','malix-cloud-updated','malix-entitlement-changed','malix-week-plan-changed','malix-smart-kitchen-updated','malix-food-preferences-changed','malix-user-recipes-updated',...(transactional?['malix-transactional-updated']:[])])document.addEventListener(event,()=>{if(!ready()||editorOwner!==identity())editor.replaceChildren();if(transactional&&visibleOwner!==identity()){start=monday(new Date());setStatus('');visibleOwner=identity()}render()});
    render();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();