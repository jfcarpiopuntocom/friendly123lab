'use strict';
const {createHash}=require("node:crypto"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {createGzip,createGunzip}=require("node:zlib"),{Readable}=require("node:stream"),{pipeline}=require("node:stream/promises"),{createInterface}=require("node:readline"),{performance}=require("node:perf_hooks");
const C=require("./l15-segment-codec.cjs");
function* records(n,entropy){
 let seed=39015;function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;}
 for(let i=0;i<n;i++){
  const p=i%127,u=i%17,price=(rand()%10000+100)/100;
  const v={id:"s-"+i,productoId:"p-"+p,productoNombre:"Producto "+p,ubicacionId:"u-"+u,fecha:"2026-10-"+String(i%28+1).padStart(2,"0")+"T15:00:00Z",cantidad:1,precioUnit:price,costoUnit:0,noCommission:true,comisionAsociado:0,netoCasa:price};
  if(i%11===0){v.devuelta=true;v.fechaDevolucion="2026-11-01";}
  if(entropy){const b=Buffer.alloc(384);for(let j=0;j<b.length;j+=4)b.writeUInt32LE(rand(),j);v.nota=b.toString("base64");}
  yield v;
 }
}
function writeAll(fd,b){let off=0;while(off<b.length){const n=fs.writeSync(fd,b,off,b.length-off);if(!n)throw Error("write stalled");off+=n;}}
function take(fd,n){const b=Buffer.alloc(n);let off=0;while(off<n){const k=fs.readSync(fd,b,off,n-off,null);if(!k)break;off+=k;}return b.subarray(0,off);}
function* lines(source,batchSize=1){
 let batch=[];
 for(const v of source){batch.push(JSON.stringify(v)+"\n");if(batch.length===batchSize){yield batch.join("");batch=[];}}
 if(batch.length)yield batch.join("");
}
async function run(n,entropy,mode){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"l15-stream-")),file=path.join(dir,"history");
 try{
  const inputHash=createHash("sha256");let inputCount=0;
  function* source(){for(const v of records(n,entropy)){inputHash.update(JSON.stringify(v)+"\n");inputCount++;yield v;}}
  let manifest,bytes;const begin=performance.now();
  if(mode.startsWith("gzip-stream")){
   await pipeline(Readable.from(lines(source(),mode==="gzip-stream-batch"?256:1)),createGzip({level:6}),fs.createWriteStream(file));
   bytes=fs.statSync(file).size+64; // external expected record digest, comparable trust assumption
  }else{
   const fd=fs.openSync(file,"w");try{manifest=C.encodeTo(source(),Number(mode),b=>writeAll(fd,b));}finally{fs.closeSync(fd);}
   bytes=fs.statSync(file).size+manifest.manifest.length+64;
  }
  const expected=inputHash.digest("hex"),encodeMs=performance.now()-begin;
  const outputHash=createHash("sha256");let count=0,firstMs=null;const start=performance.now();
  const consume=v=>{if(firstMs===null)firstMs=performance.now()-start;outputHash.update(JSON.stringify(v)+"\n");count++;};
  if(mode.startsWith("gzip-stream")){
   const stream=fs.createReadStream(file),gunzip=createGunzip();
   // Pipeline errors must propagate even if readline stops early.
   const done=pipeline(stream,gunzip);done.catch(()=>{});
   const rl=createInterface({input:gunzip,crlfDelay:Infinity});
   try{for await(const line of rl)consume(JSON.parse(line));await done;}finally{rl.close();stream.destroy();gunzip.destroy();}
  }else{
   const fd=fs.openSync(file,"r");try{
    const it=C.readFrom(manifest.manifest,manifest.digest,k=>take(fd,k));
    let p;while(!(p=it.next()).done)for(const v of p.value)consume(v);
    if(!p.value.complete)throw Error("incomplete segment history");
   }finally{fs.closeSync(fd);}
  }
  const digest=outputHash.digest("hex"),decodeMs=performance.now()-start;
  if(count!==n||inputCount!==n||digest!==expected)throw Error("roundtrip mismatch");
  return {n,entropy,mode,bytes,encodeMs,decodeMs,firstMs,rssKiB:process.resourceUsage().maxRSS,heapUsed:process.memoryUsage().heapUsed,count,digest};
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
module.exports={records,run};
if(require.main===module)run(Number(process.env.N||10000),process.env.ENTROPY==="1",process.env.MODE||"256").then(x=>console.log("L15-STREAM",JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});
