"""Audit the browser's scoring against the desktop engine with public closed bars."""
import json
from pathlib import Path
import shutil
import subprocess
import unittest
from engine import H, put, window
from store import connect

ROOT = Path(__file__).resolve().parents[1]


class BrowserParity(unittest.TestCase):
    @unittest.skipUnless(shutil.which('node'), 'Requires Node for browser parity')
    def test_closed_cards(self):
        fixture = json.loads((ROOT / 'web/archive.json').read_text())
        t = fixture['end']
        js = """
const {scan}=require('./web/model.js'), a=require('./web/archive.json');
console.log(JSON.stringify(a.rows.map(r=>scan(r,a.end,true))));
"""
        results = json.loads(subprocess.check_output(['node', '-e', js], cwd=ROOT))
        db = connect(':memory:')
        self.addCleanup(db.close)
        source = "https://fapi.binance.com/"
        self.assertEqual(len(results), 30)
        for r, web in zip(fixture["rows"], results):
            s = r["symbol"]
            identity = dict(symbol=s,contractType="PERPETUAL",status="TRADING",
                            quoteAsset="USDT",marginAsset="USDT",underlyingType="COIN")
            put(db, s, "identity", t, identity, source+"fapi/v1/exchangeInfo", t)
            for start, o, h, l, c, q in r['hours']:
                bar=[start,o,h,l,c,None,start+H-1,q]
                put(db,s,"hour",start+H,bar,source+"fapi/v1/klines",t)
            for kind, key in (("oi","sumOpenInterest"),("ls","longShortRatio")):
                for ts, value in r[kind]:
                    put(db,s,kind,ts,{"symbol":s,key:value,"timestamp":ts},source+"futures/data/",t)
            desktop=window(db,s,t)
            with self.subTest(symbol=s):
                self.assertEqual(desktop['score'],web['points'])
                self.assertEqual(list(desktop['checks'].values()),web['checks'][:3])
                self.assertEqual(desktop['status']=='TRIGGERED',web['confirmed'])
                self.assertEqual(desktop['last'],web['price'])
