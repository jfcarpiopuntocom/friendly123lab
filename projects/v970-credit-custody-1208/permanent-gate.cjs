'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const root=path.resolve(process.env.PRODUCT_DIR||'.');
const target='scripts/p0-hotfix-tests.cjs',guard='test/p0-business-guards-selection.test.cjs';
const names=['test/p0-v970-credit-custody.test.cjs','test/p0-v970-credit-demo-app.test.cjs','test/p0-v970-credit-real-ledger.test.cjs'];
const mode=process.argv[2];
assert.ok(['red','green'].includes(mode),'red or green');
for(const n of names)assert.ok(fs.existsSync(path.join(root,n)),n);
function once(s,a,b){assert.equal(s.split(a).length,2,'anchor drift');return s.replace(a,()=>b);}
function verify(){
 const {MANDATORY,selectP0Tests}=require(path.join(root,target));
 const scenarios=[[],['README.md'],['docs/mock-backend.js'],['docs/plan-pagos-ui.js'],['docs/pago-intento-idb.mjs'],['docs/auth-ui.js'],['docs/hechos.js'],['docs/cartera.js'],['docs/sw.js'],['docs/version.json']];
 const absent=[];
 for(const n of names){if(!MANDATORY.includes(n))absent.push('mandatory:'+n);for(const changed of scenarios)if(!selectP0Tests(changed,root).includes(n))absent.push(JSON.stringify(changed)+':'+n);}
 assert.equal(new Set(MANDATORY).size,MANDATORY.length);
 return absent;
}
if(mode==='red'){
 const misses=verify();
 assert.ok(misses.length>=names.length,'baseline unexpectedly protects all credit contracts');
 for(const n of names)assert.ok(misses.includes('mandatory:'+n),n);
 console.log('RED: '+misses.length+' missing mandatory/selection assertions');
}else{
 const p=path.join(root,target),g=path.join(root,guard);
 const anchor="  'test/p0-belen-payment-intent-idb.test.cjs', // durable generation CAS";
 const additions=names.map(n=>"  '"+n+"',").join('\n');
 fs.writeFileSync(p,once(fs.readFileSync(p,'utf8'),anchor,anchor+'\n'+additions));
 const guardAnchor='const REQUIRED=[\n';
 fs.writeFileSync(g,once(fs.readFileSync(g,'utf8'),guardAnchor,guardAnchor+names.map(n=>" '"+n+"',").join('\n')+'\n'));
 assert.deepEqual(verify(),[]);
 execFileSync(process.execPath,['--test',guard],{cwd:root,stdio:'inherit'});
 // Mutation: removing each mandatory registration must break the permanent guard.
 const fixed=fs.readFileSync(p,'utf8');
 try{for(const n of names){
   fs.writeFileSync(p,once(fixed,"  '"+n+"',\n",''));
   let rejected=false;
   try{execFileSync(process.execPath,['--test',guard],{cwd:root,stdio:'pipe'});}catch(e){assert.equal(e.status,1);assert.ok(String(e.stdout).includes(n),'failure must name removed contract');rejected=true;}
   assert.ok(rejected,'surviving removal mutant: '+n);
   console.log('KILLED '+n);
 }}finally{fs.writeFileSync(p,fixed);}
 console.log('GREEN: 3 permanent registrations, 10 changed-area scenarios, 3 removal mutants killed');
}
