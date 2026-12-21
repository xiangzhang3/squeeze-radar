# Squeeze Radar

**[Open radar in your browser →](https://squeeze-radar-three.vercel.app/)**　·　**[直接打开中文行情 →](https://squeeze-radar-three.vercel.app/?lang=zh)**

Open the link on your phone or computer. No download, registration or exchange keys. Search for a market to see the chart and score.

**Mac shortcut**　In Safari on macOS 14 or later, open the radar and choose **File → Add to Dock → Add**. Use the name **Squeeze Radar Web** to distinguish it from the desktop client. [Apple guide](https://support.apple.com/en-us/104996)

For background alerts and local replay, choose a desktop installer. [Web notes](WEB.md) · [Download statistics](https://squeeze-radar-three.vercel.app/#downloads)

**v0.6.1**　[Windows x64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.6.1/Squeeze-Radar-0.6.1-Windows-x64-Setup.exe) · [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.6.1/Squeeze-Radar-0.6.1-macOS-arm64.dmg)

[All releases](https://github.com/xiangzhang3/squeeze-radar/releases) · [Changelog](CHANGELOG.md) · [Downloads by version](DOWNLOADS.md) · [中文说明](#中文说明)

**Developer** · [Telegram @xiangzhang1](https://t.me/xiangzhang1)

Watch Binance USDT perpetual crypto markets from Windows or Mac. See sudden moves as they happen, then replay a completed hour against its original inputs. The scanner runs locally without registration, exchange credentials or order access.

## Install

**Mac app blocked?** [Open the web radar now](https://squeeze-radar-three.vercel.app/) or [直接打开中文行情](https://squeeze-radar-three.vercel.app/?lang=zh). The v0.6.1 Mac installer is not notarized. If you trust and have verified the download, follow [Apple’s instructions for this app](https://support.apple.com/en-us/102445). Stop if macOS reports damage or malware. Keep system protections enabled.

- **Windows 10/11 x64** · Download the Setup EXE and verify its SHA-256 below. Run the per-user installer. It needs .NET Framework 4.8 and the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Launch at sign-in and a desktop shortcut are optional. Close the window to keep monitoring, double-click the system tray icon to reopen, or choose **Quit** to stop.
- **Apple Silicon, macOS 14+** · Quit the old version, open the DMG and drag Squeeze Radar into Applications. Close the window to keep monitoring. Quit the app to stop.
- **First install** · For an older version without the updater, install the latest package manually. Windows builds are unsigned. Mac builds use local ad hoc signing and are not notarized. Your operating system may block them. Keep system protections enabled. Source instructions are below.

### Launch updates and privacy

After a full quit, the next launch checks the latest stable GitHub Release. Closing and reopening a background window does not count. The desktop app accepts a higher version only when the exact platform package, size and SHA-256 match the GitHub metadata. If offline or verification fails, the current version starts. A successful upgrade reopens the app. The Mac app must be in a writable Applications folder. OS permissions and security prompts still apply. GitHub is the trust source for both the release and its digest. A checksum alone cannot verify publisher identity.

Turn off **Update on launch** in the Windows tray menu or the Mac application menu. Checking and downloading contacts GitHub. The scanner contacts Binance. The software sends no device ID, install event, search history, account details or watchlist to the developer. [Aggregate GitHub counts](DOWNLOADS.md) include upgrades and repeated downloads. They do not measure unique installations.

## Find and compare markets

Press / or Ctrl+K (⌘K on Mac). Search by coin or pair, for example `btc`, `BTC/USDT` or `BTC-USDT`. Suggestions span the loaded markets, even from Watchlist and Moves. Exact matches come first. Select with ↑ and ↓, press Enter to open the chart, or press Esc in the search field to restore the prior list. The table respects its current filter while typing.

Choose **中文** to switch languages. Star a market to change the local watchlist. The initial list and each page contain 30 contracts. The packaged scanner monitors all eligible contracts. Choose 1m, 5m, 15m or 1h to compare up to 24 completed candles. Quantity OI and global account L/S use exact closing samples at 5m and above. Missing intervals remain blank. Select **1H close → Replay** to inspect raw observations.

## Which alerts interrupt me?

Most changes update the list quietly. The desktop apps notify on a breakout above the previous 20 completed hours with qualifying 2H quantity OI, a 5-minute gain above 5%, 2H quantity OI growth of at least 10%, or an adaptive price spike paired with a completed minute gaining at least 0.5% on at least 3× its previous 20-minute average turnover. A newly confirmed hourly close is a separate stage. Each device merges repeated alerts for the same contract and stage for 30 minutes.

Click an alert for its saved snapshot. The regular market row opens a fresh view. Short OI windows end at the same 5-minute observation as 2H OI. The 24-hour return ends at the last complete hour. Taker share uses quote amounts over five complete minutes. Missing inputs stay pending. Funding and account positioning are independent. The saved order book uses up to 100 levels per side, sampled after an alert. Amounts inside ±0.1% of the midpoint are in USDT. A ≥ sign marks partial coverage. Snapshots older than five seconds expire. Displayed depth does not guarantee fills. These extra fields do not change scoring.

## Release history

Times are UTC+8. A source-only row shows its source update time. Installer rows use the GitHub publication time.

| Updated | Version | Download | Highlights |
| --- | --- | --- | --- |
| 2026-12-20 22:14 | [v0.6.1](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.6.1) | [Windows x64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.6.1/Squeeze-Radar-0.6.1-Windows-x64-Setup.exe) · [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.6.1/Squeeze-Radar-0.6.1-macOS-arm64.dmg) | Buffer slightly early final candles until the exchange boundary and prioritize missing five-minute taker data. |
| 2026-12-20 22:03 | [v0.6.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.6.0) | [Windows x64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.6.0/Squeeze-Radar-0.6.0-Windows-x64-Setup.exe) · [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.6.0/Squeeze-Radar-0.6.0-macOS-arm64.dmg) | Significant moves now open the original contract snapshot on Windows and Mac. Routine changes stay in the list. |
| 2026-12-20 21:22 | [v0.5.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.5.0) | [Windows x64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.5.0/Squeeze-Radar-0.5.0-Windows-x64-Setup.exe) · [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.5.0/Squeeze-Radar-0.5.0-macOS-arm64.dmg) | Windows x64 joins macOS on the same scanner. The Windows installer adds a tray icon, background alerts and optional launch at sign-in. |
| 2026-12-19 17:20 | v0.4.0 | Source only | Graphite workspace, blue selection, sortable columns, local favorites and aligned turnover, quantity OI and account L/S charts. |
| 2026-12-19 01:20 | [v0.3.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.3.0) | [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.3.0/Squeeze-Radar-0.3.0-macOS-arm64.dmg) | 30 contracts per page and watchlist, larger charts with four intervals and a developer contact link. |
| 2026-12-19 01:06 | [v0.2.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.2.0) | [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.2.0/Squeeze-Radar-0.2.0-macOS-arm64.dmg) | Ranked table, card layout, linked charts, keyboard controls and clickable alerts. |
| 2026-12-19 01:05 | [v0.1.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.1.0) | [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.1.0/Squeeze-Radar-0.1.0-macOS-arm64.dmg) | First Mac client with live market cards, early alerts, hourly replay and local SQLite history. |

## Signals and data

- **Live** · New highs over 20 completed hours, quantity OI jumps, unusual turnover and adaptive 1, 5 and 15-minute price moves are provisional. A 5-minute gain over 5% can also trigger an alert independently.
- **1H close** · The community example requires a positive hour, more than 2% growth in quantity OI over two hours and a global long/short account ratio at or below 0.90. Funding is independent. Missing inputs keep the result unknown.
- **Rank** · The three checks contribute 15, 30 and 15 points. Turnover at least twice the preceding 20-hour average and a breakout contribute 20 each. A missing scoring input leaves the total blank. A score does not predict returns or establish that a squeeze occurred.

The public [REST](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/market-data) and [WebSocket](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/ws-streams/market) feeds take several minutes to warm up. Sleep, logout and connectivity loss interrupt coverage. The scanner attempts backfill on reconnect. Keep the read-only interface on 127.0.0.1:18745. The database lives at `%LOCALAPPDATA%\Squeeze Radar Community\market.db` or `~/Library/Application Support/Squeeze Radar Community/market.db`.

## Run and build

Quit the desktop app first. Use Python 3.12 and Node.js 22+ for tests. In a virtual environment run the commands below. Omit `--watch` to monitor the entire eligible market. Open [the local client](http://127.0.0.1:18745/signals).

```sh
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
node tests/search.test.js
python radar.py --watch
```

The optional source command `python dot_brief.py preview` formats significant events from the local database. It uses a ten-minute freshness window. A separate adapter can reserve messages with a 30-minute cooldown per symbol and stage. The repository ships without a recipient or messaging connection. [Build and release guide](CONTRIBUTING.md).

## Verify downloads

Compare the full hash with `Get-FileHash -Algorithm SHA256 .\Squeeze-Radar-0.6.1-Windows-x64-Setup.exe` in PowerShell or `shasum -a 256 ~/Downloads/Squeeze-Radar-0.6.1-macOS-arm64.dmg` on Mac, adjusting the file name for your version.

```text
e6b99b56897900674d0e5e5b8bb6aab6110c5fbb4657c2df90b96f75f997e3ec  Squeeze-Radar-0.6.1-Windows-x64-Setup.exe
7e51b8931852721046ca65bfb77d7a7f6201e463f1a866ea0937917ffe6ef1bc  Squeeze-Radar-0.6.1-macOS-arm64.dmg
79563302c51f6444bdc6c5497bfe5caf9fb0b6d98d855d4dc4bd882ddcc9bdae  Squeeze-Radar-0.6.0-Windows-x64-Setup.exe
1db74daad68bdeee24dc975c976b1b57ca7aceb5af92df87ccb1fc50517f6a38  Squeeze-Radar-0.6.0-macOS-arm64.dmg
9c28b5dc465307dc01940c263083e587651ae19b1a9503bee7b08a8957d37939  Squeeze-Radar-0.5.0-Windows-x64-Setup.exe
42659dba9a48115ada330ab13dc8a3f413b4a874b8cb28d548943df2acb5277e  Squeeze-Radar-0.5.0-macOS-arm64.dmg
687f48c95d1a7c1cdb74bebfb1029ff78995f5286f907ece42071930e76b758c  Squeeze-Radar-0.3.0-macOS-arm64.dmg
474221340884f25417656d8617f2d62f3c436c173e60e3b8e775ce742606b97f  Squeeze-Radar-0.2.0-macOS-arm64.dmg
c9a1b36f8423743f5d63dd27ecaab62e7113f38142f7877241b6612a5f082836  Squeeze-Radar-0.1.0-macOS-arm64.dmg
```

## 中文说明

**[打开行情，无需安装 →](https://squeeze-radar-three.vercel.app/?lang=zh)**

手机或电脑点开即可查看行情，搜索合约就能看 K 线和评分。无需注册或交易密钥。

**Mac 用户**　在 macOS 14 或更高版本中，用 Safari 打开上面的行情链接，选择「文件 → 添加到程序坞 → 添加」。建议命名为「Squeeze Radar Web」，方便和桌面版区分。[Apple 操作说明](https://support.apple.com/zh-cn/104996)

只在需要关窗后继续监控、接收提醒或本地复盘时安装桌面版。[网页说明与更新](WEB.md#中文说明) · [下载与统计](https://squeeze-radar-three.vercel.app/?lang=zh#downloads)

**v0.6.1**　[Windows x64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.6.1/Squeeze-Radar-0.6.1-Windows-x64-Setup.exe) · [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.6.1/Squeeze-Radar-0.6.1-macOS-arm64.dmg)

[全部版本](https://github.com/xiangzhang3/squeeze-radar/releases) · [更新日志](CHANGELOG.md) · [各版下载次数](DOWNLOADS.md) · [开发者 Telegram @xiangzhang1](https://t.me/xiangzhang1)

轧空雷达在本机监控币安 USDT 本位加密永续合约。无需注册或交易密钥，不下单。首次启动需要几分钟补采。默认自选和每页各 30 个，后台持续扫描所有符合条件的合约。

### 安装与更新

**Mac 提示「已阻止」时**，可以直接[打开免安装版](https://squeeze-radar-three.vercel.app/?lang=zh)。v0.6.1 尚未通过 Apple 公证。如果已核对安装包、信任来源，且只提示无法验证开发者或无法检查，可以按 [Apple 官方说明](https://support.apple.com/zh-cn/102445) 在「系统设置 → 隐私与安全性」核对 Squeeze Radar，再为这一款应用点「仍要打开」。如果提示已损坏或有恶意软件，请停止安装。

- **Windows 10/11 x64**　核对上方 SHA-256 后运行 Setup.exe。需要 .NET Framework 4.8 和 [WebView2 运行时](https://developer.microsoft.com/microsoft-edge/webview2/)。可选登录时自动启动。关窗口后继续监控，双击托盘图标重新打开，右键选择 **Quit** 完全退出。
- **Mac**　适用 Apple Silicon、macOS 14 及以上。先退出旧版，将 DMG 中的应用拖到“应用程序”。Windows 版未签名，Mac 版仅本地签名、未经 Apple 公证。系统可能阻止打开，请保留系统安全保护。
- **v0.5.0 起支持启动更新**　没有更新器的旧版本需手动安装最新版。以后完全退出再打开，默认向 GitHub 检查正式版。只有版本更高、平台匹配、大小和 SHA-256 校验通过才安装并重开。离线或校验失败继续用原版。关闭窗口后再打开不触发更新。Mac 安装位置需可写。系统权限和安全提示仍然有效。校验值和软件包均来自 GitHub，哈希不能单独证明发布者身份。
- **隐私**　可在 Windows 托盘或 Mac 应用菜单中取消勾选 **Update on launch**。行情来自币安，更新请求访问 GitHub。客户端不向开发者上报设备标识、安装事件、搜索记录、账户信息或自选。GitHub 下载统计包含重复下载和自动更新，无法代表安装人数。

### 使用

界面默认英文，点击右上角 **中文** 切换。按 /、Ctrl+K 或 ⌘K 搜索，支持 BTC、BTC/USDT、btc-usdt 等写法。候选覆盖当前加载的全市场，精确匹配优先。↑ ↓ 选择，回车展开 K 线，在搜索框按 Esc 恢复原列表。点击星标维护本机自选。

支持 1m、5m、15m、1h 四个周期，最多显示 24 根完整 K 线。5m 及以上可查看同窗数量 OI 和全球账户多空比。缺数保留空位。点击 **1H 收盘 → 收盘复算** 核对原始数据。

公开示例以小时价涨、两小时数量 OI 增幅严格大于 2%、全球账户多空比不高于 0.90 为收盘确认条件。盘中异动标为未确认，资金费率独立展示，评分仅供排序。休眠、注销、断网会中断采集。源码附带单币简报预览工具，无预设收件人或外发连接。[构建及发布说明](CONTRIBUTING.md)。

### 哪些变化会弹窗

日常变化只刷新列表。盘中提醒包括突破前 20 根完整小时线高点且 2H 数量 OI 达标、5 分钟涨幅严格超过 5%、2H 数量 OI 增幅达到 10%，以及短时涨速达到单币门槛同时放量。放量要求上一完整分钟涨幅至少 0.5%，成交额至少为此前 20 分钟均值的 3 倍。每台设备按合约和阶段去重 30 分钟。首次收盘确认可另发。

点击提醒打开触发时的快照，点普通行情行查看当前数据。短周期 OI 和 2H 数量 OI 共用统计端点。24H 涨跌截至最近完整小时。主动买入占比按最近五根完整分钟线的成交金额计算。盘口在提醒后限频采样，两侧各最多 100 档，显示距中间价 ±0.1% 的挂单额。≥ 表示下限，超过 5 秒标为过期。挂单随时可能变化，不能保证成交。扩展字段不改变分数或收盘条件。

### 版本时间线

时间均为北京时间。安装包用 GitHub 发布时间，仅源码版本用代码更新时间。

| 更新时间 | 版本 | 下载 | 主要变化 |
| --- | --- | --- | --- |
| 2026-12-20 22:14 | [v0.6.1](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.6.1) | [Windows x64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.6.1/Squeeze-Radar-0.6.1-Windows-x64-Setup.exe) · [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.6.1/Squeeze-Radar-0.6.1-macOS-arm64.dmg) | 收盘包提前抵达时，等到收盘时间再入库。优先补齐最近完整 5 分钟的主动成交数据。 |
| 2026-12-20 22:03 | [v0.6.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.6.0) | [Windows x64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.6.0/Squeeze-Radar-0.6.0-Windows-x64-Setup.exe) · [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.6.0/Squeeze-Radar-0.6.0-macOS-arm64.dmg) | Windows 与 Mac 仅在明显异动时弹窗，点击查看该合约的触发快照。普通变化保留在列表中。 |
| 2026-12-20 21:22 | [v0.5.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.5.0) | [Windows x64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.5.0/Squeeze-Radar-0.5.0-Windows-x64-Setup.exe) · [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.5.0/Squeeze-Radar-0.5.0-macOS-arm64.dmg) | 新增 Windows x64 客户端，与 Mac 共用行情和评分逻辑。支持托盘、后台提醒和可选的登录自启。 |
| 2026-12-19 17:20 | v0.4.0 | 仅源码 | 石墨灰界面、蓝色选中态、表头排序、本机自选和与 K 线对齐的成交额、数量 OI、账户多空比。 |
| 2026-12-19 01:20 | [v0.3.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.3.0) | [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.3.0/Squeeze-Radar-0.3.0-macOS-arm64.dmg) | 默认每页及自选均为 30 个合约，新增四周期大图和开发者联系方式。 |
| 2026-12-19 01:06 | [v0.2.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.2.0) | [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.2.0/Squeeze-Radar-0.2.0-macOS-arm64.dmg) | 新增排行与卡片切换、联动图表、键盘操作和可点击提醒。 |
| 2026-12-19 01:05 | [v0.1.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.1.0) | [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.1.0/Squeeze-Radar-0.1.0-macOS-arm64.dmg) | 首个 Mac 版，包含实时行情卡片、盘中提醒、整点复算和本机 SQLite 历史记录。 |
