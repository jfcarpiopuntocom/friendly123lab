'use strict';
// Independent cent-denominated oracle: nested Maps, not concatenated/JSON pair keys.
// Synthetic historical records only; two payment identities, two cargo identities.
// Undo removes the full active pair only when its target is active.
// Unique timestamps; no claims about unbounded histories or sync transport.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=process.env.PRODUCT_DIR;
const source=fs.readFileSync(path.join(root,'docs/cartera.js'),'utf8');
const base=fs.readFileSync(path.join(root,'docs/cartera.original.js'),'utf8');
const load=s=>new Function('window',s+';return window.AMG.Cartera;')({});
const C=load(source),B=load(base);
const ps=['p|cargo:x','p'],cs=['y','x|cargo:y'];
const limitsP=[2300,1700],limitsC=[2800,3100];
const fact=(id,tipo,d,ts)=>({id,tipo,ts,datos:{clienteId:'syn',...d}});
const fixed=()=>[
 ...cs.map((id,i)=>fact(id,'cartera_cargo',{monto:limitsC[i]/100,opId:'charge'+i},i+1)),
 ...ps.map((id,i)=>fact(id,'cartera_abono',{monto:limitsP[i]/100,opId:'payment'+i},i+3))
];
function oracle(events){
 const pairs=new Map(ps.map(p=>[p,new Map()]));
 const used=new Map();let conflicts=0;const accepted=[];
 const totalP=p=>[...pairs.get(p).values()].reduce((n,x)=>n+x.cents,0);
 const totalC=c=>[...pairs.values()].reduce((n,m)=>n+(m.get(c)?.cents||0),0);
 const matches=(a,b)=>a.p===b.p&&a.kind===b.kind&&a.target===b.target&&a.parts.length===b.parts.length&&a.parts.every(x=>b.parts.some(y=>x.c===y.c&&x.n===y.n));
 for(const e of events){
  const previous=used.get(e.op);
  if(previous){if(matches(previous,e))accepted.push(e.id);else conflicts++;continue;}
  const m=pairs.get(e.p);
  if(e.kind==='undo'){
   const c=e.parts[0].c,x=m.get(c);
   if(x&&(!e.target||x.ids.has(e.target))){m.delete(c);used.set(e.op,e);}
   accepted.push(e.id);continue;
  }
  if(e.parts.reduce((n,x)=>n+x.n,0)+totalP(e.p)>limitsP[ps.indexOf(e.p)]||
     e.parts.some(x=>totalC(x.c)+x.n>limitsC[cs.indexOf(x.c)])){conflicts++;continue;}
  for(const {c,n} of e.parts){
   const old=m.get(c)||{cents:0,ids:new Set()};
   m.set(c,{cents:old.cents+n,ids:new Set([...old.ids,e.id])});
  }
  used.set(e.op,e);accepted.push(e.id);
 }
 return {payments:ps.map(p=>totalP(p)),charges:cs.map(c=>totalC(c)),conflicts,accepted};
}
function project(m,events,reverse=false){
 const h=fixed();
 for(const [i,e] of events.entries()){
  const d={abonoId:e.p,opId:e.op,accion:e.kind==='undo'?'desaplicar':'aplicar'};
  if(e.kind==='undo'){d.cargoKey='cargo:'+e.parts[0].c;d.monto=0;d.targetAplicacionId=e.target;}
  else d.partes=e.parts.map(x=>({cargoKey:'cargo:'+x.c,monto:x.n/100}));
  h.push(fact(e.id,'cartera_aplicacion',d,i+5));
 }
 if(reverse)h.reverse();
 const before=JSON.stringify(h),r=m.calcularSaldo(h,'syn',[]);
 assert.equal(JSON.stringify(h),before);
 const mov=id=>r.movimientos.find(x=>x.id===id);
 const cents=x=>Math.round(x*100);
 assert.equal(cents(r.saldo),-1900);
 assert.equal(r.conflictosIdentidadExperimental,0);
 const payments=ps.map(p=>cents(mov(p).aplicado)),charges=cs.map(c=>cents(mov(c).aplicado));
 for(const [i,p] of ps.entries())assert.equal(cents(mov(p).sinAsignar),limitsP[i]-payments[i]);
 for(const [i,c] of cs.entries())assert.equal(cents(mov(c).pendiente),limitsC[i]-charges[i]);
 assert.equal(payments.reduce((a,b)=>a+b),charges.reduce((a,b)=>a+b));
 return {payments,charges,conflicts:r.conflictosAplicacion,accepted:r.aplicacionesAceptadas};
}
const apply=(id,p,parts,op=id)=>({id,p,parts,op,kind:'apply',target:undefined});
const undo=(id,p,c,target,op=id)=>({id,p,parts:[{c,n:0}],op,kind:'undo',target});
const witness=[apply('a',ps[0],[{c:cs[0],n:1000}]),apply('b',ps[1],[{c:cs[1],n:1500}]),undo('u',ps[0],cs[0],'a')];
test('nested Map oracle catches historical pair collision and wrong undo target',()=>{
 assert.throws(()=>assert.deepEqual(project(B,witness),oracle(witness)),{code:'ERR_ASSERTION'});
 assert.deepEqual(project(C,witness),oracle(witness));
});
function rng(seed){let x=seed;return n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)%n}}
function history(seed){
 const r=rng(seed),out=[];
 for(let i=0;i<30;i++){
  const id='e'+i,p=ps[r(2)],c=cs[r(2)],kind=r(5);
  if(kind===0&&out.some(x=>x.kind==='apply')){
   const a=out.filter(x=>x.kind==='apply');const old=a[r(a.length)];
   if(r(2))out.push({...old,id});else out.push({...old,id,p:ps[1-ps.indexOf(old.p)]});
  }else if(kind===1){
   const target=r(3)===0?undefined:'e'+r(i+1);
   out.push(undo(id,p,c,target));
  }else{
   const parts=[{c,n:1+r(1700)}];if(r(3)===0)parts.push({c:cs[1-cs.indexOf(c)],n:1+r(900)});
   out.push(apply(id,p,parts));
  }
 }
 return out;
}
test('1000 seeded adversarial histories: exact independent marginals, conflicts, ACKs, replay and permutation',()=>{
 for(let seed=1;seed<=1000;seed++){
  const h=history(seed),expected=oracle(h);
  try{assert.deepEqual(project(C,h),expected);assert.deepEqual(project(C,h,true),expected);}
  catch(e){e.message+=' seed='+seed+' history='+JSON.stringify(h);throw e;}
 }
});
function mutate(a,b){assert.equal(source.split(a).length,2);return load(source.replace(a,()=>b))}
test('individual pair-creation and pair-undo mutants are killed, not just combined mutation',()=>{
 const mutants=[
  mutate('var k = JSON.stringify([ab, ck]), cent','var k = ab + "|" + ck, cent'),
  mutate('var undoKey = JSON.stringify([ab, ckUndo]), previo','var undoKey = ab + "|" + ckUndo, previo')
 ];
 for(const m of mutants)assert.throws(()=>assert.deepEqual(project(m,witness),oracle(witness)),{code:'ERR_ASSERTION'});
});
