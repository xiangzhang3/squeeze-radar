"""Deterministic point-in-time ranking, separate from the ignition test."""
import json
import math
from decimal import Decimal
from datetime import datetime, timezone, timedelta

VENUE = "binance-usdm"
WATCH = ("BTCUSDT", "ETHUSDT", "XLMUSDT", "ICPUSDT") + tuple(x + "USDT" for x in "RENDER FET SOL BNB XRP DOGE ADA AVAX LINK DOT LTC BCH TRX TON SUI APT NEAR ARB OP AAVE UNI ETC FIL INJ ATOM WLD".split())
MODEL = "example-1"
H = 3_600_000
FIVE = 300_000
TZ = timezone(timedelta(hours=8))


def fmt(t):
    return datetime.fromtimestamp(t / 1000, TZ).strftime("%m-%d %H:%M")


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def num(v, zero=False):
    try:
        x = float(v)
        return x if math.isfinite(x) and (x > 0 or (zero and x == 0)) else None
    except (TypeError, ValueError):
        return None


def pct(a, b):
    # The binary threshold is tested separately, without display rounding.
    return float((Decimal(str(b)) / Decimal(str(a)) - 1) * 100) if a and b else None


def eligible(row):
    return (row.get("contractType") == "PERPETUAL" and row.get("status") == "TRADING"
            and row.get("quoteAsset") == "USDT" and row.get("marginAsset") == "USDT"
            and row.get("underlyingType") == "COIN" and row.get("symbol", "").endswith("USDT"))


def put(db, s, kind, t, payload, url, fetched):
    if not url.startswith(("https://fapi.binance.com/", "wss://fstream.binance.com/")):
        raise ValueError("unexpected market")
    if kind in ("oi", "ls", "identity") and payload.get("symbol") != s:
        raise ValueError("symbol mismatch")
    if kind in ("oi","ls") and (payload.get("timestamp") != t or t % FIVE or t > fetched):
        raise ValueError("invalid sample time")
    interval = H if kind == "hour" else 60000
    if kind in ("hour", "minute") and (t % interval or payload[0] != t-interval or payload[6]+1 != t or t > fetched):
        raise ValueError("incomplete hour")
    # Raw observations are immutable. A live tick is a rolling cache only.
    op = "REPLACE" if kind == "tick" else "IGNORE"
    db.execute(f"INSERT OR {op} INTO raw VALUES (?,?,?,?,?,?,?)",
               (VENUE, s, kind, t, url, fetched, dump(payload)))


def row(db, s, kind, t):
    return db.execute("SELECT * FROM raw WHERE venue=? AND symbol=? AND kind=? AND ts=?",
                      (VENUE, s, kind, t)).fetchone()


def window(db, s, t, live=False):
    """Closed uses exact t, t-2h. Preview uses the latest common 5m sample only."""
    refs = {}
    def get(k, at):
        r = row(db, s, k, at)
        if r:
            refs[k + "/" + str(at)] = [r["url"], r["fetched"]]
            return json.loads(r["payload"])
        return None
    edge = t - t % H if live else t-H
    if live:
        current = get("tick", edge)
        if not current or not -2000 <= t-current["event"] <= 90000:
            current = None
        bar = current["k"] if current else None
        end = t - t % FIVE
        # Never promote a stale sample to a later time.
        if not (row(db,s,"oi",end) and row(db,s,"ls",end)):
            end -= FIVE
        identity = get("identity", edge)
    else:
        if t % H:
            raise ValueError("expected a whole hour")
        current = None
        bar = get("hour", t)
        end = t
        identity = get("identity", t)
    valid = bool(identity and eligible(identity) and identity["symbol"] == s)
    bars = [get("hour", edge-i*H) for i in range(20)]
    prices = [num(b[4]) if b else None for b in bars]
    volumes = [num(b[7], True) if b else None for b in bars]
    highs = [num(b[2]) if b else None for b in bars]
    start, last, quote = (num(bar[1]),num(bar[4]),num(bar[7],True)) if bar else (None,)*3
    p = pct(start,last)
    oi0 = num((get("oi",end-2*H) or {}).get("sumOpenInterest"))
    oi1 = num((get("oi",end) or {}).get("sumOpenInterest"))
    oi = pct(oi0,oi1)
    ls = num((get("ls",end) or {}).get("longShortRatio"))
    previous_ls = num((get("ls",end-H) or {}).get("longShortRatio")) if live else None
    if live and t-end > FIVE:
        oi0=oi1=oi=ls=None
    baseline = sum(volumes)/20 if None not in volumes else None
    volume = quote / baseline if quote is not None and baseline else None
    high = max(highs) if all(highs) else None
    breakout = last > high if high and last else None
    checks = {"price": p > 0 if p is not None else None,
              "oi": Decimal(str(oi1)) > Decimal("1.02") * Decimal(str(oi0)) if oi0 and oi1 else None,
              "ls": ls <= 0.90 if ls else None}
    missing = [k for k,v in checks.items() if v is None]
    if not valid:
        missing.append("identity")
    status = ("UNKNOWN" if missing else "PREVIEW" if live else
              "TRIGGERED" if all(checks.values()) else "NOT_TRIGGERED")
    if volume is None:
        missing.append("volume")
    if breakout is None:
        missing.append("breakout")
    # The score is deliberately independent of TRIGGERED. No reweighting of missing inputs.
    parts = {"price": (15 if checks["price"] else 0) if p is not None else None,
             "oi": (30 if checks["oi"] else 0) if oi is not None else None,
             "ls": (15 if checks["ls"] else 0) if ls else None,
             "volume": (20 if volume >= 2 else 0) if volume is not None else None,
             "breakout": (20 if breakout else 0) if breakout is not None else None}
    score = sum(parts.values()) if not missing else None
    reasons = [k for k,v in parts.items() if v]
    against = [k for k,v in parts.items() if v == 0]
    return dict(symbol=s, venue=VENUE, model=MODEL, time=t, end=end, live=live, status=status,
                last=last, start=start, price=p, oi0=oi0, oi1=oi1, oi=oi, ls=ls,previous_ls=previous_ls,
                volume=volume, quote=quote, baseline=baseline, high=high, breakout=breakout,
                score=score, parts=parts, checks=checks, missing=missing,
                coverage=round((6-len(missing))*100/6), reasons=reasons, against=against,
                points=prices[::-1]+[last], refs=refs,
                **({"peak":num(bar[2]) if bar else None} if live else {}),
                updated=(current["event"] if current else None) if live else t if bar else None)


