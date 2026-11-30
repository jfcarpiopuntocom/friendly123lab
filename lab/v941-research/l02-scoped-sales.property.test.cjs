'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const RM=require('../../docs/core/business-read-model.js');
const source=fs.readFileSync('docs/core/finance-report.js','utf8');
const load=(s,rm=RM)=>new Function('module','globalThis','require',s+';return module.exports')({exports:{}},{},()=>rm);
const old=load(cp.execFileSync('git',['show','31d32eaf1274e2b7b297387e8aa4a5b18597fc39:docs/core/finance-report.js'],{encoding:'utf8'})),now=load(source);
const period={from:'2026-11-01',to:'2026-11-30'};
const sale=(id,loc,extra={})=>({id,ubicacionId:loc,ubicacionNombre:loc,eventoId:loc,eventoNombre:loc,fecha:'2026-11-01',cantidad:1,precioUnit:35,costoUnit:10,noCommission:true,...extra});
test('L02 cross-scope conflicting evidence survives the index, including deleted and out-of-period copies',()=>{
 const a=sale('conflict','a'),b=sale('conflict','b',{borrado:true,fecha:'2026-10-01',precioUnit:99}),c=sale('good','b'),d=sale('other','c');
 for(const sales of [[a,b,c,d],[d,b,c,a],[a,c,b,d]])for(const events of [false,true]){
 const input={sales,period},rows=now.build(input,events);
 assert.deepEqual(rows,old.build(input,events));
 assert.equal(rows[0].result.netCents,null);
 const ra=rows.find(r=>r.result.warnings.includes('conflicting-sale'));
 assert.ok(ra);assert.equal(ra.result.netCents,null);
 }
 // Mutant naive filtering would erase the other copy and certify $35.
 const original=RM.businessResult({sales:[a,b,c,d],period,scope:{locationId:'a'}});
 const naive=RM.businessResult({sales:[a],period,scope:{locationId:'a'}});
 assert.equal(original.netCents,null);assert.equal(naive.netCents,3500);
});
test('L02 5000 generated histories preserve every field, row order, scope, and immutable inputs',()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 const loc=['a','b',0,'0',null,'todas',1,'1','__proto__',''],dates=['2026-11-01','2026-10-01','2026-11-01T04:59:00Z',null,'invalid'];
 for(let i=0;i<5000;i++){
 const sales=Array.from({length:rnd(35)},()=>({id:rnd(5)?'s'+rnd(20):[null,'',0][rnd(3)],ubicacionId:loc[rnd(loc.length)],ubicacionNombre:'rack'+rnd(3),eventoId:rnd(3)?'e'+rnd(5):null,eventoNombre:rnd(3)?'event'+rnd(4):'',eventoFecha:dates[rnd(dates.length)],fecha:dates[rnd(dates.length)],fechaLocal:rnd(5)?'':'2026-11-02',relojDesfaseMs:rnd(3)?0:120000,cantidad:1+rnd(4),precioUnit:rnd(100),costoUnit:rnd(3)?rnd(10):null,noCommission:true,borrado:rnd(6)===0,anulada:rnd(7)===0,devuelta:rnd(3)===0,fechaDevolucion:dates[rnd(dates.length)]}));
 if(sales.length&&rnd(2))sales.push(sales[rnd(sales.length)]);
 const expenses=Array.from({length:rnd(12)},()=>({id:'g'+rnd(8),ubicacionId:loc[rnd(loc.length)],eventoId:rnd(2)?'e'+rnd(4):null,eventKey:rnd(3)?undefined:'id:e1',fecha:dates[rnd(dates.length)],monto:rnd(100),categoria:rnd(4)?'general':'inventory'}));
 const input={sales,expenses,adjustments:rnd(7)?[]:[{id:'adj',ventaId:'s1',fecha:'2026-11-01',montoComisionSocio:1,montoNetoDueno:-1}],period,coverage:{sales:rnd(10)!==0,coherent:rnd(10)!==0},zone:['America/Guayaquil','UTC','Europe/Madrid'][rnd(3)]},before=structuredClone(input);
 for(const events of [false,true])assert.deepEqual(now.build(input,events),old.build(input,events),'history '+i+' '+events);
 assert.deepEqual(input,before);
 }
});
test('L02 bounded work: 10000 sales and 100 groups present exactly 20000 sales to the core',()=>{
 const sales=Array.from({length:10000},(_,i)=>sale('s'+i,'r'+i%100)),input={sales,period};
 let count=0,calls=0;
 const instrumented=load(source,{...RM,businessResult(x){count+=(x.sales||[]).length;calls++;return RM.businessResult(x);}});
 const rows=instrumented.build(input,false);
 assert.equal(rows.length,101);assert.equal(rows[0].result.netCents,35000000);
 assert.equal(calls,101);assert.equal(count,20000,'scoped report must not send all history to each rack');
 assert.deepEqual(rows,old.build(input,false));
});
test('L02 adjustments retain original complete evidence path, including old sales and missing IDs',()=>{
 const sales=[sale('old','a',{fecha:'2026-10-01'}),sale('current','b'),sale('','b'),sale('','a')];
 for(const adjustment of [{id:'x',ventaId:'old',fecha:'2026-11-10',montoComisionSocio:1,montoNetoDueno:-1},{id:'y',ventaId:'',fecha:'2026-11-10',montoComisionSocio:1,montoNetoDueno:-1}]){
 const input={sales,period,adjustments:[adjustment]};let count=0;
 const instrumented=load(source,{...RM,businessResult(x){count+=x.sales.length;return RM.businessResult(x);}});
 assert.deepEqual(instrumented.build(input,false),old.build(input,false));assert.equal(count,12);
 }
});

test('L02 adversarial fanout falls back instead of retaining quadratic references',()=>{
 const sales=Array.from({length:120},(_,i)=>sale('same','r'+i)),input={sales,period};
 let count=0;
 const instrumented=load(source,{...RM,businessResult(x){count+=x.sales.length;return RM.businessResult(x);}});
 assert.deepEqual(instrumented.build(input,false),old.build(input,false));
 assert.equal(count,120*121);
});

test('L02 legacy truthy location ID coercing to empty string preserves scope membership',()=>{
 const input={sales:[sale('a',[]),sale('b',null),sale('c','r')],period};
 const rows=now.build(input,false);
 assert.deepEqual(rows,old.build(input,false));
 assert.equal(rows[1].result.netCents,7000);
});
