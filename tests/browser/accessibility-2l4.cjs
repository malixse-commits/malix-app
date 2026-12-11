const {chromium}=require('@playwright/test');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch();
 try{
  for(const [width,scale] of [[320,1],[390,1],[320,2],[390,2]]){
   const p=await browser.newPage({viewport:{width,height:900}});
   await p.route('**/*',r=>r.abort());
   await p.route('https://fixture.invalid/',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="sv"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Mitt hem test</title><body class="calm-ready"><main></main></body></html>'}));
   await p.goto('https://fixture.invalid/');
   await p.addStyleTag({path:path.resolve('styles.css')});
   if(scale===2)await p.addStyleTag({content:'html{font-size:200%} #cleaningToday,#cleaningStep,#cleaningStructure,#cleaningFinish{font-size:1rem}'});
   await p.evaluate(()=>{
    const d='2026-10-10', key='malix-cleaning-square-v2',task='Plocka undan';
    const fixture={rooms:{Kök:{tasks:[task,'En mycket lång uppgift med ord som behöver kunna radbrytas'],priority:[task]}},schedule:{0:'Kök',1:'Kök',2:'Kök',3:'Kök',4:'Kök',5:'Kök',6:'Kök'},done:{[d]:{'Kök::Plocka undan':true}},dailyTasks:{},activityLog:{[d]:[{text:'En längre fritextregistrering som behöver kunna radbrytas även på en smal skärm.'}]},reflections:{[d]:{note:'En reflektion'}}};
    for(let i=1;i<=20;i++)fixture.done['2026-09-'+String(i).padStart(2,'0')]={'Kök::Plocka undan':true};
    localStorage.setItem(key,JSON.stringify(fixture));localStorage.setItem('malixLocalOwnerV1','synthetic-A');window.malixAccountDataReady=()=>true;
   });
   await p.addScriptTag({path:path.resolve('cleaning-square.js')});
   await p.addScriptTag({path:path.resolve('cleaning-reflection-history-edit.js')});
   await p.evaluate(()=>window.malixOpenCleaning('cleaningToday'));
   const task=p.locator('#cleaningToday [data-clean-task]').first();
   await task.waitFor({state:'attached'});
   const group=task.locator('xpath=ancestor::details[1]');if(await group.count())await group.evaluate(e=>e.open=true);
   await task.waitFor({state:'visible'});
   const size=await task.boundingBox();assert.ok(size.width>=27&&size.height>=27);
   const label=task.locator('..');assert.ok((await label.boundingBox()).height>=44);
   assert.ok(await task.getAttribute('type')==='checkbox');
   await task.focus();const outline=await task.evaluate(e=>({style:getComputedStyle(e).outlineStyle,width:parseFloat(getComputedStyle(e).outlineWidth)}));assert.equal(outline.style,'solid');assert.ok(outline.width>=3);
   const before=await task.isChecked();await p.keyboard.press('Space');assert.notEqual(await task.isChecked(),before);
   const overflow=async(name)=>{const v=await p.evaluate(()=>({w:document.documentElement.clientWidth,s:document.documentElement.scrollWidth}));assert.ok(v.s<=v.w+1,name+' '+JSON.stringify(v));};
   await overflow('today');
   await p.evaluate(()=>window.malixOpenCleaning('cleaningStructure'));
   await p.locator('#cleaningStructure details').filter({hasText:'Min städhistorik'}).first().locator('summary').first().click();
   await p.locator('[data-history-more]').first().waitFor({state:'visible'});
   await p.locator('[data-history-more]').first().focus();await p.keyboard.press('Enter');
   assert.ok(await p.evaluate(()=>document.activeElement.hasAttribute('data-history-date')));
   const correct=p.locator('[data-history-date="2026-10-10"] [data-history-correct]').first();
   assert.match(await correct.getAttribute('aria-label'),/2026-10-10/);
   await correct.click();
   assert.ok(await p.evaluate(()=>document.activeElement.matches('[data-clean-unmarked-history] summary')));
   const unmarked=p.locator('[data-clean-unmarked-history] summary');await unmarked.click();
   await p.locator('[data-history-date="2026-10-10"] [data-history-correct]').click();
   assert.ok(await p.evaluate(()=>document.activeElement.hasAttribute('data-history-correct')));
   const outer=p.locator('[data-clean-other-history]');if(!await outer.evaluate(e=>e.open))await outer.locator('summary').first().click();
   const remove=p.locator('[data-legacy-remove]').first();await remove.click();assert.ok(await p.evaluate(()=>document.activeElement.hasAttribute('data-legacy-cancel')));
   await p.keyboard.press('Enter');assert.ok(await p.evaluate(()=>document.activeElement.hasAttribute('data-legacy-remove')));
   await remove.click();await p.locator('[data-legacy-confirm]').click();
   assert.ok(await p.evaluate(()=>document.activeElement.matches('[data-clean-other-history] summary,[data-clean-legacy-history] h3')));
   await overflow('history');
   await p.locator('#cleaningStructure > details').first().evaluate(e=>e.open=true);
   await p.locator('#cleaningStructure > details').nth(1).evaluate(e=>e.open=true);
   await p.locator('#cleaningStructure > details').nth(1).locator('details.recipe-card').first().evaluate(e=>e.open=true);
   await overflow('structure');
   console.log('PASS viewport',width,'root text scale',scale,'checkbox target, keyboard, history focus and no page overflow');
   await p.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
