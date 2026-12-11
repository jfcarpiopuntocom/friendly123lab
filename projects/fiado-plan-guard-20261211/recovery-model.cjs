async function run(){
 const eq=(a,b,label)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(label+': '+JSON.stringify(a)+' != '+JSON.stringify(b));};
 const intent={opId:'synthetic-credit-1',clientId:'synthetic-client',business:'synthetic-A',cents:10000,plan:{numCuotas:3,frecuencia:'mensual',primerVencimiento:'2027-01-31'}};
 const initial=()=>({pending:JSON.parse(JSON.stringify(intent)),charges:{},plans:{},posts:0});
 const identity=(s,x)=>{if(x.business!==intent.business||x.clientId!==intent.clientId)throw Error('identity changed');};
 const charge=(s,x)=>{identity(s,x);s.posts++;const old=s.charges[x.opId];if(old&&old!==x.cents)throw Error('credit mismatch');s.charges[x.opId]=x.cents;};
 const plan=(s,x)=>{identity(s,x);if(s.charges[x.opId]!==x.cents)throw Error('no durable credit');const key=x.opId+':plan';const sig=JSON.stringify(x.plan);if(s.plans[key]&&s.plans[key]!==sig)throw Error('plan mismatch');s.plans[key]=sig;};
 const remove=(s,x)=>{if(s.pending?.opId===x.opId)s.pending=null;};
 function legacy(s,cut){const x=s.pending;if(!x)return;charge(s,x);remove(s,x);if(cut)return;plan(s,x);}
 function advance(s,x,step){identity(s,x);if(step===0){if(!s.charges[x.opId])charge(s,x);}else if(step===1){plan(s,x);}else{if(!s.plans[x.opId+':plan'])throw Error('plan not confirmed');remove(s,x);}}
 function reopen(s){return JSON.parse(JSON.stringify(s));}
 function recover(s){const x=s.pending;if(!x)return;for(let i=0;i<3;i++)advance(s,x,i);}
 const final=s=>[Object.keys(s.charges).length,Object.keys(s.plans).length,s.pending===null,Object.values(s.charges).reduce((a,b)=>a+b,0),s.posts];
 let cases=0;
 let base=initial();legacy(base,true);legacy(base,false);eq(final(base),[1,0,true,10000,1],'legacy loss'); 
 for(let cut=0;cut<=3;cut++){let s=initial();for(let i=0;i<cut;i++)advance(s,s.pending,i);s=reopen(s);recover(s);s=reopen(s);recover(s);eq(final(s),[1,1,true,10000,1],'cut '+cut);cases++;}
 function interleave(a,b,seq=[]){if(a===3&&b===3)return [seq];return [...(a<3?interleave(a+1,b,[...seq,['A',a]]):[]),...(b<3?interleave(a,b+1,[...seq,['B',b]]):[])];}
 for(const seq of interleave(0,0)){const s=initial();const tabs={A:JSON.parse(JSON.stringify(s.pending)),B:JSON.parse(JSON.stringify(s.pending))};for(const [tab,step] of seq)advance(s,tabs[tab],step);eq(final(s),[1,1,true,10000,1],'interleave');cases++;}
 for(const bad of [{...intent,business:'synthetic-B'},{...intent,clientId:'other'}]){const s=initial();let threw=false;try{advance(s,bad,0);}catch(e){threw=true;}eq(threw,true,'identity rejected');eq(final(s),[0,0,false,0,0],'no side effects');cases++;}
 const s=initial();advance(s,intent,0);advance(s,intent,1);let threw=false;try{advance(s,{...intent,plan:{...intent.plan,numCuotas:4}},1);}catch(e){threw=true;}eq(threw,true,'changed plan rejected');eq(Object.keys(s.plans).length,1,'one plan');cases++;
 return {legacy:final(base),candidatePassed:cases,interleavings:20,limits:'Atomic in-memory model; no IndexedDB or remote readback; charge lookup and plan append atomicity are assumptions requiring actual adapter verification.'};
}
if(typeof module!=='undefined')module.exports=run;
if(typeof require!=='undefined'&&require.main===module)run().then(console.log,e=>{console.error(e);process.exitCode=1;});
