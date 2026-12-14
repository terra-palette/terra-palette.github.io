@echo off
setlocal
cd /d "%~dp0"
py -3 -V >nul 2>&1
if not errorlevel 1 (
    py -3 tools\preview.py
    goto done
)
python -V >nul 2>&1
if not errorlevel 1 (
    python tools\preview.py
    goto done
)
echo Please install Python 3 from python.org, then try again.
:done
pause
endlocal
