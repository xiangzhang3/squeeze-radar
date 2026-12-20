"""Squeeze Radar · localhost-only client and market worker."""
import argparse
import alerts
from market import inventory, reconcile, repair_flow
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit, parse_qs
import os
import queue
import re
import sqlite3
import threading
import time
from engine import (H, VENUE, MODEL, WATCH, window, close, compact, dump, json, num,
                    deliver, stored, preview_events, row, fmt)
from fast import history, pulse
from feed import watchlist, Public, fetch, apply, stream, ingest, discover, clock
from store import connect
from notify import LABELS, send

CLIENT = Path(__file__).parent/"client"
def community_folder():
    if os.name == "nt":
        return Path(os.environ.get("LOCALAPPDATA") or Path.home()/"AppData"/"Local")/"Squeeze Radar Community"
    return Path.home()/"Library"/"Application Support"/"Squeeze Radar Community"


DEFAULT = community_folder()/"market.db"
LABELS.update(speed1="1 min spike",speed5="5 min spike",speed15="15 min spike",surge="Minute turnover spike")


def summary(event):
    c=json.loads(event["snapshot"])
    reasons=json.loads(event["reasons"])
    notes=[]
    for key in reasons:
        label=LABELS[key]
        if key.startswith("speed"):
            n=key[5:]
            label+=f' {c["rates"][n]:+.2f}%'
        if key=="oi":
            label+=f' {c["oi"]:+.2f}%'
        if key=="breakout":
            label+=f' {c["last"]:g} > {c["high"]:g}'
        if key=="surge":
            label+=f' {c["surge"]:.1f}×'
        notes.append(label)
    return dict(id=event["id"],created=event["created"],time=c["time"],symbol=c["symbol"],
                live=c["live"],text=" · ".join(notes),delivery=event["delivery"])


def evidence(db,s,t):
    old=stored(db,s,t)
    if not old:
        return None
    check=window(db,s,t)
    raw=[]
    for name in check["refs"]:
        kind,when=name.split("/")
        r=dict(row(db,s,kind,int(when)))
        r["payload"]=json.loads(r["payload"])
        raw.append(r)
    return dict(saved=old,recomputed=check,match=old==check,raw=raw)


class Monitor:
    def __init__(self,path,notify=False):
        self.path=path
        self.notify=notify
        self.api=Public()
        self.view={"cards":[],"events":[],"error":"Checking markets","time":0}
        self.inbox=queue.Queue(maxsize=10000)
        self.repair=threading.Event()
        self.stop=threading.Event()
        self.baselines={}
        self.count=0
        self.info={}
        self.verified=0
        self.errors={}
        self.full=True
        self.funding={}
        self.started=clock()
        self.depth_queue=queue.Queue(maxsize=40)
    def publish(self, db):
        now=clock()
        end=now-now%H
        minute=now-now%60000
        cards=[]
        probes=alerts.confirmed(db,now,self.started)
        symbols=tuple(self.info)
        focused=set(watchlist(symbols))
        fresh=0
        for s in symbols:
            prior=stored(db,s,end)
            valid=0<=now-self.verified<180000
            live=window(db,s,now,True)
            if not valid:
                live["status"]="UNKNOWN"
                live["score"]=None
                if "identity" not in live["missing"]:
                    live["missing"].append("identity")
                    live["coverage"]=round((6-len(live["missing"]))*100/6)
            cached=self.baselines.get(s)
            if not cached or cached[0]!=minute:
                cached=(minute,history(db,s,minute))
                self.baselines[s]=cached
            pulse(db,live,now,cached[1])
            if valid:
                preview_events(db,live,now)
                hits=alerts.crossings(db,live)
                if hits:
                    job=alerts.save(db,live,now,hits)
                    if job:
                        probes.append(job)
            if valid and live["updated"]:
                fresh+=1
            funding=self.funding.get(s)
            if funding and now-funding["time"]>180000:
                funding=None
            cards.append(dict(symbol=s,live=compact(live),closed=compact(prior),funding=funding,
                              warnings=self.errors.get(s,[]),verified=bool(valid),watch=s in focused))
        events=alerts.summaries(db)
        for job in probes:
            try:
                self.depth_queue.put_nowait(job)
            except queue.Full:
                break
        self.view=dict(time=now,verified=self.verified,count=self.count,cards=cards,
                       events=events,error=self.error,model=MODEL,fresh=fresh,full=self.full)

    def run(self):
        db=connect(self.path)
        self.error=""
        for task in (inventory,reconcile,alerts.depth_worker,repair_flow):
            threading.Thread(target=task,args=(self,),daemon=True).start()
        clean=0
        while not self.stop.is_set():
            start=time.monotonic()
            try:
                now=clock()
                latest={}
                with db:
                    for _ in range(10000):
                        try:
                            m=self.inbox.get_nowait()
                        except queue.Empty:
                            break
                        if m["s"] not in self.info:
                            continue
                        if m["k"]["x"]:
                            ingest(db,m["s"],m,clock())
                        elif m["s"] not in latest or m["E"]>latest[m["s"]]["E"]:
                            latest[m["s"]]=m
                    for s,m in latest.items():
                        ingest(db,s,m,clock())
                    if now>clean:
                        for kind,age in (("sample",20*60000),("tick",2*H),("minute",12*H),("minute_flow",12*H),("funding",48*H)):
                            db.execute("DELETE FROM raw WHERE kind=? AND ts<?",(kind,now-age))
                        clean=now+30000
                with db:
                    self.publish(db)
            except Exception as exc:
                self.error="Feed interrupted · "+type(exc).__name__
                print(self.error,flush=True)
                self.view={**self.view,"error":self.error}
            self.stop.wait(max(.05,1-(time.monotonic()-start)))


