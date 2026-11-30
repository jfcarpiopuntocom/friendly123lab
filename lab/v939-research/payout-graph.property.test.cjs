'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const R=require('../../docs/core/payout-ledger.js');
const old=new Function('module','globalThis',execFileSync('git',['show','9d45dd77b9530982e54fa27cb7ed85cabcc57cc3:docs/core/payout-ledger.js'],{encoding:'utf8'})+';return module.exports;')({exports:{}},{});
const fixture={status:'paid',payeeId:'p',locationId:'r',period:'2026-11',method:'efectivo',amountCents:100,items:[{kind:'sale',sourceId:'s',payeeId:'p',amountCents:100}]};
function rng(){let x=939;return n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n}}
test('3500 receipt graphs preserve original canonical representatives, conflict evidence and ordering',()=>{
 const r=rng(),ids=['a','b','c','é','e\u0301','__proto__','constructor','z','',null,0,1,'1'];
 for(let i=0;i<3500;i++){
 const list=Array.from({length:r(60)},()=>{const amountCents=100+r(3);return {...fixture,id:ids[r(ids.length)],opId:ids[r(ids.length)],amountCents,items:[{...fixture.items[0],amountCents}],note:['é','e\u0301','x'][r(3)]}});
 const prior=r(2)?old.mergePaymentEvidence(list.slice(0,r(list.length+1))).conflicts:[];
 assert.deepEqual(R.mergePaymentEvidence(list,prior),old.mergePaymentEvidence(list,prior),'seed '+i);
 }
});
test('large distinct receipts and one collision match the original projection',()=>{
 const data=Array.from({length:2000},(_,i)=>({...fixture,id:'id'+i,opId:'op'+i,items:[{...fixture.items[0],sourceId:'s'+i}]}));
 for(const records of [data,[...data,{...data[0],amountCents:200,items:[{...data[0].items[0],amountCents:200}]}]])assert.deepEqual(R.mergePaymentEvidence(records),old.mergePaymentEvidence(records));
});
test('transitive conflict is retained in one-shot merge',()=>{
 const a={...fixture,id:'a',opId:'x'},b={...fixture,id:'b',opId:'x'},c={...fixture,id:'b',opId:'y',amountCents:200,items:[{...fixture.items[0],amountCents:200}]};
 for(const list of [[a,b,c],[a,c,b],[c,b,a],[b,a,c]]){
 const merged=R.mergePaymentEvidence(list);
 assert.equal(merged.conflicts.length,1);
 assert.equal(R.verifiedPayouts(merged.payouts,merged.conflicts).length,0);
 assert.deepEqual(merged,old.mergePaymentEvidence(list));
 }
});
