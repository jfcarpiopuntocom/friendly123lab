'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{createHash}=require('node:crypto'),{test}=require('node:test'),{performance}=require('node:perf_hooks');
const file=process.env.PRODUCT_DIR+'/docs/cartera.js',base=fs.readFileSync(file,'utf8');
const blob=s=>createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex');
assert.equal(blob(base),'c33e1ce30e10179a8c34c7ed72acdaa72795679b');
const edits=[
 ['var undoKey = ab + "|" + ckUndo, previo','var undoKey = JSON.stringify([ab, ckUndo]), previo'],
 ['opIds[opId] !== ab + "|" + firmaRep','opIds[opId] !== JSON.stringify([ab, firmaRep])'],
 ['var k = ab + "|" + ck, cent','var k = JSON.stringify([ab, ck]), cent'],
 ['opIds[opId] = ab + "|" + _firmaPartesAplicacion(partes)','opIds[opId] = JSON.stringify([ab, _firmaPartesAplicacion(partes)])'],
 ['return { vigente: vigente, conflictos: conflictos, aceptadas: aceptadas };','return { porCargo: porCargo, porAbono: porAbono, conflictos: conflictos, aceptadas: aceptadas };'],
 ['    var apps = proyectado.vigente, porCargo = Object.create(null), porAbono = Object.create(null);\n    Object.keys(apps).forEach(function (k) {\n      var i = k.indexOf("|"), ab = k.slice(0, i), ck = k.slice(i + 1);\n      porCargo[ck] = (porCargo[ck] || 0) + apps[k];\n      porAbono[ab] = (porAbono[ab] || 0) + apps[k];\n    });','    var porCargo = proyectado.porCargo, porAbono = proyectado.porAbono;']
];
function patch(s,edits){for(const [a,b] of edits){assert.equal(s.split(a).length,2,'unique anchor '+a);s=s.replace(a,()=>b)}return s}
const candidate=patch(base,edits);
const load=s=>new Function('window',s+';return window.AMG.Cartera;')({});
const B=load(base),C=load(candidate);
const fact=(id,tipo,d,ts)=>({id,tipo,ts,datos:{clienteId:'syn',...d}});
const charge=(id,monto,ts)=>fact(id,'cartera_cargo',{monto,opId:'charge:'+id},ts);
const payment=(id,monto,ts)=>fact(id,'cartera_abono',{monto,opId:'pay:'+id},ts);
const apply=(id,abonoId,cargoKey,monto,ts,accion='aplicar',targetAplicacionId)=>fact(id,'cartera_aplicacion',{abonoId,cargoKey,monto,accion,opId:id,targetAplicacionId},ts);
const r=(m,h)=>m.calcularSaldo(h,'syn',[]);
const mov=(p,id)=>p.movimientos.find(x=>x.id===id);
const h1=[charge('c',35,1),payment('a|b',10,2),apply('alloc','a|b','cargo:c',10,3)];
const pair=[charge('y',30,1),charge('x|cargo:y',40,2),payment('p|cargo:x',10,3),payment('p',15,4),apply('a1','p|cargo:x','cargo:y',10,5),apply('a2','p','cargo:x|cargo:y',15,6)];
const h2=[...pair,apply('undo','p|cargo:x','cargo:y',0,7,'desaplicar','a1')];
function one(m){const p=r(m,h1);assert.equal(p.saldo,-25);assert.equal(p.conflictosAplicacion,0);assert.equal(mov(p,'c').aplicado,10);assert.equal(mov(p,'c').pendiente,25);assert.equal(mov(p,'a|b').sinAsignar,0)}
function two(m){const p=r(m,h2);assert.equal(p.saldo,-45);assert.equal(p.conflictosAplicacion,0);assert.equal(mov(p,'y').aplicado,0);assert.equal(mov(p,'x|cargo:y').aplicado,15);assert.equal(mov(p,'p|cargo:x').sinAsignar,10);assert.equal(mov(p,'p').sinAsignar,0)}
test('historical exact RED: balance is right but application disappears',()=>{assert.equal(mov(r(B,h1),'c').aplicado,0);assert.throws(()=>one(B),{code:'ERR_ASSERTION'});one(C)});
test('historical exact RED: undo aliases two distinct allocations',()=>{assert.equal(mov(r(B,h2),'x|cargo:y').aplicado,0);assert.throws(()=>two(B),{code:'ERR_ASSERTION'});two(C)});
test('undo of mismatched target is inert; replay retains single effect',()=>{
 const p=r(C,[...pair,apply('bad','p|cargo:x','cargo:y',0,7,'desaplicar','a2')]);
 assert.equal(mov(p,'y').aplicado,10);assert.equal(mov(p,'x|cargo:y').aplicado,15);
 const replay={...pair[4],id:'replay',ts:7};const q=r(C,[...pair,replay]);assert.equal(mov(q,'y').aplicado,10);assert.equal(mov(q,'x|cargo:y').aplicado,15);assert.equal(q.conflictosAplicacion,0);
});
function rng(seed=970){let x=seed;return n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n}}
test('3000 ordinary histories: full projection equality, no mutation',()=>{
 const rnd=rng();
 for(let i=0;i<3000;i++){
  const h=[charge('c0',30,1),charge('c1',40,2),payment('p0',25,3),payment('p1',10,4)];
  for(let j=0,n=rnd(30);j<n;j++){const ab='p'+rnd(2),ck='cargo:c'+rnd(2),act=rnd(4)?'aplicar':'desaplicar';h.push(apply('a'+j,ab,ck,1+rnd(15),5+j,act,rnd(2)?'a'+rnd(j+1):undefined))}
  const original=JSON.stringify(h);assert.deepEqual(r(C,h),r(B,h),'seed '+i);assert.equal(JSON.stringify(h),original);
 }
});
test('1000 adversarial identities: integer conservation, replay and undo',()=>{
 const rnd=rng(971),ids=['p|a','|','p||b','é','p:"x"','p\\b','p\u0000c'];
 for(let i=0;i<1000;i++){
  const id=ids[rnd(ids.length)],cargo='c|'+i,paid=1+rnd(30),amount=1+rnd(paid);
  const h=[charge(cargo,35,1),payment(id,paid,2),apply('a',id,'cargo:'+cargo,amount,3)];
  const p=r(C,h);assert.equal(mov(p,cargo).aplicado,amount);assert.equal(mov(p,id).sinAsignar,paid-amount);assert.equal(p.saldo,paid-35);assert.equal(p.conflictosAplicacion,0);
  const q=r(C,[...h,{...h[2],id:'replay',ts:4}]);assert.equal(mov(q,cargo).aplicado,amount);assert.equal(mov(q,id).sinAsignar,paid-amount);
  const u=r(C,[...h,apply('u',id,'cargo:'+cargo,0,4,'desaplicar','a')]);assert.equal(mov(u,cargo).aplicado,0);assert.equal(mov(u,id).sinAsignar,paid);
 }
});
test('mutation: removing tuple pair encoding must fail targeted collision property',()=>{
 const mutant=load(patch(candidate,[[edits[0][1],edits[0][0]],[edits[2][1],edits[2][0]]]));assert.throws(()=>two(mutant),{code:'ERR_ASSERTION'});
});
test('source budget and benchmark: exact projections, small and large histories',()=>{
 assert.ok(Buffer.byteLength(candidate)<Buffer.byteLength(base));const samples=[];
 for(const count of [10,1000,10000]){
  const h=[];for(let i=0;i<count;i++){h.push(charge('c'+i,2,3*i+1),payment('p'+i,1,3*i+2),apply('a'+i,'p'+i,'cargo:c'+i,1,3*i+3))}
  assert.deepEqual(r(C,h),r(B,h));const t=[[],[]];for(let i=0;i<5;i++)for(const j of i%2?[1,0]:[0,1]){const start=performance.now();r(j?C:B,h);t[j].push(performance.now()-start)}const med=a=>[...a].sort((x,y)=>x-y)[2];samples.push({count,base:t[0],candidate:t[1],p50:[med(t[0]),med(t[1])]});
 }
 console.log('TUPLE_BENCH',JSON.stringify({baseBytes:Buffer.byteLength(base),candidateBytes:Buffer.byteLength(candidate),samples}));
});
if(process.env.APPLY_CANDIDATE==='1')fs.writeFileSync(file,candidate);
