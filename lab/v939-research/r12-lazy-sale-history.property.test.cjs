'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process');
const {browser}=require('../../test/helpers/browser.cjs');
const old=execFileSync('git',['show','a8840b6297588a1559322e6676fcb8aac698cfd2:docs/mock-backend.js'],{encoding:'utf8'});
const current=fs.readFileSync('docs/mock-backend.js','utf8');
const plain=x=>JSON.parse(JSON.stringify(x));
function appFor(source){
 const begin=source.indexOf('        const acumuladoPrevio =',source.indexOf('const _mesVenta = fechaLocalDe(_fechaVentaIso'));
 const end=source.indexOf(';',begin)+1;assert.ok(begin>0&&end>begin);
 const original=source.slice(begin,end);
 const instrumented=original.replace('ventasActivas()', '(window.__historyReads++, ventasActivas())');
 assert.notEqual(instrumented,original);
 source=source.slice(0,begin)+instrumented+source.slice(end);
 const i=source.lastIndexOf('})();');
 source=source.slice(0,i)+`
 window.__historyReads=0;
 window.__T={ventas,promotoras,split:calcularSplitVenta,
  routeSplit:(ubicP,_mesVenta,montoBruto,pctProducto)=>{ ${instrumented} return calcularSplitVenta(ubicP,montoBruto,acumuladoPrevio,0,pctProducto); }};
 `+source.slice(i);
 const read=fs.readFileSync;fs.readFileSync=function(p,...args){return typeof p==='string'&&p.endsWith('mock-backend.js')?source:read.call(fs,p,...args)};
 try{const app=browser();assert.ok(app.__T&&app.__historyReads===0,'instrumented exact source must actually load');return app}finally{fs.readFileSync=read}
}
const flat={id:'lab-rack',tipo:'socio',comisionSocio:40};
const tiers={...flat,metaMensual:1000,escalasComision:[{hasta:50,comision:10},{hasta:100,comision:20},{hasta:200,comision:30}]};
function seed(app,n){for(let i=0;i<n;i++)app.__T.ventas.push({id:'lab-history-'+i,ubicacionId:flat.id,fecha:'2026-11-12T12:00:00Z',precioUnit:1,cantidad:1,anulada:false})}
test('R12: flat sale API must not read monthly history; tiered sale still does',async()=>{
 const app=appFor(current),shelf=await app.request('/api/ubicaciones','POST',{nombre:'Lab history',tipo:'socio',comisionSocio:40});
 const product=await app.request('/api/productos','POST',{nombre:'Lab sale',sku:'LAB-R12',barcode:'LAB-R12',precio:10,costo:2,stockInicial:5,ubicacionId:shelf.id});
 const path='/api/productos/'+product.id+'/venta';
 app.__historyReads=0;await app.request(path,'POST',{cantidad:1});assert.equal(app.__historyReads,0,'flat sale must not traverse history');
 await app.request('/api/ubicaciones/'+shelf.id,'PUT',{metaMensual:1000,escalasComision:tiers.escalasComision,usarComisionPropia:true});
 app.__historyReads=0;const r=await app.request(path,'POST',{cantidad:1});assert.equal(app.__historyReads,1,'active tier must read history once');
 const data=await app.request('/api/respaldo/exportar');assert.equal(data.ventas.find(v=>v.id===r.ventaId).split.comisionPct,10);
});
test('R12: 5000 generated effective terms preserve original entire split and only active tiers read history',()=>{
 const app=appFor(current),a=appFor(old);let x=939;const rnd=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n};
 for(let i=0;i<5000;i++){
 const u={...flat,tipo:rnd(4)?'socio':'propio',comisionSocio:rnd(101),metaMensual:rnd(2)?1000:0,escalasComision:rnd(2)?tiers.escalasComision:[],contribFija:rnd(100)/100,minimoGarantizado:rnd(100)/100,baseComision:rnd(2)?'margen':'bruto'};
 const pp=rnd(3)?null:rnd(101),gross=rnd(100000)/100,prev=rnd(300000)/100,cost=rnd(10000)/100;let calls=0;
 const expected=a.__T.split(u,gross,prev,cost,pp);
 const actual=app.__T.split(u,gross,()=>{calls++;return prev},cost,pp);
 assert.deepEqual(plain(actual),plain(expected),'seed '+i);
 assert.equal(calls,Number(u.tipo==='socio'&&pp===null&&!!u.metaMensual&&!!u.escalasComision.length),'reads '+i);
 }
});
test('R12: effective person tiers, product override and own rack preserve history semantics',()=>{
 const a=appFor(old),b=appFor(current);
 for(const app of [a,b]){seed(app,600);app.__T.promotoras.push({id:'lab-person',comisionBase:5,metaMensual:1000,escalasComision:tiers.escalasComision})}
 for(const [u,pct,calls] of [[flat,null,0],[tiers,null,1],[tiers,0,0],[{...flat,tipo:'propio'},null,0],[{...flat,promotoraId:'lab-person'},null,1],[{...flat,promotoraId:'lab-person'},20,0]]){
 b.__historyReads=0;
 assert.deepEqual(plain(b.__T.routeSplit(u,'2026-11',10,pct)),plain(a.__T.routeSplit(u,'2026-11',10,pct)));
 assert.equal(b.__historyReads,calls);
 }
});
test('R12 benchmark: paired randomized-order comparison of exact sale projection',()=>{
 const a=appFor(old),b=appFor(current);
 for(const app of [a,b]){
   for(let i=0;i<30000;i++)app.__T.ventas.push({id:'lab-history-'+i,ubicacionId:flat.id,fecha:new Date(Date.UTC(2026,10,1,0,0,i*79)).toISOString(),precioUnit:1,cantidad:1,anulada:false});
 }
 const stat=x=>{x=x.slice().sort((a,b)=>a-b);return {p50:x[Math.floor(x.length/2)],samples:x}};
 for(const u of [tiers,flat]){
 const before=()=>a.__T.routeSplit(u,'2026-11',10,null),after=()=>b.__T.routeSplit(u,'2026-11',10,null);
 assert.deepEqual(plain(before()),plain(after()));
 for(let i=0;i<5;i++){before();after()}
 const times=[[],[]];
 for(let i=0;i<21;i++)for(const j of (i%2?[1,0]:[0,1])){
   const t=performance.now();[before,after][j]();times[j].push(performance.now()-t);
 }
 const m=stat(times[0]),n=stat(times[1]);
 console.log('LAB_R12_PAIRED',JSON.stringify({scenario:u.metaMensual?'tier':'flat',records:30000,before:m,after:n,ratio:m.p50/n.p50}));
 }
});
