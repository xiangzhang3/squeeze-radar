"""Public market data only. Callers own DB transactions."""
import json
import threading
import time
import ssl
import certifi
from urllib.parse import quote
import requests
from websockets.sync.client import connect
from engine import H, FIVE, WATCH, VENUE, eligible, put, close, row

ROOT = "https://fapi.binance.com"
KLINE = "/fapi/v1/klines"
INFO = "/fapi/v1/exchangeInfo"
OI = "/futures/data/openInterestHist"
LS = "/futures/data/globalLongShortAccountRatio"
WS = "wss://fstream.binance.com/market/stream?streams="


def clock():
    return time.time_ns() // 1_000_000


class Public:
    def __init__(self):
        self.next = {"stats":0,"klines":0,"meta":0}
        self.pause = 0
        self.lock = threading.Lock()

    def __call__(self, path, **params):
        group = "stats" if path in (OI,LS) else "klines" if path==KLINE else "meta"
        while True:
            with self.lock:
                wait=max(self.pause,self.next[group])-time.monotonic()
                if wait<=0:
                    self.next[group]=time.monotonic()+{"stats":.34,"klines":.14,"meta":.15}[group]
                    break
            time.sleep(wait)
        response = requests.get(ROOT+path,params=params,timeout=(4,8))
        if response.status_code in (418,429):
            with self.lock:
                self.pause = max(self.pause,time.monotonic()+max(60,int(response.headers.get("Retry-After","60"))))
        response.raise_for_status()
        return response.json()


def watchlist(entries):
    active = [s for s in WATCH if s in entries]
    extra = sorted(set(entries)-set(active))
    return (active+extra)[:30]


def discover(api, all_market=False):
    stamp = int(api("/fapi/v1/time")["serverTime"])
    if abs(stamp-clock()) > 60000:
        raise ValueError("clock skew")
    entries = {r["symbol"]:r for r in api(INFO)["symbols"] if eligible(r)}
    selected = sorted(entries) if all_market else watchlist(entries)
    return {s:entries.get(s) for s in selected},len(entries),stamp


def fetch(api, s, now, hours=8):
    """Repeat recent windows on reconnect, with extra hours for the volume baseline."""
    t = now - now % H
    # 38h + 2h of OI at 5m stays below Binance's limit of 500 rows.
    hours = min(max(1,hours),38)
    first = t-(hours-1)*H
    rows, errors = [], []
    for kind,path,params in [
        ("minute",KLINE,dict(interval="1m",endTime=now-now%60000-1,limit=495)),
        ("hour",KLINE,dict(interval="1h",startTime=first-25*H,endTime=t-1,limit=hours+25)),
        ("oi",OI,dict(period="5m",startTime=first-2*H,endTime=now,limit=500)),
        ("ls",LS,dict(period="5m",startTime=first,endTime=now,limit=500))]:
        try:
            data=api(path,symbol=s,**params)
            if not isinstance(data,list):
                raise ValueError("invalid response")
            url = requests.Request("GET",ROOT+path,params=dict(symbol=s,**params)).prepare().url
            fetched = clock()
            for r in data:
                ts = int(r[6])+1 if kind in ("hour","minute") else int(r["timestamp"])
                if ts > (t if kind=="hour" else now):
                    continue
                if kind not in ("hour","minute") and (r.get("symbol")!=s or ts%FIVE):
                    continue
                rows.append((s,kind,ts,r,url,fetched))
        except (ValueError,KeyError,IndexError,TypeError,requests.RequestException) as e:
            errors.append(kind+" "+type(e).__name__)
    return first,t,rows,errors


def apply(db, info, s, fetched, batch, now, notify=False):
    first,t,rows,errors=batch
    with db:
        for record in rows:
            try:
                put(db,*record)
            except ValueError:
                errors.append("invalid "+record[1])
        for b in range(first,t+1,H):
            # Status is verified at collection, not a historical status feed.
            if info and info.get("onboardDate",0) <= b-H and eligible(info):
                put(db,s,"identity",b,info,ROOT+INFO,fetched)
            if row(db,s,"hour",b) or b==t:
                close(db,s,b,now,notify)
    return errors


