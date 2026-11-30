const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path"),{performance}=require("node:perf_hooks");
const baseFile=process.env.F123_BASE_COMMISSION;
const nextFile=path.join(__dirname,"../../docs/core/commission-history.js");
const base=require(baseFile),next=require(nextFile);
const v0={fecha:"2026-11-30T15:04:32Z",cantidad:1,precioUnit:10,comisionAsociado:2,netoCasa:8,productoId:"p",productoNombre:"Product",ubicacionId:"u",ubicacionNombre:"Rack",clienteId:"c",clienteNombre:"Client",promotoraId:"x",asociadoNombre:"X"};
const split=[{promotoraId:"x",monto:1,rol:"vendedor"},{promotoraId:"y",monto:1,rol:"asistente"}];
const groups=["total","producto","percha","cliente","comisionista","mes"];
function freeze(x){if(x&&typeof x==="object"&&!Object.isFrozen(x)){Object.freeze(x);Object.values(x).forEach(freeze);}return x;}
function fixture(n,repeats=0){const sales=Array.from({length:n},(_,i)=>({...v0,id:String(i),productoId:"p"+(i%100),reparto:split}));return {sales:repeats?sales.flatMap(v=>[v,...Array.from({length:repeats},()=>({...v}))]):sales,group:"comisionista",zone:"America/Guayaquil"};}
function instrument(file){
  let s=fs.readFileSync(file,"utf8");
  const a="function economicSignature(v,zone){",b="function associateAttribution(v){";
  assert.equal(s.split(a).length,2);assert.equal(s.split(b).length,2);
  s=s.replace(a,a+" counts.economic++;").replace(b,b+" counts.associate++;");
  const ctx={module:{exports:{}},counts:{economic:0,associate:0},Intl,Date,Map,Set};
  vm.runInNewContext(s,ctx);return {api:ctx.module.exports,counts:ctx.counts};
}
test("causal RED on old implementation: singleton signatures, GREEN on candidate",()=>{
  const x=fixture(1000),a=instrument(baseFile),b=instrument(nextFile);
  assert.equal(JSON.stringify(a.api.project(x)),JSON.stringify(b.api.project(x)));
  assert.equal(a.counts.economic,1000);assert.equal(a.counts.associate,1000);
  assert.equal(b.counts.economic,0);assert.equal(b.counts.associate,0);
  const y=fixture(200,2);const c=instrument(nextFile);assert.deepEqual(JSON.parse(JSON.stringify(c.api.project(y))),base.project(y));
  assert.equal(c.counts.economic,600);assert.equal(c.counts.associate,600);
});
test("economic conflict, customer and associate conflicts survive filters and replay",()=>{
  const a={...v0,id:"s"},customer={...a,clienteId:"different"},associate={...a,asociadoNombre:"Other",promotoraId:"other"},money={...a,precioUnit:11};
  for(const v of [customer,associate,money])for(const sales of [[a,v],[v,a],[a,v,a]])for(const group of groups){
    const x=freeze({sales,group,lang:"es",zone:"America/Guayaquil",filtros:{cliente:["c"]},associateDetails:true});
    assert.deepEqual(next.project(x),base.project(x));
  }
  for(const sales of [[a,money],[money,a]]){
    const out=next.project({sales,group:"total"});assert.equal(out.totals.conflicts,1);assert.equal(out.totals.unknownGross,1);assert.equal(out.totals.count,0);
  }
  const c=next.project({sales:[a,customer],group:"cliente"});assert.equal(c.totals.customerConflicts,1);assert.equal(c.totals.gross,10);
  const s={...a,reparto:split},t={...s,reparto:[...split].reverse()};
  assert.equal(next.project({sales:[s,t],group:"comisionista"}).totals.conflicts,0);
});
test("4000 frozen differential histories across all views, filters and zones",()=>{
  let seed=283492;function r(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return(seed>>>8)%n;}
  for(let i=0;i<4000;i++){
    const sales=[];
    for(let j=0,n=r(25);j<n;j++){
      const v={...v0,id:r(9)?String(r(14)):(r(2)?0:null),fecha:r(2)?v0.fecha:"2026-10-01T04:59:00Z",clienteId:"c"+r(3),promotoraId:"p"+r(3),precioUnit:r(100)/10,comisionAsociado:r(5),anulada:!r(8),borrado:!r(9),reparto:r(2)?split:undefined};
      sales.push(v);if(!r(3))sales.push({...v,clienteId:"c"+r(3)});if(!r(5))sales.push(v);if(!r(11))sales.push({...v,reparto:[...split].reverse()});
    }
    const x=freeze({sales,group:groups[i%6],lang:r(2)?"es":"en",zone:["America/Guayaquil","UTC","Europe/Madrid"][r(3)],from:r(2)?"2026-11-01":"",to:r(2)?"2026-11-30":"",filtros:r(2)?{cliente:["c0","c1"],producto:["p"]}:{},associateDetails:!!r(2)});
    assert.deepEqual(next.project(x),base.project(x),"history "+i);
  }
});
test("paired benchmark, seven samples after two warmups, exact output",()=>{
  const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
  for(const [n,repeats] of [[100,0],[10000,0],[10000,2]]){
    const x=fixture(n,repeats);assert.deepEqual(next.project(x),base.project(x));
    const a=[],b=[];for(let i=0;i<9;i++)for(const [o,t] of i%2?[[next,b],[base,a]]:[[base,a],[next,b]]){const start=performance.now();o.project(x);if(i>=2)t.push(performance.now()-start);}
    console.log("I034",JSON.stringify({n,repeats,base:a,next:b,median:[median(a),median(b)],speedup:median(a)/median(b)}));
  }
});
