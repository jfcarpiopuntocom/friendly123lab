'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process'),vm=require('node:vm'),{createHash,webcrypto}=require('node:crypto');
const path='docs/core/hechos-chain-readonly.js',before=cp.execFileSync('git',['show','0841d258348609fbd4a934dfb4bb67ad4966bc19:'+path],{encoding:'utf8'}),after=fs.readFileSync(path,'utf8');
function load(src,crypto=webcrypto){const w={crypto,TextEncoder};w.window=w;vm.runInNewContext(src,w);return w.F123HechosChain.verificarCadenas;}
function weak(s){let h1=0x811c9dc5,h2=0x01000193;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);h1=(h1^c)>>>0;h1=(h1*0x01000193)>>>0;h2=(h2+c*(i+1))>>>0;}return 'w:'+h1.toString(16)+h2.toString(16);}
function make(author,num,prev,mode='strong',size=0){const h={id:author+'-'+num,instanceId:author,autor:'dueno',reloj:{[author]:num},ts:1763400000000+num,tipo:'cartera_abono',datos:{monto:num,marker:'é'.repeat(size)},hashPrevio:prev};const raw=JSON.stringify(h);h.hash=mode==='weak'?weak(raw):createHash('sha256').update(raw).digest('hex');return h;}
function corpus(n,mode='strong',size=0){const heads=new Map(),a=[];for(let i=0;i<n;i++){const id='author'+i%4,h=make(id,Math.floor(i/4)+1,heads.get(id)||'',mode==='mixed'&&i%3===0?'weak':'strong',size);heads.set(id,h.hash);a.push(h);}return a;}
const plain=x=>JSON.parse(JSON.stringify(x));
function tracker(){let active=0,peak=0,calls=0;return {crypto:{subtle:{digest(...args){calls++;active++;peak=Math.max(peak,active);return webcrypto.subtle.digest(...args).finally(()=>active--);}}},stats:()=>({active,peak,calls})};}
test('H6 bounded outstanding digests: every valid fact checked and at most 64 outstanding',async()=>{
 const rows=corpus(2048,'strong',256),t=tracker(),saved=structuredClone(rows);
 assert.deepEqual(plain(await load(after,t.crypto)(rows)),{ok:true,origenes:4,hechos:2048});
 assert.equal(t.stats().calls,rows.length);assert.equal(t.stats().active,0);
 assert.ok(t.stats().peak<=64,'hash concurrency must be bounded');
 assert.deepEqual(rows,saved);
});
test('H6 240 mixed histories preserve verdict and exact first rejection reason',async()=>{
 const old=load(before),fresh=load(after);let seed=941;
 const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 for(let i=0;i<240;i++){const rows=corpus(64+rnd(90),'mixed');if(i%3===0)rows.reverse();const j=rnd(rows.length);
 switch(i%6){case 0:break;case 1:rows[j].datos.monto++;break;case 2:rows.splice(j,1);break;case 3:rows.push(rows[j]);break;case 4:rows[j].hashPrevio='broken';break;case 5:rows[j].id='bad';break;}
 const saved=structuredClone(rows);assert.deepEqual(plain(await fresh(rows)),plain(await old(rows)),'history '+i);assert.deepEqual(rows,saved);}
});
test('H6 preserves first hash failure in input order across windows, not completion order',async()=>{
 const rows=corpus(160);rows[63].datos.monto=-1;rows[64].datos.monto=-2;
 for(const failAt of [1,65]){
 const mock=()=>({subtle:{digest(_alg,bytes){const id=JSON.parse(new TextDecoder().decode(bytes)).datos.monto;if(id===failAt)return Promise.reject(Error('synthetic digest failure'));return webcrypto.subtle.digest(_alg,bytes);}}});
 assert.deepEqual(plain(await load(after,mock())(rows)),plain(await load(before,mock())(rows)));
 }
 const bad=corpus(160);bad[5].datos.monto=-9;const t=tracker();
 assert.equal((await load(after,t.crypto)(bad)).razon,'hash alterado');assert.equal(t.stats().calls,64);
});
test('H6 missing crypto fails closed, legacy weak facts remain readable',async()=>{
 for(const rows of [corpus(130,'mixed'),Array.from({length:130},(_,i)=>make('w'+i,1,'','weak')),[]])assert.deepEqual(plain(await load(after,null)(rows)),plain(await load(before,null)(rows)));
});
