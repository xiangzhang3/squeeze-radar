# Squeeze Radar

**[Download v0.4.0 for Apple Silicon](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.4.0/Squeeze-Radar-0.4.0-macOS-arm64.dmg)** · [All releases](https://github.com/xiangzhang3/squeeze-radar/releases) · [中文说明](#中文说明)

**Developer** · [Telegram @xiangzhang1](https://t.me/xiangzhang1)  
**Build** · v0.4.0 · 2026-12-19 17:15 UTC+8

Track unusual moves in Binance USDT perpetual crypto contracts. Live alerts show what changed. The hourly view lets you check whether the move held at the close and reproduce the ranking from its inputs. The app runs on your Mac without exchange credentials or order access.

## Explore a contract

Use the top bar to check live feed coverage, hourly advances and declines, and how many contracts are ready for replay. Blue marks selections. Green and red indicate direction. Click a column to reverse its sort order. Click a star to edit your watchlist on this device. Edits affect only the display.

The chart shows up to 24 completed intervals. Select **Turnover**, **OI** or **L/S** below the quote. The OI line uses contract quantity. L/S uses global account counts. Both use samples at the exact candle close on 5m, 15m and 1h charts. The 1m chart shows turnover only. Missing values stay blank.

The table and cards show 30 contracts per page. The watchlist also starts with 30 active contracts. The full scanner continues monitoring all eligible markets. Click a contract to open a larger chart and choose **1m, 5m, 15m or 1h**. Move over a candle for open, high, low, close and USDT turnover. Only completed intervals appear. A missing minute leaves a gap instead of a fabricated candle.

## Mac downloads

| Published (UTC+8) | Release | Installer | Changes |
| --- | --- | --- | --- |
| [GitHub](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.4.0) | [v0.4.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.4.0) | [Mac · arm64 DMG](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.4.0/Squeeze-Radar-0.4.0-macOS-arm64.dmg) | Graphite workspace, sortable columns, local favorites and synchronized turnover, quantity OI and account L/S charts. |
| 2026-12-19 01:20 | [v0.3.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.3.0) | [Mac · arm64 DMG](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.3.0/Squeeze-Radar-0.3.0-macOS-arm64.dmg) | 30 contracts per page and watchlist, expanded candlesticks with four intervals, and a developer contact link. |
| 2026-12-19 01:06 | [v0.2.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.2.0) | [Mac · arm64 DMG](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.2.0/Squeeze-Radar-0.2.0-macOS-arm64.dmg) | Ranked table with a card toggle, linked candlestick and turnover chart, keyboard navigation and clickable alerts. |
| 2026-12-19 01:05 | [v0.1.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.1.0) | [Mac · arm64 DMG](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.1.0/Squeeze-Radar-0.1.0-macOS-arm64.dmg) | Card view, live alerts, hourly replay, Binance public market data and local SQLite storage. |

These are early test builds for Apple Silicon running macOS 14 or later. They are locally signed and have not been notarized by Apple. Gatekeeper may block opening them. The source build instructions below provide another way to run the scanner.

1. Download the DMG, verify the SHA-256 below and open the disk image. Drag Squeeze Radar into Applications. Quit a running copy before replacing it.
2. Launch the app and allow several minutes for the first scan. The live and replay counts show how many contracts have usable inputs. Choose **中文** in the header for Chinese.
3. Select a row to expand the chart. Use ↑ and ↓ to compare contracts, / to search, and the grid icon to change layouts. Select **1H close** and **Replay** to inspect raw observations.
4. Closing the window keeps monitoring active. Quit the app to stop. Sleep, logout and network loss interrupt coverage. Recent windows are requested again when the app reconnects. The installer does not add a login item.

## What a signal means

- **Live alerts** track a breakout above the previous 20 completed hourly highs, a jump in quantity open interest (OI), abnormal turnover and 1, 5 or 15-minute price jumps. Rolling returns need local samples. Adaptive limits require at least 30 non-overlapping historical returns. A 5-minute gain above 5% is an independent alert.
- **Hourly confirmation** requires a positive return from the hourly open, more than 2% growth in quantity OI over two hours and a global long/short account ratio at or below 0.90. These are example thresholds. Funding is displayed separately. A missing input keeps confirmation unknown.
- **Rank** awards 15, 30 and 15 points for those checks plus 20 for turnover at least twice the preceding 20-hour average and 20 for a breakout. Missing scoring inputs leave the total blank. Scores do not estimate the chance of a profit. These observations cannot establish who traded or whether a squeeze occurred.

Market data comes from the [Binance REST API](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/market-data) and [WebSocket streams](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/ws-streams/market). REST statistics update in batches. Stale or incomplete data can leave gaps. Times use UTC+8. Market data stays in `~/Library/Application Support/Squeeze Radar Community/market.db`. The read-only HTTP interface binds to the local machine on port 18745. Avoid exposing it on a network.

## Run from source

Use Python 3.12. Quit the bundled app first. The watchlist uses 30 example contracts, substituting other active contracts if needed. Omit `--watch` for the entire eligible market.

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

Run `shasum -a 256 ~/Downloads/Squeeze-Radar-0.4.0-macOS-arm64.dmg` and compare the result to the corresponding line.

```text
12fb99a9dc2031573a11fc935322a025be14b6412fe50ea3ca4d39655c9cf4f4  Squeeze-Radar-0.4.0-macOS-arm64.dmg
687f48c95d1a7c1cdb74bebfb1029ff78995f5286f907ece42071930e76b758c  Squeeze-Radar-0.3.0-macOS-arm64.dmg
474221340884f25417656d8617f2d62f3c436c173e60e3b8e775ce742606b97f  Squeeze-Radar-0.2.0-macOS-arm64.dmg
c9a1b36f8423743f5d63dd27ecaab62e7113f38142f7877241b6612a5f082836  Squeeze-Radar-0.1.0-macOS-arm64.dmg
```

## 中文说明

**[下载 v0.4.0 · Apple Silicon](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.4.0/Squeeze-Radar-0.4.0-macOS-arm64.dmg)** · [全部版本](https://github.com/xiangzhang3/squeeze-radar/releases)

**开发者** · [Telegram @xiangzhang1](https://t.me/xiangzhang1)  
**构建时间** · 2026-12-19 17:15（北京时间）

顶部显示在线行情、小时涨跌分布和收盘复算覆盖情况。蓝色表示选中，红绿表示涨跌。点击表头可正反排序，点击星标可增删本机自选，不影响全市场扫描。

图表最多展示 24 个完整周期。5 分钟、15 分钟和 1 小时图可切换成交额、数量 OI 和全球账户多空比。统计值与收盘时间严格对齐，缺项留空。1 分钟图只显示成交额。

默认每页显示 30 个交易对，重点关注为 30 个在交易合约。点击排行、卡片或提醒可查看放大 K 线，支持 1 分钟、5 分钟、15 分钟、1 小时。悬停查看开高低收和成交额，缺分钟数据会保留空位。

轧空雷达扫描币安 USDT 本位加密永续合约。盘中先提示异常变化，整点后可从原始数据复算上一小时结果。无需交易所密钥，不下单。

| 发布时间（北京时间） | 版本 | 安装包 | 更新内容 |
| --- | --- | --- | --- |
| [GitHub](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.4.0) | [v0.4.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.4.0) | [Mac · arm64 DMG](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.4.0/Squeeze-Radar-0.4.0-macOS-arm64.dmg) | 石墨深灰工作区、蓝色选中态、表头排序、本机自选，以及与 K 线同窗的成交额、数量 OI 和账户多空比。 |
| 2026-12-19 01:20 | [v0.3.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.3.0) | [Mac · arm64 DMG](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.3.0/Squeeze-Radar-0.3.0-macOS-arm64.dmg) | 默认每页和重点关注均为 30 个交易对。点击放大 K 线，可切换四个周期。新增开发者 Telegram 入口。 |
| 2026-12-19 01:06 | [v0.2.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.2.0) | [Mac · arm64 DMG](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.2.0/Squeeze-Radar-0.2.0-macOS-arm64.dmg) | 增加排行与卡片切换、联动 K 线和成交额、方向键切换及点击提醒定位合约。 |
| 2026-12-19 01:05 | [v0.1.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.1.0) | [Mac · arm64 DMG](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.1.0/Squeeze-Radar-0.1.0-macOS-arm64.dmg) | 首版卡片、盘中提醒、整点收盘复算、币安公开数据与本地 SQLite 存储。 |

适用 Apple Silicon 和 macOS 14 及以上系统。测试版仅做本地签名，未经 Apple 公证，系统可能阻止启动。请先核对上方 SHA-256。打开 DMG，将应用拖到“应用程序”。升级前退出旧版本。也可以按上方命令从源码运行。

界面默认英文，点击右上角 **中文** 切换。首次启动需要几分钟补采。点选排行中的合约，可展开图表。用 ↑ 和 ↓ 对比相邻合约，按 / 搜索，也可以切回卡片。 选择 **1H 收盘 → 收盘复算** 核对来源、时间和数值。关闭窗口继续监控，退出应用后停止。休眠、注销或断网会中断采集。公开安装包不会添加登录项。

公开示例的三项收盘条件为小时价涨、两小时数量 OI 增幅严格大于 2%、全球账户多空比不高于 0.90。资金费率单独展示。短时涨速、放量和突破可提前提示。缺数保留待核状态。分数仅供排序，不能推断收益、操作者身份或轧空是否已经发生。
