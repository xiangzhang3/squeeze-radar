"use strict";
const baseURL="https://fapi.binance.com";
let pausedUntil=0,clockOffset=0,lastQuote=0,ws=null,lastWS=0,connecting=false;
let universe=new Map(),historyMode=false,unavailable=false,metadataAt=0,pricesAt=0,active=false;
let sampleEnd=0, fetching=0, errors=0;
const now=()=>Date.now()+clockOffset;
function onScreen(){return active&&location.hash!=="#downloads"&&!document.hidden;}
async function readJSON(url){
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),9000);
  try{
    const res=await fetch(url,{credentials:"omit",signal:abort.signal,cache:"no-store"});
    if([418,429].includes(res.status)&&url.startsWith(baseURL)){
      pausedUntil=Date.now()+1000*Math.max(60,Number(res.headers.get("Retry-After"))||60);
    }
    if(!res.ok) throw Error(String(res.status));
    return await res.json();
  }finally{clearTimeout(timer);}
}
function api(path,params){
  if(pausedUntil>Date.now()) throw Error("Cooling down");
  return readJSON(baseURL+path+(params?"?"+new URLSearchParams(params):""));
}
function setTick(r,stamp,price,open,volume){
  if(!r||!Number.isFinite(+stamp)||+stamp<(r.at||0)||+stamp>now()+3500||!(+price>0&&+open>0&&+volume>=0))return;
  r.at=+stamp;r.last=+price;r.change=change(+open,+price);r.turnover=+volume;
  lastQuote=Math.max(lastQuote,r.at);
}
function stream(){
  if(ws||!onScreen()||historyMode||!universe.size||Date.now()<pausedUntil)return;
  const conn=new WebSocket("wss://fstream.binance.com/market/ws/!miniTicker@arr");
  ws=conn;
  conn.onmessage=e=>{
    if(conn!==ws||historyMode||!onScreen())return;
    let rows;
    try{rows=JSON.parse(e.data);}catch{return;}
    if(!Array.isArray(rows))return;
    lastWS=Date.now();
    for(const x of rows) if(x.st==null||+x.st===1)setTick(universe.get(x.s),x.E,x.c,x.o,x.q);
  };
  conn.onclose=()=>{if(ws===conn)ws=null;};
  conn.onerror=()=>conn.close();
}
async function loadSample(){
  const f=await readJSON("./archive.json");
  if(universe.size||!onScreen())return;
  historyMode=true;sampleEnd=f.end;
  universe=new Map(f.rows.map(r=>[r.symbol,r]));
  render();
}
async function connect(force=false){
  if(!onScreen()||connecting||pausedUntil>Date.now())return;
  connecting=true;
  try{
    if(force||historyMode||!metadataAt||Date.now()-metadataAt>300000){
      const [meta,clock]=await Promise.all([api("/fapi/v1/exchangeInfo"),api("/fapi/v1/time")]);
      if(!Number.isSafeInteger(clock.serverTime))throw Error("Time");
      clockOffset=clock.serverTime-Date.now();
      const allowed=meta.symbols.filter(eligible);
      if(!allowed.length)throw Error("Unavailable");
      if(!onScreen())return;
      const tickers=await api("/fapi/v1/ticker/24hr");
      if(!onScreen())return;
      const list=new Map(allowed.map(({symbol})=>[symbol,(!historyMode&&universe.get(symbol))||{symbol}]));
      for(const x of tickers)setTick(list.get(x.symbol),x.closeTime,x.lastPrice,x.openPrice,x.quoteVolume);
      if(![...list.values()].some(r=>r.at>now()-90000))throw Error("Stale");
      if(historyMode){selected="";page=0;frame="1h";}
      universe=list;historyMode=false;metadataAt=pricesAt=Date.now();errors=0;
    }else if(!ws||Date.now()-lastWS>12000||Date.now()-pricesAt>60000){
      const tickers=await api("/fapi/v1/ticker/24hr");
      for(const x of tickers)setTick(universe.get(x.symbol),x.closeTime,x.lastPrice,x.openPrice,x.quoteVolume);
      pricesAt=Date.now();
    }
    unavailable=false;
    stream();
    if(force||!fundingAt||Date.now()-fundingAt>55000)loadFunding();
  }catch{
    unavailable=true;
    if(!universe.size)await loadSample().catch(()=>{});
  }finally{connecting=false;if(onScreen())render();}
}
let fundingAt=0;
async function loadFunding(){
  try{
    const rates=await api("/fapi/v1/premiumIndex");
    if(historyMode)return;
    for(const x of rates){
      const r=universe.get(x.symbol);
      if(r&&x.lastFundingRate!=null&&x.markPrice>0&&x.indexPrice>0){
        Object.assign(r,{funding:+x.lastFundingRate*100,ft:+x.time,mark:+x.markPrice,index:+x.indexPrice});
      }
    }
    fundingAt=Date.now();
  }catch{}
}
const step={"1m":M,"5m":FIVE,"15m":15*M,"1h":H};
const props={"1h":"hours","1m":"minutes","5m":"five","15m":"fifteen"};
async function fill(r,kind){
  const symbol=r.symbol,field=props[kind]||kind;
  r.busy??=new Set();r.busy.add(kind);fetching++;
  try{
    if(kind==="oi"||kind==="ls"){
      const oi=kind==="oi";
      const rows=await api("/futures/data/"+(oi?"openInterestHist":"globalLongShortAccountRatio"),{symbol,period:"5m",limit:50});
      r[field]=samples(rows,symbol,oi?"sumOpenInterest":"longShortRatio",now());
    }else{
      const rows=await api("/fapi/v1/klines",{symbol,interval:kind,limit:kind==="1m"?90:36});
      r[field]=parseBars(rows,step[kind],now());
    }
    r[field+"At"]=now();errors=0;
  }catch{r[field+"At"]=now()-100000;r["retry"+kind]=now()+30000;errors++;}
  finally{fetching--;r.busy.delete(kind);}
}
function due(r,k,t){
  if(r.busy?.has(k)||r["retry"+k]>t)return false;
  const key=props[k]||k,at=r[key+"At"];
  if(!at)return true;
  if(k==="ls"||k==="oi"){
    const end=floorTime(t,FIVE);
    return (at<end||!r[k]?.some(row=>row[0]===end))&&t-end>6000&&t-at>24000;
  }
  return at<floorTime(t,M)&&t-at>5000;
}
// Keep work bounded. Select a contract to move its market data ahead of the page queue.
let nextStats=0, cursor=0;
function background(t){
  // Spread requests across the remaining universe. Finish a pair before advancing.
  const list=[...universe.values()];
  const edge=floorTime(t,H),end=floorTime(t,FIVE);
  for(let i=0;i<list.length;i++){
    const index=(cursor+i)%list.length, r=list[index];
    const stats=r.oiAt>=end&&r.lsAt>=end;
    if(r.hoursAt<edge||!r.hoursAt||(stats&&t-r.hoursAt>=75000&&t-Math.min(r.oiAt,r.lsAt)<20000)){
      if(due(r,"1h",t)){fill(r,"1h");return;}
    }
    if(nextStats>Date.now()||stats||t-end<6000)continue;
    for(const k of ["oi","ls"]){
      if(!(r[k+"At"]>=end)&&due(r,k,t)){
        nextStats=Date.now()+380;
        cursor=k==="oi"?index:(index+1)%list.length;
        fill(r,k);return;
      }
    }
  }
}
function pump(){
  if(!onScreen()||historyMode||fetching>=5||pausedUntil>Date.now()||!universe.size)return;
  const t=now(), priority=[...new Set([selected,...visible])];
  for(const s of priority){
    const r=universe.get(s);
    if(!r)continue;
    for(const k of s===selected?[frame,"1h","oi","ls","1m"]:["1h","oi","ls"]){
      const stats=k==="oi"||k==="ls";
      if(stats&&nextStats>Date.now())continue;
      if(due(r,k,t)){
        if(stats)nextStats=Date.now()+380;
        fill(r,k);
        return;
      }
    }
  }
  if(errors<6||fetching===0)background(t);
}
function disconnect(){
  if(ws){const old=ws;ws=null;old.close();}
}
setInterval(pump,140);
setInterval(()=>{if(onScreen())connect();},15000);
setInterval(()=>{if(onScreen())render();},1500);
document.addEventListener("visibilitychange",()=>{
  if(!onScreen())disconnect();
  else{render();connect();}
});
