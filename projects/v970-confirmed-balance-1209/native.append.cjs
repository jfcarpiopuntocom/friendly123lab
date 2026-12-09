
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]])for(const mode of ['adopted','direct-provisional','direct-missing']){
 test('review3 balance '+name+' '+mode,{timeout:60000},async()=>{
  const red=process.env.BALANCE_RED==='1',f=fixture({receiptDebt:20,projection:mode==='direct-provisional'?'provisional':mode==='direct-missing'?'missing':'verified'}),url=await start(f),web=await engine.launch({headless:true});
  try{
   const ctx=await web.newContext(),a=await ctx.newPage(),client='confirmed-balance-'+mode;
   if(mode==='adopted'){
    const b=await ctx.newPage();await holdPut(b,'allocation',true);await Promise.all([a.goto(url),b.goto(url)]);
    await a.waitForFunction(()=>typeof window.ocEnviarAbono==='function');await quota(a);
    await a.evaluate(()=>{const raw=fetch.bind(window);window.fetch=async(u,o)=>{const res=await raw(u,o);if(String(u).endsWith('/abonar'))await new Promise(resolve=>window.__releaseDirectAck=resolve);return res}});
    const pending=a.evaluate(id=>ocEnviarAbono(id,5,'Abono'),client);
    await a.waitForFunction(()=>typeof window.__releaseDirectAck==='function');await crossOpen(b,client);
    await b.locator('#pp-ab-consumos .pp-chip').first().click();await b.locator('#pp-ab-ok').click();await b.waitForFunction(()=>typeof window.__releaseCross==='function');
    await a.evaluate(()=>window.__releaseDirectAck());await pending;
    await b.unroute('**/pago-intento-idb.mjs');await b.reload();await b.waitForFunction(()=>typeof window.abonarCliente==='function');await quota(b);
    await b.evaluate(id=>abonarCliente(id,'Synthetic recovered balance'),client);
    await b.waitForFunction(()=>!document.getElementById('pp-ab-ok').disabled&&/^Debe \$15\.00/.test(document.getElementById('pp-ab-ctx')?.textContent||''));
    await b.locator('#pp-ab-ok').click();await closePay(b);
    const receipt=await b.locator('#pp-recibo-toast').innerText();
    assert.match(receipt,red?/Saldo restante: \$10\.00/:/Saldo restante: \$15\.00/);
    assert.equal(f.receipts.size,1);assert.equal(f.allocations.size,1);assert.equal(f.requests.length,1);
   }else{
    await a.goto(url);await crossOpen(a,client);
    await a.waitForFunction(()=>/^Debe \$20\.00/.test(document.getElementById('pp-ab-ctx')?.textContent||''));
    await a.locator('#pp-ab-monto').fill('5');await a.locator('#pp-ab-ok').click();await closePay(a);
    const receipt=await a.locator('#pp-recibo-toast').innerText();
    assert.match(receipt,/Abono de \$5\.00 registrado/);
    if(red)assert.match(receipt,/Saldo restante: \$15\.00/);else assert.doesNotMatch(receipt,/Saldo restante/);
    assert.equal(f.receipts.size,1);assert.equal(f.allocations.size,0);
   }
  }finally{await web.close();await new Promise(r=>f.server.close(r));}
 });
}
