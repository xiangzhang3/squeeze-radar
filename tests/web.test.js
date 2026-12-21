const assert=require("node:assert/strict");
const {scan,eligible,increased,parseBars,samples,normalizePair,FIVE,H,M}=require("../web/model.js");
const {installers}=require("../web/releases.js");
const v=require("../web/versions.json");
const archive=require("../web/archive.json");
const t=archive.end;
assert.equal(normalizePair("ＢＴＣ / USDT.P"),"BTCUSDT");
const info={contractType:"PERPETUAL",status:"TRADING",underlyingType:"COIN",quoteAsset:"USDT",marginAsset:"USDT",symbol:"BTCUSDT"};
assert(eligible(info));assert(!eligible({...info,marginAsset:"USDC"}));assert(!eligible({...info,underlyingType:"INDEX"}));
assert(!increased("100.00","102.00"));assert(increased("0.000100","0.00010201"));
const m={at:t+100,last:101,oi:[[t-2*H,"100"],[t,"102.1"]],ls:[[t,"0.90"]],hoursAt:t+100,
  hours:Array.from({length:22},(_,i)=>[t-(21-i)*H,90,i<20?95:105,88,i<20?91:100,i<20?500:1000])};
const closed=scan(m,t,true);
assert(closed.confirmed);assert.equal(closed.points,100);assert.equal(scan(m,t+200,false).confirmed,false);
assert.equal(scan({...m,oi:[[t-2*H,"100"],[t,"102"]]},t,true).confirmed,false);
assert.equal(scan({...m,ls:[]},t,true).points,null);
assert.equal(scan({...m,ls:[[t+FIVE,"0.74"]]},t,true).points,null);
assert.equal(scan({...m,hours:m.hours.slice(1)},t,true).points,null);
assert.equal(scan({...m,hours:m.hours.filter(x=>x[0]!==t-H)},t,true).confirmed,false);
assert.equal(scan(m,t+FIVE,false).points,null);
assert.equal(scan(m,t+2*M,false).price,null);
assert.equal(samples([{symbol:"BUSDT",timestamp:t,value:"11"},{symbol:"BTCUSDT",timestamp:t+FIVE,value:1}],"BTCUSDT","value",t).length,0);
assert.equal(parseBars([[t,1,2,1,1,2,t+30,10]],M,t+30).length,0);
for(const row of archive.rows) {
  const result=scan(row,t,true);
  assert.equal(result.price,row.hours.at(-1)[4]);
  assert.equal(row.hours.at(-1)[0]+H,t);
}
const bad=JSON.parse(JSON.stringify(v.items));
bad[0].assets[0].browser_download_url="https://invalid.example/download";
assert(installers(bad)[0].total<installers(v.items)[0].total);
assert.throws(()=>installers(v.items.map(r=>({...r,draft:true}))));
assert.throws(()=>installers(v.items.map(r=>({...r,prerelease:true}))));
console.log("Web model and release checks passed");
const {archivedDownloads}=require("../web/releases.js");
const fs=require("fs"),path=require("path");
const md=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");
const report=archivedDownloads(md("DOWNLOADS.md"),md("CHANGELOG.md"));
assert(report.rows.length>0&&report.changed>0);
assert.throws(()=>archivedDownloads("",""));
console.log("Repository download fallback passed");

const {publicRadarURL}=require("../web/quick.js");
const url="https://app.example.org/?lang=zh&search=BTC&private=hidden#downloads";
assert.equal(publicRadarURL(url,true),"https://app.example.org/?lang=zh");
assert.equal(publicRadarURL(url,false),"https://app.example.org/");
for (const lang of ["zh","en"]){
  const manifest=JSON.parse(md("web/"+lang+".webmanifest"));
  assert.equal(manifest.display,"standalone");
  assert.equal(manifest.id,"./");
  assert.equal(manifest.start_url,"./?lang="+lang);
  assert.equal(manifest.name,"Squeeze Radar Web");
  for (const icon of manifest.icons) {
    const image=fs.readFileSync(path.join(__dirname,"../web",icon.src));
    assert.equal(image.toString("ascii",1,4),"PNG");
    assert.equal(image.readUInt32BE(16)+"x"+image.readUInt32BE(20),icon.sizes);
  }
}
assert(md("web/index.html").includes('id="webFirst"'));
assert(md("tools/README.template.md").indexOf("直接打开中文行情")<md("tools/README.template.md").indexOf("@@TOP_en@@"));
console.log("Quick links, local privacy, app icons and language checks passed");
