
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]])for(const scenario of ['live','reload','abort-handoff']){
 test('review3 '+name+' adopted direct ACK '+scenario,{timeout:60000},async()=>{
  const f=fixture(),url=await start(f),web=await engine.launch({headless:true});
  const red=process.env.REVIEW3_RED==='1';
  try{
   const ctx=await web.newContext(),a=await ctx.newPage(),b=await ctx.newPage(),client='adopted-'+scenario;
   await holdPut(b,'allocation',true);
   await Promise.all([a.goto(url),b.goto(url)]);
   await a.waitForFunction(()=>typeof window.ocEnviarAbono==='function');await quota(a);
   await a.evaluate(()=>{
    const raw=fetch.bind(window);
    window.fetch=async(u,o)=>{const res=await raw(u,o);if(String(u).endsWith('/abonar'))await new Promise(resolve=>window.__releaseDirectAck=resolve);return res};
   });
   const pending=a.evaluate(id=>ocEnviarAbono(id,5,'Abono'),client);
   await a.waitForFunction(()=>typeof window.__releaseDirectAck==='function');
   assert.equal(f.receipts.size,1);const op=f.requests[0].opId;
   await crossOpen(b,client);
   assert.equal(await b.locator('#pp-ab-monto').inputValue(),'5.00');
   await b.locator('#pp-ab-consumos .pp-chip').first().click();await b.locator('#pp-ab-ok').click();
   await b.waitForFunction(()=>typeof window.__releaseCross==='function');
   if(scenario==='abort-handoff')await a.evaluate(()=>{
    const raw=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(row,...rest){const req=raw.call(this,row,...rest);if(row?.value?.abonoId&&row?.value?.paymentOpId){this.transaction.abort();window.__handoffAborted=true;}return req;};
   });
   await a.evaluate(()=>window.__releaseDirectAck());const receipt=await pending;assert.equal(receipt.opId,op);
   if(scenario==='abort-handoff'&&!red)assert.equal(await a.evaluate(()=>window.__handoffAborted),true,'native handoff transaction was aborted');
   await b.unroute('**/pago-intento-idb.mjs');
   if(scenario==='reload'){
    await b.reload();await b.waitForFunction(()=>typeof window.abonarCliente==='function');await quota(b);
    await b.evaluate(id=>abonarCliente(id,'Synthetic adopted'),client);await b.waitForFunction(()=>!document.getElementById('pp-ab-ok').disabled);
    assert.equal(await b.locator('#pp-ab-monto').isDisabled(),true);
    await b.locator('#pp-ab-ok').click();
   }else await b.evaluate(()=>window.__releaseCross());
   if(red){
    await blockedCross(b);assert.equal(f.receipts.size,1);assert.equal(f.requests.length,1);assert.equal(f.allocations.size,0);
    await b.reload();await b.waitForFunction(()=>typeof window.abonarCliente==='function');await quota(b);
    await b.evaluate(id=>abonarCliente(id,'Synthetic adopted'),client);await b.waitForFunction(()=>!document.getElementById('pp-ab-ok').disabled);
    await b.locator('#pp-ab-ok').click();await blockedCross(b);assert.equal(f.allocations.size,0,'RED: original receipt cannot be recovered even after reload');
   }else{
    await closePay(b);assert.equal(f.receipts.size,1,'one financial effect');assert.equal(f.allocations.size,1,'original receipt allocated');
    assert.equal(f.requests.length,scenario==='abort-handoff'?2:1,'no payment POST after confirmed handoff; abort safely retries original');
    assert.ok(f.requests.every(r=>r.opId===op));
    await b.reload();await b.waitForFunction(()=>typeof window.abonarCliente==='function');await quota(b);
    await b.evaluate(id=>ocEnviarAbono(id,5,'Abono'),client);assert.equal(f.receipts.size,2,'new explicit equal payment remains possible');
    assert.notEqual(f.requests.at(-1).opId,op);
   }
  }finally{await web.close();await new Promise(r=>f.server.close(r));}
 });
}
