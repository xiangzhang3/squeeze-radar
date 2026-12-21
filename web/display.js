"use strict";
const $=id=>document.getElementById(id);
const zh=new URLSearchParams(location.search).get("lang")==="zh";
const tr=(en,cn)=>zh?cn:en;
document.documentElement.lang=tr("en","zh-CN");
const lang={live:["Market radar","行情雷达"],closed:["1H close","1H 收盘"],downloads:["Downloads","下载与统计"],
  contracts:["Binance USDT perpetuals","币安 USDT 永续合约"],all:["All markets","全部"],watch:["Watchlist","自选"],
  movers:["Moves","异动"],rules:["Signal rules","信号规则"],refresh:["Refresh","刷新统计"],
  note:["Web · For research only. Keep the desktop app running for background alerts.","网页版 · 仅供研究。后台提醒请保持桌面端运行。"]};
document.querySelectorAll("[data-t]").forEach(e=>e.textContent=tr(...lang[e.dataset.t]));
$("find").placeholder=tr("Search markets","搜索合约");
$("find").setAttribute("aria-label",$("find").placeholder);
$("language").textContent=tr("中文","EN");
$("language").onclick=()=>{const u=new URL(location.href);u.searchParams.set("lang",tr("zh","en"));location.href=u.href;};
const esc=s=>String(s).replace(/[&"'<>]/g,x=>({"&":"&amp;","'":"&#39;",'"':"&quot;","<":"&lt;",">":"&gt;"})[x]);
const n=(q,d=2)=>q==null||!Number.isFinite(q)?"—":q.toLocaleString("en-US",{minimumFractionDigits:d,maximumFractionDigits:d});
const price=q=>q==null?"—":q.toLocaleString("en-US",{maximumSignificantDigits:7});
const percent=(q,d=2)=>q==null?"—":(q>0?"+":"")+n(q,q!==0&&Math.abs(q)<.005?Math.max(4,d):d)+"%";
const compact=q=>q==null?"—":q>=1e9?n(q/1e9)+"B":q>=1e6?n(q/1e6)+"M":q>=1e3?n(q/1e3)+"K":price(q);
const sign=q=>q==null?"":q>0?"pos":q<0?"neg":"";
const dt=(ts,start=5,end=16)=>ts?new Date(ts+28800000).toISOString().replace("T"," ").slice(start,end):"—";
const asset=s=>esc(s.replace(/USDT$/,""));
function html(node,markup){
  if(node._cache!==markup){node.innerHTML=markup;node._cache=markup;}
}
function star(s){
  return `<button class="star" data-star="${esc(s)}" aria-label="${tr("Watch","自选")} ${esc(s)}" aria-pressed="${stars.has(s)}"><svg viewBox="0 0 24 24"><path d="m12 2 3.18 6.57L22.4 9.6l-5.23 5.1 1.24 7.21L12 18.52l-6.47 3.39 1.25-7.21L1.55 9.6l7.25-1.03Z"/></svg></button>`;
}
let stars=new Set(PRIORITY);
try{const saved=JSON.parse(localStorage.getItem("sr-web-watch"));if(Array.isArray(saved))stars=new Set(saved);}catch{}
let page=0,visible=[],selected="",filter="all",sort="flow",asc=false,frame="1h",view="live",panel=false;
let totalPages=1,menuRows=[],graphKey="",graphBars=[];
const perPage=30;
const fields=()=>[
  ["symbol",tr("Contract","合约")],["trend",tr("20H trend","20H 走势")],
  ["price",isClose()?tr("Close","收盘价"):tr("Last","最新价")],["delta","1H %"],["interest","OI 2H"],
  ["ratio",tr("L/S","多空比")],["points",tr("Score","评分")]
];
const isClose=()=>historyMode||view==="closed";
const stamp=t=>dt(t,11,19);
function trend(values){
  if(!values.every(Boolean))return "—";
  const lo=Math.min(...values),hi=Math.max(...values);
  const line=values.map((v,i)=>n(100*i/(values.length-1),1)+","+n(26-22*(v-lo)/(hi-lo||1),1)).join(" ");
  return `<svg class="spark ${sign(values.at(-1)-values[0])}" viewBox="0 0 100 30" aria-hidden="true"><polyline points="${line}"/></svg>`;
}
function row({r,c}){
  const s=esc(r.symbol),values=c.prior.map(b=>b?.[4]).concat(c.price);
  return `<div class="line ${selected===s?"picked":""}">${star(s)}
  <button class="trade" data-symbol="${s}" aria-pressed="${selected===s}">
    <span class="name">${asset(s)}${c.signal?'<i class="dot"></i>':""}<small>${compact(r.turnover)}</small></span>
    <span class="trend">${trend(values)}</span><span>${price(c.price)}</span>
    <span class="${sign(c.delta)}">${percent(c.delta)}</span><span class="${sign(c.interest)}">${percent(c.interest)}</span>
    <span class="ratio">${n(c.ratio,3)}</span><span class="points">${c.points??"—"}<i style="--size:${c.points||0}%"></i></span>
  </button></div>`;
}
function summary(all){
  const scored=all.filter(x=>x.c.points!=null).length;
  const direction=all.filter(x=>x.c.delta!=null);
  const up=direction.filter(x=>x.c.delta>0).length,down=direction.filter(x=>x.c.delta<0).length;
  const hits=all.filter(x=>x.c.signal).length;
  const stat=(s,value,sub="")=>`<div><small>${s}</small><b>${value}${sub}</b></div>`;
  html($("overview"),stat(tr("Contracts","合约数量"),all.length||"—")+
   stat(tr("1H up / down","1H 上涨 / 下跌"),direction.length?`<em class="pos">${up}</em><i class="split"><i style="width:${100*up/(up+down||1)}%"></i></i><em class="neg">${down}</em>`:"—")+
   stat(tr("Scores ready","评分已就绪"),all.length?scored:"—",all.length?`<small> / ${all.length}</small>`:"")+
   stat(isClose()?tr("Confirmed","收盘确认"):tr("Active moves","盘中异动"),direction.length?hits:"—"));
}
function render(){
  if(!active)return;
  const t=historyMode?sampleEnd:now();
  const delayed=lastQuote&&t-lastQuote>90000;
  const mode=historyMode?tr("Historical sample","历史样本"):delayed?tr("Delayed","已延迟"):!lastQuote?tr("Connecting","连接中"):tr("Live","行情在线");
  $("state").className=historyMode||delayed?"warn":"";
  $("state").textContent=mode;
  $("stamp").textContent=(historyMode?dt(t):!lastQuote?"":stamp(lastQuote))+" UTC+8";
  const notice=historyMode?tr("Live feed unavailable. Showing 30 archived 1H closes from ","行情暂不可用，以下仅展示 30 个合约的历史收盘样本，收盘时间为 ")+dt(t,0)+" UTC+8":
    pausedUntil>Date.now()?tr("Rate limit reached. Requests will resume automatically.","请求已限流，稍后将自动恢复。"):
    delayed||unavailable?tr("Cannot refresh the feed. Check the timestamps. Retrying…","行情刷新失败，请留意时间。正在重新连接…"):
    errors>4?tr("Some market fields are unavailable. Missing values stay blank.","部分指标暂时无法读取，缺失项保留为空。"):"";
  $("notice").hidden=!notice;$("notice").textContent=notice;
  $("retry").disabled=connecting;
  const all=Array.from(universe.values(),r=>({r,c:scan(r,t,isClose())}));
  summary(all);
  const query=normalizePair($("find").value);
  const rows=all.filter(({r,c})=>normalizePair(r.symbol).includes(query)&&
    (filter==="all"||filter==="star"&&stars.has(r.symbol)||filter==="move"&&c.signal));
  const priority=s=>!query?0:s===query||s===query+"USDT"?0:s.startsWith(query)?1:2;
  function val(x){return sort==="symbol"?x.r.symbol:sort==="flow"?x.r.turnover:x.c[sort];}
  rows.sort((a,b)=>{
    const match=priority(a.r.symbol)-priority(b.r.symbol);
    if(match)return match;
    const x=val(a),y=val(b);
    if(x==null||y==null)return Number(x==null)-Number(y==null);
    return (asc?1:-1)*(typeof x==="string"?x.localeCompare(y):x-y);
  });
  totalPages=Math.max(1,Math.ceil(rows.length/perPage));page=Math.min(page,totalPages-1);
  menuRows=rows.slice(page*perPage,page*perPage+perPage);
  visible=menuRows.map(x=>x.r.symbol);
  if(!selected||!universe.has(selected))selected=visible[0]||"";
  document.querySelectorAll("[data-filter]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.filter===filter));
  document.querySelector('[data-filter="move"]').textContent=isClose()?tr("Confirmed","已确认"):tr("Moves","异动");
  html($("cols"),`<span></span>`+fields().map(([k,v])=>k==="trend"?`<span class="trend">${v}</span>`:
    `<button class="${k} ${sort===k?"blue":""}" data-sort="${k}">${v}${sort===k?(asc?" ↑":" ↓"):""}</button>`).join(""));
  const empty=!all.length?tr("Loading Binance markets…","正在读取币安合约…"):query?tr("No matching contracts","没有匹配的合约"):
    filter==="star"?tr("Select a star to save a market.","点击合约旁的星标即可加入自选。"):tr("No signals in checked markets yet.","已检查的合约中暂未发现信号。");
  if(!$("rows").matches(":active")){
    const focused=document.activeElement.dataset;
    html($("rows"),menuRows.map(row).join("")||`<div class="empty">${empty}</div>`);
    if(focused.symbol||focused.star)$("rows").querySelector(focused.symbol?`[data-symbol="${focused.symbol}"]`:`[data-star="${focused.star}"]`)?.focus({preventScroll:true});
  }
  $("count").textContent=rows.length?`${page*perPage+1}–${page*perPage+menuRows.length} / ${rows.length}`:"0";
  $("page").textContent=`${page+1} / ${totalPages}`;$("prev").disabled=!page;$("next").disabled=page>=totalPages-1;
  const chosen=all.find(x=>x.r.symbol===selected);
  if(chosen)detail(chosen.r,chosen.c,t);
}
function draw(r,t){
  const period=step[frame],end=floorTime(isClose()?floorTime(t,H):t,period);
  const source=r[props[frame]]||[], map=new Map(source.map(b=>[b[0],b]));
  const bars=Array.from({length:24},(_,i)=>map.get(end-(24-i)*period));
  const key=[r.symbol,frame,end,$("chart").clientWidth,source.at(-1)?.[0],map.size].join("/");
  if(graphKey===key)return;
  graphKey=key;graphBars=bars;
  $("chart").onpointermove=$("chart").onpointerleave=null;
  const good=bars.filter(Boolean);
  $("barsTitle").textContent=tr("Closed bars","已收盘")+" · UTC+8";
  if(!good.length){html($("chart"),`<div class="empty">${tr("Awaiting candles","等待 K 线数据")}</div>`);return;}
  const width=Math.max(265,$("chart").clientWidth-1),w=width-73,dx=w/24;
  const lo=Math.min(...good.map(b=>b[3])),hi=Math.max(...good.map(b=>b[2])),max=Math.max(1,...good.map(b=>b[5]));
  const y=v=>14+134*(hi-v)/(hi-lo||1);
  const digits=Math.max(0,Math.min(10,Math.ceil(-Math.log10((hi-lo||1)/3))+1));
  let body="";
  for(let i=0;i<4;i++){
    const v=hi-i*(hi-lo)/3;
    body+=`<path d="M0 ${y(v)}H${w}" stroke="var(--line)" stroke-dasharray="3 3"/><text x="${width-1}" y="${y(v)+4}" text-anchor="end">${n(v,digits)}</text>`;
  }
  for(let i=0;i<24;i++){
    const b=bars[i],x=dx*(i+.5);
    if(i%6===0)body+=`<text x="${x-3}" y="213">${dt(end-(24-i)*period,11)}</text>`;
    if(!b)continue;
    const v=33*b[5]/max;
    body+=`<g class="${sign(b[4]-b[1])}" fill="currentColor"><path stroke="currentColor" stroke-width="1.3" d="M${x} ${y(b[2])}V${y(b[3])}"/><rect x="${x-dx*.32}" y="${Math.min(y(b[1]),y(b[4]))}" width="${dx*.64}" height="${Math.max(1,Math.abs(y(b[1])-y(b[4])))}"/><rect x="${x-dx*.32}" y="${193-v}" width="${dx*.64}" height="${v}" opacity=".5"/></g>`;
  }
  html($("chart"),`<div id="ohlc"></div><svg viewBox="0 0 ${width} 220" role="img" aria-label="${esc(r.symbol)} ${frame}"><path d="M0 155H${w}" stroke="var(--line)"/>${body}<path id="cursor" stroke="var(--soft)" stroke-dasharray="3 2"/></svg>`);
  const point=(i,hover)=>{
    const b=bars[i];$("ohlc").textContent=b?dt(b[0],11)+"   "+["O","H","L","C"].map((f,j)=>f+" "+price(b[j+1])).join("   "):"—";
    $("cursor").setAttribute("d",hover?`M${dx*(i+.5)} 0v194`:"");
  };
  $("chart").onpointermove=e=>{const rect=$("chart").getBoundingClientRect();point(Math.max(0,Math.min(23,Math.floor((e.clientX-rect.left)*width/rect.width/dx))),true);};
  $("chart").onpointerleave=()=>point(23,false);
  point(23,false);
}
function detail(r,c,t){
  const label=!isClose()?tr("Live · unconfirmed","盘中未确认"):c.confirmed?tr("Confirmed","收盘确认"):
    c.checks.slice(0,3).includes(null)?tr("Incomplete","数据待核"):tr("Not triggered","未点火");
  html($("detailHead"),`<div class="between"><h2>${asset(r.symbol)} <small>/ USDT</small>${star(r.symbol)}</h2>
   <span class="stage">${label}</span><button id="closePanel" aria-label="Close">×</button></div>
   <div class="between"><div class="last">${price(c.price)} <span class="${sign(c.delta)}">${percent(c.delta)} <small>1H</small></span></div>
   <small>${isClose()?dt(c.end):stamp(r.at)}</small></div>`);
  html($("frames"),Object.keys(step).map(k=>`<button data-frame="${k}" aria-pressed="${k===frame}" ${historyMode&&k!=="1h"?"disabled":""}>${k}</button>`).join(""));
  draw(r,t);
  const line=(key,value,cls="")=>`<div><small>${key}</small><b class="${cls}">${value}</b></div>`;
  const names=[tr("Price up","价涨"),"2H OI > 2%",tr("L/S ≤ 0.90","多空比 ≤ 0.90"),tr("Turnover ≥ 2×","成交额 ≥ 2×"),tr("20H breakout","突破 20H 前高")];
  const values=[percent(c.delta),percent(c.interest),n(c.ratio,4),c.volume==null?"—":n(c.volume)+"×",price(c.high)];
  const checks=c.checks.map((test,i)=>`<div class="check"><span class="pass ${test?"met":""}">${test==null?"?":test?"✓":"–"}</span>${names[i]}<b>${values[i]}</b><small>${test==null?"—":test?[15,30,15,20,20][i]:0} / ${[15,30,15,20,20][i]}</small></div>`).join("");
  const fresh=r.ft&&Math.abs(t-r.ft)<120000;
  const basis=fresh?change(r.index,r.mark):null;
  const extra=isClose()?"":line(tr("Funding","资金费率"),fresh?percent(r.funding,4):"—")+line(tr("Mark premium","标记价偏离"),percent(basis,4))
    +line(tr("24H change","24H 涨跌"),percent(r.change),sign(r.change))+line(tr("24H turnover","24H 成交额"),compact(r.turnover));
  html($("evidence"),`<div class="between"><h3>${tr("Signal score","信号评分")}</h3><strong>${c.points??"—"} <small>/ 100</small></strong></div>
    ${checks}<p class="hint">${tr("First 3 checks confirm only at the hourly close.","仅完整 1H 收盘时，前三项全部达标才确认。")}</p>
    <div class="between"><h3>${tr("Market data","行情明细")}</h3><small>OI · ${stamp(c.end)}</small></div>
    <div class="facts">${line(tr("OI · 5m / 15m","持仓变化 5m / 15m"),percent(c.oi5)+" / "+percent(c.oi15))}${line(tr("L/S · prior hour","上小时账户比"),n(c.oldRatio,4))}
    ${historyMode?"":line(tr("5m taker buy","5m 主动买入占比"),c.buyShare==null?"—":n(c.buyShare)+"%")+line(tr("5m net buy · USDT","5m 主动净买入 · USDT"),n(c.net,0),sign(c.net))}
    ${extra}</div>`);
}
function openRow(s){
  if(!universe.has(s))return;
  selected=s;panel=true;document.body.classList.add("panel");$("details").scrollTop=0;
  render();pump();
}
function hidePanel(){panel=false;document.body.classList.remove("panel");}
function reset(){page=0;$("rows").scrollTop=0;render();}
$("find").oninput=()=>{filter="all";reset();};
$("find").onkeydown=e=>{if(e.key==="Enter"&&visible.length){$("find").blur();openRow(visible[0]);}};
$("prev").onclick=()=>{page=Math.max(page-1,0);$("rows").scrollTop=0;render();};
$("next").onclick=()=>{page=Math.min(page+1,totalPages-1);$("rows").scrollTop=0;render();};
$("retry").onclick=()=>connect(true);
document.addEventListener("click",e=>{
  const button=e.target.closest("button");if(!button)return;
  const d=button.dataset;
  if(d.star){
    if(stars.has(d.star))stars.delete(d.star);else stars.add(d.star);
    try{localStorage.setItem("sr-web-watch",JSON.stringify([...stars]));}catch{}
    render();
  }
  if(d.symbol)openRow(d.symbol);
  if(d.filter){filter=d.filter;reset();}
  if(d.frame){frame=d.frame;render();pump();}
  if(d.sort){asc=sort===d.sort?!asc:d.sort==="symbol";sort=d.sort;reset();}
  if(button.id==="closePanel")hidePanel();
});
document.addEventListener("keydown",e=>{
  if(document.querySelector("dialog").open)return;
  if(e.key==="Escape"){if(panel&&innerWidth<=850)hidePanel();else{$("find").value="";reset();}}
  if(active&&((e.key==="/"&&e.target!==$("find"))||((e.ctrlKey||e.metaKey)&&e.key==="k"))){e.preventDefault();hidePanel();$("find").focus();$("find").select();}
});
window.addEventListener("resize",()=>{if(active)render();});
function showReleases(rows,when,backup){
  const latest=rows[0];
  const win=rows.reduce((x,r)=>x+(r.win?.count||0),0),mac=rows.reduce((x,r)=>x+(r.mac?.count||0),0);
  const button=(asset,title)=>asset?`<a class="install" href="${asset.url}"><svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg>${title}</a>`:"";
  const link=a=>a?`<a href="${a.url}">${n(a.count,0)} ↓</a>`:"—";
  const body=rows.map(r=>`<tr><td><a href="${Repo}/releases/tag/${r.tag}">${r.tag} ↗</a><small>${dt(r.at,0)} UTC+8</small></td>
   <td>${link(r.win)}</td><td>${link(r.mac)}</td><td>${r.total}<i class="bar"><i style="width:${r.total*100/Math.max(1,...rows.map(x=>x.total))}%"></i></i></td></tr>`).join("");
  $("releaseContent").innerHTML=`<div class="surface downloadTop"><div><small>${backup===true?tr("Desktop · saved version","桌面版 · 历史快照"):tr("Desktop · background alerts","桌面版 · 后台提醒")}</small><h2>Squeeze Radar ${latest.tag}</h2></div>
   <div class="installers">${button(latest.win,"Windows x64") }${button(latest.mac,"Mac · Apple Silicon")}</div></div>
   <p class="hint">${tr("Windows 10/11 x64 · unsigned. Apple Silicon Mac · macOS 14+ · not notarized. Verify the checksum before installation.","Windows 10/11 x64 安装包未签名。Mac 适用于 Apple 芯片及 macOS 14 以上，未公证。安装前请核对校验值。")}
   <a href="${Repo}${tr("#install","#安装与更新")}">${tr("Install guide ↗","安装说明 ↗")}</a></p>
   <div class="surface breakdown"><div class="between"><h2>${tr("Installer downloads","安装包下载量")}</h2><span class="${backup?"warn":""}">${backup==="repo"?tr("GitHub · last change","仓库统计 · 最近变动"):backup?tr("Saved snapshot","历史快照"):tr("GitHub · checked","GitHub · 查询于")} ${dt(when,0)} UTC+8</span></div>
   <div class="totals"><div><small>${tr("Total downloads","总下载量")}</small><b>${win+mac}</b></div><div><small>Windows</small><b>${win}</b></div><div><small>Mac</small><b>${mac}</b></div></div>
   <table><thead><tr><th>${tr("Version","版本")}</th><th>Windows</th><th>Mac</th><th>${tr("Total","合计")}</th></tr></thead><tbody>${body}</tbody></table>
   <p class="hint">${tr("Select a platform count to download that installer. GitHub counts repeated downloads and updates. Counts cannot identify individual users or installations.","点击平台下的数字可下载该版安装包。统计包含重复下载和自动更新，无法据此推算用户数或实际安装量。")}</p>
   <div class="sources"><a href="${API}" target="_blank" rel="noopener">${tr("GitHub API ↗","原始数据 ↗")}</a><a href="${Repo}/blob/main/CHANGELOG.md" target="_blank" rel="noopener">${tr("Changelog ↗","更新日志 ↗")}</a></div></div>`;
}
async function refresh(){
  if($("refreshReleases").disabled)return;
  $("refreshReleases").disabled=true;
  if(!$("releaseContent").children.length)$("releaseContent").textContent=tr("Checking GitHub…","正在查询 GitHub…");
  try{showReleases(await loadReleases(),Date.now(),false);}
  catch{
    try{const f=await loadReport();showReleases(f.rows,f.changed,"repo");return;}catch{}
    try{const f=await readJSON("./versions.json");showReleases(installers(f.items),f.time,true);}
    catch{$("releaseContent").innerHTML=`<a href="${Repo}/releases">GitHub Releases ↗</a>`;}
  }finally{$("refreshReleases").disabled=false;}
}
$("refreshReleases").onclick=refresh;
$("guide").onclick=()=>{
  $("dialogTitle").textContent=tr(...lang.rules);
  $("help").innerHTML=tr(
    "<p>Live moves flag a price above the prior 20 completed hourly highs, more than 2% growth in 2H quantity OI, or a 5m gain over 5% on the selected market. The web view uses complete minutes for short windows.</p><p>Only a completed hour with a positive return, 2H quantity OI growth above 2% and a global account ratio at or below 0.90 is confirmed. Turnover and breakouts affect ranking only. Missing fields stay blank.</p><p>Prices cover eligible Binance USDT perpetuals. The selected contract and visible rows load first. Counts reflect checked contracts. The number below each ticker is rolling 24H turnover in USDT. Stars stay in this browser. Background monitoring, saved alerts and replay are available on desktop.</p>",
    "<p>盘中异动包括价格突破此前 20 根完整小时线的最高价、2 小时数量 OI 增幅超过 2%，以及所选合约最近 5 根完整分钟线涨超 5%。</p><p>整点收盘时，价格上涨、2 小时数量 OI 增幅超过 2%、全球账户多空比不高于 0.90，三项同时达标才确认。成交额和突破仅影响排序。缺项留空。</p><p>价格覆盖币安在交易的加密资产 USDT 永续合约。优先加载所选标的和当前页指标，统计只计已核验合约。合约名下方为滚动 24 小时成交额，单位 USDT。自选仅存在此浏览器。持续后台监控、历史提醒和复算请使用桌面版。</p>");
  document.querySelector("dialog").showModal();
};
$("dismiss").onclick=()=>document.querySelector("dialog").close();
function route(){
  hidePanel();
  view=["#closed","#downloads"].includes(location.hash)?location.hash.slice(1):"live";
  active=view!=="downloads";$("radar").hidden=!active;$("releases").hidden=active;
  for(const a of $("nav").children)a.setAttribute("aria-current",a.hash==="#"+view?"page":"false");
  document.title=tr(...lang[view])+" · Squeeze Radar";
  window.scrollTo(0,0);
  if(active){reset();connect();}
  else{disconnect();refresh();}
}
window.addEventListener("hashchange",route);
route();
