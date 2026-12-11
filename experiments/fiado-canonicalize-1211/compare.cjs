'use strict';
// NODE_PATH must contain canonicalize 2.1.0. No production data is used.
const assert=require('node:assert/strict');
const canonicalize=require('canonicalize');
const current=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const a={opId:'synthetic',amount:100,rows:[{z:2,a:1},{id:'x'}]};
const b={rows:[{a:1,z:2},{id:'x'}],amount:100,opId:'synthetic'};
assert.equal(canonicalize(a),canonicalize(b));
assert.equal(current(a),current(b));
assert.notEqual(canonicalize(a),canonicalize({...a,rows:[...a.rows].reverse()}));
const numericKeys={'2':'b','10':'a'};
assert.notEqual(current(numericKeys),canonicalize(numericKeys));
console.log(JSON.stringify({objects:'equivalent',arrayOrder:'preserved',numericKeys:{existing:current(numericKeys),injerto:canonicalize(numericKeys)}}));
