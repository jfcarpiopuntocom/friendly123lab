'use strict';
// Lab only: exact served app, actual demo PIN, native ledger; no live traffic.
// Host-observed durations include Playwright scheduling. No claim of physical PWA or relay timing.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {performance}=require('node:perf_hooks'),{createRequire}=require('node:module');
const roots=process.argv.slice(2).map(p=>path.resolve(p));assert.equal(roots.length,2);
const {chromium,webkit}=createRequire(path.join(roots[1],'package.json'))('playwright');
const origin='https://finance-bench.synthetic.test';
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
async function ready(page){
 await page.waitForFunction(()=>window.OCAuth&&window.OCI18n&&document.getElementById('oc-pad'),null,{timeout:15000});
 await page.evaluate(()=>OCI18n.setLang('es'));
 if(await page.locator('#oc-gate').isVisible()){
  for(const digit of ['4','5','6'])await page.locator('#oc-pad button[data-d="'+digit+'"]').click();
 }
 try{
  await page.waitForFunction(()=>window.__ocPostPinListo===true&&window.AMG?.Hechos&&window.fiarCliente&&window.OCTienda?.cuadernoId&&window.OCAuth.esDemo(),null,{timeout:30000});
 }catch(e){
  const state=await page.evaluate(()=>({role:window.OCAuth?.rolActual(),demo:window.OCAuth?.esDemo(),postPin:window.__ocPostPinListo,hechos:!!window.AMG?.Hechos,fiar:typeof window.fiarCliente,gate:document.getElementById('oc-msg')?.textContent}));
  throw Error('Real demo boot failed: '+JSON.stringify(state),{cause:e});
 }
 const identity=await page.evaluate(()=>({owned:localStorage.getItem('f123_owned'),active:localStorage.getItem('f123_tienda_activa'),joined:OCTienda.esUnida(),license:OCTienda.licenciaActual(),id:OCTienda.cuadernoId()}));
 assert.equal(identity.owned,null,'fresh unlicensed demo, not synthetic licensed fixture');
 assert.ok(identity.active===null||identity.active==='', 'own notebook marker is absent or empty');assert.equal(identity.joined,false);assert.ok(!identity.license);assert.match(identity.id,/^local-/);
}

const keys=['bootPin','openCredit','confirmCredit','openPayment10','confirmPayment10','openPayment25','confirmPayment25','reloadPin'];
const now=()=>performance.now();
const stats=a=>{const b=[...a].sort((x,y)=>x-y);const q=p=>b[Math.ceil(p*b.length)-1];return {n:b.length,p50:q(.5),p95:q(.95),p99:q(.99),raw:a}};
async function state(p,id){
 return p.evaluate(async id=>{
  const info=await (await fetch('/api/clientes/'+id+'/cartera')).json();
  const facts=(await AMG.Hechos.todos()).filter(h=>h.datos?.clienteId===id&&['cartera_cargo','cartera_abono'].includes(h.tipo)).sort((a,b)=>a.id.localeCompare(b.id));
  return {saldo:Math.round(info.saldo*100),provisional:!!info.saldoProvisional,facts};
 },id);
}
function check(s,b,delta,n){
 assert.equal(s.provisional,false);assert.equal(s.saldo,b.saldo+delta);
 assert.equal(s.facts.length,b.facts.length+n);
 for(const fact of b.facts)assert.deepEqual(s.facts.find(x=>x.id===fact.id),fact);
 const news=s.facts.filter(x=>!b.facts.some(y=>y.id===x.id));
 assert.equal(new Set(news.map(x=>x.datos.opId)).size,n);
 return news;
}
async function sample(browser,root){
 const docs=path.join(root,'docs'),ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 try{
  await ctx.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin)return route.abort();
   const f=path.resolve(docs,'.'+decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname));
   if(!f.startsWith(docs+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return route.fulfill({status:404,body:'missing synthetic static asset'});
   return route.fulfill({status:200,contentType:types[path.extname(f)]||'application/octet-stream',path:f});
  });
  await ctx.routeWebSocket('**/*',ws=>ws.close({code:1008,reason:'Lab offline'}));
  const p=await ctx.newPage(),m={};let t=now();
  await p.goto(origin+'/index.html',{waitUntil:'load'});await ready(p);m.bootPin=now()-t;
  const id='c01',b=await state(p,id);assert.ok(Number.isSafeInteger(b.saldo));assert.ok(b.saldo<=0,'synthetic seed cannot have credit surplus');
  t=now();await p.evaluate(id=>fiarCliente(id,'Synthetic benchmark'),id);
  await p.waitForFunction(()=>document.getElementById('pp-ok')&&!document.getElementById('pp-ok').disabled);
  m.openCredit=now()-t;
  await p.locator('#pp-monto').fill('35');await p.locator('#pp-motivo').fill('Synthetic benchmark');
  t=now();await p.locator('#pp-ok').click();await p.waitForFunction(()=>!document.getElementById('pp-modal-fiar'));m.confirmCredit=now()-t;
  const s1=await state(p,id),n1=check(s1,b,-3500,1);assert.equal(n1[0].datos.monto,35);
  async function pay(amount){
   t=now();await p.evaluate(id=>abonarCliente(id,'Synthetic benchmark'),id);
   await p.waitForFunction(()=>document.getElementById('pp-ab-ok')&&!document.getElementById('pp-ab-ok').disabled&&/^Debe /.test(document.getElementById('pp-ab-ctx')?.textContent||''));
   m['openPayment'+amount]=now()-t;
   await p.locator('#pp-ab-monto').fill(String(amount));
   t=now();await p.locator('#pp-ab-ok').click();await p.waitForFunction(()=>!document.getElementById('pp-modal-abono')&&!!document.getElementById('pp-recibo-toast'));m['confirmPayment'+amount]=now()-t;
   const close=p.locator('#pp-recibo-toast button');if(await close.count())await close.click();
  }
  await pay(10);const s2=await state(p,id);check(s2,b,-2500,2);
  assert.deepEqual(s2.facts.find(x=>x.id===n1[0].id),n1[0]);
  await pay(25);const s3=await state(p,id);const final=check(s3,b,0,3);
  assert.deepEqual(final.filter(x=>x.tipo==='cartera_abono').map(x=>x.datos.monto).sort((a,b)=>a-b),[10,25]);
  for(const fact of s2.facts)assert.deepEqual(s3.facts.find(x=>x.id===fact.id),fact);
  t=now();await p.reload({waitUntil:'load'});await ready(p);m.reloadPin=now()-t;
  assert.deepEqual(await state(p,id),s3,'reload must preserve exact financial facts and balance');
  for(const k of keys)assert.ok(Number.isFinite(m[k])&&m[k]>=0,k);
  return {m,snapshot:[b.saldo,s1.saldo,s2.saldo,s3.saldo]};
 }finally{await ctx.close();}
}
(async()=>{
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch({headless:true});
  try{
   const out=[[],[]],balances=[[],[]];for(let i=-1;i<5;i++)for(const j of i%2===0?[0,1]:[1,0]){
    const s=await sample(browser,roots[j]);console.log('FINANCE_E2E_SAMPLE',JSON.stringify({engine:engine.name(),variant:j,index:i,...s}));
    if(i>=0){out[j].push(s.m);balances[j].push(s.snapshot);}
   }
   assert.deepEqual(balances[0],balances[1],'both versions must preserve identical financial results');
   console.log('FINANCE_E2E_SUMMARY',JSON.stringify({engine:engine.name(),roots,balances,stats:out.map(rows=>Object.fromEntries(keys.map(k=>[k,stats(rows.map(x=>x[k]))])))}));
  }finally{await browser.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
