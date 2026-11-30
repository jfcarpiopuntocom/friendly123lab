'use strict';
// Isolated whole-document readiness + actual served module benchmark.
// No PIN bypass, no customer state, no HTTP/socket requests beyond file fixtures.
// "ready" is not unlocked UI or Confirm Sale; report the distinction.
const {chromium,webkit}=require('playwright'),{performance}=require('node:perf_hooks'),path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const roots=process.argv.slice(2);assert.equal(roots.length,2);
const stats=arr=>{const a=[...arr].sort((x,y)=>x-y);return {samples:arr,p50:a[Math.ceil(a.length*.5)-1],p95:a[Math.ceil(a.length*.95)-1]}};
(async()=>{
for(const engine of [chromium,webkit]){
 const browser=await engine.launch({headless:true});
 try{
 const result=roots.map(root=>({root,cold:[],warm:[],daily:[],payout:[],snapshots:[]}));
 // Alternate baseline/candidate to reduce machine drift.
 for(let i=0;i<5;i++)for(const j of (i%2?[1,0]:[0,1])){
   const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
   try{
   await ctx.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
   await ctx.routeWebSocket('**/*',ws=>ws.close({code:1008,reason:'No network in lab benchmark'}));
   const page=await ctx.newPage(),url=pathToFileURL(path.resolve(roots[j],'docs/index.html')).href;
   const ready=()=>page.waitForFunction(()=>window.__ocMockBackendReady&&window.OCBusinessReadModel&&window.OCPayoutLedger,{},{timeout:30000});
   let t=performance.now();await page.goto(url,{waitUntil:'load'});await ready();result[j].cold.push(performance.now()-t);
   t=performance.now();await page.reload({waitUntil:'load'});await ready();result[j].warm.push(performance.now()-t);
   const m=await page.evaluate(()=>{
     const d='2026-11-29',sales=Array.from({length:10000},(_,i)=>({id:'s'+i,fecha:new Date(Date.UTC(2026,10,1+i%29,12,i%60,i%59)).toISOString(),cantidad:1,precioUnit:12.34,costoUnit:3.21,noCommission:true}));
     const receipts=sales.map((v,i)=>({id:'p'+i,opId:'op'+i,status:'paid',payeeId:'p',locationId:'r',period:'2026-11',method:'efectivo',amountCents:100,items:[{kind:'sale',sourceId:v.id,payeeId:'p',amountCents:100}]}));
     let start=performance.now();const daily=window.OCBusinessReadModel.daily(sales,d);const dailyMs=performance.now()-start;
     start=performance.now();const payout=window.OCPayoutLedger.mergePaymentEvidence(receipts);const payoutMs=performance.now()-start;
     return {dailyMs,payoutMs,snapshot:{daily,payouts:payout.payouts.length,conflicts:payout.conflicts.length}};
   });
   result[j].daily.push(m.dailyMs);result[j].payout.push(m.payoutMs);result[j].snapshots.push(m.snapshot);
   }finally{await ctx.close();}
 }
 assert.deepEqual(result[0].snapshots,result[1].snapshots,'served model results must be equivalent on ordinary histories');
 console.log('LAB_BROWSER_BENCH',JSON.stringify({engine:engine.name(),results:result.map(({root,cold,warm,daily,payout})=>({root,cold:stats(cold),warm:stats(warm),daily:stats(daily),payout:stats(payout)}))}));
 }finally{await browser.close();}
}
})().catch(e=>{console.error(e);process.exitCode=1});
