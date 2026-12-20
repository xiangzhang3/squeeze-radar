"""Reconcile tradable contracts, reconnect sharded streams and page REST snapshots."""
from concurrent.futures import ThreadPoolExecutor, wait, FIRST_COMPLETED
from threading import Event, Thread
import math
from engine import H, WATCH, put, dump, VENUE, num
from feed import ROOT, INFO, discover, stream, clock, fetch, apply
from store import connect
from notify import send
from engine import deliver

FUNDING="/fapi/v1/premiumIndex"


def inventory(m):
    db=connect(m.path)
    group=Event()
    previous=()
    while not m.stop.is_set():
        try:
            items,count,stamp=discover(m.api,m.full)
            symbols=tuple(k for k,v in items.items() if v)
            if not symbols:
                raise ValueError("empty universe")
            m.verified=stamp
            m.info={s:items[s] for s in symbols}
            m.count=count
            m.error=""
            if symbols!=previous:
                group.set()
                group=Event()
                previous=symbols
                for i in range(0,len(symbols),64):
                    subset=frozenset(symbols[i:i+64])
                    Thread(target=stream,args=(subset,m.inbox,m.repair,group),daemon=True).start()
            now=clock()
            with db:
                for s,item in m.info.items():
                    put(db,s,"identity",now-now%H,item,ROOT+INFO,stamp)
            funding={}
            for f in m.api(FUNDING):
                if f.get("symbol") in m.info and -2000<=clock()-f["time"]<=180000:
                    rate=float(f["lastFundingRate"])*100
                    if math.isfinite(rate):
                        funding[f["symbol"]]=dict(rate=rate,time=f["time"],next=f["nextFundingTime"],
                                                  mark=num(f.get("markPrice")),index=num(f.get("indexPrice")))
            if funding:
                # Wait for the exchange's rounded tick time before making a sample visible.
                m.stop.wait(max(0,(max(v["time"] for v in funding.values())-clock())/1000))
            m.funding=funding
            with db:
                for s,item in funding.items():
                    put(db,s,"funding",item["time"],item,ROOT+FUNDING,clock())
        except Exception as exc:
            m.error="Metadata or funding update delayed · "+type(exc).__name__
        m.stop.wait(60)
    group.set()


def reconcile(m):
    db=connect(m.path)
    due={}
    pool=ThreadPoolExecutor(max_workers=8)
    pending={}
    def grab(s,depth):
        return fetch(m.api,s,clock(),depth)
    last_hour=0
    while not m.stop.is_set():
        try:
            now=clock()
            if m.repair.is_set():
                m.repair.clear()
                # Prioritize never-synced contracts over already repaired ones.
                for symbol in due:
                    due[symbol]=min(due[symbol],now)
            if now//H!=last_hour:
                last_hour=now//H
                due.clear()
            if now-m.verified<180000:
                ready=[s for s in m.info if due.get(s,0)<=now and s not in pending.values()]
                ready.sort(key=lambda s:(s not in WATCH, due.get(s,0)))
                for s in ready[:8-len(pending)]:
                    latest=db.execute("""SELECT max(boundary) FROM metrics
                         WHERE venue=? AND symbol=?""",(VENUE,s)).fetchone()[0]
                    depth=8 if not latest else min(38,max(2,2+(now-latest)//H))
                    pending[pool.submit(grab,s,depth)]=s
            if not pending:
                m.stop.wait(1)
                continue
            completed,_=wait(list(pending),timeout=1,return_when=FIRST_COMPLETED)
            for job in completed:
                s=pending.pop(job)
                due[s]=clock()+(60000 if s in WATCH else 240000)
                batch=job.result()
                if s not in m.info or clock()-m.verified>180000:
                    continue
                info=m.info[s]
                m.errors[s]=apply(db,info,s,m.verified,batch,clock(),m.notify)
                m.baselines.pop(s,None)
                if m.notify:
                    deliver(db,send,clock)
        except Exception as exc:
            m.error="Backfill retry pending · "+type(exc).__name__
            m.stop.wait(2)


def repair_flow(m):
    """Bounded gap repair, independent of the slower all-market OI cycle."""
    from feed import missing_flow, recover_flow, FIVE
    db=connect(m.path)
    attempted={}
    last=0
    while not m.stop.is_set():
        now=clock()
        end=now-now%FIVE
        if end!=last:
            last=end
            attempted.clear()
        if not m.info or now-m.verified>=180000 or now-end<7000:
            m.stop.wait(1)
            continue
        missing=[]
        try:
            missing=missing_flow(db,m.info,end)
            for s in missing:
                if m.stop.is_set() or clock()>=end+FIVE or clock()-m.verified>=180000:
                    break
                if s not in m.info or attempted.get(s,0)>=2:
                    continue
                attempted[s]=attempted.get(s,0)+1
                try:
                    if recover_flow(db,m.api,s,end):
                        m.baselines.pop(s,None)
                except (ValueError,KeyError,TypeError,IndexError,OverflowError,OSError):
                    pass
                m.stop.wait(.12)
        except Exception as exc:
            m.error="Minute repair delayed · "+type(exc).__name__
        m.stop.wait(12 if missing else 30)
    db.close()
