"use strict";
const el=id=>document.getElementById(id);
const num=(n,d=2)=>n==null?"—":Number(n).toFixed(d);
const pct=n=>n==null?"—":(n>0?"+":"")+num(n)+"%";
const price=n=>n==null?"—":Number(n).toLocaleString("en-US",{maximumSignificantDigits:7});
const time=t=>t?new Date(t).toLocaleTimeString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false}):"—";
const esc=s=>String(s).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[ch]);
const labels={price:"Hourly gain",oi:"OI change > 2%",ls:"Global L/S ≤ 0.90",volume:"Turnover ≥ 2 ×",breakout:"Above 20H high",identity:"Contract",speed1:"1 min spike",speed5:"5 min spike",speed15:"15 min spike",surge:"Volume spike"};
const list=names=>names.map(k=>labels[k]).join(" · ");
const PAGE_SIZE=30;
let page=0,previousCards="",previousPager="";
let data,mode="live",disconnected=true,started=Date.now(),lastToast="",timer;
const dialog=document.querySelector("dialog");
function show(title,html){
  el("title").textContent=title;el("detail").innerHTML=html;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
}
el("dismiss").onclick=()=>dialog.close();
el("rules").onclick=()=>show("How alerts work",`
<p>Desktop alerts require a breakout with OI, a 5m gain above 5%, 2H OI growth of at least 10%, a price spike with turnover, or a first confirmed close. The same market and stage have a 30-minute cooldown. Extra fields do not affect the score.</p>
<p><b>Early alerts</b> · A new 20-hour high or a 2H quantity OI rise above 2% can trigger independently. Neither confirms a short squeeze.</p>
<p><b>Speed</b> · Over 1, 5 and 15 minutes, use the higher of 1%, 2% or 3.5% respectively and the median plus four robust standard deviations for that contract. A 5-minute rise above 5% also triggers separately. Adaptive limits require 30 samples.</p>
<p><b>Turnover</b> · A closed minute with at least 3× the mean turnover of the previous 20 minutes and a gain of 0.5% or more. Short alerts have a 10-minute cooldown. Breakouts and OI alerts are capped at once per condition per hour.</p>
<p><b>1H close</b> · All three checks must pass. Price must rise, quantity OI must gain more than 2% over 2H, and the global account L/S ratio must be at most 0.90. Missing data stays unknown.</p>
<p><b>Example score</b> · Price 15, OI 30, L/S 15, 2× turnover 20, breakout 20. Rankings are experimental. They do not predict returns.</p>`);
function chart(c){
  const a=c.points, valid=a.filter(x=>x!=null);
  if(valid.length<2)return "";
  const lo=Math.min(...valid),hi=Math.max(...valid);
  const line=a.map((x,i)=>x==null?"":(i&&a[i-1]!=null?"L":"M")+(i*8)+" "+(39-35*(x-lo)/(hi-lo||1))).join(" ");
  return `<svg class="chart" viewBox="0 0 160 44" role="img" aria-label="Last 20 h price trend"><path d="M0 22H160" stroke="var(--line)" stroke-dasharray="3 4"/><path d="${line}" stroke="${valid.at(-1)===valid[0]?"var(--dim)":valid.at(-1)>valid[0]?"var(--rise)":"var(--fall)"}" stroke-width="1.9" fill="none" stroke-linejoin="round"/></svg>`;
}
const metric=(label,value,test)=>`<div class="metric"><small>${label}</small><strong class="${test==null?"dim":test?"accent":""}">${value}</strong></div>`;
function stage(c){
  if(!c)return "Waiting for close";
  if(c.live)return c.updated?"Live · unconfirmed":"Awaiting feed";
  return {UNKNOWN:"Incomplete",TRIGGERED:"Confirmed",NOT_TRIGGERED:"Unconfirmed"}[c.status];
}
function card(x){
  const c=x[mode], symbol=x.symbol.replace(/USDT$/,"");
  if(!c)return `<article><h3>${esc(symbol)}</h3><p>Loading closed bars…</p></article>`;
  const active=c.status==="TRIGGERED"||(c.live&&(c.fast.length||c.breakout||c.checks.oi));
  const info=c.high && c.peak>c.high && c.breakout===false?tr("Below breakout","跌回前高下方"):list([...(c.fast||[]),...c.reasons]);
  const missing=c.missing.length?" · Missing "+list(c.missing):"";
  return `<article data-open="${esc(x.symbol)}" class="${active?"active":""}">
  <div class="row"><div><h3>${star(x)}${esc(symbol)}<small>/ USDT</small></h3><span class="pill ${c.live?"dim":active?"accent":"dim"}">${stage(c)}</span></div><div style="text-align:right"><div class="score">${c.score??"—"}<small> / 100</small></div><small>${c.live?"Provisional":"Closed"} · Coverage ${c.coverage}%</small></div></div>
  <div class="row"><span class="price">${price(c.last)}</span>${chart(c)}</div>
  <div class="grid">${metric(c.live?"1H so far":"1H change",pct(c.price),c.checks.price)}${metric("OI · 2H",pct(c.oi),c.checks.oi)}${metric("Global L/S",num(c.ls,4),c.checks.ls)}</div>
  ${c.live?`<div class="fast">${[1,5,15].map(n=>`<div><small>${n}m</small><b class="${c.fast.includes("speed"+n)?"gold":""}">${pct(c.rates[n])}</b></div>`).join("")}</div>`:""}
  ${c.live?`<p class="dim">Funding ${x.funding?num(x.funding.rate,4)+"%":"—"} · ${time(x.funding?.time)}　LS 1h ago ${num(c.previous_ls,4)}</p>`:`<p class="dim">Hourly turnover ${num(c.volume)}　Prior 20H high ${price(c.high)}</p>`}
  <p class="reason">${info||"No conditions met"}${missing}</p>
  <div class="scores"><small>Price ${time(c.updated)} · OI ${c.oi==null?"—":time(c.end)}</small><button data-symbol="${esc(x.symbol)}">${c.live?"Evidence":"Replay"} ↗</button></div></article>`;
}
function detail(s,packet=null){
  const c=packet?.card||data?.cards.find(x=>x.symbol===s)?.[mode];if(!c)return;
  const rows=[["price","Price up",pct(c.price),15],["oi","OI · 2H",pct(c.oi),30],["ls","Global L/S",num(c.ls,4),15],["volume","Hourly turnover",num(c.volume),20],["breakout","Previous 20H high",price(c.high),20]];
  const rates=c.live?`<p><b>Returns / adaptive thresholds</b>　${[1,5,15].map(n=>n+"m "+pct(c.rates[n])+" / "+(c.limits[n]==null?"Missing":num(c.limits[n])+"%")).join("　")} • 5 min move above 5% also triggers independently. Minute turnover ${num(c.surge)}.</p>`:"";
  show(s+" · "+stage(c),`${snapshotHeader(c,packet)}${chartShell("largePlot")}${fieldPanel(c,packet)}<p>UTC+8 ${time(c.updated)}　Coverage ${c.coverage}%　Score ${c.score??"—"} / 100</p>
  <table><tr><th>Input</th><th>Value</th><th>Score</th></tr>${rows.map(([key,label,val,points])=>`<tr><td>${label}</td><td>${val}</td><td>${c.parts[key]??"—"} / ${points}</td></tr>`).join("")}</table>
  <p>Open ${price(c.start)} → ${price(c.last)}　OI ${price(c.oi0)} → ${price(c.oi1)}　As of ${time(c.end)}<br>Turnover ${price(c.quote)} USDT　Baseline ${price(c.baseline)} USDT</p>
  ${rates}<p><b>Evidence</b>　${list([...(c.fast||[]),...c.reasons])||"None"}<br>Not met　${list(c.against)||"None"}<br>Missing　${list(c.missing)||"None"}</p>
  ${c.live?"<p>Live values can change. Select 1H close to audit the last complete hour.</p>":'<div id="audit">Replaying raw inputs…</div>'}`);
  bigChart(s,c);
  const audit=el("audit");
  if(!c.live)fetch("/api/evidence/"+encodeURIComponent(s)+"/"+c.time).then(r=>r.json()).then(v=>{
    if(audit===el("audit"))el("audit").innerHTML=`<b>${v.match?"Replay matched":"Mismatch · check data"}</b> · ${v.raw.length} raw inputs<details><summary>Sources, timestamps and raw data</summary><pre>${esc(JSON.stringify(v.raw,null,2))}</pre></details>`;
  }).catch(()=>{if(audit===el("audit"))el("audit").textContent="Replay unavailable"});
}

