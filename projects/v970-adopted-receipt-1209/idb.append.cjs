
test('review3 receipt handoff is atomic, exact and generation advancing',async()=>{
 const db=new IDBFactory(),a=await setup(db),b=await setup(db),pk={kind:'payment',clientId:'adopt'},ak={kind:'allocation',clientId:'adopt'};
 const p=info('adopt'),v={opId:'customer-allocation:adopt',paymentOpId:p.opId,abonoId:null,monto:p.monto,motivo:p.motivo,paymentGeneration:0,partes:[{cargoKey:'sale:a',monto:5}]};
 await a.putIfAbsent({...pk,value:p,expectedGeneration:0});await b.putIfAbsent({...ak,value:v,expectedGeneration:0});
 await a.removeIfOp({...pk,expectedOpId:p.opId,confirmedReceipt:'receipt-1'});
 assert.deepEqual(await b.observe(pk),{value:null,generation:1});
 assert.deepEqual(await b.observe(ak),{value:{...v,abonoId:'receipt-1'},generation:0});
 await assert.rejects(b.removeIfOp({...ak,expectedOpId:v.opId,onlyUnsent:true}),/may have been paid/);
 assert.deepEqual(await b.get(ak),{...v,abonoId:'receipt-1'});
 await b.removeIfOp({...ak,expectedOpId:v.opId});assert.equal(await b.get(ak),null);
 await assert.rejects(b.putIfAbsent({...pk,value:info('stale'),expectedGeneration:0}),/conflict/i);
 await b.putIfAbsent({...pk,value:info('fresh'),expectedGeneration:1});
});
test('review3 mismatched adoption cannot retire original or overwrite receipt; independent allocation unaffected',async()=>{
 for(const mode of ['amount','reason','receipt','independent']){
  const s=await setup(),pk={kind:'payment',clientId:'conflict'},ak={kind:'allocation',clientId:'conflict'},p=info('first');
  const a={opId:'customer-allocation:other',paymentOpId:mode==='independent'?'customer-payment:other':p.opId,monto:mode==='amount'?10:5,motivo:mode==='reason'?'different':p.motivo,abonoId:mode==='receipt'?'wrong':null,paymentGeneration:0,partes:[{cargoKey:'sale:a',monto:5}]};
  await s.putIfAbsent({...pk,value:p});await s.putIfAbsent({...ak,value:a});
  await assert.rejects(s.removeIfOp({...ak,expectedOpId:a.opId,onlyUnsent:true}),/may have been paid/);
  if(mode==='independent'){
   await s.removeIfOp({...pk,expectedOpId:p.opId,confirmedReceipt:'receipt-1'});
   assert.deepEqual(await s.observe(pk),{value:null,generation:1});
  }else{
   await assert.rejects(s.removeIfOp({...pk,expectedOpId:p.opId,confirmedReceipt:'receipt-1'}),/adopted receipt does not match/);
   assert.deepEqual(await s.observe(pk),{value:p,generation:0});
  }
  assert.deepEqual(await s.observe(ak),{value:a,generation:0});
 }
});
