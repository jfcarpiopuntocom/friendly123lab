'use strict';
// Known defects of the unchanged payout contract: deliberate RED, not a green gate.
const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('../../docs/core/payout-ledger.js');
const fixture={status:'paid',payeeId:'p',locationId:'r',period:'2026-11',method:'efectivo',amountCents:100,items:[{kind:'sale',sourceId:'s',payeeId:'p',amountCents:100}]};
test('incremental merges retain all identities required for future transitive conflicts',()=>{
 const a={...fixture,id:'a',opId:'x'},b={...fixture,id:'b',opId:'x'},c={...fixture,id:'b',opId:'y',amountCents:200,items:[{...fixture.items[0],amountCents:200}]};
 for(const p of [a,b,c])assert.equal(R.validatePayoutRecord(p),null);
 const first=R.mergePaymentEvidence([a,b]),direct=R.mergePaymentEvidence([a,b,c]),incremental=R.mergePaymentEvidence([...first.payouts,c],first.conflicts);
 assert.equal(R.verifiedPayouts(direct.payouts,direct.conflicts).length,0);
 assert.equal(R.verifiedPayouts(incremental.payouts,incremental.conflicts).length,0,'incremental merge lost alias evidence');
});
test('distinct obligation identity tuples never collide',()=>{
 assert.notEqual(R.key('sale','a|b','c'),R.key('sale','a','b|c'),'obligation identity delimiter collision');
});
