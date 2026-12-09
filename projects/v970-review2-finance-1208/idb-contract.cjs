
// Permanent cross-kind contract: compare payment generation in the same IDB
// transaction that creates a new allocation. This tests source, not a UI mock.
test('review2 allocation rejects stale payment generation without persisting anything',async()=>{
 const db=new IDBFactory(),a=await setup(db),b=await setup(db);
 const payment={kind:'payment',clientId:'cross-kind'},allocation={kind:'allocation',clientId:'cross-kind'};
 const observed=await b.observe(payment),initialAllocation=await b.observe(allocation);
 await a.putIfAbsent({...payment,value:info('confirmed'),expectedGeneration:observed.generation});
 await a.removeIfOp({...payment,expectedOpId:'customer-payment:confirmed'});
 const candidate={opId:'customer-allocation:stale',paymentOpId:'customer-payment:stale',monto:5,abonoId:null,paymentGeneration:observed.generation};
 await assert.rejects(b.putIfAbsent({...allocation,value:candidate,expectedGeneration:initialAllocation.generation}),/stale payment observation/);
 assert.deepEqual(await b.observe(allocation),initialAllocation,'stale write leaves both value and allocation generation unchanged');
 const fresh=await b.observe(payment);
 const next={...candidate,opId:'customer-allocation:fresh',paymentOpId:'customer-payment:fresh',paymentGeneration:fresh.generation};
 for(const generation of [-1,1.5,'1',null]){
  await assert.rejects(b.putIfAbsent({...allocation,value:{...next,paymentGeneration:generation},expectedGeneration:initialAllocation.generation}),/stale payment observation/);
  assert.deepEqual(await b.observe(allocation),initialAllocation);
 }
 assert.equal((await b.putIfAbsent({...allocation,value:next,expectedGeneration:initialAllocation.generation})).created,true);
 assert.deepEqual(await b.get(allocation),next);
});
