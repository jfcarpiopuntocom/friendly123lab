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

test('1500 legacy-flag, reversal and hold histories keep complete obligation projection',()=>{
 const r=rng();
 for(let i=0;i<1500;i++){
 const sales=Array.from({length:r(25)},(_,j)=>({id:'s'+j,ubicacionId:'r',promotoraId:'p',fecha:'2026-11-01',split:{montoComisionSocio:1+r(10)},liquidada:r(2)===0,anulada:r(9)===0,direccionComision:r(7)===0?'asociadoPaga':'casaPaga'}));
 const payouts=sales.flatMap((v,j)=>r(3)?[{...fixture,id:'p'+j,opId:'op'+j,items:[{...fixture.items[0],sourceId:v.id}]}]:[]);
 for(const p of payouts.slice())if(r(4)===0)payouts.push({...p,id:'rev'+p.id,opId:'rev'+p.opId,reversalOf:p.id});
 const input={sales,payouts,locations:[{id:'r',promotoraId:'p'}],month:'2026-11',holdDays:r(2)?7:0,asOf:'2026-11-04T00:00:00Z'};
 assert.deepEqual(R.buildObligations(input),old.buildObligations(input),'history '+i);
 assert.deepEqual(R.balancesByPayee(input),old.balancesByPayee(input),'balance '+i);
 }
});
test('historical audit: generated partial payments conserve due, retry idempotence and reject excess',()=>{
 const r=rng();
 for(let i=0;i<1000;i++){
 const due=1+r(50000),amount=1+r(due);
 const input={sales:[{id:'s',fecha:'2026-11-01',ubicacionId:'r',promotoraId:'p',split:{montoComisionSocio:due/100}}],locations:[{id:'r',promotoraId:'p'}],payouts:[],month:'2026-11',locationId:'r',payeeId:'p',id:'p',opId:'unique',amountCents:amount,method:'efectivo'};
 const planned=R.planPayout(input);assert.ok(planned.payout,JSON.stringify(planned));
 const next={...input,payouts:[planned.payout]};
 assert.equal(R.balancesByPayee(next)[0].dueCents,due-amount);
 assert.equal(R.planPayout(next).existing,true);
 const excess=R.planPayout({...input,amountCents:due+1});assert.equal(excess.status,409);
 assert.equal(R.ledgerAnomalies([planned.payout]).length,0);
 }
});
