"""Format individual public-market alerts for a verified Dot thread.

No network or trading access. A separately configured adapter may forward only
the 'text' field. No messaging service or destination is bundled.
"""
import argparse
from contextlib import contextmanager, closing
from datetime import datetime
import json
import math
import os
from pathlib import Path
import re
import sqlite3
import tempfile
import time

from engine import FIVE, H, MODEL, TZ, VENUE, window

from radar import DEFAULT as DATABASE

STATE = DATABASE.parent / "brief-state"
COOLDOWN = 30 * 60_000
FRESH = 10 * 60_000
RECIPIENT = "verified thread"


def stamp(ts, pattern="%m-%d %H:%M:%S"):
    return datetime.fromtimestamp(ts / 1000, TZ).strftime(pattern)


def finite(v):
    return type(v) in (int, float) and math.isfinite(v)


def fmt(v, spec, suffix=""):
    return format(v, spec) + suffix if finite(v) else "待核"


def triggers(c, reasons):
    """Only new crossings. 100 points never implies hourly confirmation."""
    if not c["live"]:
        if "ignition" in reasons and c["status"] == "TRIGGERED":
            return ["完整 1H 收盘，三项点火条件首次同时达标"]
        return []
    rates = c.get("rates", {})
    five = rates.get("5")
    oi = c.get("oi")
    high = c.get("breakout") is True
    active = set(c.get("fast", []))
    speed = active & {"speed1", "speed5", "speed15"}
    result = []
    if finite(five) and five > 5 and "speed5" in reasons:
        result.append("5 分钟涨幅超过 5%")
    if finite(oi) and oi >= 10 and "oi" in reasons:
        result.append("2 小时数量 OI 增幅达到 10%")
    if high and c["checks"]["oi"] and reasons & {"oi", "breakout"}:
        result.append("突破此前 20 根完整小时线高点 " + fmt(c["high"], ".9g") + "，2H 数量 OI 增幅超过 2%")
    if speed and "surge" in active and reasons & (speed | {"surge"}):
        n = next(i for i in ("5", "1", "15") if "speed" + i in speed)
        result.append(n + " 分钟急涨 " + fmt(rates.get(n), "+.2f", "%")
                      + "，分钟成交额为基线的 " + fmt(c["surge"], ".2f", " 倍"))
    return result


def funding_at(db, symbol, ts):
    r = db.execute("""SELECT ts,payload FROM raw WHERE venue=? AND symbol=?
        AND kind='funding' AND ts BETWEEN ? AND ? AND fetched<=?
        ORDER BY ts DESC LIMIT 1""", (VENUE, symbol, ts-180000, ts, ts)).fetchone()
    if not r:
        return "待核"
    return fmt(json.loads(r["payload"]).get("rate"), "+.4f", "%") + "（" + stamp(r["ts"], "%H:%M") + "）"


def brief(db, record, now):
    if record["delivery"] == "history" or record["created"] > now:
        return None
    c = json.loads(record["snapshot"])
    s, ts, live = c["symbol"], c["time"], c["live"]
    if (c["venue"] != VENUE or c["model"] != MODEL or s != record["symbol"]
            or not re.fullmatch(r"[\w]{1,40}USDT", s) or "identity" in c["missing"]
            or not 0 <= record["created"]-ts <= FIVE):
        return None
    if live:
        if c.get("status") not in ("PREVIEW","UNKNOWN"):
            return None
        if ts != record["created"] or ts//H != now//H:
            return None
        if not c.get("updated") or not -2000 <= ts-c["updated"] <= 90000:
            return None
        if not 0 <= ts-c["end"] <= FIVE:
            c["oi"] = c["ls"] = None
            c["checks"]["oi"] = c["checks"]["ls"] = None
            c["score"] = None
    elif ts != record["boundary"] or ts % H:
        return None
    hits = triggers(c, set(json.loads(record["reasons"])))
    if not hits:
        return None
    if not live:
        check = window(db, s, ts)
        if any(check[k] != c[k] for k in ("status","last","price","oi","ls","checks","score")):
            return None
    stage = "盘中未确认" if live else "1H 收盘已确认"
    price_label = "本小时" if live else "1H 收盘"
    timing = "（" + stamp(c["end"], "%H:%M") + "）" if finite(c["oi"]) or finite(c["ls"]) else ""
    price = f'{price_label} {fmt(c["price"], "+.2f", "%")} · {fmt(c["last"], ".9g")} USDT'
    if live and finite(c["rates"].get("5")):
        price += ' · 5m ' + fmt(c["rates"]["5"], "+.2f", "%")
    if not live and finite(c.get("volume")):
        price += ' · 成交额为前 20 小时均值的 ' + fmt(c["volume"], ".2f", " 倍")
    counter = []
    for k, label in (("price","价涨"),("oi","OI 增幅"),("ls","多空比")):
        if c["checks"][k] is False:
            counter.append(label + "未达标")
    if live and (c["rates"].get("1") or 0) < 0:
        counter.append("近 1 分钟回落 " + fmt(-c["rates"]["1"], ".2f", "%"))
    if live:
        counter.append("等 " + stamp(ts-ts%H+H, "%H:%M") + " 收盘核验")
    text = "\n".join([
        f'【{s} · {stage}】币安永续 · {stamp(ts)} 北京时间',
        " · ".join(hits),
        price,
        f'2H 数量 OI {fmt(c["oi"], "+.2f", "%")} · 全球账户多空比 {fmt(c["ls"], ".4f")}{timing}',
        "资金费率 " + funding_at(db, s, ts) + " · 排序分 " +
        (str(c["score"]) + "/100" if finite(c["score"]) else "待核"),
        "，".join(counter) if live else "原始数据复算一致",
    ])
    return dict(key=record["id"], symbol=s, created=record["created"],
                stage="live" if live else "closed", text=text)


