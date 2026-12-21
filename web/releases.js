"use strict";
const Repo="https://github.com/xiangzhang3/squeeze-radar";
const API="https://api.github.com/repos/xiangzhang3/squeeze-radar/releases";
function installers(releases){
  if(!Array.isArray(releases)) throw Error("Invalid release data");
  const rows=[];
  for (const r of releases){
    const tag=r.tag_name;
    if(r.draft||r.prerelease||!/^v\d+\.\d+\.\d+$/.test(tag)||!Date.parse(r.published_at)) continue;
    const file = suffix => {
      const name="Squeeze-Radar-"+tag.slice(1)+"-"+suffix, url=Repo+"/releases/download/"+tag+"/"+name;
      const asset=r.assets.find(a=>a.name===name&&a.state==="uploaded"&&a.browser_download_url===url);
      if(!asset||!Number.isSafeInteger(asset.download_count)||asset.download_count<0) return null;
      return {url, count:asset.download_count};
    };
    const win=file("Windows-x64-Setup.exe"),mac=file("macOS-arm64.dmg");
    if(win||mac) rows.push({tag,at:Date.parse(r.published_at),win,mac,total:(win?.count||0)+(mac?.count||0)});
  }
  if(!rows.length) throw Error("No installers");
  return rows.sort((a,b)=>b.at-a.at);
}
async function loadReleases(){
  const all=[];
  for(let page=1;page<=10;page++){
    const data=await readJSON(API+"?per_page=100&page="+page);
    all.push(...data);
    if(data.length<100) return installers(all);
  }
  throw Error("Incomplete release list");
}
if(typeof module!=="undefined") module.exports={installers};
// Repository-generated table is a dated secondary source. Never accept URLs from markdown.
function archivedDownloads(markdown,log){
  const time=markdown.match(/(\d{4}-\d\d-\d\d \d\d:\d\d) UTC\+8\s*$/);
  if(!time)throw Error("Missing timestamp");
  const rows=[];
  for(const line of markdown.split("\n")){
    const m=line.match(/^\| (v\d+\.\d+\.\d+) \| (\d+|—) \| (\d+|—) \| (\d+) \|$/);
    if(!m)continue;
    const tag=m[1], base=Repo+"/releases/download/"+tag+"/Squeeze-Radar-"+tag.slice(1)+"-";
    const link=(count,suffix)=>count==="—"?null:{url:base+suffix,count:Number(count)};
    const win=link(m[2],"Windows-x64-Setup.exe"),mac=link(m[3],"macOS-arm64.dmg");
    const published=log.split("\n").find(l=>l.startsWith("## ["+tag+"]("))?.match(/(\d{4}-\d\d-\d\d \d\d:\d\d)$/);
    if(!published||+m[4]!==((win?.count||0)+(mac?.count||0)))throw Error("Invalid document");
    rows.push({tag,at:Date.parse(published[1].replace(" ","T")+"+08:00"),win,mac,total:+m[4]});
  }
  const sum=markdown.match(/\| \*\*Total 合计\*\* .* \*\*(\d+)\*\* \|/);
  if(!rows.length||!sum||rows.reduce((n,r)=>n+r.total,0)!==+sum[1])throw Error("Incorrect totals");
  return {rows,changed:Date.parse(time[1].replace(" ","T")+"+08:00")};
}
async function loadReport(){
  const file=async path=>{
    const r=await fetch("https://raw.githubusercontent.com/xiangzhang3/squeeze-radar/main/"+path,
      {credentials:"omit",signal:AbortSignal.timeout(5500)});
    if(!r.ok)throw Error(String(r.status));
    return r.text();
  };
  return archivedDownloads(...await Promise.all(["DOWNLOADS.md","CHANGELOG.md"].map(file)));
}
if(typeof module!=="undefined")module.exports.archivedDownloads=archivedDownloads;
