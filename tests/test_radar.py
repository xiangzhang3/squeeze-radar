import json
import unittest
from tempfile import TemporaryDirectory
from pathlib import Path

from engine import (H, FIVE, VENUE, WATCH, put, close, window, stored, deliver, preview_events,
                    eligible, row, transitions, dump)
from feed import ROOT, INFO, ingest, apply, fetch
from fast import pulse, limits, MINUTE
from radar import evidence, bars
from feed import watchlist
from store import connect

T = 480000*H
S = WATCH[0]
INFO_ROW = dict(symbol=S,status="TRADING",contractType="PERPETUAL",
                underlyingType="COIN",quoteAsset="USDT",marginAsset="USDT")


def bar(t,p="100",vol="100",interval=H):
    return [t-interval,"100",str(max(float(p),101)),"99",p,"10",t-1,vol]


def packet(t,p="102",completed=False):
    return dict(s=S,E=t,k=dict(s=S,t=T,T=T+H-1,o="100",h="110",l="99",c=p,
                                q="245",v="2",x=completed,i="1h"))


class Radar(unittest.TestCase):
    def setUp(self):
        self.dir=TemporaryDirectory()
        self.path=Path(self.dir.name)/"unit.db"
        self.db=connect(self.path)

    def tearDown(self):
        self.db.close()
        self.dir.cleanup()

    def save(self,k,t,v):
        put(self.db,S,k,t,v,ROOT+"/test",T+H)

    def seed(self,oi="104",ls="0.90",p="102",hours=20):
        self.save("identity",T,INFO_ROW)
        for i in range(hours,0,-1):
            self.save("hour",T-i*H,bar(T-i*H))
        self.save("hour",T,bar(T,p,"210"))
        for t,v in ((T-2*H,"100"),(T,oi)):
            self.save("oi",t,dict(symbol=S,timestamp=t,sumOpenInterest=v,sumOpenInterestValue="99999"))
        if ls:
            self.save("ls",T,dict(symbol=S,timestamp=T,longShortRatio=ls))

    def test_exact_boundary_not_ignited(self):
        self.seed(oi="102")
        c=close(self.db,S,T,T)
        self.assertEqual((c["oi"],c["score"],c["status"]),(2,70,"NOT_TRIGGERED"))

    def test_independent_score_and_trigger(self):
        self.seed(oi="102.0001",hours=19)
        c=close(self.db,S,T,T)
        self.assertEqual((c["status"],c["score"]),("TRIGGERED",None))
        self.assertIn("volume",c["missing"])

    def test_no_ignition_on_flat_price(self):
        self.seed(p="100")
        self.assertEqual(close(self.db,S,T,T)["status"],"NOT_TRIGGERED")

    def test_missing_ls_never_zero_or_lookahead(self):
        self.seed(ls=None)
        self.save("ls",T+FIVE,dict(symbol=S,timestamp=T+FIVE,longShortRatio=".3"))
        c=close(self.db,S,T,T)
        self.assertEqual((c["score"],c["status"],c["ls"]),(None,"UNKNOWN",None))
        self.assertEqual(self.db.execute("SELECT count(*) FROM events").fetchone()[0],0)

    def test_recompute_from_raw_after_restart(self):
        self.seed()
        with self.db:
            close(self.db,S,T,T)
        self.db.close()
        self.db=connect(self.path)
        r=evidence(self.db,S,T)
        self.assertTrue(r["match"])
        self.assertEqual(r["recomputed"]["score"],100)
        self.assertEqual(len(r["raw"]),25)
        self.assertEqual(self.db.execute("SELECT value FROM degenview_scores").fetchone()[0],100)

    def test_idempotent_after_restart(self):
        self.seed()
        with self.db:
            for _ in range(3):
                close(self.db,S,T,T,True)
        calls=[]
        def once(e):
            calls.append(e["id"])
            return True
        deliver(self.db,once,lambda:T)
        self.db.close()
        self.db=connect(self.path)
        with self.db:
            close(self.db,S,T,T,True)
        deliver(self.db,once,lambda:T)
        self.assertEqual(len(calls),1)

    def test_no_blind_retry(self):
        self.seed()
        with self.db:
            close(self.db,S,T,T,True)
        deliver(self.db,lambda _:False,lambda:T)
        self.assertEqual(self.db.execute("SELECT delivery FROM events").fetchone()[0],"unknown")

    def test_preview_cannot_confirm(self):
        self.seed()
        ingest(self.db,S,packet(T+1000),T+1000)
        c=window(self.db,S,T+1000,True)
        self.assertEqual(c["status"],"PREVIEW")
        self.assertIsNone(row(self.db,S,"hour",T+H))
        preview_events(self.db,c,T+1000)
        preview_events(self.db,c,T+2000)
        self.assertEqual(self.db.execute("SELECT count(*) FROM events").fetchone()[0],1)
        self.assertEqual(window(self.db,S,T+100000,True)["status"],"UNKNOWN")
        with self.assertRaises(ValueError):
            close(self.db,S,T+H,T)

    def test_backfill_gap(self):
        def api(path,**params):
            if "klines" in path:
                return [] if params["interval"]=="1m" else [bar(T-i*H) for i in range(21,0,-1)]+[bar(T,"102","210")]
            if "openInterest" in path:
                return [dict(symbol=S,timestamp=t,sumOpenInterest=v) for t,v in [(T-2*H,"100"),(T,"104")]]
            return [dict(symbol=S,timestamp=T,longShortRatio=".85")]
        batch=fetch(api,S,T+3000,2)
        partial=[r for r in batch[2] if r[1]!="oi"]
        apply(self.db,INFO_ROW,S,T,(T-H,T,partial,[]),T+5000)
        self.assertEqual(stored(self.db,S,T)["status"],"UNKNOWN")
        for _ in range(2):
            apply(self.db,INFO_ROW,S,T,batch,T+FIVE+1)
        self.assertTrue(evidence(self.db,S,T)["match"])
        self.assertEqual(stored(self.db,S,T)["score"],100)
        self.assertEqual([r[0] for r in self.db.execute("SELECT delivery FROM events")],["history"])

    def test_rolling_alert_and_hard_line(self):
        self.seed(oi="100",p="100")
        ingest(self.db,S,packet(T+2000,"100"),T+2000)
        now=T+FIVE+2000
        ingest(self.db,S,packet(now,"106"),now)
        c=window(self.db,S,now,True)
        self.assertEqual(pulse(self.db,c,now,([None]*495,{1:None,5:9,15:None})),["speed5"])
        self.assertIsNone(c["rates"][15])
        self.assertEqual(c["rates"][5],6)
        self.assertNotEqual(c["status"],"TRIGGERED")

    def test_adaptive_baseline_requires_history(self):
        self.assertIsNone(limits([None]*495)[5])
        calm=[bar(T-i*MINUTE,interval=MINUTE) for i in reversed(range(495))]
        self.assertEqual(limits(calm)[5],2)
        noisy=[bar(T-i*MINUTE, "110" if i%2 else "89", interval=MINUTE) for i in reversed(range(495))]
        self.assertGreater(limits(noisy)[5],2)

    def test_filters_and_venue_separation(self):
        self.assertTrue(eligible(INFO_ROW))
        for item in (dict(status="SETTLING"),dict(underlyingType="STOCK"),dict(quoteAsset="USDC"),dict(contractType="CURRENT_QUARTER")):
            self.assertFalse(eligible({**INFO_ROW,**item}))
        with self.assertRaises(ValueError):
            put(self.db,S,"hour",T,bar(T),"https://www.okx.com",T)
        with self.assertRaises(ValueError):
            self.save("ls",T,dict(symbol="OTHER",timestamp=T,longShortRatio=".1"))

    def test_no_repeat_triggers_and_loss(self):
        self.seed()
        c=window(self.db,S,T)
        self.assertEqual(transitions(c,c),[])
        self.assertEqual(transitions(c,{**c,"status":"NOT_TRIGGERED"}),["lost"])


    def test_30_unique_watchlist_with_fallback(self):
        self.assertEqual(len(set(WATCH)),30)
        entries=list(WATCH[2:])+["ALT1USDT","ALT2USDT","ALT3USDT"]
        selected=watchlist(entries)
        self.assertEqual(len(set(selected)),30)
        self.assertTrue(set(selected)<=set(entries))

    def test_candle_aggregation_and_missing_minute(self):
        for i in range(15):
            if i!=7:
                self.save("minute",T-i*MINUTE,bar(T-i*MINUTE,str(101+i),"12",MINUTE))
        self.assertNotIn("c",bars(self.db,S,"15m",T)[-1])
        self.save("minute",T-7*MINUTE,bar(T-7*MINUTE,"108","12",MINUTE))
        self.assertEqual(bars(self.db,S,"15m",T)[-1],
                         dict(t=T,o=100,h=115,l=99,c=101,v=180))
        self.assertEqual(bars(self.db,S,"5m",T)[-1]["v"],60)
        self.assertEqual(bars(self.db,S,"1m",T-1)[-1]["c"],102)

    def test_chart_uses_exact_quantity_and_ratio(self):
        self.seed()
        candle=bars(self.db,S,"1h",T+H-1)[-1]
        self.assertEqual(candle["t"],T)
        self.assertEqual(candle["oi"],104)
        self.assertEqual(candle["ls"],float(json.loads(row(self.db,S,"ls",T)["payload"])["longShortRatio"]))
        self.assertNotIn("oi",bars(self.db,S,"1h",T-H)[-1])

    def test_no_forward_fill_or_future_chart_stats(self):
        for i in range(10):
            self.save("minute",T-i*MINUTE,bar(T-i*MINUTE,interval=MINUTE))
        self.save("oi",T-FIVE,dict(symbol=S,timestamp=T-FIVE,sumOpenInterest="11"))
        self.save("ls",T,dict(symbol=S,timestamp=T,longShortRatio="1.4"))
        candles=bars(self.db,S,"5m",T)
        self.assertEqual(candles[-2]["oi"],11)
        self.assertNotIn("oi",candles[-1])
        self.assertNotIn("ls",candles[-2])
        self.assertEqual(candles[-1]["ls"],1.4)
        self.assertNotIn("ls",bars(self.db,S,"1m",T)[-1])

    def test_missing_candle_never_attaches_timed_stats(self):
        self.seed()
        self.assertEqual(bars(self.db,S,"15m",T)[-1],{"t":T})

if __name__=="__main__":
    unittest.main()
