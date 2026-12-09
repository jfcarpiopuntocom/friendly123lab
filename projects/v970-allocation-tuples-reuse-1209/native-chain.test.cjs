'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(process.env.PRODUCT_DIR);
const {chromium,webkit}=require(path.join(root,'node_modules/playwright'));
const baseline=fs.readFileSync(path.join(root,'docs/cartera.original.js'),'utf8');
const fixed=fs.readFileSync(path.join(root,'docs/cartera.js'),'utf8');
const hechos=fs.readFileSync(path.join(root,'docs/hechos.js'),'utf8');
const blob=s=>crypto.createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex');
assert.equal(blob(baseline),'c33e1ce30e10179a8c34c7ed72acdaa72795679b');
assert.equal(blob(hechos),'e31f397b905653b7da8b42f27d6dd278a3d5bb92');
assert.notEqual(fixed,baseline);
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]])test(name+' native signed-chain import, replay, reload: historical RED and candidate GREEN',async()=>{
 const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Synthetic chain test</title>')});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port;let browser;
 try{
  browser=await engine.launch();
  const sender=await browser.newContext(),source=await sender.newPage();
  await source.goto(url);
  await source.evaluate(()=>localStorage.setItem('f123_hechos_instancia','synthetic|peer'));
  await source.addScriptTag({content:hechos});
  const chain=await source.evaluate(async()=>{
   const H=window.AMG.Hechos,clienteId='synthetic-client';
   const c=await H.registrar('cartera_cargo',{clienteId,monto:35,opId:'synthetic-cargo'});
   const p=await H.registrar('cartera_abono',{clienteId,monto:10,opId:'synthetic-payment',metodoPago:'efectivo'});
   const a=await H.registrar('cartera_aplicacion',{clienteId,abonoId:p.id,partes:[{cargoKey:'cargo:'+c.id,monto:10}],accion:'aplicar',opId:'synthetic-allocation'});
   return {facts:await H.todos(),c:c.id,p:p.id,a:a.id,integrity:await H.verificarCadenas(await H.todos())};
  });
  assert.equal(chain.integrity.ok,true);assert.equal(chain.facts.length,3);
  assert.ok(chain.p.includes('|'));assert.ok(chain.facts.every(h=>/^[0-9a-f]{64}$/.test(h.hash)));
  for(const [label,cartera,expected] of [['RED',baseline,0],['GREEN',fixed,10]]){
   const ctx=await browser.newContext(),page=await ctx.newPage();
   await page.goto(url);await page.addScriptTag({content:hechos});await page.addScriptTag({content:cartera});
   const imported=await page.evaluate(async ({facts})=>{
    const H=window.AMG.Hechos;
    const first=[];for(const h of facts)first.push(await H.importarRemoto(h));
    const replay=[];for(const h of facts)replay.push(await H.importarRemoto(h));
    return {first,replay,count:(await H.todos()).length};
   },chain);
   assert.deepEqual(imported,{first:[true,true,true],replay:[false,false,false],count:3});
   await page.reload();await page.addScriptTag({content:hechos});await page.addScriptTag({content:cartera});
   const actual=await page.evaluate(async({c,p})=>{
    const r=await window.AMG.Cartera.saldoDeCliente('synthetic-client',[]);
    const cargo=r.movimientos.find(x=>x.id===c),abono=r.movimientos.find(x=>x.id===p);
    return {saldo:r.saldo,integrity:r.integridad.ok,conflicts:r.conflictosAplicacion,applied:cargo.aplicado,pending:cargo.pendiente,unassigned:abono.sinAsignar};
   },chain);
   assert.deepEqual(actual,{saldo:-25,integrity:true,conflicts:0,applied:expected,pending:35-expected,unassigned:10-expected},label);
   console.log(name,label,JSON.stringify(actual));await ctx.close();
  }
  await sender.close();
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
});
