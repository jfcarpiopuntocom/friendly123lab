'use strict';
const {chromium,webkit}=require('playwright');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {createServer}=require('node:http');
const assert=require('node:assert/strict');
const original=execFileSync('git',['show','b7f595c0fbfca358fbefd1ecc619b27b0cbe35a4:docs/idb-fotos.js'],{encoding:'utf8'});
const prior=fs.readFileSync(process.env.LAB_PHOTO_PRIOR,'utf8');
const source=fs.readFileSync('docs/idb-fotos.js','utf8');
const candidate=fs.readFileSync(process.env.LAB_PHOTO_CANDIDATE||'docs/idb-fotos.js','utf8');
const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
async function main(){
 const server=createServer((_,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>LAB synthetic rescue</title>');});
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});
 const url='http://127.0.0.1:'+server.address().port;
 try{
 for(const [name,driver] of Object.entries({chromium,webkit})){
  const browser=await driver.launch();
  const results={base:[],prior:[],candidate:[]};
  try{
   for(let sample=0;sample<5;sample++){
    for(const label of ['base','prior','candidate'].map((_,i)=>['base','prior','candidate'][(i+sample)%3])){
     const context=await browser.newContext();
     try{
      const page=await context.newPage();await page.goto(url);await page.addScriptTag({content:label==='base'?original:label==='prior'?prior:candidate});
      const r=await page.evaluate(async()=>{
       const perchas=Object.fromEntries(Array.from({length:100},(_,i)=>['rack-'+i,'data:image/jpeg;base64,'+btoa('synthetic-'+i%10)]));
       window.AMG={Aislamiento:{leerFotosDbPreAislamiento:async()=>({perchas,blobs:{}})}};
       await OCFotos.guardarFoto('warm','warm');
       const dbp=IDBDatabase.prototype,sp=IDBObjectStore.prototype,tx=dbp.transaction,put=sp.put,add=sp.add;
       let count={transactions:0,put:0,add:0};
       dbp.transaction=function(...args){count.transactions++;return tx.apply(this,args);};
       sp.put=function(...args){count.put++;return put.apply(this,args);};
       sp.add=function(...args){count.add++;return add.apply(this,args);};
       const run=async()=>{count={transactions:0,put:0,add:0};const t=performance.now(),report=await OCFotos.rescatarDbPreAislamiento();return{ms:performance.now()-t,report,...count};};
       let cold,warm;
       try{cold=await run();warm=await run();}finally{dbp.transaction=tx;sp.put=put;sp.add=add;}
       const current=await OCFotos.leerTodas();
       const hashes=await OCFotos.leerTodosPorHash();
       const h=await OCFotos.hashDeDataUrl(perchas['rack-0']);
       await OCFotos.guardarPorHash(h+'.full','data:image/jpeg;base64,SUQ=');
       localStorage.setItem('f123_fotoblob_'+h+'.full','data:image/jpeg;base64,TFM=');
       localStorage.setItem('f123_fotoblob_legacy.full','data:image/jpeg;base64,TEVH');
       const manual=await OCFotos.leerTodosPorHash();
       const inventory=await OCFotos.hashesGuardados();
       return {cold,warm,allShelves:Object.entries(perchas).every(([id,v])=>current[id]===v),hashCount:Object.keys(hashes).length,manualIdb:manual[h+'.full'],manualLegacy:manual['legacy.full'],syncFull:inventory.some(x=>x.endsWith('.full'))};
      });
      assert.equal(r.allShelves,true);
      assert.equal(r.hashCount,10);
      assert.equal(r.cold.report.perchas,100);
      assert.equal(r.warm.report.perchas,0);
      assert.equal(r.cold.report.blobsPendientes,0);assert.equal(r.warm.report.blobsPendientes,0);
      assert.equal(r.manualIdb,'data:image/jpeg;base64,SUQ=');
      assert.equal(r.manualLegacy,'data:image/jpeg;base64,TEVH');
      assert.equal(r.syncFull,false);
      const expected=label==='base'?[[300,200,0],[200,100,0]]:label==='prior'?[[200,0,110],[200,0,0]]:[[7,0,110],[7,0,0]];
      assert.deepEqual([r.cold,r.warm].map(x=>[x.transactions,x.put,x.add]),expected);
      results[label].push(r);
     }finally{await context.close();}
    }
   }
   console.log(JSON.stringify({engine:name,records:100,distinctContent:10,samples:5,sourceBytes:[Buffer.byteLength(original),Buffer.byteLength(source)],testedBytes:[Buffer.byteLength(prior),Buffer.byteLength(candidate)],medians:Object.fromEntries(Object.entries(results).map(([k,v])=>[k,{cold:median(v.map(x=>x.cold.ms)),warm:median(v.map(x=>x.warm.ms)),coldOps:[v[0].cold.transactions,v[0].cold.put,v[0].cold.add],warmOps:[v[0].warm.transactions,v[0].warm.put,v[0].warm.add]}])),samplesMs:Object.fromEntries(Object.entries(results).map(([k,v])=>[k,v.map(x=>[x.cold.ms,x.warm.ms])]))}));
  }finally{await browser.close();}
 }
 }finally{await new Promise(r=>server.close(r));}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
