// Downloads long price history for tune-bots.mjs.   node tools/tune-data.mjs [out.json]
import{writeFileSync}from'node:fs';
const S={EURUSD:'EURUSD=X',GBPUSD:'GBPUSD=X',USDJPY:'USDJPY=X',USDCHF:'USDCHF=X',AUDUSD:'AUDUSD=X',USDCAD:'USDCAD=X',NZDUSD:'NZDUSD=X',EURGBP:'EURGBP=X',EURJPY:'EURJPY=X',GBPJPY:'GBPJPY=X',XAUUSD:'GC=F',BTCUSD:'BTC-USD',SPX500:'ES=F',NAS100:'NQ=F'},out={};
for(const[k,y]of Object.entries(S))for(const[iv,q]of[['1d','period1=946684800&period2='+(Date.now()/1000|0)],['60m','range=730d']]){
const r=await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(y)}?interval=${iv}&${q}`,{headers:{'User-Agent':'Mozilla/5.0'}});if(!r.ok){console.log(k,iv,r.status);continue}
const j=(await r.json()).chart.result[0],Q=j.indicators.quote[0],d={t:[],o:[],h:[],l:[],c:[]};let bad=0;
j.timestamp.forEach((t,i)=>{const[o,h,l,c]=[Q.open[i],Q.high[i],Q.low[i],Q.close[i]];if([o,h,l,c].some(v=>v==null||v<=0)){return}const p=d.c.at(-1);if(h<Math.max(o,c)*.999||l>Math.min(o,c)*1.001||(iv==='1d'&&k!=='BTCUSD'&&p&&Math.abs(c/p-1)>.15)||(h/l>1.3&&k!=='BTCUSD')){bad++;return}d.t.push(t);d.o.push(o);d.h.push(Math.max(h,o,c));d.l.push(Math.min(l,o,c));d.c.push(c)});
(out[k]??={})[iv]=d;console.log(k,iv,d.c.length,new Date(d.t[0]*1e3).toISOString().slice(0,10),'dropped',bad)}
writeFileSync(process.argv[2] || '/tmp/tf-history.json',JSON.stringify(out));
