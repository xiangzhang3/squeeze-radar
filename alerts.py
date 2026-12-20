"""Evidence for local desktop alerts. Does not participate in the hourly score."""
import json
import queue
import sqlite3
from requests import RequestException
from urllib.parse import urlencode

from engine import VENUE, MODEL, H, FIVE, dump, num, pct, row, window
from feed import ROOT, clock
from store import connect

MINUTE = 60_000
COOLDOWN = 30 * MINUTE
DEPTH = "/fapi/v1/depth"
LIMIT = 100
LABELS = {
    "break_oi": ("20H high + OI", "突破前高 + 增仓"),
    "jump": ("5m gain > 5%", "5分钟涨超5%"),
    "interest": ("2H OI ≥ 10%", "2小时增仓≥10%"),
    "momentum": ("Price + turnover spike", "急涨放量"),
    "confirmed": ("All three checks passed", "三项首次收盘达标"),
}


def samples(db, s, kind, start, end, cutoff):
    rows = db.execute("""SELECT ts, fetched, payload FROM raw WHERE venue=? AND symbol=?
        AND kind=? AND ts BETWEEN ? AND ? AND fetched<=? ORDER BY ts""",
        (VENUE, s, kind, start, end, cutoff))
    return {r["ts"]: (json.loads(r["payload"]), r["fetched"]) for r in rows}


def flow(bars, end):
    # Five consecutive complete minutes. Never use base volume as quote volume.
    candles = [bars.get(end-i*MINUTE) for i in range(5)]
    total = buy = None
    if all(candles):
        amounts = [num(b[7], True) for b in candles]
        if None not in amounts:
            total = sum(amounts)
            buys = [num(b[10], True) if len(b)>10 else None for b in candles]
            if all(v is not None and v<=q for v,q in zip(buys,amounts)):
                buy = sum(buys)
    return dict(quote5=total, takerBuy5=buy,
                buyPct=buy*100/total if total and buy is not None else None,
                delta5=2*buy-total if buy is not None else None)


def context(db, c, received):
    s, t = c["symbol"], c["time"]
    # A closing calculation may arrive later than the exchange boundary.
    cutoff = min(t,received) if c["live"] else received
    minute = t-t%MINUTE
    flow_end = t-t%FIVE
    hour = t-t%H
    end = c["end"]
    sources = {}
    def raw(k, ts):
        if ts>t:
            return None
        r = row(db,s,k,ts)
        if r and r["fetched"]<=cutoff:
            sources[k+"/"+str(ts)] = r["fetched"]
            return json.loads(r["payload"])
        return None
    def change(n):
        if c["oi1"] is None or not 0<=t-end<=FIVE:
            return None
        previous = raw("oi",end-n*MINUTE)
        return pct(num((previous or {}).get("sumOpenInterest")),c["oi1"])
    old = raw("ls",end-H)
    ls0 = num((old or {}).get("longShortRatio"))
    ls = c["ls"] if 0<=t-end<=FIVE else None
    hourly = raw("hour",hour)
    day = raw("hour",hour-24*H)
    observations = samples(db,s,"minute",minute-20*MINUTE,minute,cutoff)
    bars = {ts:b for ts,(b,_) in observations.items()}
    for when in range(flow_end-FIVE+MINUTE,flow_end+1,MINUTE):
        base=bars.get(when)
        if base and (len(base)<=10 or base[10] is None):
            extra=raw("minute_flow",when)
            if extra and extra[0]==base[0] and extra[6]==base[6] and num(extra[7],True)==num(base[7],True):
                bars[when]=extra
    mins = [bars.get(minute-i*MINUTE) for i in range(21)]
    surge = None
    if all(mins):
        q = [num(b[7],True) for b in mins]
        if None not in q and sum(q[1:]):
            surge = q[0]*20/sum(q[1:])
    rates = {str(n):pct(num(mins[n][4]),num(mins[0][4])) if all(mins[:n+1]) else None
             for n in (1,5,15)}
    if c["live"]:
        rates = {str(k):v for k,v in c.get("rates",{}).items()}
        surge = c.get("surge")
    fs = samples(db,s,"funding",t-360000,t,cutoff)
    funding = None
    if fs:
        ts = max(fs)
        f, fetched = fs[ts]
        if t-ts<=180000:
            previous = max((i for i in fs if i<ts),default=None)
            prev = fs[previous][0] if previous and ts-previous<=180000 else None
            funding = dict(f,time=ts,fetched=fetched,previousTime=previous if prev else None,
                           rateDelta=f["rate"]-prev["rate"] if prev else None,
                           basis=pct(num(f.get("index")),num(f.get("mark"))))
    high = c["high"]
    peak = c.get("peak")
    if not c["live"] and hourly:
        peak = num(hourly[2])
    broke = bool(peak and high and peak>high)
    more = dict(rates=rates, surge=surge, minute=minute, dayEnd=hour,
                daily=pct(num(day[4]),num(hourly[4])) if hourly and day else None,
                oi5=change(5), oi15=change(15), lsPrevious=ls0,
                lsChange=ls-ls0 if ls and ls0 else None, funding=funding,
                distance=pct(high,c["last"]), peak=peak if broke else None,
                retrace=pct(peak,c["last"]) if broke else None,
                failed=broke and c["breakout"] is False,
                minuteFetched=max((x[1] for x in observations.values()),default=None),
                received=received, sources=sources, flowEnd=flow_end, **flow(bars,flow_end))
    return more


