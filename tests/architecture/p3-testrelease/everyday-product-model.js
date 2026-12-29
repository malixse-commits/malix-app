/* PRODUKT-02: isolated P3 data projection. No access to network or storage. */
(function(root,factory){
 const model=factory();
 if(typeof module==='object'&&module.exports)module.exports=model;
 else Object.defineProperty(root,'MalixProduct02Model',{value:model,writable:false});
})(typeof window==='object'?window:globalThis,function(){
 'use strict';
 const KEY='malix-product02-rewards-v1';
 const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const list=v=>Array.isArray(v)?v.filter(obj):[];
 const txt=v=>typeof v==='string'?v.trim():'';
 const dateKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
 const valid=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&dateKey(new Date(d+'T12:00:00'))===d;
 function date(v){if(valid(v))return v;if(typeof v!=='string'||!v)return null;const t=new Date(v);return Number.isFinite(t.getTime())?dateKey(t):null}
 const shift=(d,n)=>{const t=new Date(d+'T12:00:00');t.setDate(t.getDate()+n);return dateKey(t)};
 function range(d,mode){if(!valid(d))throw Error('Ogiltigt datum');if(mode==='day')return [d,d];const t=new Date(d+'T12:00:00');if(mode==='week'){const start=shift(d,-(t.getDay()+6)%7);return [start,shift(start,6)]}if(mode==='month')return [d.slice(0,7)+'-01',dateKey(new Date(t.getFullYear(),t.getMonth()+1,0,12))];throw Error('Ogiltig period')}
 const sources={
  time:['malix-my-time-v1',[]],food:['malix-meals',[]],water:['malix-water-v1',{}],
  clean:['malix-cleaning-square-v2',{}],compass:['malix-inner-compass-v1',{}],
  compassDay:['malix-daily-compass-v2',{}],presence:['malix-presence-done-v1',[]],
  presenceReflection:['malix-presence-reflections-v1',[]],care:['malix-self-care-v1',[]],
  sleep:['malix-sleep-reflection-v1',[]],day:['malix-my-day-v1',{}],legacy:['malix-reflection-diary-v2',{}]
 };
 function decode(raw,k,f){if(!obj(raw))throw Error('Ogiltiga uppgifter');if(!Object.hasOwn(raw,k))return f;const v=JSON.parse(raw[k]);if(Array.isArray(f)?!Array.isArray(v):!obj(v))throw Error('Uppgifter kunde inte läsas');return v}
 function history(raw,describe){
  const s=Object.fromEntries(Object.entries(sources).map(([k,[key,f]])=>[k,decode(raw,key,f)])),days=new Map();
  function add(d,area,title,detail='',amount=1){if(!valid(d)||!txt(title)||!Number.isFinite(amount)||amount<=0)return;const entries=days.get(d)||[];entries.push({area,title,detail:txt(detail),amount});days.set(d,entries)}
  for(const x of list(s.time))if(x.type==='event')add(x.date,'Tid',txt(x.title)||'Sparad fyrkant',[txt(x.start),txt(x.end)].filter(Boolean).join(' – '));
  for(const x of list(s.food))add(date(x.date),'Mat',txt(x.food)||'Sparad måltid',[txt(x.meal),txt(x.portion)].filter(Boolean).join(' · '));
  for(const [d,ml] of Object.entries(s.water))if(Number.isSafeInteger(ml)&&ml>0)add(d,'Vatten',ml.toLocaleString('sv-SE')+' ml','',ml);
  for(const [d,rows] of Object.entries(s.clean.done||{}))if(obj(rows))for(const [id,done] of Object.entries(rows))if(done===true){let name=describe?.(s.clean,id)?.task;if(!name&&id.startsWith('Dagens egna::'))name=list(s.clean.dailyTasks?.[d]).find(x=>String(x.id)===id.slice('Dagens egna::'.length))?.text;if(!name&&id.includes('::')&&!id.startsWith('Dagens egna::'))name=id.split('::').slice(1).join('::');add(d,'Mitt hem',txt(name)||'Sparad städuppgift')}
  for(const [d,rows] of Object.entries(s.clean.activityLog||{}))for(const x of list(rows))if(txt(x.text))add(d,'Mitt hem',txt(x.text),txt(x.room));
  for(const [d,r] of Object.entries(s.clean.reflections||{}))if(obj(r)){const detail=[r.feeling,r.energy,r.extra,r.note].filter(txt).join(' · ');if(detail)add(d,'Mitt hem','Städreflektion',detail)}
  for(const [d,v] of Object.entries(s.compass)){for(const x of (obj(v)?[v]:list(v))){const label={green:'Grön – trygghet och ro',blue:'Blå – driv och utforskande',red:'Röd – hot och skydd'}[x.circle];if(label||[x.why,x.notice,x.need,x.compassion,x.takeaway].some(txt))add(d,'Inre kompass',label||'Avstämning',[x.why,x.notice,x.need,x.compassion,x.takeaway].filter(txt).join(' · '))}}
  for(const [d,x] of Object.entries(s.compassDay))if(obj(x)&&[x.noticedToday,x.takeWithMe].some(txt))add(d,'Inre kompass','Dagens reflektion',[x.noticedToday,x.takeWithMe].filter(txt).join(' · '));
  for(const x of list(s.presence))add(valid(x.localDate)?x.localDate:date(x.date),'Närvaro',txt(x.exercise)||'En stund av närvaro');
  for(const x of list(s.presenceReflection))add(date(x.date),'Närvaro',txt(x.exercise)||'Reflektion om närvaro',[x.feel,x.notice,x.feeling].filter(txt).join(' · '));
  for(const x of list(s.care))add(date(x.date),'Omsorg',txt(x.type)||'Egen omsorg',[x.text,x.extra].filter(txt).join(' · '));
  for(const x of list(s.sleep))add(date(x.date),'Sömn','Morgonreflektion',[x.wake,x.night,x.body,x.dreamText,x.need].filter(txt).join(' · '));
  const reflections=new Set([...Object.keys(s.day),...Object.keys(s.legacy)]);
  for(const d of reflections){const x=obj(s.day[d])?s.day[d]:{},old=obj(s.legacy[d])?s.legacy[d]:{};
   const detail=['good','different','need','keep','diary'].map(k=>txt(x[k])||txt(old[k])).filter(Boolean).join(' · ');if(detail)add(d,'Reflektion','Dagens återblick',detail);
   if(obj(x.foodReflection)){const f=Object.values(x.foodReflection).filter(txt).join(' · ');if(f)add(d,'Mat','Min matstund',f)}
  }
  return [...days].sort(([a],[b])=>b.localeCompare(a)).map(([date,entries])=>({date,entries}));
 }
 function ledger(raw){const v=decode(raw,KEY,{});if(!Object.hasOwn(raw,KEY))return {dates:[],registrations:0};if(!Array.isArray(v.dates)||!v.dates.every(valid)||new Set(v.dates).size!==v.dates.length||!Number.isSafeInteger(v.registrations)||v.registrations<v.dates.length)throw Error('Mynthistoriken kunde inte läsas');return v}
 function rewards(raw,today){const v=ledger(raw),months={};for(const d of v.dates)if(d<=today)months[d.slice(0,7)]=(months[d.slice(0,7)]||0)+1;const trophies=[];for(const m of Object.keys(months).sort().reverse())for(const [n,kind,label] of [[7,'bronze','Bronspokal'],[14,'bronze','Bronspokal'],[21,'silver','Silverpokal'],[28,'gold','Guldpokal']])if(months[m]>=n)trophies.push({month:m,days:n,kind,label});return {coins:months[today.slice(0,7)]||0,trophies,registrations:v.registrations}}
 // Small prototype scope: additions to dated, current-day everyday records.
 // No automatic historical backfill, no lives/spending, no reward for sync/edits.
 // Unsettled backdating/deletion policy is not implemented. Existing earned
 // dates remain in the synthetic ledger. Nothing in history is modified.
 function record(before,after,today){
  if(!valid(today))throw Error('Ogiltig dag');
  const amounts=raw=>{const out={};for(const e of history(raw).find(x=>x.date===today)?.entries||[])out[e.area]=(out[e.area]||0)+e.amount;return out};
  const a=amounts(before),b=amounts(after);
  if(!Object.entries(b).some(([k,n])=>n>(a[k]||0)))return after;
  const v=ledger(before);return {...after,[KEY]:JSON.stringify({dates:[...new Set([...v.dates,today])].sort(),registrations:v.registrations+1})};
 }
 return Object.freeze({KEY,dateKey,valid,range,shift,history,ledger,rewards,record});
});
