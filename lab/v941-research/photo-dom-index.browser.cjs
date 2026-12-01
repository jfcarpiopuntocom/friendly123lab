'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process'),{chromium,webkit}=require('playwright');
const path='docs/vista-perchas.js',before=cp.execFileSync('git',['show','9c2adbdefe89806a38dff5107b51a6debb17b73f:'+path],{encoding:'utf8'}),after=fs.readFileSync(path,'utf8');
function extract(s){const a=s.indexOf('  function pintarFotosPerchas('),b=s.indexOf('  /* FOTO',a);assert.ok(a>=0&&b>a);return s.slice(a,b);}
for(const [name,engine] of [['Chromium',chromium],['WebKit',webkit]])test('photo DOM index '+name+': native DOM parity on 300 histories and isolated benchmark',async()=>{
 const browser=await engine.launch({headless:true});
 try{
 const page=await browser.newPage();
 await page.route('**/*',route=>route.abort());
 const result=await page.evaluate(({before,after})=>{
  const make=(source,fixture)=>{
   const section=document.createElement('section'),grid=document.createElement('div');
   if(fixture.active)section.classList.add('activa');
   for(const [id,tag] of fixture.nodes){const el=document.createElement(tag);el.dataset.vpFotoVisual=id;grid.append(el);}
   const photos=new Map(fixture.photos);
   const run=new Function('$','document','getFoto','cargaEnCurso',source+';return pintarFotosPerchas;')(k=>k==='vista-perchas'?section:grid,document,id=>photos.get(String(id)),1);
   return {grid,run:()=>run(fixture.perchas.map(id=>({id})),fixture.generation)};
  };
  const ids=['a','b','c','0',0,'constructor','__proto__','toString','a|b','',null];
  let seed=941;const rnd=n=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)%n};
  const photo='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  for(let i=0;i<300;i++){
   const fixture={nodes:Array.from({length:rnd(50)},()=>[String(ids[rnd(ids.length)]),rnd(2)?'img':'div']),photos:ids.filter(()=>rnd(2)).map(x=>[String(x),photo]),perchas:Array.from({length:rnd(50)},()=>ids[rnd(ids.length)]),active:rnd(5)!==0,generation:rnd(5)?1:2};
   const a=make(before,fixture),b=make(after,fixture);a.run();b.run();
   if(a.grid.outerHTML!==b.grid.outerHTML)throw Error('native markup mismatch '+i);
  }
  const measurements=[];
  for(const n of [100,500,2000]){
   const values=Array.from({length:n},(_,i)=>'s'+i),fixture={nodes:values.map(x=>[x,'img']),photos:values.map(x=>[x,photo]),perchas:values,active:true,generation:1};
   const samples={before:[],after:[]};
   for(let i=0;i<5;i++)for(const [label,source] of i%2?[['after',after],['before',before]]:[['before',before],['after',after]]){
    const x=make(source,fixture),t=performance.now();x.run();samples[label].push(performance.now()-t);
    if(x.grid.children.length!==n||Array.from(x.grid.children).some(el=>el.getAttribute('src')!==photo))throw Error('photo not painted');
   }
   measurements.push({n,samples});
  }
  return {histories:300,measurements};
 },{before:extract(before),after:extract(after)});
 assert.equal(result.histories,300);console.log('PHOTO_DOM_NATIVE',JSON.stringify({engine:name,...result}));
 }finally{await browser.close();}
});
