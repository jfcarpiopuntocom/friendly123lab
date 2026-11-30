'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process');
const P=require('../../docs/core/payout-ledger.js'),R=require('../../docs/core/ledger.js');
const load=(path,dep)=>new Function('module','globalThis','require',cp.execFileSync('git',['show','c6c7f6618464424867c1faa06d52a410a17ec65c:'+path],{encoding:'utf8'})+';return module.exports;')({exports:{}},{},()=>dep);
const oldP=load('docs/core/payout-ledger.js'),old=load('docs/core/ledger.js',oldP);
function fixture(n){
 const sales=Array.from({length:n},(_,i)=>({id:'s'+i,productoId:'p',precioUnit:10,cantidad:1,ubicacionId:'r',fecha:'2026-01-01',split:{montoBruto:10,montoComisionSocio:1,montoNetoDueno:9},socioId:'a'}));
 const payouts=sales.map((s,i)=>({id:'p'+i,opId:'op'+i,status:'paid',locationId:'r',payeeId:'a',amountCents:100,items:[{kind:'sale',sourceId:s.id,payeeId:'a',amountCents:100}]}));
 const ledger={entries:sales.map(s=>({id:'v'+s.id,factKind:'venta',factId:s.id,lines:[{account:'2000',personId:'a',productId:'p',creditCents:100,debitCents:0}]}))};
 return {productId:'p',sales,ventas:sales,ledger,payouts,ubicaciones:[{id:'r',tipo:'socio',socioId:'a'}]};
}
test('reuse: 1500 histories including alias and divergent evidence preserve full projections',()=>{
 let x=939;const rnd=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n};
 for(let i=0;i<1500;i++){const d=fixture(1+rnd(12));for(let j=0,n=rnd(12);j<n;j++){const p=d.payouts[rnd(d.payouts.length)];d.payouts.push({...p,id:rnd(2)?p.id:'alias'+j,amountCents:rnd(2)?p.amountCents:50});}
 if(rnd(2)){d.payoutConflicts=[{key:'prior',records:[d.payouts.pop()]}];}
 assert.deepEqual(P.verifiedEvidence(P.mergePaymentEvidence(d.payouts,d.payoutConflicts)),oldP.verifiedPayouts(d.payouts,d.payoutConflicts));
 assert.deepEqual(R.productSheet(d),old.productSheet(d),'product '+i);
 assert.deepEqual(R.buildLedger(d),old.buildLedger(d),'ledger '+i);
 }
});
test('reuse: product sheet invokes merge exactly once, not twice',()=>{
 const original=P.mergePaymentEvidence,verified=P.verifiedPayouts;
 let merges=0;P.mergePaymentEvidence=(...args)=>{merges++;return original(...args)};P.verifiedPayouts=(...args)=>{merges++;return verified(...args)};
 try{R.productSheet(fixture(10));assert.equal(merges,1)}finally{P.mergePaymentEvidence=original;P.verifiedPayouts=verified}
});
module.exports={fixture};
