'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process'),http=require('node:http');
const {chromium,webkit}=require('playwright');
const RM=require('../../docs/core/business-read-model.js');
const projection=sha=>new Function('module','globalThis','require',cp.execFileSync('git',['show',sha+':docs/core/finance-report.js'],{encoding:'utf8'})+';return module.exports')({exports:{}},{},()=>RM);
const old=projection('81e668c36dc90d6ee28e0ef650d6a959b881d76d');
const unindexed=projection('31d32eaf1274e2b7b297387e8aa4a5b18597fc39');
const sale=(id,loc,extra={})=>({id,ubicacionId:loc,ubicacionNombre:loc,eventoId:loc,eventoNombre:loc,fecha:'2026-11-01',cantidad:1,precioUnit:35,costoUnit:10,noCommission:true,...extra});
const period={from:'2026-11-01',to:'2026-11-30'};
const fixtures=[
 {sales:[sale('old','a',{fecha:'2026-10-01'}),sale('new','b'),sale('other','c')],adjustments:[{id:'same',ventaId:'old',fecha:'2026-11-10',montoComisionSocio:1,montoNetoDueno:-1},{id:'same',ventaId:'new',fecha:'2026-11-10',montoComisionSocio:1,montoNetoDueno:-2},{id:'orphan',ventaId:'missing',fecha:'2026-11-10',montoComisionSocio:1,montoNetoDueno:-1}],period},
 {sales:[sale('old','a',{fecha:'2026-10-01'}),sale('new','b')],adjustments:[{id:'legitimate',ventaId:'old',fecha:'2026-11-10',montoComisionSocio:1,montoNetoDueno:-1}],period},
 {sales:[sale('x','a'),sale('x','b'),sale('y','c'),sale('z','d')],adjustments:[{id:'same',ventaId:'x',fecha:'2026-11-10',montoComisionSocio:1,montoNetoDueno:-1},{id:'same',ventaId:'y',fecha:'2026-11-10',montoComisionSocio:1,montoNetoDueno:-1}],period},
 {sales:Array.from({length:1000},(_,i)=>sale('s'+i,'r'+i%100,{fecha:i%2?'2026-10-01':'2026-11-01'})),adjustments:Array.from({length:1000},(_,i)=>({id:'a'+i,ventaId:'s'+i,fecha:'2026-11-10',montoComisionSocio:1,montoNetoDueno:-1})),period},
 {sales:[sale('a','r1'),sale('b','r2'),sale('c','r3')],expenses:[{id:'conflict',ubicacionId:'r1',fecha:'2026-11-01',monto:2},{id:'conflict',ubicacionId:'todas',fecha:'2026-11-01',monto:3},{id:'good',ubicacionId:'r2',fecha:'2026-11-01',monto:4}],period},
 {sales:[sale('a','r1',{precioUnit:90071992547409.9,costoUnit:0}),sale('b','r1',{fecha:'2026-10-01',precioUnit:0,costoUnit:1,devuelta:true,fechaDevolucion:'2026-11-02'}),sale('c','r2',{precioUnit:0,costoUnit:0})],expenses:[{id:'g',fecha:'2026-11-01',monto:1,ubicacionId:'r1',eventoId:'r1'}],period},

 {sales:[sale('c','a'),sale('c','b',{precioUnit:99,borrado:true,fecha:'2026-10-01'}),sale('good','b'),sale('other','c')],period},
 {sales:[sale('old','a',{fecha:'2026-10-01'}),sale('new','b'),sale('c','a'),sale('c','b',{precioUnit:99})],adjustments:[{id:'x',ventaId:'old',fecha:'2026-11-10',montoComisionSocio:1,montoNetoDueno:-1},{id:'y',ventaId:'c',fecha:'2026-11-10',montoComisionSocio:1,montoNetoDueno:-1}],period},
 {sales:[sale('','a'),sale('','b'),sale('x','c')],adjustments:[{id:'x',ventaId:'',fecha:'2026-11-10',montoComisionSocio:1,montoNetoDueno:-1}],period},
 {sales:Array.from({length:120},(_,i)=>sale('same','r'+i)),period},
 {sales:[sale('a',[]),sale('b',null),sale('c','r')],period},
 {sales:Array.from({length:10000},(_,i)=>sale('s'+i,'r'+i%100)),period}
];
const legacy={id:'legacy',borrado:true,fecha:'2026-11-10'};
const invalidScope={ubicacionId:{toString:null},eventoId:{toString:null}};
const legacyFixtures=[
 {sales:[sale('a','a'),sale('b','b'),{...legacy,...invalidScope}],period},
 {sales:[sale('a','a'),sale('b','b')],expenses:[{...legacy,...invalidScope,monto:1}],period},
 {sales:[sale('a','a'),sale('b','b')],adjustments:[{...legacy,ventaId:{toString:null},montoComisionSocio:1,montoNetoDueno:-1}],period}
];
const assets=new Map(['/finance-report-worker.js','/core/business-read-model.js','/core/finance-report.js'].map(p=>[p,fs.readFileSync('docs'+p)]));
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]])test('L02 '+name+' actual importScripts Worker preserves rack and event projections', {timeout:60000},async()=>{
 let browser;const requested=[],blocked=[];
 const server=http.createServer((req,res)=>{
 const p=req.url;requested.push(p);
 if(p==='/'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Local synthetic report</title>');}
 else if(assets.has(p)){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(assets.get(p));}
 else if(p==='/favicon.ico'){res.writeHead(204);res.end();}
 else {blocked.push(p);res.writeHead(404);res.end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 try{
 browser=await engine.launch({headless:true});
 const context=await browser.newContext({serviceWorkers:'block'});
 await context.route('**/*',route=>{if(route.request().url().startsWith(origin+'/'))return route.continue();blocked.push(route.request().url());return route.abort();});
 const page=await context.newPage();await page.goto(origin);
 for(const input of [...fixtures,...legacyFixtures])for(const events of [false,true]){
 const got=await page.evaluate(({input,events})=>new Promise((resolve,reject)=>{
 const w=new Worker('/finance-report-worker.js');const timer=setTimeout(()=>{w.terminate();reject(new Error('worker timeout'));},10000);
 const finish=(fn,value)=>{clearTimeout(timer);w.terminate();fn(value);};
 w.onerror=e=>finish(reject,new Error(e.message||'worker error'));
 w.onmessage=e=>finish(resolve,e.data);
 w.postMessage({input,events});
 }),{input,events});
 assert.equal(got.error,undefined);
 assert.deepEqual(got.rows,(legacyFixtures.includes(input)?unindexed:old).build(input,events));
 if(input===fixtures[0]){assert.ok(got.rows[1].result.warnings.includes('conflicting-adjustment'));assert.ok(got.rows[2].result.warnings.includes('conflicting-adjustment'));}
 if(input===fixtures[1])assert.equal(got.rows[1].result.houseAdjustmentsCents,-100);
 if(input===fixtures[3])assert.equal(got.rows[0].result.houseAdjustmentsCents,-100000);
 if(input===fixtures[4])assert.equal(got.rows[0].result.expensesCents,null);
 if(input===fixtures[5])assert.equal(got.rows[0].result.contributionCents,Number.MAX_SAFE_INTEGER);

 }
 for(const p of assets.keys())assert.ok(requested.includes(p),'real worker fetched '+p);
 assert.deepEqual(blocked,[]);
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
});
