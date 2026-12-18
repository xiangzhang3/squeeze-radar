"""Per-symbol movement alerts. Only uses samples known at the observation time."""
from statistics import median
from engine import VENUE, H, FIVE, dump, json, num, pct, row

MINUTE = 60000
FLOORS = {1:1.0, 5:2.0, 15:3.5}


def limits(bars):
    """Prior non-overlapping windows, excluding the last 15m from every baseline."""
    out = {}
    for n, floor in FLOORS.items():
        samples = []
        for end in range(len(bars)-15,n-1,-n):
            first, last = bars[end-n], bars[end-1]
            if first and last and all(bars[end-n:end]):
                change=pct(num(first[1]), num(last[4]))
                if change is not None:
                    samples.append(change)
        if len(samples) < 30:
            out[n] = None
            continue
        center = median(samples)
        sigma = 1.4826 * median(abs(x-center) for x in samples)
        out[n] = round(max(floor,center+4*sigma),4)
    return out


def history(db,s,edge):
    rows = db.execute("""SELECT ts,payload FROM raw WHERE venue=? AND symbol=?
                         AND kind='minute' AND ts>? AND ts<=? ORDER BY ts""",
                      (VENUE,s,edge-495*MINUTE,edge))
    lookup = {r[0]:json.loads(r[1]) for r in rows}
    bars = [lookup.get(edge-i*MINUTE) for i in reversed(range(495))]
    return bars,limits(bars)


def pulse(db,card,now,baseline):
    """Evaluate rolling windows against real samples, never synthesize missing seconds."""
    s=card["symbol"]
    bars,thresholds=baseline
    tick=card["updated"]
    rates, anchors, hits = {}, {}, []
    ok=tick and 0<=now-tick<=15000 and "identity" not in card["missing"] and card["last"]
    if ok:
        for n in FLOORS:
            target=tick-n*MINUTE
            r=db.execute("""SELECT ts,payload FROM raw WHERE venue=? AND symbol=? AND kind='sample'
                            AND ts BETWEEN ? AND ? ORDER BY ts DESC LIMIT 1""",
                         (VENUE,s,target-3000,target)).fetchone()
            if r:
                a=num(json.loads(r[1]))
                anchors[n]=[r[0],a]
                rates[n]=pct(a,card["last"])
            else:
                rates[n]=None
            rate=rates[n]
            if rate is not None and ((thresholds[n] is not None and rate>=thresholds[n])
                                     or (n==5 and rate>5)):
                hits.append("speed"+str(n))
    vols=[num(b[7],True) if b else None for b in bars[-21:]]
    relative=None
    if None not in vols and sum(vols[:-1])>0:
        relative=vols[-1]*20/sum(vols[:-1])
    if ok and relative is not None and relative>=3 and num(bars[-1][4]) and num(bars[-1][1]) and pct(bars[-1][1],bars[-1][4])>=0.5:
        hits.append("surge")
    card.update(rates=rates, anchors=anchors, limits=thresholds, surge=relative, fast=hits)
    return hits
