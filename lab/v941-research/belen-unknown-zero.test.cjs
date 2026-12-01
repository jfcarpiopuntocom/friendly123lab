'use strict';
const assert=require("node:assert/strict"),{test}=require("node:test"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),crypto=require("node:crypto");
const {amend}=require("./belen-unknown-zero-injerto.cjs");
const root=process.env.CANDIDATE_DIR;assert(root,"CANDIDATE_DIR required");
const file=path.join(root,"docs/core/commission-history.js"),source=fs.readFileSync(file,"utf8");
assert.equal(crypto.createHash("sha256").update(source).digest("hex"),"9b9d2d4890cc19517a6b51a81e253d878a377cf9956ff1afa5b7296d9e51f1c2");
function load(s){const m={exports:{}};new Function("module",s)(m);return m.exports;}
const old=load(source),fixedSource=amend(source),fixed=load(fixedSource);
const mk=(id,o={})=>({id,productoId:id,productoNombre:id,ubicacionId:id,ubicacionNombre:id,clienteId:id,clienteNombre:id,promotoraId:id,asociadoNombre:id,fechaLocal:"2026-12-01",mes:"2026-12",cantidad:1,precioUnit:10,comisionAsociado:0,comisionPct:0,noCommission:false,...o});
const sales=[
 mk("own",{noCommission:true,comisionPct:null}),mk("known0"),
 mk("legacy",{comisionPct:null}),mk("missing-price",{precioUnit:null}),
 mk("missing-qty",{cantidad:null}),mk("unknown-rate",{comisionPct:""}),
 mk("unknown-commission",{comisionAsociado:null}),mk("positive",{comisionPct:5,comisionAsociado:5}),
 mk("held",{comisionRetenida:3}),mk("split",{reparto:[{monto:5},{monto:-5}]}),
 mk("negative",{comisionPct:5,comisionAsociado:-5})
];
function rows(core,input,group="producto",lang="en"){const v=core.project({sales:input,group,lang});return core.visibleCommissionRows(v,input).map(r=>r.id);}
const ids=x=>x.slice().sort();
test("RED and GREEN on the exact prior Workshop source, unknown zero is retained",()=>{
 const want=sales.slice(2).map(x=>x.id);
 assert.deepEqual(ids(rows(old,sales)),ids(want.slice(4)));
 assert.deepEqual(ids(rows(fixed,sales)),ids(want));
 assert.deepEqual([...old.zeroOnlyCommissionGroups(sales,"producto")],["own","known0","legacy","missing-price","missing-qty","unknown-rate"]);
 for(const g of ["producto","percha"])assert.deepEqual([...fixed.zeroOnlyCommissionGroups(sales,g)],["own","known0"]);
});
test("Dashboard's real uncertainty predicate agrees on legacy and invalid sale data",()=>{
 const d=fs.readFileSync(path.join(root,"src/dashboard/dashboard-main.js"),"utf8"),a=d.indexOf("function comisionesConImportePendiente"),b=d.indexOf("function cmPendienteVenta",a);assert(a>=0&&b>a);
 const model=require(path.join(root,"docs/core/business-read-model.js"));
 const check=new Function("datos","window",d.slice(a,b)+";return comisionesConImportePendiente;")({ajustesComision:[]},{OCBusinessReadModel:model});
 for(const s of sales.slice(0,5))assert.equal(check([s],true),!["own","known0"].includes(s.id),s.id);
});
test("invalid context and legacy values are never treated as known zero",()=>{
 const invalid=[null,undefined,""," ",false,true,NaN,Infinity,-1,Number.MAX_SAFE_INTEGER+1];
 for(const field of ["comisionPct","precioUnit","cantidad"])for(const value of invalid){
  const s=mk("case",{[field]:value});assert.deepEqual(rows(fixed,[s]),["case"],field+":"+String(value));assert.equal(fixed.zeroOnlyCommissionGroups([s],"producto").size,0);
 }
 for(const value of [0,"0"]){const s=mk("zero",{comisionPct:value,precioUnit:value});assert.deepEqual(rows(fixed,[s]),[]);}
 const s=mk("zero-qty",{cantidad:0});assert.deepEqual(rows(fixed,[s]),["zero-qty"]);
});
test("500 histories, six views, two languages: projection unchanged and positive/unknown facts preserved",()=>{
 let seed=9461201;const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return(seed>>>8)%n;};
 for(let k=0;k<500;k++){
  const history=Array.from({length:12},(_,j)=>mk("s"+j,{productoId:"p"+j%3,ubicacionId:"r"+j%4,clienteId:"c"+j%5,promotoraId:"a"+j%2,comisionPct:[0,null,5,""][rand(4)],comisionAsociado:[0,5,-5,null][rand(4)],precioUnit:[10,null,0][rand(3)],cantidad:[1,2,null][rand(3)],...(j===5?{comisionPendiente:2}:{}),...(j===7?{noCommission:true}:{}),...(j===9?{anulada:true}:{})}));
  const before=JSON.stringify(history);
  for(const group of ["total","producto","percha","cliente","comisionista","mes"])for(const lang of ["en","es"]){
   const input={sales:history,group,lang};const x=old.project(input),y=fixed.project(input);assert.deepEqual(y,x);
   const o=old.visibleCommissionRows(x,history),f=fixed.visibleCommissionRows(y,history);
   for(const row of o)assert(f.includes(row)||f.some(v=>JSON.stringify(v)===JSON.stringify(row)));
   for(const row of y.rows.filter(r=>r.commission!==0))assert(f.includes(row));
   const again=fixed.project(input);assert.deepEqual(again,y);
  }
  for(const group of ["producto","percha"])for(const id of fixed.zeroOnlyCommissionGroups(history,group))assert(old.zeroOnlyCommissionGroups(history,group).has(id));
  assert.equal(JSON.stringify(history),before);
 }
});
test("same app renderer preserves tiles and hides only verified zero detail",()=>{
 const s=fs.readFileSync(path.join(root,"src/app/app-inline-01.js"),"utf8"),a=s.indexOf("function resumenComisionesGlobalHtml(sales){"),b=s.indexOf("function filtrarComisionesGlobal(valor){",a);assert(a>=0&&b>a);
 function render(core,lang,group,input=sales){
  const ctx={window:{OCCommissionHistory:core,_ocComHistoryGroup:group,_ocComOmitirFiltros:true},document:{documentElement:{lang},getElementById:()=>null},fmtMoney:v=>"$"+Number(v).toFixed(2),escHtml:v=>String(v??""),flechaComisionHtml:()=>"<i>arrow</i>"};
  vm.runInNewContext(s.slice(a,b)+";this.render=resumenComisionesGlobalHtml;",ctx);
  return ctx.render(input);
 }
 const tiles=html=>Array.from(html.matchAll(/class="tag-card ventana-estado"[^>]*>\s*<div class="rotulo">[^<]*<\/div><div class="cifra">([^<]*)<\/div>/g),m=>m[1]);
 for(const group of ["total","producto"])for(const lang of ["en","es"]){
  const a=render(old,lang,group),b=render(fixed,lang,group);assert.equal(tiles(a).length,3);assert.deepEqual(tiles(a),tiles(b));
  const clean=[mk("known0"),mk("positive",{comisionPct:5,comisionAsociado:5})];
  const before=render(old,lang,group,clean),after=render(fixed,lang,group,clean);
  assert.equal(tiles(before).length,4);assert.deepEqual(tiles(before),tiles(after));
  assert.match(b,/missing-price/);assert.doesNotMatch(b,/>known0</);
 }
});
console.log("BELEN-CORE-SHA256",crypto.createHash("sha256").update(fixedSource).digest("hex"));
