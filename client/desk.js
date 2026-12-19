"use strict";
let layout=localStorage.getItem("sr-view")==="cards"?"cards":"table";
let selected="", visible=[], fixed=false, scope="all", descending=true;
let custom={};
try { custom=JSON.parse(localStorage.getItem("sr-watch-v4")||"{}")||{} } catch {}
const watched=x=>custom[x.symbol]??x.watch;
const signed=v=>v==null?"dim":v>0?"up":v<0?"down":"";
const token=s=>esc(s.replace(/USDT$/,""));
const svg=path=>`<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${path}"/></svg>`;
function star(x){
  const label=watched(x)?"Remove from watchlist":"Add to watchlist";
  return `<button class="star" aria-label="${label} ${esc(x.symbol)}" title="${label}" aria-pressed="${watched(x)}" data-star="${esc(x.symbol)}">${svg("M10 2l2.5 5 5.5.8-4 3.9.95 5.5L10 14.6l-4.95 2.6.95-5.5-4-3.9L7.5 7Z")}</button>`;
}
function lineItem(x){
  const c=x[mode],key=esc(x.symbol);
  const reason=!c?"Backfilling":!c.live?stage(c):c.fast.length?labels[c.fast[0]]:c.breakout?"Breakout":c.checks.oi?"OI surge":c.missing.length?"Incomplete":"Watching";
  return `<div class="entry ${x.symbol===selected?"chosen":""}">${star(x)}
    <button class="asset" data-asset="${key}" aria-pressed="${x.symbol===selected}">
    <span class="ticker">${token(x.symbol)}<small class="${isMove(c)?"accent":""}">${reason}</small></span>
    <span class="tiny">${c?chart(c):""}</span>
    <span>${price(c?.last)}<small class="${signed(c?.price)}">${pct(c?.price)}</small></span>
    <span class="${c?.live?signed(c.rates[5]):""}">${c?.live?pct(c.rates[5]):c?.volume!=null?num(c.volume)+"×":"—"}</span>
    <span class="${signed(c?.oi)}">${pct(c?.oi)}</span>
    <span>${num(c?.ls,3)}</span>
    <span class="badge">${c?.score??"—"}<b style="width:${c?.score??0}%"></b></span></button></div>`;
}
function setHTML(node,html){
  if(node._html!==html){node.innerHTML=html;node._html=html}
}
function buildTable(items){
  const cols=[["symbol","Market"],["","20H trend"],["price","Price / 1H"],["speed",mode==="live"?"5m change":"Turnover"],["oi","OI / 2H"],["ls","L/S"],["score","Score"]];
  setHTML(el("heads"),cols.map(([key,n])=>key?`<button data-sort="${key}" class="${el("sort").value===key?"accent":""}">${n}<span>${el("sort").value===key?descending?"↓":"↑":"↕"}</span></button>`:`<span class="tiny">${n}</span>`).join(""));
  return items.map(lineItem).join("");
}
function choose(symbol,focus=false){
  selected=symbol;fixed=true;
  if(focus){
    el("search").value=symbol;scope="all";page=0;
    layout="table";
  }
  render();
  if(window.innerWidth<760&&!focus)el("inspect").scrollIntoView({block:"nearest"});
}
const periods=["1m","5m","15m","1h"];
const indicators={v:"Turnover",oi:"OI",ls:"L/S"};
function chartShell(id){
  const opts=(names,key)=>names.map(n=>`<button data-${key}="${n}">${indicators[n]||n}</button>`).join("");
  return `<div class="plot" id="${id}"><div class="row controls"><div>${opts(periods,"period")}</div><div>${opts(Object.keys(indicators),"metric")}</div></div><div class="values"></div><div class="bars"></div><div class="chartFoot"><span>Closed candles</span><span class="readout"></span></div></div>`;
}
const compactNum=n=>n==null?"—":n>=1e9?num(n/1e9)+"B":n>=1e6?num(n/1e6)+"M":n>=1e3?num(n/1e3)+"K":price(n);
function draw(box,rows,metric){
  const area=box.querySelector(".bars"), values=box.querySelector(".values"),readout=box.querySelector(".readout");
  const valid=rows.filter(b=>b.c!=null);
  if(!valid.length){
    area._html=null;area.onpointermove=area.onpointerleave=null;area.textContent="No complete bars yet";values.textContent="";readout.textContent="";return;
  }
  const W=Math.max(area.clientWidth,240),H=area.clientHeight||208;
  const graph=W-(W>420?84:72),dx=graph/rows.length;
  const hi=Math.max(...valid.map(b=>b.h)),lo=Math.min(...valid.map(b=>b.l));
  const bottom=Math.round(H*.67),base=H-22;
  const y=v=>hi===lo?bottom/2:12+(bottom-18)*(hi-v)/(hi-lo);
  const sub=valid.map(b=>b[metric]).filter(n=>n!=null);
  const upper=Math.max(...sub,0),lower=metric==="v"?0:Math.min(...sub);
  const sy=v=>base-1-(base-bottom-13)*(upper===lower ? 0.5 : (v-lower)/(upper-lower));
  const ticks=Array.from({length:hi===lo?1:4},(_,i)=>hi-(hi-lo)*i/3);
  const places=Math.min(12,Math.max(0,Math.ceil(-Math.log10((hi-lo||hi)/3))+1));
  const axis=v=>hi===lo?price(v):v.toLocaleString("en-US",{minimumFractionDigits:places,maximumFractionDigits:places});
  let html=ticks.map(v=>`<path class="guide" d="M0 ${y(v)}H${graph}"/><text x="${W-2}" y="${y(v)+4}" text-anchor="end">${axis(v)}</text>`).join("");
  html+=`<path class="guide" d="M0 ${bottom+4}H${graph}"/>`;
  let trace="";
  const x=i=>(i+.5)*dx;
  rows.forEach((b,i)=>{
    if(i%(graph>440?4:6)===0)html+=`<text x="${dx*i}" y="${H-4}">${time(b.t).slice(0,5)}</text>`;
    if(b.c==null)return;
    const a=y(b.o),z=y(b.c),v=b[metric],color=b.c>b.o?"up":b.c<b.o?"down":"dim";
    html+=`<g class="${color}" fill="currentColor"><path stroke="currentColor" stroke-width="1.2" d="M${x(i)} ${y(b.h)}V${y(b.l)}"/><rect x="${x(i)-dx*.30}" y="${Math.min(a,z)}" width="${dx*.60}" height="${Math.max(1,Math.abs(a-z))}"/>`;
    if(metric==="v")html+=`<rect x="${x(i)-dx*.30}" y="${sy(v)}" width="${dx*.6}" height="${base-sy(v)}" opacity=".63"/>`;
    else if(v!=null){
      trace+=(rows[i-1]?.[metric]!=null?"L":"M")+x(i)+" "+sy(v);
      html+=`<circle cx="${x(i)}" cy="${sy(v)}" r="1.6" fill="var(--blue)"/>`;
    }
    html+="</g>";
  });
  if(trace)html+=`<path d="${trace}" stroke="var(--blue)" stroke-width="1.5" fill="none"/>`;
  if(sub.length)html+=`<text x="${W-2}" y="${bottom+20}" text-anchor="end">${compactNum(upper)}</text>`;
  html+=`<path class="cross" visibility="hidden" stroke-dasharray="3 3" stroke="var(--dim)" fill="none"/>`;
  setHTML(area,`<svg role="img" aria-label="Closed candles · ${indicators[metric]}" viewBox="0 0 ${W} ${H}">${html}</svg>`);
  const cross=area.querySelector(".cross");
  function point(i){
    const b=rows[i];
    values.innerHTML=b.c==null?"Incomplete":`<span>O <b>${price(b.o)}</b></span><span>H <b>${price(b.h)}</b></span><span>L <b>${price(b.l)}</b></span><span>C <b class="${signed(b.c-b.o)}">${price(b.c)}</b></span>`;
    readout.textContent=time(b.t).slice(0,5)+"　"+indicators[metric]+" "+(metric==="ls"?num(b.ls,4):compactNum(b[metric]))+(metric==="v"?" USDT":"");
  }
  area.onpointermove=e=>{
    const rect=area.getBoundingClientRect();
    const i=Math.floor((e.clientX-rect.left)/dx);
    if(i<0||i>=rows.length){area.onpointerleave();return}
    const cy=Math.min(base,Math.max(0,e.clientY-rect.top));
    cross.setAttribute("d",`M${x(i)} 0V${base}M0 ${cy}H${graph}`);cross.setAttribute("visibility","visible");
    point(i);
  };
  area.onpointerleave=()=>{cross.setAttribute("visibility","hidden");point(rows.length-1)};
  point(rows.length-1);
}
function mountPlot(box,period="1h",metric="v"){
  let symbol="",end=0,seq=0,rows=[],lastRequest=0;
  const area=box.querySelector(".bars");
  function redraw(){
    if(rows.length)draw(box,rows,metric);
  }
  const observer=new ResizeObserver(redraw);
  observer.observe(area);
  function showMessage(msg){
    rows=[];area._html=null;area.textContent=msg;area.onpointermove=area.onpointerleave=null;
    box.querySelector(".values").textContent="";box.querySelector(".readout").textContent="";
  }
  async function update(s,t,force=false){
    if(!force&&symbol===s&&end===t&&(Date.now()-lastRequest<15000||area.matches(":hover")&&rows.length))return;
    if(force||s!==symbol||t!==end)showMessage("Loading…");
    symbol=s;end=t;lastRequest=Date.now();
    const key=++seq;
    if(!symbol){showMessage("Awaiting feed");return}
    box.querySelectorAll("button").forEach(b=>{
      b.disabled=period==="1m"&&!!b.dataset.metric&&b.dataset.metric!=="v";
      b.setAttribute("aria-pressed",b.dataset.period===period||b.dataset.metric===metric);
      b.title=b.disabled?"Available from 5m":"";
    });
    try{
      const res=await fetch("/api/bars/"+encodeURIComponent(symbol)+"?interval="+period+(end?"&end="+end:""),{signal:AbortSignal.timeout(7000)});
      if(!res.ok)throw Error();
      const result=await res.json();
      if(key!==seq||!box.isConnected)return;
      rows=result;redraw();
    }catch{if(key===seq)showMessage("No complete bars yet")}
  }
  box.onclick=e=>{
    const b=e.target.closest("button");if(!b||b.disabled)return;
    if(box.id==="sidePlot")fixed=true;
    if(b.dataset.period)period=b.dataset.period;
    if(b.dataset.metric)metric=b.dataset.metric;
    if(period==="1m")metric="v";
    update(symbol,end,true);
  };
  return {update,settings:()=>[period,metric],destroy:()=>{observer.disconnect();seq++}};
}

