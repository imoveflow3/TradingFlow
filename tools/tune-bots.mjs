// Tunes each bot on old prices, then scores the winners on years it never saw.
// node tools/tune-data.mjs && node tools/tune-bots.mjs trend,retest 1D
import{readFileSync}from'node:fs';
const{BOTS,signals,atrA,run,rollup,defaults}=await import(new URL('../bots.js',import.meta.url));
const all=JSON.parse(readFileSync(process.env.DATA || '/tmp/tf-history.json')),[,,ids,tf]=process.argv;
const K=Object.keys(all),FX=K.filter(k=>k.length===6&&!/^(XAU|BTC|SPX|NAS)/.test(k)),NF=K.filter(k=>!FX.includes(k)),GR={all:K,fx:FX,nonfx:NF};
const cost=k=>k==='BTCUSD'?.1:k==='XAUUSD'?.02:.01;
const D={};for(const k of K)D[k]=tf==='1D'?all[k]['1d']:tf==='4H'?rollup(all[k]['60m'],14400):all[k]['60m'];
// Tuning only ever sees trades before CUT
const CUT=tf==='1D'?Date.UTC(2019,0,1)/1e3:Date.UTC(2026,0,15)/1e3,P=tf==='1D'?365.25*86400:30*86400;
const PV={trend:[{fast:9,slow:21},{fast:20,slow:50},{fast:50,slow:200}],retest:[{swing:3,wait:20},{swing:5,wait:20},{swing:10,wait:30}],breakout:[{look:20},{look:55},{look:100}],bounce:[{len:14,edge:30},{len:2,edge:10},{len:4,edge:20}],bands:[{len:20,w:2},{len:20,w:2.5},{len:10,w:1.5}],momentum:[{fast:12,slow:26,smooth:9},{fast:24,slow:52,smooth:18},{fast:5,slow:35,smooth:5}],score:[{edge:.5},{edge:.7},{edge:.9}]};
const EX=[];for(const stop of[1.5,2.5,4])for(const x of[{target:1},{target:2},{target:4},{target:0,trail:true},{target:0,hold:10}])EX.push({stop,trail:false,hold:0,...x});
const sc=(tr,a,b)=>{const y={};let n=0,s=0,w=0;for(const t of tr){if(t.t<a||t.t>=b)continue;const q=Math.floor(t.t/P);y[q]=(y[q]||0)+t.r;n++;s+=t.r;w+=t.r>0}const v=Object.values(y),m=v.length?v.reduce((p,c)=>p+c,0)/v.length:0,sd=Math.sqrt(v.reduce((p,c)=>p+(c-m)**2,0)/Math.max(1,v.length-1));return{n,avg:n?s/n:0,win:n?w/n:0,t:sd?m/sd*Math.sqrt(v.length):0,up:v.filter(x=>x>0).length+'/'+v.length}};
const f=s=>`n${s.n} win${(s.win*100).toFixed(0)}% avg${s.avg.toFixed(3)}R t${s.t.toFixed(1)} good${s.up}`;const A={};for(const k of K)A[k]=atrA(D[k]);
for(const id of ids.split(',')){const b=BOTS.find(x=>x.id===id),res=[];
 for(const p of PV[id]){const base=Object.fromEntries(K.map(k=>[k,signals(D[k],b,{p,trend:false,side:'both'})])),tren=Object.fromEntries(K.map(k=>[k,signals(D[k],{sig:()=>base[k]},{p,trend:true,side:'both'})]));
  for(const trend of[false,true])for(const side of['both','buy'])for(const e of EX){const cfg={p,trend,side,...e},T={};for(const k of K){let s=(trend?tren:base)[k];if(side==='buy')s=s.map(v=>v>0?1:0);T[k]=run(D[k],b,cfg,{cost:cost(k),sig:s,atr:A[k]}).trades}
   for(const[g,ks]of Object.entries(GR)){const tr=ks.flatMap(k=>T[k]);res.push({cfg,g,tr:sc(tr,0,CUT),te:sc(tr,CUT,9e9)})}}}
 const df=defaults(b),o=K.flatMap(k=>run(D[k],b,df,{cost:cost(k),atr:A[k]}).trades);
 const ok=res.filter(r=>r.tr.n>=(tf==='1D'?120:60)).sort((a,b)=>b.tr.t-a.tr.t),top=ok.slice(0,20),med=top.map(r=>r.te.avg).sort((a,b)=>a-b)[10];
 console.log(`\n== ${id} ${tf}\n  now    OLD ${f(sc(o,0,CUT))} | NEW ${f(sc(o,CUT,9e9))}`);for(const r of ok.slice(0,3))console.log(`  ${r.g} ${JSON.stringify(r.cfg)}\n         OLD ${f(r.tr)} | NEW ${f(r.te)}`);
 console.log(`  top20 on unseen: median ${med.toFixed(3)}R, ${top.filter(r=>r.te.avg>0).length}/20 positive; all ${ok.length} variants: ${Math.round(ok.filter(r=>r.te.avg>0).length/ok.length*100)}% positive`);}
