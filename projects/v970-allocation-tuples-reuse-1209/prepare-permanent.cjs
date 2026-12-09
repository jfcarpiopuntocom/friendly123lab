'use strict';
// Prepare a permanent I009 regression for the existing mandatory commerce suite.
// Only write inside the synthetic, pinned product checkout. Never change refs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto'),{spawnSync}=require('node:child_process');
const root=path.resolve(process.env.PRODUCT_DIR);
const baseFile=path.join(root,'test/p0-commerce-integrity.test.cjs');
const original=fs.readFileSync(baseFile,'utf8');
const sha=s=>createHash('sha1').update('blob '+Buffer.byteLength(s)+'\0').update(s).digest('hex');
assert.equal(sha(original),'8754b3ee6652e4c6d77370eb9396bce5a6fa3d25');
const head=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'});
assert.equal(head.status,0);assert.equal(head.stdout.trim(),'a02258c7a9779ebe000978f19ae72b33761d5d07');
const source=fs.readFileSync(path.join(__dirname,'differential.test.cjs'),'utf8');
const start=source.indexOf("const ps=");
const stop=source.indexOf("function mutate(");
assert.ok(start>0&&stop>start);
let block=source.slice(start,stop);
const old="test('nested Map oracle catches historical pair collision and wrong undo target',()=>{\n assert.throws(()=>assert.deepEqual(project(B,witness),oracle(witness)),{code:'ERR_ASSERTION'});\n assert.deepEqual(project(C,witness),oracle(witness));\n});";
const replacement="test('I009 exact historical pair collision and undo target',()=>{\n assert.deepEqual(project(C,witness),oracle(witness));\n});";
assert.equal(block.split(old).length,2);
block=block.replace(old,()=>replacement);
assert.equal(block.split("test('1000 seeded adversarial histories:").length,2);
block=block.replace("test('1000 seeded adversarial histories:","test('I009 1000 seeded adversarial histories:");
assert.ok(!/project\(B,|mutate\(/.test(block));
const newFile=original+"\n// I009: independent nested Map oracle; production source only, no patching or external fixtures.\n{\nconst C=new Function('window',read('docs/cartera.js')+';return window.AMG.Cartera;')({});\n"+block+"\n}\n";
fs.writeFileSync(baseFile,newFile);
const selector=require(path.join(root,'scripts/p0-hotfix-tests.cjs'));
const file='test/p0-commerce-integrity.test.cjs';
assert.ok(selector.MANDATORY.includes(file));
for(const changed of [[],['README.md'],['docs/sw.js'],['docs/cartera.js'],['docs/mock-backend.js']]){
 assert.ok(selector.selectP0Tests(changed,root).includes(file),changed.join(','));
}
console.log('MANDATORY 5/5; original test unchanged prefix; 2 added GREEN-only properties; blob '+sha(newFile));