def ingest(db, s, message, now):
    k = message["k"]
    edge = k["t"]
    interval = 60000 if k["i"]=="1m" else H
    event = message["E"]
    if (message["s"] != s or k["s"] != s or k["i"] not in ("1h","1m") or edge%interval
            or k["T"]+1 != edge+interval or event < edge or event > now+2000):
        return False
    candle = [edge,k["o"],k["h"],k["l"],k["c"],k["v"],k["T"],k["q"]]
    # Preserve the REST kline index convention. Q is quote currency, V is base.
    if "Q" in k:
        candle.extend([k.get("n"),k.get("V"),k["Q"]])
    url = WS+s.lower()+"@kline_"+k["i"]
    if interval == 60000:
        if k["x"] is True and edge+interval<=now:
            put(db,s,"minute",edge+interval,candle,url,now)
        return False
    if k["x"] is True and edge+H <= now:
        put(db,s,"hour",edge+H,candle,url,now)
        return True
    if k["x"] is False and edge == now-now%H and now-event <= 90000:
        prev = row(db,s,"tick",edge)
        if prev and json.loads(prev["payload"])["event"] >= event:
            return False
        put(db,s,"sample",event,k["c"],url,now)
        put(db,s,"tick",edge,dict(event=event,k=candle),url,now)
    return False


def stream(symbols, inbox, reconnect, stop):
    url = WS + "/".join(quote(s.lower(),safe="")+"@kline_"+i for s in symbols for i in ("1h","1m"))
    delay=1
    while not stop.is_set():
        try:
            ctx = ssl.create_default_context(cafile=certifi.where())
            with connect(url,ssl=ctx,open_timeout=10,close_timeout=2,ping_interval=25) as ws:
                reconnect.set()
                while not stop.is_set():
                    m = json.loads(ws.recv(timeout=75))["data"]
                    if m.get("e") == "kline" and m["s"] in symbols and (m["k"]["i"]=="1h" or m["k"]["x"] is True):
                        if not wait_for_close(m,stop):
                            continue
                        inbox.put(m)
                        delay=1
        except Exception as exc:
            print("WS",type(exc).__name__,flush=True)
            stop.wait(delay)
            delay=min(45,delay*2)


def wait_for_close(message, stop):
    """Delay only an exchange-final packet, never manufacture a close."""
    k = message["k"]
    if not k["x"]:
        return True
    boundary = int(k["T"])+1
    ahead = max(boundary, int(message["E"]))-clock()
    if ahead > 2000:
        return False
    if ahead>0 and stop.wait((ahead+1)/1000):
        return False
    return clock() >= boundary


def missing_flow(db, symbols, end):
    """Find gaps in just the most recent complete five-minute slot."""
    complete = {s for s,n in db.execute("""SELECT symbol,COUNT(DISTINCT ts)
        FROM raw WHERE venue=? AND kind IN ('minute','minute_flow') AND ts>? AND ts<=?
        AND json_extract(payload,'$[10]') IS NOT NULL GROUP BY symbol""",
        (VENUE,end-FIVE,end)) if n==5}
    return sorted(set(symbols)-complete,key=lambda s:(s not in WATCH,s))


def recover_flow(db, api, s, end):
    """Fetch exactly five closed minutes for the requested symbol and slot."""
    params=dict(symbol=s,interval="1m",startTime=end-FIVE,endTime=end-1,limit=5)
    if end%FIVE or end>clock():
        return False
    rows=api(KLINE,**params)
    received=clock()
    url=requests.Request("GET",ROOT+KLINE,params=params).prepare().url
    if not isinstance(rows,list) or len(rows)!=5 or received>=end+FIVE:
        return False
    for i,bar in enumerate(rows):
        ts=end-FIVE+(i+1)*60000
        if (not isinstance(bar,list) or len(bar)<11 or bar[0]!=ts-60000 or bar[6]!=ts-1 or
                not 0<=float(bar[10])<=float(bar[7]) or not float(bar[7])<float("inf")):
            return False
    with db:
        for bar in rows:
            ts=bar[6]+1
            old=row(db,s,"minute",ts)
            if not old:
                put(db,s,"minute",ts,bar,url,received)
            else:
                prior=json.loads(old["payload"])
                if ((len(prior)<=10 or prior[10] is None) and
                        float(prior[7])==float(bar[7]) and prior[0]==bar[0] and prior[6]==bar[6]):
                    # Supplement legacy WS rows without rewriting any old evidence.
                    put(db,s,"minute_flow",ts,bar,url,received)
    return True
