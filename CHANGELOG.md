# Release notes · 更新日志

Times in UTC+8 · 时间均为北京时间

[Web · Open without installation · 免安装入口与网页更新记录](WEB.md)

## [v0.6.1](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.6.1) · 2026-12-20 22:14

[Windows x64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.6.1/Squeeze-Radar-0.6.1-Windows-x64-Setup.exe) · [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.6.1/Squeeze-Radar-0.6.1-macOS-arm64.dmg)

- Buffer slightly early final candles until the exchange boundary and prioritize missing five-minute taker data.
- Preserve older event snapshots, limit repair requests by contract and keep incomplete evidence pending.

- 收盘包提前抵达时，等到收盘时间再入库。优先补齐最近完整 5 分钟的主动成交数据。
- 按合约限次补采，保留原始事件快照，缺数仍标为待核。

## [v0.6.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.6.0) · 2026-12-20 22:03

[Windows x64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.6.0/Squeeze-Radar-0.6.0-Windows-x64-Setup.exe) · [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.6.0/Squeeze-Radar-0.6.0-macOS-arm64.dmg)

- Significant moves now open the original contract snapshot on Windows and Mac. Routine changes stay in the list.
- Compare price, 5m and 15m quantity OI, taker flow, account positioning, funding and the distance from a 20H high. See the 24-hour return through the last complete hour.
- Depth is sampled separately after an alert. Partial or expired data is labeled. Ranking and confirmation rules are unchanged.
- Combine alerts per contract and stage for 30 minutes. A first confirmed close can still notify after an intrahour move.

- Windows 与 Mac 仅在明显异动时弹窗，点击查看该合约的触发快照。普通变化保留在列表中。
- 新增最近完整 24 小时涨跌、5m 和 15m 数量 OI、主动买卖、账户比变化、费率变化、突破幅度和高点回撤。
- 异动后单独采样盘口，标注时间、部分覆盖与过期状态。保留原评分和收盘确认规则。
- 同合约同阶段 30 分钟去重，盘中异动后仍可独立推送首次收盘确认。

## [v0.5.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.5.0) · 2026-12-20 21:22

[Windows x64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.5.0/Squeeze-Radar-0.5.0-Windows-x64-Setup.exe) · [Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.5.0/Squeeze-Radar-0.5.0-macOS-arm64.dmg)

- Windows x64 joins macOS on the same scanner. The Windows installer adds a tray icon, background alerts and optional launch at sign-in.
- Find contracts across all markets from any tab. Try BTC, BTC/USDT or btc-usdt, move with the arrow keys and press Enter to open the chart.
- Both desktop apps check for newer stable releases on launch. The updater checks the target platform, size and SHA-256. Install this release manually to get the updater.
- The repository now includes a local, unbound single-contract brief formatter, bilingual release notes and aggregate GitHub download counts. No registration or installation telemetry.

- 新增 Windows x64 客户端，与 Mac 共用行情和评分逻辑。支持托盘、后台提醒和可选的登录自启。
- 在任意列表中检索全市场合约。支持 BTC、BTC/USDT 和 btc-usdt，方向键选择，回车打开 K 线。
- 两端启动时默认检查更新，仅接受更高的正式版本，并校验平台、大小和 SHA-256。本次需手动安装。
- 仓库新增未绑定收件人的本地单币简报工具、中英更新日志和 GitHub 下载统计。无需注册，不采集安装信息。

## v0.4.0 · 2026-12-19 17:20

Source only · 仅源码

- Graphite workspace, blue selection, sortable columns, local favorites and aligned turnover, quantity OI and account L/S charts.

- 石墨灰界面、蓝色选中态、表头排序、本机自选和与 K 线对齐的成交额、数量 OI、账户多空比。

## [v0.3.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.3.0) · 2026-12-19 01:20

[Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.3.0/Squeeze-Radar-0.3.0-macOS-arm64.dmg)

- 30 contracts per page and watchlist, larger charts with four intervals and a developer contact link.

- 默认每页及自选均为 30 个合约，新增四周期大图和开发者联系方式。

## [v0.2.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.2.0) · 2026-12-19 01:06

[Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.2.0/Squeeze-Radar-0.2.0-macOS-arm64.dmg)

- Ranked table, card layout, linked charts, keyboard controls and clickable alerts.

- 新增排行与卡片切换、联动图表、键盘操作和可点击提醒。

## [v0.1.0](https://github.com/xiangzhang3/squeeze-radar/releases/tag/v0.1.0) · 2026-12-19 01:05

[Mac arm64](https://github.com/xiangzhang3/squeeze-radar/releases/download/v0.1.0/Squeeze-Radar-0.1.0-macOS-arm64.dmg)

- First Mac client with live market cards, early alerts, hourly replay and local SQLite history.

- 首个 Mac 版，包含实时行情卡片、盘中提醒、整点复算和本机 SQLite 历史记录。
