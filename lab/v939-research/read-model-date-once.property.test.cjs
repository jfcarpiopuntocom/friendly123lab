'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process');
const baseline='b1dfef1ab3cd1a26c2a653e5060d16b59b64101f';
const path='docs/core/business-read-model.js';
const load=s=>new Function('module','globalThis',s.replace('return {stock,inventory,','return {__pair:typeof add==="function"?add:(a,b)=>sum([a,b]),stock,inventory,')+';return module.exports;')({exports:{}},{});
const old=load(execFileSync('git',['show',baseline+':'+path],{encoding:'utf8'})),R=load(fs.readFileSync(path,'utf8'));
function rng(){let x=939;return n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n}}
test('pair addition preserves sum semantics for signed zero, unsafe magnitudes and unknowns',()=>{
 const M=Number.MAX_SAFE_INTEGER;
 const values=[null,undefined,NaN,Infinity,-Infinity,-0,0,1,-1,.1,-.1,.5,1.5,M,-M,M+1,-M-1,1e30,-1e30,Number.MIN_VALUE,-Number.MIN_VALUE,'1','',true,false,{},[],1n,Symbol('x')];
 for(const a of values)for(const b of values)assert.ok(Object.is(R.__pair(a,b),old.sum([a,b])),'pair '+String(a)+','+String(b));
 const r=rng();
 for(let i=0;i<10000;i++){
 const a=(r(2)?1:-1)*r(100000000)/100,b=(r(2)?1:-1)*r(100000000)/100;
 assert.ok(Object.is(R.__pair(a,b),old.sum([a,b])));
 }
});
test('4000 scoped histories across date boundaries, zones, tax, adjustments and conflicts preserve complete projections',()=>{
 const r=rng(),dates=['2026-11-30T04:59:59Z','2026-11-30T05:00:00Z','2026-11-29','2026-11-30','2026-12-01T04:59:59Z','invalid',null,'2026-03-08T07:00:00Z','2026-11-01T05:30:00Z','2026-11-01T06:30:00Z'];
 for(let i=0;i<4000;i++){
 const sales=Array.from({length:r(30)},()=>({id:'s'+r(20),fecha:dates[r(dates.length)],cantidad:1+r(3),precioUnit:r(1000)/100,costoUnit:r(100)/100,devuelta:r(3)===0,fechaDevolucion:dates[r(dates.length)],anulada:r(10)===0,noCommission:true,ubicacionId:'u'+r(3),eventoId:'event'+r(2),direccionComision:r(2)?'casaPaga':'asociadoPaga',impuesto:r(3)?null:{modo:r(2)?'agregado':'incluido',monto:r(100)/100}}));
 const expenses=Array.from({length:r(15)},()=>({id:'e'+r(10),fecha:dates[r(dates.length)],monto:r(10000)/100,categoria:r(2)?'inventory':'other',ubicacionId:'u'+r(3)}));
 const adjustments=Array.from({length:r(10)},()=>{const m=r(100)/100;return {id:'a'+r(7),ventaId:'s'+r(20),fecha:dates[r(dates.length)],tipo:r(2)?'manual':'devolucion',montoComisionSocio:m,montoNetoDueno:-m}});
 const input={sales,expenses,adjustments,zone:['America/Guayaquil','America/New_York','UTC','invalid'][r(4)],month:r(2)?'2026-11':'',scope:[{}, {locationId:'u1'},{eventOccurrenceId:'event1'}][r(3)],coverage:{sales:r(10)>0,expenses:r(10)>0,adjustments:r(10)>0,coherent:r(10)>0}};
 const before=JSON.stringify(input);
 assert.deepEqual(R.businessResult(input),old.businessResult(input),'seed '+i);
 assert.equal(JSON.stringify(input),before);
 }
});
