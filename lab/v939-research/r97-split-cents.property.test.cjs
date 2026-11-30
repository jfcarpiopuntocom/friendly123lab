'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process');
const {browser}=require('../../test/helpers/browser.cjs');
const load=s=>{const a=s.indexOf('  function pctDeLaVenta('),b=s.indexOf('  /* Se conservan los nombres viejos',a);assert.ok(a>=0&&b>a);return new Function(s.slice(a,b)+';return repartir;')()};
const R=load(fs.readFileSync('docs/mock-backend.js','utf8'));
const old=load(execFileSync('git',['show','00fd1113d33560b8e01335a6637a763f24ed0313:docs/mock-backend.js'],{encoding:'utf8'}));
const cents=n=>Math.round(n*100);
function conserved(v){assert.equal(v.montoComisionSocio,+(v.montoComisionSocio.toFixed(2)));assert.equal(v.montoNetoDueno,+(v.montoNetoDueno.toFixed(2)));assert.equal(cents(v.montoComisionSocio)+cents(v.montoNetoDueno),cents(v.montoBruto));assert.ok(v.montoNetoDueno>=0&&v.montoComisionSocio>=0)}
function rng(){let x=939;return n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n}}
const base={pct:10,base:'bruto',contribFija:0,minimoGarantizado:0,escalas:[]};
test('R97: half-cent legacy gross cannot lose a cent between commission and house',()=>{
 const v=R(base,.055,0,0);conserved(v);assert.equal(v.montoBruto,.06);assert.equal(v.montoComisionSocio,.01);assert.equal(v.montoNetoDueno,.05);
});
test('R97: minimum guarantee accepted through real backend must produce cents in the sealed sale',async()=>{
 const app=browser();
 const shelf=await app.request('/api/ubicaciones','POST',{nombre:'Lab R97',tipo:'socio',comisionSocio:0});
 await app.request('/api/ubicaciones/'+shelf.id,'PUT',{minimoGarantizado:.055,usarComisionPropia:true,comisionSocio:0});
 const prod=await app.request('/api/productos','POST',{nombre:'Lab R97 product',sku:'LAB-R97',barcode:'LAB-R97',precio:1,costo:0,stockInicial:5,ubicacionId:shelf.id});
 const r=await app.request('/api/productos/'+prod.id+'/venta','POST',{cantidad:1});
 const b=await app.request('/api/respaldo/exportar');
 const sale=b.ventas.find(v=>v.id===r.ventaId);assert.ok(sale&&sale.split,'actual sale must be present with commission split');
 assert.equal(sale.split.montoBruto,1);assert.equal(sale.split.montoComisionSocio,.06);assert.equal(sale.split.montoNetoDueno,.94);conserved(sale.split);
});
test('R98: 10000 cent-domain histories preserve entire historical split including tiers and margin',()=>{
 const r=rng();
 for(let i=0;i<10000;i++){
 const gross=r(1000000)/100,t={pct:r(10001)/100,base:r(2)?'margen':'bruto',contribFija:r(10000)/100,minimoGarantizado:r(10000)/100,escalas:r(2)?[{hasta:50,comision:12.5},{hasta:100,comision:40}]:[],metaMensual:1000};
 const cost=r(200000)/100,prev=r(150000)/100;
 const v=R(t,gross,prev,cost);assert.deepEqual(v,old(t,gross,prev,cost),'legacy seed '+i);conserved(v);
 }
});
test('R97: 10000 fractional legacy histories obey exact recorded cents',()=>{
 const r=rng();
 for(let i=0;i<10000;i++){
 const gross=r(1000000)/1000,t={...base,pct:r(10001)/100,base:r(2)?'margen':'bruto',contribFija:r(10000)/1000,minimoGarantizado:r(10000)/1000};
 conserved(R(t,gross,r(150000)/100,r(200000)/1000));
 }
});

test('R97: optional PocketBase adapter conserves the same recorded cents',()=>{
 const vm=require('node:vm'),src=fs.readFileSync('docs/pocketbase-client.js','utf8'),i=src.lastIndexOf('})();');
 const w={localStorage:{getItem:k=>k==='F123_PB_URL'?'http://pb.fixture.invalid':null},fetch:async()=>{throw Error('no network')},console:{info(){},error(){},log(){},warn(){}},document:{addEventListener(){}},Response,URL,URLSearchParams,JSON,Date};w.window=w;vm.createContext(w);
 vm.runInContext(src.slice(0,i)+'window.__split=calcularSplitVenta;\n'+src.slice(i),w);
 for(const [gross,min,pct] of [[.055,0,10],[1,.055,0],[.035,.001,50]]){
 const v=w.__split({tipo:'socio',comisionSocio:pct,minimoGarantizado:min},gross,0,0);
 conserved(v);const expected=R({...base,pct,minimoGarantizado:min},gross,0,0);
 for(const k of ['montoBruto','montoComisionSocio','montoNetoDueno'])assert.equal(v[k],expected[k]);
 }
});
