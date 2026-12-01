'use strict';
const {chromium,webkit}=require('playwright');
const fs=require('node:fs');
const {createServer}=require('node:http');
const assert=require('node:assert/strict');
const candidate=fs.readFileSync(process.env.LAB_PHOTO_CANDIDATE||'docs/idb-fotos.js','utf8');
async function main(){
 const server=createServer((_,res)=>{res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>batch rescue</title>');});
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r);});
 const url='http://127.0.0.1:'+server.address().port;
 try{
 for(const [engine,driver] of Object.entries({chromium,webkit})){
  const browser=await driver.launch();
  let checks=0;
  const eq=(a,b,l)=>{assert.deepEqual(a,b,engine+' '+l);checks++;};
  try{
   for(const mode of ['normal','abort','conflict','hash-failure']){
    const ctx=await browser.newContext();
    try{
     const page=await ctx.newPage();await page.goto(url);await page.addScriptTag({content:candidate});
     const r=await page.evaluate(async mode=>{
      const values=Array.from({length:35},(_,i)=>['id-'+i,'data:image/jpeg;base64,'+btoa('synthetic-'+i%5)]);
      const first=values[0][1],hash=await OCFotos.hashDeDataUrl(first);
      const other='data:image/jpeg;base64,'+btoa('conflict');
      if(mode==='conflict')await OCFotos.guardarPorHash(hash,other);
      await OCFotos.guardarFoto('id-1',other);
      const perchas=Object.fromEntries(values);
      if(mode==='hash-failure')perchas['id-2']='data:image/jpeg;base64,%%%';
      window.AMG={Aislamiento:{leerFotosDbPreAislamiento:async()=>({perchas,blobs:{}})}};
      const dbp=IDBDatabase.prototype,sp=IDBObjectStore.prototype,nativeTx=dbp.transaction,nativeAdd=sp.add;
      let attempts=0,aborts=0,individual=0,afterAbort=null,batchTx=null;
      dbp.transaction=function(name,...args){
       const tx=nativeTx.call(this,name,...args);
       if(Array.isArray(name)){attempts++;if(attempts===1)batchTx=tx;}
       else if(args[0]==='readwrite')individual++;
       return tx;
      };
      sp.add=function(...args){
       const req=nativeAdd.apply(this,args);
       if(mode==='abort'&&batchTx===this.transaction&&this.name==='perchas'&&!aborts){
        aborts++;
        this.transaction.addEventListener('abort',()=>{afterAbort=OCFotos.tieneFotoHashConfirmadoEnIdb(hash,first);});
        this.transaction.abort();
       }
       return req;
      };
      let report;
      try{report=await OCFotos.rescatarDbPreAislamiento();}
      finally{dbp.transaction=nativeTx;sp.add=nativeAdd;}
      const stored=await OCFotos.leerTodas(),blobs=await OCFotos.leerTodosPorHash();
      return{report,attempts,aborts,individual,afterAbort,sourceUnchanged:perchas['id-0']===first,all:values.every(([id,v])=>stored[id]===(id==='id-1'?other:perchas[id])),blob:blobs[hash],first,other};
     },mode);
     eq(r.report.perchas,34,'insert count');eq(r.all,true,'all slots correct');eq(r.sourceUnchanged,true,'source retained');
     eq(r.report.blobsPendientes,mode==='conflict'?7:mode==='hash-failure'?1:0,'pending count');
     eq(r.blob,mode==='conflict'?r.other:r.first,'exact hash bytes');
     eq(r.attempts,mode==='hash-failure'?2:3,'bounded batch attempts');
     eq(r.aborts,mode==='abort'?1:0,'abort count');
     eq(r.individual,['abort','hash-failure'].includes(mode)?32:0,'retry only affected batch');
     if(mode==='abort')eq(r.afterAbort,false,'aborted tx cannot create proof');
    }finally{await ctx.close();}
   }
   console.log(JSON.stringify({engine,checks,scenarios:4,boundedBatch:16}));
  }finally{await browser.close();}
 }
 }finally{await new Promise(r=>server.close(r));}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
