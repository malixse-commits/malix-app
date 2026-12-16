(()=>{
const K='malix-my-time-v1',LK='malix-time-day-locks-v1';
const tx=window.malixActiveStorage,store=tx||window.malixFoodStorage,owner=()=>tx?tx.owner():localStorage.getItem('malixLocalOwnerV1');
const raw=k=>tx?tx.get(k):localStorage.getItem(k);
const identity=()=>tx?tx.sessionIdentity():owner();
const sameSession=v=>!tx||v?.time?.version?.owner+':'+v?.time?.version?.session===identity();
const ready=(strict=false)=>tx?tx.ready():window.malixAccountDataReady?.(strict)===true;
const D=(d=new Date())=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const dateOK=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&D(new Date(d+'T12:00'))===d;
const timeOK=t=>typeof t==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
const M=t=>{const [h,m]=String(t).split(':').map(Number);return h*60+m};
const C=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const E=x=>String(x??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const colors=['red','yellow','green','blue'];
const idOK=x=>(typeof x==='string'&&x.length>0)||(typeof x==='number'&&Number.isFinite(x));
const same=(a,b)=>idOK(a)&&idOK(b)&&String(a)===String(b);
const eventRows=rows=>rows.filter(x=>x.type==='event');
const rowById=(rows,id)=>{const a=eventRows(rows).filter(x=>same(x.id,id));if(a.length!==1)throw Error('Fyrkanten kunde inte identifieras säkert. Inga uppgifter ändrades.');return a[0]};
const icon=c=>c==='red'?'🟥':c==='yellow'?'🟨':c==='green'?'🟩':c==='blue'?'🟦':'⚪';
const stale='Uppgifterna har ändrats eller kontot är inte redo. Din text finns kvar.';
const read=()=>{if(!ready()||!owner()||!store)throw Error('Dina uppgifter visas när kontot har verifierats.');const rows=store.read(K),locks=store.read(LK);return {rows,locks,time:store.token(rows),lock:store.token(locks),owner:owner()}};
function current(v){if(!v||v.owner!==owner()||!ready(true))throw Error(stale);store.requireCurrent(v.time);store.requireCurrent(v.lock)}
function writable(v,d){current(v);if(!dateOK(d))throw Error('Datumet kunde inte läsas säkert.');if(v.locks[d])throw Error('Dagen är låst. Inga uppgifter ändrades.')}
function init(){
 const home=document.querySelector('#home'),main=document.querySelector('main');
 if(!home||!main)return;if(document.querySelector('#myTime'))return;
 let selected=D(),col='',edit=null,dirty=false,formVersion=null,viewVersion=null,viewOwner=null,viewIdentity=null,followState=null,pending=false;
 const drafts=new Map(),s=document.createElement('section');s.id='myTime';s.className='view';
 s.innerHTML="<button class=\"back\" type=\"button\" data-back>← Min dag</button><p class=\"eyebrow\">Planera dagen</p><h2>🗓️ Kalender & min tid</h2><p class=\"subtitle\">Dela upp dagen i fyrkanter efter vad tiden är till för. Färgerna hjälper dig att se aktivitet, förberedelse, utrymme utan krav och beredskap.</p><section class=\"panel calm\"><h3 id=\"dayHead\"></h3><p class=\"note\">Du kan gå tillbaka till en tidigare dag så länge du inte har låst den.</p><label>Visa dag<input id=\"pickDay\" type=\"date\"></label><div id=\"dayList\"></div></section><section class=\"panel calm\" id=\"addPanel\" style=\"margin-top:16px\"><h3 id=\"formHead\">Lägg till en fyrkant</h3><label>Vad ska du göra?<input id=\"title\"></label><div style=\"display:grid;grid-template-columns:1fr 1fr;gap:10px\"><label>Börjar<input id=\"start\" type=\"time\"></label><label>Slutar<input id=\"end\" type=\"time\"></label></div><p><strong>Vilken sorts tid är det?</strong></p><div class=\"chips\"><button type=\"button\" data-col=\"red\">🟥 Röd tid</button><button type=\"button\" data-col=\"yellow\">🟨 Gul tid</button><button type=\"button\" data-col=\"green\">🟩 Grön tid</button><button type=\"button\" data-col=\"blue\">🟦 Jour/beredskap</button></div><p class=\"note\">🟥 det du gör eller genomför · 🟨 förberedelse, övergång eller något som gör nästa steg lättare · 🟩 utrymme utan krav · 🟦 jour/beredskap som kan ligga parallellt med annan tid. Fyrkanterna beskriver hur du ordnar din tid – inte hur du känner dig.</p><button type=\"button\" class=\"primary\" id=\"save\">Spara</button> <button type=\"button\" class=\"secondary\" id=\"cancel\" style=\"display:none\">Avbryt</button><p id=\"status\" class=\"status\"></p></section><section id=\"follow\" class=\"panel calm\" style=\"display:none;margin-top:16px\"></section><section class=\"panel calm\" style=\"margin-top:16px\"><h3>🌙 Avsluta dagen</h3><p class=\"note\">Lås först när du känner dig klar. En olåst dag kan du gå tillbaka till senare och fylla på.</p><button type=\"button\" class=\"primary\" id=\"lock\">🔒 Avsluta och lås den här dagen</button><p id=\"lockStatus\" class=\"status\"></p></section><details class=\"panel calm\" style=\"margin-top:16px\"><summary><strong>📅 Min vecka →</strong></summary><div style=\"margin-top:12px\"><p class=\"note\">En snabb överblick över hur tiden är planerad. Reflektioner och sammanfattningar finns under Reflektion & återblick.</p><div id=\"week\"></div></div></details><details class=\"panel calm\" style=\"margin-top:16px\"><summary><strong>📖 Tidigare låsta dagar →</strong></summary><div style=\"margin-top:12px\"><div id=\"history\"></div></div></details><section class=\"panel calm\" style=\"margin-top:16px\"><h3>🟥🟨🟩🟦 Fyrkanterna i Min tid</h3><p>🟥 det jag gör · 🟨 det som förbereder eller underlättar · 🟩 utrymme utan krav · 🟦 jour och beredskap.</p><p><a class=\"primary\" href=\"https://malix.se/samtal-online/verktyg-for-vardagen/\" target=\"_blank\" rel=\"noopener\">Läs mer →</a></p></section>";
 main.appendChild(s);
 const q=x=>s.querySelector(x),all=x=>s.querySelectorAll(x);
 const values=()=>({title:q('#title').value,start:q('#start').value,end:q('#end').value,col,edit,formVersion,dirty});
 // In transactional mode only a completed IDB commit permits a save receipt.
 async function commitTime(k,v,source,d){
   if(pending)throw Error(stale);pending=true;s.inert=true;
   try{return await tx.writeDay(k,v,k===K?source.time:source.lock,[source.time,source.lock],d,'time')}
   finally{pending=false;s.inert=false}
 }
 async function recoverOrigin(){if(!tx)return;try{await tx.refresh()}catch{}render()}
 const msg=(e,target='#status')=>{q(target).textContent=e?.message||String(e||'Uppgifterna kunde inte sparas.')};
 const hideFollow=()=>{followState=null;const f=q('#follow');f.style.display='none';f.replaceChildren()};
 function clearForm(){edit=null;col='';dirty=false;formVersion=null;q('#title').value='';q('#start').value='';q('#end').value='';q('#formHead').textContent='Lägg till en fyrkant';q('#save').textContent='Spara';q('#cancel').style.display='none';q('#status').textContent='';all('[data-col]').forEach(x=>x.classList.remove('selected'))}
 function mark(){dirty=true;q('#cancel').style.display='inline-block'}
 function restore(v){if(!v)return;edit=v.edit;col=v.col;dirty=v.dirty;formVersion=v.formVersion;q('#title').value=v.title;q('#start').value=v.start;q('#end').value=v.end;q('#formHead').textContent=edit?'Ändra fyrkanten':'Lägg till en fyrkant';q('#save').textContent=edit?'Spara ändring':'Spara';q('#cancel').style.display='inline-block';all('[data-col]').forEach(x=>x.classList.toggle('selected',x.dataset.col===col))}
 function checkOwner(){const now=owner(),id=identity();if(id!==viewIdentity||now!==viewOwner||!now){drafts.clear();hideFollow();clearForm();viewVersion=null;viewOwner=now;viewIdentity=id;selected=D();q('#pickDay').value=selected}}
 function refreshOrigin(){
   const old=formVersion,d=selected,o=viewOwner;
   q('#status').textContent='Uppgifterna har ändrats. Din text finns kvar. ';
   const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent='Kontrollera aktuella uppgifter';
   b.onclick=()=>{try{if(!b.isConnected||formVersion!==old||owner()!==o||selected!==d)throw Error(stale);const v=read();writable(v,d);if(edit&&JSON.stringify(rowById(v.rows,edit.id))!==edit.original)throw Error('Fyrkanten har ändrats. Din text finns kvar; kontrollera den innan du öppnar fyrkanten på nytt.');formVersion=v;render();q('#status').textContent='Aktuella uppgifter kontrollerade. Du kan välja att spara igen.'}catch(e){msg(e)}};
   q('#status').append(b)
 }
 function render(){
  if(pending){if(tx&&identity()!==viewIdentity){checkOwner();q('#dayList').textContent='Dina uppgifter visas när kontot har verifierats.';q('#week').textContent='';q('#history').textContent='';q('#addPanel').style.display='none'}return;}
  checkOwner();let v;
   q('#dayHead').textContent=(selected===D()?'Idag · ':'')+new Date(selected+'T12:00').toLocaleDateString('sv-SE',{weekday:'long',day:'numeric',month:'long'});
   try{v=read()}catch(e){viewVersion=null;q('#dayList').textContent=e.message;q('#week').textContent='';q('#history').textContent='';q('#lock').disabled=true;q('#addPanel').style.display=ready()&&viewOwner?'block':'none';if(!ready())q('#follow').style.display='none';bindSave();return}
   viewVersion=v;const locked=!!v.locks[selected],a=eventRows(v.rows).filter(x=>x.date===selected).sort((x,y)=>String(x.start??'').localeCompare(String(y.start??'')));
   if(!dirty&&!edit)formVersion=v;
   q('#dayList').innerHTML=a.length?a.map(x=>'<article class="recipe-card"><p class="eyebrow">'+icon(x.color)+' '+E(x.start)+'–'+E(x.end)+'</p><strong>'+E(x.title)+'</strong>'+(!locked&&idOK(x.id)&&eventRows(v.rows).filter(z=>same(z.id,x.id)).length===1?'<p><button type="button" class="secondary" data-ed="'+E(x.id)+'">Ändra</button> <button type="button" class="secondary" data-del="'+E(x.id)+'">Ta bort</button></p>':'')+'</article>').join(''):'<p class="note">Inga fyrkanter inlagda den här dagen.</p>';
   for(const b of q('#dayList').querySelectorAll('[data-ed],[data-del]')){
     const d=selected,del=Object.hasOwn(b.dataset,'del'),id=del?b.dataset.del:b.dataset.ed;
     b.onclick=async()=>{try{
        if(pending||!b.isConnected||viewVersion!==v||selected!==d)throw Error(stale);writable(v,d);const row=rowById(v.rows,id);if(row.date!==d)throw Error(stale);
       if(del){const rows=v.rows.filter(x=>x!==row);writable(v,d);if(tx)await commitTime(K,rows,v,d);else store.write(K,rows,v.time);if(owner()!==v.owner||!sameSession(v)||selected!==d){render();return}if(edit&&same(edit.id,id))clearForm();hideFollow();render();notify();return}
       if(dirty){msg('Du har osparade uppgifter. Spara eller välj Avbryt innan du öppnar en annan fyrkant.');return}
       edit={id:row.id,original:JSON.stringify(row)};formVersion=v;q('#title').value=String(row.title??'');q('#start').value=String(row.start??'');q('#end').value=String(row.end??'');col=String(row.color??'');mark();all('[data-col]').forEach(z=>z.classList.toggle('selected',z.dataset.col===col));q('#formHead').textContent='Ändra fyrkanten';q('#save').textContent='Spara ändring';q('#status').textContent='Fyrkanten är öppnad för ändring.';q('#addPanel').scrollIntoView({behavior:'smooth',block:'start'})
     }catch(e){if(tx)await recoverOrigin();if(owner()===v.owner&&selected===d)msg(e,locked?'#lockStatus':'#status')}}}
   q('#addPanel').style.display=locked?'none':'block';const oldLock=q('#lock'),lock=oldLock.cloneNode(true);oldLock.replaceWith(lock);
   lock.disabled=locked;lock.textContent=locked?'🔒 Dagen är låst':'🔒 Avsluta och lås den här dagen';q('#lockStatus').textContent=locked?'Den här dagen är avslutad.':'';
   const d=selected;lock.onclick=async()=>{try{if(pending||!lock.isConnected||viewVersion!==v||selected!==d)throw Error(stale);writable(v,d);const locks={...v.locks,[d]:{lockedAt:new Date().toISOString()}};writable(v,d);if(tx)await commitTime(LK,locks,v,d);else store.write(LK,locks,v.lock);if(owner()!==v.owner||!sameSession(v)||selected!==d){render();return}hideFollow();render();document.dispatchEvent(new CustomEvent('malix-day-lock-changed',{detail:{date:d,locked:true}}))}catch(e){if(tx)await recoverOrigin();if(owner()===v.owner&&selected===d)msg(e,'#lockStatus')}};
   if(locked)q('#follow').style.display='none';
   else if(followState&&followState.date===selected&&followState.owner===viewOwner)q('#follow').style.display='block';
   renderWeek(v);renderHistory(v);bindSave();
   if(dirty&&formVersion&&(formVersion.time.raw!==v.time.raw||formVersion.lock.raw!==v.lock.raw||(tx&&!tx.current(formVersion.time)))&&!locked)refreshOrigin()
 }
 function choose(d){if(pending)return;if(!dateOK(d))d=D();if(dirty&&selected!==d)drafts.set(selected,values());if(selected!==d){clearForm();hideFollow();selected=d;restore(drafts.get(d));drafts.delete(d)}q('#pickDay').value=selected;render()}
 function renderWeek(v){
   const base=new Date(selected+'T12:00'),m=new Date(base);m.setDate(base.getDate()-(base.getDay()+6)%7);let out='';
   for(let i=0;i<7;i++){const d=new Date(m);d.setDate(m.getDate()+i);const ds=D(d),a=eventRows(v.rows).filter(x=>x.date===ds),c={red:0,yellow:0,green:0,blue:0};a.forEach(x=>{if(colors.includes(x.color))c[x.color]++});out+='<button type="button" class="secondary" data-day="'+ds+'" style="margin:4px"><strong>'+E(d.toLocaleDateString('sv-SE',{weekday:'short',day:'numeric'}))+'</strong> · 🟥'+c.red+' 🟨'+c.yellow+' 🟩'+c.green+' 🟦'+c.blue+(v.locks[ds]?' 🔒':'')+'</button>'}
   q('#week').innerHTML=out;all('[data-day]').forEach(b=>b.onclick=()=>{if(b.isConnected&&viewVersion===v&&owner()===v.owner){choose(b.dataset.day);scrollTo(0,s.offsetTop)}})
 }
 function renderHistory(v){const ds=Object.keys(v.locks).filter(d=>dateOK(d)&&v.locks[d]).sort().reverse();q('#history').innerHTML=ds.length?ds.map(d=>'<button type="button" class="secondary" data-hist="'+d+'" style="margin:4px">'+E(new Date(d+'T12:00').toLocaleDateString('sv-SE',{day:'numeric',month:'short'}))+' 🔒</button>').join(''):'<p class="note">Inga låsta dagar ännu.</p>';all('[data-hist]').forEach(b=>b.onclick=()=>{if(b.isConnected&&viewVersion===v&&owner()===v.owner){choose(b.dataset.hist);scrollTo(0,s.offsetTop)}})}
 function notify(){document.dispatchEvent(new CustomEvent('malix-day-changed'))}
 function follow(row){
   const f=q('#follow'),ctx={date:row.date,id:row.id,original:JSON.stringify(row),owner:viewOwner,version:viewVersion};followState=ctx;f.style.display='block';f.innerHTML="<h3>🟥 Planera runt det du ska göra</h3><p class=\"note\">Den röda fyrkanten är själva aktiviteten. Här kan du lägga till sådant som gör den lättare före eller efter.</p><p><strong>Behöver du förberedelsetid före?</strong></p><div class=\"chips\"><button type=\"button\" data-b=\"15\">🟨 15 minuter</button><button type=\"button\" data-b=\"30\">🟨 30 minuter</button><button type=\"button\" data-b=\"45\">🟨 45 minuter</button><button type=\"button\" data-b=\"60\">🟨 1 timme</button><button type=\"button\" data-b=\"0\">Ingen förberedelsetid</button></div><p style=\"margin-top:18px\"><strong>Vad skulle hjälpa efteråt?</strong></p><div class=\"chips\"><button type=\"button\" data-a=\"green:15\">🟩 15 min grön tid</button><button type=\"button\" data-a=\"green:30\">🟩 30 min grön tid</button><button type=\"button\" data-a=\"green:60\">🟩 1 timme grön tid</button><button type=\"button\" data-a=\"yellow:15\">🟨 15 min för att landa</button><button type=\"button\" data-a=\"yellow:30\">🟨 30 min för att landa</button><button type=\"button\" data-a=\"none:0\">Inget extra</button></div><p class=\"note\">Gul tid kan vara praktisk förberedelse, rörelse eller en övergång som underlättar. Grön tid är utrymme utan krav och kan till exempel vara vila, återhämtning eller något annat du vill ge plats åt.</p><p id=\"fs\" class=\"status\"></p>";
   async function add(b,side){
     try{
       if(pending||!b.isConnected||ctx!==followState||ctx.date!==selected||ctx.owner!==owner())throw Error(stale);writable(ctx.version,ctx.date);const parent=rowById(ctx.version.rows,ctx.id);if(JSON.stringify(parent)!==ctx.original)throw Error(stale);
       const choice=side==='before'?['yellow',Number(b.dataset.b)]:String(b.dataset.a).split(':');const color=choice[0],n=Number(choice[1]);if(n===0){f.querySelector('#fs').textContent=side==='before'?'Ingen förberedelsetid vald.':'Inget extra efter den röda tiden valt.';return}
       if(!['yellow','green'].includes(color)||![15,30,45,60].includes(n)||!timeOK(parent.start)||!timeOK(parent.end))throw Error('Tiden kunde inte läsas säkert.');
       const a=side==='before'?Math.max(0,M(parent.start)-n):M(parent.end),z=side==='before'?M(parent.start):M(parent.end)+n;
       if(a>=z||a<0||z>=1440)throw Error('Tiden ryms inte på den här dagen. Inget har sparats.');
       const id='follow-'+encodeURIComponent(String(parent.id))+'-'+side;
       if(ctx.version.rows.some(x=>same(x.id,id)||(same(x.followFor,parent.id)&&x.followSide===side)))throw Error('Den här följdtiden är redan tillagd.');
       const title=(side==='before'?'Förbereda inför ':color==='green'?'Grön tid efter ':'Landa efter ')+parent.title;
       const rows=[...ctx.version.rows,{id,type:'event',title,date:ctx.date,start:C(a),end:C(z),color,followFor:String(parent.id),followSide:side}];writable(ctx.version,ctx.date);if(tx)await commitTime(K,rows,ctx.version,ctx.date);else store.write(K,rows,ctx.version.time);if(owner()!==ctx.owner||!sameSession(ctx.version)||selected!==ctx.date){render();return}render();ctx.version=viewVersion;f.querySelector('#fs').textContent=side==='before'?'Förberedelsetiden är tillagd.':'Tiden efteråt är tillagd.';notify()
     }catch(e){if(tx)await recoverOrigin();if(f.contains(b))f.querySelector('#fs').textContent=e.message}
   }
   f.querySelectorAll('[data-b]').forEach(b=>b.onclick=()=>add(b,'before'));f.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>add(b,'after'));f.scrollIntoView({behavior:'smooth',block:'start'})
 }
 q('#pickDay').value=selected;q('#pickDay').onchange=()=>choose(q('#pickDay').value);
 all('[data-col]').forEach(b=>b.onclick=()=>{col=b.dataset.col;mark();all('[data-col]').forEach(x=>x.classList.toggle('selected',x===b))});
 for(const id of ['#title','#start','#end'])q(id).addEventListener('input',mark);
 function bindSave(){
   const prior=q('#save'),button=prior.cloneNode(true);prior.replaceWith(button);
   button.onclick=async()=>{
      try{
        if(pending||!button.isConnected)throw Error(stale);
       const title=q('#title').value,a=q('#start').value,b=q('#end').value;if(!title.trim()||!timeOK(a)||!timeOK(b)||!colors.includes(col))throw Error('Fyll i aktivitet, start, slut och färg.');if(b<=a)throw Error('Sluttiden måste vara efter start.');
       const v=formVersion,d=selected;writable(v,d);const old=edit?rowById(v.rows,edit.id):null;if(old&&(old.date!==d||JSON.stringify(old)!==edit.original))throw Error(stale);
       const overlap=eventRows(v.rows).some(x=>x!==old&&x.date===d&&timeOK(x.start)&&timeOK(x.end)&&M(a)<M(x.end)&&M(b)>M(x.start));
       const id=old?.id??(globalThis.crypto?.randomUUID?.()||Date.now()+Math.random());if(!old&&v.rows.some(x=>same(x.id,id)))throw Error('Fyrkanten kunde inte få en säker identitet.');
       const item={...(old||{}),id,type:'event',title,date:d,start:a,end:b,color:col},rows=old?v.rows.map(x=>x===old?item:x):[...v.rows,item];
       writable(v,d);if(tx)await commitTime(K,rows,v,d);else store.write(K,rows,v.time);
        if(owner()!==v.owner||!sameSession(v)||selected!==d){render();return}
        if(tx&&(q('#title').value!==title||q('#start').value!==a||q('#end').value!==b||col!==item.color)){render();msg('Registreringen sparades. Din nya text finns kvar.');return}
        clearForm();hideFollow();render();q('#status').textContent=old?'Ändringen är sparad.':overlap?'Sparat. Fyrkanten överlappar en annan tid.':'Sparat.';if(item.color==='red')follow(item);notify()
     }catch(e){if(tx)await recoverOrigin();else if(!button.isConnected)return;if(formVersion&&owner()===formVersion.owner&&ready()&&(formVersion.time.raw!==raw(K)||formVersion.lock.raw!==raw(LK)||(tx&&!tx.current(formVersion.time)))){refreshOrigin()}else if(ready())msg(e)}
   }
 }
 q('#cancel').onclick=()=>{if(pending)return;clearForm();render()};
 q('[data-back]').onclick=()=>{s.classList.remove('active-view');document.querySelector('#dayHub')?.classList.add('active-view');scrollTo(0,0)};
 for(const name of ['malix-cloud-updated','malix-account-data-ready','malix-day-lock-changed','malix-transactional-updated'])document.addEventListener(name,render);
 window.addEventListener('storage',e=>{if(tx)return;if(!e.key||[K,LK,'malixLocalOwnerV1'].includes(e.key))render()});
 render()
}
setTimeout(init,350)
})();
