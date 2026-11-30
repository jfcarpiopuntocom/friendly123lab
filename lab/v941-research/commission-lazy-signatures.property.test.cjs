'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const load=s=>new Function('module',s+';return module.exports;')({exports:{}});
const old=load(cp.execFileSync('git',['show','aaff88dbe74268040718118854f064909ed1ca35:docs/core/commission-history.js'],{encoding:'utf8'}));
const R=load(fs.readFileSync('docs/core/commission-history.js','utf8'));
test('4000 histories: lazy conflict signatures preserve all six views and input immutability',()=>{
 let x=941;const rnd=n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n};
 for(let i=0;i<4000;i++){
 const sales=Array.from({length:rnd(35)},()=>({id:rnd(5)?'s'+rnd(20):null,fecha:rnd(3)?'2026-11-02T12:00:00Z':'2026-10-10',cantidad:1+rnd(3),precioUnit:rnd(10),productoId:'p'+rnd(3),ubicacionId:'u'+rnd(3),clienteId:'c'+rnd(3),promotoraId:'a'+rnd(3),asociadoNombre:'a'+rnd(3),comisionAsociado:rnd(5),anulada:rnd(7)===0,borrado:rnd(8)===0,reparto:rnd(3)?undefined:[{promotoraId:'a1',monto:1},{promotoraId:'a2',monto:2}]}));
 const input={sales,group:old.views[rnd(old.views.length)],lang:rnd(2)?'es':'en',zone:'America/Guayaquil',from:rnd(2)?'2026-11-01':'',filtros:rnd(3)?{}:{comisionista:['a1'],producto:['p1']},associateDetails:true},before=structuredClone(input);
 assert.deepEqual(R.project(input),old.project(input),'history '+i);assert.deepEqual(input,before);
 }
});
test('historical replay: conflicting economic, client and associate copies outside selected period still checked',()=>{
 const a={id:'s',fecha:'2026-11-01',cantidad:1,precioUnit:10,comisionAsociado:2,clienteId:'c',promotoraId:'p',asociadoNombre:'A'};
 for(const b of [{...a},{...a,fecha:'2026-10-01'},{...a,clienteId:'other'},{...a,asociadoNombre:'Other'},{...a,precioUnit:99}]){
 for(const group of old.views)for(const sales of [[a,b],[b,a],[a,a,b,b]]){const input={sales,group,from:'2026-11-01',lang:'es'};assert.deepEqual(R.project(input),old.project(input));}
 }
});
