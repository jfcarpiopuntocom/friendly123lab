'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=process.env.PRODUCT_DIR;
const ui=path.join(root,'docs/plan-pagos-ui.js');
function replace(s,a,b){assert.equal(s.split(a).length,2,'anchor '+a);return s.replace(a,b);}
function transform(s){
 s=replace(s,'    var observacionAsignacion = {}, recuperacionOriginal = null;', '    var observacionAsignacion = {}, observacionPago = {}, recuperacionOriginal = null;');
 s=replace(s,'var referenciasListas = Promise.all([leerReferenciaDurable(clienteId, "payment"),','var referenciasListas = Promise.all([leerReferenciaDurable(clienteId, "payment", observacionPago),');
 s=replace(s,'    _pagoMismaSesion(alcance);\n    if (opciones && opciones.directResume', '    _pagoMismaSesion(alcance);\n    var abierta = opciones && opciones.paymentObservation;\n    if (abierta && abierta.ctx && abierta.ctx.store && (abierta.generation !== observacion.generation || !observacion.ctx || abierta.ctx.tienda !== observacion.ctx.tienda)) {\n      var stale = new Error(es ? "Otro abono cambió este cliente. Cierra y vuelve a abrir para revisar el recibo." : "Another payment changed this customer. Close and reopen to review the receipt.");\n      stale.codigo = "F123_REFERENCIA_PAGO_NO_GUARDADA";\n      throw stale;\n    }\n    if (opciones && opciones.directResume');
 s=replace(s,'{ contextoPago: observacionAsignacion.ctx, directResume:', '{ contextoPago: observacionAsignacion.ctx, paymentObservation: observacionPago, directResume:');
 return s;
}
module.exports={transform};
if(require.main===module){
 const f=path.join(root,'test/p0-belen-idb-live-browser.test.cjs');
 const witness=`
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]]){
 test('stale unassigned modal '+name,async()=>{
  const f=fixture(),url=await start(f),web=await engine.launch({headless:true});
  try{
   const context=await web.newContext(),a=await context.newPage(),b=await context.newPage();
   await Promise.all([a.goto(url),b.goto(url)]);
   for(const p of [a,b]){
    await p.waitForFunction(()=>typeof window.abonarCliente==='function');
    await quota(p);
    await p.evaluate(()=>abonarCliente('direct-race-client','Synthetic direct customer'));
    await p.waitForFunction(()=>document.getElementById('pp-ab-ok')&&!document.getElementById('pp-ab-ok').disabled);
    await p.locator('#pp-ab-monto').fill('3');
   }
   await a.locator('#pp-ab-ok').click();
   await a.waitForFunction(()=>!document.getElementById('pp-modal-abono'));
   assert.equal(f.receipts.size,1);
   await b.locator('#pp-ab-ok').click();
   const red=process.env.EXPECT_RED==='1';
   if(red){
    await b.waitForFunction(()=>!document.getElementById('pp-modal-abono'));
    assert.equal(f.receipts.size,2,'RED: two stale unassigned modals charge twice');
   }else{
    await b.waitForFunction(()=>document.getElementById('pp-ab-msg')?.textContent.includes('Cierra y vuelve a abrir'));
    assert.equal(f.receipts.size,1);assert.equal(f.requests.length,1);
    assert.equal(await b.locator('#pp-ab-ok').isDisabled(),true);
    await b.locator('#pp-ab-cancel').click();
    await b.evaluate(()=>abonarCliente('direct-race-client','Synthetic direct customer'));
    await b.waitForFunction(()=>!document.getElementById('pp-ab-ok').disabled);
    await b.locator('#pp-ab-monto').fill('3');
    await b.locator('#pp-ab-ok').click();
    await b.waitForFunction(()=>!document.getElementById('pp-modal-abono'));
    assert.equal(f.receipts.size,2,'new modal permits legitimate equal payment');
   }
  }finally{await web.close();await new Promise(r=>f.server.close(r));}
 });
}
`;
 if(process.argv.includes('--witness')){fs.appendFileSync(f,witness);}
 else if(process.argv.includes('--apply')){fs.writeFileSync(ui,transform(fs.readFileSync(ui,'utf8')));}
 else throw Error('unknown mode');
}
