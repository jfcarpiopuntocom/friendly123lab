'use strict';
// Experimental evidence join: only validated, JSON-serializable receipt records.
// The entire returned evidence set is durable state; payouts/conflicts are views.
const ledger=require('../../docs/core/payout-ledger.js');
function canonical(v){
 if(v===null||typeof v==='boolean'||typeof v==='string')return JSON.stringify(v);
 if(typeof v==='number'&&Number.isFinite(v))return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 if(v&&typeof v==='object'&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null))
  return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
 throw new TypeError('Receipt must contain only finite JSON values');
}
function join(...sets){
 const records=new Map();
 for(const set of sets)for(const p of set){
  const invalid=ledger.validatePayoutRecord(p);
  if(invalid)throw new TypeError(invalid);
  const bytes=canonical(p);
  records.set(bytes,bytes);
 }
 return [...records.keys()].sort().map(bytes=>JSON.parse(bytes));
}
function project(evidence){
 return ledger.mergePaymentEvidence(join(evidence));
}
module.exports={join,project,canonical};
