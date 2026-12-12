'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const [base,head]=process.argv.slice(2);
if(!base||!head)throw Error('Usage: node verify.cjs <checkout-631ff3b6> <checkout-a12e81c4>');
const paths=['docs/plan-pagos-ui.js','docs/plan-pagos-ui.min.js','test/p0-commerce-integrity.test.cjs'];
const hashes=[['c6b7d1062851fcf5fe7dc23fb3302651e29e8756','de02bc0a105d8c6b0d43fe847bd784c2be909f88','8754b3ee6652e4c6d77370eb9396bce5a6fa3d25'],['0591655d334670d07c59731f1654b1da5010d7f7','47196e9dc5188495c515aaca759968a8d13f27cc','4f5a0a148e2336c376680ca93e296e39b028fb50']];
function load(root,i){return paths.map((p,j)=>{const b=fs.readFileSync(path.join(root,p));assert.equal(crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),hashes[i][j]);return b.toString('utf8')})}
const normal='#pp-ab-metodos button{background:#FFFFFF !important;color:#19354B !important;-webkit-text-fill-color:#19354B !important;}';
const selected='#pp-ab-metodos button.pp-mp-on{background:#19354B !important;color:#FFFFFF !important;-webkit-text-fill-color:#FFFFFF !important;}';
const asyncBoundary="code.indexOf('\\n      async function finalizar()', a)";
function pass([s,m,t]){return [s,m].every(x=>/id="pp-monto"[^>]+step="any"/.test(x)&&x.includes(normal)&&x.includes(selected))&&t.includes(asyncBoundary)}
const red=load(base,0),green=load(head,1);
assert.equal(pass(red),false);assert.equal(pass(green),true);
for(const [i,v] of [[0,green[0].replace(/(id="pp-monto"[^>]+step=")any"/,'$1'+'0.01"')],[1,green[1].replace(selected,'')],[2,green[2].replace(asyncBoundary,"code.indexOf('\\n      function finalizar()', a)")]]){const m=green.slice();m[i]=v;assert.notEqual(v,green[i]);assert.equal(pass(m),false)}
const manifest=JSON.parse(fs.readFileSync(path.join(head,'docs/version-manifest.json'),'utf8'));
assert.equal(manifest.files['./plan-pagos-ui.min.js'],'sha256-'+crypto.createHash('sha256').update(green[1]).digest('hex'));
console.log('RED reproduced, GREEN passes, 3 mutants rejected, bundle manifest matches. Static contract only; native browser and physical acceptance are separate.');
