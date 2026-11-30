'use strict';
const C=require("./l15-segment-codec.cjs"),{gzipSync,gunzipSync}=require("node:zlib"),{createHash}=require("node:crypto");
function corpus(n,entropy=false){
 let seed=39015;function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;}
 return Array.from({length:n},(_,i)=>{
  const product=i%127,location=i%17,price=(rand()%10000+100)/100;
  const item={id:"s-"+i,productoId:"p-"+product,productoNombre:"Producto "+product,ubicacionId:"u-"+location,fecha:"2026-10-"+String(i%28+1).padStart(2,"0")+"T15:00:00Z",cantidad:1,precioUnit:price,costoUnit:0,noCommission:true,comisionAsociado:0,netoCasa:price};
  if(i%11===0){item.devuelta=true;item.fechaDevolucion="2026-11-01";}
  if(entropy){const b=Buffer.alloc(384);for(let j=0;j<b.length;j+=4)b.writeUInt32LE(rand(),j);item.nota=b.toString("base64");}
  return item;
 });
}
const sales=corpus(10000,process.env.ENTROPY==="1"),mode=process.env.MODE;
let result,bytes;
if(mode==="json"){const raw=Buffer.from(JSON.stringify(sales));bytes=raw.length;result=JSON.parse(raw);}
else if(mode==="gzip"){const body=gzipSync(Buffer.from(JSON.stringify(sales)));bytes=body.length;result=JSON.parse(gunzipSync(body));}
else if(mode.startsWith("file-")){
 const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"l15-mem-")),file=path.join(dir,"body");
 try{
  let x;const w=fs.openSync(file,"w");try{x=C.encodeTo(sales,Number(mode.slice(5)),b=>{let o=0;while(o<b.length){const n=fs.writeSync(w,b,o,b.length-o);if(!n)throw Error("write stalled");o+=n;}});}finally{fs.closeSync(w);}
  bytes=x.manifest.length+fs.statSync(file).size+64;
  const r=fs.openSync(file,"r");result=[];try{const reader=C.readFrom(x.manifest,x.digest,n=>{const b=Buffer.alloc(n);let o=0;while(o<n){const k=fs.readSync(r,b,o,n-o,null);if(!k)break;o+=k;}return b.subarray(0,o);});let p;while(!(p=reader.next()).done)result.push(...p.value);if(!p.value.complete)throw Error("incomplete");}finally{fs.closeSync(r);}
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
else {const x=C.encode(sales,Number(mode));bytes=x.manifest.length+x.body.length+64;const d=C.decode(x.manifest,x.digest,x.body);if(!d.complete)throw Error("incomplete");result=d.records;}
const rssKiB=process.resourceUsage().maxRSS,heapUsed=process.memoryUsage().heapUsed;
console.log("L15-MEM",JSON.stringify({mode,entropy:process.env.ENTROPY,bytes,rssKiB,heapUsed,count:result.length,hash:createHash("sha256").update(JSON.stringify(result)).digest("hex")}));
