'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process'),{chromium,webkit}=require('playwright');
const p='src/dashboard/dashboard-main.js',before=cp.execFileSync('git',['show','0352dc1858ad321c088a50bd2c22e347b0d49a83:'+p],{encoding:'utf8'}),reuse=cp.execFileSync('git',['show','552689e8e04f6cb09c60381c7b7a11b125684437:'+p],{encoding:'utf8'}),after=fs.readFileSync(p,'utf8');
function cut(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return s.slice(i,j)}
function code(s){return cut(s,'  function fechaLocalDashboard(','  /* v457 (LEY JFC')+cut(s,'  function cmAjustes(','  function cmFilas(mes)')+cut(s,'  function cmSaldos(filas)','  function cmSaldosPeriodo(')+cut(s,'  function cmPendienteVenta(','  function cmPendienteDe(')+cut(s,'  function datosDesdeLocal(','  /* Owner and Admin are different grants.');}
function fixture(n,g){const ubicaciones=Array.from({length:g},(_,i)=>({id:'r'+i,nombre:'Rack '+i,tipo:'socio',promotoraId:'p'}));return {ubicaciones,promotoras:[{id:'p',nombre:'Artist'}],productos:[{id:'x',nombre:'Product',precio:35,costo:10,stockActual:10}],clientes:[],ventas:Array.from({length:n},(_,i)=>({id:'s'+i,productoId:'x',ubicacionId:'r'+i%g,promotoraId:'p',fecha:'2026-11-10',cantidad:1,precioUnit:35,costoUnit:10,split:{comisionPct:20,montoComisionSocio:7,montoNetoDueno:28,reparto:[{promotoraId:'p',rol:'asociado',monto:7}]},liquidada:i%3===0})),ajustesComision:[],payouts:[],payoutConflicts:[]}}
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]])test(name+' local reconstruction: actual source, real ledger, one projection and complete output parity',async()=>{
 const browser=await engine.launch({headless:true});
 try{const page=await browser.newPage();await page.setContent('<!doctype html><meta charset=utf-8>');
 for(const p of ['docs/core/business-read-model.js','docs/core/payout-ledger.js'])await page.addScriptTag({content:fs.readFileSync(p,'utf8')});
 for(const [n,g] of [[0,1],[30,3],[300,30]]){
 const input=fixture(n,g);
 if(n){input.ventas[0].devuelta=true;input.ventas[0].fechaDevolucion='2026-11-20';input.ventas[0].devolucionId='ret';input.ajustesComision.push({id:'ret',ventaId:'s0',ubicacionId:'r0',fecha:'2026-11-20',tipo:'devolucion',montoComisionSocio:-7,montoNetoDueno:-28,montoBruto:-35});}
 const out=await page.evaluate(({before,reuse,after,input})=>{
 const clock=class extends Date{constructor(...a){super(...(a.length?a:['2026-11-30T12:00:00Z']))}static now(){return Date.parse('2026-11-30T12:00:00Z')}};
 const evalSrc=s=>new Function('Date','e','function zonaNegocioDashboard(){return "America/Guayaquil"};function cmMesActual(){return "2026-11"};'+s+';let calls=0,dates=0;const f=cmFilasDesde,g=fechaLocalDashboard;cmFilasDesde=(...a)=>{calls++;return f(...a)};fechaLocalDashboard=(...a)=>{dates++;return g(...a)};return {result:datosDesdeLocal(e),calls,dates};')(clock,structuredClone(input));
 return {old:evalSrc(before),reuse:evalSrc(reuse),now:evalSrc(after)};
 },{before:code(before),reuse:code(reuse),after:code(after),input});
 assert.deepEqual(out.now.result,out.old.result);assert.equal(out.now.calls,1);assert.equal(out.old.calls,1+out.old.result.liquidaciones.length);
 assert.deepEqual(out.reuse.result,out.now.result);assert.equal(out.reuse.calls,1);assert.equal(out.reuse.dates-out.now.dates,n,'exactly one unused date conversion removed per sale');
 if(n)assert.equal(out.now.result.liquidaciones.length,g);
 }
 }finally{await browser.close()}
});
