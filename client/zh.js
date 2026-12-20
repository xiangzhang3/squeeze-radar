"use strict";
const el=id=>document.getElementById(id);
const num=(n,d=2)=>n==null?"—":Number(n).toFixed(d);
const pct=n=>n==null?"—":(n>0?"+":"")+num(n)+"%";
const price=n=>n==null?"—":Number(n).toLocaleString("en-US",{maximumSignificantDigits:7});
const time=t=>t?new Date(t).toLocaleTimeString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false}):"—";
const esc=s=>String(s).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[ch]);
const labels={price:"小时价涨",oi:"数量 OI 增幅 > 2%",ls:"全球多空比 ≤ 0.90",volume:"成交额 ≥ 2 倍",breakout:"突破 20H 高点",identity:"合约身份",speed1:"1 分钟急涨",speed5:"5 分钟急涨",speed15:"15 分钟急涨",surge:"分钟放量"};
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
el("rules").onclick=()=>show("异动与点火规则",`
<p>弹窗仅用于突破且增仓、5 分钟涨超 5%、2H 数量 OI 增幅达到 10%、急涨放量或首次收盘确认。同合约同阶段 30 分钟内合并。扩展数据不参与评分。</p>
<p><b>盘中未确认</b>　实时观察突破此前 20 根完整小时线最高价、2H 数量 OI 增幅首次超过 2%、短时急涨和放量。价格和 OI 独立触发，无需等三件套齐全。</p>
<p><b>单币涨速</b>　1、5、15 分钟涨幅分别以 1%、2%、3.5% 为门槛下限，取该币此前不重叠窗口涨幅的中位数加 4 倍稳健标准差与下限中的较大值。5 分钟涨超 5% 可独立触发。至少 30 个样本才启用自适应线。</p>
<p><b>放量</b>　最新完整 1 分钟成交额达到前 20 分钟均额的 3 倍且该分钟涨幅 ≥ 0.5%。短时提醒每项冷却 10 分钟，前高和 OI 同项每小时最多一次。持续达标不重复弹出。</p>
<p><b>收盘确认</b>　完整 1H 价涨、数量 OI 两小时增幅 &gt; 2%、全球账户多空比 ≤ 0.90。缺关键数据时显示待核。盘中量比按本小时累计额对比完整小时均额。</p>
<p><b>试验排序分 example-1</b>　小时价涨 15、OI 30、全球多空比 15、成交额 ≥ 前 20 小时均额的 2 倍 20、突破前高 20。只用于排序。缺项时不归一化。</p>`);
function chart(c){
  const a=c.points, valid=a.filter(x=>x!=null);
  if(valid.length<2)return "";
  const lo=Math.min(...valid),hi=Math.max(...valid);
  const line=a.map((x,i)=>x==null?"":(i&&a[i-1]!=null?"L":"M")+(i*8)+" "+(39-35*(x-lo)/(hi-lo||1))).join(" ");
  return `<svg class="chart" viewBox="0 0 160 44" role="img" aria-label="最近 20 小时价格走势"><path d="M0 22H160" stroke="var(--line)" stroke-dasharray="3 4"/><path d="${line}" stroke="${valid.at(-1)===valid[0]?"var(--dim)":valid.at(-1)>valid[0]?"var(--rise)":"var(--fall)"}" stroke-width="1.9" fill="none" stroke-linejoin="round"/></svg>`;
}
const metric=(label,value,test)=>`<div class="metric"><small>${label}</small><strong class="${test==null?"dim":test?"accent":""}">${value}</strong></div>`;
function stage(c){
  if(!c)return "等待收盘数据";
  if(c.live)return c.updated?"盘中未确认":"等待行情";
  return {UNKNOWN:"数据待核",TRIGGERED:"收盘点火",NOT_TRIGGERED:"未点火"}[c.status];
}
function card(x){
  const c=x[mode], symbol=x.symbol.replace(/USDT$/,"");
  if(!c)return `<article><h3>${esc(symbol)}</h3><p>正在补采完整小时线…</p></article>`;
  const active=c.status==="TRIGGERED"||(c.live&&(c.fast.length||c.breakout||c.checks.oi));
  const info=c.high && c.peak>c.high && c.breakout===false?tr("Below breakout","跌回前高下方"):list([...(c.fast||[]),...c.reasons]);
  const missing=c.missing.length?" · 待核 "+list(c.missing):"";
  return `<article data-open="${esc(x.symbol)}" class="${active?"active":""}">
  <div class="row"><div><h3>${star(x)}${esc(symbol)}<small>/ USDT</small></h3><span class="pill ${c.live?"dim":active?"accent":"dim"}">${stage(c)}</span></div><div style="text-align:right"><div class="score">${c.score??"—"}<small> / 100</small></div><small>${c.live?"盘中排序":"收盘排序"} · 覆盖 ${c.coverage}%</small></div></div>
  <div class="row"><span class="price">${price(c.last)}</span>${chart(c)}</div>
  <div class="grid">${metric(c.live?"本小时涨幅":"1H 涨幅",pct(c.price),c.checks.price)}${metric("数量 OI · 2H",pct(c.oi),c.checks.oi)}${metric("全球账户比",num(c.ls,4),c.checks.ls)}</div>
  ${c.live?`<div class="fast">${[1,5,15].map(n=>`<div><small>${n}m</small><b class="${c.fast.includes("speed"+n)?"gold":""}">${pct(c.rates[n])}</b></div>`).join("")}</div>`:""}
  ${c.live?`<p class="dim">当前费率 ${x.funding?num(x.funding.rate,4)+"%":"—"} · ${time(x.funding?.time)}　LS 前一小时 ${num(c.previous_ls,4)}</p>`:`<p class="dim">小时成交额倍数 ${num(c.volume)}　前 20H 高点 ${price(c.high)}</p>`}
  <p class="reason">${info||"暂无达标项"}${missing}</p>
  <div class="scores"><small>行情 ${time(c.updated)} · OI ${c.oi==null?"—":time(c.end)}</small><button data-symbol="${esc(x.symbol)}">${c.live?"查看依据":"收盘复算"} ↗</button></div></article>`;
}
function detail(s,packet=null){
  const c=packet?.card||data?.cards.find(x=>x.symbol===s)?.[mode];if(!c)return;
  const rows=[["price","价涨",pct(c.price),15],["oi","数量 OI · 2H",pct(c.oi),30],["ls","全球账户比",num(c.ls,4),15],["volume","小时成交额倍数",num(c.volume),20],["breakout","此前 20H 高点",price(c.high),20]];
  const rates=c.live?`<p><b>盘中涨速与单币门槛</b>　${[1,5,15].map(n=>n+"m "+pct(c.rates[n])+" / "+(c.limits[n]==null?"待核":num(c.limits[n])+"%")).join("　")}。5 分钟涨超 5% 另行触发。分钟成交额倍数 ${num(c.surge)}。</p>`:"";
  show(s+" · "+stage(c),`${snapshotHeader(c,packet)}${chartShell("largePlot")}${fieldPanel(c,packet)}<p>北京时间 ${time(c.updated)}　覆盖 ${c.coverage}%　排序 ${c.score??"—"} / 100</p>
  <table><tr><th>分项</th><th>观测值</th><th>得分</th></tr>${rows.map(([key,label,val,points])=>`<tr><td>${label}</td><td>${val}</td><td>${c.parts[key]??"—"} / ${points}</td></tr>`).join("")}</table>
  <p>开盘 ${price(c.start)} → ${price(c.last)}　数量 OI ${price(c.oi0)} → ${price(c.oi1)}　端点 ${time(c.end)}<br>本窗成交额 ${price(c.quote)} USDT　基线 ${price(c.baseline)} USDT</p>
  ${rates}<p><b>支持</b>　${list([...(c.fast||[]),...c.reasons])||"暂无"}<br>未满足　${list(c.against)||"无"}<br>待核　${list(c.missing)||"无"}</p>
  ${c.live?"<p>盘中值随行情变化。当前小时尚未结束，切换至 1H 收盘可核对上一窗原始数据。</p>":'<div id="audit">正在从原始行情复算…</div>'}`);
  bigChart(s,c);
  const audit=el("audit");
  if(!c.live)fetch("/api/evidence/"+encodeURIComponent(s)+"/"+c.time).then(r=>r.json()).then(v=>{
    if(audit===el("audit"))el("audit").innerHTML=`<b>${v.match?"复算一致":"复算有差异，待核"}</b> · ${v.raw.length} 条原始记录<details><summary>来源、时间与原始值</summary><pre>${esc(JSON.stringify(v.raw,null,2))}</pre></details>`;
  }).catch(()=>{if(audit===el("audit"))el("audit").textContent="复算暂不可用"});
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
  setHTML(el("strip"),`<div class="venue"><span>BINANCE</span><b>USDT 永续</b></div>
    <div><span>行情在线</span><b>${stale?"—":online}<small> / ${n||"—"}</small></b></div>
    <div><span>盘中异动</span><b>${stale||!n?"—":moves}</b></div>
    <div class="wide"><span>1H 涨跌分布</span><b>${stale||!n?"—":breadth}</b></div>
    <div><span>收盘可复算</span><b>${ready}<small> / ${n||"—"}</small></b></div>
    <div><span>收盘点火</span><b>${data.cards.some(x=>x.closed)?ignited:"—"}</b></div>`);
}
function render(){
  if(!data)return;
  const online=data.cards.filter(r=>r.live.updated&&r.verified).length;
  const stale=disconnected||!data.time||Math.abs(Date.now()-data.time)>12000;
  const initial=!data.time&&!disconnected;
  el("status").textContent=initial?"正在连接":stale?"数据已过期":online&&online===data.cards.length?"行情在线":"正在同步";
  el("status").className=stale||!online?"warn":"";
  el("clock").textContent=time(data.time)+" UTC+8";
  const warnings=data.cards.filter(x=>x.warnings.length);
  const note=initial?"":stale?"连接中断，暂停更新。卡片仅供回看。":data.error||"";
  el("gaps").textContent=!stale&&warnings.length?`${warnings.length} 个合约待补采`:"";
  el("error").textContent=note;
  el("gaps").title=warnings.slice(0,4).map(x=>x.symbol+" "+x.warnings.join(" ")).join("　");
  summarize(online,stale);
  document.querySelectorAll("[data-scope]").forEach(b=>{
    b.classList.toggle("on",b.dataset.scope===scope);
    b.setAttribute("aria-pressed",b.dataset.scope===scope);
    if(b.dataset.scope==="watch")b.textContent="自选 "+data.cards.filter(watched).length;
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
  const pager=`<span>${filtered.length?page*PAGE_SIZE+1:0}–${Math.min(filtered.length,(page+1)*PAGE_SIZE)}　/　${filtered.length} 个合约</span><button class="icon" id="prev" aria-label="上一页" ${page===0?"disabled":""}>‹</button>${page+1} / ${total}<button class="icon" id="next" aria-label="下一页" ${page===total-1?"disabled":""}>›</button>`;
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
  const logHtml=data.events.map(e=>`<button class="event" data-alert="${esc(e.id)}" data-jump="${esc(e.symbol)}" data-mode="${e.live?"live":"closed"}" title="${esc(e.zh||e.text)}"><time>${time(e.created)}</time><strong>${token(e.symbol)}</strong><span>${esc(e.zh||e.text)}</span><small>${e.live?"未确认":"1H 收盘"}</small></button>`).join("")||'<div class="empty">还没有新提醒</div>';
  if(!el("events").matches(":active"))setHTML(el("events"),logHtml);
  const e=data.events[0];
  if(!/SqueezeRadar(Mac|Windows)/.test(window.navigator.userAgent)&&!stale&&e&&e.id!==lastToast&&e.created>=started&&Date.now()-e.created<15000){
    lastToast=e.id;el("toast").textContent=(e.live?"盘中未确认":"小时收盘")+" · "+e.symbol+" · "+(e.zh||e.text);
    el("toast").hidden=false;clearTimeout(timer);timer=setTimeout(()=>el("toast").hidden=true,7000);
  }
}
function syncMode(){
  el("sort").querySelector("[value=speed]").textContent=mode==="live"?"5m 涨幅":"成交额倍数";
  document.querySelector("#scopes [data-scope=fast]").textContent=mode==="live"?"仅异动":"收盘点火";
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
  }catch{disconnected=true;el("status").textContent="正在重连";}
  try{render();window.refreshMatches?.()}finally{setTimeout(refresh,1800)}
}
window.addEventListener("DOMContentLoaded",refresh);
