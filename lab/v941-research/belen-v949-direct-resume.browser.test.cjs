'use strict';
const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),http=require("node:http"),{chromium,webkit}=require("playwright"),{amend}=require("./belen-v949-direct-resume-injerto.cjs");
const root=process.env.PRODUCT_DIR;assert(root,"PRODUCT_DIR required");
const original=fs.readFileSync(path.join(root,"docs/plan-pagos-ui.js"),"utf8"),fixed=amend(original),store=fs.readFileSync(path.join(root,"docs/pago-intento-idb.mjs"),"utf8");
function block(s){const a=s.indexOf("  function guardarReferenciaPago(clave,"),b=s.indexOf("  function modalAnular(",a);assert(a>=0&&b>a);return s.slice(a,b);}
function script(s){return '(function(global){var generacionSesionPlanes=0,API="/api";const esc=v=>String(v??""),fmt=v=>"$"+Number(v).toFixed(2),refrescarHoy=()=>{};'+block(s)+'})(window);';}
for(const [engine,launcher] of Object.entries({chromium,webkit}))test(engine+" exact modal direct payment guard",{timeout:90000},async()=>{
 const receipts=new Map(),calls=[];let server,browser,context;
 try{
 server=http.createServer((req,res)=>{
  const u=new URL(req.url,"http://127.0.0.1"),pathname=u.pathname;
  if(pathname==="/pago-intento-idb.mjs"){res.setHeader("Content-Type","application/javascript");res.end(store);return;}
  if(pathname==="/old.js"||pathname==="/new.js"){res.setHeader("Content-Type","application/javascript");res.end(script(pathname==="/old.js"?original:fixed));return;}
  if(pathname.endsWith("/cartera")){res.setHeader("Content-Type","application/json");res.end(JSON.stringify({saldo:-35,consumosPendientes:[]}));return;}
  if(pathname.endsWith("/abonar")&&req.method==="POST"){
   let data="";req.on("data",x=>data+=x);req.on("end",()=>{
    const p=JSON.parse(data),scope=req.headers["x-fixture-scope"],caseId=req.headers["x-fixture-case"],key=JSON.stringify([caseId,scope,p.opId]);
    calls.push({caseId,scope,...p});
    if(!receipts.has(key))receipts.set(key,{opId:p.opId,movimientoId:"r"+receipts.size,monto:p.monto});
    res.setHeader("Content-Type","application/json");res.end(JSON.stringify(receipts.get(key)));
   });return;
  }
  res.setHeader("Content-Type","text/html");res.end('<!doctype html><meta charset="utf-8"><body><script src="'+(pathname==="/old"?"/old.js":"/new.js")+'"></script></body>');
 });
 await new Promise((r,j)=>{server.once("error",j);server.listen(0,"127.0.0.1",r);});
 const origin="http://127.0.0.1:"+server.address().port;browser=await launcher.launch();
 context=await browser.newContext();await context.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 async function page(mode,caseId,scope){
  const p=await context.newPage();await p.goto(origin+"/"+mode);
  await p.evaluate(({caseId,scope})=>{
   window.active=scope;window.caseId=caseId;
   localStorage.setItem("f123_owned",JSON.stringify({licenseCode:scope,instanceId:"fixture-device"}));
   window.OCAuth={rolActual:()=>"dueno"};window.OCTienda={licenciaActual:()=>window.active};
   window.OCI18n={locale:()=>"en"};window.AMG={PlanPagos:{estadoDelPlan:async()=>({hayPlan:false})}};
   const native=window.fetch.bind(window);
   window.fetch=async(u,o)=>{const r=await native(u,{...o,headers:{...(o&&o.headers),"x-fixture-scope":window.active,"x-fixture-case":window.caseId}});
    if(window.loseACK&&String(u).endsWith("/abonar")){window.loseACK=false;await r.json();throw Error("synthetic lost ACK");}return r;};
  },{caseId,scope});return p;
 }
 async function modal(p,client){await p.evaluate(id=>abonarCliente(id,"Fixture"),client);await p.waitForFunction(()=>!document.querySelector("#pp-ab-ok").disabled);}
 async function click(p){await p.click("#pp-ab-ok");await p.waitForFunction(()=>!document.querySelector("#pp-ab-ok")||!document.querySelector("#pp-ab-ok").disabled);}
 for(const mode of ["old","new"]){
  const caseId=engine+"-"+mode+"-stale",scope="SCOPE-"+caseId,client="customer";
  const a=await page(mode,caseId,scope);
  await a.evaluate(async id=>{window.loseACK=true;try{await ocEnviarAbono(id,10,"Abono");throw Error("expected loss");}catch(e){if(e.message!=="synthetic lost ACK")throw e;}},client);
  await modal(a,client);assert.equal(await a.inputValue("#pp-ab-monto"),"10.00");
  const b=await page(mode,caseId,scope);await b.evaluate(id=>ocEnviarAbono(id,10,"Abono"),client);
  const before=calls.filter(x=>x.caseId===caseId);assert.equal(before.length,2);assert.equal(before[0].opId,before[1].opId);
  await click(a);
  const after=calls.filter(x=>x.caseId===caseId),unique=new Set(after.map(x=>x.opId));
  assert.equal(unique.size,mode==="old"?2:1);
  assert.equal(after.length,mode==="old"?3:2);
  if(mode==="new")assert.match(await a.locator("#pp-ab-msg").textContent(),/previous reference changed/);
  console.log("BELEN-STALE",JSON.stringify({engine,mode,requests:after.length,unique:unique.size,amount:unique.size*10}));
  await a.close();await b.close();
  const switchCase=engine+"-"+mode+"-switch",p=await page(mode,switchCase,"A-"+switchCase);
  await modal(p,"customer");await p.fill("#pp-ab-monto","10");
  await p.evaluate(()=>{window.active="B-"+window.caseId;});
  await click(p);
  const switched=calls.filter(x=>x.caseId===switchCase);
  assert.equal(switched.length,mode==="old"?1:0);
  if(mode==="old")assert.equal(switched[0].scope,"B-"+switchCase);
  console.log("BELEN-SWITCH",JSON.stringify({engine,mode,requests:switched.length}));
  await p.close();
  const control=engine+"-"+mode+"-control",c=await page(mode,control,"C-"+control);
  await modal(c,"customer");await c.fill("#pp-ab-monto","10");await click(c);
  assert.equal(calls.filter(x=>x.caseId===control).length,1);
  await c.close();
  const resume=engine+"-"+mode+"-resume",d=await page(mode,resume,"R-"+resume);
  await d.evaluate(async()=>{window.loseACK=true;try{await ocEnviarAbono("customer",10,"Abono");}catch(e){if(e.message!=="synthetic lost ACK")throw e;}});
  await modal(d,"customer");await click(d);
  const res=calls.filter(x=>x.caseId===resume);assert.equal(res.length,2);assert.equal(res[0].opId,res[1].opId);
  await d.close();
 }
 }finally{if(context)await context.close();if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));}
});
