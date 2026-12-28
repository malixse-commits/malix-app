'use strict';
// Build-time only. This module has no HTTP routes and does not start the app.
// Preserve the approved loopback startup and never package its cloud coordinator.
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const SOURCE='2fff4d00a8fb0a924c1f25d2153c41701fbc88a2';
const GENERATION='p3-everyday-package-v1';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const fixed={
 'profile-release-manifest.json':'d57663826c6f64a26f0f39f58af936616b1a439293df55bc78f30a7162d7d8f0',
 'index.html':'441bd252f6d501296138c531a7bb5a9af60f7563245066f222374227e8f76542',
 'styles.css':'04588b3664c0087359e08983496f99136f51ecedf7ddcf4faa3cf57136186dcd'
};
const check=(condition,message)=>{if(!condition)throw Error(message)};
function packageEveryday(root){
 const read=(name,expected)=>{
  check(/^[a-z0-9-]+\.(?:js|json|html|css)$/.test(name),'invalid file name');
  const file=path.join(root,name);
  check(fs.lstatSync(file).isFile(),'not a regular file: '+name);
  const bytes=fs.readFileSync(file);
  check(digest(bytes)===expected,'integrity mismatch: '+name);
  return bytes;
 };
 const manifest=JSON.parse(read('profile-release-manifest.json',fixed['profile-release-manifest.json']));
 check(manifest.generation==='idb-4b-transition-04-09-v1','unexpected source generation');
 const names=['storage-transaction.js','cloud-sync.js',...manifest.modules,...manifest.imports];
 check(names.length===new Set(names).size&&names.length===Object.keys(manifest.files).length,'invalid source inventory');
 const original=read('index.html',fixed['index.html']).toString('utf8');
 const bytes=new Map();
 for(const name of names){
  const payload=read(name,manifest.files[name]);
  if(name!=='cloud-sync.js')bytes.set(name,payload);
 }
 bytes.set('styles.css',read('styles.css',fixed['styles.css']));
 // Strip only the exact, hash-verified legacy startup script tags. Do not
 // execute any of their replacements before a separately reviewed coordinator.
 const scripts=[];
 const template=original.replace(/<script src="([^"]+)"><\/script>/g,(_,src)=>{scripts.push(src.split('?')[0]);return ''});
 const expected=[...manifest.modules.slice(0,24),'cloud-config.js','https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2','cloud-sync.js',...manifest.modules.slice(24)];
 check(JSON.stringify(scripts)===JSON.stringify(expected),'unexpected startup sequence');
 check(!/<script\b/i.test(template),'remaining startup script');
 // No network fetching or file serving from this module. The template is
 // deliberately kept inert, not returned as an executable document.
 bytes.set('everyday-template.txt',Buffer.from(template.replace('styles.css?v=20261215-3i-b','styles.css')));
 const files=Object.fromEntries([...bytes].map(([name,value])=>[name,digest(value)]));
 return Object.freeze({manifest:Object.freeze({generation:GENERATION,source:SOURCE,sourceGeneration:manifest.generation,
  activation:false,modules:Object.freeze([...manifest.modules]),imports:Object.freeze([...manifest.imports]),files:Object.freeze(files)}),
  // Each consumer receives a copy; cannot mutate the verified bytes.
  read(name){return bytes.has(name)?Buffer.from(bytes.get(name)):null}});
}
module.exports={packageEveryday,GENERATION,SOURCE};
