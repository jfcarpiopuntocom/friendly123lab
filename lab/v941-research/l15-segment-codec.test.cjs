'use strict';
const {test}=require("node:test"),assert=require("node:assert/strict");
const {gzipSync,gunzipSync}=require("node:zlib"),{performance}=require("node:perf_hooks"),{createHash}=require("node:crypto");
const C=require("./l15-segment-codec.cjs"),R=require("../../docs/core/business-read-model.js");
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
const sha=b=>createHash("sha256").update(b).digest("hex");
test("exact ordered round trip, duplicates, unicode, zero, conflicting IDs and return after cut",()=>{
 const sales=corpus(101);
 sales[0].id="é";sales[1].id="e\u0301";sales[2].id=0;sales.push({...sales[3]}, {...sales[4],precioUnit:1}, {id:null,nota:"\u0000🙂"});
 for(const compressed of [false,true])for(const size of [1,7,64,256]){
  const x=C.encode(sales,size,compressed),y=C.decode(x.manifest,x.digest,x.body);
  assert.equal(y.complete,true);assert.equal(y.count,sales.length);assert.deepEqual(y.records,sales);
  for(const month of ["2026-10","2026-11"])assert.deepEqual(R.businessResult({sales:y.records,month}),R.businessResult({sales,month}));
 }
 const x=C.encode([],64);assert.deepEqual(C.decode(x.manifest,x.digest,x.body),{complete:true,count:0,reason:null,records:[]});
});
test("every possible byte truncation retains exactly the verified prefix, never complete",()=>{
 const sales=corpus(5),x=C.encode(sales,2),m=JSON.parse(x.manifest);
 for(let cut=0;cut<x.body.length;cut++){
  let off=0,n=0;for(const e of m.entries){off+=e.wire;if(off<=cut)n+=e.count;}
  const d=C.decode(x.manifest,x.digest,x.body.subarray(0,cut));
  assert.equal(d.complete,false);assert.equal(d.count,n);assert.deepEqual(d.records,sales.slice(0,n));
 }
 console.log("L15-CUTS",x.body.length);
});
test("tamper, reorder, append and forged manifest reject or remain incomplete",()=>{
 const sales=corpus(9),x=C.encode(sales,3),m=JSON.parse(x.manifest);
 const first=m.entries[0].wire,second=m.entries[1].wire;
 const damaged=Buffer.from(x.body);damaged[first+Math.floor(second/2)]^=0x80;
 const d=C.decode(x.manifest,x.digest,damaged);assert.equal(d.complete,false);assert.deepEqual(d.records,sales.slice(0,3));
 const swapped=Buffer.concat([x.body.subarray(first,first+second),x.body.subarray(0,first),x.body.subarray(first+second)]);
 assert.equal(C.decode(x.manifest,x.digest,swapped).complete,false);
 assert.equal(C.decode(x.manifest,x.digest,Buffer.concat([x.body,Buffer.from([0])])).complete,false);
 m.count=3;m.entries=m.entries.slice(0,1);const forged=Buffer.from(JSON.stringify(m));
 assert.throws(()=>C.decode(forged,x.digest,x.body.subarray(0,first)),/manifest digest/);
 // Integrity without an independently trusted digest cannot establish provenance.
 assert.equal(C.decode(forged,sha(forged),x.body.subarray(0,first)).complete,true);
});
test("decompression output bounded by declared raw length, reject invalid metadata",()=>{
 const x=C.encode(corpus(3),3),m=JSON.parse(x.manifest);
 m.entries[0].raw=2;let bytes=Buffer.from(JSON.stringify(m));
 assert.equal(C.decode(bytes,sha(bytes),x.body).complete,false);
 m.entries[0].raw=C.MAX_RAW+1;bytes=Buffer.from(JSON.stringify(m));
 assert.throws(()=>C.decode(bytes,sha(bytes),x.body),/segment shape/);
});
test("500 seeded histories and arbitrary cut boundaries",()=>{
 let seed=39015;function r(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return(seed>>>8)%n;}
 for(let i=0;i<500;i++){
  const sales=corpus(r(90),i%3===0),size=r(21)+1,x=C.encode(sales,size);
  const y=C.decode(x.manifest,x.digest,x.body);assert.equal(y.complete,true);assert.deepEqual(y.records,sales);
  const cut=r(x.body.length+1),m=JSON.parse(x.manifest);let offset=0,count=0;for(const e of m.entries){offset+=e.wire;if(offset<=cut)count+=e.count;}
  const z=C.decode(x.manifest,x.digest,x.body.subarray(0,cut));assert.equal(z.complete,cut===x.body.length);assert.deepEqual(z.records,sales.slice(0,count));
 }
});
function bench(){
 const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
 const run=(fn)=>{const t=[];for(let i=0;i<7;i++){const start=performance.now();fn();if(i>=2)t.push(performance.now()-start);}return median(t);};
 for(const entropy of [false,true]){
  const sales=corpus(10000,entropy),json=Buffer.from(JSON.stringify(sales)),whole=gzipSync(json);
  const plain={mode:"json",bytes:json.length,encodeMs:run(()=>Buffer.from(JSON.stringify(sales))),decodeMs:run(()=>JSON.parse(json)),firstMs:run(()=>JSON.parse(json).slice(0,64))};
  const gzip={mode:"gzip",bytes:whole.length,encodeMs:run(()=>gzipSync(Buffer.from(JSON.stringify(sales)))),decodeMs:run(()=>JSON.parse(gunzipSync(whole))),firstMs:run(()=>JSON.parse(gunzipSync(whole)).slice(0,64))};
  console.log("L15-BENCH",JSON.stringify({entropy,...plain}));console.log("L15-BENCH",JSON.stringify({entropy,...gzip}));
  for(const size of [64,256,1024,4096]){
   const x=C.encode(sales,size),m=JSON.parse(x.manifest);assert.deepEqual(C.decode(x.manifest,x.digest,x.body).records,sales);
   console.log("L15-BENCH",JSON.stringify({entropy,mode:"segmented",size,bytes:x.manifest.length+x.body.length+64,firstBytes:x.manifest.length+m.entries[0].wire+64,encodeMs:run(()=>C.encode(sales,size)),decodeMs:run(()=>C.decode(x.manifest,x.digest,x.body)),firstMs:run(()=>C.read(x.manifest,x.digest,x.body).next())}));
  }
 }
}
if(process.env.L15_BENCH==="1")test("benchmark synthetic histories",bench);
module.exports={corpus};