def bars(db,s,period,now):
    """Return up to 24 completed candles. Empty slots preserve gaps on screen."""
    width={"1m":60000,"5m":300000,"15m":900000,"1h":H}[period]
    step=H if width==H else 60000
    kind="hour" if step==H else "minute"
    end=now-now%width
    data={r[0]:json.loads(r[1]) for r in db.execute(
        "SELECT ts,payload FROM raw WHERE venue=? AND symbol=? AND kind=? AND ts>? AND ts<=?",
        (VENUE,s,kind,end-width*24,end))}
    result=[]
    for i in reversed(range(24)):
        t=end-i*width
        group=[data.get(ts) for ts in range(t-width+step,t+step,step)]
        if not all(group):
            result.append(dict(t=t))
            continue
        bar=dict(t=t,o=float(group[0][1]),h=max(float(b[2]) for b in group),
                 l=min(float(b[3]) for b in group),c=float(group[-1][4]),
                 v=sum(float(b[7]) for b in group))
        # Both series are five-minute snapshots, never forward-filled.
        if period != "1m":
            for kind,field in (("oi","sumOpenInterest"),("ls","longShortRatio")):
                sample=row(db,s,kind,t)
                value=num(json.loads(sample["payload"]).get(field)) if sample else None
                if value is not None:
                    bar[kind]=value
        result.append(bar)
    return result


