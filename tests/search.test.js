const assert = require("node:assert/strict");
const {normalizePair,findMarkets}=require("../client/search.js");
const cards=["ETHBTCUSDT","BTCSTUSDT","BTCUSDT","1000PEPEUSDT","ETHUSDT","中文USDT"]
  .map(symbol=>({symbol}));
const matches=s=>findMarkets(cards,normalizePair(s)).map(x=>x.symbol);
for(const s of ["btc/usdt","btc-usdt","  BTC USDT ", "ＢＴＣ／ＵＳＤＴ","BTCUSDT.P"]) {
  assert.equal(matches(s)[0],"BTCUSDT");
}
assert.deepEqual(matches("btc"),["BTCUSDT","BTCSTUSDT","ETHBTCUSDT"]);
assert.deepEqual(matches("pepe"),["1000PEPEUSDT"]);
assert.deepEqual(matches("中文"),["中文USDT"]);
assert.deepEqual(matches("nonexistent"),[]);
assert.equal(matches("").length,cards.length);
