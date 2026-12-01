'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const path='docs/vista-perchas.js',before=cp.execFileSync('git',['show','9c2adbdefe89806a38dff5107b51a6debb17b73f:'+path],{encoding:'utf8'}),after=fs.readFileSync(path,'utf8');
function extract(s){const a=s.indexOf('  function pintarFotosPerchas('),b=s.indexOf('  /* FOTO',a);assert.ok(a>=0&&b>a);return s.slice(a,b);}
function probe(src,input){
 const writes=[],nodes=[],photos=new Map(input.photos);let reads=0;
 for(const [id,tagName] of input.nodes){const node={tagName,get dataset(){reads++;return {vpFotoVisual:id};},set src(v){writes.push(['src',id,v]);},replaceWith(img){writes.push(['replace',id,img.dataset.vpFotoVisual,img.src,img.alt,img.style.cssText]);}};nodes.push(node);}
 const grid={querySelectorAll:()=>nodes},section={classList:{contains:()=>input.active}};
 const api=new Function('$','document','getFoto','cargaEnCurso',extract(src)+';return pintarFotosPerchas;')(k=>k==='vista-perchas'?section:grid,{createElement:()=>({dataset:{},style:{}})},id=>photos.get(String(id)),1);
 api(input.perchas.map(id=>({id})),input.generation);return {writes,reads};
}
test('photo DOM index: one dataset read per node, not repeated linear search',()=>{
 const n=1000,ids=Array.from({length:n},(_,i)=>String(i)),input={nodes:ids.map(x=>[x,'IMG']),photos:ids.map(x=>[x,'data:'+x]),perchas:ids,active:true,generation:1};
 const r=probe(after,input);assert.equal(r.writes.length,n);assert.equal(r.reads,n,'photo DOM dataset reads must be linear');
});
test('photo DOM index: 3000 histories preserve writes, duplicate first match and stale render guards',()=>{
 let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
 const ids=['a','b','c','0',0,'constructor','__proto__','toString','a|b','',null];
 for(let i=0;i<3000;i++){
 const input={nodes:Array.from({length:rnd(50)},()=>[String(ids[rnd(ids.length)]),rnd(2)?'IMG':'DIV']),photos:ids.filter(()=>rnd(2)).map(x=>[String(x),'photo:'+String(x)]),perchas:Array.from({length:rnd(50)},()=>ids[rnd(ids.length)]),active:rnd(5)!==0,generation:rnd(5)?1:2};
 assert.deepEqual(probe(after,input).writes,probe(before,input).writes,'history '+i);
 }
});
test('photo DOM index: explicit first duplicate is selected and stale renders make no writes',()=>{
 const input={nodes:[['a','DIV'],['a','IMG'],['b','IMG']],photos:[['a','photo']],perchas:['a'],active:true,generation:1};
 const r=probe(after,input);assert.equal(r.writes[0][0],'replace');assert.equal(r.writes.length,1);
 assert.deepEqual(probe(after,{...input,generation:2}),{writes:[],reads:0});
});
module.exports={extract,probe};

test('photo DOM index: sparse prefix never scans unused nodes',()=>{
 const ids=Array.from({length:1000},(_,i)=>String(i));
 const input={nodes:ids.map(x=>[x,'IMG']),photos:[],perchas:ids,active:true,generation:1};
 assert.equal(probe(after,input).reads,0);
 assert.equal(probe(after,{...input,photos:[['0','photo']]}).reads,1);
 assert.equal(probe(after,{...input,photos:[['5','photo']]}).reads,6);
 assert.equal(probe(after,{...input,photos:[['5','photo'],['0','photo']],perchas:['5','0']}).reads,6);
});
