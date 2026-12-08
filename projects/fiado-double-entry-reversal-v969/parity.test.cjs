'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {transform}=require('./transform.cjs');
const root=path.resolve(process.env.PRODUCT_DIR);
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),'59f470d52e2dbb80cb11c9d7b2396ab6851a1d19');
const src=fs.readFileSync(path.join(root,'docs/core/ledger.js'),'utf8');
const pl=fs.readFileSync(path.join(root,'docs/core/payout-ledger.js'),'utf8');
function load(code){const root={};new Function('globalThis',pl)(root);new Function('globalThis',code)(root);return root.OCLedger;}
const base=load(src),fixed=load(transform(src));
const sale={id:'s',precioUnit:50,cantidad:1,fiado:true,fecha:'2026-11-30'};
const p={id:'p',opId:'p-op',clienteId:'c',tipo:'abono',monto:20,fecha:'2026-11-30'};
const r={id:'r',opId:'r-op',clienteId:'c',tipo:'reverso_abono',abonoId:'p',monto:20,fecha:'2026-12-01'};
function run(book,rows){const input={ventas:[sale],cartera:rows},before=JSON.stringify(input);const out=book.buildLedger(input);assert.equal(JSON.stringify(input),before);for(const e of out.entries)assert.equal(e.lines.reduce((n,l)=>n+l.debitCents-l.creditCents,0),0);return out;}
function balances(out,cash,debt){assert.equal(out.balances.accounts['1000'].balanceCents,cash);assert.equal(out.balances.accounts['1100'].balanceCents,debt);}
test('RED exact v969 ignores reversal',()=>{const o=run(base,[p,r]);balances(o,2000,3000);assert.equal(o.errors.length,1);});
test('GREEN original and opposite entry preserve periods, aliases, replay and permutation',()=>{
 for(const rows of [[p,r],[r,p],[p,r,{...r,id:'r-copy'}],[p,{...p,id:'alias'},{...r,abonoId:'alias'}]]){const o=run(fixed,rows);balances(o,0,5000);assert.equal(o.errors.length,0);assert.equal(o.entries.length,3);assert.equal(o.entries.filter(e=>e.mes==='2026-11').length,2);assert.equal(o.entries.filter(e=>e.mes==='2026-12').length,1);}
});
test('GREEN invalid or conflicting reversals never post opposite entry',()=>{
 for(const rows of [[p,{...r,monto:10}],[p,{...r,monto:20.001}],[p,{...r,fecha:'2026-02-30'}],[p,{...r,fecha:'2026-11-29'}],[p,{...r,clienteId:'other'}],[p,{...r,abonoId:'missing'}],[p,r,{...r,opId:'other'}],[p,r,{...r,id:'r-copy',monto:10}],[p,r,{...p,id:'alias',monto:21}],[p,{...r,opId:p.opId}]]){
  for(const reverse of [false,true]){const o=run(fixed,reverse?rows.slice().reverse():rows);assert.ok(o.errors.length);assert.equal(o.entries.filter(e=>e.mes==='2026-12').length,0);}
 }
});
test('ordinary collections unchanged in absence of reversal',()=>assert.deepEqual(run(fixed,[p]),run(base,[p])));
