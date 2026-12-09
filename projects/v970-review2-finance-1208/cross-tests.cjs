
// New cross-kind counterexamples. Same fixture, native IDB, real HTTP.
// RED asserts concrete duplicate receipts, GREEN asserts no second POST.
const redCross=process.env.REVIEW2_RED==='1';
async function crossOpen(p,client){await p.waitForFunction(()=>typeof window.abonarCliente==='function');await quota(p);await p.evaluate(id=>abonarCliente(id,'Synthetic cross-kind'),client);await p.locator('#pp-ab-consumos .pp-chip').first().waitFor({state:'visible'});await p.waitForFunction(()=>!document.getElementById('pp-ab-ok').disabled);}
async function holdPut(p,kind,after){
 await p.route('**/pago-intento-idb.mjs',route=>{
  const source=code['/pago-intento-idb.mjs'].toString().replace('export function createPaymentIntentStore','function originalPaymentStore');
  return route.fulfill({contentType:'text/javascript',body:source+'\nexport function createPaymentIntentStore(args){const s=originalPaymentStore(args);return {...s,putIfAbsent:async(p)=>{if(p.kind!=='+JSON.stringify(kind)+'||window.__heldCross)return s.putIfAbsent(p);window.__heldCross=true;let value;if('+after+')value=await s.putIfAbsent(p);await new Promise(resolve=>window.__releaseCross=resolve);return '+after+'?value:s.putIfAbsent(p);}};}\n'});
 });
}
async function closePay(p){await p.waitForFunction(()=>!document.getElementById('pp-modal-abono'),{},{timeout:10000});}
async function blockedCross(p){await p.waitForFunction(()=>document.getElementById('pp-ab-msg')?.textContent.includes('Referencia no guardada'),{},{timeout:10000});assert.equal(await p.locator('#pp-ab-ok').isDisabled(),true);}
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]])for(const scenario of ['stale-open','before-allocation-write','after-allocation-write']){
 test('review2 '+name+' '+scenario,{timeout:60000},async()=>{
  const f=fixture(),url=await start(f),web=await engine.launch({headless:true});
  try{
   const ctx=await web.newContext(),a=await ctx.newPage(),b=await ctx.newPage(),client='cross-'+scenario;
   if(scenario==='before-allocation-write')await holdPut(b,'allocation',false);
   if(scenario==='after-allocation-write'){await holdPut(a,'payment',false);await holdPut(b,'allocation',true);}
   await Promise.all([a.goto(url),b.goto(url)]);
   await Promise.all([crossOpen(a,client),crossOpen(b,client)]);
   await a.locator('#pp-ab-monto').fill('2');await b.locator('#pp-ab-consumos .pp-chip').first().click();
   if(scenario==='stale-open'){await a.locator('#pp-ab-ok').click();await closePay(a);await b.locator('#pp-ab-ok').click();}
   else if(scenario==='before-allocation-write'){await b.locator('#pp-ab-ok').click();await b.waitForFunction(()=>typeof window.__releaseCross==='function');await a.locator('#pp-ab-ok').click();await closePay(a);await b.evaluate(()=>window.__releaseCross());}
   else {await a.locator('#pp-ab-ok').click();await a.waitForFunction(()=>typeof window.__releaseCross==='function');await b.locator('#pp-ab-ok').click();await b.waitForFunction(()=>typeof window.__releaseCross==='function');await a.evaluate(()=>window.__releaseCross());await closePay(a);await b.evaluate(()=>window.__releaseCross());}
   if(redCross){await closePay(b);assert.equal(f.requests.length,2,'RED duplicate payment POST');assert.equal(f.receipts.size,2,'RED two economic receipts');return;}
   await blockedCross(b);assert.equal(f.requests.length,1);assert.equal(f.receipts.size,1);assert.equal(f.allocations.size,0);
   await b.unroute('**/pago-intento-idb.mjs'); // one-shot fault injection, not a second artificial stall
   await b.reload();await b.waitForFunction(()=>typeof window.abonarCliente==='function');await quota(b);await b.evaluate(id=>abonarCliente(id,'Synthetic cross-kind'),client);await b.waitForFunction(()=>!document.getElementById('pp-ab-ok').disabled);
   if(scenario==='after-allocation-write'){
    assert.equal(await b.locator('#pp-ab-monto').isDisabled(),true,'persisted stale allocation stays visible');
    await b.locator('#pp-ab-ok').click();await blockedCross(b);assert.equal(f.receipts.size,1);assert.equal(f.requests.length,1,'reload cannot launder stale observation');
    await b.reload();await b.waitForFunction(()=>typeof window.abonarCliente==='function');await quota(b);await b.evaluate(id=>abonarCliente(id,'Synthetic cross-kind'),client);await b.waitForFunction(()=>!document.getElementById('pp-ab-ok').disabled);
    await b.locator('#pp-ab-change').click();await b.waitForFunction(()=>!document.getElementById('pp-ab-monto').disabled&&!document.getElementById('pp-ab-ok').disabled);
   }
   await b.locator('#pp-ab-consumos .pp-chip').first().waitFor({state:'visible'});
   await b.locator('#pp-ab-consumos .pp-chip').first().click();await b.locator('#pp-ab-ok').click();await closePay(b);
   assert.equal(f.receipts.size,2,'fresh explicit operation is permitted');assert.equal(f.allocations.size,1);assert.equal(f.requests.length,2);
  }finally{await web.close();await new Promise(r=>f.server.close(r));}
 });
}