def rule_state(c):
    if not c["live"] or "identity" in c["missing"] or not c.get("updated") or not c.get("last"):
        return {}
    if not 0<=c["time"]-c["updated"]<=15000:
        return {}
    checks={}
    rates=c.get("rates",{})
    five=rates.get(5,rates.get("5"))
    if five is not None:
        checks["jump"]=five>5
    if c["oi"] is not None and 0<=c["time"]-c["end"]<=FIVE:
        checks["interest"]=c["oi"]>=10
        if c["breakout"] is not None:
            checks["break_oi"]=bool(c["breakout"] and c["checks"]["oi"])
    fast=set(c.get("fast",()))
    if c.get("surge") is not None and any(x is not None for x in rates.values()):
        checks["momentum"]="surge" in fast and bool(fast & {"speed1","speed5","speed15"})
    return checks


def crossings(db,c):
    values=rule_state(c)
    if not values:
        return []
    key=f'{VENUE}/{MODEL}/{c["symbol"]}/desktop-v1'
    prev=db.execute("SELECT active FROM crossings WHERE id=?",(key,)).fetchone()
    old=prev[0] if prev else 0
    mask=old
    hits=[]
    for i,name in enumerate(("break_oi","jump","interest","momentum")):
        if name not in values:
            continue
        bit=1<<i
        if values[name]:
            mask |= bit
            if not old & bit:
                hits.append(name)
        else:
            mask &= ~bit
    if mask!=old:
        db.execute("INSERT OR REPLACE INTO crossings VALUES (?,?)",(key,mask))
    return hits


def warning(c,x):
    if x.get("failed"):
        return "Below the breakout level", "已跌回前高下方"
    rate=x["rates"].get("1")
    if rate is not None and rate<0:
        return f"1m {rate:+.2f}%", f"近1分钟回落 {abs(rate):.2f}%"
    if x.get("oiDifference") is not None and x["oiDifference"]<0:
        d=x["oiDifference"]
        return f"2H OI growth {d:+.2f} pp",f"2H 增幅回落 {abs(d):.2f} 个百分点"
    if c["ls"] is not None and not c["checks"]["ls"]:
        return "L/S above threshold", "账户多空比未达标"
    if x.get("buyPct") is not None and x["buyPct"]<50:
        return "Taker sells lead", "主动卖出占优"
    if c["live"] and any(v is None for v in c["checks"].values()):
        return "Incomplete inputs", "三项数据待核"
    if c["live"]:
        return "Awaiting hourly close", "等待整点收盘"
    return "Recomputed from raw data", "原始数据复算一致"


def save(db,c,created,reasons):
    if (not reasons or c["venue"]!=VENUE or c["model"]!=MODEL or
            not 0<=created-c["time"]<=(15000 if c["live"] else FIVE)):
        return None
    s=c["symbol"]
    last=db.execute("""SELECT created FROM desktop_alerts WHERE symbol=? AND model=?
        AND live=? ORDER BY created DESC LIMIT 1""",(s,MODEL,int(c["live"]))).fetchone()
    if last and created-last[0]<COOLDOWN:
        return None
    prior=db.execute("""SELECT snapshot FROM desktop_alerts WHERE symbol=? AND model=?
        AND created<=? ORDER BY created DESC LIMIT 1""",(s,MODEL,created)).fetchone()
    x=context(db,c,created)
    prior_oi=json.loads(prior[0])["oi"] if prior else None
    x["oiDifference"]=c["oi"]-prior_oi if c["oi"] is not None and prior_oi is not None else None
    x["warning"]=warning(c,x)
    key=f'{VENUE}/{MODEL}/{s}/{"live" if c["live"] else "close"}/{c["time"]}'
    inserted=db.execute("""INSERT OR IGNORE INTO desktop_alerts
        (id,symbol,model,live,created,reasons,snapshot) VALUES(?,?,?,?,?,?,?)""",
        (key,s,MODEL,int(c["live"]),created,dump(reasons),dump(dict(c,extra=x))))
    return (key,s,created) if inserted.rowcount else None


