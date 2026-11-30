'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process');
const now=require('../../docs/core/payout-ledger.js');
const old=new Function('module','globalThis',cp.execFileSync('git',['show','309d438d837b98f62d31f5ad21b80be0db367aa0:docs/core/payout-ledger.js'],{encoding:'utf8'})+';return module.exports')({exports:{}},{});
const M=Number.MAX_SAFE_INTEGER;
const sales=[{id:'s',ubicacionId:'u',promotoraId:'a',split:{montoComisionSocio:1},fecha:'2026-11-30'}];
const pay=(id,n,rev)=>({id,opId:id,status:'paid',locationId:'u',payeeId:'a',amountCents:n,reversalOf:rev,items:[{kind:'sale',sourceId:'s',payeeId:'a',amountCents:n}]});
const row=(P,payouts)=>P.buildObligations({sales,payouts})[0];
test('I031 overflow intermediate loses no cent after reversal',()=>{
 const p=[pay('a',M),pay('b',2),pay('c',M,'a')];
 for(const x of p)assert.equal(now.validatePayoutRecord(x),null);
 assert.equal(row(now,p).paidCents,2);
 assert.equal(row(now,p).dueCents,98);
});
test('I031 bounded final sum equals exact integer oracle under all six permutations',()=>{
 for(let i=1;i<=100;i++){
  const p=[pay('a',M),pay('b',i),pay('c',M,'a')];
  for(const ix of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){
   const v=ix.map(j=>p[j]);const exact=Number(v.reduce((s,r)=>s+(r.reversalOf?-1n:1n)*BigInt(r.amountCents),0n));
   assert.equal(row(now,v).paidCents,exact);assert.equal(row(now,v).dueCents,100-exact);
  }
 }
});
test('I031 ordinary histories retain complete projection including legacy and reversals',()=>{
 let x=939;const rnd=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n};
 for(let i=0;i<4000;i++){
 const p=Array.from({length:1+rnd(20)},(_,j)=>pay('p'+j,1+rnd(100),j%3===0?'r':undefined));
 const input={sales:[{...sales[0],liquidada:rnd(2)===0,anulada:rnd(5)===0}],payouts:p};
 assert.deepEqual(now.buildObligations(input),old.buildObligations(input),'seed '+i);
 }
});
