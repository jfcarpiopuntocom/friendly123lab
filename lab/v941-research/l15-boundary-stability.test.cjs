'use strict';
const {test}=require("node:test"),assert=require("node:assert/strict"),{performance}=require("node:perf_hooks"),{gzipSync}=require("node:zlib");
const {segment,boundary}=require("./l15-boundary-stability.cjs"),{records}=require("./l15-stream-bench.cjs");
const modes=["fixed","content"];
function verify(input,mode,opts){
 const chunks=[...segment(input,mode,opts)];assert.deepEqual(chunks.flatMap(c=>JSON.parse(c.raw)),input);
 for(const c of chunks){assert.equal(c.count,JSON.parse(c.raw).length);assert.ok(c.count<=(opts?.max??1024));assert.ok(c.raw.length<=(opts?.maxRaw??8388608));}
 return chunks;
}
test("ordered reconstruction across inserted, repeated, Unicode and large records",()=>{
 let seed=1513;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return(seed>>>8)%n;};
 for(let i=0;i<1000;i++){
  const a=Array.from({length:rnd(300)},(_,k)=>({id:rnd(40),amount:rnd(10000)-5000,note:["é","e\u0301","🙂","\u0000"][rnd(4)],k}));
  const pos=rnd(a.length+1);a.splice(pos,0,{id:0,amount:0,note:"insert"});
  for(const mode of modes)verify(a,mode,{target:16,min:4,max:64,maxRaw:4096});
 }
});
test("bounds and no consumption of whole iterable before first segment",()=>{
 for(const mode of modes){
  let count=0;function* source(){for(let i=0;i<10000;i++){count++;yield {id:i};}}
  const it=segment(source(),mode,{target:16,min:4,max:64});const first=it.next().value;assert.equal(count,first.count);assert.ok(count<=64);it.return();
  const a=Array.from({length:100},()=>({id:"same",note:"x".repeat(100)}));verify(a,mode,{target:16,min:4,max:64,maxRaw:512});
  assert.throws(()=>[...segment([{note:"x".repeat(1000)}],mode,{maxRaw:100})],/record too large/);
 }
});
test("fixed boundaries lose reuse after insertion; content boundaries regain alignment on controlled fixture",()=>{
 const a=[...records(10000,false)],b=[{id:"late",money:5},...a];
 const old=new Set(verify(a,"fixed").map(c=>c.hash));assert.equal(verify(b,"fixed").filter(c=>old.has(c.hash)).length,0);
 const prev=new Map(verify(a,"content").map(c=>[c.hash,c.raw]));
 const reused=verify(b,"content").filter(c=>prev.has(c.hash)&&prev.get(c.hash).equals(c.raw));assert.ok(reused.length>0);
});
test("identical record adversarial sequence remains bounded even when every record is a boundary or none is",()=>{
 const opts={target:16,min:4,max:64};
 for(const wanted of [true,false]){
  let v;for(let i=0;i<10000;i++){const q={id:i};if(((boundary(Buffer.from(JSON.stringify(q)))&15)===0)===wanted){v=q;break;}}
  assert.ok(v);const a=Array.from({length:1000},()=>v),chunks=verify(a,"content",opts);
  assert.ok(chunks.every(c=>c.count<=64));assert.equal(chunks[0].count,wanted?4:64);
 }
});
function measure(a,b,mode){
 const start=performance.now(),before=[...segment(a,mode)],after=[...segment(b,mode)],ms=performance.now()-start;
 const seen=new Map(),sizes=[];let baseline=0,added=0,reused=0,wire=0,newWire=0;
 for(const c of before){baseline+=c.raw.length;seen.set(c.hash,c.raw);}
 for(const c of after){sizes.push(c.count);const compressed=gzipSync(c.raw).length;wire+=compressed;const prev=seen.get(c.hash);if(prev){assert.ok(prev.equals(c.raw));reused+=c.raw.length;}else{added+=c.raw.length;newWire+=compressed;seen.set(c.hash,c.raw);}}
 return {mode,ms,before:before.length,after:after.length,baseline,added,reused,wire,newWire,min:Math.min(...sizes),max:Math.max(...sizes),mean:b.length/after.length};
}
if(process.env.L15_BOUNDARY_BENCH==="1")test("comparison at 10k and 50k across four edit patterns",()=>{
 for(const n of [10000,50000])for(const entropy of [false,true]){
  const a=[...records(n,entropy)],late={id:"late",money:10,note:"late entry"};
  for(const [edit,b] of [["append",[...a,late]],["prepend",[late,...a]],["middle",[...a.slice(0,n/2),late,...a.slice(n/2)]],["replace",a.map((v,i)=>i===n/2?{...v,nota:"corrected"}:v)]]){
   const byMode={fixed:[],content:[]};
   for(let rep=0;rep<5;rep++)for(const mode of rep%2?["content","fixed"]:modes)byMode[mode].push(measure(a,b,mode));
   for(const mode of modes){const all=byMode[mode],out=all[0];out.ms=all.map(x=>x.ms).sort((a,b)=>a-b)[2];console.log("L15-BOUNDARY",JSON.stringify({n,entropy,edit,...out}));}
  }
 }
});
