@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
set "PYTHONUTF8=1"
set "VENV=.venv\Scripts\python.exe"
if exist "%VENV%" goto ready
echo 首次使用将创建项目专用 .venv 环境。
py -3 -V >nul 2>&1
if errorlevel 1 (
    python -m venv .venv
) else (
    py -3 -m venv .venv
)
if errorlevel 1 goto failed
:ready
"%VENV%" -c "import sys; sys.exit(sys.version_info < (3,11))"
if errorlevel 1 goto failed
"%VENV%" tools\update_assets.py --check-deps >nul 2>&1
if not errorlevel 1 goto run
echo 正在按 requirements.txt 为本项目安装或升级 Pillow，可能需要联网。
"%VENV%" -m pip install --disable-pip-version-check --only-binary=:all: -r requirements.txt
if errorlevel 1 goto failed
:run
"%VENV%" tools\update_assets.py
if errorlevel 1 goto failed
exit /b 0
:failed
echo 初始化失败。请检查 Python 3.11 或以上版本、网络和 guide\UPDATES.md。
pause
exit /b 1
