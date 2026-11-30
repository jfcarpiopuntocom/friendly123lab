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

test('runtime join: evidence survives backup round trip, forwarding and retry',async()=>{
 const app=browser();await send(app,[a,b]);
 const snapshot=await app.request('/api/respaldo/exportar');
 assert.equal(snapshot.payouts.length,1);assert.equal(snapshot.payoutAliases.length,1);
 const recovered=browser();await recovered.request('/api/respaldo/importar','POST',snapshot);
 const receiver=browser();await receiver.receive(recovered);
 const before=await receiver.request('/api/respaldo/exportar');
 assert.equal(before.payoutAliases.length,1);
 await send(receiver,[c]);await send(receiver,[a,b,c]);
 const result=await view(receiver);assert.equal(result.verified.length,0);assert.equal(result.conflicts.length,1);assert.equal(result.conflicts[0].records.length,3);
});
test('runtime join: all 24 permutations and partitions preserve the same conflict',async()=>{
 const orders=[[a,b,c],[a,c,b],[b,a,c],[b,c,a],[c,a,b],[c,b,a]];
 for(const order of orders)for(let mask=0;mask<4;mask++){
 const app=browser();let batch=[];
 for(let i=0;i<3;i++){batch.push(order[i]);if(i===2||(mask&(1<<i))){await send(app,batch);batch=[];}}
 const result=await view(app);
 assert.equal(result.verified.length,0,'mask '+mask);assert.equal(result.conflicts.length,1);
 assert.deepEqual(result.conflicts[0].records.map(p=>p.id+':'+p.opId).sort(),['a:x','b:x','b:y']);
 }
});
test('runtime join: same receipt replay cannot grow the alias set',async()=>{
 const app=browser();for(let i=0;i<10;i++)await send(app,[a,b]);
 const e=await app.request('/api/respaldo/exportar');assert.equal(e.payouts.length,1);assert.equal(e.payoutAliases.length,1);assert.equal(e.payoutConflicts.length,0);
});
