import json
import unittest
import tempfile
from pathlib import Path
from threading import Event
from unittest.mock import patch
from engine import put, row, window, H, FIVE
from feed import wait_for_close, recover_flow, missing_flow, ROOT
from alerts import context, MINUTE
from store import connect

T=480000*H
S="BTCUSDT"


def bars():
    return [[T-FIVE+n*MINUTE,"3","4","2","3","10",T-FIVE+(n+1)*MINUTE-1,"30",3,"6","18"]
            for n in range(5)]


class FlowRepair(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.db=connect(Path(temp.name)/"market.db")
        self.addCleanup(self.db.close)

    def test_wait_final_only_and_reject_far_future(self):
        event=dict(E=T,k=dict(x=True,T=T-1))
        with patch("feed.clock",side_effect=[T-200,T+1]), patch("threading.Event.wait",return_value=False) as wait:
            self.assertTrue(wait_for_close(event,Event()))
            wait.assert_called_once_with(.201)
        with patch("feed.clock",return_value=T-3000):
            self.assertFalse(wait_for_close(event,Event()))
            self.assertTrue(wait_for_close(dict(k=dict(x=False)),Event()))
        stop=Event()
        stop.set()
        with patch("feed.clock",return_value=T-200):
            self.assertFalse(wait_for_close(event,stop))

    @patch("feed.clock",return_value=T+9000)
    def test_fill_only_requested_symbol_and_immutable_legacy(self,clock):
        for b in bars()[:-1]:
            put(self.db,S,"minute",b[6]+1,b[:8],ROOT+"/test",T)
        symbols=[S,"1000BTCUSDT"]
        self.assertEqual(missing_flow(self.db,symbols,T),symbols)
        def api(path,**kw):
            self.assertEqual(kw,dict(symbol=S,interval="1m",startTime=T-FIVE,endTime=T-1,limit=5))
            return bars()
        self.assertTrue(recover_flow(self.db,api,S,T))
        self.assertEqual(missing_flow(self.db,symbols,T),["1000BTCUSDT"])
        self.assertEqual(len(json.loads(row(self.db,S,"minute",T-MINUTE)["payload"])),8)
        c=window(self.db,S,T)
        self.assertIsNone(context(self.db,c,T)["buyPct"])
        self.assertEqual(context(self.db,c,T+9001)["buyPct"],60)
        self.assertEqual(self.db.execute("SELECT count(*) FROM desktop_alerts").fetchone()[0],0)
        self.assertFalse(row(self.db,"1000BTCUSDT","minute",T))

    @patch("feed.clock",return_value=T+9000)
    def test_bad_slot_never_written(self,clock):
        bad=bars()
        bad[0][6]-=MINUTE
        self.assertFalse(recover_flow(self.db,lambda *a,**kw:bad,S,T))
        self.assertFalse(recover_flow(self.db,lambda *a,**kw:bars()[:3],S,T))
        self.assertFalse(recover_flow(self.db,lambda *a,**kw:bars(),S,T+FIVE))
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM raw").fetchone()[0],0)
