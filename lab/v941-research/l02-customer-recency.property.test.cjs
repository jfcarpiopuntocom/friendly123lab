'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process'),fs=require('node:fs');
const path='src/dashboard/dashboard-main.js',before=cp.execFileSync('git',['show','24b5dcd28f6dc18523801c9c56778d3da551474b:'+path],{encoding:'utf8'}),after=fs.readFileSync(path,'utf8');
const now=Date.UTC(2026,10,30);
function extract(s){const a=s.indexOf(s.includes('  function nombreClienteNormalizado(')?'  function nombreClienteNormalizado(':'  function ventaEsDeCliente('),b=s.indexOf('  /* ---------------------------------------------------------------- VISTAS',a);assert.ok(a>=0&&b>a);return s.slice(a,b);}
function run(s,datos,DateClass=class extends Date{static now(){return now}}){return new Function('datos','Date',extract(s)+';return clientesConCompras()')(datos,DateClass);}
test('L02 customer recency: 6000 diverse histories preserve full rows, including legacy attribution and invalid dates',()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 const values=['a','b',' A ','B','é','e\u0301','',0,null,undefined,'__proto__',2,'2',[]],dates=[null,'invalid','1960-01-01','1970-01-01','2026-11-30','2026-12-01','2026-11-30T00:05:00Z','2026-11-30T00:05:01Z'];
 for(let i=0;i<6000;i++){
 const clientes=Array.from({length:rnd(18)},()=>({id:values[rnd(values.length)],nombre:values[rnd(values.length)],recencia:[null,undefined,0,2,'pending'][rnd(5)]}));
 const ventas=Array.from({length:rnd(40)},()=>({clienteId:values[rnd(values.length)],clienteNombre:values[rnd(values.length)],anulada:rnd(5)===0,fecha:dates[rnd(dates.length)]}));
 const datos={clientes,ventas},saved=structuredClone(datos);
 assert.deepEqual(run(after,datos),run(before,datos),'history '+i);assert.deepEqual(datos,saved);
 }
});
test('L02 customer recency: stable ID wins, name-only ambiguity never attributes, future and invalid remain pending',()=>{
 const clientes=[{id:'1',nombre:' Ana '},{id:'2',nombre:'ana'},{id:'3',nombre:'B'},{id:'4',nombre:'C'},{id:'5',nombre:'D'},{id:'6',nombre:'E'},{id:'7',nombre:'F',recencia:7}];
 const ventas=[{clienteNombre:'ANA',fecha:'2026-11-30'},{clienteId:'1',clienteNombre:'B',fecha:'2026-11-29'},{clienteNombre:' b ',fecha:'2026-11-28'},{clienteId:'4',fecha:'2026-12-01'},{clienteId:'5',fecha:'1970-01-01'},{clienteId:'5',fecha:'invalid'},{clienteId:'6',fecha:'2026-11-30',anulada:true},{clienteId:'7',fecha:'2026-11-30'}];
 const rows=run(after,{clientes,ventas});assert.deepEqual(rows,run(before,{clientes,ventas}));assert.deepEqual(rows.map(c=>c.recencia),[1,undefined,2,'pending',Math.floor(now/86400000),undefined,7]);
});
test('L02 customer recency: causal upper bound on sale ID reads',()=>{
 const n=1000,clientes=Array.from({length:100},(_,i)=>({id:'c'+i,nombre:'Customer '+i}));let reads=0;
 const ventas=Array.from({length:n},(_,i)=>({get clienteId(){reads++;return 'c'+i%100;},fecha:'2026-11-29'}));
 const rows=run(after,{clientes,ventas});assert.equal(rows.length,100);assert.ok(rows.every(c=>c.recencia===1));assert.ok(reads<=2*n,'must avoid repeated sale identity reads');
});
test('L02 customer recency: no work when all recencies are supplied',()=>{
 const clientes=[{id:'x',nombre:'X',recencia:0}],ventas=[{get clienteId(){throw Error('unnecessary scan')}}];const r=run(after,{clientes,ventas});assert.deepEqual(r,clientes);assert.notEqual(r,clientes);assert.equal(r[0],clientes[0]);
});

test('L02 customer recency: truthy historical IDs that stringify to empty remain distinct from name fallback',()=>{const datos={clientes:[{id:[],nombre:'x'},{id:'other',nombre:'y'}],ventas:[{clienteId:[],clienteNombre:'y',fecha:'2026-11-29'}]};assert.deepEqual(run(after,datos),run(before,datos));assert.equal(run(after,datos)[0].recencia,1);assert.equal(run(after,datos)[1].recencia,undefined);});
