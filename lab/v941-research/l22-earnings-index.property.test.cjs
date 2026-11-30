'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process');
const R=require('../../docs/core/business-read-model.js'),F=require('../../docs/core/finance-report.js');
const oldRM=new Function('module','globalThis',cp.execFileSync('git',['show','7f24a556b81878b08763e886982796093460e908:docs/core/business-read-model.js'],{encoding:'utf8'})+';return module.exports')({exports:{}},{});
const oldF=new Function('module','globalThis','require',cp.execFileSync('git',['show','7f24a556b81878b08763e886982796093460e908:docs/core/finance-report.js'],{encoding:'utf8'})+';return module.exports')({exports:{}},{},()=>oldRM);
const period={from:'2026-11-01',to:'2026-11-30'},zone='America/Guayaquil';
const sale=(extra={})=>({id:'s1',fecha:'2026-11-01',cantidad:1,precioUnit:35,costoUnit:10,productoId:'p',productoNombre:'P',split:{montoBruto:35,montoComisionSocio:0,montoNetoDueno:35},...extra});
test('L22 4000 generated histories preserve existing core and ordinary finance results',()=>{
 let x=941;const rnd=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n};
 for(let i=0;i<4000;i++){
 const sales=Array.from({length:rnd(30)},(_,j)=>sale({id:rnd(5)?'s'+j:null,precioUnit:rnd(100),split:undefined,comisionAsociado:rnd(5),netoCasa:rnd(10),productoId:'p'+rnd(4),ubicacionId:'u'+rnd(3),devuelta:rnd(3)===0,fechaDevolucion:'2026-11-15',anulada:rnd(8)===0,fecha:rnd(3)?'2026-11-01':'2026-10-01'}));
 if(sales.length&&rnd(2))sales.push(sales[0]);const input={sales,period,zone},before=structuredClone(input);
 const by=['product','shelf','associate','customer','payment','channel','event','weekday','hour'][rnd(9)];
 assert.deepEqual(F.earnings(input,by),oldF.earnings(input,by),'ordinary '+i);
 const conflicting={...input,sales:[...sales,sale(),sale({precioUnit:999})]};
 assert.deepEqual(R.businessResult(conflicting),oldRM.businessResult(conflicting),'core '+i);
 assert.deepEqual(input,before);
 }
});
test('L22 1000 conflict histories retain uncertainty only in affected product groups',()=>{
 for(let i=0;i<1000;i++){
 const a=sale(),b=sale({productoId:'other',productoNombre:'Other',precioUnit:i+1,split:{montoBruto:i+1,montoComisionSocio:0,montoNetoDueno:i+1}}),c=sale({id:'valid',productoId:'independent',productoNombre:'Independent'});
 for(const sales of [[a,b,c],[b,c,a],[c,a,b]]){
 const input={sales,period,zone},rows=F.earnings(input,'product');
 assert.equal(rows[0].netCents,null);assert.equal(rows[0].profitCents,null);
 for(const id of ['p','other'])assert.equal(rows.find(x=>x.key===id).profitCents,null);
 assert.equal(rows.find(x=>x.key==='independent').profitCents,2500);
 assert.equal(R.businessResult(input).netCents,null);
 }
 }
});
test('L22 detect conflicts across period before filter and preserve exact JSON replay',()=>{
 const a=sale(),b=sale({fecha:'2026-10-01'}),c=JSON.parse(JSON.stringify(a));
 for(const sales of [[a,b],[b,a]])assert.equal(F.earnings({sales,period,zone})[0].netCents,null);
 assert.deepEqual(F.earnings({sales:[a,c],period,zone}),F.earnings({sales:[a],period,zone}));
});
