# Squeeze Radar

**[Download v0.2.0 for Apple Silicon](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.2.0/Squeeze-Radar-0.2.0-macOS-arm64.dmg)** · [All releases](https://github.com/xiangzhang3/squeeze-radar/releases) · [中文说明](#中文说明)

Track unusual moves in Binance USDT perpetual crypto contracts. Live alerts show what changed. The hourly view lets you check whether the move held at the close and reproduce the ranking from its inputs. The app runs on your Mac without exchange credentials or order access.

## Mac downloads

| Date (UTC+8) | Release | Installer | Changes |
| --- | --- | --- | --- |
| 2026-12-19 | [v0.2.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.2.0) | [Mac · arm64 DMG](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.2.0/Squeeze-Radar-0.2.0-macOS-arm64.dmg) | Ranked table with a card toggle, linked candlestick and turnover chart, keyboard navigation and clickable alerts. |
| 2026-12-19 | [v0.1.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.1.0) | [Mac · arm64 DMG](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.1.0/Squeeze-Radar-0.1.0-macOS-arm64.dmg) | Card view, live alerts, hourly replay, Binance public market data and local SQLite storage. |

These are early test builds for Apple Silicon running macOS 14 or later. They are locally signed and have not been notarized by Apple. Gatekeeper may block opening them. The source build instructions below provide another way to run the scanner.

1. Download the DMG, verify the SHA-256 below and open the disk image. Drag Squeeze Radar into Applications. Quit a running copy before replacing it.
2. Launch the app and allow several minutes for the first scan. The live and replay counts show how many contracts have usable inputs. Choose **中文** in the header for Chinese.
3. Select a row to see the closed hourly candles and turnover. Use ↑ and ↓ to compare contracts, / to search, and Cards to change layouts. Select **1H close** and **Replay** to inspect raw observations.
4. Closing the window keeps monitoring active. Quit the app to stop. Sleep, logout and network loss interrupt coverage. Recent windows are requested again when the app reconnects. The installer does not add a login item.

## What a signal means

- **Live alerts** track a breakout above the previous 20 completed hourly highs, a jump in quantity open interest (OI), abnormal turnover and 1, 5 or 15-minute price jumps. Rolling returns need local samples. Adaptive limits require at least 30 non-overlapping historical returns. A 5-minute gain above 5% is an independent alert.
- **Hourly confirmation** requires a positive return from the hourly open, more than 2% growth in quantity OI over two hours and a global long/short account ratio at or below 0.90. These are example thresholds. Funding is displayed separately. A missing input keeps confirmation unknown.
- **Rank** awards 15, 30 and 15 points for those checks plus 20 for turnover at least twice the preceding 20-hour average and 20 for a breakout. Missing scoring inputs leave the total blank. Scores do not estimate the chance of a profit. These observations cannot establish who traded or whether a squeeze occurred.

Market data comes from the [Binance REST API](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/market-data) and [WebSocket streams](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/ws-streams/market). REST statistics update in batches. Stale or incomplete data can leave gaps. Times use UTC+8. Market data stays in `~/Library/Application Support/Squeeze Radar Community/market.db`. The read-only HTTP interface binds to the local machine on port 18745. Avoid exposing it on a network.

## Run from source

Use Python 3.12. Quit the bundled app first. The initial watchlist contains BTCUSDT and ETHUSDT. Omit `--watch` for the entire eligible market.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m unittest discover -s tests -v
.venv/bin/python radar.py --watch
```

Open [the local scanner](http://127.0.0.1:18745/signals). Building the app additionally requires Xcode Command Line Tools and PyInstaller.

```sh
.venv/bin/python -m pip install 'pyinstaller>=6.15,<7'
PYTHON=.venv/bin/python bash mac/build.sh
```

## Verify downloads

Run `shasum -a 256 ~/Downloads/Squeeze-Radar-0.2.0-macOS-arm64.dmg` and compare the result to the corresponding line.

```text
474221340884f25417656d8617f2d62f3c436c173e60e3b8e775ce742606b97f  Squeeze-Radar-0.2.0-macOS-arm64.dmg
c9a1b36f8423743f5d63dd27ecaab62e7113f38142f7877241b6612a5f082836  Squeeze-Radar-0.1.0-macOS-arm64.dmg
```

## 中文说明

**[下载 v0.2.0 · Apple Silicon](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.2.0/Squeeze-Radar-0.2.0-macOS-arm64.dmg)** · [全部版本](https://github.com/xiangzhang3/squeeze-radar/releases)

轧空雷达扫描币安 USDT 本位加密永续合约。盘中先提示异常变化，整点后可从原始数据复算上一小时结果。无需交易所密钥，不下单。

| 日期（北京时间） | 版本 | 安装包 | 更新内容 |
| --- | --- | --- | --- |
| 2026-12-19 | [v0.2.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.2.0) | [Mac · arm64 DMG](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.2.0/Squeeze-Radar-0.2.0-macOS-arm64.dmg) | 增加排行与卡片切换、联动 K 线和成交额、方向键切换及点击提醒定位合约。 |
| 2026-12-19 | [v0.1.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.1.0) | [Mac · arm64 DMG](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.1.0/Squeeze-Radar-0.1.0-macOS-arm64.dmg) | 首版卡片、盘中提醒、整点收盘复算、币安公开数据与本地 SQLite 存储。 |

适用 Apple Silicon 和 macOS 14 及以上系统。测试版仅做本地签名，未经 Apple 公证，系统可能阻止启动。请先核对上方 SHA-256。打开 DMG，将应用拖到“应用程序”。升级前退出旧版本。也可以按上方命令从源码运行。

界面默认英文，点击右上角 **中文** 切换。首次启动需要几分钟补采。点选排行中的合约，右侧查看已收盘小时 K 线与成交额。用 ↑ 和 ↓ 对比相邻合约，按 / 搜索，也可以切回卡片。 选择 **1H 收盘 → 收盘复算** 核对来源、时间和数值。关闭窗口继续监控，退出应用后停止。休眠、注销或断网会中断采集。公开安装包不会添加登录项。

公开示例的三项收盘条件为小时价涨、两小时数量 OI 增幅严格大于 2%、全球账户多空比不高于 0.90。资金费率单独展示。短时涨速、放量和突破可提前提示。缺数保留待核状态。分数仅供排序，不能推断收益、操作者身份或轧空是否已经发生。
