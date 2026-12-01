'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),cp=require('node:child_process');
const policy=require('../../docs/core/shelf-photo-policy.js');
const before=new Function('module','require',cp.execFileSync('git',['show','ba17d77fc30b2bc88f2207ecb309c0cdc37429c0:docs/application/recover-shelf-photo.js'],{encoding:'utf8'})+';return module.exports')({exports:{}},()=>policy).recoverShelfPhoto;
const after=require('../../docs/application/recover-shelf-photo.js').recoverShelfPhoto;
function fixture(x){
 const trace=[],reads=[];
 const ports={
 currentMappedHash:async()=>x.mapped,historyHashes:async()=>x.history,readPerId:async()=>x.local,hashBytes:async()=>x.localHash,
 readByHash:async h=>{reads.push(['local',h]);if(x.fail===h)throw Error('synthetic read');return Object.hasOwn(x.by,h)?x.by[h]:null;},
 readSyncByHash:async h=>{reads.push(['sync',h]);return Object.hasOwn(x.sync,h)?x.sync[h]:null;},
 readFullByHash:async()=>x.full,
 preserveByHash:async(...a)=>trace.push(['hash',...a]),preserveById:async(...a)=>trace.push(['id',...a]),
 setPointer:async(...a)=>{trace.push(['ptr',...a]);if(x.reject===2)throw Error('synthetic CAS');return x.reject===0;},
 warn:(...a)=>trace.push(['warn',...a])
 };return {trace,reads,ports};
}
test('photo recovery: stop reading at the first available exact candidate',async()=>{
 const x={mapped:'h0',history:Array.from({length:1000},(_,i)=>'h'+(i+1)),by:{h0:'BYTES'},sync:{},reject:0};
 const f=fixture(x),r=await after({id:'s'},f.ports);
 assert.equal(r.pointerHash,'h0');assert.equal(r.displayBytes,'BYTES');
 assert.equal(f.reads.length,1,'do not read superseded history blobs');
 assert.deepEqual(f.trace,[['hash','h0','BYTES'],['id','s','BYTES'],['ptr','s','h0']]);
});
test('3000 stable-port histories preserve result, ordered writes and read-prefix property',async()=>{
 let seed=1741;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 const H=['a','b','c','d','__proto__','toString',' a ','',null];
 for(let i=0;i<3000;i++){
 const shelf={id:rnd(20)?'s':'',fotoHash:H[rnd(H.length)]},by=Object.create(null),sync=Object.create(null);
 for(const h of H.slice(0,6)){if(rnd(2))by[h]='b:'+h;if(rnd(2))sync[h]='s:'+h;}
 const x={by,sync,mapped:H[rnd(H.length)],history:Array.from({length:rnd(30)},()=>H[rnd(H.length)]),local:rnd(2)?'local':null,localHash:H[rnd(H.length)],reject:rnd(3),full:rnd(4)===0?'full':null,fail:H[rnd(H.length)]};
 const saved=structuredClone(shelf),a=fixture(x),b=fixture(x);
 assert.deepEqual(await after(shelf,b.ports),await before(shelf,a.ports),'history '+i);
 assert.deepEqual(b.trace,a.trace,'write trace '+i);assert.deepEqual(b.reads,a.reads.slice(0,b.reads.length),'read prefix '+i);
 assert.deepEqual(shelf,saved);
 }
});
test('photo recovery: no pointer writes when CAS rejects, including valid later candidate',async()=>{
 const x={mapped:'missing',history:['other','good','later'],by:{good:'GOOD',later:'LATER'},sync:{},reject:1};
 const f=fixture(x),r=await after({id:'s'},f.ports);
 assert.equal(r.pointerChanged,false);assert.equal(r.estado,'pointer-no-confirmado');assert.equal(r.displayBytes,'GOOD');
 assert.deepEqual(f.reads,[['local','missing'],['sync','missing'],['local','other'],['sync','other'],['local','good']]);
 assert.deepEqual(f.trace,[['hash','good','GOOD'],['id','s','GOOD'],['ptr','s','good']]);
});
test('counterexample to unrestricted port equivalence: skipped reads may have external effects',async()=>{
 // This is a deliberate witness, not a claim that production adapters behave this way.
 const observations=[];
 const make=()=>({currentMappedHash:async()=>'a',historyHashes:async()=>['b'],readByHash:async h=>{observations.push(h);return h;},setPointer:async()=>true});
 const a=await before({id:'s'},make());const oldTrace=observations.splice(0);
 const b=await after({id:'s'},make());assert.deepEqual(b,a);
 assert.deepEqual(oldTrace,['a','b']);assert.deepEqual(observations,['a']);
});
