'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process');
const R=require('../../docs/core/business-read-model.js'),F=require('../../docs/core/finance-report.js');
const load=(path,rm)=>new Function('module','globalThis','require',cp.execFileSync('git',['show','f61f4a24719ace85bf09e1044c7351966a85ee5c:'+path],{encoding:'utf8'})+';return module.exports')({exports:{}},{},()=>rm);
const O=load('docs/core/business-read-model.js'),OF=load('docs/core/finance-report.js',O);
const period={from:'2026-11-01',to:'2026-11-30'};
const sale=(id,precioUnit,extra={})=>({id,fecha:'2026-11-01',cantidad:1,precioUnit,costoUnit:0,noCommission:true,productoId:'p',...extra});
const a=sale('a',90071992547409.9,{devuelta:true,fechaDevolucion:'2026-11-02'});
test('F27 earnings exact net and profit after intermediate overflow',()=>{
 for(let i=1;i<=1000;i++){
 const b=sale('b',i/100);
 for(const sales of [[a,b],[b,a]]){
 const rows=F.earnings({sales,period});
 for(const row of rows){assert.equal(row.netCents,i,'earnings net must survive intermediate overflow');assert.equal(row.profitCents,i);assert.equal(row.units,1);assert.equal(row.costCents,0);}
 assert.equal(rows[0].netCents,R.businessResult({sales,period}).netCents);
 assert.doesNotThrow(()=>JSON.stringify(rows));
 }
 }
});
test('F27 earnings preserve unknown cost, real overflow and conflicting identities',()=>{
 const b=sale('b',.02),bad=sale('bad',1,{costoUnit:null});
 assert.equal(F.earnings({sales:[a,b,bad],period})[0].profitCents,null);
 assert.equal(F.earnings({sales:[{...a,devuelta:false},b],period})[0].netCents,null);
 assert.equal(F.earnings({sales:[a,b,{...b,precioUnit:3}],period})[0].netCents,null);
 assert.equal(F.earnings({sales:[sale('f',1,{cantidad:1.5})],period})[0].units,1.5);
});
test('F27 earnings 4000 ordinary histories and shared core preserve full output',()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 for(let k=0;k<4000;k++){
 const sales=Array.from({length:rnd(30)},()=>sale('s'+rnd(25),rnd(1000)/100,{cantidad:(1+rnd(10))/2,costoUnit:rnd(4)?rnd(100)/100:null,devuelta:rnd(3)===0,fechaDevolucion:rnd(3)?'2026-11-02':null,productoId:'p'+rnd(5)}));
 const input={sales,period},before=structuredClone(input);
 assert.deepEqual(R.businessResult(input),O.businessResult(input),'core '+k);
 assert.deepEqual(F.earnings(input),OF.earnings(input),'earnings '+k);
 assert.deepEqual(input,before);
 }
});
