'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('../../docs/core/commission-history.js');
const a={id:'s',fecha:'2026-11-01',cantidad:1,precioUnit:35,comisionAsociado:10,asociadoNombre:'A',asistenteNombre:'B',reparto:[{monto:7},{monto:3}]};
const b={...a,reparto:a.reparto.slice().reverse()};
test('control: explicit legacy roles preserve share identity under replay',()=>{
 const v={...a,reparto:[{rol:'vendedor',monto:7},{rol:'asistente',monto:3}]};
 const w={...v,reparto:v.reparto.slice().reverse()};
 for(const sales of [[v,w],[w,v]]){
 const r=R.project({sales,group:'comisionista',associateDetails:true});
 assert.equal(r.totals.associateConflicts,0);
 assert.equal(r.groups.find(g=>g.id==='A').commission,7);
 assert.equal(r.groups.find(g=>g.id==='B').commission,3);
 }
});
test('legacy position-only shares cannot certify who receives 7 vs 3 after reordered replay',()=>{
 for(const sales of [[a,b],[b,a]]){
 const r=R.project({sales,group:'comisionista',associateDetails:true});
 assert.equal(r.totals.associateConflicts,1,'position-only attribution is ambiguous');
 assert.equal(r.totals.commission,10);assert.equal(r.totals.unknownCommission,0);
 assert.equal(r.groups.length,1);assert.equal(r.groups[0].id,'__f123_comisionista_por_verificar__');
 }
});
test('filtered legacy conflict must not certify full or arbitrary associate commission',()=>{
 for(const sales of [[a,b],[b,a]]){
 const r=R.project({sales,group:'comisionista',filtros:{comisionista:['A']},associateDetails:true});
 assert.equal(r.totals.unknownCommission,1,'filtered attribution must be unknown');
 }
});
