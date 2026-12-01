'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const path='docs/vista-perchas.js',before=cp.execFileSync('git',['show','9c2adbdefe89806a38dff5107b51a6debb17b73f:'+path],{encoding:'utf8'}),after=fs.readFileSync(path,'utf8');
function make(src){
 const a=src.indexOf('  async function historialFotosCheckpointsExacto()'),b=src.indexOf('  function photoVaultDiagnosticoHabilitado()',a);assert.ok(a>=0&&b>a);
 let namespace='tenant',book='A',hashCalls=0,wait=null,throwIdentity=false;const storage=new Map();
 const key=(ns,id)=>'f123_caja_snapshots::'+encodeURIComponent(JSON.stringify([ns,id]));
 const window={OCTienda:{cuadernoId:()=>{if(throwIdentity)throw Error('identity unavailable');return book;}},OCSecure:{hashTexto:async raw=>{hashCalls++;if(wait){const pending=wait;wait=null;await pending;}return raw;}}};
 const localStorage={getItem:k=>k==='f123_tienda_activa'?namespace:storage.get(k)||null};
 const api=new Function('window','localStorage','let _historialFotosCheckpointsPromise=null;\n'+src.slice(a,b)+';return {read:historialFotosCheckpointsExacto,invalidate:()=>{_historialFotosCheckpointsPromise=null}};')(window,localStorage);
 function seed(ns,id,hash){const contenido=JSON.stringify({datos:{instanceId:id,_recuperacion:{confirmado:true,completo:true,namespace:ns,notebookId:id},ubicaciones:[{id:'shared',fotoHash:hash}]}});storage.set(key(ns,id),JSON.stringify([{contenido,checksum:contenido}]));}
 return {...api,seed,switch:(ns,id)=>{namespace=ns;book=id;},failIdentity:v=>throwIdentity=v,calls:()=>hashCalls,hold:()=>{let release;wait=new Promise(r=>release=r);return release;}};
}
const plain=x=>JSON.parse(JSON.stringify(x));
test('photo checkpoint cache must not return old notebook evidence after a switch',async()=>{
 const f=make(after);f.seed('tenant','A','photo-A');f.seed('tenant','B','photo-B');
 assert.deepEqual(plain(await f.read()),{shared:['photo-A']});
 f.switch('tenant','B');
 assert.deepEqual(plain(await f.read()),{shared:['photo-B']},'cache scope must follow notebook');
});
test('same notebook name in another namespace does not share evidence',async()=>{
 const f=make(after);f.seed('tenant','A','a');f.seed('other','A','b');
 assert.deepEqual(plain(await f.read()),{shared:['a']});f.switch('other','A');
 assert.deepEqual(plain(await f.read()),{shared:['b']});
});
test('late checkpoint response cannot return evidence after a context change',async()=>{
 const f=make(after);f.seed('tenant','A','a');f.seed('tenant','B','b');
 const release=f.hold(),pending=f.read();f.switch('tenant','B');
 const current=await f.read();release();
 assert.deepEqual(plain(current),{shared:['b']});assert.deepEqual(plain(await pending),{});
});
test('late response is discarded even before a new context read, and after invalidation',async()=>{
 const f=make(after);f.seed('tenant','A','a');
 let release=f.hold(),pending=f.read();f.switch('tenant','B');release();assert.deepEqual(plain(await pending),{});
 f.switch('tenant','A');f.invalidate();release=f.hold();pending=f.read();f.invalidate();release();assert.deepEqual(plain(await pending),{});
});
test('observed ABA switch cannot reuse obsolete in-flight entry',async()=>{
 const f=make(after);f.seed('tenant','A','old');f.seed('tenant','B','b');
 const release=f.hold(),pending=f.read();f.switch('tenant','B');await f.read();f.switch('tenant','A');f.seed('tenant','A','new');
 assert.deepEqual(plain(await f.read()),{shared:['new']});release();assert.deepEqual(plain(await pending),{});
});
test('same context coalesces concurrent reads; missing identity fails closed and clears entry',async()=>{
 const f=make(after);f.seed('tenant','A','a');const release=f.hold(),p=f.read(),q=f.read();assert.equal(f.calls(),1);release();
 assert.deepEqual(plain(await p),{shared:['a']});assert.deepEqual(plain(await q),{shared:['a']});assert.equal(f.calls(),1);
 f.failIdentity(true);assert.deepEqual(plain(await f.read()),{});f.failIdentity(false);f.seed('tenant','A','fresh');
 assert.deepEqual(plain(await f.read()),{shared:['fresh']});
});
test('500 generated context transitions preserve exact evidence including delimiter aliases',async()=>{
 const f=make(after);let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 const scopes=[['tenant','A'],['tenant','B'],['tenant|x','A'],['tenant','x|A'],['','A'],['tenant','constructor'],['tenant','__proto__']];
 scopes.forEach(([ns,id],i)=>f.seed(ns,id,'h'+i));
 let last=-1,expectedCalls=0;
 for(let i=0;i<500;i++){const k=rnd(scopes.length);f.switch(...scopes[k]);if(k!==last)expectedCalls++;last=k;assert.deepEqual(plain(await f.read()),{shared:['h'+k]},'step '+i);}
 assert.equal(f.calls(),expectedCalls);
});
test('ordinary same-context behavior preserves old output and number of checksum operations',async()=>{
 const a=make(before),b=make(after);for(const f of [a,b])f.seed('tenant','A','same');
 for(let i=0;i<10;i++)assert.deepEqual(plain(await a.read()),plain(await b.read()));
 assert.equal(a.calls(),b.calls());
});
