$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Set-Location (Join-Path $PSScriptRoot '..')
$version = (Get-Content VERSION -Raw).Trim()
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw "Invalid version" }
$desktop = Join-Path $PWD 'build\desktop'
if (Test-Path $desktop) { throw "Use a clean build directory" }
New-Item $desktop -ItemType Directory -Force | Out-Null
dotnet build windows/SqueezeRadar.csproj --configuration Release -p:Version=$version -o $desktop
if ($LASTEXITCODE) { throw 'Desktop compilation failed' }
$nuget = if ($env:NUGET_PACKAGES) { $env:NUGET_PACKAGES } else { "$HOME\.nuget\packages" }
$sdk = Join-Path $nuget 'microsoft.web.webview2\1.0.3537.50'
Copy-Item "$sdk\runtimes\win-x64\native\WebView2Loader.dll" $desktop -Force
Copy-Item "$sdk\LICENSE*" $desktop
Copy-Item LICENSE.accumulation-radar $desktop
python -m PyInstaller -y --log-level WARN --onedir --name squeeze-service --specpath build --workpath build/pywork --distpath build/backend --add-data "$PWD\client;client" --collect-submodules websockets --collect-data certifi radar.py
if ($LASTEXITCODE) { throw 'Worker packaging failed' }
Copy-Item build/backend/squeeze-service "$desktop\service" -Recurse
$iscc = Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'
if (!(Test-Path $iscc)) { $iscc = (Get-Command iscc.exe).Source }
& $iscc /Qp "/DVersion=$version" windows/setup.iss
if ($LASTEXITCODE) { throw 'Installer build failed' }
