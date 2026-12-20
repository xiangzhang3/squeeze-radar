"use strict";
// A notification always opens the stored event, even after the next hour.
const isChinese=document.documentElement.lang.startsWith("zh");
const tr=(en,zh)=>isChinese?zh:en;
const empty=tr("Pending","待核");
const money=v=>v==null?empty:v.toLocaleString("en-US",{maximumFractionDigits:1});
const signedNumber=(v,n=2)=>v==null?empty:(v>0?"+":"")+num(v,n);
const dated=t=>t?new Date(t+28800000).toISOString().slice(5,19).replace("T"," "):"—";
const why={
  break_oi:tr("20H breakout with rising OI","突破 20H 前高并增仓"),
  jump:tr("5m gain above 5%","5 分钟涨幅超过 5%"),
  interest:tr("2H OI growth reached 10%","2H 数量 OI 增幅达到 10%"),
  momentum:tr("Price and turnover spike","短时急涨并放量"),
  confirmed:tr("First confirmed hourly close","三项首次收盘达标")
};

function snapshotHeader(c,packet){
  const x=c.extra;
  if(!x)return "";
  const reason=packet?.reasons?.map(k=>why[k]).join(" · ") ||
    (c.live?tr("Live market","盘中行情"):stage(c));
  const mark=Object.values(c.checks).filter(Boolean).length;
  const hint=x.warning?.[isChinese?1:0] || (x.failed?tr("Back below the prior high","已跌回前高下方"):"");
  const metric=(k,v,change)=>`<div><small>${k}</small><strong class="${signed(change)}">${v}</strong></div>`;
  return `<section class="signalHeader">
    <div class="row"><strong>${esc(reason)}</strong><small>${packet?.id?tr("Event record","事件快照"):tr("As of","数据截至")}　${dated(c.time)} UTC+8</small></div>
    <div class="signalNumbers">${metric(tr("Price","价格"),price(c.last))}
      ${metric(c.live?tr("Hour so far","本小时"):tr("1H close","1H 收盘"),pct(c.price),c.price)}
      ${metric("2H OI",pct(c.oi),c.oi)}${metric(tr("Account L/S","账户多空比"),num(c.ls,4))}
      ${metric(tr("Checks","三件套"),mark+"/3")}${metric(tr("Rank","排序"),c.score??"—")}</div>
    ${hint?`<div class="caution">${esc(hint)}${c.live?"　·　"+tr("Unconfirmed","未收盘"):""}</div>`:""}
    ${packet?.id?`<small>${tr("Recorded","记录时间")} ${dated(x.received)}　·　${esc(c.model)}　·　${esc(c.venue)}</small>`:""}
    </section>`;
}

function orderBook(b,observed){
  if(!b)return `<span class="dim">${tr("No snapshot yet. Only significant alerts request depth.","暂无快照，仅明显异动时采样。")}</span>`;
  const partial=b.bidPartial||b.askPartial;
  const state=Date.now()-b.time>5000?tr("Historical · expired","历史快照 · 已过期"):tr("Sampled","已采样");
  const amount=(n,part)=>(part?"≥ ":"")+money(n);
  return `<div class="bookTime">${state} · ${dated(b.time)} · ${tr("After alert","提醒后")} +${num((b.time-observed)/1000,1)}s</div>
    <div class="bookGrid"><div>${tr("Bid / Ask","买一 / 卖一")}<b>${price(b.bid)} / ${price(b.ask)}</b></div>
    <div>${tr("Spread","价差")}<b>${num(b.spread,2)} bp</b></div>
    <div>${tr("Bid / ask within ±0.1% · USDT","±0.1% 买 / 卖盘 · USDT")}<b>${amount(b.bidValue,b.bidPartial)} / ${amount(b.askValue,b.askPartial)}</b></div></div>
    ${partial?`<small>${tr("100 levels do not cover the full band. Values marked ≥ are lower bounds.","100 档未覆盖完整价格带，≥ 表示仅统计到的下限。")}</small>`:""}`;
}

