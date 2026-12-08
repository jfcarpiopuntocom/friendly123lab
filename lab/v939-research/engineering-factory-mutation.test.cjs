'use strict';
// Lab only: targeted mutation check against the existing production-code property suite.
// Run: node --test lab/v939-research/engineering-factory-mutation.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const source=fs.readFileSync(path.join(__dirname,'../../docs/invariantes.js'),'utf8');
const suite=path.join(__dirname,'invariantes.property.test.cjs');
const cases=[
  ['inherited product key','var prodPorId = Object.create(null);','var prodPorId = {};','all ordinary property names'],
  ['inherited sale key','var vistos = Object.create(null);','var vistos = {};','all ordinary property names'],
  ['wrong repair identity','pendientes.get(r.ventaId)','pendientes.get(undefined)','5000 seeded differential'],
  ['lost repair count','v.ubicacionId = r.ubicacionId; n++;','v.ubicacionId = r.ubicacionId;','5000 seeded differential'],
  ['historical money rewrite','v.ubicacionId = r.ubicacionId; n++;','v.ubicacionId = r.ubicacionId; v.precioUnit = 0; n++;','5000 seeded differential']
];
function run(file){
  const env={...process.env,F123_INVARIANTS_FILE:file};
  delete env.NODE_TEST_CONTEXT; // Do not inherit the parent node:test worker protocol.
  const r=spawnSync(process.execPath,['--test','--test-reporter=tap',suite],{
    env,encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024
  });
  assert.ifError(r.error);
  assert.equal(r.signal,null);
  return r;
}
test('factory: existing properties reject five targeted regressions',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'f123-lab-mut-'));
  try {
    const file=path.join(dir,'invariantes.js');
    fs.writeFileSync(file,source);
    const baseline=run(file);
    assert.equal(baseline.status,0,baseline.stdout+'\n'+baseline.stderr);
    assert.match(baseline.stdout,/^# tests 4\s*$/m);
    assert.match(baseline.stdout,/^# pass 4\s*$/m);
    for(const [name,needle,replacement,expected] of cases){
      assert.equal(source.split(needle).length,2,'stale mutation anchor: '+name);
      fs.writeFileSync(file,source.replace(needle,replacement));
      const r=run(file);
      assert.equal(r.status,1,name+' survived or runner failed: '+r.stdout+'\n'+r.stderr);
      const failures=r.stdout.split(/\r?\n/).filter(line=>/^not ok \d+ - /.test(line));
      assert.ok(failures.some(line=>line.includes(expected)),name+' did not fail expected property: '+r.stdout);
      assert.match(r.stdout,/code: 'ERR_ASSERTION'/,name+' did not produce assertion failure');
      assert.match(r.stdout,/^# tests 4\s*$/m,name+' suite incomplete');
      console.log('KILLED: '+name);
    }
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});
