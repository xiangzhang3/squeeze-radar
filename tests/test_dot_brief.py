import unittest
import tempfile
from pathlib import Path
from store import connect
from engine import H, FIVE, VENUE, MODEL, close, put, dump
from dot_brief import run, read_db, triggers, COOLDOWN
from contextlib import closing

T=480000*H
S="DEMOUSDT"
A="11111111-1111-1111-1111-111111111111"
B="22222222-2222-2222-2222-222222222222"
URL="https://fapi.binance.com/test"


class BriefTests(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path=Path(tmp.name)/"market.db"
        self.dir=Path(tmp.name)/"local"
        self.db=connect(self.path)
        self.addCleanup(self.db.close)

    def cli(self,act,now=T,thread=A,key=None):
        return run(act,thread,key,now=now,path=self.path,folder=self.dir)

    def signal(self,t=T,reasons=("breakout","oi"),delivery="local",**changes):
        c=dict(live=True,venue=VENUE,model=MODEL,symbol=S,time=t,updated=t,end=t-t%FIVE,
               last=110,price=10,status="PREVIEW",breakout=True,oi=7.2,ls=0.8,
               high=109,checks=dict(price=True,oi=True,ls=True),missing=[],score=100,
               rates={"1":-0.6,"5":1.1},fast=[],notes="PRIVATE_LITERAL")
        c.update(changes)
        with self.db:
            self.db.execute("INSERT INTO events VALUES(?,?,?,?,?,?,?,NULL)",
                            (str(t),S,t-t%H,dump(reasons),dump(c),delivery,t))
        return c

    def test_preview_is_readonly_and_minimal(self):
        self.signal()
        with closing(read_db(self.path)) as db:
            self.assertEqual(db.execute("pragma query_only").fetchone()[0],1)
        text=self.cli("preview")[0]["text"]
        self.assertIn("未确认",text)
        self.assertIn("100/100",text)
        self.assertIn("回落",text)
        self.assertNotIn("PRIVATE_LITERAL",text)
        self.assertFalse(self.dir.exists())

    def test_missing_recipient_and_wrong_thread_fail_closed(self):
        self.signal()
        self.assertFalse(self.cli("route")["bound"])
        with self.assertRaises(ValueError):
            self.cli("claim")
        self.cli("bind")
        self.assertEqual(self.cli("route")["thread"],A)
        for act in ("bind","claim"):
            with self.assertRaises(ValueError):
                self.cli(act,thread=B)

    def test_history_expiry_and_new_hour(self):
        self.signal(T-1000)
        self.signal(T,delivery="history")
        self.signal(T+1,updated=T-91000)
        self.signal(T+2,venue="unrelated")
        self.assertEqual(self.cli("preview",T+1000),[])
        self.signal(T+1000)
        self.assertEqual(self.cli("preview",T+12*60000),[])

    def test_bind_excludes_previous_records(self):
        self.signal()
        self.cli("bind",T+1)
        self.assertEqual(self.cli("claim",T+2),[])

    def test_ordinary_breakout_or_surge_silent(self):
        self.signal(T,reasons=("breakout",),oi=2,checks=dict(price=True,oi=False,ls=True))
        self.signal(T+1,reasons=("surge",),fast=["surge"],surge=5.7,breakout=False)
        self.assertEqual(self.cli("preview",T+5),[])

    def test_only_significant_new_crossings(self):
        c=self.signal(oi=2.2,checks=dict(price=True,oi=False,ls=True),rates={"5":5.0})
        self.assertEqual(triggers(c,{"breakout","speed5"}),[])
        c["rates"]["5"]=5.001
        self.assertTrue(triggers(c,{"speed5"}))
        c.update(oi=10,fast=["speed1","surge"],surge=4.2,rates={"1":2.5})
        self.assertTrue(triggers(c,{"oi"}))
        self.assertTrue(triggers(c,{"surge"}))
        self.assertFalse(triggers(c,{"ls"}))

    def test_coalescing_and_no_retry(self):
        self.cli("bind",T-1)
        self.signal()
        self.signal(T+1)
        rows=self.cli("claim",T+1)
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]["key"],str(T+1))
        self.assertEqual(self.cli("claim",T+2),[])
        self.cli("unknown",T+2,key=rows[0]["key"])
        self.signal(T+5000)
        self.assertEqual(self.cli("claim",T+5000),[])
        self.signal(T+COOLDOWN+5)
        new=self.cli("claim",T+COOLDOWN+5)
        self.assertEqual(len(new),1)
        self.cli("accepted",T+COOLDOWN+6,key=new[0]["key"])
        self.assertEqual(self.cli("claim",T+COOLDOWN+7),[])

    def test_stale_stats_and_future_funding(self):
        self.signal(T+1000,end=T-FIVE)
        self.assertEqual(self.cli("preview",T+1000),[])
        self.signal(T+2000,("speed5",),rates={"5":6.0},end=T-FIVE)
        with self.db:
            put(self.db,S,"funding",T,dict(rate=9.9),URL,T+10000)
        text=self.cli("preview",T+2000)[0]["text"]
        self.assertIn("数量 OI 待核",text)
        self.assertIn("资金费率 待核",text)
        self.assertNotIn("100/100",text)

    def test_closed_confirmation_bypasses_live_cooldown(self):
        self.cli("bind",T-20000)
        self.signal(T-9000)
        self.assertEqual(len(self.cli("claim",T-1000)),1)
        info=dict(symbol=S,status="TRADING",contractType="PERPETUAL",underlyingType="COIN",
                  quoteAsset="USDT",marginAsset="USDT")
        with self.db:
            put(self.db,S,"identity",T,info,URL,T)
            put(self.db,S,"hour",T,[T-H,"100","111","98","110","4",T-1,"25"],URL,T)
            for t,v in [(T-2*H,"100"),(T,"104")]:
                put(self.db,S,"oi",t,dict(symbol=S,timestamp=t,sumOpenInterest=v),URL,T)
            put(self.db,S,"ls",T,dict(symbol=S,timestamp=T,longShortRatio="0.81"),URL,T)
            close(self.db,S,T,T+1000)
        # Newly bound recipients must not receive a late result for a past bar.
        late=Path(self.dir).parent/"late"
        run("bind",B,now=T+500,path=self.path,folder=late)
        self.assertEqual(run("claim",B,now=T+2000,path=self.path,folder=late),[])
        self.assertEqual(self.cli("preview",T+10*60000+1),[])
        report=self.cli("claim",T+2000)
        self.assertEqual(len(report),1)
        self.assertIn("收盘已确认",report[0]["text"])
        self.assertEqual(self.cli("claim",T+3000),[])
        self.db.execute("DELETE FROM raw WHERE kind='ls'")
        self.db.commit()
        self.assertEqual(self.cli("preview",T+3000),[])


if __name__=="__main__":
    unittest.main()
