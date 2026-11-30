'use strict';
// LAB only. Native SQLite, one explicitly authorized immutable scope/cut per
// database. The caller supplies a separately trusted expected manifest digest.
// This is a staging journal, NOT a commercial ledger or transport ACK adapter.
const {DatabaseSync}=require("node:sqlite"),{createHash}=require("node:crypto"),{gunzipSync}=require("node:zlib");
const {validateManifest}=require("./l15-segment-codec.cjs");
const sha=b=>createHash("sha256").update(b).digest("hex");
function open(file,scope,manifest,expected){
 if(typeof scope!=="string"||!scope||!Buffer.isBuffer(manifest)||manifest.length>4*1024*1024)throw Error("scope/manifest limit");
 const m=validateManifest(manifest,expected);
 const db=new DatabaseSync(file);
 try{
  db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL;");
  db.exec("CREATE TABLE IF NOT EXISTS cut(id INTEGER PRIMARY KEY CHECK(id=1), scope TEXT NOT NULL, digest TEXT NOT NULL, cursor INTEGER NOT NULL, total INTEGER NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS segment(idx INTEGER PRIMARY KEY, start INTEGER NOT NULL, count INTEGER NOT NULL, raw BLOB NOT NULL) STRICT;");
  db.exec("BEGIN IMMEDIATE");
  try{
   db.prepare("INSERT OR IGNORE INTO cut VALUES(1,?,?,0,?)").run(scope,expected,m.entries.length);
   const current=db.prepare("SELECT * FROM cut WHERE id=1").get();
   if(current.scope!==scope||current.digest!==expected||current.total!==m.entries.length)throw Error("scope/cut mismatch");
   db.exec("COMMIT");
  }catch(e){db.exec("ROLLBACK");throw e;}
 }catch(e){db.close();throw e;}
 function state(){
  const c=db.prepare("SELECT cursor,total FROM cut WHERE id=1").get();
  return {cursor:c.cursor,total:c.total,complete:c.cursor===c.total};
 }
 function verified(index,wire){
  const e=m.entries[index];
  if(!Number.isSafeInteger(index)||index<0||!e||!Buffer.isBuffer(wire)||wire.length!==e.wire)throw Error("segment boundary");
  const raw=m.compressed?gunzipSync(wire,{maxOutputLength:e.raw}):wire;
  if(raw.length!==e.raw||sha(raw)!==e.hash)throw Error("segment digest");
  const records=JSON.parse(raw.toString("utf8"));
  if(!Array.isArray(records)||records.length!==e.count)throw Error("segment count");
  return {e,raw};
 }
 function apply(index,wire,hook=()=>{}){
  const {e,raw}=verified(index,wire);
  db.exec("BEGIN IMMEDIATE");
  let replay=false;
  try{
   const c=state();
   if(index>c.cursor)throw Error("cursor gap");
   if(index<c.cursor){
    const prior=db.prepare("SELECT raw,start,count FROM segment WHERE idx=?").get(index);
    if(!prior||prior.start!==e.start||prior.count!==e.count||!Buffer.from(prior.raw).equals(raw))throw Error("replay mismatch");
    replay=true;
   }else{
    db.prepare("INSERT INTO segment VALUES(?,?,?,?)").run(index,e.start,e.count,raw);
    hook("after-segment");
    db.prepare("UPDATE cut SET cursor=? WHERE id=1").run(index+1);
    hook("after-cursor");
   }
   hook("before-commit");
   db.exec("COMMIT");
  }catch(err){try{db.exec("ROLLBACK");}catch(_){}throw err;}
  hook("after-commit");
  // Acknowledges this index, not unseen segments. A lost response is replayable.
  return {ack:index,scope,digest:expected,replay,...state()};
 }
 function* readCommitted(){
  for(const row of db.prepare("SELECT idx,start,count,raw FROM segment ORDER BY idx").iterate()){
   const e=m.entries[row.idx],raw=Buffer.from(row.raw);
   if(!e||e.start!==row.start||e.count!==row.count||raw.length!==e.raw||sha(raw)!==e.hash)throw Error("stored segment corrupt");
   const records=JSON.parse(raw.toString("utf8"));
   if(!Array.isArray(records)||records.length!==e.count)throw Error("stored segment count");
   yield* records;
  }
 }
 return {apply,state,readCommitted,close:()=>db.close()};
}
module.exports={open};
