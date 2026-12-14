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
"%VENV%" -c "import PIL; assert PIL.__version__=='12.2.0'" >nul 2>&1
if not errorlevel 1 goto run
echo 正在为本项目安装图片处理依赖 Pillow，需要联网。
"%VENV%" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto failed
:run
"%VENV%" tools\update_assets.py
if errorlevel 1 pause
exit /b
:failed
echo 初始化失败。请检查 Python 3.11 或以上版本、网络和 guide\UPDATES.md。
pause
exit /b 1
