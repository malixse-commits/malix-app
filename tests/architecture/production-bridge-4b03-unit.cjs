// Connection validation only; mocked psql, no network/DB access.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(path.join(__dirname,'transition-gateway-4b6.cjs'),'utf8'),mod={exports:{}},calls=[];
vm.runInNewContext(src,{require:n=>n==='node:child_process'?{spawnSync:(cmd,args,opts)=>{calls.push({cmd,args,opts});return {status:0,stdout:JSON.stringify('a'.repeat(64))}}}:require(n),module:mod,URL,Buffer,process:{env:{PATH:'/fake',PGHOST:'external.invalid',PGOPTIONS:'-c role=postgres'}}});
const valid='postgresql://malix_4b03_bridge:synthetic@127.0.0.1:54322/postgres',args={api:'http://127.0.0.1:54321',anon:'synthetic',db:valid,merge:()=>{},restricted:true};
for(const db of [valid+'?host=external.invalid',valid+'?service=other',valid+'#fragment',valid.replace('127.0.0.1','external.invalid'),valid.replace('/postgres','/other'),valid.replace('malix_4b03_bridge','postgres')]){
 assert.throws(()=>mod.exports.gateway({...args,db}),/local-only/);assert.equal(calls.length,0);
}
assert.throws(()=>mod.exports.gateway({...args,api:args.api+'/other'}),/local-only/);assert.equal(calls.length,0);
mod.exports.gateway(args);assert.equal(calls.length,1);assert.equal(calls[0].cmd,'psql');assert.equal(calls[0].opts.env.PGHOST,undefined);assert.equal(calls[0].opts.env.PGOPTIONS,undefined);assert.equal(calls[0].opts.env.PGCONNECT_TIMEOUT,'5');
console.log('TRANSITION-4B-03 UNIT PASS invalid DSNs rejected before psql and inherited libpq settings stripped');
