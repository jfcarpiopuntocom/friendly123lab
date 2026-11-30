'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {browser}=require('../../test/helpers/browser.cjs');
const core=require('../../docs/core/payout-ledger.js');
const p=(id,opId,amountCents)=>({id,opId,status:'paid',locationId:'lab-rack',payeeId:'lab-payee',amountCents,items:[{kind:'sale',sourceId:'lab-sale',payeeId:'lab-payee',amountCents}]});
const a=p('a','x',100),b=p('b','x',100),c=p('b','y',200);
const send=async(app,records)=>{const cat=app.catalog();cat.payouts=records;cat.payoutConflicts=[];await app.OCSync.aplicarCatalogo(cat,null);};
const view=async app=>{const e=await app.request('/api/respaldo/exportar');return {payouts:e.payouts,conflicts:e.payoutConflicts,verified:core.verifiedPayouts(e.payouts,e.payoutConflicts)}};
test('runtime join control: one-shot receipt component excludes divergent money',async()=>{
 const app=browser();await send(app,[a,b,c]);const r=await view(app);
 assert.equal(r.conflicts.length,1);assert.equal(r.verified.length,0);
 assert.equal(r.conflicts[0].records.length,3);
});
test('runtime join RED: batching cannot change verified payments after equivalent alias',async()=>{
 const app=browser();await send(app,[a,b]);const middle=await view(app);
 assert.equal(middle.verified.length,1);assert.equal(middle.conflicts.length,0);
 await send(app,[c]);const r=await view(app);
 assert.equal(r.verified.length,0,'split arrival must exclude the same connected conflict as single batch');
 assert.equal(r.conflicts.length,1);assert.equal(r.conflicts[0].records.length,3);
});
