@echo off
setlocal
cd /d "%~dp0"
py -3 -V >nul 2>&1
if errorlevel 1 (
    python tools\accounts.py
) else (
    py -3 tools\accounts.py
)
if errorlevel 1 pause
