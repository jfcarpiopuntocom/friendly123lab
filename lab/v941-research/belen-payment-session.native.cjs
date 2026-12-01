const assert=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path');
const [docs,name,variant='fixed']=process.argv.slice(2);
assert.ok(docs && ['chromium','webkit'].includes(name), 'node belen-payment-session.native.cjs DOCS chromium|webkit [fixed-aba]');
const engine=require('playwright')[name],origin='http://127.0.0.1:18495';
const source=fs.readFileSync(path.join(docs,process.env.LAB_PAYMENT_ASSET||'plan-pagos-ui.js'),'utf8');
const ending=source.lastIndexOf('})(typeof window');
assert.ok(ending>0);
const script=source.slice(0,ending)+'; global.__labP0={resume:reanudarAsignacion,open:_pagoIDB};\n'+source.slice(ending);
(async()=>{
 const browser=await engine.launch({headless:true});
 try{
  const c=await browser.newContext({serviceWorkers:'block'});
  await c.route('**/*',r=>{
   const loc=new URL(r.request().url());
   if(loc.origin!==origin)return r.abort();
   if(loc.pathname==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><meta charset="utf-8"><script defer src="/plan-pagos-ui.js"></script>'});
   if(loc.pathname==='/plan-pagos-ui.js')return r.fulfill({contentType:'application/javascript; charset=utf-8',body:script});
   if(loc.pathname==='/pago-intento-idb.mjs')return r.fulfill({contentType:'application/javascript; charset=utf-8',body:fs.readFileSync(path.join(docs,'pago-intento-idb.mjs'))});
   return r.abort();
  });
  const page=await c.newPage();page.on('pageerror',e=>console.error('pageerror',e.message));await page.goto(origin);await page.waitForFunction(()=>!!window.__labP0,undefined,{timeout:4500});
  const aba=variant.endsWith('aba');
  const result=await page.evaluate(async ({aba})=>{
   const id= 'lab-customer-id';
   const primary='LAB-NOTEBOOK-A', other='LAB-NOTEBOOK-B';
   let notebook=primary,flow=null;
   OCAuth={rolActual:()=> 'dueno'};
   OCTienda={licenciaActual:()=>notebook};
   localStorage.setItem('f123_owned',JSON.stringify({licenseCode:primary,instanceId:'lab-device-1'}));
   const state={calls:[]};
   const respond=x=>new Response(JSON.stringify(x),{status:200,headers:{'Content-Type':'application/json'}});
   const hook=()=>{
    flow={};
    flow.enter=new Promise(r=>flow.entered=r);
    flow.ack=new Promise(r=>flow.giveAck=r);
   };
   window.fetch=async (url, opts)=>{
    const body=JSON.parse(opts.body);const stage=String(url).split('/').at(-1);
    state.calls.push({notebook,stage,body});
    if(stage==='abonar'){
     flow.entered();await flow.ack;
     return respond({opId:body.opId,movimientoId:'lab-receipt-a'});
    }
    if(stage==='aplicar'){
     const crossStore=(await window.__labP0.open()).store;
     const pending=await crossStore.get({clientId:id,kind:'allocation'});
     state.observedWrite=pending && pending.abonoId;
     if(notebook===other)return new Response(JSON.stringify({error:'synthetic receipt absent in new notebook'}),{status:409});
     return respond({opId:body.opId,aplicacionId:'lab-application'});
    }
    throw Error('Unexpected test request');
   };
   const seed=()=>({paymentOpId:'customer-payment:lab-reference',opId:'customer-allocation:lab-reference',abonoId:null,
     partes:[{cargoKey:'lab-five-one',monto:5},{cargoKey:'lab-five-two',monto:5}],monto:10,motivo:'Abono'});
   hook();
   const inFlight=window.__labP0.resume(id,seed()).then(()=>null,e=>({message:String(e.message),codigo:e.codigo,cobroConfirmado:!!e.cobroConfirmado}));
   await flow.enter;
   notebook=other;
   if(aba){window.dispatchEvent(new Event("oc-logout"));notebook=primary;window.dispatchEvent(new Event("oc-login"));}
   flow.giveAck();
   const mainError=await inFlight;
   const calls=state.calls.slice();
   notebook=other;
   const crossB=(await window.__labP0.open()).store;
   const bPayment=await crossB.get({clientId:id,kind:'payment'});
   const bAllocation=await crossB.get({clientId:id,kind:'allocation'});
   notebook=primary;
   const store=(await window.__labP0.open()).store;
   const aPayment=await store.get({clientId:id,kind:'payment'});
   const aAllocation=await store.get({clientId:id,kind:'allocation'});
   if(!aAllocation)return {calls,mainError,aPayment,aAllocation,bPayment,bAllocation,observedWrite:state.observedWrite};
   hook();
   const retries=window.__labP0.resume(id,aAllocation);
   await flow.enter;flow.giveAck();await retries;
   const left=[
    await store.get({clientId:id,kind:'payment'}),
    await store.get({clientId:id,kind:'allocation'})
   ];
   return {calls,mainError,aPayment,aAllocation,bPayment,bAllocation,retry:state.calls.slice(calls.length),left};
  },{aba});
 assert.equal(result.calls.length,1);
  assert.equal(result.calls[0].stage,'abonar');
  assert.equal(result.mainError.codigo,"F123_REFERENCIA_PAGO_NO_GUARDADA");
  assert.equal(result.mainError.cobroConfirmado,true);
  assert.ok(result.aPayment&&result.aAllocation);
  assert.equal(result.bPayment,null);assert.equal(result.bAllocation,null);
  assert.equal(result.retry[0].body.opId,result.calls[0].body.opId);
  assert.equal(result.retry[1].stage,'aplicar');assert.equal(result.retry[1].notebook,'LAB-NOTEBOOK-A');
  assert.deepEqual(result.retry[1].body.partes,[{cargoKey:'lab-five-one',monto:5},{cargoKey:'lab-five-two',monto:5}]);
  assert.deepEqual(result.left,[null,null]);
  console.log(JSON.stringify({name,variant,calls:result.calls.map(x=>[x.notebook,x.stage]),retry:result.retry?.map(x=>[x.notebook,x.stage]),preserved:!!(result.aAllocation&&result.aPayment)}));
 } finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});