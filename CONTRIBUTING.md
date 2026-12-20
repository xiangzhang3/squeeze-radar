# Build and release

Use a clean checkout. Run the Python and JavaScript tests in the README. To preview the interface without exchange traffic, use `python radar.py --offline` while the packaged client is closed. Only the community example belongs here. Keep user databases, credentials, recipient IDs and notification ledgers out of Git.

## Desktop builds

- On Windows x64 use Python 3.12 x64, PowerShell 7.4+, a .NET SDK with the .NET Framework 4.8 targeting pack, [WebView2](https://learn.microsoft.com/microsoft-edge/webview2/get-started/winforms) and Inno Setup 6.3+. The build restores the WebView2 SDK. The hosted Windows job installs the result into a temporary directory, starts the bundled service offline, checks that WebView2 renders the scanner, quits, reinstalls and uninstalls it.
- On an Apple Silicon Mac install Xcode Command Line Tools. The build creates and verifies a locally signed app and disk image.
- Install the Python dependencies and PyInstaller in an active virtual environment.

```sh
python -m pip install -r requirements.txt "pyinstaller>=6.15,<7"
```

Windows PowerShell

```powershell
./windows/build.ps1
```

Mac

```sh
PYTHON="$(which python)" bash mac/build.sh
```

## Publish a version

1. Increment the three-part number in `VERSION` and prepend a record to `changes.json`. Supply UTC+8 time and English and Chinese notes. Put the most important change first. Mention compatibility, migration and known limitations as appropriate.
2. Run `python tools/catalog.py --stamp` and commit the stamped client files with the release. Edit the README through `tools/README.template.md`. The version catalog drives both languages and keeps old links intact.
3. A push to main that changes VERSION builds both platforms. Only after both jobs succeed can the publisher create a new GitHub release at that revision. A release contains both installers, their SHA-256 list and bilingual notes. The publisher does not overwrite published assets. For a failed publish, inspect Actions, fix the cause, then rerun the original release workflow.
4. The catalog job reads published assets back from GitHub and updates README, CHANGELOG and DOWNLOADS on main. It also runs daily at 08:25 UTC+8. Counts include repeated and update downloads. No analytics SDK is bundled.

## Local briefs

`python dot_brief.py preview` shows recent, significant market events without writing to the scanner. Adapters must verify their intended destination independently before binding. The CLI never sends messages. After a verified bind, use claim, then mark each exact event accepted or unknown. Uncertain deliveries are not retried automatically. Only the text field is intended for sharing. Do not commit local state.

## 中文维护说明

使用干净的源码目录，先运行 README 中的测试。Windows 使用 64 位 Python、PowerShell、.NET SDK 和 Inno Setup，Mac 使用 Apple Silicon 和 Xcode 命令行工具。构建命令见上文。

每次发布同步更新 `VERSION` 和 `changes.json`。提供北京时间、中英说明、兼容性与已知限制，首条作为时间线摘要。运行 `python tools/catalog.py --stamp` 后提交。README 正文请编辑 `tools/README.template.md`。

版本号变更合入 main 后，两端构建及测试均通过才发布安装包、校验清单和双语说明。发布后自动回读 GitHub 的真实下载地址和发布时间，更新 README、CHANGELOG 与 DOWNLOADS。北京时间每天 08:25 再核对下载统计。已发布的同名资产不会覆盖。

单币简报工具只在本机生成文本。接收会话需由外部适配器单独核实。不要上传数据库、密钥、收件人或发送状态。