function fieldPanel(c,packet){
  const x=c.extra;
  if(!x)return "";
  const f=x.funding, next=f?.next>c.time?Math.ceil((f.next-c.time)/60000):null;
  const line=(k,v)=>`<div class="fact"><span>${k}</span><b>${v}</b></div>`;
  const named=(k,body)=>`<section><h3>${k}</h3>${body}</section>`;
  const p=v=>v==null?empty:pct(v);
  const vol=v=>v==null?empty:num(v)+"×";
  const pp=(v,d)=>v==null?empty:signedNumber(v,d)+tr(" pp"," 个百分点");
  const state=x.failed?tr("Lost","已失守"):c.breakout?tr("Above","已突破"):c.breakout===false?tr("Below","未突破"):empty;
  const checks=[x.daily,x.oi5,x.oi15,x.buyPct,x.lsChange,f?.basis,f?.rate,x.distance];
  return `<div class="factHead"><h3>${tr("Market evidence","行情证据")}</h3><small>${tr("Extra fields","扩展字段")} ${checks.filter(v=>v!=null).length}/8　·　${tr("Outside the score","不计入评分")}</small></div>
  <div class="facts">
  ${named(tr("Price & breakout","价格与突破"),
    line("1m / 5m / 15m",[1,5,15].map(n=>p(x.rates[n])).join(" / "))+
    line(tr("24h ending ","24H 截至 ")+time(x.dayEnd),p(x.daily))+
    line(tr("Prior 20H high","20H 前高"),price(c.high)+" · "+state)+
    line(tr("Distance / pullback","距前高 / 高点回撤"),p(x.distance)+" / "+p(x.retrace)))}
  ${named(tr("Open interest & accounts","持仓与账户")+" · "+time(c.end),
    line(tr("OI quantity","数量 OI"),price(c.oi1))+
    line("5m / 15m / 2H",[x.oi5,x.oi15,c.oi].map(p).join(" / "))+
    line(tr("2H growth vs last alert","增幅较上次提醒"),pp(x.oiDifference,2))+
    line(tr("L/S · 1H ago → now","账户比 · 1H 前 → 本次"),num(x.lsPrevious,4)+" → "+num(c.ls,4))+
    line(tr("L/S change","账户比变化"),signedNumber(x.lsChange,4)))}
  ${named(tr("Turnover & flow","成交与主动买卖"),
    line(tr("1m vs 20m","1m / 前 20m 均值")+" · "+time(x.minute),vol(x.surge))+
    line(tr("5m turnover","5m 成交额")+" · "+time(x.flowEnd),money(x.quote5)+" USDT")+
    line(tr("Taker buy share","主动买入占比"),x.buyPct==null?empty:num(x.buyPct)+"%")+
    line(tr("Buy − sell","主动买卖额差"),(x.delta5>0?"+":"")+money(x.delta5)+" USDT"))}
  ${named(tr("Funding & basis","费率与价差")+" · "+time(f?.time),
    line(tr("Funding rate","资金费率"),f?num(f.rate,4)+"%":empty)+
    line(tr("Change since ","较上次 ")+time(f?.previousTime),pp(f?.rateDelta,5))+
    line(tr("Settlement at sample","采样时距结算"),next?dated(f.next)+" · "+next+tr(" min"," 分"):empty)+
    line(tr("Mark / index","标记价 / 指数价"),price(f?.mark)+" / "+price(f?.index))+
    line(tr("Mark premium","标记价偏离"),f?.basis!=null?signedNumber(f.basis,4)+"%":empty))}
  </div>
  <section class="liquidity"><h3>${tr("Liquidity snapshot","流动性快照")}</h3><div id="bookEvidence">${orderBook(packet?.book,x.received)}</div></section>
  <details class="dataTrace"><summary>${tr("Times, quality and event ID","时间、数据质量与事件编号")}</summary>
  <p>${tr("Price","价格")} ${dated(c.updated)} · OI / L/S ${dated(c.end)} · ${tr("Minute data received","分钟数据接收")} ${dated(x.minuteFetched)}<br>
  ${esc([c.venue,c.model,c.symbol,packet?.id].filter(Boolean).join(" · "))}</p>
  <p>${tr("Pending fields are unavailable at the observation time. A depth snapshot is sampled separately and may have expired.","待核项在观测时缺数。盘口独立采样，过期快照不代表当前可成交价格。")}</p></details>`;
}

let contextSeq=0;
async function openMarket(symbol,key=""){
  const seq=++contextSeq;
  const endpoint=key?"/api/alert?id="+encodeURIComponent(key):
    "/api/context?symbol="+encodeURIComponent(symbol)+"&mode="+mode;
  try{
    const response=await fetch(endpoint,{cache:"no-store",signal:AbortSignal.timeout(5000)});
    if(!response.ok)throw Error();
    const packet=await response.json();
    if(seq!==contextSeq)return;
    const c=packet.card;
    if((key&&packet.id!==key)||(symbol&&c.symbol!==symbol))throw Error();
    if(key&&data?.cards.some(x=>x.symbol===c.symbol)){
      mode=c.live?"live":"closed";syncMode();choose(c.symbol,true);
    }
    detail(c.symbol,packet);
    const node=el("bookEvidence");
    if(key&&node){
      let book=packet.book;
      const check=async()=>{
        if(!dialog.open||seq!==contextSeq||el("bookEvidence")!==node)return;
        if(!book&&Date.now()-c.extra.received<22000){
          try{
            const r=await fetch(endpoint,{cache:"no-store",signal:AbortSignal.timeout(3000)});
            if(r.ok)book=(await r.json()).book;
          }catch{}
        }
        node.innerHTML=orderBook(book,c.extra.received);
        if(book?Date.now()-book.time<=5000:Date.now()-c.extra.received<22000)setTimeout(check,1200);
      };
      setTimeout(check,1200);
    }
  }catch{
    if(seq!==contextSeq)return;
    if(!key && data?.cards.find(x=>x.symbol===symbol)?.[mode])detail(symbol);
    else show(tr("Signal unavailable","暂时无法读取信号"),tr("The original event is unavailable. Reopen the market to see its current price.","原始事件暂不可用。请重新打开合约查看最新行情。"));
  }
}
window.openAlert=key=>openMarket("",key);
el("events").onclick=e=>{
  const button=e.target.closest("[data-alert]");
  if(button)openMarket(button.dataset.jump,button.dataset.alert);
};
dialog.addEventListener("close",()=>contextSeq++);
