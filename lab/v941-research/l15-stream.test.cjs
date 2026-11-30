'use strict';
const {test}=require("node:test"),assert=require("node:assert/strict");
const C=require("./l15-segment-codec.cjs"),{records,run}=require("./l15-stream-bench.cjs");
test("iterable source emits before exhaustion and matches array encoding byte for byte",()=>{
 for(const n of [0,1,63,64,65,257])for(const compressed of [false,true]){
  let yielded=0,emitted=0;const buffers=[];
  function* source(){for(const v of records(n,true)){yielded++;yield v;}}
  const a=C.encodeTo(source(),64,b=>{emitted++;assert.equal(yielded,Math.min(emitted*64,n));buffers.push(b);},compressed);
  const b=C.encode([...records(n,true)],64,compressed);
  assert.deepEqual(a.manifest,b.manifest);assert.equal(a.digest,b.digest);assert.deepEqual(Buffer.concat(buffers),b.body);
 }
});
test("source and sink failures never return a complete manifest",()=>{
 let emitted=0;function* broken(){yield* records(64,false);throw Error("source interrupted");}
 assert.throws(()=>C.encodeTo(broken(),64,()=>emitted++),/source interrupted/);assert.equal(emitted,1);
 let consumed=0,closed=false;function* source(){try{for(const v of records(500,false)){consumed++;yield v;}}finally{closed=true;}}
 assert.throws(()=>C.encodeTo(source(),64,()=>{throw Error("sink interrupted");}),/sink interrupted/);assert.equal(consumed,64);assert.equal(closed,true);
});
test("streaming gzip and segmented file match independent ordered digest",async()=>{
 for(const entropy of [false,true]){
  const a=await run(257,entropy,"gzip-stream"),b=await run(257,entropy,"64"),c=await run(257,entropy,"256");
  assert.equal(a.digest,b.digest);assert.equal(b.digest,c.digest);assert.equal(a.count,257);
 }
});