def handler(monitor):
    class Local(BaseHTTPRequestHandler):
        def log_message(self,*args):
            pass

        def respond(self,mime,content):
            self.send_response(200)
            self.send_header("Content-Type",mime+"; charset=utf-8")
            self.send_header("Content-Length",str(len(content)))
            self.send_header("Cache-Control","no-store")
            self.send_header("X-Content-Type-Options","nosniff")
            self.send_header("Content-Security-Policy",
                "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self' http://localhost:* http://127.0.0.1:*")
            self.end_headers()
            self.wfile.write(content)

        def do_GET(self):
            if self.headers.get("Host") not in (f"127.0.0.1:{self.server.server_port}",f"localhost:{self.server.server_port}"):
                return self.send_error(403)
            path=self.path.split("?")[0]
            if path in ["/","/signals","/client.css","/context.js","/search.js","/client.js","/desk.js","/zh.js","/zh-desk.js"]:
                name="index.html" if path in ("/","/signals") else path[1:]
                if name=="index.html" and self.path.endswith("?lang=zh"):
                    name="zh.html"
                mime={"html":"text/html","css":"text/css","js":"text/javascript"}[name.split(".")[-1]]
                return self.respond(mime,(CLIENT/name).read_bytes())
            if path=="/api/signals":
                result=monitor.view
            elif path=="/api/events":
                result=monitor.view.get("events",[])
            elif path in ("/api/alert","/api/context"):
                opts=parse_qs(urlsplit(self.path).query)
                db=sqlite3.connect(monitor.path)
                db.row_factory=sqlite3.Row
                try:
                    db.execute("BEGIN")
                    if path=="/api/alert":
                        result=alerts.alert(db,opts.get("id",[""])[0])
                    else:
                        s=opts.get("symbol",[""])[0]
                        mode=opts.get("mode",[""])[0]
                        item=next((i for i in monitor.view["cards"] if i["symbol"]==s),None)
                        if not item or mode not in ("live","closed") or not item.get(mode):
                            return self.send_error(404)
                        c=item[mode]
                        extra=alerts.context(db,c,monitor.view["time"])
                        result=dict(card=dict(c,extra=extra),book=None,reasons=[])
                    if result is None:
                        return self.send_error(404)
                finally:
                    db.close()
            elif path=="/health":
                result=dict(name="squeeze-radar",pid=os.getpid(),time=monitor.view.get("time"))
            else:
                match=re.fullmatch(r"/api/(evidence|scores|bars)/([\w]+)(?:/(\d{13}))?",unquote(path))
                if not match or match[2] not in monitor.info:
                    return self.send_error(404)
                db=sqlite3.connect(monitor.path)
                db.row_factory=sqlite3.Row
                try:
                    db.execute("BEGIN")
                    if match[1]=="bars":
                        options=parse_qs(urlsplit(self.path).query)
                        period=options.get("interval",["1h"])[0]
                        until=options.get("end",[""])[0]
                        if period not in ("1m","5m","15m","1h") or (until and not re.fullmatch(r"[0-9]{13}",until)):
                            return self.send_error(400)
                        result=bars(db,match[2],period,min(clock(),int(until)) if until else clock())
                    elif match[1]=="scores":
                        result=[dict(r) for r in db.execute(
                            "SELECT time,value FROM degenview_scores WHERE symbol=? ORDER BY time",(match[2],))]
                    else:
                        result=evidence(db,match[2],int(match[3] or 0))
                finally:
                    db.close()
                if result is None:
                    return self.send_error(404)
            return self.respond("application/json",dump(result).encode())
    return Local


def watch_parent(pid):
    """Stop the bundled scanner if its Windows desktop process disappears."""
    import ctypes
    from ctypes import wintypes
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.OpenProcess.argtypes = (wintypes.DWORD, wintypes.BOOL, wintypes.DWORD)
    kernel.OpenProcess.restype = wintypes.HANDLE
    kernel.WaitForSingleObject.argtypes = (wintypes.HANDLE, wintypes.DWORD)
    handle = kernel.OpenProcess(0x00100000, False, pid)
    if handle:
        kernel.WaitForSingleObject(handle, 0xFFFFFFFF)
    os._exit(0)


if __name__=="__main__":
    os.umask(0o077)
    parser=argparse.ArgumentParser()
    parser.add_argument("--db",type=Path,default=DEFAULT)
    parser.add_argument("--port",type=int,default=18745)
    parser.add_argument("--watch",action="store_true")
    parser.add_argument("--offline", action="store_true", help="serve an empty view without contacting exchanges")
    parser.add_argument("--parent", type=int, help=argparse.SUPPRESS)
    parser.add_argument("--check-release", help=argparse.SUPPRESS)
    args=parser.parse_args()
    if args.check_release:
        from updater import check
        try:
            print(dump(check(community_folder(), args.check_release)), flush=True)
        except Exception:
            print("null", flush=True)
        raise SystemExit(0)
    if os.name == "nt" and args.parent:
        threading.Thread(target=watch_parent,args=(args.parent,),daemon=True).start()
    args.db.parent.mkdir(parents=True,exist_ok=True)
    connect(args.db).close()
    monitor=Monitor(args.db)
    monitor.full=not args.watch
    server=ThreadingHTTPServer(("127.0.0.1",args.port),handler(monitor))
    if not args.offline:
        threading.Thread(target=monitor.run,daemon=True).start()
    print("Squeeze Radar listening on",args.port,flush=True)
    server.serve_forever()
