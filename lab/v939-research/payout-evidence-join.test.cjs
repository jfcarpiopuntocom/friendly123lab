'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const L=require('../../docs/core/payout-ledger.js'),E=require('./payout-evidence-join.cjs');
const p={status:'paid',payeeId:'p',locationId:'r',period:'2026-11',method:'efectivo',amountCents:100,items:[{kind:'sale',sourceId:'s',payeeId:'p',amountCents:100}]};
const a={...p,id:'a',opId:'x'},b={...p,id:'b',opId:'x'},c={...p,id:'b',opId:'y',amountCents:200,items:[{...p.items[0],amountCents:200}]};
test('RED witness: compacting equivalent aliases loses a conflict bridge in the real v939 ledger',()=>{
 for(const q of [a,b,c])assert.equal(L.validatePayoutRecord(q),null);
 const prior=L.mergePaymentEvidence([a,b]),batch=L.mergePaymentEvidence([a,b,c]),incremental=L.mergePaymentEvidence([...prior.payouts,c],prior.conflicts);
 assert.equal(L.verifiedPayouts(batch.payouts,batch.conflicts).length,0);
 assert.equal(L.verifiedPayouts(incremental.payouts,incremental.conflicts).length,2);
 assert.equal(L.verifiedPayouts(incremental.payouts,incremental.conflicts).reduce((n,p)=>n+p.amountCents,0),300);
});
test('experimental join retains the alias bridge but does not double-count equivalent receipts',()=>{
 const state=E.join([a],[b]);
 assert.equal(state.length,2);
 assert.equal(E.project(state).payouts.length,1);
 assert.equal(E.project(state).conflicts.length,0);
 const final=E.join(state,[c]);
 assert.deepEqual(E.project(final),E.project(E.join([a,b,c])));
 assert.equal(E.project(final).conflicts.length,1);
 assert.equal(L.verifiedPayouts(E.project(final).payouts,E.project(final).conflicts).length,0);
 assert.deepEqual(E.join(state,state),state);
});
test('exhaustive 4096 triples of subsets: associative, commutative, idempotent and projection invariant',()=>{
 const d={...p,id:'d',opId:'z'};
 const subsets=Array.from({length:16},(_,mask)=>[a,b,c,d].filter((_,i)=>mask&(1<<i)));
 for(const x of subsets)for(const y of subsets)for(const z of subsets){
  const lhs=E.join(E.join(x,y),z),rhs=E.join(x,E.join(y,z));
  assert.deepEqual(lhs,rhs);assert.deepEqual(E.project(lhs),E.project(rhs));
  assert.deepEqual(E.join(x,y),E.join(y,x));assert.deepEqual(E.join(x,x),E.join(x));
 }
});
test('2000 random replay and partition schedules converge on exactly the same evidence and projection',()=>{
 let seed=939;const r=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 for(let i=0;i<2000;i++){
  const list=Array.from({length:r(30)},()=>{const amountCents=1+r(300);return {...p,id:'id'+r(10),opId:'op'+r(10),amountCents,items:[{...p.items[0],amountCents}]}});
  const expected=E.join(list),buckets=[[],[],[]];
  for(const q of list){buckets[r(3)].push(q);if(r(2))buckets[r(3)].push(q)}
  const actual=E.join(E.join(buckets[2],buckets[0]),buckets[1]);
  assert.deepEqual(actual,expected);assert.deepEqual(E.project(actual),E.project(expected));
 }
});
test('invalid or non-JSON evidence is never silently dropped',()=>{
 assert.throws(()=>E.join([{...a,amountCents:999}]),TypeError);
 assert.throws(()=>E.join([{...a,note:undefined}]),TypeError);
});