test("actual file source/sink: fragmented reads, complete and truncated prefix",()=>{
 const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"l15-")),file=path.join(dir,"body");
 try{
  const sales=corpus(101,true),fd=fs.openSync(file,"w");
  let x;try{x=C.encodeTo(sales,7,b=>{let off=0;while(off<b.length){const n=fs.writeSync(fd,b,off,Math.min(19,b.length-off));if(n<=0)throw Error("write stalled");off+=n;}});}finally{fs.closeSync(fd);}
  const original=C.encode(sales,7);assert.deepEqual(x.manifest,original.manifest);assert.deepEqual(fs.readFileSync(file),original.body);
  function consume(){const fd=fs.openSync(file,"r"),out=[];try{
   const reader=C.readFrom(x.manifest,x.digest,n=>{const buf=Buffer.alloc(n);let off=0;while(off<n){const k=fs.readSync(fd,buf,off,Math.min(13,n-off),null);if(!k)break;off+=k;}return buf.subarray(0,off);});
   let p;while(!(p=reader.next()).done)out.push(...p.value);return {...p.value,records:out};
  }finally{fs.closeSync(fd);}}
  assert.deepEqual(consume(),{complete:true,count:101,reason:null,records:sales});
  const m=JSON.parse(x.manifest),cut=m.entries[0].wire+m.entries[1].wire+1;fs.truncateSync(file,cut);
  assert.deepEqual(consume(),{complete:false,count:14,reason:"truncated",records:sales.slice(0,14)});
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
