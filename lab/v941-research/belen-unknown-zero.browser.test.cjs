'use strict';
const assert=require("node:assert/strict"),{test}=require("node:test"),fs=require("node:fs"),path=require("node:path"),{chromium,webkit}=require("playwright"),{amend}=require("./belen-unknown-zero-injerto.cjs"),crypto=require("node:crypto");
const root=process.env.CANDIDATE_DIR;assert(root);
const original=fs.readFileSync(path.join(root,"docs/core/commission-history.js"),"utf8"),candidate=amend(original);
assert.equal(crypto.createHash("sha256").update(original).digest("hex"),"9b9d2d4890cc19517a6b51a81e253d878a377cf9956ff1afa5b7296d9e51f1c2");
const source=fs.readFileSync(path.join(root,"src/app/app-inline-01.js"),"utf8");
const a=source.indexOf("function resumenComisionesGlobalHtml(sales){"),b=source.indexOf("function filtrarComisionesGlobal(valor){",a);assert(a>=0&&b>a);
const render=source.slice(a,b);
const mk=(id,o={})=>({id,productoId:id,productoNombre:id,ubicacionId:id,ubicacionNombre:id,clienteId:id,clienteNombre:id,promotoraId:id,asociadoNombre:id,fechaLocal:"2026-12-01",mes:"2026-12",cantidad:1,precioUnit:10,comisionAsociado:0,comisionPct:0,noCommission:false,...o});
const sales=[mk("verified-own",{noCommission:true,comisionPct:null}),mk("verified-zero"),mk("unverified-rate",{comisionPct:null}),mk("unverified-price",{precioUnit:null}),mk("unverified-qty",{cantidad:null}),mk("positive",{comisionAsociado:5,comisionPct:50}),mk("pending",{comisionPendiente:2}),mk("unknown",{comisionAsociado:null})];
for(const [name,engine] of Object.entries({chromium,webkit}))test(name+" real renderer DOM: known zero hidden, unknown retained, totals unchanged",{timeout:60000},async()=>{
 const browser=await engine.launch();try{
 const page=await browser.newPage();await page.route("**/*",r=>r.abort());
 await page.setContent('<html lang="en"><body><div id="listaComisiones"></div></body></html>');
 await page.addScriptTag({content:'window._ocComOmitirFiltros=true;window.fmtMoney=v=>"$"+Number(v).toFixed(2);window.escHtml=v=>String(v??"");window.flechaComisionHtml=()=>"<i>arrow</i>";'+render});
 async function exercise(core){
  await page.addScriptTag({content:core});
  return page.evaluate(sales=>{
   const out=[];
   for(const lang of ["en","es"])for(const group of ["total","producto","percha","cliente","comisionista","mes"]){
    document.documentElement.lang=lang;window._ocComHistoryGroup=group;
    const el=document.querySelector("#listaComisiones");el.innerHTML=resumenComisionesGlobalHtml(sales);
    const rows=[...window._ocComHistoryRowsPorGrupo.values()].flat().map(x=>x.id).sort();
    const tiles=[...el.querySelectorAll(".tag-card.ventana-estado > .cifra")].map(e=>e.textContent);
    const groups=[...el.querySelectorAll("[data-comm-history-group]")].map(e=>e.getAttribute("data-comm-group"));
    if(group==="producto"){
     const e=el.querySelector('[data-comm-group="positive"]');if(!e)throw Error("missing positive group");
     e.open=true;e.open=false;
    }
    out.push({lang,group,rows,tiles,groups});
   }
   return out;
  },sales);
 }
 const before=await exercise(original),after=await exercise(candidate);
 for(let i=0;i<before.length;i++){
  const x=before[i],y=after[i];assert.deepEqual(x.tiles,y.tiles);
  for(const id of ["verified-own","verified-zero"])assert(!y.rows.includes(id),id);
  for(const id of ["unverified-rate","unverified-price","unverified-qty","positive","pending","unknown"])assert(y.rows.includes(id),id);
  for(const id of ["unverified-rate","unverified-price","unverified-qty"])assert(!x.rows.includes(id),id);
  if(y.group==="producto")for(const id of ["unverified-rate","unverified-price","unverified-qty"])assert(y.groups.includes(id),id);
 }
 console.log("BELEN-BROWSER",name,after.length,"view-language combinations");
 }finally{await browser.close();}
});
