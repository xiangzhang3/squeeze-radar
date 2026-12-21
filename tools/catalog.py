"""Generate the bilingual catalog from curated changes and public release assets."""
import argparse
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
REPO = "https://github.com/xiangzhang3/squeeze-radar"
TZ = timezone(timedelta(hours=8))
PLATFORMS = {"Windows x64": "Windows-x64-Setup.exe", "Mac arm64":"macOS-arm64.dmg"}


def history():
    rows = json.loads((ROOT/"changes.json").read_text(encoding="utf-8"))
    versions = [r["version"] for r in rows]
    if not versions or versions[0] != (ROOT/"VERSION").read_text().strip():
        raise ValueError("Update VERSION and add bilingual release notes together")
    if len(set(versions)) != len(rows) or not all(re.fullmatch(r"\d+\.\d+\.\d+", v) for v in versions):
        raise ValueError("Use unique numeric release versions")
    if versions != sorted(versions, key=lambda s: tuple(map(int, s.split("."))), reverse=True):
        raise ValueError("Put the newest release first")
    for row in rows:
        datetime.strptime(row["updated"],"%Y-%m-%d %H:%M")
        for lang in ("en","zh"):
            if not row[lang] or not all(isinstance(line,str) and line.strip() for line in row[lang]):
                raise ValueError("Empty release note")
    return rows


def data_for(row, releases):
    v = row["version"]
    rel = next((r for r in releases if r["tag_name"]=="v"+v and
                not r["draft"] and not r["prerelease"] and r["published_at"]),None)
    assets = {}
    stamp = row["updated"]
    if rel:
        stamp = datetime.fromisoformat(rel["published_at"]).astimezone(TZ).strftime("%Y-%m-%d %H:%M")
        for platform, suffix in PLATFORMS.items():
            name = "Squeeze-Radar-"+v+"-"+suffix
            expected = REPO+"/releases/download/v"+v+"/"+name
            for asset in rel["assets"]:
                if asset["name"]==name and asset["state"]=="uploaded" and asset["browser_download_url"]==expected:
                    assets[platform] = asset
    return stamp,assets


def links(assets,lang):
    return " · ".join("["+k+"]("+a["browser_download_url"]+")" for k,a in assets.items()) or (
        "仅源码" if lang=="zh" else "Source only")


def digest(assets):
    return [a["digest"][7:]+"  "+a["name"] for a in assets.values() if
            re.fullmatch(r"sha256:[0-9a-f]{64}",a.get("digest") or "")]


def notes(row):
    return "\n\n".join("## "+title+"\n\n"+"\n".join("- "+s for s in row[lang])
                         for lang,title in [("en","What's new"),("zh","更新内容")])+"\n"


def stamp_client(row):
    for name in ("index.html","zh.html"):
        path = ROOT/"client"/name
        content = path.read_text(encoding="utf-8")
        text, n = re.subn(r"v\d+\.\d+\.\d+　·　\d{4}-\d\d-\d\d \d\d:\d\d UTC\+8",
                          "v"+row["version"]+"　·　"+row["updated"]+" UTC+8",content)
        if n!=1:
            raise ValueError("Unrecognized footer")
        path.write_text(text,encoding="utf-8")
    plist = ROOT/"mac/Info.plist"
    text = plist.read_text()
    for key in ("CFBundleVersion","CFBundleShortVersionString"):
        text = re.sub(r"(<key>"+key+r"</key><string>)[^<]+",lambda m:m[1]+row["version"],text)
    plist.write_text(text)


def generate(rows,releases):
    output = (ROOT/"tools/README.template.md").read_text(encoding="utf-8")
    log = ["# Release notes · 更新日志","","Times in UTC+8 · 时间均为北京时间","",
           "[Web · Open without installation · 免安装入口与网页更新记录](WEB.md)",""]
    counts = ["# Installer downloads · 安装包下载量","",
              "GitHub asset downloads include repeat downloads and automatic updates. These counts cannot identify users, installations or active devices.",
              "GitHub 安装包下载次数包含重复下载和自动更新。无法据此推算人数、安装量或活跃设备数。","",
              "| Version 版本 | Windows x64 | Mac arm64 | Total 合计 |","| --- | ---: | ---: | ---: |"]
    sums = [0,0]
    checks = []
    for lang in ("en","zh"):
        table = []
        top = ""
        for row in rows:
            stamp, assets = data_for(row,releases)
            tag = "v"+row["version"]
            title = "["+tag+"]("+REPO+"/releases/tag/"+tag+")" if assets else tag
            line = links(assets,lang)
            if assets and not top:
                top = "**"+tag+"**　"+line
            table.append(f'| {stamp} | {title} | {line} | {row[lang][0]} |')
            if lang=="en":
                log += [f"## {title} · {stamp}","",line if assets else "Source only · 仅源码","","\n".join("- "+s for s in row["en"]),"",
                        "\n".join("- "+s for s in row["zh"]),""]
                checks.extend(digest(assets))
                if assets:
                    vals = [assets.get(k,{}).get("download_count") for k in PLATFORMS]
                    sums = [a+(b or 0) for a,b in zip(sums,vals)]
                    counts.append("| "+tag+" | "+" | ".join("—" if n is None else str(n) for n in vals)+" | "+str(sum(n or 0 for n in vals))+" |")
        output=output.replace("@@TOP_"+lang+"@@",top).replace("@@TABLE_"+lang+"@@","\n".join(table))
    counts.append(f"| **Total 合计** | **{sums[0]}** | **{sums[1]}** | **{sum(sums)}** |")
    output=output.replace("@@CHECKS@@","\n".join(checks))
    (ROOT/"README.md").write_text(output, encoding="utf-8")
    (ROOT/"CHANGELOG.md").write_text("\n".join(log),encoding="utf-8")
    report = ROOT/"DOWNLOADS.md"
    body = "\n".join(counts)+"\n"
    if not report.exists() or not report.read_text(encoding="utf-8").startswith(body):
        stamp = datetime.now(TZ).strftime("%Y-%m-%d %H:%M")
        report.write_text(body+"\nLast count change · 最近一次统计变动 "+stamp+" UTC+8\n",encoding="utf-8")


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--releases",type=Path)
    parser.add_argument("--notes",type=Path)
    parser.add_argument("--stamp",action="store_true")
    args=parser.parse_args()
    rows=history()
    if args.stamp:
        stamp_client(rows[0])
    if args.notes:
        args.notes.write_text(notes(rows[0]),encoding="utf-8")
    if args.releases:
        generate(rows,json.loads(args.releases.read_text(encoding="utf-8")))
