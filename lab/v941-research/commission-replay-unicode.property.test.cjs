'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('../../docs/core/commission-history.js');
const sale=(id,a,b,n=5)=>({id,fecha:'2026-11-01',cantidad:1,precioUnit:35,comisionAsociado:2*n,reparto:[{promotoraId:a,rol:'vendedor',monto:n},{promotoraId:b,rol:'vendedor',monto:n}]});
test('C149 replay of distinct Unicode identities cannot create a false economic conflict',()=>{
 const a=sale('s','é','e\u0301'),b={...a,reparto:a.reparto.slice().reverse()};
 for(const sales of [[a,b],[b,a]]){
 const r=R.project({sales,group:'total'}).totals;
 assert.equal(r.conflicts,0,'identical economic shares must not conflict under permutation');
 assert.equal(r.count,1);assert.equal(r.gross,35);assert.equal(r.commission,10);
 }
});
test('1000 histories: exact canonical multiset preserves multiplicity, role and monetary conflict',()=>{
 const ids=[['é','e\u0301'],['Å','A\u030a'],['a','A'],['z','ä'],['中','a'],['a|b','a:b']];
 for(let i=0;i<1000;i++){
 const [x,y]=ids[i%ids.length],n=1+(i%15)/100,a=sale('s'+i,x,y,n),b={...a,reparto:a.reparto.slice().reverse()};
 for(const lang of ['es','en'])for(const sales of [[a,b],[b,a]]){
 const r=R.project({sales,lang,group:'total'}).totals;
 assert.equal(r.conflicts,0);assert.equal(r.count,1);
 assert.equal(Math.round(r.commission*100),Math.round(2*n*100));
 }
 for(const changed of [{...b,reparto:[{...b.reparto[0],monto:n+.01},b.reparto[1]]},{...b,reparto:[{...b.reparto[0],rol:'asistente'},b.reparto[1]]},{...b,reparto:b.reparto.concat(b.reparto[0])}]){
 const r=R.project({sales:[a,changed],group:'total'}).totals;
 assert.equal(r.conflicts,1);assert.equal(r.count,0);
 }
 }
});
