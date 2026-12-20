(()=>{
const DAY='malix-my-day-v1',TIME='malix-my-time-v1',COMPASS='malix-inner-compass-v1';
const localDate=d=>{const x=d||new Date();return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`};
const safe=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const tx=window.malixActiveStorage;
const get=k=>tx?tx.get(k):localStorage.getItem(k);
const read=(k,f)=>{try{return JSON.parse(get(k)||JSON.stringify(f))}catch{return f}};
const accountReady=(automatic=false)=>tx?tx.ready():window.malixAccountDataReady?.(automatic)===true;
const plain=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
let selected=localDate(),weekAnchor=selected,migrationWarning='';
const owner=()=>tx?tx.owner():localStorage.getItem('malixLocalOwnerV1');
const identity=()=>tx?tx.sessionIdentity():owner();
const sameSession=o=>!tx||o?.version?.owner+':'+o?.version?.session===identity();
const lockKeys=['malix-time-day-locks-v1','malix-food-day-locks-v1'];
const dayDrafts=new Map();let draftOwner=null,saving=false;const migrating=new Set();
function resetDraftOwner(){const o=identity();if(o!==draftOwner||!o){dayDrafts.clear();draftOwner=o}}
function captureOrigin(d){if(!accountReady()||!owner())throw Error('Kontot är inte verifierat.');const keys=[DAY,TIME,...lockKeys,'malix-day-finalized-'+d];return tx?{date:d,...tx.captureMany(keys)}:{date:d,owner:owner(),raw:keys.map(k=>[k,get(k)])}}
function sameOrigin(o,d){return !!o&&o.date===d&&!!o.owner&&o.owner===owner()&&o.raw.every(([k,v])=>tx?tx.current({key:k,raw:v,owner:o.owner,version:o.version}):get(k)===v)}
function requireOrigin(o,d){if(!accountReady(true)||!sameOrigin(o,d))throw Error('Uppgifterna har ändrats eller kontot är inte redo. Din text finns kvar.')}
window.malixDayReflectionOrigin=()=>captureOrigin(localDate());
const fieldIds={good:'dayGood',different:'dayDifferent',need:'dayNeed',keep:'dayKeep',diary:'dayDiary'};
const formValues=()=>Object.fromEntries(Object.entries(fieldIds).map(([k,id])=>[k,document.querySelector('#'+id)?.value??'']));
function retainDraft(d,o){if(o.owner!==owner()||!sameSession(o)||!accountReady())return;resetDraftOwner();dayDrafts.set(d,{owner:o.owner,origin:o,values:formValues()})}

function dayData(d){const all=read(DAY,{});return plain(all)&&plain(all[d])?all[d]:{}}
function timeItems(d){const a=read(TIME,[]);return Array.isArray(a)?a.filter(x=>plain(x)&&x.type==='event'&&x.date===d):[]}
function oldTimeRefs(d){const a=read(TIME,[]);return Array.isArray(a)?a.filter(x=>plain(x)&&x.type==='reflection'&&(x.localDate===d||String(x.date||'').slice(0,10)===d)):[]}
function meals(d){return read('malix-meals',[]).filter(x=>String(x.date||'').slice(0,10)===d||localDate(new Date(x.date))===d)}
function cleaning(d){const s=read('malix-cleaning-square-v2',{}),done=s.done?.[d]||{},r=s.reflections?.[d]||{},daily=Object.fromEntries((s.dailyTasks?.[d]||[]).map(x=>[String(x.id),x.text]));const tasks=Object.keys(done).filter(k=>done[k]).map(k=>k.startsWith('Dagens egna::')?(daily[k.split('::').pop()]||null):(window.malixCleaningData?.describeCompletion?.(s,k)?.task??(k.startsWith('malix-task@')?null:k.split('::').pop()))).filter(Boolean);return{tasks,r}}
function presence(d){const a=read('malix-presence-reflections-v1',[]).filter(x=>localDate(new Date(x.date))===d),b=read('malix-presence-done-v1',[]).filter(x=>(x.localDate||localDate(new Date(x.date)))===d),m=new Map();a.forEach(x=>m.set(x.exercise||x.feel||'En stund av närvaro',x));b.forEach(x=>{const n=x.exercise||x.feel||'En stund av närvaro';if(!m.has(n))m.set(n,x)});return[...m.values()]}
function compass(d){const raw=read(COMPASS,{})[d],a=Array.isArray(raw)?raw:(raw?[raw]:[]),c={green:0,blue:0,red:0};a.forEach(x=>{if(c[x.circle]!==undefined)c[x.circle]++});return{items:a,counts:c}}
function counts(a){const c={red:0,yellow:0,green:0,blue:0};a.forEach(x=>c[x.color]!==undefined&&c[x.color]++);return c}
function squares(c){return `🟥 ${c.red} · 🟨 ${c.yellow} · 🟩 ${c.green} · 🟦 ${c.blue}`}
function locked(d){try{const raw=get('malix-time-day-locks-v1'),a=raw===null?{}:JSON.parse(raw);if(!a||typeof a!=='object'||Array.isArray(a))return true;if(a[d])return true;if(tx){const f=JSON.parse(get('malix-food-day-locks-v1')||'{}');if(!plain(f))return true;return f[d]?.locked===false?false:get('malix-day-finalized-'+d)==='true'||!!f[d]}return typeof window.malixFoodDayLocked==='function'?window.malixFoodDayLocked(d):true}catch{return true}}
// Matreflektioner utan kontoägarskap migreras inte. TIME har redan samma kontoskydd som DAY.
function dayMapForWrite(){const raw=get(DAY),all=raw===null?{}:JSON.parse(raw);if(!plain(all)||Object.values(all).some(v=>!plain(v)))throw new Error('Dagsreflektionerna kunde inte läsas säkert. Inga uppgifter ändrades.');return{raw,all,owner:owner()}}
function writeDayMap(raw,all,automatic=false,expectedOwner,d,origin){if(!expectedOwner||expectedOwner!==owner()||!accountReady(automatic)||get(DAY)!==raw||locked(d))throw new Error('Uppgifterna ändrades eller kontot är inte verifierat. Försök igen.');const encoded=JSON.stringify(all);if(tx){requireOrigin(origin,d);return tx.commit({version:origin.version,expected:origin.raw,changes:[[DAY,encoded]],date:d,lockPolicy:'day'})}localStorage.setItem(DAY,encoded);if(expectedOwner!==owner()||get(DAY)!==encoded)throw new Error('Reflektionen kunde inte verifieras efter sparning.')}
function migrate(d){
 migrationWarning='';
 if(!accountReady())return{};
 let current={};
 try{
  const origin=captureOrigin(d),{raw,all,owner:expectedOwner}=dayMapForWrite();current=all[d]||{};
  if(Object.hasOwn(current,'diary')||current.migrated||!accountReady(true))return current;
  const tr=oldTimeRefs(d);if(!tr.length)return current;
  const entry={...current,diary:tr[0]?.text||'',saved:current.saved||new Date().toISOString(),migrated:true};
  if(locked(d))return {...current,diary:entry.diary};
  all[d]=entry;requireOrigin(origin,d);
  if(tx){
   if(!migrating.has(d)){migrating.add(d);Promise.resolve().then(()=>writeDayMap(raw,all,true,expectedOwner,d,origin)).then(()=>{if(selected===d&&owner()===expectedOwner&&!dayDrafts.has(d)&&!saving)renderDay();renderWeek()}).catch(()=>{migrationWarning='Äldre tidsreflektion kunde inte föras över just nu. Tidigare uppgifter har inte tagits bort.'}).finally(()=>migrating.delete(d))}
   return {...current,diary:entry.diary};
  }
  writeDayMap(raw,all,true,expectedOwner,d);return entry;
 }catch{migrationWarning='Äldre tidsreflektion kunde inte föras över just nu. Tidigare uppgifter har inte tagits bort.';return current}
}
function saveReflection(d,fields,origin=null){
 if(origin)requireOrigin(origin,d);
 if(!accountReady())throw new Error('Logga in med rätt konto innan du sparar.');
 if(locked(d))throw new Error('Dagen är låst. Lås upp den om du vill ändra reflektionen.');
 const source=origin||captureOrigin(d),{raw,all,owner:expectedOwner}=dayMapForWrite(),previous=all[d]||{};
 // Behåll även äldre kontoägda tidsanteckningar om matformuläret sparas före dagsmigreringen.
 if(!Object.hasOwn(previous,'diary')&&!previous.migrated&&!Object.prototype.hasOwnProperty.call(fields,'diary')){const tr=oldTimeRefs(d);if(tr.length)previous.diary=tr[0]?.text||''}
 all[d]={...previous,...fields,saved:new Date().toISOString()};
 if(origin)requireOrigin(origin,d);if(!sameOrigin(source,d))throw Error('Uppgifterna har ändrats. Inga uppgifter sparades.');const result=writeDayMap(raw,all,false,expectedOwner,d,source);return tx?result.then(()=>all[d]):all[d]
}
window.malixSaveFoodReflection=(values,origin=null)=>{
 // The old synchronous food form is not authorized to write in this slice.
 if(tx)throw Error('Matreflektionens sparväg är ännu inte integrerad. Inga uppgifter ändrades.');
 const d=localDate();const entry=saveReflection(d,{good:String(values.good||'').trim(),different:String(values.different||'').trim(),keep:String(values.keep||'').trim()},origin);
 if(selected===d)renderDay();renderWeek();return entry;
};
function hasReflection(o){return !!(o.good||o.different||o.need||o.keep||o.diary)}
function reflectionHtml(o){return `${o.good?`<p><strong>Bra:</strong> ${safe(o.good)}</p>`:''}${o.different?`<p><strong>Svårt/annorlunda:</strong> ${safe(o.different)}</p>`:''}${o.need?`<p><strong>Behövde:</strong> ${safe(o.need)}</p>`:''}${o.keep?`<p><strong>Tar med mig:</strong> ${safe(o.keep)}</p>`:''}${o.diary?`<p><strong>Anteckning:</strong> ${safe(o.diary)}</p>`:''}`}
function compassCircleLabel(c){return c==='green'?'🟢 Grön – trygghet och ro':c==='blue'?'🔵 Blå – driv och utforskande':c==='red'?'🔴 Röd – hot och skydd':'⚪ Inget system valt'}
function compassEntriesHtml(items){if(!items.length)return '<p class="note">Inga kompassavstämningar sparades den här dagen.</p>';return items.slice().sort((a,b)=>new Date(a.savedAt||0)-new Date(b.savedAt||0)).map(x=>{const t=x.savedAt?new Date(x.savedAt).toLocaleTimeString('sv-SE',{hour:'2-digit',minute:'2-digit'}):'';return `<details class="panel calm compass-entry"><summary><strong>${t?`${safe(t)} · `:''}${compassCircleLabel(x.circle)}</strong>${x.why?`<br><span class="note compass-entry-preview">${safe(x.why)}</span>`:''}</summary><div style="margin-top:12px">${x.why?`<p><strong>Vad händer just nu?</strong><br>${safe(x.why)}</p>`:''}${x.notice?`<p><strong>Vad märker jag?</strong><br>${safe(x.notice)}</p>`:''}${x.need?`<p><strong>Vad behöver jag just nu?</strong><br>${safe(x.need)}</p>`:''}${x.compassion?`<p><strong>Hur kan jag möta mig själv med lite mer förståelse?</strong><br>${safe(x.compassion)}</p>`:''}${x.takeaway?`<p><strong>🌱 Är det något jag vill ta med mig från den här stunden?</strong><br>${safe(x.takeaway)}</p>`:''}</div></details>`}).join('')}
function startOfWeek(key){const b=new Date((key||localDate())+'T12:00'),n=(b.getDay()+6)%7,m=new Date(b);m.setDate(b.getDate()-n);return m}
function datesFrom(anchor){const m=startOfWeek(anchor);return Array.from({length:7},(_,i)=>{const x=new Date(m);x.setDate(m.getDate()+i);return localDate(x)})}
function weekLabel(ds){const a=new Date(ds[0]+'T12:00'),b=new Date(ds[6]+'T12:00');return `${a.toLocaleDateString('sv-SE',{day:'numeric',month:'short'})} – ${b.toLocaleDateString('sv-SE',{day:'numeric',month:'short',year:'numeric'})}`}
function cleaningReflectionContent(r){return window.malixCleaningData?.hasReflectionContent?.(r)||false}
function cleaningTakeawaysHtml(r){const lines=window.malixCleaningData?.takeawayLines?.(r)||[];return lines.length?`<p><strong>Städning – tar med mig:</strong></p><ul>${lines.map(line=>`<li>${safe(line)}</li>`).join('')}</ul>`:''}
function weekDayState(d){const m=meals(d),cl=cleaning(d),pr=presence(d),ti=timeItems(d),o=dayData(d),co=compass(d),c=counts(ti),include=!!(m.length||cl.tasks.length||pr.length||ti.length||hasReflection(o)||co.items.length||cleaningReflectionContent(cl.r));return{m,cl,pr,ti,o,co,c,include}}
function weekDerived(ds){let time={red:0,yellow:0,green:0,blue:0},compassTotals={green:0,blue:0,red:0},reflectionDays=0,needOnRedDays=0,cleaningReflectionDays=0,presenceDays=0,greenDays=0,redDays=0;ds.forEach(d=>{const s=weekDayState(d),tc=s.c,co=s.co.counts,o=s.o,cl=s.cl,pr=s.pr;Object.keys(time).forEach(k=>time[k]+=tc[k]);Object.keys(compassTotals).forEach(k=>compassTotals[k]+=co[k]);if(hasReflection(o))reflectionDays++;if(tc.red>0)redDays++;if(tc.green>0)greenDays++;if(tc.red>0&&o.need)needOnRedDays++;if(cleaningReflectionContent(cl.r))cleaningReflectionDays++;if(pr.length)presenceDays++});const observations=[`Veckan innehöll ${time.red} röda, ${time.yellow} gula, ${time.green} gröna och ${time.blue} blå tidsfyrkanter.`];if(compassTotals.green+compassTotals.blue+compassTotals.red)observations.push(`I Min inre kompass registrerades 🟢 ${compassTotals.green}, 🔵 ${compassTotals.blue} och 🔴 ${compassTotals.red}. Flera system kan ha funnits samtidigt.`);if(reflectionDays)observations.push(`Du skrev en dagsreflektion ${reflectionDays} av 7 dagar.`);if(redDays&&needOnRedDays)observations.push(`På ${needOnRedDays} av ${redDays} dagar med röd tid skrev du också något under ”Vad behöver jag?”. Det kan vara värt att läsa de dagarna tillsammans.`);if(greenDays)observations.push(`Grön tid förekom på ${greenDays} av 7 dagar.`);if(cleaningReflectionDays)observations.push(`Det finns städreflektioner från ${cleaningReflectionDays} dagar – de kan visa vad som hjälpte dig att komma igång eller när det räckte.`);if(presenceDays)observations.push(`Närvaro registrerades på ${presenceDays} dagar.`);return{totals:{time,compass:compassTotals,reflectionDays,redDays,needOnRedDays,greenDays,cleaningReflectionDays,presenceDays},observations}}
function patternNotes(ds){return weekDerived(ds).observations}
function buildWeekSnapshot(anchor){if(!accountReady())throw new Error('Kontot är inte verifierat.');const ds=datesFrom(anchor||weekAnchor||selected),derived=weekDerived(ds),days=ds.map(d=>{const s=weekDayState(d);if(!s.include)return null;return{date:d,mealsCount:s.m.length,cleaningDoneCount:s.cl.tasks.length,presenceCount:s.pr.length,timeCounts:{red:s.c.red,yellow:s.c.yellow,green:s.c.green,blue:s.c.blue},compassCounts:{green:s.co.counts.green,blue:s.co.counts.blue,red:s.co.counts.red}}}).filter(Boolean);return{periodStart:ds[0],snapshotAt:new Date().toISOString(),totals:derived.totals,observations:derived.observations.slice(),days}}
window.malixWeekSnapshotBuilder={buildWeekSnapshot};
function readSavedWeekSnapshot(periodStart){const api=window.malixReflectionSnapshots;return api&&typeof api.getWeek==='function'?api.getWeek(periodStart):undefined}
function snapshotDateLabel(value){const d=new Date(value);return Number.isNaN(d.getTime())?String(value||''):d.toLocaleString('sv-SE')}
function snapshotDayTitle(value){const d=new Date(String(value||'')+'T12:00');return Number.isNaN(d.getTime())?String(value||''):d.toLocaleDateString('sv-SE',{weekday:'long',day:'numeric',month:'short'})}
function renderSavedWeekSnapshot(){const root=document.querySelector('#savedWeekSnapshotBody');if(!root)return;if(!accountReady()){root.innerHTML='';return}const ds=datesFrom(weekAnchor||selected),periodStart=ds[0],snapshot=readSavedWeekSnapshot(periodStart);if(snapshot===undefined){root.innerHTML='<p class="note">Den sparade veckosammanställningen laddas…</p>';return}if(snapshot===null){root.innerHTML='<p class="note">Det finns ingen sparad veckosammanställning för den här veckan.</p>';return}const savedAt=snapshot.snapshotAt?`<p class="note">Fryst resultat för veckan som börjar ${safe(snapshot.periodStart||periodStart)} · Sparad ${safe(snapshotDateLabel(snapshot.snapshotAt))}</p>`:`<p class="note">Fryst resultat för veckan som börjar ${safe(snapshot.periodStart||periodStart)}</p>`,observations=Array.isArray(snapshot.observations)?snapshot.observations:[],observationHtml=observations.length?`<section class="panel" style="margin:12px 0"><h4>🔎 Sparade observationer</h4>${observations.map(x=>`<p>• ${safe(x)}</p>`).join('')}</section>`:'',days=Array.isArray(snapshot.days)?snapshot.days:[],cards=days.map(day=>{const t=day?.timeCounts||{},co=day?.compassCounts||{};return `<article class="recipe-card"><strong>${safe(snapshotDayTitle(day?.date))}</strong><p>🍽️ ${Number(day?.mealsCount)||0} · 🧹 ${Number(day?.cleaningDoneCount)||0} · 🌿 ${Number(day?.presenceCount)||0} · 🟥 ${Number(t.red)||0} · 🟨 ${Number(t.yellow)||0} · 🟩 ${Number(t.green)||0} · 🟦 ${Number(t.blue)||0} · 🧭 🟢${Number(co.green)||0} 🔵${Number(co.blue)||0} 🔴${Number(co.red)||0}</p></article>`}).join('');root.innerHTML=`${savedAt}${observationHtml}${cards?`<div class="recipe-grid">${cards}</div>`:''}`}
function saveWeekSnapshotForPeriod(targetPeriodStart){const periodStart=String(targetPeriodStart??'').trim();if(!periodStart)throw new TypeError('targetPeriodStart krävs.');const api=window.malixReflectionSnapshots;if(!api||typeof api.setWeek!=='function')throw new TypeError('Snapshotlagret är inte tillgängligt.');const snapshot=buildWeekSnapshot(periodStart);if(!snapshot||snapshot.periodStart!==periodStart)throw new TypeError('Veckosnapshotens periodStart matchar inte målperioden.');const saved=api.setWeek(periodStart,snapshot);if(tx)return saved.then(value=>{renderSavedWeekSnapshot();return value});renderSavedWeekSnapshot();return saved}
function init(){const main=document.querySelector('main');if(!main)return setTimeout(init,250);let view=document.querySelector('#reflectionOverview');if(!view){view=document.createElement('section');view.id='reflectionOverview';view.className='view';main.appendChild(view)}view.innerHTML=`<button type="button" class="back" data-calm-open="dayHub">← Min dag</button><p class="eyebrow">Se tillbaka</p><h2>🌙 Reflektion & återblick</h2><p class="subtitle">Här samlas det du redan registrerat. Syftet är att göra det lättare att se dagar, veckor och sådant som kan återkomma.</p><section class="panel calm"><label><strong>Visa dag</strong><input id="reflectionPickDay" type="date"></label></section><section id="reflectionDay" class="panel calm" style="margin-top:16px"></section><details id="reflectionWeek" class="panel calm" style="margin-top:16px"><summary><strong>📅 Veckan samlad →</strong></summary><div style="margin-top:12px"><p class="note">En återblick på det som faktiskt registrerats – inte en bedömning.</p><div class="chips"><button type="button" class="secondary" id="weekPrev">← Föregående vecka</button><button type="button" class="secondary" id="weekCurrent">Den här veckan</button><button type="button" class="secondary" id="weekNext">Nästa vecka →</button></div><p id="weekRange" class="note"></p><div id="weekPatterns"></div><div id="weekSummaryBody"></div></div></details><section id="savedWeekSnapshot" class="panel calm" style="margin-top:16px"><p class="eyebrow">Historik</p><h3>💾 Sparad veckosammanställning</h3><p class="note">Ett sparat och fryst resultat för samma valda vecka.</p><div id="savedWeekSnapshotBody"></div></section>`;document.querySelector('#reflectionPickDay').value=selected;wire();render()}
function renderDay(){const root=document.querySelector('#reflectionDay');if(saving){if(tx&&identity()!==draftOwner){resetDraftOwner();if(root)root.textContent='Dina reflektioner visas när kontot har verifierats.'}return;}if(!root)return;resetDraftOwner();if(!accountReady()){root.innerHTML='<p class="note">Dina reflektioner visas när kontot har verifierats.</p>';return}const d=selected,m=meals(d),cl=cleaning(d),pr=presence(d),ti=timeItems(d),co=compass(d),c=counts(ti),stored=dayDrafts.has(d)?dayData(d):migrate(d),draft=dayDrafts.get(d),own=draft?.values||stored,isLocked=locked(d),title=new Date(d+'T12:00').toLocaleDateString('sv-SE',{weekday:'long',day:'numeric',month:'long',year:'numeric'});const summary=`<div class="recipe-grid"><article class="recipe-card"><strong>🍽️ Mat</strong><p>${m.length} registrerade måltider</p></article><article class="recipe-card"><strong>🧹 Städning</strong><p>${cl.tasks.length} saker markerade som gjorda</p></article><article class="recipe-card"><strong>🌿 Närvaro</strong><p>${pr.length} registrerade stunder</p></article><article class="recipe-card"><strong>🗓️ Min tid</strong><p>${squares(c)}</p></article><article class="recipe-card"><strong>🧭 Min inre kompass</strong><p>🟢 ${co.counts.green} · 🔵 ${co.counts.blue} · 🔴 ${co.counts.red}</p></article></div>`;const compassHistory=`<h3>🧭 Min inre kompass</h3>${compassEntriesHtml(co.items)}`;const reflection=isLocked?`<h3>🌿 Reflektionen jag sparade</h3>${hasReflection(stored)?reflectionHtml(stored):'<p class="note">Ingen dagsreflektion sparades den här dagen.</p>'}`:`<h3>🌿 Min reflektion</h3><p class="note">Frågorna är frivilliga.</p><label>Vad blev bra idag?<textarea id="dayGood" rows="2">${safe(own.good||'')}</textarea></label><label>Vad var svårt eller vill jag göra annorlunda?<textarea id="dayDifferent" rows="2">${safe(own.different||'')}</textarea></label><label>💚 Vad behöver jag just nu?<textarea id="dayNeed" rows="2">${safe(own.need||'')}</textarea></label><label>Vad vill jag ta med mig från dagen?<textarea id="dayKeep" rows="2">${safe(own.keep||'')}</textarea></label><label>✍️ Egen anteckning om dagen<textarea id="dayDiary" rows="3">${safe(own.diary||'')}</textarea></label><button type="button" class="primary" id="saveMyDay">Spara dagens reflektion</button><p id="myDayStatus" class="status"></p>`;root.innerHTML=`<div class="dashboard-heading"><div><p class="eyebrow">Dagen samlad</p><h3>${title}</h3></div><span class="badge">${isLocked?'🔒 Låst':'Öppen'}</span></div>${summary}${cleaningTakeawaysHtml(cl.r)}<hr>${compassHistory}<hr>${reflection}${migrationWarning?`<p class="note" role="status">${safe(migrationWarning)}</p>`:''}`;if(isLocked){if(draft)root.innerHTML+='<p class="note">Din osparade text finns kvar för det här kontot medan dagen är låst.</p>';return}if(tx)for(const [key,id] of Object.entries(fieldIds)){const field=document.querySelector('#'+id);if(field)field.value=String(own[key]??'')}wireDayForm(d,draft?.origin||captureOrigin(d))}
function wireDayForm(d,origin){
 const button=document.querySelector('#saveMyDay'),status=document.querySelector('#myDayStatus');if(!button)return;
 for(const id of Object.values(fieldIds)){const field=document.querySelector('#'+id);field?.addEventListener('input',()=>{if(button.isConnected!==false&&selected===d&&origin.owner===owner())retainDraft(d,origin)})}
 button.addEventListener('click',()=>saveDay(d,origin,button));
 if(!sameOrigin(origin,d)&&dayDrafts.has(d))showStaleDraft(d,origin,status)
}
function showStaleDraft(d,origin,status){
 if(!status||origin.owner!==owner()||selected!==d)return;
 status.textContent='Sparade uppgifter har ändrats. Din text finns kvar. ';
 // A deliberate comparison/rebase, not silent replacement of newer data.
 if(typeof document.createElement!=='function'||typeof status.append!=='function')return;
 const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent='Kontrollera aktuell reflektion';
 b.onclick=()=>{try{
   if(!b.isConnected||selected!==d||origin.owner!==owner()||dayDrafts.get(d)?.origin!==origin||!accountReady(true)||locked(d))throw Error('Kontot eller dagen är inte redo.');
   const {all}=dayMapForWrite(),current=all[d]||{},next=captureOrigin(d),draft=dayDrafts.get(d);
   const detail=document.createElement('div'),heading=document.createElement('p');heading.textContent='Det här är de aktuella sparade svaren. Din osparade text är kvar ovanför.';detail.append(heading);
   const labels={good:'Bra',different:'Svårt/annorlunda',need:'Behövde',keep:'Ta med mig',diary:'Egen anteckning'};
   for(const k of Object.keys(fieldIds)){const p=document.createElement('p');p.textContent=labels[k]+': '+String(current[k]??'');detail.append(p)}
   const confirm=document.createElement('button');confirm.type='button';confirm.className='secondary';confirm.textContent='Använd detta underlag och behåll min osparade text';
   confirm.onclick=()=>{try{if(!confirm.isConnected||selected!==d||dayDrafts.get(d)!==draft||locked(d))throw Error('Dagen har ändrats.');requireOrigin(next,d);dayDrafts.set(d,{...draft,origin:next});renderDay();document.querySelector('#myDayStatus').textContent='Aktuellt underlag valt. Spara bara om du vill.'}catch(e){status.textContent=e.message}};
   detail.append(confirm);status.replaceChildren(detail)
 }catch(e){status.textContent=e.message}};
 status.append(b)
}
async function saveDay(d,origin,button){
 const st=document.querySelector('#myDayStatus');
 if(saving||button.isConnected===false||selected!==d||origin.owner!==owner()||!accountReady())return;
 retainDraft(d,origin);
 if(!tx){
  try{requireOrigin(origin,d);const values=formValues();saveReflection(d,values,origin);dayDrafts.delete(d);renderDay();const next=document.querySelector('#myDayStatus');if(next)next.textContent='Dagens reflektion är sparad ✓';renderWeek()}
 catch(error){if(!sameOrigin(origin,d))showStaleDraft(d,origin,st);else if(st)st.textContent=error?.message||'Reflektionen kunde inte sparas. Försök igen.'}

  return;
 }
 const values=formValues();saving=true;button.disabled=true;
 try{
  requireOrigin(origin,d);await saveReflection(d,values,origin);
  saving=false;
  if(selected!==d||owner()!==origin.owner||!sameSession(origin)){renderDay();return}
  if(JSON.stringify(formValues())!==JSON.stringify(values)){retainDraft(d,origin);renderDay();return}
  dayDrafts.delete(d);renderDay();const next=document.querySelector('#myDayStatus');if(next)next.textContent='Dagens reflektion är sparad ✓';renderWeek()
 }catch(error){
  try{await tx.refresh()}catch{}
  saving=false;renderDay();
  const next=document.querySelector('#myDayStatus');if(selected===d&&owner()===origin.owner&&sameSession(origin)){if(!sameOrigin(origin,d))showStaleDraft(d,origin,next);else if(next)next.textContent=error?.message||'Reflektionen kunde inte sparas. Försök igen.'}
 }finally{saving=false;button.disabled=false}
}
function renderWeek(){const root=document.querySelector('#weekSummaryBody');if(!root)return;if(!accountReady()){root.innerHTML='';const p=document.querySelector('#weekPatterns');if(p)p.innerHTML='';return}const ds=datesFrom(weekAnchor||selected);document.querySelector('#weekRange').textContent=weekLabel(ds);const notes=patternNotes(ds),patterns=document.querySelector('#weekPatterns');patterns.innerHTML=`<section class="panel" style="margin:12px 0"><h4>🔎 Mönster att lägga märke till</h4><p class="note">Det här är observationer från det du registrerat, inte en tolkning av hur du mår.</p>${notes.map(x=>`<p>• ${safe(x)}</p>`).join('')}</section>`;const cards=ds.map(d=>{const s=weekDayState(d),m=s.m,cl=s.cl,pr=s.pr,o=s.o,co=s.co,c=s.c;if(!s.include)return'';return `<article class="recipe-card"><strong>${new Date(d+'T12:00').toLocaleDateString('sv-SE',{weekday:'long',day:'numeric',month:'short'})}${locked(d)?' 🔒':''}</strong><p>🍽️ ${m.length} · 🧹 ${cl.tasks.length} · 🌿 ${pr.length} · ${squares(c)} · 🧭 🟢${co.counts.green} 🔵${co.counts.blue} 🔴${co.counts.red}</p>${reflectionHtml(o)}${cl.r.helped?`<p><strong>Städning – det som hjälpte:</strong> ${safe(cl.r.helped)}</p>`:''}${cl.r.note?`<p><strong>Städning – tar med mig:</strong> ${safe(cl.r.note)}</p>`:''}${cleaningTakeawaysHtml(cl.r)}<button type="button" class="secondary" data-week-day="${d}">Öppna dagen</button></article>`}).join('');root.innerHTML=cards||'<p class="note">När du använder appen kommer veckans återblick att växa fram här.</p>';root.querySelectorAll('[data-week-day]').forEach(b=>b.onclick=()=>{selected=b.dataset.weekDay;document.querySelector('#reflectionPickDay').value=selected;renderDay();window.scrollTo({top:0,behavior:'smooth'})})}
function shiftWeek(n){const d=startOfWeek(weekAnchor||selected);d.setDate(d.getDate()+7*n);weekAnchor=localDate(d);renderWeek();renderSavedWeekSnapshot()}
function render(){renderDay();renderWeek();renderSavedWeekSnapshot()}
function wire(){document.querySelector('#reflectionPickDay').onchange=e=>{selected=e.target.value||localDate();weekAnchor=selected;render()};document.querySelector('#weekPrev').onclick=()=>shiftWeek(-1);document.querySelector('#weekNext').onclick=()=>shiftWeek(1);document.querySelector('#weekCurrent').onclick=()=>{weekAnchor=localDate();renderWeek();renderSavedWeekSnapshot()};document.addEventListener('malix-reflection-overview-open',()=>{selected=document.querySelector('#reflectionPickDay')?.value||selected||localDate();render()});document.addEventListener('malix-cloud-updated',render);document.addEventListener('malix-transactional-updated',render);document.addEventListener('malix-account-data-ready',render);document.addEventListener('malix-day-lock-changed',render);document.addEventListener('malix-compass-updated',render);document.addEventListener('malix-cleaning-changed',render);window.addEventListener('storage',()=>{if(!tx)render()});window.addEventListener('load',renderSavedWeekSnapshot,{once:true})}
init()})();
