# This installs, launches and uninstalls only on an isolated Windows CI runner.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true') { throw 'Run this check only on GitHub Actions' }
$dest = Join-Path $env:RUNNER_TEMP 'Radar Test 安装'
$setup = (Get-Item 'dist/*-Setup.exe').FullName
function Run-Checked($file,$options) {
    $job = Start-Process -FilePath $file -ArgumentList $options -PassThru
    if (!$job.WaitForExit(90000)) { $job.Kill(); throw "Timeout in $file" }
    if ($job.ExitCode) {
        if (Test-Path "$env:TEMP\Radar-smoke-error.txt") { Get-Content "$env:TEMP\Radar-smoke-error.txt" }
        throw "Exit code $($job.ExitCode) from $file"
    }
}
Run-Checked $setup "/VERYSILENT /NORESTART /SUPPRESSMSGBOXES /DIR=`"$dest`""
try {
    Run-Checked "$dest\SqueezeRadar.exe" '--smoke'
    # Exercise in-place setup over an existing install, preserving user data.
    Run-Checked $setup "/VERYSILENT /NORESTART /SUPPRESSMSGBOXES /DIR=`"$dest`""
    Run-Checked "$dest\SqueezeRadar.exe" '--smoke'
    if (Get-Process -Name 'squeeze-service' -ErrorAction SilentlyContinue) { throw 'Scanner still running after quit' }
} finally {
    Run-Checked "$dest\unins000.exe" '/VERYSILENT /NORESTART /SUPPRESSMSGBOXES'
}
if (Test-Path "$dest\SqueezeRadar.exe") { throw 'Uninstall did not remove the client' }
