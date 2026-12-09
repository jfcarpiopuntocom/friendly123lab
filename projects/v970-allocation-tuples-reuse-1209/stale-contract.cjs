'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const target=path.join(process.argv[2]||'.','test/p0-belen-v964-incompatible-allocation.test.cjs');
const old=fs.readFileSync(target,'utf8');
assert.equal(crypto.createHash('sha1').update('blob '+Buffer.byteLength(old)+'\0').update(old).digest('hex'),'a70ca67722526719d161b8f6427aeae054e9fc41');
const a="  await stale.locator('#pp-ab-ok').click();await stale.waitForFunction(()=>!document.getElementById('pp-ab-ok')?.disabled);\n  assert.equal(calls.length,before);assert.match(await stale.locator('#pp-ab-msg').textContent(),/referencia anterior cambió/);";
const b="  await stale.locator('#pp-ab-ok').click();\n  await stale.waitForFunction(()=>document.getElementById('pp-ab-msg')?.textContent.includes('Otro abono cambió este cliente'));\n  assert.equal(await stale.locator('#pp-ab-ok').isDisabled(),true,'stale modal cannot retry');\n  assert.equal(calls.length,before,'stale attempt never POSTs');\n  const remaining=await stale.evaluate(async()=>({payment:await store.observe({clientId:'STALE',kind:'payment'}),allocation:await store.observe({clientId:'STALE',kind:'allocation'})}));\n  assert.deepEqual(remaining,{payment:{value:null,generation:1},allocation:{value:null,generation:1}},'no new durable intent');\n  await stale.evaluate(()=>{document.getElementById('pp-ab-ok').click();});\n  assert.equal(calls.length,before);";
assert.equal(old.split(a).length,2);
fs.writeFileSync(target,old.replace(a,()=>b));
