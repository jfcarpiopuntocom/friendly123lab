'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),{createHash}=require('node:crypto');
const root=path.resolve(process.argv[2]||'product');
const file=path.join(root,'src/pago-intento-idb.mjs'),test='test/p0-belen-payment-intent-idb.test.cjs';
const original=fs.readFileSync(file,'utf8');
assert.equal(createHash('sha1').update('blob '+Buffer.byteLength(original)+'\0').update(original).digest('hex'),'a4d9a1a6836efd05aba640858a65bac3111552f1');
const git=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'});
assert.equal(git.status,0);assert.equal(git.stdout.trim(),'a02258c7a9779ebe000978f19ae72b33761d5d07');
const run=focused=>spawnSync(process.execPath,['--test','--test-reporter=tap',...(focused?['--test-name-pattern=review3']:[]),test],{cwd:root,encoding:'utf8',timeout:45000});
const baseline=run(false);
assert.equal(baseline.status,0,baseline.stdout+baseline.stderr);
assert.match(baseline.stdout,/^# pass 10$/m);assert.match(baseline.stdout,/^# fail 0$/m);assert.match(baseline.stdout,/^# skipped 0$/m);
console.log('BASELINE 10/10');
const exact=(s,a,b)=>{assert.equal(s.split(a).length,2,a);return s.replace(a,()=>b)};
const cases=[
 ['no-handoff','if(params.confirmedReceipt!==undefined){\n            const ak','if(false){\n            const ak','receipt handoff is atomic'],
 ['ignore-amount','if(a.monto!==p.monto||a.motivo!==p.motivo||','if(a.motivo!==p.motivo||','mismatched adoption'],
 ['ignore-reason','if(a.monto!==p.monto||a.motivo!==p.motivo||','if(a.monto!==p.monto||','mismatched adoption'],
 ['overwrite-receipt','(a.abonoId&&a.abonoId!==params.confirmedReceipt)','false','mismatched adoption'],
 ['wrong-payment','if(!a||a.paymentOpId!==p.opId){retire();return;}','if(!a){retire();return;}','mismatched adoption'],
 ['cancel-paid','if(req.result.value.abonoId||pr.result){','if(pr.result){','receipt handoff is atomic'],
 ['cancel-in-flight','if(req.result.value.abonoId||pr.result){','if(req.result.value.abonoId){','mismatched adoption']
];
const results=[];
try{
 for(const [name,a,b,expected] of cases){
  fs.writeFileSync(file,exact(original,a,b));
  const syntax=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});
  assert.equal(syntax.status,0,syntax.stderr);
  const out=run(true);
  assert.equal(out.error,undefined,name+' runner error');
  assert.equal(out.status,1,name+' survived or runner failed: '+out.stdout+out.stderr);
  assert.match(out.stdout,new RegExp('^not ok \\d+ - review3 '+expected,'m'),name+' expected contract not detected: '+out.stdout);
  assert.match(out.stdout,/^# fail [12]$/m);
  assert.match(out.stdout,/ERR_ASSERTION/);
  results.push({mutant:name,detected:true,witness:out.stdout.split('\n').filter(l=>/^not ok /.test(l))});
  console.log(JSON.stringify(results.at(-1)));
 }
}finally{fs.writeFileSync(file,original);}
assert.equal(results.length,7);
const restored=run(false);assert.equal(restored.status,0,restored.stdout+restored.stderr);
assert.match(restored.stdout,/^# pass 10$/m);
console.log('MUTATION 7/7; RESTORED 10/10');
