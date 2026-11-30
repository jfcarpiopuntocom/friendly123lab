'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process');
const y=fs.readFileSync('docs/sync-yjs.js','utf8'),m=fs.readFileSync('docs/mock-backend.js','utf8');
const slice=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i);return s.slice(i,j)};
const fund=new Function(slice(m,'  function _fundirHechoStock(','  /* v515:')+';return _fundirHechoStock;')();
const evidenceM=new Function(slice(m,'  function _pruebasStockUnir(','  // A physical recount')+';return _pruebasStockUnir;')();
const witness=new Function(slice(y,'  function unirEvidenciasStockYjs(','  function conectarStore(')+';return {unirEvidenciasStockYjs,incorporarTestigosStock};')();
const from='                var conflictoBase = basePrev !== null && baseMia !== null && basePrev !== baseMia;';
const to='                var base = baseMia !== null ? baseMia : basePrev;';
const bind=(src,finish)=>new Function('r','prev','baseMia','basePrev','_samePhysicalEpoch','window',slice(src,from,finish)+';return r;');
const clockMerge=bind(y,to),merge=bind(y,'\n              }\n              // v664');
const run=(fn,a,b,clock,same=true)=>fn(structuredClone(a),structuredClone(b),a.stockBase,b.stockBase,same,{OCLatencia:{ahoraRelay:()=>clock}});
const own=(a,k)=>Object.prototype.hasOwnProperty.call(a,k);
const pn=(rows)=>Object.fromEntries(rows.map(([actor,add,sub])=>[actor,{add,sub}]));
const actorIds=['__proto__','constructor','toString','hasOwnProperty','valueOf','ordinary','é','e\u0301','x|y'];
const make=(rows,base=35,epoch='e',ts=1_790_000_000_000)=>{const q=pn(rows),net=base+Object.values(q).reduce((n,v)=>n+v.add-v.sub,0);return {id:'p',stockBase:base,stockEpochId:epoch,stockPN:q,stockActual:Math.max(0,net),stockDeficit:Math.max(0,-net),stockTs:ts}};
function rng(){let x=602;return n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)%n}}
const hist=rev=>execFileSync('git',['show',rev+':docs/sync-yjs.js'],{encoding:'utf8'});
test('v602 exact historical RED and corrected oracle: unavailable relay clock must not downgrade a newer stock epoch',()=>{
 const old=bind(hist('015d57accc8d35766614f0f2fee0eb0de87146f7'),to),fixed=bind(hist('6f427f6f4c582ed6b4eda0ecdaad5492e0fd99d9'),to);
 const a=make([['phone',0,1]],12,'',1_790_000_000_500),b=make([],14,'',0);
 assert.equal(run(old,a,b,null).stockBase,14);
 assert.equal(run(fixed,a,b,null).stockBase,12);
 assert.equal(run(clockMerge,a,b,null).stockBase,12);
});
test('v602 property: 3000 clocks, threshold cases, permutations and explicit epoch barrier',()=>{
 const r=rng(),now=1_790_000_000_000,unready=[null,undefined,NaN,Infinity,0,false,String(now),now-1e12];
 for(let i=0;i<3000;i++){
  const a=make([['p',0,1]],12,'',now-300000+r(700000)),b=make([],14,'',now-300000+r(700000));
  const clock=r(2)?now:unready[r(unready.length)],trusted=typeof clock==='number'&&Number.isFinite(clock)&&clock>=1e12;
  const af=trusted&&a.stockTs>clock+300000,bf=trusted&&b.stockTs>clock+300000;
  const key=p=>JSON.stringify([p.stockBase,Object.keys(p.stockPN).sort().map(k=>[k,p.stockPN[k].add,p.stockPN[k].sub])]);
  const winner=af!==bf?(af?b:a):a.stockTs!==b.stockTs?(a.stockTs>b.stockTs?a:b):(key(a)>key(b)?a:b);
  assert.equal(run(clockMerge,a,b,clock).stockBase,winner.stockBase);
  assert.equal(run(clockMerge,b,a,clock).stockBase,winner.stockBase);
  assert.deepEqual(run(clockMerge,a,b,clock,false),a);
 }
});
test('PN: accepted immutable stock fact retains every actor as an own key',()=>{
 for(const actor of actorIds){
 const p=make([]);assert.equal(fund(p,{base:35,actor,epoch:'e',add:0,sub:1}),true);
 assert.equal(p.stockActual,34);assert.ok(own(p.stockPN,actor));assert.deepEqual(p.stockPN[actor],{add:0,sub:1});
 assert.equal(Object.getPrototypeOf(p.stockPN),Object.prototype);
 assert.deepEqual(JSON.parse(JSON.stringify(p.stockPN)),p.stockPN);
 assert.equal(fund(p,{base:35,actor,epoch:'e',add:0,sub:1}),true);assert.equal(p.stockActual,34);
 }
});
test('PN: same-epoch Yjs merge and independent fork evidence preserve prototype-like actor IDs',()=>{
 const a=make([['__proto__',0,1],['constructor',0,2]]),b=make([['__proto__',0,2],['toString',1,0]]);
 const merged=run(merge,a,b,null);
 assert.deepEqual(merged.stockPN,pn([['__proto__',0,2],['constructor',0,2],['toString',1,0]]));
 assert.equal(merged.stockActual,32);assert.equal(Object.getPrototypeOf(merged.stockPN),Object.prototype);
 const key=JSON.stringify([35,'e']);
 const em=evidenceM(a,b),ey=witness.unirEvidenciasStockYjs(a,b);
 assert.deepEqual(em[key].pn,merged.stockPN);assert.deepEqual(ey[key].pn,merged.stockPN);
});
test('PN: actual Yjs witness index keeps own counters in active epoch',()=>{
 const vm=require('node:vm'),{webcrypto}=require('node:crypto'),{browser}=require('../../test/helpers/browser.cjs');
 const ctx=browser();Object.assign(ctx,{crypto:webcrypto,TextEncoder,TextDecoder});
 vm.runInContext(fs.readFileSync('docs/vendor/yjs-bundle.min.js','utf8'),ctx);
 const Y=ctx.Y,doc=new Y.Doc(),map=doc.getMap('stock');ctx.labMap=map;
 const set=(key,value)=>vm.runInContext('labMap.set('+JSON.stringify(key)+','+JSON.stringify(value)+')',ctx);
 try{
  set('w1',{p:'p',b:35,e:'e',d:'__proto__',a:0,s:1,t:10});
  let result=witness.incorporarTestigosStock([make([])],map)[0];
  assert.equal(result.stockActual,34);assert.ok(own(result.stockPN,'__proto__'));
  set('w2',{p:'p',b:35,e:'e',d:'__proto__',a:0,s:2,t:11});
  set('w3',{p:'p',b:35,e:'e',d:'constructor',a:1,s:0,t:12});
  result=witness.incorporarTestigosStock([make([])],map)[0];
  assert.equal(result.stockActual,34);assert.deepEqual(result.stockPN,pn([['__proto__',0,2],['constructor',1,0]]));
 }finally{doc.destroy()}
});
test('PN: 2000 finite same-base histories satisfy join associativity commutativity idempotence and exact stock projection',()=>{
 const r=rng();
 for(let i=0;i<2000;i++){
 const records=Array.from({length:3},()=>make(actorIds.flatMap(k=>r(2)?[[k,r(30),r(30)]]:[])));
 const [a,b,c]=records,j=(x,y)=>run(merge,x,y,null),ab=j(a,b),abc=j(ab,c);
 const oracle=Object.fromEntries(actorIds.filter(k=>records.some(v=>own(v.stockPN,k))).map(k=>[k,{add:Math.max(...records.map(v=>own(v.stockPN,k)?v.stockPN[k].add:0)),sub:Math.max(...records.map(v=>own(v.stockPN,k)?v.stockPN[k].sub:0))}]));
 assert.deepEqual(abc.stockPN,oracle,'seed '+i);
 assert.deepEqual(j(a,j(b,c)).stockPN,oracle);
 assert.deepEqual(j(b,a).stockPN,ab.stockPN);
 assert.deepEqual(j(a,a).stockPN,a.stockPN);
 assert.equal(abc.stockActual,Math.max(0,35+Object.values(oracle).reduce((n,v)=>n+v.add-v.sub,0)));
 }
});
