(() => {
 const tx=window.malixActiveStorage;
 const identity=()=>tx?.sessionIdentity()||null;
 const KEY='malix-cleaning-square-v2';
 const defaults={
  'Kök':['Plocka undan','Torka bänkar och bord','Rengör diskho','Torka spis','Dammsug golvet','Torka golvet'],
  'Sovrum':['Bädda sängen','Plocka undan','Damma fria ytor','Byt sängkläder vid behov','Dammsug golvet','Torka golvet vid behov'],
  'Badrum / toalett':['Rengör toalett','Rengör handfat','Torka spegel','Rengör dusch eller badkar','Torka fria ytor','Dammsug och torka golvet'],
  'Dusch':['Dammsug golven i dusch, tvättstuga och torkrum','Torka golven i dusch, tvättstuga och torkrum','Torka rent tvättmaskin och torkmaskin','Plocka undan tomma duschflaskor','Torka bänkar'],
  'Vardagsrum':['Plocka undan','Damma fria ytor','Torka bord','Dammsug soffa vid behov','Dammsug golvet','Torka golvet vid behov'],
  'Hall':['Plocka undan skor och ytterkläder','Torka fria ytor','Damma vid behov','Dammsug golvet','Torka golvet'],
  'Övrigt':['Plocka undan','Damma','Dammsug','Torka golvet']
 };
 const baseSchedule={1:'Kök',2:'Sovrum',3:'Badrum / toalett',4:'Vardagsrum',5:'Hall',6:'Vila / valfritt',0:'Vila / valfritt'};
 // Läsfel är inte samma sak som en tom användare. Spara bara ändringar mot den lästa versionen.
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const clone=v=>JSON.parse(JSON.stringify(v));
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const errorText='Städuppgifterna kunde inte läsas eller sparas. Kontrollera dina sparade uppgifter. Oläsbara uppgifter skrivs inte över.';
 const staleText='Städvyn har ändrats. Välj uppgiften igen i den uppdaterade vyn.';
 const invalid=()=>{throw new Error(errorText)};
 // Nya reflektioner lagras i ett eget valfritt fält. Äldre svar lämnas orörda.
 const takeawayChoices=[['structure','Strukturen hjälpte mig.'],['easier','Det var lättare att börja än jag trodde.'],['enough','Lite var tillräckligt.'],['after','Det kändes bra efteråt.'],['pause','Jag behövde ta en paus.'],['not-all','Jag behöver inte göra allt på en gång.'],['other','Något annat.']];
 const legacyReflectionFields=['managed','feeling','helped','notice','note','energy','extra'];
 function validateTakeaways(reflection){
  if(!own(reflection,'takeawaysV1'))return;
  const v=reflection.takeawaysV1;
  if(!obj(v)||!Array.isArray(v.choices)||!v.choices.length||new Set(v.choices).size!==v.choices.length||v.choices.some(id=>!takeawayChoices.some(([choice])=>choice===id)))invalid();
  if(own(v,'otherText')&&(typeof v.otherText!=='string'||!v.choices.includes('other')))invalid();
 }
 function takeawayLines(r){
  const v=r?.takeawaysV1;
  if(!Array.isArray(v?.choices))return [];
  return takeawayChoices.filter(([id])=>v.choices.includes(id)).map(([id,label])=>id==='other'&&typeof v.otherText==='string'&&v.otherText.trim()?label+' '+v.otherText:label);
 }
 function hasLegacyReflection(r){return !!r&&legacyReflectionFields.some(k=>own(r,k))}
 function hasReflectionContent(r){return !!r&&(legacyReflectionFields.some(k=>typeof r[k]==='string'&&r[k].trim())||takeawayLines(r).length>0)}
 function changeTakeaways(s,key,change){
  const previous=s.reflections[key]||{},v=previous.takeawaysV1;
  const chosen=new Set(v?.choices||[]);let text=v?.otherText||'';
  if(change.type==='choice'){
   if(!takeawayChoices.some(([id])=>id===change.id)||typeof change.checked!=='boolean')invalid();
   if(change.checked)chosen.add(change.id);else{chosen.delete(change.id);if(change.id==='other')text=''}
  }else if(change.type==='text'){
   if(!chosen.has('other')||typeof change.text!=='string')throw new Error(staleText);
   text=change.text;
  }else invalid();
  const next={...previous};
  if(chosen.size){
   next.takeawaysV1={...v,choices:takeawayChoices.filter(([id])=>chosen.has(id)).map(([id])=>id)};
   if(chosen.has('other')&&text.trim())next.takeawaysV1.otherText=text;else delete next.takeawaysV1.otherText;
  }else delete next.takeawaysV1;
  // Dagens datum finns redan i kartans nyckel. Skapa ingen tom ny reflektionspost.
  if(Object.keys(next).length)s.reflections[key]=next;else delete s.reflections[key];
  return s.reflections[key]||{};
 }
 // Valfria metadata; befintliga uppgifter behåller sina gamla historiknycklar.
 const intervalChoices=[['','Inget bestämt intervall'],['daily','Varje dag'],['three-days','Var tredje dag'],['weekly','Varje vecka'],['fortnightly','Varannan vecka'],['monthly','Varje månad'],['quarterly','Var tredje månad'],['custom','Eget intervall i antal dagar'],['as-needed','Vid behov']];
 const maxIntervalDays=3650;
 const validDays=n=>Number.isSafeInteger(n)&&n>=1&&n<=maxIntervalDays;
 const validInterval=v=>obj(v)&&intervalChoices.some(([kind])=>kind&&kind===v.kind)&&(v.kind==='custom'?validDays(v.days):!own(v,'days'));
 const pairKey=(room,task)=>JSON.stringify([room,task]);
 function validPairKey(key){
  try{const p=JSON.parse(key);return Array.isArray(p)&&p.length===2&&p.every(v=>typeof v==='string'&&v.length>0)&&JSON.stringify(p)===key}catch{return false}
 }
 const aliasPattern=/^malix-task@[a-z0-9-]+$/;
 function describeCompletion(s,id){
  const alias=own(s.taskAliases||{},id)?s.taskAliases[id]:null;
  return aliasPattern.test(id)&&obj(alias)&&typeof alias.room==='string'&&typeof alias.task==='string'?{room:alias.room,task:alias.task}:null;
 }
 function validateTaskSettings(s){
  for(const [id,a] of Object.entries(s.taskAliases||{}))if(!aliasPattern.test(id)||!obj(a)||typeof a.room!=='string'||!a.room||typeof a.task!=='string'||!a.task)invalid();
  for(const [key,m] of Object.entries(s.taskSettings||{})){
   if(!validPairKey(key)||!obj(m)||(own(m,'interval')&&!validInterval(m.interval)))invalid();
   if(own(m,'completionId')){
    const a=describeCompletion(s,m.completionId);
    if(typeof m.completionId!=='string'||!a||pairKey(a.room,a.task)!==key)invalid();
   }
  }
 }
 const validate=s=>{
  if(!obj(s))invalid();
  for(const k of ['rooms','schedule','done','dailyTasks','reflections','activityLog','taskSettings','taskAliases'])if(own(s,k)&&!obj(s[k]))invalid();
  for(const room of Object.values(s.rooms||{})){
   if(!obj(room))invalid();
   for(const k of ['tasks','standard','custom','priority'])if(own(room,k)&&(!Array.isArray(room[k])||room[k].some(t=>typeof t!=='string')))invalid();
  }
  if(Object.values(s.schedule||{}).some(v=>typeof v!=='string'))invalid();
  for(const d of Object.values(s.done||{}))if(!obj(d)||Object.values(d).some(v=>typeof v!=='boolean'))invalid();
  for(const list of Object.values(s.dailyTasks||{})){
   if(!Array.isArray(list)||list.some(v=>!obj(v)||!['string','number'].includes(typeof v.id)||!String(v.id)||typeof v.text!=='string'))invalid();
   if(new Set(list.map(v=>String(v.id))).size!==list.length)invalid();
  }
  for(const reflection of Object.values(s.reflections||{})){if(!obj(reflection))invalid();validateTakeaways(reflection)}
  for(const list of Object.values(s.activityLog||{}))if(!Array.isArray(list)||list.some(v=>!obj(v)))invalid();
  validateTaskSettings(s);
  return s;
 };
 const versions=new WeakMap();
 const raw=()=>tx?tx.get(KEY):localStorage.getItem(KEY);
 let writeContext=null;
 function load(){
  const captured=tx?.capture(KEY),source=tx?captured.raw:raw();let s;
  try{s=source===null?{}:JSON.parse(source);validate(s)}catch{invalid()}
  versions.set(s,{source,captured,identity:identity(),original:clone(s),baseline:clone(s)});return s;
 }
 // Standardvärden och normalisering används för visning. En sparning ändrar endast det användaren faktiskt ändrat.
 function changes(before,after,original){
  if(same(before,after))return original;
  if(!obj(before)||!obj(after)||!obj(original))return clone(after);
  const out=clone(original);
  for(const k of new Set([...Object.keys(before),...Object.keys(after)])){
   if(own(before,k)===own(after,k)&&same(before[k],after[k]))continue;
   if(!own(after,k)){delete out[k];continue}
   const value=own(original,k)&&own(before,k)?changes(before[k],after[k],original[k]):clone(after[k]);
   Object.defineProperty(out,k,{value,enumerable:true,writable:true,configurable:true});
  }
  return out;
 }
 function save(s,scope){
  const v=versions.get(s);
  if(!v||raw()!==v.source||(writeContext&&(v.source!==writeContext.source||(writeContext.key&&writeContext.key!==dateKey()))))throw new Error(staleText);
  validate(s);
  const next=validate(changes(v.baseline,s,v.original));
  if(!same(next,v.original)){
   const encoded=JSON.stringify(next);
   // Kontrollera igen om en annan flik har hunnit ändra lagret under beräkningen.
   if(raw()!==v.source||(writeContext?.key&&writeContext.key!==dateKey()))throw new Error(staleText);
   if(tx){
    const context=writeContext,owner=v.identity;
    if(!owner||owner!==identity()||!tx.ready())throw Error(staleText);
    const intent=scope||context?.scope||'daily';
    return tx.saveCleaning(encoded,v.captured,intent,context?.key||dateKey()).then(()=>{
     if(identity()!==owner||!tx.ready())throw Error(staleText);
     if(context)context.savedSource=encoded;
     document.dispatchEvent(new CustomEvent('malix-cleaning-changed'));
    });
   }
   localStorage.setItem(KEY,encoded);
   if(writeContext)writeContext.savedSource=encoded;
   document.dispatchEvent(new CustomEvent('malix-cleaning-changed'));
  }
 }
 // The exact source captured by read(), never a second storage read.
 const sourceOf=s=>{const v=versions.get(s);if(!v)throw new Error(staleText);return v.source};
 window.malixCleaningData=Object.freeze({read:load,sourceOf,save,raw,describeCompletion,takeawayLines,hasLegacyReflection,hasReflectionContent,takeawayFields,bindTakeaways,plannedToday});
 const esc=v=>String(v||'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
 const norm=v=>String(v||'').trim().toLocaleLowerCase('sv-SE').replace(/\s+/g,' ');
 const uniqueTasks=a=>{const seen=new Set();return (a||[]).map(x=>String(x||'').trim()).filter(x=>x&&!seen.has(norm(x))&&seen.add(norm(x)))};
 const defaultTasksFor=name=>defaults[name]||(/dusch|tvätt|torkrum/i.test(String(name||''))?defaults.Dusch:null);
 const dateKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 const weekdayName=i=>['Söndag','Måndag','Tisdag','Onsdag','Torsdag','Fredag','Lördag'][i];

 function state(){
  const s=load();
  if(!s.rooms)s.rooms={};
  for(const [name,tasks] of Object.entries(defaults)){
   if(!s.rooms[name])s.rooms[name]={standard:[...tasks],custom:[],priority:tasks.slice(0,3)};
  }
  for(const [name,data] of Object.entries(s.rooms)){
   const fallback=defaultTasksFor(name)||[];
   const old=[...(Array.isArray(data.standard)?data.standard:[]),...(Array.isArray(data.custom)?data.custom:[])];
   if(!Array.isArray(data.tasks)) data.tasks=uniqueTasks(old.length?old:fallback);
   else data.tasks=uniqueTasks(data.tasks);
   // Rensa en gammal uppenbar dubblett i dusch/tvättstuga-listan.
   if(/dusch|tvätt|torkrum/i.test(name)){
    const hasMachine=data.tasks.some(t=>/tvättmaskin.*torkmaskin|torkmaskin.*tvättmaskin/i.test(t));
    if(hasMachine)data.tasks=data.tasks.filter(t=>!/^torka rent maskinerna(?: och gör rent du(?:s|sch)en)?$/i.test(t.trim()));
   }
   data.priority=uniqueTasks((data.priority||[]).filter(t=>data.tasks.some(x=>norm(x)===norm(t))));
   if(!data.priority.length&&data.tasks.length)data.priority=data.tasks.slice(0,Math.min(3,data.tasks.length));
   // Behåll gamla fält för kompatibilitet med äldre data, men tasks är nu listans källa.
   data.standard=Array.isArray(data.standard)?data.standard:[];
   data.custom=Array.isArray(data.custom)?data.custom:[];
  }
  s.done=s.done||{};s.reflections=s.reflections||{};s.dailyTasks=s.dailyTasks||{};s.schedule=s.schedule||{...baseSchedule};
  versions.get(s).baseline=clone(s);
  return s;
 }
 const allTasks=data=>uniqueTasks(data?.tasks||[...(data?.standard||[]),...(data?.custom||[])]);
 const taskMeta=(s,room,task)=>s.taskSettings?.[pairKey(room,task)]||{};
 const taskId=(s,room,task)=>taskMeta(s,room,task).completionId||`${room}::${task}`;
 function setTaskInterval(s,room,task,interval){
  if(!own(s.rooms||{},room)||!allTasks(s.rooms[room]).includes(task))throw new Error(staleText);
  if(interval!==null&&!validInterval(interval))invalid();
  const key=pairKey(room,task),next={...taskMeta(s,room,task)};
  if(interval===null)delete next.interval;else next.interval=interval;
  if(Object.keys(next).length){s.taskSettings=s.taskSettings||{};s.taskSettings[key]=next}
  else if(s.taskSettings)delete s.taskSettings[key];
 }
 function forgetTaskSettings(s,room,task){
  if(!s.taskSettings)return;
  if(task!==undefined){delete s.taskSettings[pairKey(room,task)];return}
  for(const key of Object.keys(s.taskSettings))if(JSON.parse(key)[0]===room)delete s.taskSettings[key];
 }
 // Nya uppgifter får en ny identitet även om namnet återanvänds samma dag.
 // Historikens gamla nycklar och namn behålls; alias sparas även efter borttagning.
 function assignNewTask(s,room,task){
  s.taskAliases=s.taskAliases||{};s.taskSettings=s.taskSettings||{};
  const seed=typeof window.crypto?.randomUUID==='function'?window.crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  let id='malix-task@'+seed.toLowerCase(),suffix=0;
  while(own(s.taskAliases,id)||Object.values(s.done||{}).some(d=>own(d,id)))id='malix-task@'+seed.toLowerCase()+'-'+(++suffix);
  s.taskAliases[id]={room,task};
  s.taskSettings[pairKey(room,task)]={completionId:id};
 }
 const dailyTaskId=id=>`Dagens egna::${id}`;
 // Kalenderdatum, inte antal timmar: fungerar även vid sommartidsbyte.
 function calendarDayNumber(key){
  if(typeof key!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(key))return null;
  const ms=Date.parse(key+'T00:00:00Z');
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===key?ms/86400000:null;
 }
 // Läs hela done. Endast exakt uppgiftsnyckel och true räknas; fritext och framtida/felaktiga datum ignoreras.
 function lastDoneDates(done,keys,today){
  const wanted=new Set(keys),latest=new Map(),end=calendarDayNumber(today);
  if(end===null)return latest;
  for(const [date,entries] of Object.entries(done||{})){
   const day=calendarDayNumber(date);
   if(day===null||day>end)continue;
   for(const id of wanted)if(own(entries,id)&&entries[id]===true&&(!latest.has(id)||date>latest.get(id)))latest.set(id,date);
  }
  return latest;
 }
 // Intervallgrupper är en ren beräkning: ingen städskuld eller ny lagring.
 function intervalEndDay(date,interval){
  const start=calendarDayNumber(date);
  if(start===null||!validInterval(interval)||interval.kind==='as-needed')return null;
  const fixed={daily:1,'three-days':3,weekly:7,fortnightly:14};
  if(own(fixed,interval.kind))return start+fixed[interval.kind];
  if(interval.kind==='custom')return start+interval.days;
  const months=interval.kind==='monthly'?1:interval.kind==='quarterly'?3:0;
  if(!months)return null;
  // Lägg till kalendermånader och begränsa till sista dagen i målmånaden.
  const source=new Date(start*86400000),target=new Date(start*86400000);
  target.setUTCDate(1);target.setUTCMonth(target.getUTCMonth()+months);
  const last=new Date(target.getTime());last.setUTCMonth(last.getUTCMonth()+1,0);
  target.setUTCDate(Math.min(source.getUTCDate(),last.getUTCDate()));
  return target.getTime()/86400000;
 }
 function intervalGroup(date,interval,today){
  const end=intervalEndDay(date,interval),current=calendarDayNumber(today);
  return end===null||current===null?'own':current>=end?'due':'wait';
 }
 function intervalLabel(interval){
  if(interval?.kind==='custom')return interval.days===1?'Varje dag':`Intervall: ${interval.days} dagar`;
  return intervalChoices.find(([kind])=>kind===(interval?.kind||''))?.[1]||'Inget bestämt intervall';
 }
 function roomTaskGroups(s,room,tasks,key){
  const dates=lastDoneDates(s.done,tasks.map(task=>taskId(s,room,task)),key);
  const groups={due:[],wait:[],own:[],done:[]};
  for(const task of tasks){
   const id=taskId(s,room,task),date=dates.get(id),interval=taskMeta(s,room,task).interval;
   const group=intervalGroup(date,interval,key),done=s.done?.[key]?.[id]===true;
   groups[done?'done':group].push({task,id,date,interval,group,done});
  }
  return {...groups,allCanWait:groups.wait.length>0&&groups.due.length===0};
 }
 function lastDoneText(date,today){
  const from=calendarDayNumber(date),to=calendarDayNumber(today);
  if(from===null||to===null||from>to)return 'Inget tidigare datum registrerat.';
  const days=to-from;
  if(days===0)return 'Senast registrerat: idag.';
  if(days===1)return 'Senast registrerat: igår.';
  if(days<=30)return `Senast registrerat: för ${days} dagar sedan.`;
  const format=new Intl.DateTimeFormat('sv-SE',{day:'numeric',month:'long',...(date.slice(0,4)!==today.slice(0,4)?{year:'numeric'}:{}),timeZone:'UTC'});
  return 'Senast registrerat: '+format.format(new Date(from*86400000))+'.';
 }
 function lastDoneHtml(date,today){
  return `<small data-clean-last aria-live="polite" style="display:block;font-size:0.875rem;line-height:1.4;color:inherit;opacity:0.85">${esc(lastDoneText(date,today))}</small>`;
 }
 function updateLastDone(control,date,today){
  const text=control.closest('label')?.querySelector('[data-clean-last]');
  if(text)text.textContent=lastDoneText(date,today);
 }
 function show(id){document.querySelectorAll('main > .view').forEach(v=>v.classList.remove('active-view'));document.querySelector('#'+id)?.classList.add('active-view');window.scrollTo({top:0,behavior:'smooth'})}
 function ensureView(id){let s=document.querySelector('#'+id);if(!s){s=document.createElement('section');s.id=id;s.className='view';document.querySelector('main')?.appendChild(s)}return s}
 function roomKeyFor(s,room){if(s.rooms[room])return room;if(/dusch|tvätt|torkrum/i.test(String(room||''))){const match=Object.keys(s.rooms).find(name=>/dusch|tvätt|torkrum/i.test(name));if(match)return match}return room}
 function todayInfo(){const s=state(),now=new Date(),key=dateKey(now),planned=s.schedule[now.getDay()]||'Vila / valfritt',room=roomKeyFor(s,planned);s.done[key]=s.done[key]||{};s.dailyTasks[key]=s.dailyTasks[key]||[];return{s,now,key,room,data:s.rooms[room]||{tasks:[],priority:[]}}}

 // Samma plan som dagens städlista, utan skrivning eller ändring av valt rum.
 function plannedToday(){const {key,room}=todayInfo();return{key,room,isRest:room==='Vila / valfritt'}}
 function takeawayFields(r={}){
  const v=r.takeawaysV1||{},choices=v.choices||[];
  return `<div data-clean-takeaways><p class="note">Du kan välja flera alternativ, eller inget alls.</p>${takeawayChoices.map(([id,label])=>`<label style="display:flex;align-items:flex-start;gap:10px;min-height:44px;margin:6px 0"><input type="checkbox" data-clean-takeaway="${id}" ${choices.includes(id)?'checked':''}><span>${esc(label)}</span></label>`).join('')}<div data-clean-takeaway-other ${choices.includes('other')?'':'hidden'}><label>Egna ord (frivilligt)<textarea data-clean-takeaway-text rows="3" style="width:100%">${esc(v.otherText||'')}</textarea></label><p class="note">Texten sparas när du lämnar fältet. Avmarkera Något annat för att ta bort texten.</p></div><p data-clean-takeaway-status class="note" role="status"></p></div>`;
 }
 function reflectionForm(r={},withFinish=true){
  return `<section class="panel" style="margin-top:18px"><details data-clean-reflection-panel><summary style="min-height:44px;cursor:pointer"><strong>Finns det något du vill ta med dig från dagens uppgifter?</strong> <small>(frivilligt)</small></summary>${takeawayFields(r)}</details>${withFinish?'<button type="button" class="secondary" data-clean-finish style="min-height:44px;width:100%;margin-top:12px">Det räcker för idag.</button>':''}</section>`;
 }
 function bindTakeaways(root,container,key,historical=false,onSaved=null){
  const controls=container.querySelector('[data-clean-takeaways]');if(!controls)return;
  const other=controls.querySelector('[data-clean-takeaway-other]'),input=controls.querySelector('[data-clean-takeaway-text]'),status=controls.querySelector('[data-clean-takeaway-status]');
  if(!other||!input||!status)return;
  let savedText=input.value;
  const persist=guard(root,async change=>{
   if(!root.contains(controls))return;
   const s=state(),next=changeTakeaways(s,key,change);if(tx)await save(s);else save(s);
   const v=next.takeawaysV1;
   other.hidden=!v?.choices.includes('other');
   savedText=v?.otherText||'';
   if(change.type==='text'||other.hidden)input.value=savedText;
   status.textContent=v?'Sparat.':'Inga nya svar sparade.';
   if(onSaved)onSaved(next);
  },historical?null:key);
  controls.querySelectorAll('[data-clean-takeaway]').forEach(box=>box.onchange=()=>{
   if(root.contains(box))persist({type:'choice',id:box.dataset.cleanTakeaway,checked:box.checked});
  });
  input.onblur=()=>{if(root.contains(input)&&!other.hidden&&input.value!==savedText)persist({type:'text',text:input.value})};
 }
 function wireReflection(root,key){bindTakeaways(root,root,key);wireFinish(root)}
 // Avslutningen läser dagens sparade uppgifter, oberoende av vald städväg och rum.
 // Inga återhämtningsval lagras eller påverkar städplanen.
 const recoveryChoices=[['coffee','☕','En stund med kaffe eller te.'],['rest','🌿','Vila en stund.'],['outside','🌳','Gå ut en stund.'],['creative','🎨','Göra något kreativt.'],['music','🎵','Lyssna på musik.'],['enjoy','🌷','Njuta av det jag gjort.'],['be','☁️','Bara vara.'],['other','✨','Något annat.']];
 let recoveryDay=null,recoverySelected=new Set();
 function todayCompletions(s,key){
  const rooms=new Map(),daily=[],legacy=[];let unknown=false;
  const add=(room,task)=>{if(!rooms.has(room))rooms.set(room,[]);rooms.get(room).push(task)};
  for(const [id,value] of Object.entries(s.done?.[key]||{})){
   if(value!==true)continue;
   const alias=describeCompletion(s,id);
   if(alias){add(alias.room,alias.task);continue}
   if(id.startsWith('Dagens egna::')){
    const item=(s.dailyTasks?.[key]||[]).find(x=>String(x.id)===id.slice('Dagens egna::'.length));
    if(item?.text.trim())daily.push(item.text);else unknown=true;
    continue;
   }
   const parts=id.split('::');
   if(parts.length===2&&parts.every(v=>v.trim()))add(parts[0],parts[1]);else unknown=true;
  }
  for(const entry of s.activityLog?.[key]||[]){
   if(typeof entry.text==='string'&&entry.text.trim())legacy.push({room:typeof entry.room==='string'?entry.room:'',text:entry.text});
   else unknown=true;
  }
  return {rooms,daily,legacy,unknown};
 }
 function completionSummaryHtml(s,key){
  if(!s)return '<p class="note">Dagens registreringar kunde inte läsas. Du kan ändå ta hand om dig själv.</p>';
  const {rooms,daily,legacy,unknown}=todayCompletions(s,key);
  const list=(title,tasks)=>tasks.length?`<section style="margin-top:14px"><h4>${esc(title)}</h4><ul>${tasks.map(task=>`<li>${esc(task)}</li>`).join('')}</ul></section>`:'';
  const recorded=[...rooms].map(([room,tasks])=>list(room,tasks)).join('')+list('Dagens egna',daily)+(legacy.length?`<section style="margin-top:14px"><h4>Egna registreringar</h4><ul>${legacy.map(item=>`<li>${item.room?'<strong>'+esc(item.room)+':</strong> ':''}${esc(item.text)}</li>`).join('')}</ul></section>`:'');
  return recorded+(unknown?'<p class="note">Det finns också en äldre registrering där uppgiftens namn inte kan visas säkert.</p>':'')+(!recorded?'<p>Du behöver inte ha gjort något särskilt för att få ta hand om dig själv.</p>':'');
 }
 function renderFinish(){
  const root=document.querySelector('#cleaningFinish');if(!root)return;
  const key=dateKey();
  if(recoveryDay!==key){recoveryDay=key;recoverySelected=new Set()}
  let s=null;try{s=load()}catch{/* Omsorg är tillgänglig även vid läsfel. */}
  root.innerHTML=`<h2 tabindex="-1" data-clean-finish-title>🌿 Glöm inte dig själv</h2><p class="subtitle">Stanna upp en stund och se vad du faktiskt har gjort, istället för att tänka på det som är kvar.</p><section class="panel calm" data-clean-finish-summary><h3>Det här gjorde du idag</h3>${completionSummaryHtml(s,key)}</section>${s?reflectionForm(s.reflections?.[key]||{},false):''}<section class="panel" style="margin-top:18px"><h3>Vad skulle du må bra av nu?</h3><p class="note">Välj det som passar dig, om du vill. Du behöver inte välja något.</p>${recoveryChoices.map(([id,symbol,label])=>`<label style="display:flex;align-items:center;gap:12px;min-height:44px;margin:6px 0"><input type="checkbox" data-clean-recovery="${id}" ${recoverySelected.has(id)?'checked':''}><span aria-hidden="true" style="font-size:1.3rem">${symbol}</span><span>${esc(label)}</span></label>`).join('')}</section><section class="panel calm" style="margin-top:18px"><p><strong>Du behöver inte göra mer för att få ta hand om dig själv.</strong></p><button type="button" class="primary" data-clean-finish-close style="min-height:44px;width:100%">Klart</button></section>`;
  if(s)bindTakeaways(root,root,key);
  const close=root.querySelector('[data-clean-finish-close]');
  if(close)close.onclick=()=>{
   if(!root.contains(close))return;
   leaveReflectionText(root);
   recoverySelected.clear();
   show('homeHub');
  };
  root.querySelectorAll('[data-clean-recovery]').forEach(box=>box.onchange=()=>{
   if(!root.contains(box))return;
   if(key!==dateKey()){renderFinish();return}
   if(!recoveryChoices.some(([id])=>id===box.dataset.cleanRecovery))return;
   if(box.checked)recoverySelected.add(box.dataset.cleanRecovery);else recoverySelected.delete(box.dataset.cleanRecovery);
  });
 }
 function openFinish(){
  recoveryDay=dateKey();recoverySelected=new Set();
  ensureView('cleaningFinish');renderFinish();show('cleaningFinish');
  document.querySelector('#cleaningFinish [data-clean-finish-title]')?.focus();
 }
 function leaveReflectionText(root){
  // Lämna det frivilliga textfältet även på enheter där knapptryckning inte flyttar fokus.
  const input=root.querySelector('[data-clean-takeaway-text]');
  if(input&&document.activeElement===input)input.blur();
 }
 function wireFinish(root){
  root.querySelectorAll('[data-clean-finish], [data-step-stop]').forEach(btn=>btn.onclick=()=>{
   if(!root.contains(btn))return;
   leaveReflectionText(root);
   openFinish();
  });
 }
 
 function dailyTasksPanel(s,key){const items=s.dailyTasks[key]||[];return `<section class="panel calm" style="margin-top:16px"><h3>➕ Lägg till något för idag</h3><p class="note">En engångsuppgift som bara gäller idag. Den ändrar inte din vanliga städlista.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><input id="todayCleaningTask" style="flex:1;min-width:180px" placeholder="t.ex. vattna blommor"><button type="button" class="secondary" id="addTodayCleaningTask">Lägg till</button></div><p id="todayCleaningStatus" class="status"></p>${items.length?`<div style="margin-top:12px">${items.map(item=>`<article class="recipe-card" style="display:flex;gap:10px;align-items:center;justify-content:space-between"><label style="display:flex;gap:10px;align-items:center;flex:1"><input type="checkbox" data-daily-clean-check="${esc(item.id)}" ${s.done[key][dailyTaskId(item.id)]?'checked':''}><span><span>${esc(item.text)}</span>${lastDoneHtml(s.done[key][dailyTaskId(item.id)]===true?key:null,key)}</span></label><button type="button" class="secondary" data-daily-clean-delete="${esc(item.id)}">Ta bort</button></article>`).join('')}</div>`:''}</section>`}
 function wireDailyTasks(root,key){
  const input=root.querySelector('#todayCleaningTask'),add=root.querySelector('#addTodayCleaningTask');
  const doAdd=guard(root,async ()=>{const text=input?.value.trim();if(!text){const status=root.querySelector('#todayCleaningStatus');if(status)status.textContent='Skriv en uppgift först.';return}const s=state();s.dailyTasks[key]=s.dailyTasks[key]||[];if(s.dailyTasks[key].some(x=>norm(x.text)===norm(text))){const status=root.querySelector('#todayCleaningStatus');if(status)status.textContent='Den uppgiften finns redan idag.';return}s.dailyTasks[key].push({id:'daily-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),text});if(tx)await save(s);else save(s);renderTodayView()},key);
  if(add)add.onclick=doAdd;if(input)input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();doAdd()}};
  root.querySelectorAll('[data-daily-clean-check]').forEach(box=>box.onchange=guard(root,async ()=>{const s=state(),id=box.dataset.dailyCleanCheck;if(!(s.dailyTasks[key]||[]).some(x=>String(x.id)===id))throw new Error(staleText);s.done[key]=s.done[key]||{};s.done[key][dailyTaskId(id)]=box.checked;if(tx)await save(s);else save(s);updateLastDone(box,s.done[key][dailyTaskId(id)]===true?key:null,key)},key));
  root.querySelectorAll('[data-daily-clean-delete]').forEach(btn=>btn.onclick=guard(root,async ()=>{const s=state(),id=btn.dataset.dailyCleanDelete;if(!(s.dailyTasks[key]||[]).some(x=>String(x.id)===id))throw new Error(staleText);s.dailyTasks[key]=s.dailyTasks[key].filter(x=>String(x.id)!==id);delete s.done[key]?.[dailyTaskId(id)];if(tx)await save(s);else save(s);renderTodayView()},key));
 }

 // Rumsvalet gäller bara den öppna dagens vy, aldrig den sparade städveckan.
 let chosenTodayRoom=null;
 let waitingView=null;
 function todayRoomInfo(){
  const info=todayInfo(),plannedRoom=info.room;
  if(chosenTodayRoom&&(chosenTodayRoom.key!==info.key||!own(info.s.rooms,chosenTodayRoom.room)||(plannedRoom!=='Vila / valfritt'&&chosenTodayRoom.room===plannedRoom)))chosenTodayRoom=null;
  const room=chosenTodayRoom?chosenTodayRoom.room:plannedRoom;
  return {...info,plannedRoom,room,data:info.s.rooms[room]||{tasks:[],priority:[]},isRest:!chosenTodayRoom&&plannedRoom==='Vila / valfritt'};
 }
 function groupedTasksHtml(groups,key,open){
  const row=item=>`<label style="display:flex;gap:10px;align-items:flex-start;margin:10px 0;min-height:44px"><input type="checkbox" data-clean-task="${encodeURIComponent(item.id)}" ${item.done?'checked':''}><span><span>${esc(item.task)}</span>${lastDoneHtml(item.date,key)}<small style="display:block;font-size:0.875rem;line-height:1.4;color:inherit;opacity:0.85">${esc(intervalLabel(item.interval))}</small></span></label>`;
  const section=(kind,title,items)=>items.length?`<section data-clean-group="${kind}" style="margin-top:16px"><h4>${esc(title)}</h4>${items.map(row).join('')}</section>`:'';
  return section('due','Kan vara dags',groups.due)+section('done','Gjort idag',groups.done)+
   (groups.allCanWait?'<p class="note" data-clean-all-wait>Enligt dina valda intervall kan de här uppgifterna vänta. Du väljer själv vad som passar idag.</p>':'')+
   (groups.wait.length?`<details data-clean-group="wait" style="margin-top:16px" ${open?'open':''}><summary style="min-height:44px;cursor:pointer"><strong>Det här kan vänta</strong></summary>${groups.wait.map(row).join('')}</details>`:'')+
   section('own','När du själv vill',groups.own);
 }
 function renderTodayRoomPanel(root,info,focusId=null){
  const panel=root.querySelector('#cleaningRoomPanel');if(!panel)return;
  const {s,now,key,room,plannedRoom,data,isRest}=info;
  const plannedLabel=plannedRoom==='Vila / valfritt'?'Vila / valfritt':plannedRoom;
  const rooms=Object.keys(s.rooms).filter(name=>name!==plannedRoom||plannedRoom==='Vila / valfritt');
  const currentValue=chosenTodayRoom?'room:'+encodeURIComponent(chosenTodayRoom.room):'planned';
  panel.className=isRest?'panel calm':'panel';
  const tasks=allTasks(data);
  const groups=roomTaskGroups(s,room,tasks,key);
  const oldWait=panel.querySelector('[data-clean-group="wait"]');
  // Behåll en öppnad väntelista under samma besök, även efter kryss och ångring.
  if(waitingView?.key===key&&waitingView.room===room&&oldWait)waitingView.open=oldWait.open;
  if(waitingView?.key!==key||waitingView.room!==room)waitingView={key,room,open:false};
  if(focusId&&groups.wait.some(item=>item.id===focusId))waitingView.open=true;
  panel.innerHTML=`<p class="eyebrow">${weekdayName(now.getDay())}</p><p class="note">Dagens plan: ${esc(plannedLabel)}</p><label for="cleaningRoomChoice"><strong>Välj rum</strong><select id="cleaningRoomChoice" style="width:100%;min-height:48px;font-size:1rem"><option value="planned" ${currentValue==='planned'?'selected':''}>Dagens plan – ${esc(plannedLabel)}</option>${rooms.map(name=>{const value='room:'+encodeURIComponent(name);return `<option value="${esc(value)}" ${value===currentValue?'selected':''}>${esc(name)}</option>`}).join('')}</select></label>${chosenTodayRoom?'<button type="button" class="secondary" data-clean-planned-room style="min-height:44px;width:100%;margin:8px 0">Tillbaka till dagens plan</button>':''}${isRest?'<h3>🌿 Vila eller välj själv</h3><p>Idag finns inget bestämt rum. Du kan vila, välja ett rum eller lägga till något litet som behöver göras just idag.</p>':`<h3>${chosenTodayRoom?'Valt rum:':'Idag:'} ${esc(room)}</h3>${tasks.length?groupedTasksHtml(groups,key,waitingView.open):'<p class="note">Din lista är tom. Du kan lägga till uppgifter i Min hemstruktur.</p>'}`}`;
  const wait=panel.querySelector('[data-clean-group="wait"]');
  if(wait)wait.addEventListener('toggle',()=>{if(panel.contains(wait)&&waitingView?.key===key&&waitingView.room===room)waitingView.open=wait.open});
  const select=panel.querySelector('#cleaningRoomChoice');
  const choose=guard(root,async value=>{
   const latest=todayRoomInfo();
   if(latest.key!==key)throw new Error(staleText);
   if(value==='planned')chosenTodayRoom=null;
   else{
    if(!value.startsWith('room:'))throw new Error(staleText);
    const name=decodeURIComponent(value.slice(5));
    if(!own(latest.s.rooms,name))throw new Error(staleText);
    chosenTodayRoom={key,room:name};
   }
   renderTodayRoomPanel(root,todayRoomInfo());
   panel.querySelector('#cleaningRoomChoice')?.focus();
  },key);
  if(select)select.onchange=()=>{if(panel.contains(select))choose(select.value)};
  const back=panel.querySelector('[data-clean-planned-room]');
  if(back)back.onclick=()=>{if(panel.contains(back))choose('planned')};
  panel.querySelectorAll('[data-clean-task]').forEach(el=>{
   const toggle=guard(root,async ()=>{
    const latest=todayRoomInfo(),id=decodeURIComponent(el.dataset.cleanTask);
    if(latest.key!==key||latest.room!==room||latest.isRest||!allTasks(latest.data).some(t=>taskId(latest.s,room,t)===id))throw new Error(staleText);
    const st=state();st.done[key]=st.done[key]||{};st.done[key][id]=el.checked;if(tx)await save(st);else save(st);
    renderTodayRoomPanel(root,todayRoomInfo(),id);
   },key);
   el.onchange=()=>{if(panel.contains(el))toggle()};
  });
  // Uppgiften är fortfarande synlig och fokus följer med till dess nya plats.
  if(focusId)Array.from(panel.querySelectorAll('[data-clean-task]')).find(el=>decodeURIComponent(el.dataset.cleanTask)===focusId)?.focus();
 }
 function renderTodayView(){
  const root=document.querySelector('#cleaningToday');if(!root)return;
  const info=todayRoomInfo(),{s,key}=info,r=s.reflections[key]||{};
  const oldWait=root.querySelector('[data-clean-group="wait"]');
  if(oldWait&&waitingView?.key===key&&waitingView.room===info.room)waitingView.open=oldWait.open;
  root.innerHTML=`<button class="back" data-clean-back>← Mitt hem</button><h2>🧹 Dagens städning</h2><p class="subtitle">Här ser du din egen lista och väljer själv hur mycket som är rimligt.</p><section id="cleaningRoomPanel" class="panel"></section>${dailyTasksPanel(s,key)}${reflectionForm(r)}`;
  renderTodayRoomPanel(root,info);wireDailyTasks(root,key);wireReflection(root,key);
 }

 function nextUndone(room,data,s,key){const tasks=allTasks(data),priority=(data.priority||[]).filter(t=>tasks.some(x=>norm(x)===norm(t))),rest=tasks.filter(t=>!priority.some(p=>norm(p)===norm(t)));return [...priority,...rest].filter(t=>!s.done[key][taskId(s,room,t)])}
 let supportRoom=null;
 function supportDefaultRoom(s){const planned=s.schedule[new Date().getDay()],room=roomKeyFor(s,planned);if(room&&room!=='Vila / valfritt'&&s.rooms[room])return room;return Object.keys(s.rooms)[0]||null}
 function renderSupportStart(){const root=document.querySelector('#cleaningStep');if(!root)return;const s=state(),rooms=Object.keys(s.rooms);root.innerHTML=`<button class="back" data-clean-back>← Mitt hem</button><h2>🌱 En sak i taget</h2><p class="subtitle">För dig som vill ha lite mer hjälp att komma igång. Du behöver bara se nästa möjliga steg.</p><section class="panel calm"><h3>Vad behöver mest hjälp hemma just nu?</h3><div class="choice-grid">${rooms.map(room=>`<button type="button" class="choice-card" data-support-room="${encodeURIComponent(room)}"><span>🧹</span><strong>${esc(room)}</strong><small>Ta en sak i taget här.</small></button>`).join('')}<button type="button" class="choice-card" data-support-any><span>🏠</span><strong>Det är rörigt överallt</strong><small>Hjälp mig välja en startpunkt.</small></button><button type="button" class="choice-card" data-support-unsure><span>🌿</span><strong>Jag vet inte</strong><small>Ge mig bara ett första litet steg.</small></button></div></section><button type="button" class="secondary" data-clean-finish style="min-height:44px;width:100%;margin-top:12px">Det räcker för idag.</button>`;wireFinish(root);root.querySelectorAll('[data-support-room]').forEach(b=>b.onclick=()=>{supportRoom=decodeURIComponent(b.dataset.supportRoom);renderStepView('',supportRoom)});root.querySelector('[data-support-any]')?.addEventListener('click',()=>{supportRoom=supportDefaultRoom(s);renderStepView('Vi börjar på ett ställe. Resten får vänta.',supportRoom)});root.querySelector('[data-support-unsure]')?.addEventListener('click',()=>{supportRoom=supportDefaultRoom(s);renderStepView('Du behöver inte veta. Jag visar bara en liten sak.',supportRoom)})}
 function renderStepView(message='',chosenRoom=supportRoom){const root=document.querySelector('#cleaningStep');if(!root)return;const {s,key}=todayInfo(),room=chosenRoom||supportDefaultRoom(s);if(!room||!s.rooms[room])return renderSupportStart();supportRoom=room;const data=s.rooms[room],r=s.reflections[key]||{},undone=nextUndone(room,data,s,key),tasks=allTasks(data),doneCount=tasks.length-undone.length,current=undone[0],priorityLeft=(data.priority||[]).filter(t=>!s.done[key][taskId(s,room,t)]).length;root.innerHTML=`<button class="back" data-clean-back>← Mitt hem</button><button type="button" class="secondary" data-support-change>Byt område</button><h2>🌱 En sak i taget</h2><p class="subtitle">Du behöver inte göra hela ${esc(room)}.</p>${message?`<p class="status">${esc(message)}</p>`:''}<section class="panel calm"><p class="eyebrow">${esc(room)} · ${doneCount} gjort</p>${current?`<h3>${priorityLeft>0?'En av dina viktigaste saker':'Nästa lilla sak'}</h3><p style="font-size:1.15rem"><strong>${esc(current)}</strong></p><p class="note">Gör bara den här. Resten behöver du inte hålla i huvudet.</p><div class="chips"><button type="button" class="primary" data-step-done="${encodeURIComponent(taskId(s,room,current))}">✓ Den är gjord</button><button type="button" class="secondary" data-step-stop>Det räcker för idag</button></div>`:`<h3>Det viktigaste för stunden är gjort.</h3><p>Det finns inget mer på din lista för ${esc(room)} just nu.</p>`}</section>${current?'':reflectionForm(r)}`;root.querySelector('[data-support-change]')?.addEventListener('click',()=>{supportRoom=null;renderSupportStart()});root.querySelector('[data-step-done]')?.addEventListener('click',guard(root,async e=>{const st=state(),id=decodeURIComponent(e.currentTarget.dataset.stepDone);if(!st.rooms[room]||!allTasks(st.rooms[room]).some(t=>taskId(st,room,t)===id))throw new Error(staleText);st.done[key]=st.done[key]||{};st.done[key][id]=true;if(tx)await save(st);else save(st);renderStepChoice(room)},key));if(current)wireFinish(root);else wireReflection(root,key)}
 function renderStepChoice(room=supportRoom){const root=document.querySelector('#cleaningStep');if(!root)return;const {s,key}=todayInfo(),data=s.rooms[room],remaining=(data?.priority||[]).filter(t=>!s.done[key][taskId(s,room,t)]).length;root.innerHTML=`<button class="back" data-clean-back>← Mitt hem</button><h2>🌱 En sak i taget</h2><section class="panel calm"><h3>Hur är det nu?</h3><p>Du gjorde en sak. ${remaining===0?'Det du markerat som viktigast är nu gjort.':''}</p><div class="chips"><button type="button" class="primary" data-step-next>Jag kan ta nästa</button><button type="button" class="secondary" data-step-small>Kanske något litet</button><button type="button" class="secondary" data-step-stop>Det räcker för idag</button><button type="button" class="secondary" data-step-reflect>Jag vill reflektera först</button></div></section>`;root.querySelector('[data-step-next]').onclick=()=>renderStepView('Bara nästa sak.',room);root.querySelector('[data-step-small]').onclick=()=>renderStepView('Vi håller det litet. En sak räcker.',room);wireFinish(root);root.querySelector('[data-step-reflect]').onclick=()=>renderStepReflection('Lägg märke till hur det blev innan du väljer nästa steg.',room)}
 function renderStepReflection(message,room=supportRoom){const root=document.querySelector('#cleaningStep');if(!root)return;const {s,key}=todayInfo(),r=s.reflections[key]||{};root.innerHTML=`<button class="back" data-clean-back>← Mitt hem</button><h2>🌱 En sak i taget</h2><section class="panel calm" data-clean-step-reflection><h3>Det räcker för idag.</h3><p>${esc(message)}</p>${room?`<p class="note">Du arbetade med: ${esc(room)}</p>`:''}</section>${reflectionForm(r)}`;wireReflection(root,key)}

 function intervalEditor(s,room,task){
  const interval=taskMeta(s,room,task).interval,kind=interval?.kind||'';
  const custom=kind==='custom';
  return `<div data-interval-editor style="margin:6px 0 12px"><label style="display:block"><small>Städintervall (frivilligt) – ${esc(task)}</small><select data-interval-choice data-interval-room="${encodeURIComponent(room)}" data-interval-task="${encodeURIComponent(task)}" style="width:100%;min-height:44px;font-size:1rem">${intervalChoices.map(([value,label])=>`<option value="${value}" ${value===kind?'selected':''}>${esc(label)}</option>`).join('')}</select></label><div data-interval-custom ${custom?'':'hidden'}><label>Antal dagar<input type="text" inputmode="numeric" pattern="[0-9]*" data-interval-days value="${custom?interval.days:''}" placeholder="1–${maxIntervalDays}" style="width:100%;min-height:44px"></label></div><p data-interval-status class="note" role="status" style="margin:4px 0"></p></div>`;
 }
 function wireIntervals(root){
  root.querySelectorAll('[data-interval-choice]').forEach(select=>{
   const editor=select.closest('[data-interval-editor]'),custom=editor?.querySelector('[data-interval-custom]'),input=editor?.querySelector('[data-interval-days]'),status=editor?.querySelector('[data-interval-status]');
   if(!editor||!custom||!input||!status)return;
   const room=decodeURIComponent(select.dataset.intervalRoom),task=decodeURIComponent(select.dataset.intervalTask);
   const persist=guard(root,async interval=>{
    const st=state();setTaskInterval(st,room,task,interval);if(tx)await save(st);else save(st);
    status.textContent=interval===null?'Inget bestämt intervall.':'Intervallet är sparat.';
   });
   const commitCustom=()=>{
    if(!root.contains(select)||select.value!=='custom')return;
    const value=input.value.trim(),days=Number(value);
    if(!/^\d+$/.test(value)||!validDays(days)){
     status.textContent='Ange ett heltal mellan 1 och '+maxIntervalDays+' dagar. Tidigare inställning är kvar.';input.setAttribute('aria-invalid','true');return;
    }
    input.removeAttribute('aria-invalid');persist({kind:'custom',days});
   };
   select.onchange=()=>{
    if(!root.contains(select))return;
    custom.hidden=select.value!=='custom';input.removeAttribute('aria-invalid');
    if(select.value==='custom'){status.textContent='Ange antal dagar. Ditt tidigare val gäller tills ett giltigt antal sparas.';input.focus();return}
    if(!intervalChoices.some(([value])=>value===select.value))return;
    persist(select.value?{kind:select.value}:null);
   };
   input.onchange=commitCustom;
   input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();commitCustom()}};
  });
 }
 function roomEditor(s){return Object.entries(s.rooms).map(([name,data])=>{const tasks=allTasks(data),isCustom=!Object.prototype.hasOwnProperty.call(defaults,name);return `<details class="recipe-card"><summary><strong>${esc(name)}</strong></summary><p class="note">Listan började med några standardförslag. Nu är den din: ta bort sådant du inte behöver och lägg till det som hör hemma hos dig.</p><div>${tasks.length?tasks.map(task=>`<article style="display:flex;gap:8px;align-items:center;margin:8px 0"><label style="display:flex;gap:8px;align-items:center;flex:1;margin:0"><input type="checkbox" data-priority-room="${encodeURIComponent(name)}" data-priority-task="${encodeURIComponent(task)}" ${(data.priority||[]).some(p=>norm(p)===norm(task))?'checked':''}><span>${esc(task)}</span></label><button type="button" class="secondary" data-remove-room-task="${encodeURIComponent(name)}" data-remove-task="${encodeURIComponent(task)}">Ta bort</button></article>${intervalEditor(s,name,task)}`).join(''):'<p class="note">Listan är tom.</p>'}</div><p class="note">⭐ Kryssa i de uppgifter du vill att En sak i taget ska visa först.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><input data-new-room-task="${encodeURIComponent(name)}" style="flex:1;min-width:180px" placeholder="Ny uppgift"><button type="button" class="secondary" data-add-room-task="${encodeURIComponent(name)}">Lägg till</button></div><p class="status" data-room-status="${encodeURIComponent(name)}"></p>${isCustom?`<button type="button" class="secondary" data-remove-room="${encodeURIComponent(name)}">Ta bort rum</button>`:''}</details>`}).join('')}
 function renderStructure(){const root=document.querySelector('#cleaningStructure');if(!root)return;const s=state();root.innerHTML=`<button class="back" data-clean-back>← Mitt hem</button><h2>⚙️ Min hemstruktur</h2><p class="subtitle">Standardlistorna är bara en början. Du kan göra varje rum så enkelt och personligt som du behöver.</p><details class="panel"><summary><strong>📅 Min städvecka →</strong></summary><div style="margin-top:12px">${[1,2,3,4,5,6,0].map(day=>`<label style="display:grid;grid-template-columns:minmax(90px,130px) 1fr;gap:10px;align-items:center;margin:10px 0"><strong>${weekdayName(day)}</strong><select data-schedule-day="${day}">${[...Object.keys(s.rooms),'Vila / valfritt'].map(r=>`<option ${r===(s.schedule[day]||'Vila / valfritt')?'selected':''}>${esc(r)}</option>`).join('')}</select></label>`).join('')}</div></details><details class="panel"><summary><strong>✏️ Mina rum och listor →</strong></summary><div style="margin-top:12px">${roomEditor(s)}<hr><label>Lägg till eget rum<input id="newRoomName" placeholder="t.ex. Tvättstuga"></label><button type="button" class="secondary" id="addRoom">Lägg till rum</button></div></details><details class="panel"><summary><strong>📖 Min städhistorik →</strong></summary><div style="margin-top:12px"><div id="cleanHistory"></div></div></details>`;
  wireIntervals(root);
  root.querySelectorAll('[data-schedule-day]').forEach(sel=>sel.onchange=guard(root,async ()=>{const st=state();st.schedule[sel.dataset.scheduleDay]=sel.value;if(tx)await save(st);else save(st)}));
  root.querySelectorAll('[data-priority-room]').forEach(box=>box.onchange=guard(root,async ()=>{const name=decodeURIComponent(box.dataset.priorityRoom),task=decodeURIComponent(box.dataset.priorityTask),st=state(),p=st.rooms[name].priority||[];st.rooms[name].priority=box.checked?uniqueTasks([...p,task]):p.filter(x=>norm(x)!==norm(task));if(tx)await save(st);else save(st)}));
  root.querySelectorAll('[data-remove-room-task]').forEach(btn=>btn.onclick=guard(root,async ()=>{const name=decodeURIComponent(btn.dataset.removeRoomTask),task=decodeURIComponent(btn.dataset.removeTask),st=state();st.rooms[name].tasks=allTasks(st.rooms[name]).filter(x=>norm(x)!==norm(task));st.rooms[name].priority=(st.rooms[name].priority||[]).filter(x=>norm(x)!==norm(task));forgetTaskSettings(st,name,task);if(tx)await save(st);else save(st);renderStructure()}));
  root.querySelectorAll('[data-remove-room]').forEach(btn=>btn.onclick=guard(root,async ()=>{const name=decodeURIComponent(btn.dataset.removeRoom);if(Object.prototype.hasOwnProperty.call(defaults,name))return;const st=state();if(!st.rooms[name])return;const ok=window.confirm(`Ta bort rummet "${name}"? Historik över sådant du redan gjort sparas.`);if(!ok)return;forgetTaskSettings(st,name);delete st.rooms[name];Object.keys(st.schedule||{}).forEach(day=>{if(st.schedule[day]===name)st.schedule[day]='Vila / valfritt'});if(tx)await save(st);else save(st);renderStructure()}));
  const addTask=guard(root,async btn=>{const name=decodeURIComponent(btn.dataset.addRoomTask),input=root.querySelector(`[data-new-room-task="${encodeURIComponent(name)}"]`),text=input?.value.trim(),st=state();if(!text)return;const status=root.querySelector(`[data-room-status="${encodeURIComponent(name)}"]`);if(allTasks(st.rooms[name]).some(x=>norm(x)===norm(text))){if(status)status.textContent='Den uppgiften finns redan i listan.';return}st.rooms[name].tasks=uniqueTasks([...allTasks(st.rooms[name]),text]);assignNewTask(st,name,text);if(tx)await save(st);else save(st);renderStructure()});
  root.querySelectorAll('[data-add-room-task]').forEach(btn=>btn.onclick=()=>addTask(btn));
  root.querySelectorAll('[data-new-room-task]').forEach(input=>input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();const btn=root.querySelector(`[data-add-room-task="${input.dataset.newRoomTask}"]`);if(btn)addTask(btn)}});
  root.querySelector('#addRoom')?.addEventListener('click',guard(root,async ()=>{const name=root.querySelector('#newRoomName')?.value.trim();if(!name)return;const st=state();if(!own(st.rooms,name)){forgetTaskSettings(st,name);Object.defineProperty(st.rooms,name,{value:{tasks:[],standard:[],custom:[],priority:[]},enumerable:true,writable:true,configurable:true})}if(tx)await save(st);else save(st);renderStructure()}));
 }
 const viewVersions=new WeakMap();
 const viewIds=['cleaningToday','cleaningStep','cleaningStructure','cleaningFinish'];
 function notice(root,message){
  root.querySelector('[data-clean-safe-status]')?.remove();
  const p=document.createElement('p');p.dataset.cleanSafeStatus='1';p.className='status';p.setAttribute('role','status');p.textContent=message;root.prepend(p);
 }
 function failure(root){
  viewVersions.delete(root);
  root.innerHTML='<button class="back" data-clean-back>← Mitt hem</button><section class="panel calm"><p role="status">'+esc(errorText)+'</p><button type="button" class="secondary" data-clean-retry>Försök igen</button></section>';
  root.querySelector('[data-clean-retry]')?.addEventListener('click',()=>refresh(root));
 }
 function safeRender(id,fn){
  return (...args)=>{const root=document.querySelector('#'+id);if(!root)return;
   try{
    if(tx&&id==='cleaningStructure'&&tx.foodPlan()!=='plus'){
     viewVersions.delete(root);
     root.innerHTML='<button class="back" data-clean-back>← Mitt hem</button><section class="panel calm"><p role="status">Min hemstruktur och städhistorik kräver PLUS.</p></section>';
     return;
    }
    viewVersions.set(root,{source:raw(),date:dateKey(),identity:identity(),plan:tx?.foodPlan()});return fn(...args)}catch{failure(root)}
  };
 }
 function refresh(root,message='',newDay=false){
  if(root.id==='cleaningToday')renderTodayView();
  else if(root.id==='cleaningStep'){if(newDay)supportRoom=null;if(!newDay&&root.querySelector('[data-clean-step-reflection]'))renderStepReflection('Du väljer själv om du vill ta med dig något.',supportRoom);else if(supportRoom)renderStepView('',supportRoom);else renderSupportStart()}
  else if(root.id==='cleaningStructure')renderStructure();
  else if(root.id==='cleaningFinish')renderFinish();
  if(message&&viewVersions.has(root))notice(root,message);
 }
 // Keep text in the current, verified view when a write aborts. Rebuild
 // controls from committed data (including checkbox state), then restore
 // only text drafts, never a stale or another account's saved values.
 function cleaningDrafts(root){
  const paths=['#todayCleaningTask','#newRoomName','[data-clean-takeaway-text]'];
  for(const el of root.querySelectorAll('[data-new-room-task]'))paths.push('[data-new-room-task="'+CSS.escape(el.dataset.newRoomTask)+'"]');
  return paths.flatMap(path=>{const el=root.querySelector(path);return el&&el.value?[{path,text:el.value}]:[]});
 }
 function restoreCleaningDrafts(root,drafts){
  for(const {path,text} of drafts){
   const el=root.querySelector(path);if(!el)continue;
   el.value=text;
   for(let node=el.parentElement;node&&node!==root;node=node.parentElement)if(node.tagName==='DETAILS')node.open=true;
  }
 }
 function guard(root,fn,key=null){
  const token=viewVersions.get(root);
  return async (...args)=>{
   if(tx&&writeContext){notice(root,'En ändring sparas redan. Försök igen när den är klar.');return;}
   if(!token||viewVersions.get(root)!==token)return;
   const drafts=tx?cleaningDrafts(root):[];
   try{
    if((key&&key!==dateKey())||token.source!==raw()||tx&&token.identity!==identity()){refresh(root,staleText,!!key&&key!==dateKey());return}
    writeContext={source:token.source,key,scope:root.id==='cleaningStructure'?(key?'daily':'history'):'daily'};
    if(root.id==='cleaningStructure'&&!root.querySelector('[data-clean-history-simple-editor]'))writeContext.scope='structure';
    await fn(...args);
    if(viewVersions.get(root)===token&&writeContext.savedSource!==undefined)token.source=writeContext.savedSource;
   }catch(e){if(tx&&(!tx.ready()||token.identity!==identity()))failure(root);else if(e?.message===staleText||e?.code==='stale')refresh(root,staleText,!!key&&key!==dateKey());else if(tx){
    if(e?.code==='food-entitlement'){refresh(root);notice(root,'PLUS-behörigheten har ändrats. Ändringen sparades inte.')}
    else{refresh(root,'Ändringen kunde inte sparas. Tidigare sparade uppgifter är kvar.');
     if(tx.ready()&&token.identity===identity()&&token.source===raw()&&token.date===dateKey()&&viewVersions.has(root))restoreCleaningDrafts(root,drafts);}
   }else failure(root)}
   finally{writeContext=null;if(tx)refreshActive()}
  };
 }
 renderTodayView=safeRender('cleaningToday',renderTodayView);
 renderSupportStart=safeRender('cleaningStep',renderSupportStart);
 renderStepView=safeRender('cleaningStep',renderStepView);
 renderStepChoice=safeRender('cleaningStep',renderStepChoice);
 renderStepReflection=safeRender('cleaningStep',renderStepReflection);
 renderStructure=safeRender('cleaningStructure',renderStructure);
 renderFinish=safeRender('cleaningFinish',renderFinish);
 let renderedIdentity=identity();
 function refreshActive(){
  if(tx){
   const next=tx.ready()?identity():null;
   if(next!==renderedIdentity){
    renderedIdentity=next;chosenTodayRoom=null;waitingView=null;supportRoom=null;recoveryDay=null;recoverySelected.clear();
    for(const id of viewIds){const el=document.querySelector('#'+id);if(el){viewVersions.delete(el);el.replaceChildren();if(!next)failure(el)}}
   }
   if(tx.ready()&&tx.foodPlan()!=='plus'){const structure=document.querySelector('#cleaningStructure');if(structure&&viewVersions.has(structure))renderStructure()}
   if(writeContext)return;
  }
  const root=viewIds.map(id=>document.querySelector('#'+id+'.active-view')).find(Boolean);if(!root)return;
  try{const v=viewVersions.get(root),newDay=!!v&&root.id!=='cleaningStructure'&&v.date!==dateKey();if(!v||v.source!==raw()||newDay||tx&&v.plan!==tx.foodPlan())refresh(root,'Städvyn är uppdaterad. Eventuella osparade ändringar behöver göras om.',newDay)}catch{failure(root)}
 }
 function build(){viewIds.forEach(ensureView);renderTodayView();renderSupportStart();renderStructure()}
 function wire(){
  document.addEventListener('click',e=>{if(e.target.closest('[data-clean-back]')){e.preventDefault();show('homeHub')}},true);
  document.addEventListener('malix-cloud-updated',refreshActive);
  if(tx)document.addEventListener('malix-transactional-updated',refreshActive);
  window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null)refreshActive()});
  window.addEventListener('focus',refreshActive);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refreshActive()});
  setInterval(refreshActive,30000);
 }
 window.malixOpenCleaning=id=>{if(!viewIds.includes(id))return;if(id==='cleaningFinish'){openFinish();return}viewIds.forEach(ensureView);if(id==='cleaningStep'){supportRoom=null;renderSupportStart();show(id);return}if(id==='cleaningToday'){chosenTodayRoom=null;waitingView=null;const old=document.querySelector('#cleaningToday [data-clean-group="wait"]');if(old)old.open=false}refresh(document.querySelector('#'+id));show(id)};
 build();wire();
})();