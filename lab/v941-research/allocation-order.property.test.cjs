'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const R=new Function('window',fs.readFileSync('docs/cartera.js','utf8')+';return window.AMG.Cartera;')({});
const fact=(id,tipo,d,ts)=>({id,tipo,ts,datos:{clienteId:'syn',...d}});
function history(n,id1,id2,clock){
 const h=[fact('a','cartera_cargo',{monto:n,opId:'c1'},1),fact('b','cartera_cargo',{monto:n,opId:'c2'},2),fact('p','cartera_abono',{monto:n,opId:'pay'},3)];
 const a=fact(id1,'cartera_aplicacion',{abonoId:'p',cargoKey:'cargo:a',monto:n,accion:'aplicar',opId:'alloc1'},4);
 const b=fact(id2,'cartera_aplicacion',{abonoId:'p',cargoKey:'cargo:b',monto:n,accion:'aplicar',opId:'alloc2'},4);
 if(clock){a.reloj={x:1};b.reloj={y:1}}
 return {h,a,b};
}
test('simultaneous canonically equivalent Unicode IDs must not depend on delivery order',()=>{
 const {h,a,b}=history(10,'é','e\u0301',false);
 const p=R.calcularSaldo([...h,a,b],'syn',[]),q=R.calcularSaldo([...h,b,a],'syn',[]);
 assert.deepEqual(p,q,'delivery order changes the applied debt');
 assert.deepEqual(p.aplicacionesAceptadas,['e\u0301']);
});
test('2000 generated simultaneous distinct identities choose a single deterministic winner',()=>{
 const ids=[['é','e\u0301'],['Å','A\u030a'],['a','A'],['z','ä'],['中','a'],['a|b','a:b']];
 for(let i=0;i<2000;i++){
 const n=1+i%1000,[x,y]=ids[i%ids.length],{h,a,b}=history(n,x,y,i%2);
 const p=R.calcularSaldo([...h,a,b],'syn',[]),q=R.calcularSaldo([...h,b,a],'syn',[]);
 assert.deepEqual(p,q,'history '+i);
 assert.equal(p.saldo,-n);assert.equal(p.conflictosAplicacion,1);
 assert.deepEqual(p.aplicacionesAceptadas,[x<y?x:y]);
 assert.equal(p.movimientos.filter(m=>m.tipo==='cargo').reduce((s,m)=>s+m.aplicado,0),n);
 }
});
test('different logical ranks and timestamps retain precedence',()=>{
 const {h,a,b}=history(10,'z','a',true);
 b.reloj={y:2};
 assert.deepEqual(R.calcularSaldo([...h,b,a],'syn',[]).aplicacionesAceptadas,['z']);
 delete a.reloj;delete b.reloj;b.ts=5;
 assert.deepEqual(R.calcularSaldo([...h,b,a],'syn',[]).aplicacionesAceptadas,['z']);
});