el("inspect").innerHTML='<div id="quote"></div>'+chartShell("sidePlot")+'<div id="checks"></div>';
const sidePlot=mountPlot(el("sidePlot"));
let modalPlot;
function bigChart(s,c){
  modalPlot?.destroy();
  modalPlot=mountPlot(el("largePlot"),...sidePlot.settings());
  modalPlot.update(s,c.live?0:c.time);
}
dialog.addEventListener("close",()=>{modalPlot?.destroy();modalPlot=null});
function inspect(x){
  const c=x?.[mode],quote=el("quote"),checks=el("checks");
  if(!c){
    setHTML(quote,'<div class="empty">No market selected</div>');
    el("sidePlot").hidden=true;setHTML(checks,"");return;
  }
  el("sidePlot").hidden=false;
  if(!quote.matches(":active"))setHTML(quote,`<div class="row"><h2>${token(x.symbol)} <small>/ USDT</small> ${star(x)}</h2>
    <span class="stage">${stage(c)}</span><button id="expand" class="icon" title="Expand chart" aria-label="Expand chart">${svg("M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5")}</button></div>
    <div class="quoteLine"><strong class="price">${price(c.last)}</strong><span class="${signed(c.price)}">${pct(c.price)}</span><small>1H</small><time>${time(c.updated)}</time></div>`);
  sidePlot.update(x.symbol,c.live?0:c.time);
  const pass=Object.values(c.checks).filter(Boolean).length;
  const gates=[["price","1H Price",pct(c.price),"> 0%"],["oi","OI · 2H",pct(c.oi),"> 2%"],["ls","Global L/S",num(c.ls,4),"≤ 0.90"]];
  if(!checks.matches(":active"))setHTML(checks,`<div class="row"><h2>Signal checks　<span class="accent">${pass} / 3</span></h2><button id="why">${c.live?"Evidence":"Replay"} ↗</button></div>
    ${gates.map(([k,n,v,t])=>`<div class="gate"><span class="test ${c.checks[k]?"pass":""}">${c.checks[k]==null?"?":c.checks[k]?"✓":""}</span><span>${n}</span><b>${v}</b><small>${t}</small></div>`).join("")}
    <div class="caption"><span>Funding　${x.funding?num(x.funding.rate,4)+"%":"—"}</span><span>Coverage ${c.coverage}%</span></div>`);
}
function updateDesk(items,all){
  const table=layout==="table",label=table?"Cards":"Table";
  const button=el("layout");
  button.title=label;button.setAttribute("aria-label",label);
  setHTML(button,svg(table?"M3 3h5v5H3zM12 3h5v5h-5zM3 12h5v5H3zM12 12h5v5h-5z":"M2 4h16M2 10h16M2 16h16"));
  el("cards").classList.toggle("listing",table);
  el("heads").hidden=!table;
  visible=items;
  if(!all.some(x=>x.symbol===selected)||(!fixed&&!el("inspect").matches(":hover")))selected=items[0]?.symbol||"";
  if(!selected&&items.length)selected=items[0].symbol;
  inspect(all.find(x=>x.symbol===selected));
  const markup=table?buildTable(items):items.map(card).join("");
  return items.length?markup:'<div class="empty">No matching contracts</div>';
}
function resetPage(){
  page=0;fixed=false;el("cards").scrollTop=0;render();
}
el("layout").onclick=()=>{layout=layout==="table"?"cards":"table";localStorage.setItem("sr-view",layout);el("cards").scrollTop=0;render()};
el("heads").onclick=e=>{
  const key=e.target.closest("[data-sort]")?.dataset.sort;if(!key)return;
  descending=el("sort").value===key?!descending:key!=="symbol";
  el("sort").value=key;resetPage();
};
el("scopes").onclick=e=>{
  const value=e.target.closest("[data-scope]")?.dataset.scope;if(!value)return;
  scope=value;resetPage();
};
el("inspect").onclick=e=>{if(e.target.closest("#why,#expand"))detail(selected)};
document.addEventListener("click",e=>{
  const key=e.target.closest("[data-star]")?.dataset.star;
  if(key){
    const x=data.cards.find(i=>i.symbol===key);
    if(!x)return;
    custom[key]=!watched(x);
    localStorage.setItem("sr-watch-v4",JSON.stringify(custom));render();return;
  }
  const n=e.target.closest("[data-asset],[data-open]");
  if(n){const s=n.dataset.asset||n.dataset.open;choose(s);detail(s)}
});
el("events").onclick=e=>{
  const n=e.target.closest("[data-jump]");
  if(n&&data.cards.some(x=>x.symbol===n.dataset.jump)){
    mode=n.dataset.mode;syncMode();choose(n.dataset.jump,true);detail(n.dataset.jump);
  }
};
document.addEventListener("keydown",e=>{
  if(dialog.open||e.metaKey||e.ctrlKey||e.target.matches("input,select,textarea"))return;
  if(e.key==="/"){e.preventDefault();el("search").focus();return}
  if(layout!=="table"||!visible.length||!["ArrowDown","ArrowUp"].includes(e.key))return;
  e.preventDefault();
  const i=visible.findIndex(x=>x.symbol===selected);
  choose(visible[Math.max(0,Math.min(visible.length-1,i+(e.key==="ArrowDown"?1:-1)))].symbol);
  document.querySelector(".entry.chosen")?.scrollIntoView({block:"nearest"});
});
