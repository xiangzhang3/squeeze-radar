# Squeeze Radar Web

[Market radar](https://squeeze-radar-three.vercel.app/) · [Hourly close](https://squeeze-radar-three.vercel.app/#closed) · [Installer downloads](https://squeeze-radar-three.vercel.app/#downloads) · [中文说明](#中文说明)

## 2026-12-21 20:13 UTC+8 · Open without an installer

- Open the market link on a phone or computer. The Downloads page now offers **Open radar** before the desktop installers, even when release statistics are unavailable.
- Use **Save & share → Copy link** to share the market homepage in the current language. The link leaves out search terms, contract selections and watchlists.
- In Safari on macOS 14 or later, choose **File → Add to Dock → Add** from the market page. Name the shortcut **Squeeze Radar Web**. [Apple guide](https://support.apple.com/en-us/104996)
- The web app still needs a connection and a visible window to refresh. For monitoring after the window closes, use the desktop app. The v0.6.1 desktop installers have not changed.

## 2026-12-21 15:14 UTC+8 · Web preview for desktop v0.6.1

- Open a market to inspect up to 24 completed candles at 1m, 5m, 15m or 1h. Press / to search, then Enter to open a result. Stars are local to this browser.
- The page reads public Binance USDT perpetual data directly. The changing market list, prices and funding are independent of the desktop database. The currently selected symbol and visible page get priority. Other rows load progressively within request limits. The score counter shows current coverage. Figures may reset as a new five-minute window opens.
- Live moves include a breakout above the previous 20 completed hours or a 2H quantity OI gain above 2%. For the selected contract the browser also checks a gain above 5% over five completed minutes. Live values are provisional. The closed view uses the last full hour and exact OI and account sample times. A positive price return, 2H quantity OI growth strictly above 2% and a global account L/S ratio at or below 0.90 confirm a close. Missing inputs leave the score blank. Funding is separate.
- If the feed cannot start, a dated sample shows 30 historical closes from 2026-12-21 at 14:00 UTC+8. This sample is isolated from current prices. Tab suspension, connectivity and regional exchange access affect coverage. Use the desktop client for persisted events, background alerts and replay.
- Downloads come from GitHub Releases. The page falls back to the repository report, then a local dated copy. Repeat downloads and automatic updates count. No registration or developer analytics are required.

## Run locally

Serve only the web directory and open the displayed port on localhost. The tests compare the 30 archived scores, checks and closing prices to the desktop engine.

```sh
node tests/web.test.js
python3 -m unittest discover -s tests -p test_web_parity.py
python3 -m http.server 8080 --bind 127.0.0.1 --directory web
```

## 中文说明

[行情雷达](https://squeeze-radar-three.vercel.app/?lang=zh) · [整点收盘](https://squeeze-radar-three.vercel.app/?lang=zh#closed) · [下载与统计](https://squeeze-radar-three.vercel.app/?lang=zh#downloads)

### 2026-12-21 20:13 UTC+8 · Open without an installer

- Open the market link on a phone or computer. The Downloads page now offers **Open radar** before the desktop installers, even when release statistics are unavailable.
- Use **Save & share → Copy link** to share the market homepage in the current language. The link leaves out search terms, contract selections and watchlists.
- In Safari on macOS 14 or later, choose **File → Add to Dock → Add** from the market page. Name the shortcut **Squeeze Radar Web**. [Apple guide](https://support.apple.com/en-us/104996)
- The web app still needs a connection and a visible window to refresh. For monitoring after the window closes, use the desktop app. The v0.6.1 desktop installers have not changed.

## 2026-12-21 15:14 北京时间 · 网页预览版

- 搜索合约后按回车，查看 1 分钟、5 分钟、15 分钟或 1 小时的已收盘 K 线。每页显示 30 个合约，自选保存在浏览器内。
- 浏览器直连币安公开接口。合约、价格和费率独立读取。优先加载所选合约和当前页，其他合约按请求频率限制逐步补齐。每次进入新的 5 分钟窗口时，已就绪的评分数量可能暂时下降。
- 盘中异动包括突破此前 20 根已收盘小时线的最高价，或 2 小时数量 OI 增幅超过 2%。所选合约还检查最近 5 根完整分钟线涨幅是否超过 5%。公开版仅在完整 1H 收盘价上涨、2 小时数量 OI 增幅大于 2%、全球账户多空比不高于 0.90 时确认。缺项不打总分。资金费率独立展示。
- 初次连接失败时，显示北京时间 2026-12-21 14:00 的 30 个合约历史收盘样本。浏览器可能暂停后台标签页，持续提醒、事件留存和原始行情复算请使用桌面版。
- 下载页依次读取 GitHub Releases、仓库统计表和带时间的本地快照。重复下载和自动更新都计入次数。网页不需要注册，也没有接入开发者行为统计。