def candidates(db, now, after, ledger):
    rows = db.execute("""SELECT * FROM events WHERE created>=? AND created<=?
                AND delivery!='history' ORDER BY created DESC,id DESC""", (after, now))
    by_asset = {}
    for record in rows:
        if record["id"] in ledger:
            continue
        # A late REST update can be written after binding for an earlier close.
        # Use the exchange boundary for closed bars and event time for previews.
        item = brief(db, record, now)
        if not item:
            continue
        if item["stage"] == "closed" and record["boundary"] < after:
            continue
        symbol = item["symbol"]
        if any(v["symbol"] == symbol and v["stage"] == item["stage"]
               and item["created"] - v["created"] < COOLDOWN for v in ledger.values()):
            continue
        if symbol not in by_asset or (item["stage"] == "closed" and by_asset[symbol]["stage"] == "live"):
            by_asset[symbol] = item
    return list(by_asset.values())


@contextmanager
def locked_state(folder):
    folder.mkdir(parents=True, exist_ok=True, mode=0o700)
    target = folder / "state.json"
    with (folder/"lock").open("a+b") as lock:
        if os.name == "nt":
            import msvcrt
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(lock, fcntl.LOCK_EX)
        state = json.loads(target.read_text()) if target.exists() else {}
        yield state
        with tempfile.NamedTemporaryFile("w", dir=folder, delete=False) as f:
            json.dump(state, f, ensure_ascii=False)
            f.flush()
            os.fsync(f.fileno())
        os.replace(f.name, target)


def read_db(path):
    db = sqlite3.connect(path.as_uri()+"?mode=ro", uri=True, timeout=4)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA query_only=ON")
    db.execute("BEGIN")
    return db


def run(action, thread=None, key=None, *, now=None, path=DATABASE, folder=STATE):
    now = now if now is not None else time.time_ns()//1_000_000
    if action == "route":
        f = folder / "state.json"
        state = json.loads(f.read_text()) if f.exists() else {}
        if state.get("recipient") != RECIPIENT or not state.get("thread"):
            return {"bound": False}
        return {"bound": True, "recipient": RECIPIENT, "thread":state["thread"]}
    if action == "preview":
        with closing(read_db(path)) as db:
            return candidates(db, now, now-FRESH, {})
    if not thread or not re.fullmatch(r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}", thread):
        raise ValueError("verified conversation ID required")
    with locked_state(folder) as state:
        if action == "bind" and not state:
            state.update(recipient=RECIPIENT, thread=thread, since=now, ledger={})
        if state.get("thread") != thread or state.get("recipient") != RECIPIENT:
            raise ValueError("unbound or different recipient")
        ledger = state["ledger"]
        if action == "bind":
            return {"recipient": RECIPIENT, "since":state["since"]}
        if action in ("accepted","unknown"):
            if key not in ledger or ledger[key]["delivery"] != "claimed":
                raise ValueError("not an outstanding claim")
            ledger[key]["delivery"] = action
            return {"delivery": action}
        if action != "claim":
            raise ValueError("invalid command")
        for k in [k for k,v in ledger.items() if now-v["created"] > 7*24*H]:
            del ledger[k]
        with closing(read_db(path)) as db:
            result = candidates(db, now, max(now-FRESH,state["since"]),ledger)
        for item in result:
            ledger[item["key"]] = dict(symbol=item["symbol"], created=item["created"],
                                       stage=item["stage"], delivery="claimed")
        return result


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=("preview","route","bind","claim","accepted","unknown"))
    parser.add_argument("--thread")
    parser.add_argument("--key")
    args=parser.parse_args()
    print(json.dumps(run(args.action, args.thread, args.key), ensure_ascii=False, indent=2))
