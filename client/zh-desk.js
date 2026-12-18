"use strict";
let layout=localStorage.getItem("sr-view")||"table",selected="",visible=[],fixed=false;
let series=[],seriesKey="",lastSeries=0;
const signed=v=>v==null?"dim":v>0?"up":v<0?"down":"";
function lineItem(x){
  const c=x[mode], token=x.symbol.replace(/USDT$/,"");
  const key=esc(x.symbol);
  const reason=!c?"正在补采":!c.live?stage(c):c.fast.length?labels[c.fast[0]]:c.breakout?"突破前高":c.checks.oi?"OI 跳升":c.missing.length?"数据待核":"观察中";
  return `<button class="asset ${x.symbol===selected?"chosen":""}" data-asset="${key}" aria-pressed="${x.symbol===selected}">
    <span class="ticker">${x.watch?'<i>★</i>':""}${esc(token)}<small>${reason}</small></span>
    <span class="tiny">${c?chart(c):""}</span>
    <span>${price(c?.last)}<small class="${signed(c?.price)}">${pct(c?.price)}</small></span>
    <span class="${signed(c?.live?c.rates[5]:c?.volume)}">${c?.live?pct(c.rates[5]):c?.volume!=null?num(c.volume)+"×":"—"}</span>
    <span class="${signed(c?.oi)}">${pct(c?.oi)}</span>
    <span class="${c?.checks.ls?"up":""}">${num(c?.ls,3)}</span>
    <span class="badge">${c?.score??"—"}<b style="width:${c?.score??0}%"></b></span></button>`;
}
function buildTable(items){
  return `<div class="asset heads"><span>合约 / 信号</span><span class="tiny">20H 走势</span><span>价格 / 1H</span>
    <span>${mode==="live"?"5m 涨幅":"成交额倍数"}</span><span>OI / 2H</span><span>多空比</span><span>评分</span></div>`+items.map(lineItem).join("");
}
function choose(symbol,focus=false){
  selected=symbol;fixed=true;
  if(focus){
    el("search").value=symbol;el("scope").value="all";page=0;
    layout="table";
  }
  render();
  if(focus||window.innerWidth<1000)el("inspect").scrollIntoView({block:"nearest",behavior:"smooth"});
}
function plot(seriesData=series,id="candles",label="readout"){
  const area=el(id);const series=seriesData;
  if(!area)return;
  const valid=series.filter(b=>b.c!=null);
  if(valid.length<2){area.textContent="等待完整小时数据";return}
  const hi=Math.max(...valid.map(b=>b.h)),lo=Math.min(...valid.map(b=>b.l));
  const y=p=>12+109*(hi-p)/(hi-lo||1),top=Math.max(...valid.map(b=>b.v),1);
  const w=330/series.length;
  const grid=[hi,(hi+lo)/2,lo].map(v=>`<path d="M0 ${y(v)}H334" stroke="#2d3b48" stroke-dasharray="3 3"/><text x="338" y="${y(v)+3}">${price(v)}</text>`).join("");
  area.innerHTML=`<svg viewBox="0 0 420 179" aria-label="小时 K 线和成交额">${grid}`+series.map((b,i)=>{
    if(!b.c)return "";
    const x=(i+.5)*w,color=b.c>=b.o?"#60dfb3":"#ff8e86",a=y(b.o),z=y(b.c),vol=b.v/top*28;
    return `<g fill="${color}"><path stroke="${color}" d="M${x} ${y(b.h)}V${y(b.l)}"/><rect x="${x-w*.31}" y="${Math.min(a,z)}" width="${w*.62}" height="${Math.max(1,Math.abs(a-z))}"/><rect x="${x-w*.31}" y="${157-vol}" width="${w*.62}" height="${vol}" opacity=".5"/><rect class="hoverbar" data-index="${i}" x="${x-w/2}" width="${w}" height="158" fill="transparent"/></g>`+(i%6===0?`<text x="${i*w}" y="172">${time(b.t).slice(0,5)}</text>`:"");
  }).join("")+"</svg>";
  area.onmousemove=e=>{
    const b=series[e.target.dataset.index];if(b)el(label).textContent=time(b.t).slice(0,5)+"  O "+price(b.o)+"  H "+price(b.h)+"  L "+price(b.l)+"  C "+price(b.c)+"  Vol "+price(b.v)+" USDT";
  };
}
async function loadChart(s){
  if(seriesKey===s&&Date.now()-lastSeries<10000){plot();return}
  const changed=seriesKey!==s;seriesKey=s;lastSeries=Date.now();if(changed)series=[];
  try{
    const r=await fetch("/api/bars/"+encodeURIComponent(s));
    if(!r.ok)throw Error();
    const rows=await r.json();if(seriesKey!==s)return;
    series=rows;plot();
  }catch{if(el("candles"))el("candles").textContent="正在补采";}
}
function inspect(x){
  const box=el("inspect"),c=x?.[mode];
  if(!c){box.innerHTML='<div class="empty">等待符合条件的行情</div>';return}
  if(box.matches(":hover")&&box.dataset.key===x.symbol+mode&&box.querySelector(".hoverbar:hover"))return;
  if(box.matches(":active"))return;
  box.dataset.key=x.symbol+mode;
  const pass=Object.values(c.checks).filter(Boolean).length;
  const gates=[["price","1H 价格",pct(c.price),"> 0%"],["oi","数量 OI · 2H",pct(c.oi),"> 2%"],["ls","全球账户比",num(c.ls,4),"≤ 0.90"]];
  box.innerHTML=`<div class="row"><h2>${esc(x.symbol.replace(/USDT$/,""))} <small>/ USDT</small></h2><span class="pill ${c.live?"gold":"up"}">${stage(c)}</span></div>
  <div class="row"><strong class="price">${price(c.last)}</strong><span class="${signed(c.price)}">${pct(c.price)} · 1H</span><small>覆盖 ${c.coverage}%</small></div>
  <div id="readout" class="dim">已收盘 · 1H K 线与成交额　悬停查看 OHLC</div><div id="candles"></div>
  <div class="row"><b>点火条件</b><small>${pass} / 3　${c.live?"盘中未确认":"收盘判定"}</small></div>
  ${gates.map(([k,n,v,t])=>`<div class="gate"><span class="${c.checks[k]?"up":"dim"}">${c.checks[k]==null?"?":c.checks[k]?"✓":"○"}</span><span>${n}</span><b>${v}</b><small>${t}</small></div>`).join("")}
  <div class="caption">当前费率 ${x.funding?num(x.funding.rate,4)+"%":"—"} · ${time(x.funding?.time)}　独立观察</div>
  <p>${list([...(c.fast||[]),...c.reasons])||"暂无达标项"}</p>
  <div class="row"><small>行情 ${time(c.updated)} · OI ${time(c.oi!=null?c.end:0)}</small><button id="why">${c.live?"查看依据":"收盘复算"} ↗</button></div>`;
  el("why").onclick=()=>detail(x.symbol);
  loadChart(x.symbol);
}
function updateDesk(items,all){
  const table=layout==="table";
  el("layout").textContent=table?"卡片视图":"排行视图";
  el("cards").classList.toggle("listing",table);
  document.querySelector(".layout").classList.toggle("split",table);
  el("inspect").hidden=!table;
  visible=items;
  if(!fixed||!all.some(x=>x.symbol===selected))selected=items[0]?.symbol||"";
  if(table)inspect(all.find(x=>x.symbol===selected));
  return items.length?(table?buildTable(items):items.map(card).join("")):'<div class="empty">当前没有匹配的合约</div>';
}
el("layout").onclick=()=>{layout=layout==="table"?"cards":"table";localStorage.setItem("sr-view",layout);render()};
el("cards").addEventListener("click",e=>{const n=e.target.closest("[data-asset]");if(n){choose(n.dataset.asset);detail(n.dataset.asset)}});
el("events").onclick=e=>{const n=e.target.closest("[data-jump]");if(n){choose(n.dataset.jump,true);detail(n.dataset.jump)}};
document.addEventListener("keydown",e=>{
  if(dialog.open||e.metaKey||e.ctrlKey||e.target.matches("input,select,textarea"))return;
  if(e.key==="/"){e.preventDefault();el("search").focus();return}
  if(layout!=="table"||!visible.length||!["ArrowDown","ArrowUp"].includes(e.key))return;
  e.preventDefault();
  const i=visible.findIndex(x=>x.symbol===selected);
  choose(visible[Math.max(0,Math.min(visible.length-1,i+(e.key==="ArrowDown"?1:-1)))].symbol);
});

function bigChart(s,c){
  let sequence=0;
  const controls=el("intervals"),box=el("bigbars");
  async function change(period){
    const key=++sequence;
    controls.querySelectorAll("button").forEach(b=>b.classList.toggle("current",b.dataset.period===period));
    box.textContent="正在加载…";el("values").textContent="";
    try{
      const path="/api/bars/"+encodeURIComponent(s)+"?interval="+period+(c.live?"":"&end="+c.time);
      const res=await fetch(path,{signal:AbortSignal.timeout(7000)});
      if(!res.ok)throw Error();
      const rows=await res.json();
      if(key!==sequence||box!==el("bigbars"))return;
      plot(rows,"bigbars","values");
      const last=rows.filter(b=>b.c!=null).at(-1);
      if(last)el("values").textContent=time(last.t)+"  O "+price(last.o)+"  H "+price(last.h)+"  L "+price(last.l)+"  C "+price(last.c)+"  Vol "+price(last.v)+" USDT";
    }catch{if(key===sequence)box.textContent="该周期暂无完整数据"}
  }
  controls.onclick=e=>{if(e.target.dataset.period)change(e.target.dataset.period)};
  change("1h");
}
