'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process');
const load=s=>new Function('window',s+';return window.AMG.Cartera;')({});
const R=load(fs.readFileSync('docs/cartera.js','utf8'));
const old=load(execFileSync('git',['show','86c387228d19d231de6bf0ba5c5626efb15077b7:docs/cartera.js'],{encoding:'utf8'}));
const fact=(id,tipo,d,ts)=>({id,tipo,ts,datos:{clienteId:'syn',...d}});
const charge=(id,amount,ts)=>fact(id,'cartera_cargo',{monto:amount,opId:'charge:'+id},ts);
const payment=(id,amount,ts)=>fact(id,'cartera_abono',{monto:amount,opId:'pay:'+id},ts);
const apply=(id,abonoId,cargoKey,monto,ts,accion='aplicar')=>fact(id,'cartera_aplicacion',{abonoId,cargoKey,monto,accion,opId:id},ts);
function rng(){let x=939;return n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n}}
const get=(r,id)=>r.movimientos.find(m=>m.id===id);
test('separator in payment ID must not make accepted allocation disappear',()=>{
 const h=[charge('c',35,1),payment('a|b',10,2),apply('alloc','a|b','cargo:c',10,3)];
 const r=R.calcularSaldo(h,'syn',[]);
 assert.equal(r.saldo,-25);assert.equal(get(r,'c').aplicado,10);
 assert.equal(get(r,'a|b').sinAsignar,0);assert.equal(r.conflictosAplicacion,0);
});
test('injective pair identity: undo one colliding legacy tuple leaves other untouched',()=>{
 const h=[charge('y',30,1),charge('x|cargo:y',40,2),payment('p|cargo:x',10,3),payment('p',15,4),
 apply('a1','p|cargo:x','cargo:y',10,5),apply('a2','p','cargo:x|cargo:y',15,6),
 apply('undo','p|cargo:x','cargo:y',0,7,'desaplicar')];
 const r=R.calcularSaldo(h,'syn',[]);
 assert.equal(r.saldo,-45);
 assert.equal(get(r,'y').aplicado,0);assert.equal(get(r,'x|cargo:y').aplicado,15);
 assert.equal(get(r,'p|cargo:x').sinAsignar,10);assert.equal(get(r,'p').sinAsignar,0);
 assert.equal(r.conflictosAplicacion,0);
});
test('2000 historical allocation histories match full legacy projection on ordinary IDs',()=>{
 const rnd=rng();
 for(let i=0;i<2000;i++){
 const h=[charge('c0',30,1),charge('c1',40,2),payment('p0',25,3),payment('p1',10,4)];
 for(let j=0,n=rnd(30);j<n;j++){const ab='p'+rnd(2),ck='cargo:c'+rnd(2);h.push(apply('a'+j,ab,ck,1+rnd(15),5+j,rnd(4)?'aplicar':'desaplicar'));}
 // Exact compatibility of full projection, including accepted/rejected events.
 const before=JSON.stringify(h);
 assert.deepEqual(R.calcularSaldo(h,'syn',[]),old.calcularSaldo(h,'syn',[]),'seed '+i);
 assert.equal(JSON.stringify(h),before);
 }
});
test('1000 generated allocations across delimiter and Unicode IDs conserve both sides',()=>{
 const rnd=rng(),ids=['p|a','|','p||b','é','p:"x"','p\\b','p\u0000c'];
 for(let i=0;i<1000;i++){
 const id=ids[rnd(ids.length)],cargo='c|'+i,paid=1+rnd(30),amount=1+rnd(paid);
 const h=[charge(cargo,35,1),payment(id,paid,2),apply('a',id,'cargo:'+cargo,amount,3)];
 const r=R.calcularSaldo(h,'syn',[]);
 assert.equal(get(r,cargo).aplicado,amount);assert.equal(get(r,id).sinAsignar,paid-amount);
 assert.equal(r.saldo,paid-35);assert.equal(r.conflictosAplicacion,0);
 const undone=R.calcularSaldo([...h,apply('u',id,'cargo:'+cargo,0,4,'desaplicar')],'syn',[]);
 assert.equal(get(undone,cargo).aplicado,0);assert.equal(get(undone,id).sinAsignar,paid);
 }
});
