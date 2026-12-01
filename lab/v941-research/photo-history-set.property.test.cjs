'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process'),vm=require('node:vm');
const path='docs/vista-perchas.js',before=cp.execFileSync('git',['show','ba17d77fc30b2bc88f2207ecb309c0cdc37429c0:'+path],{encoding:'utf8'}),after=fs.readFileSync(path,'utf8');
function load(src,hist,histCheckpoints,measure=false){
 const a=src.indexOf('historyHashes: async (id) => {'),b=src.indexOf('readPerId: async (id) => {',a);
 assert.ok(a>=0&&b>a);
 const block=src.slice(a,b).trim().replace(/,$/,'');
 const ctx=vm.createContext({hist,histCheckpoints});
 if(measure)vm.runInContext('globalThis.scans=0;const old=Array.prototype.indexOf;Array.prototype.indexOf=function(...a){scans+=this.length;return old.apply(this,a)};',ctx);
 const fn=vm.runInContext('({'+block+'}).historyHashes',ctx);
 return {fn,scans:()=>ctx.scans||0};
}
const plain=x=>JSON.parse(JSON.stringify(x));
test('photo history: no repeated linear membership scans',async()=>{
 const n=1000,values=Array.from({length:n},(_,i)=>'h'+i),p=load(after,{s:values},{s:[]},true);
 assert.deepEqual(plain(await p.fn('s')),values.slice().reverse());
 assert.equal(p.scans(),0,'history membership must not scan the growing array');
});
test('photo history: 4000 generated inputs preserve order, dedup and shelf scope',async()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 const pool=['a','b','c','constructor','__proto__','0',0,false,true,null,undefined,'',42,'  '];
 for(let i=0;i<4000;i++){
 const h=Array.from({length:rnd(80)},()=>pool[rnd(pool.length)]),c=Array.from({length:rnd(80)},()=>pool[rnd(pool.length)]);
 if(i%5===0&&h.length)delete h[0];if(i%7===0&&c.length)delete c[0];
 const hist={s:h,other:['never-other']},checks={s:c,other:['never-check']},saved=structuredClone([hist,checks]);
 const expected=[];
 for(const v of h.slice().reverse().concat(c)){const k=String(v||'');if(k&&!expected.includes(k))expected.push(k);}
 const a=await load(before,hist,checks).fn('s'),b=await load(after,hist,checks).fn('s');
 assert.deepEqual(plain(a),expected);assert.deepEqual(plain(b),expected,'history '+i);
 assert.deepEqual([hist,checks],saved);
 }
});
test('photo history: preserves first occurrence after reversing Yjs then adding checkpoints',async()=>{
 const h={s:['A','B','A','C'],other:['X']},c={s:['D','B','E','A'],other:['Y']};
 assert.deepEqual(plain(await load(after,h,c).fn('s')),['C','A','B','D','E']);
 assert.deepEqual(plain(await load(after,h,c).fn('missing')),[]);
});
test('photo history: complete recovery adapter passes identical ordered candidate list to use case',async()=>{
 const a=after.indexOf('  async function recuperarFotosPerchas(perchasVisibles, estaCarga) {'),b=after.indexOf('  async function cargar() {',a);
 assert.ok(a>0&&b>a);const traces=[];
 const ctx=vm.createContext({window:{OCTienda:{licenciaActual:()=> 'synthetic'},OCYjs:{get:()=>({})},OCFotos:{},F123Application:{recoverShelfPhoto:async(s,p)=>{traces.push([s.id,plain(await p.historyHashes(s.id))]);return{pointerChanged:false};}}},historialFotosExacto:async()=>({a:['old','new','old'],b:['b']}),historialFotosCheckpointsExacto:async()=>({a:['extra','new'],b:['b2']}),fotoCache:{},cargaEnCurso:1});
 vm.runInContext(after.slice(a,b)+'\nglobalThis.run=recuperarFotosPerchas;',ctx);
 await ctx.run([{id:'a'},{id:'b'}],1);assert.deepEqual(traces,[['a',['old','new','extra']],['b',['b','b2']]]);
});
