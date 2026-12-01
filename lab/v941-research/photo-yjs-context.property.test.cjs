'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const path='docs/vista-perchas.js',before=cp.execFileSync('git',['show','2a3a1c0a8437bca8c8252beabbceb661835eeb1a:'+path],{encoding:'utf8'}),after=fs.readFileSync(path,'utf8');
function fixture(src){
 const a=src.indexOf('  async function historialFotosExacto()'),b=src.indexOf('  async function historialFotosCheckpointsExacto()',a);assert.ok(a>=0&&b>a);
 let license='A',book='A',ns='tenant',calls=0,hold=null,fail=false;
 const makeProvider=(id)=>({codigoCuaderno:id,doc:{},idb:{},roomId:'room-'+id,async historialFotosPorPercha(){
  calls++;const hash=this.doc.hash||this.codigoCuaderno;if(hold){const h=hold;hold=null;await h;}return {shared:[hash]};
 }});
 const window={OCYjs:makeProvider('A'),OCTienda:{licenciaActual:()=>{if(fail)throw Error('identity');return license;},cuadernoId:()=>book}};
 const localStorage={getItem:()=>ns};
 const api=new Function('window','localStorage','let _historialFotosExactoPromise=null;\n'+src.slice(a,b)+';return {read:historialFotosExacto,invalidate:()=>{_historialFotosExactoPromise=null}};')(window,localStorage);
 return {...api,window,calls:()=>calls,switchTo:(id)=>{license=book=id;window.OCYjs=makeProvider(id);},
 setLicense:v=>license=v,setBook:v=>book=v,setNamespace:v=>ns=v,fail:v=>fail=v,
 hold:()=>{let release;hold=new Promise(r=>release=r);return release;}};
}
const tick=()=>Promise.resolve();
test('Yjs history cache must follow observable source replacement',async()=>{
 const f=fixture(after);assert.deepEqual(await f.read(),{shared:['A']});f.switchTo('B');
 assert.deepEqual(await f.read(),{shared:['B']},'must not return previous document history');
});
test('same provider with replaced doc, idb, room, function, notebook or namespace invalidates cache',async()=>{
 const f=fixture(after);await f.read();const y=f.window.OCYjs;
 y.doc={hash:'new-doc'};assert.deepEqual(await f.read(),{shared:['new-doc']});
 y.idb={};await f.read();y.roomId='new-room';await f.read();f.setBook('new-book');await f.read();f.setNamespace('new-namespace');await f.read();
 y.historialFotosPorPercha=async()=>({shared:['new-function']});assert.deepEqual(await f.read(),{shared:['new-function']});
 assert.equal(f.calls(),6);
});
test('stale provider licence, destroyed doc and unavailable identity fail closed without source reads',async()=>{
 const f=fixture(after);await f.read();f.setLicense('B');assert.deepEqual(await f.read(),{});assert.equal(f.calls(),1);
 f.setLicense('A');f.window.OCYjs.doc.isDestroyed=true;assert.deepEqual(await f.read(),{});assert.equal(f.calls(),1);
 f.window.OCYjs.doc.isDestroyed=false;f.fail(true);assert.deepEqual(await f.read(),{});assert.equal(f.calls(),1);
 f.fail(false);assert.deepEqual(await f.read(),{shared:['A']});assert.equal(f.calls(),2);
});
test('late old history is rejected after source switch, invalidation and observed ABA',async()=>{
 const f=fixture(after);let release=f.hold(),p=f.read();await tick();f.switchTo('B');assert.deepEqual(await f.read(),{shared:['B']});release();assert.deepEqual(await p,{});
 f.switchTo('A');release=f.hold();p=f.read();await tick();f.invalidate();release();assert.deepEqual(await p,{});
 release=f.hold();p=f.read();await tick();const y=f.window.OCYjs;f.switchTo('B');await f.read();f.switchTo('A');f.window.OCYjs=y;
 assert.deepEqual(await f.read(),{shared:['A']});release();assert.deepEqual(await p,{});
});
test('same context coalesces and invalidated queued read never starts',async()=>{
 const f=fixture(after);let p=f.read();f.invalidate();assert.deepEqual(await p,{});assert.equal(f.calls(),0);
 const release=f.hold();p=f.read();const q=f.read();await tick();assert.equal(f.calls(),1);release();
 assert.deepEqual(await p,{shared:['A']});assert.deepEqual(await q,{shared:['A']});assert.equal(f.calls(),1);
});
test('500 generated provider/context transitions preserve exact evidence and only read on changed context',async()=>{
 const f=fixture(after);let seed=941,last='',expected=0;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 const contexts=['A','B','C','A|B','CONSTRUCTOR','__PROTO__'];
 for(let i=0;i<500;i++){const id=contexts[rnd(contexts.length)];if(id!==last){f.switchTo(id);expected++;last=id;}
 assert.deepEqual(await f.read(),{shared:[id]},'step '+i);}
 assert.equal(f.calls(),expected);
});
test('legacy source with no identity APIs retains same-context coalescence and provider this binding',async()=>{
 const f=fixture(after);delete f.window.OCTienda;delete f.window.OCYjs.codigoCuaderno;f.window.OCYjs.doc.hash='legacy';
 assert.deepEqual(await f.read(),{shared:['legacy']});assert.deepEqual(await f.read(),{shared:['legacy']});assert.equal(f.calls(),1);
});
test('ordinary stable source agrees with prior implementation',async()=>{
 const a=fixture(before),b=fixture(after);for(let i=0;i<20;i++)assert.deepEqual(await a.read(),await b.read());assert.equal(a.calls(),b.calls());
});
