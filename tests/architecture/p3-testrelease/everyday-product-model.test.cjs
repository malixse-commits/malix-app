'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const m=require('./everyday-product-model.js');
const raw=(k,v)=>({[k]:JSON.stringify(v)});
const day='2026-12-29';
test('history collects existing sources separately, preserves text and reads only',()=>{
 const fixture={
  ...raw('malix-my-time-v1',[{type:'event',title:'Läsa',date:day},{type:'template',title:'Mall',date:day}]),
  ...raw('malix-meals',[{food:'Soppa',date:day+'T12:00:00Z'}]),
  ...raw('malix-water-v1',{[day]:350}),
  ...raw('malix-cleaning-square-v2',{done:{[day]:{'Kök::Disk':true,'Kök::Ej klar':false}}}),
  ...raw('malix-inner-compass-v1',{[day]:[{circle:'green',why:'Lugn'}]}),
  ...raw('malix-presence-done-v1',[{localDate:day,exercise:'Tre andetag'}]),
  ...raw('malix-self-care-v1',[{date:day,type:'Vila',text:'En stund'}]),
  ...raw('malix-sleep-reflection-v1',[{date:day,wake:'Utvilad'}]),
  ...raw('malix-my-day-v1',{[day]:{good:'<b>Min text</b>'}}),
  ...raw('malix-reflection-diary-v2',{'2026-11-29':{good:'Äldre text'}})
 };
 const copy=structuredClone(fixture);const h=m.history(fixture);
 assert.equal(h[0].entries.length,9);assert.equal(h[1].entries[0].detail,'Äldre text');
 assert.ok(h[0].entries.some(x=>x.detail==='<b>Min text</b>'));assert.equal(h[0].entries.find(x=>x.area==='Vatten').amount,350);assert.deepEqual(fixture,copy);
 assert.deepEqual(m.range(day,'day'),[day,day]);assert.deepEqual(m.range(day,'week'),['2026-12-28','2027-01-03']);assert.deepEqual(m.range(day,'month'),['2026-12-01','2026-12-31']);
});
test('one coin per day, each positive current-day save counts once, no initial backfill',()=>{
 const original=raw('malix-water-v1',{'2026-12-01':200});
 assert.equal(m.rewards(original,day).coins,0);
 const a={...original,...raw('malix-water-v1',{[day]:200,'2026-12-01':200})};
 const b=m.record(original,a,day);assert.equal(m.rewards(b,day).coins,1);assert.equal(m.ledger(b).registrations,1);
 const c=m.record(b,{...b,...raw('malix-water-v1',{[day]:400,'2026-12-01':200})},day);
 assert.equal(m.rewards(c,day).coins,1);assert.equal(m.ledger(c).registrations,2);
 assert.deepEqual(m.record(c,c,day),c);assert.equal(m.rewards({},day).coins,0);
 const backdated={...c,...raw('malix-water-v1',{[day]:400,'2026-12-01':300})};assert.deepEqual(m.record(c,backdated,day),backdated);
});
test('nonconsecutive days, two bronzes, silver and gold retained across months',()=>{
 let state={};const days=Array.from({length:28},(_,i)=>'2026-12-'+String(i+1+(i>=6?1:0)+(i>=13?1:0)).padStart(2,'0'));
 for(let i=0;i<days.length;i++){const d=days[i],water=JSON.parse(state['malix-water-v1']||'{}');water[d]=200;state=m.record(state,{...state,...raw('malix-water-v1',water)},d);if([6,13,20,27].includes(i))assert.equal(m.rewards(state,d).trophies.length,(i+1)/7)}
 assert.deepEqual(m.rewards(state,'2026-12-31').trophies.map(t=>t.kind),['bronze','bronze','silver','gold']);
 assert.equal(m.rewards(state,'2027-01-01').coins,0);assert.equal(m.rewards(state,'2027-01-01').trophies.length,4);
 assert.equal(m.rewards({},day).trophies.length,0);
});
test('invalid reward/history cannot be interpreted as valid or overwrite sources',()=>{
 assert.throws(()=>m.ledger(raw(m.KEY,{dates:[day,day],registrations:2})));
 assert.throws(()=>m.history({'malix-water-v1':'broken'}));
 const a=raw('malix-water-v1',{[day]:200});const b=m.record({},a,day);assert.equal(b['malix-water-v1'],a['malix-water-v1']);
 const reduced={...b,...raw('malix-water-v1',{[day]:0})};assert.deepEqual(m.record(b,reduced,day),reduced);
});
