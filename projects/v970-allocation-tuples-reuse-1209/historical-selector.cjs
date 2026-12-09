'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const root=path.resolve(process.argv[2]||'product'),selector=path.join(root,'scripts/p0-hotfix-tests.cjs'),guard=path.join(root,'test/p0-business-guards-selection.test.cjs');
const source=fs.readFileSync(selector,'utf8'),test=fs.readFileSync(guard,'utf8');
const blob=s=>crypto.createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex');
assert.equal(blob(source),'41fe5169b3c2a9e946bf24dbfc1f4767bedc6ea6');
assert.equal(blob(test),'c37160689f07bce4f377d7bb294994730698a8d5');
const required=['test/p0-belen-v964-incompatible-allocation.test.cjs','test/risk75-cartera-batch.test.cjs'];
const changes=[[],['README.md'],['docs/cartera.js'],['docs/plan-pagos-ui.js'],['docs/mock-backend.js'],['docs/sw.js']];
const load=()=>{delete require.cache[require.resolve(selector)];return require(selector);};
const added=required.map(f=>"  '"+f+"',\n").join('');
const anchor="  'test/p0-commerce-integrity.test.cjs',";
const guardAnchor=" 'test/p0-v970-credit-custody.test.cjs',";
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2);return s.replace(a,()=>b);};
const newSelector=replace(source,anchor,added+anchor),newGuard=replace(test,guardAnchor,added+guardAnchor);
function execute(){const r=spawnSync(process.execPath,['--test','--test-reporter=tap',path.relative(root,guard)],{cwd:root,encoding:'utf8',timeout:20000});assert.equal(r.error,undefined);return r;}
try{
 const old=load();let absent=0;
 for(const change of changes)for(const f of required){assert.ok(!old.selectP0Tests(change,root).includes(f),f+' unexpectedly selected '+change);absent++;}
 console.log('RED selector omissions: '+absent);
 fs.writeFileSync(guard,newGuard);
 const red=execute();assert.equal(red.status,1,red.stdout+red.stderr);assert.match(red.stdout,/must stay mandatory/);
 fs.writeFileSync(selector,newSelector);
 const selected=load();
 for(const change of changes){const baseline=old.selectP0Tests(change,root);assert.deepEqual(selected.selectP0Tests(change,root),[...new Set([...baseline,...required])].sort());}
 const green=execute();assert.equal(green.status,0,green.stdout+green.stderr);assert.match(green.stdout,/^# pass 3$/m);assert.match(green.stdout,/^# skipped 0$/m);
 console.log('GREEN selector 6/6; guard 3/3');
 for(const f of required){const mutant=replace(newSelector,"  '"+f+"',\n",'');fs.writeFileSync(selector,mutant);const red=execute();assert.equal(red.status,1,red.stdout+red.stderr);assert.ok(red.stdout.includes(f+' must stay mandatory'),red.stdout);console.log('MUTANT DETECTED '+f);}
}finally{fs.writeFileSync(selector,source);fs.writeFileSync(guard,test);}
console.log('RESTORED; 2/2 registration mutants detected');

if(process.env.APPLY_VERIFIED_SELECTOR==='1'){fs.writeFileSync(selector,newSelector);fs.writeFileSync(guard,newGuard);console.log('APPLIED exact verified selector and guard');}
