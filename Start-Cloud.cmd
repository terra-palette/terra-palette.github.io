@echo off
setlocal
cd /d "%~dp0cloud"
set "TP_LAUNCH=--open"
if /i "%~1"=="--no-browser" set "TP_LAUNCH=--no-browser"
powershell.exe -NoProfile -NonInteractive -Command "$node=(Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source; if (!$node) { $node=Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' | Where-Object PublisherId -eq '3k8sg7r9htsxt' | Sort-Object Version -Descending | ForEach-Object { Join-Path $_.InstallLocation 'dependencies\node\bin\node.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1 }; if (!$node) { Write-Host 'Node.js 24 required. See guide/CLOUD.md'; exit 1 }; & $node --env-file-if-exists=.env.local server.js $env:TP_LAUNCH; exit $LASTEXITCODE"
if errorlevel 1 pause