def stored(db,s,t):
    r = db.execute("SELECT card FROM metrics WHERE venue=? AND symbol=? AND boundary=? AND model=?",
                   (VENUE,s,t,MODEL)).fetchone()
    return json.loads(r[0]) if r else None


def transitions(old, now):
    if now["status"] == "UNKNOWN" or now["live"]:
        return []
    active = now["status"] == "TRIGGERED"
    if not old or old["status"] == "UNKNOWN":
        return ["ignition"] if active else []
    diff = []
    if active != (old["status"] == "TRIGGERED"):
        diff.append("ignition" if active else "lost")
    if now["breakout"] and old["breakout"] is False:
        diff.append("breakout")
    if now["checks"]["oi"] and not old["checks"]["oi"]:
        diff.append("oi")
    if now["checks"]["ls"] != old["checks"]["ls"]:
        diff.append("ls")
    if now["volume"] is not None and old["volume"] is not None and now["volume"] >= 2 > old["volume"]:
        diff.append("volume")
    return diff


def close(db,s,t,now,notify=False):
    if t > now:
        raise ValueError("future bar")
    card = window(db,s,t)
    db.execute("INSERT OR REPLACE INTO metrics VALUES (?,?,?,?,?)",(VENUE,s,t,MODEL,dump(card)))
    reasons = transitions(stored(db,s,t-H),card)
    if reasons:
        mode = ("history" if now-t > 5*60000 else "pending" if notify else "local")
        key = f"{VENUE}/{s}/{t}/{MODEL}"
        db.execute("INSERT OR IGNORE INTO events VALUES(?,?,?,?,?,?,?,NULL)",
                   (key,s,t,dump(reasons),dump(card),mode,now))
    return card


def deliver(db, send, clock):
    for event in db.execute("SELECT * FROM events WHERE delivery='pending' ORDER BY boundary").fetchall():
        key = event["id"]
        with db:
            state = "history" if clock()-event["boundary"] > FIVE else "sending"
            if not db.execute("UPDATE events SET delivery=? WHERE id=? AND delivery='pending'",
                              (state,key)).rowcount or state == "history":
                continue
        # A timeout is ambiguous. Keep it for manual reconciliation, never retry blindly.
        try:
            result = "sent" if send(dict(event)) else "unknown"
        except Exception:
            result = "unknown"
        with db:
            db.execute("UPDATE events SET delivery=?, sent=? WHERE id=?",
                       (result,clock() if result=="sent" else None,key))


def preview_events(db, card, now):
    """Persist the armed state to suppress duplicate crossings across restarts."""
    if not card["live"] or "identity" in card["missing"]:
        return
    s = card["symbol"]
    hour = now - now % H
    tests = {"breakout":card["breakout"], "oi":card["checks"]["oi"]}
    for n in [1,5,15]:
        if card.get("rates",{}).get(n) is not None:
            tests["speed"+str(n)] = "speed"+str(n) in card["fast"]
    if card.get("surge") is not None and card.get("updated"):
        tests["surge"] = "surge" in card["fast"]
    hits=[]
    for name,test in tests.items():
        if test is None or (name == "oi" and now-card["end"] > FIVE):
            continue
        key = f"{VENUE}/{s}/live/{name}"
        old = db.execute("SELECT active FROM crossings WHERE id=?", (key,)).fetchone()
        if old and old[0]==int(test):
            continue
        db.execute("INSERT OR REPLACE INTO crossings VALUES (?,?)",(key,int(test)))
        if test and not (old and old[0]):
            start = hour if name in ("oi","breakout") else now-10*60000
            recent=db.execute("""SELECT 1 FROM events WHERE symbol=? AND created>=?
                AND json_extract(snapshot,'$.live')=1 AND EXISTS
                (SELECT 1 FROM json_each(reasons) WHERE value=?)""",(s,start,name)).fetchone()
            if not recent:
                hits.append(name)
    if hits:
        db.execute("INSERT OR IGNORE INTO events VALUES(?,?,?,?,?,'local',?,NULL)",
                   (f"{VENUE}/{s}/live/{now}",s,hour,dump(hits),dump(card),now))


def compact(card):
    return {k:v for k,v in card.items() if k!="refs"} if card else None