const isMove=c=>!!c&&(c.live?!!(c.fast.length||c.breakout||c.checks.oi):c.status==="TRIGGERED");
function summarize(online,stale){
  const n=data.cards.length;
  const ready=data.cards.filter(x=>x.closed?.score!=null).length;
  const moves=data.cards.filter(x=>isMove(x.live)).length;
  const ignited=data.cards.filter(x=>isMove(x.closed)).length;
  const rising=data.cards.filter(x=>x[mode]?.price>0).length;
  const falling=data.cards.filter(x=>x[mode]?.price<0).length;
  const percent=rising/(rising+falling||1)*100;
  const breadth=`<span class="up">↑ ${rising}</span><span class="breadth ${rising+falling?"":"none"}"><i style="width:${percent}%"></i></span><span class="down">↓ ${falling}</span>`;
  setHTML(el("strip"),`<div class="venue"><span>BINANCE</span><b>USDT perpetuals</b></div>
    <div><span>Live feeds</span><b>${stale?"—":online}<small> / ${n||"—"}</small></b></div>
    <div><span>Active moves</span><b>${stale||!n?"—":moves}</b></div>
    <div class="wide"><span>1H advances / declines</span><b>${stale||!n?"—":breadth}</b></div>
    <div><span>Replay ready</span><b>${ready}<small> / ${n||"—"}</small></b></div>
    <div><span>Confirmed</span><b>${data.cards.some(x=>x.closed)?ignited:"—"}</b></div>`);
}
function render(){
  if(!data)return;
  const online=data.cards.filter(r=>r.live.updated&&r.verified).length;
  const stale=disconnected||!data.time||Math.abs(Date.now()-data.time)>12000;
  const initial=!data.time&&!disconnected;
  el("status").textContent=initial?"Connecting":stale?"Stale":online&&online===data.cards.length?"Live feeds":"Syncing";
  el("status").className=stale||!online?"warn":"";
  el("clock").textContent=time(data.time)+" UTC+8";
  const warnings=data.cards.filter(x=>x.warnings.length);
  const note=initial?"":stale?"Disconnected. Last snapshot only.":data.error||"";
  el("gaps").textContent=!stale&&warnings.length?`${warnings.length} pending`:"";
  el("error").textContent=note;
  el("gaps").title=warnings.slice(0,4).map(x=>x.symbol+" "+x.warnings.join(" ")).join("　");
  summarize(online,stale);
  document.querySelectorAll("[data-scope]").forEach(b=>{
    b.classList.toggle("on",b.dataset.scope===scope);
    b.setAttribute("aria-pressed",b.dataset.scope===scope);
    if(b.dataset.scope==="watch")b.textContent="Watchlist "+data.cards.filter(watched).length;
  });
  const sort=el("sort").value;
  function rank(x){
    const c=x[mode];
    if(sort==="symbol")return x.symbol;
    if(!c)return null;
    if(sort==="speed")return c.live?c.rates[5]:c.volume;
    if(sort!=="early")return c[sort];
    const bonus=c.live?(c.fast.length+Number(c.breakout)+Number(c.checks.oi)):Number(c.status==="TRIGGERED");
    return (c.score??-1)+110*bonus;
  }
  const q=normalizePair(el("search").value);
  const filtered=data.cards.filter(x=>Number.isFinite(matchQuality(x.symbol,q))&&(scope==="all"||scope==="watch"&&watched(x)||scope==="fast"&&isMove(x[mode]))).sort((a,b)=>{
    const priority=matchQuality(a.symbol,q)-matchQuality(b.symbol,q);
    if(priority)return priority;
    const av=rank(a),bv=rank(b);
    if(av==null||bv==null)return Number(av==null)-Number(bv==null);
    return (descending?-1:1)*(sort==="symbol"?av.localeCompare(bv):av-bv);
  });
  const total=Math.max(1,Math.ceil(filtered.length/PAGE_SIZE));
  page=Math.min(page,total-1);
  const cards=updateDesk(filtered.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE),filtered);
  const pager=`<span>${filtered.length?page*PAGE_SIZE+1:0}–${Math.min(filtered.length,(page+1)*PAGE_SIZE)}　/　${filtered.length} contracts</span><button class="icon" id="prev" aria-label="Previous" ${page===0?"disabled":""}>‹</button>${page+1} / ${total}<button class="icon" id="next" aria-label="Next" ${page===total-1?"disabled":""}>›</button>`;
  if(previousPager!==pager){previousPager=pager;el("pages").innerHTML=pager}
  el("prev").onclick=()=>{page--;fixed=false;el("cards").scrollTop=0;render()};
  el("next").onclick=()=>{page++;fixed=false;el("cards").scrollTop=0;render()};
  if(cards!==previousCards&&!el("cards").matches(":active")){
    const focus=el("cards").contains(document.activeElement)?document.activeElement.dataset:null;
    previousCards=cards;
    el("cards").innerHTML=cards;
    if(focus?.asset||focus?.star){
      const attr=focus.asset?"asset":"star";
      Array.from(el("cards").querySelectorAll("[data-"+attr+"]")).find(b=>b.dataset[attr]===focus[attr])?.focus({preventScroll:true});
    }
  }
  const logHtml=data.events.map(e=>`<button class="event" data-alert="${esc(e.id)}" data-jump="${esc(e.symbol)}" data-mode="${e.live?"live":"closed"}" title="${esc(e.text)}"><time>${time(e.created)}</time><strong>${token(e.symbol)}</strong><span>${esc(e.text)}</span><small>${e.live?"Unconfirmed":"1H close"}</small></button>`).join("")||'<div class="empty">No new alerts</div>';
  if(!el("events").matches(":active"))setHTML(el("events"),logHtml);
  const e=data.events[0];
  if(!/SqueezeRadar(Mac|Windows)/.test(window.navigator.userAgent)&&!stale&&e&&e.id!==lastToast&&e.created>=started&&Date.now()-e.created<15000){
    lastToast=e.id;el("toast").textContent=(e.live?"Live · unconfirmed":"1H close")+" · "+e.symbol+" · "+e.text;
    el("toast").hidden=false;clearTimeout(timer);timer=setTimeout(()=>el("toast").hidden=true,7000);
  }
}
function syncMode(){
  el("sort").querySelector("[value=speed]").textContent=mode==="live"?"5m change":"Turnover";
  document.querySelector("#scopes [data-scope=fast]").textContent=mode==="live"?"Moves":"Confirmed";
  document.querySelectorAll("header [data-mode]").forEach(x=>{
    x.classList.toggle("on",x.dataset.mode===mode);x.setAttribute("aria-pressed",x.dataset.mode===mode);
  });
}
document.querySelectorAll("header [data-mode]").forEach(b=>b.onclick=()=>{
  page=0;fixed=!!selected;mode=b.dataset.mode;el("cards").scrollTop=0;syncMode();render();
});
el("sort").onchange=()=>{descending=el("sort").value!=="symbol";resetPage()};

async function refresh(){
  try{
    const res=await fetch("/api/signals",{cache:"no-store",signal:AbortSignal.timeout(5000)});
    if(!res.ok)throw Error();
    data=await res.json();disconnected=false;
  }catch{disconnected=true;el("status").textContent="Reconnecting";}
  try{render();window.refreshMatches?.()}finally{setTimeout(refresh,1800)}
}
window.addEventListener("DOMContentLoaded",refresh);
