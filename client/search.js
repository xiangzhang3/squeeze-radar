"use strict";

// Search uses the local contract list only. No query leaves the renderer.
function normalizePair(value) {
  return value.normalize("NFKC").trim().toUpperCase().replace(/[\s_\/-]+/g, "")
    .replace(/\.P$/, "");
}
function matchQuality(symbol, query) {
  if (!query) return 0;
  const pair=normalizePair(symbol), base=pair.replace(/USDT$/,"");
  if (query===pair || query===base) return 0;
  if (base.startsWith(query) || pair.startsWith(query)) return 1;
  if (base.includes(query) || (query.length>1 && pair.includes(query))) return 2;
  return Infinity;
}
function findMarkets(cards, query) {
  return cards.map(x=>({x,order:matchQuality(x.symbol,query)}))
    .filter(r=>Number.isFinite(r.order))
    .sort((a,b)=>a.order-b.order || a.x.symbol.localeCompare(b.x.symbol))
    .map(r=>r.x);
}
if (typeof module!=="undefined") module.exports={normalizePair,matchQuality,findMarkets};
if (typeof document!=="undefined") {
  const input=el("search"), list=el("suggestions"), zh=document.documentElement.lang.startsWith("zh");
  let index=0, choices=[], previous=null;
  function closeList(){
    list.hidden=true;
    input.setAttribute("aria-expanded","false");
    input.removeAttribute("aria-activedescendant");
  }
  function remember(){
    if(!previous)previous={scope,page,selected,fixed,top:el("cards").scrollTop};
  }
  function clear(){
    input.value="";
    closeList();
    if(previous){
      ({scope,page,selected,fixed}=previous);
      const top=previous.top;
      previous=null;
      render();
      el("cards").scrollTop=top;
    }else resetPage();
  }
  function highlight(){
    Array.from(list.querySelectorAll('[role=option]')).forEach((item,i)=>{
      item.setAttribute('aria-selected',i===index);
      if(i===index){
        input.setAttribute("aria-activedescendant",item.id);
        item.scrollIntoView({block:"nearest"});
      }
    });
  }
  function drawMatches(){
    const query=normalizePair(input.value);
    if(document.activeElement!==input || !query || !data)return closeList();
    const current=choices[index]?.symbol;
    const rows=findMarkets(data.cards,query);
    choices=rows.slice(0,6);
    index=Math.max(0,choices.findIndex(x=>x.symbol===current));
    const header=zh?"全市场":"All markets";
    const state=data.cards.length?(zh?"未找到匹配合约":"No matching contracts"):(zh?"正在加载合约…":"Loading markets…");
    const html=choices.map((x,i)=>{
      const c=x[mode];
      return `<div role="option" id="match-${i}" data-pos="${i}"><strong>${token(x.symbol)}<small> / USDT</small></strong><span>${price(c?.last)}</span><span class="${signed(c?.price)}">${pct(c?.price)}</span></div>`;
    }).join("");
    if(list.matches(":active"))return;
    setHTML(list,`<div class="matchTop"><span>${header} · ${rows.length}</span><span>↑ ↓　↵ ${zh?"打开":"Open"}</span></div>`+
      (html||`<div class="noMatch">${state}</div>`));
    list.hidden=false;
    input.setAttribute("aria-expanded","true");
    input.removeAttribute("aria-activedescendant");
    highlight();
  }
  function openChoice(pos){
    const x=choices[pos];
    if(!x)return;
    remember();
    input.value=x.symbol;
    input.blur();
    scope="all";page=0;
    el("cards").scrollTop=0;
    choose(x.symbol);
    if(x[mode]) openMarket(x.symbol);
  }
  input.oninput=()=>{
    index=0;choices=[];
    if(!input.value.trim())return clear();
    remember();resetPage();
    drawMatches();
  };
  input.onfocus=drawMatches;
  input.onblur=closeList;
  list.onmousedown=e=>e.preventDefault();
  list.onclick=e=>{
    const item=e.target.closest("[data-pos]");
    if(item)openChoice(Number(item.dataset.pos));
  };
  input.onkeydown=e=>{
    if(e.isComposing || e.keyCode===229)return;
    if(e.key==="Escape"){e.preventDefault();clear();input.blur();return}
    if(list.hidden || !choices.length)return;
    if(e.key==="Enter"){e.preventDefault();openChoice(index)}
    else if(["ArrowUp","ArrowDown"].includes(e.key)){
      e.preventDefault();
      index=(index+(e.key==="ArrowDown"?1:-1)+choices.length)%choices.length;
      highlight();
    }
  };
  document.addEventListener("keydown",e=>{
    if(!dialog.open && (e.metaKey||e.ctrlKey) && e.key.toLowerCase()==="k"){
      e.preventDefault();input.focus();input.select();
    }
  });
  el("scopes").addEventListener("click",()=>{previous=null});
  window.refreshMatches=drawMatches;
}
