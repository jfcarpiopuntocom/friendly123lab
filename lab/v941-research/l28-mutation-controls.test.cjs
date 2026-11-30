'use strict';
// L28: mutation controls against actual shipped source, in isolated module instances.
// No source file is edited, and no test or mutation contacts a service.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const paths={finance:'docs/core/business-read-model.js',commissions:'docs/core/commission-history.js'};
const source=k=>fs.readFileSync(paths[k],'utf8');
const load=(s)=>new Function('module','globalThis',s+';return module.exports;')({exports:{}},{});
function mutate(s,old,next){assert.equal(s.split(old).length,2,'mutation anchor must match once');return s.replace(old,next);}
const sale=(id,price,extra={})=>({id,fecha:'2026-11-01',cantidad:1,precioUnit:price,costoUnit:0,...extra});
const a=sale('a',90071992547409.9,{devuelta:true,fechaDevolucion:'2026-11-02'}),b=sale('b',.02);
function checkNet(R){
 for(const sales of [[a,b],[b,a]])assert.equal(R.businessResult({sales,month:'2026-11'}).netCents,2,'L28: exact net');
}
function checkUnknown(R){
 const bad=sale('bad',null);
 assert.equal(R.businessResult({sales:[bad,b],month:'2026-11'}).netCents,null,'L28: unknown must not become known');
}
const split={id:'s',fecha:'2026-11-01',cantidad:1,precioUnit:35,comisionAsociado:10,reparto:[{promotoraId:'é',rol:'vendedor',monto:5},{promotoraId:'e\u0301',rol:'vendedor',monto:5}]};
function checkReplay(R){
 const v=R.project({sales:[split,{...split,reparto:split.reparto.slice().reverse()}],group:'total'}).totals;
 assert.equal(v.conflicts,0,'L28: identical share multiset');
 assert.equal(v.commission,10);
}
test('L28 control: unmodified modules satisfy all three properties',()=>{
 checkNet(load(source('finance')));checkUnknown(load(source('finance')));checkReplay(load(source('commissions')));
});
test('L28 mutant 1: early overflow poisoning is killed by exact-net property',()=>{
 const R=load(mutate(source('finance'),'return Number.isSafeInteger(n)?n:BigInt(a)+BigInt(b);','return Number.isSafeInteger(n)?n:null;'));
 assert.throws(()=>checkNet(R),/L28: exact net/);
});
test('L28 mutant 2: erasing unknown evidence is killed by null propagation property',()=>{
 const R=load(mutate(source('finance'),'if(a===null||!Number.isSafeInteger(b))return null;','if(a===null||!Number.isSafeInteger(b))return 0;'));
 assert.throws(()=>checkUnknown(R),/L28: unknown must not become known/);
});
test('L28 mutant 3: locale-sensitive signature sorting is killed by Unicode replay property',()=>{
 const R=load(mutate(source('commissions'),'}).map(function(part){return JSON.stringify(part);}).sort():null','}).sort(function(a,b){return JSON.stringify(a).localeCompare(JSON.stringify(b));}):null'));
 assert.throws(()=>checkReplay(R),/L28: identical share multiset/);
});
