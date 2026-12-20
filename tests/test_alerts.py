from pathlib import Path
from tempfile import TemporaryDirectory
import json
import unittest
from unittest.mock import patch
from threading import Event
from types import SimpleNamespace
from queue import Queue

from alerts import (context, crossings, save, confirmed, summaries, alert, depth_snapshot,
                    depth_worker, timed_depth, COOLDOWN, MINUTE, rule_state)
from engine import H,FIVE,VENUE,MODEL,put,window,close,row
from feed import ingest,ROOT
from store import connect

T=480000*H
S="DEMOUSDT"
URL=ROOT+"/test"


def kline(t,step=MINUTE,opening=100,last=102,amount=100,buy=70):
    return [t-step,str(opening),str(max(103,last)),"99",str(last),"11",t-1,str(amount),10,"2",str(buy)]


def book(symbol=S,stamp=T+100):
    return dict(symbol=symbol,E=stamp,bids=[["99.99","10"],["99","20"]],
                asks=[["100.01","3"],["101","5"]])


class DesktopAlerts(unittest.TestCase):
    def setUp(self):
        temp=TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path=Path(temp.name)/"market.db"
        self.db=connect(self.path)
        self.addCleanup(self.db.close)

    def seed(self,s=S):
        info=dict(symbol=s,status="TRADING",contractType="PERPETUAL",underlyingType="COIN",
                  quoteAsset="USDT",marginAsset="USDT")
        for ts in (T-H,T):
            put(self.db,s,"identity",ts,info,URL,T)
        for i in range(25):
            put(self.db,s,"hour",T-i*H,kline(T-i*H,H,last=110 if not i else 100),URL,T)
        for n,q in ((0,110),(1,108),(3,105),(24,100)):
            ts=T-n*FIVE
            put(self.db,s,"oi",ts,dict(symbol=s,timestamp=ts,sumOpenInterest=q),URL,T)
        for ts,v in ((T,.72),(T-H,.76)):
            put(self.db,s,"ls",ts,dict(symbol=s,timestamp=ts,longShortRatio=v),URL,T)
        for i in range(21):
            ts=T-i*MINUTE
            put(self.db,s,"minute",ts,kline(ts,amount=400 if not i else 100),URL,T)
        for i,rate in ((0,-.012),(1,.001)):
            ts=T-i*MINUTE
            put(self.db,s,"funding",ts,dict(rate=rate,time=ts,next=T+H,mark=102,index=100),URL,T)

    def card(self,t=T+1000):
        k=dict(t=T,T=T+H-1,i="1h",x=False,s=S,o="100",l="98",h="117",c="116",q="105",v="2")
        ingest(self.db,S,dict(s=S,E=t,k=k),t)
        c=window(self.db,S,t,True)
        return dict(c,rates={1:-.4,5:6,15:7},fast=["speed5"],surge=2,limits={})

    def test_websocket_preserves_quote_buy(self):
        k=dict(t=T-MINUTE,T=T-1,i="1m",x=True,s=S,o="100",l="99",h="102",c="101",
               q="1000",v="10",V="5",Q="505",n=10)
        ingest(self.db,S,dict(s=S,E=T,k=k),T)
        raw=json.loads(row(self.db,S,"minute",T)["payload"])
        self.assertEqual(raw[8:11],[10,"5","505"])

    def test_aligned_values_and_original_scoring(self):
        self.seed()
        c=window(self.db,S,T)
        before=json.dumps(c)
        x=context(self.db,c,T+1)
        self.assertEqual(json.dumps(c),before)
        self.assertEqual((x["daily"],x["surge"],x["quote5"],x["buyPct"],x["delta5"]),(10,4,800,43.75,-100))
        self.assertAlmostEqual(x["oi5"],(110/108-1)*100)
        self.assertAlmostEqual(x["oi15"],(110/105-1)*100)
        self.assertAlmostEqual(x["lsChange"],-.04)
        self.assertAlmostEqual(x["funding"]["rateDelta"],-.013)
        self.assertEqual(x["funding"]["basis"],2)
        self.assertEqual(c["score"],80)

    def test_five_minute_flow_uses_completed_exchange_slot(self):
        self.seed()
        for n in (1,2,3):
            ts=T+n*MINUTE
            put(self.db,S,"minute",ts,kline(ts,amount=900,buy=800),URL,ts)
        c=self.card(T+3*MINUTE+100)
        x=context(self.db,c,c["time"])
        self.assertEqual(x["minute"],T+3*MINUTE)
        self.assertEqual(x["flowEnd"],T)
        self.assertEqual((x["quote5"],x["buyPct"],x["delta5"]),(800,43.75,-100))

    def test_no_cross_symbol_no_forward_fill_no_lookahead(self):
        self.seed()
        self.seed("1000DEMOUSDT")
        self.db.execute("UPDATE raw SET fetched=? WHERE symbol=? AND kind='minute' AND ts=?",(T+2,S,T))
        c=window(self.db,S,T)
        self.assertIsNone(context(self.db,c,T)["buyPct"])
        self.db.execute("UPDATE raw SET payload=? WHERE symbol=? AND kind='minute' AND ts=?",
                        (json.dumps(kline(T)[:8]),S,T))
        self.assertIsNone(context(self.db,c,T+2)["delta5"])
        self.db.execute("DELETE FROM raw WHERE symbol=? AND kind='oi' AND ts=?",(S,T-FIVE))
        self.assertIsNone(context(self.db,c,T+5)["oi5"])
        live=self.card(T+FIVE+1)
        self.assertIsNone(context(self.db,live,T+FIVE+1)["funding"])
        self.assertNotIn("interest",rule_state(live))

    def test_independent_threshold_edges_and_persistent_cooldown(self):
        self.seed()
        c=self.card()
        a=dict(c,oi=5,breakout=False,rates={5:5},fast=["speed5"])
        self.assertEqual(crossings(self.db,a),[])
        self.assertEqual(set(crossings(self.db,c)),{"jump","interest","break_oi"})
        first=save(self.db,c,c["time"],["jump"])
        self.db.commit()
        db=connect(self.path)
        self.addCleanup(db.close)
        self.assertEqual(crossings(db,c),[])
        self.assertEqual(crossings(db,a),[])
        self.assertIsNone(save(db,c,c["time"]+100,crossings(db,c)))
        self.assertEqual(len(summaries(db)),1)
        self.assertIn("回落",summaries(db)[0]["zh"])
        c["last"]=1
        self.assertEqual(alert(db,first[0])["card"]["last"],116)
        self.assertIsNotNone(save(db,dict(c,time=c["time"]+COOLDOWN),c["time"]+COOLDOWN,["jump"]))

    def test_only_combinations_and_no_stale_tick(self):
        self.seed()
        c=dict(self.card(),rates={1:1.3,5:1.2},fast=["speed1"],oi=2,breakout=False)
        self.assertFalse(crossings(self.db,c))
        c["fast"].append("surge")
        self.assertEqual(crossings(self.db,c),["momentum"])
        self.assertFalse(rule_state(dict(c,updated=T-15001)))
        self.assertFalse(rule_state(dict(c,missing=["identity"])))

    def test_only_first_close_and_late_history_silent(self):
        self.seed()
        c=self.card()
        save(self.db,dict(c,time=T-1000,updated=T-1000,end=T-FIVE),T-1000,["jump"])
        close(self.db,S,T,T+1000)
        self.assertFalse(confirmed(self.db,T+2000,T+1))
        self.assertFalse(confirmed(self.db,T+FIVE+1,T-H))
        self.assertEqual(len(confirmed(self.db,T+2000,T-H)),1)
        self.assertFalse(confirmed(self.db,T+3000,T-H))
        self.assertEqual(len(summaries(self.db)),2)
        self.assertFalse(summaries(self.db)[0]["live"])

    def test_book_limits_and_freshness(self):
        x=depth_snapshot(S,book(),T+200)
        self.assertAlmostEqual(x["spread"],2)
        self.assertAlmostEqual(x["bidValue"],999.9)
        self.assertFalse(x["askPartial"])
        short=book()
        short["asks"].pop()
        self.assertTrue(depth_snapshot(S,short,T+200)["askPartial"])
        for wrong in (book("FAKEUSDT"),book(stamp=T-5000),book(stamp=T+201),
                      dict(book(),bids=[["101","2"]])):
            with self.assertRaises(ValueError):
                depth_snapshot(S,wrong,T+200)

    def test_book_clock_lead_is_buffered_and_actual_receipt_preserved(self):
        with patch("alerts.clock",side_effect=[T,T+201]), patch("threading.Event.wait",return_value=False) as wait:
            snap=timed_depth(S,book(stamp=T+200),Event())
            wait.assert_called_once_with(.201)
            self.assertEqual((snap["received"],snap["time"],snap["available"]),(T,T+200,T+201))
        with patch("alerts.clock",return_value=T):
            with self.assertRaises(ValueError):
                timed_depth(S,book(stamp=T+2500),Event())

    def test_depth_attaches_only_to_matching_event(self):
        self.seed()
        c=self.card()
        key,s,t=save(self.db,c,c["time"],["jump"])
        self.db.commit()
        stop=Event()
        def api(*args,**kwargs):
            stop.set()
            return book(stamp=t+10)
        m=SimpleNamespace(api=api,stop=stop,info={S:{}},path=self.path,depth_queue=Queue())
        m.depth_queue.put((key,s,t))
        with patch("alerts.clock",return_value=t+100):
            depth_worker(m)
        record=alert(self.db,key)
        self.assertEqual(record["book"]["symbol"],s)
        self.assertGreater(record["book"]["time"],record["card"]["time"])
