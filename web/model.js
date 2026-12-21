"use strict";
const H=3600000,M=60000,FIVE=5*M;
const PRIORITY="BTC ETH XLM ICP RENDER FET SOL BNB XRP DOGE ADA AVAX LINK DOT LTC BCH TRX TON SUI APT NEAR ARB OP AAVE UNI ETC FIL INJ ATOM WLD".split(" ").map(x=>x+"USDT");
const floorTime=(ts,step)=>Math.floor(ts/step)*step;
const change=(a,b)=>a>0&&b>0?(b/a-1)*100:null;
function eligible(s){
  return s.contractType==="PERPETUAL"&&s.status==="TRADING"&&s.quoteAsset==="USDT"&&s.marginAsset==="USDT"
    &&s.underlyingType==="COIN"&&/^[\p{L}\p{N}_]+USDT$/u.test(s.symbol);
}
function normalizePair(v){
  return v.normalize("NFKC").trim().toUpperCase().replace(/[\s_\/-]+/g,"").replace(/\.P$/,"");
}
function parseBars(raw,step,now){
  return raw.filter(b=>Array.isArray(b)&&Number.isSafeInteger(b[0])&&b[0]%step===0&&b[6]+1===b[0]+step&&b[0]<=now
    &&[1,2,3,4].every(i=>Number.isFinite(+b[i])&&+b[i]>0)&&+b[7]>=0&&Number.isFinite(+b[7]))
    .map(b=>[b[0],+b[1],+b[2],+b[3],+b[4],+b[7],b[10]!=null&&+b[10]>=0&&+b[10]<=+b[7]?+b[10]:null]);
}
function samples(raw,symbol,key,now){
  return raw.filter(x=>x.symbol===symbol&&x.timestamp<=now&&x.timestamp%FIVE===0&&Number.isFinite(+x[key])&&+x[key]>0)
    .map(x=>[x.timestamp,x[key]]);
}
// Decimal comparison for the strict 2% OI threshold, including fractional contracts.
function increased(a,b){
  if(!(a>0&&b>0))return null;
  const pair=[a,b].map(String);
  if(!pair.every(x=>/^\d{1,35}(\.\d{1,24})?$/.test(x)))return null;
  const [old,current]=pair.map(x=>{ const [w,f=""]=x.split("."); return BigInt(w+f.padEnd(24,"0")); });
  return current*100n>old*102n;
}
function scan(r,now,closed){
  const boundary=floorTime(now,H),start=closed?boundary-H:boundary;
  const hours=new Map((r.hours||[]).map(b=>[b[0],b])),bar=hours.get(start);
  const prior=Array.from({length:20},(_,i)=>hours.get(start-(20-i)*H));
  const high=prior.every(Boolean)?Math.max(...prior.map(b=>b[2])):null;
  const avg=high?prior.reduce((sum,b)=>sum+b[5],0)/20:null;
  const ready=r.at>=start&&now-r.at<=90000&&r.at<=now+3000;
  const price=closed?(bar?.[4]??null):ready?r.last:null;
  const delta=change(bar?.[1],price);
  const volume=bar&&avg&&(closed||now-r.hoursAt<90000)?bar[5]/avg:null;
  const breakout=price!=null&&high!=null?price>high:null;
  const end=closed?boundary:floorTime(now,FIVE);
  const oi=new Map(r.oi||[]),ls=new Map(r.ls||[]),base=oi.get(end-2*H),qty=oi.get(end);
  const interest=change(+base,+qty),ratio=+ls.get(end)||null;
  const checks=[delta==null?null:delta>0,increased(base,qty),ratio==null?null:ratio<=.90,volume==null?null:volume>=2,breakout];
  const confirmed=closed&&checks.slice(0,3).every(Boolean);
  const points=checks.includes(null)?null:checks.reduce((n,ok,i)=>n+(ok?[15,30,15,20,20][i]:0),0);
  const minute=closed?boundary:floorTime(now,M);
  const minutes=new Map((r.minutes||[]).map(b=>[b[0]+M,b]));
  const pulse=n=>change(minutes.get(minute-(n-1)*M)?.[1],minutes.get(minute)?.[4]);
  const flow=Array.from({length:5},(_,i)=>minutes.get(end-i*M));
  const turnover=flow.every(b=>b&&b[6]!=null)?flow.reduce((n,b)=>n+b[5],0):null;
  const buy=turnover?flow.reduce((n,b)=>n+b[6],0):null;
  return {price,delta,high,volume,interest,ratio,checks,points,confirmed,prior,end,bar,
    signal:closed?confirmed:!!(breakout||checks[1]||pulse(5)>5),
    qty:+qty||null,oldRatio:+ls.get(end-H)||null,oi5:change(+oi.get(end-FIVE),+qty),oi15:change(+oi.get(end-3*FIVE),+qty),
    buyShare:turnover?buy/turnover*100:null,net:buy==null?null:buy*2-turnover,
    m1:pulse(1),m5:pulse(5),m15:pulse(15)};
}
if(typeof module!=="undefined")module.exports={eligible,normalizePair,parseBars,samples,increased,scan,H,FIVE,M};
