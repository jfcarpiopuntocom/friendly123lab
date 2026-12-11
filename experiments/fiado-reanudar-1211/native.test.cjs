'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http');
const {chromium}=require('/workspace/friendly-123/node_modules/playwright');
const hechos=fs.readFileSync('/workspace/friendly-123/docs/hechos.js','utf8'),plan=fs.readFileSync(__dirname+'/plan-pagos.js','utf8');
test('two tabs retrying one plan use a single durable fact',async()=>{
 const server=http.createServer((req,res)=>{res.writeHead(200,{'content-type':'text/html'});res.end('<!doctype html><title>synthetic</title>')});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();
 try{const ctx=await browser.newContext(),url='http://127.0.0.1:'+server.address().port;const pages=await Promise.all([ctx.newPage(),ctx.newPage()]);
 for(const p of pages){await p.goto(url);await p.evaluate(()=>localStorage.setItem('f123_owned',JSON.stringify({licenseCode:'SYNTHETIC',instanceId:'synthetic-device'})));await p.addScriptTag({content:hechos});await p.addScriptTag({content:plan});}
 const create=p=>p.evaluate(()=>AMG.PlanPagos.crearPlan('synthetic-client',{montoTotal:100,numCuotas:4,frecuencia:'semanal',primerVencimiento:new Date('2027-01-01T00:00:00Z'),referenciaFiado:'synthetic-credit',soloSiSinPlan:true}));
 const results=await Promise.allSettled(pages.map(create));assert(results.some(r=>r.status==='fulfilled'));
 await create(pages[0]);const facts=await pages[1].evaluate(()=>AMG.Hechos.todos());assert.equal(facts.filter(f=>f.tipo==='plan_pago_creado').length,1);
 await pages[0].reload();await pages[0].addScriptTag({content:hechos});await pages[0].addScriptTag({content:plan});await create(pages[0]);assert.equal((await pages[0].evaluate(()=>AMG.Hechos.todos())).filter(f=>f.tipo==='plan_pago_creado').length,1);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
