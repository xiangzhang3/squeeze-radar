"use strict";
// A shared URL opens the market, never the visitor's current filter, symbol or hash.
function publicRadarURL(url, chinese) {
  const destination = new URL("./", url);
  if (chinese) destination.searchParams.set("lang", "zh");
  return destination.href;
}
if(typeof module!=="undefined")module.exports={publicRadarURL};
if(typeof document!=="undefined"){
  const home=publicRadarURL(location.href,zh);
  const manifest=document.createElement("link");
  manifest.rel="manifest";
  manifest.href=zh?"./zh.webmanifest":"./en.webmanifest";
  document.head.append(manifest);

  const copyLabel=tr("Copy link","复制链接");
  const shortcut=tr("Save & share","收藏与分享");
  const mac=tr("On a Mac, open the radar in Safari. Choose File → Add to Dock → Add. Requires macOS 14 or later.","在 Mac 上用 Safari 打开行情，选「文件 → 添加到程序坞 → 添加」。适用于 macOS 14 及以上。");
  const note=tr("Keep this window open for live updates. For alerts after closing the window, use the desktop app.","查看实时行情时，请保持页面打开。关窗后仍需提醒，请用桌面版。");
  const open=tr("Open radar","打开行情");
  const docs=tr("https://support.apple.com/en-us/104996","https://support.apple.com/zh-cn/104996");
  const desktopHelp=tr("Mac setup help","Mac 使用说明");
  const label=tr("Web · No install","网页版 · 免安装");
  const icon=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4M7 10H4v11h16V10h-3"/></svg>`;
  $("quick").innerHTML=icon+`<span>${shortcut}</span>`;
  $("quick").setAttribute("aria-label",shortcut);
  $("quick").title=shortcut;
  $("webFirst").innerHTML=`<div class="between">
    <div><h2>${tr("Use the web app","免安装看行情")}</h2><p>${note}</p></div>
    <a class="enter" href="#live">${open} →</a></div>
    <div class="dockTip"><span>${mac}</span> <a href="${docs}" target="_blank" rel="noopener">${tr("Apple guide","Apple 说明")} ↗</a></div>`;

  let installPrompt;
  window.addEventListener("beforeinstallprompt",event=>{
    event.preventDefault();
    installPrompt=event;
  });
  window.addEventListener("appinstalled",()=>{installPrompt=null;});
  $("quick").onclick=()=>{
    $("dialogTitle").textContent=shortcut;
    const install=tr("Add web app","添加网页应用");
    $("help").innerHTML=`<div class="saveTitle"><img width="42" height="42" alt="" src="./radar-192.png"><div><b>Squeeze Radar Web</b><small>${label}</small></div></div>
      <div class="shareField"><input id="publicAddress" aria-label="${tr("Radar link","行情链接")}" readonly><button class="enter" id="copyURL">${copyLabel}</button></div>
      <div id="copyStatus" role="status"></div>
      <p>${mac} <a href="${docs}" target="_blank" rel="noopener">${desktopHelp} ↗</a></p>
      <p class="hint">${note}</p>
      <div class="saveActions">${installPrompt?`<button id="addWeb" class="enter">${install}</button>`:""}
      ${active?"":`<a id="goLive" class="enter" href="#live">${open} →</a>`}</div>`;
    $("publicAddress").value=home;
    $("publicAddress").onclick=()=> $("publicAddress").select();
    $("copyURL").onclick=async()=>{
      try{
        await navigator.clipboard.writeText(home);
        if($("copyStatus"))$("copyStatus").textContent=tr("Radar link copied","已复制行情链接");
      }catch{
        if(!$("publicAddress"))return;
        $("publicAddress").focus();$("publicAddress").select();
        $("copyStatus").textContent=tr("Use Copy on the selected address.","已选中网址，请使用系统的复制功能。");
      }
    };
    if($("addWeb"))$("addWeb").onclick=async()=>{
      const prompt=installPrompt;
      if(!prompt)return;
      installPrompt=null;
      $("addWeb").hidden=true;
      try{await prompt.prompt();}catch{
        if($("copyStatus"))$("copyStatus").textContent=tr("Bookmark this page to open it again.","可将本页加入书签，方便再次打开。");
      }
    };
    if($("goLive"))$("goLive").onclick=()=>document.querySelector("dialog").close();
    document.querySelector("dialog").showModal();
  };
}
