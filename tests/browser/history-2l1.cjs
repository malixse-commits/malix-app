const {chromium}=require('@playwright/test');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch();
 try {
  const page=await browser.newPage();
  await page.route('**/*',r=>r.abort());
  await page.route('https://fixture.invalid/',r=>r.fulfill({contentType:'text/html',body:'<html></html>'})); await page.goto('https://fixture.invalid/');
  await page.setContent('<main><section id="cleaningStructure"><div id="cleanHistory"></div></section></main>');
  await page.evaluate(()=>{
   const state={rooms:{Kök:[],Hall:[]},schedule:{0:'Kök',1:'Kök',2:'Kök',3:'Kök',4:'Kök',5:'Kök',6:'Kök'},done:{},dailyTasks:{},activityLog:{},reflections:{},unknown:{keep:true}};
   for(let i=1;i<=35;i++){
    const date=new Date(Date.UTC(2026,0,i)).toISOString().slice(0,10);
    state.done[date]={'Kök::Disk':true,'Hall::Golv':true,'Gammalt rum::Damm':true,'Dagens egna::a':true,'unknown-id':true};
    state.dailyTasks[date]=[{id:'a',text:'Egen uppgift'}];
    state.activityLog[date]=[{room:'Äldre rum',text:'Fritext',unknown:123}];
    state.reflections[date]={note:'Reflektion',unknown:'keep'};
   }
   localStorage.setItem('synthetic',JSON.stringify(state));
   window.original=localStorage.getItem('synthetic');
   window.writes=0;
   window.malixAccountDataReady=()=>true;
   localStorage.setItem('malixLocalOwnerV1','synthetic-A');const versions=new WeakMap();window.malixCleaningData={raw:()=>localStorage.getItem('synthetic'),read:()=>{const raw=localStorage.getItem('synthetic'),s=JSON.parse(raw);versions.set(s,raw);return s},sourceOf:s=>versions.get(s),save:()=>{window.writes++;throw Error('Unexpected write')},describeCompletion:()=>null,takeawayLines:()=>[],hasReflectionContent:()=>true,hasLegacyReflection:()=>true};
  });
  await page.addScriptTag({path:path.resolve('cleaning-reflection-history-edit.js')});
  await page.locator('[data-history-page]').first().waitFor();
  await page.locator('[data-clean-other-history] summary').click();
  const keys=['room:Kök','room:Hall','room:Gammalt rum','daily','ambiguous','legacy','reflections'];
  for(const key of keys){
   const section=page.locator('[data-history-page="'+key+'"]');
   assert.equal(await section.locator('[data-history-date]').count(),14,key);
   const button=section.getByRole('button',{name:'Visa äldre historik'});
   await button.focus(); await page.keyboard.press('Enter');
   assert.equal(await section.locator('[data-history-date]').count(),28,key);
   assert.equal(await page.evaluate(()=>document.activeElement.dataset.historyDate),await section.locator('[data-history-date]').nth(14).getAttribute('data-history-date'));
   await button.focus(); await page.keyboard.press('Space');
   const dates=await section.locator('[data-history-date]').evaluateAll(els=>els.map(e=>e.dataset.historyDate));
   assert.equal(dates.length,35,key);assert.equal(new Set(dates).size,35);assert.deepEqual(dates,[...dates].sort().reverse());
   assert.equal(await section.locator('[data-history-more]').isDisabled(),true);
   assert.equal(await page.locator('[data-clean-other-history]').evaluate(e=>e.open),true);
   console.log('PASS',key,'14 -> 28 -> 35, order, keyboard, focus, no duplicate dates');
  }
  assert.equal(await page.locator('[data-clean-reflection-date] [data-clean-history-edit]').count(),35);
  assert.equal(await page.evaluate(()=>window.writes),0);
  assert.equal(await page.evaluate(()=>localStorage.getItem('synthetic')===window.original),true);
  console.log('PASS exact persisted synthetic data unchanged; reflection edit controls preserved');
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