def confirmed(db,now,started):
    # Revisit pending closes only during the first five minutes, never play back outages.
    t=now-now%H
    if now-t>FIVE or t<started:
        return []
    jobs=[]
    for r in db.execute("""SELECT * FROM events WHERE boundary=? AND delivery!='history'
                         AND created BETWEEN ? AND ? AND reasons LIKE '%"ignition"%'
                         AND NOT EXISTS (SELECT 1 FROM desktop_alerts a WHERE
                         a.symbol=events.symbol AND a.model=? AND a.live=0 AND a.created>=?)""",
                         (t,t,now,MODEL,t)):
        c=json.loads(r["snapshot"])
        if c["live"] or c["time"]!=t or c["status"]!="TRIGGERED" or r["symbol"]!=c["symbol"]:
            continue
        replay=window(db,c["symbol"],t)
        if any(replay[k]!=c[k] for k in ("status","price","oi","ls","score","last","checks")):
            continue
        prev=window(db,c["symbol"],t-H)
        if prev["status"]=="TRIGGERED":
            continue
        job=save(db,c,now,["confirmed"])
        if job:
            jobs.append(job)
    return jobs


def depth_snapshot(symbol, book, at):
    if book.get("symbol",symbol)!=symbol or book.get("s",symbol)!=symbol:
        raise ValueError("wrong order book")
    ts=int(book["E"])
    if not 0<=at-ts<=5000:
        raise ValueError("stale order book")
    def levels(key,sign):
        data=[(num(a),num(b)) for a,b in book[key]]
        if (not data or any(not p or not q for p,q in data) or
                any((b[0]-a[0])*sign<=0 for a,b in zip(data,data[1:]))):
            raise ValueError("invalid side")
        return data
    bids,asks=levels("bids",-1),levels("asks",1)
    bid,ask=bids[0][0],asks[0][0]
    if bid>=ask:
        raise ValueError("crossed book")
    mid=(bid+ask)/2
    return dict(symbol=symbol,time=ts,received=at,bid=bid,ask=ask,spread=(ask-bid)*10000/mid,
                bidValue=sum(p*q for p,q in bids if p>=mid*.999),
                askValue=sum(p*q for p,q in asks if p<=mid*1.001),
                bidPartial=bids[-1][0]>mid*.999,askPartial=asks[-1][0]<mid*1.001)


def timed_depth(symbol, book, stop):
    # Exchange timestamps can lead this machine slightly. Keep the real receipt
    # time, and only expose a snapshot once the exchange time has arrived.
    received=clock()
    lead=int(book["E"])-received
    if lead>2000:
        raise ValueError("unexpected exchange clock")
    if lead>0 and stop.wait((lead+1)/1000):
        raise ValueError("stopping")
    snap=depth_snapshot(symbol,book,clock())
    snap["available"]=snap["received"]
    snap["received"]=received
    return snap


def depth_worker(m):
    db=connect(m.path)
    while not m.stop.is_set():
        try:
            key,s,created=m.depth_queue.get(timeout=1)
        except queue.Empty:
            continue
        if clock()-created>15000 or s not in m.info:
            continue
        try:
            book=m.api(DEPTH,symbol=s,limit=LIMIT)
            snap=timed_depth(s,book,m.stop)
            if snap["time"]<created or snap["received"]-created>20000:
                continue
            url=ROOT+DEPTH+"?"+urlencode(dict(symbol=s,limit=LIMIT))
            with db:
                db.execute("""UPDATE desktop_alerts SET book=?,book_raw=? WHERE id=?
                              AND symbol=? AND created=? AND book IS NULL""",
                           (dump(snap),dump(dict(source=url,data=book)),key,s,created))
        except (ValueError, KeyError, TypeError, IndexError, sqlite3.Error, OverflowError, RequestException):
            # An unavailable exchange snapshot must not affect the main market feed.
            pass
        m.stop.wait(.4)
    db.close()


def summaries(db):
    result=[]
    for r in db.execute("SELECT * FROM desktop_alerts WHERE model=? ORDER BY created DESC LIMIT 64",(MODEL,)):
        c=json.loads(r["snapshot"])
        x=c["extra"]
        labels=json.loads(r["reasons"])
        def val(v,d=2,percent=True):
            return "—" if v is None else (f"{v:+.{d}f}%" if percent else f"{v:.{d}f}")
        def text(lang):
            label=" + ".join(LABELS[name][lang] for name in labels)
            return (f'{label} · {val(c["price"])} · OI {val(c["oi"])} · L/S {val(c["ls"],4,False)}'
                    + " · "+x["warning"][lang])
        result.append(dict(id=r["id"],symbol=r["symbol"],time=c["time"],created=r["created"],
                           live=c["live"],text=text(0),zh=text(1),reasons=labels))
    return result


def alert(db,key):
    r=db.execute("SELECT * FROM desktop_alerts WHERE id=? AND model=?",(key,MODEL)).fetchone()
    if not r:
        return None
    return dict(id=key,card=json.loads(r["snapshot"]),reasons=json.loads(r["reasons"]),
                book=json.loads(r["book"]) if r["book"] else None)
