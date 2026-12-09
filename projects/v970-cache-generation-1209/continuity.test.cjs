'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process'),{test}=require('node:test');
const root=path.resolve(process.argv[2]||'product');
const {validateIdentity,hasRuntimeChange}=require(path.join(root,'scripts/release-control.cjs'));
const master='59f470d52e2dbb80cb11c9d7b2396ab6851a1d19',prior='ccdcdd4ff011dbd23faf10eda57d2897df73d383',head='a02258c7a9779ebe000978f19ae72b33761d5d07';
const git=(...a)=>execFileSync('git',a,{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024}).trim();
const v=sha=>JSON.parse(git('show',sha+':docs/version.json'));
const sw=sha=>git('show',sha+':docs/sw.js');
const diff=(a,b)=>git('diff','--name-only',a,b,'--','docs/').split('\n').filter(Boolean);
const d=f=>fs.readFileSync(path.join(root,'docs',f),'utf8');
assert.equal(git('rev-parse','HEAD'),head);
test('RED witness: master-only gate passes while previous installed candidate has changed payment assets and unchanged identity',()=>{
 const paths=diff(prior,head);
 assert.ok(paths.includes('docs/plan-pagos-ui.min.js'));
 assert.ok(paths.includes('docs/pago-intento-idb.mjs'));
 assert.equal(v(prior).shell,v(head).shell);
 assert.equal(v(prior).cacheGeneration,v(head).cacheGeneration);
 assert.equal(sw(prior),sw(head));
 assert.deepEqual(validateIdentity(v(head),sw(head),v(master),hasRuntimeChange(diff(master,head))),[]);
 assert.match(validateIdentity(v(head),sw(head),v(prior),hasRuntimeChange(paths)).join('\n'),/changed runtime requires a new increasing shell/);
});
test('GREEN: same validation against the immediately previous candidate accepts exact sealed bytes',()=>{
 execFileSync(process.execPath,[path.join(__dirname,'seal.cjs'),root],{stdio:'inherit'});
 const current=JSON.parse(d('version.json')),worker=d('sw.js');
 assert.deepEqual(validateIdentity(current,worker,v(prior),true),[]);
 assert.deepEqual(validateIdentity(current,worker,v(head),true),[]);
 assert.deepEqual(validateIdentity(current,worker,v(master),true),[]);
 const sha=require('node:crypto').createHash;
 const expected={'dashboard.html':'594751bd3b50f0895efba87cc8a6412f9f8ac03f45db1efb9ed4ce2c609dff6d'};
 for(const [f,h] of Object.entries(expected))assert.equal(sha('sha256').update(d(f)).digest('hex'),h);
 for(const f of ['plan-pagos-ui.min.js','pago-intento-idb.mjs'])assert.equal(d(f).trim(),git('show',head+':docs/'+f));
});
test('property: docs-only audit changes and identical candidate do not require a new shell; actual runtime changes cannot reuse it',()=>{
 const x=v(head),worker=sw(head);
 const audit=['README.md','docs/a.md','docs/engineering/architecture-2-port-score.json','docs/engineering/architecture-2-quality-score.json'];
 const runtime=['docs/plan-pagos-ui.min.js','docs/pago-intento-idb.mjs','docs/dashboard.html','docs/sw.js','docs/version-manifest.json'];
 for(let mask=0;mask<1<<audit.length;mask++){
  const paths=audit.filter((_,i)=>mask&(1<<i));
  assert.equal(hasRuntimeChange(paths),false);assert.deepEqual(validateIdentity(x,worker,x,hasRuntimeChange(paths)),[]);
  for(const f of runtime){const changed=[...paths,f];assert.equal(hasRuntimeChange(changed),true);assert.match(validateIdentity(x,worker,x,hasRuntimeChange(changed)).join('\n'),/new increasing shell/);}
 }
});
