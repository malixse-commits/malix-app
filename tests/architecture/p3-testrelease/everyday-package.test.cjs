'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {packageEveryday,SOURCE}=require('./everyday-package.cjs');
const root=process.env.MALIX_PACKAGE_ROOT||path.resolve(__dirname,'../../..');
test('verified source package retains original views and ordered modules; no activation',()=>{
 const release=packageEveryday(root);
 assert.equal(release.manifest.source,SOURCE);
 assert.equal(release.manifest.activation,false);
 assert.equal(release.manifest.modules.length,55);
 assert.equal(release.manifest.imports.length,3);
 const html=release.read('everyday-template.txt').toString();
 for(const id of ['home','foodLog'])assert.ok(html.includes('id="'+id+'"'));
 assert.doesNotMatch(html,/<script\b/i);
 assert.ok(release.read('storage-transaction.js'));
 assert.ok(release.read('water-tracker.js'));
 assert.ok(release.read('styles.css'));
});
test('production configuration and legacy coordinator are not packaged',()=>{
 const release=packageEveryday(root);
 for(const name of ['cloud-config.js','cloud-sync.js','index.html','profile-release.js','profile-sdk.js','supabase-schema.sql'])assert.equal(release.read(name),null);
 assert.ok(!Object.hasOwn(release.manifest.files,'cloud-sync.js'));
});
test('verified bytes cannot be altered through consumer copies',()=>{
 const release=packageEveryday(root);
 const content=release.read('water-tracker.js'),copy=Buffer.from(content);
 content.fill(0);
 assert.deepEqual(release.read('water-tracker.js'),copy);
});
test('mixed or incomplete release stops without returning package',()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'p3-package-'));
 try{
  for(const name of ['profile-release-manifest.json','index.html','styles.css'])fs.copyFileSync(path.join(root,name),path.join(temp,name));
  assert.throws(()=>packageEveryday(temp));
  fs.appendFileSync(path.join(temp,'index.html'),'<!-- changed -->');
  assert.throws(()=>packageEveryday(temp),/integrity mismatch: index.html/);
 }finally{fs.rmSync(temp,{recursive:true,force:true})}
});
