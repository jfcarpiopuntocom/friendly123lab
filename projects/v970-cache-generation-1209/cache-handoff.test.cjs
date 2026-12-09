'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(process.env.PRODUCT||'product');
const {chromium,webkit,devices}=require(path.join(root,'node_modules/playwright'));
const parent='ccdcdd4ff011dbd23faf10eda57d2897df73d383',head='a02258c7a9779ebe000978f19ae72b33761d5d07';
const git=(...args)=>execFileSync('git',args,{cwd:root});
assert.equal(git('rev-parse','HEAD').toString().trim(),head);
const get=(sha,file)=>git('show',sha+':docs/'+file);
const read=file=>fs.readFileSync(path.join(root,'docs',file));
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const files=['plan-pagos-ui.min.js','pago-intento-idb.mjs'];
const original=get(parent,'sw.js'),current=get(head,'sw.js');
assert.ok(original.equals(current),'actual previous and current SW bytes identical');
assert.ok(get(parent,'version.json').equals(get(head,'version.json')),'actual version bytes identical');
for(const f of files)assert.notEqual(hash(get(parent,f)),hash(get(head,f)),f+' changed');
const proposed=read('sw.js'),version=JSON.parse(read('version.json'));
assert.equal(version.shell,'f123-shell-v971');assert.equal(version.cacheGeneration,'golden509');
assert.notEqual(hash(proposed),hash(current));
const narrow=bytes=>bytes.toString().replace(/const SHELL = \[[\s\S]*?\n\];/,'const SHELL = ["./index.html","./plan-pagos-ui.min.js","./pago-intento-idb.mjs","./version-manifest.json"];');
const oldWorker=narrow(original),sameWorker=narrow(current),newWorker=narrow(proposed);
assert.equal(oldWorker,sameWorker);assert.notEqual(oldWorker,newWorker);
const page='<!doctype html><html><body>Synthetic SW fixture</body></html>';
const stages=[{worker:oldWorker,ver:JSON.parse(get(parent,'version.json')),assets:files.map(f=>get(parent,f))},{worker:sameWorker,ver:JSON.parse(get(head,'version.json')),assets:files.map(f=>get(head,f))},{worker:newWorker,ver:version,assets:files.map(read)}];
const expected=(i)=>stages[i].assets.map(hash);
assert.deepEqual(expected(1),expected(2),'seal cannot change reviewed finance bytes');
function manifest(s){return JSON.stringify({shell:s.ver.shell,version:s.ver.version,files:Object.fromEntries([['./index.html','sha256-'+hash(page)],...files.map((f,i)=>['./'+f,'sha256-'+hash(s.assets[i])])])});}
async function identity(p,ver){await p.waitForFunction(wanted=>new Promise(resolve=>{
 const c=navigator.serviceWorker.controller;
 if(!c||c.state!=='activated')return resolve(false);
 const ch=new MessageChannel(),timer=setTimeout(()=>{ch.port1.close();resolve(false)},1200);
 ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();resolve(c===navigator.serviceWorker.controller&&e.data?.shell===wanted.shell&&e.data?.cacheGeneration==='-'+wanted.cacheGeneration);};
 c.postMessage({tipo:'que-shell'},[ch.port2]);
}),ver,{timeout:30000});}
async function digests(p){return p.evaluate(async files=>Promise.all(files.map(async f=>{
 const r=await fetch('./'+f);if(!r.ok)throw Error(f+' HTTP '+r.status);
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
})),files);}
for(const [name,engine,opts] of [['Chromium',chromium,{}],['WebKit iPhone',webkit,devices['iPhone 13']]])test(name+' actual old/new financial bytes: reused generation RED; fresh generation GREEN',{timeout:90000},async()=>{
 let stage=0,browser;
 const server=http.createServer((req,res)=>{
  const f=new URL(req.url,'http://localhost').pathname.split('/').pop(),s=stages[stage];
  res.setHeader('Cache-Control','no-store');
  if(f==='sw.js'){res.setHeader('Content-Type','text/javascript');return res.end(s.worker);}
  if(f==='index.html'){res.setHeader('Content-Type','text/html');return res.end(page);}
  if(f==='version.json'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(s.ver));}
  if(f==='version-manifest.json'){res.setHeader('Content-Type','application/json');return res.end(manifest(s));}
  const i=files.indexOf(f);if(i>=0){res.setHeader('Content-Type','text/javascript');return res.end(s.assets[i]);}
  res.statusCode=404;res.end();
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port+'/app/index.html';
 try{
  browser=await engine.launch({headless:true});
  const ctx=await browser.newContext({...opts,serviceWorkers:'allow'});
  let p=await ctx.newPage();await p.goto(url);
  await p.evaluate(async()=>{await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});await navigator.serviceWorker.ready;});
  await p.close();p=await ctx.newPage();await p.goto(url);await identity(p,stages[0].ver);
  assert.deepEqual(await digests(p),expected(0));
  stage=1;
  await p.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();await reg.update();});
  await p.reload();await identity(p,stages[1].ver);
  const stale=await digests(p);assert.deepEqual(stale,expected(0));assert.notDeepEqual(stale,expected(1));
  console.log('RED '+name+' stale SHA256 '+stale.join(' ')+' instead of '+expected(1).join(' '));
  // Fresh navigation under identical installed worker is still stale.
  const another=await ctx.newPage();await another.goto(url);await identity(another,stages[1].ver);assert.deepEqual(await digests(another),expected(0));await another.close();
  stage=2;
  await p.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();await reg.update();});
  await identity(p,stages[2].ver);
  assert.deepEqual(await digests(p),expected(0),'existing document retains prior executable bytes');
  const next=await ctx.newPage();await next.goto(url);await identity(next,stages[2].ver);
  assert.deepEqual(await digests(next),expected(2),'fresh navigation executes corrected assets');
  console.log('GREEN ONLINE '+name+' corrected SHA256 '+expected(2).join(' '));
  // WebKit's setOffline emulation may prevent the page fetch from reaching its SW.
  // Retain a separate diagnostic, and make the origin physically unreachable
  // for both engines; a cached byte assertion must still pass with no server.
  await ctx.setOffline(true);
  let emulated;
  try{emulated=await digests(next);}catch(error){
   assert.equal(name,'WebKit iPhone','Chromium emulated offline must work');
   assert.match(String(error),/TypeError: Load failed/);
   console.log('UNKNOWN WebKit Playwright setOffline fetch: '+String(error));
   const stored=await next.evaluate(async files=>{
    const c=await caches.open('f123-shell-v971-golden509');
    return Promise.all(files.map(async f=>{const r=await c.match('./'+f);if(!r)throw Error('missing '+f);return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');}));
   },files);
   assert.deepEqual(stored,expected(2),'exact corrected bytes must remain durable in CacheStorage');
  }finally{await ctx.setOffline(false);}
  if(emulated)assert.deepEqual(emulated,expected(2),'emulated offline never returns obsolete bytes');
  const stop=new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
  server.closeAllConnections();await stop;
  await assert.rejects(fetch(url,{cache:'no-store'}),'origin genuinely unreachable without browser SW');
  assert.deepEqual(await digests(next),expected(2),'correct cached bytes with origin unreachable');
  console.log('GREEN ORIGIN UNREACHABLE '+name+' corrected SHA256 '+expected(2).join(' '));
  await ctx.close();
 }finally{if(browser)await browser.close();if(server.listening)await new Promise(r=>server.close(r));}
});
