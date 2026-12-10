@echo off
cd /d "%~dp0"
if not exist js\vendor\vanta.net.min.js (
  where npm >nul 2>nul
  if not errorlevel 1 (
    call npm install --omit=dev --ignore-scripts --no-audit --no-fund --no-package-lock
    if not errorlevel 1 call npm run motion:install
  )
)
where py >nul 2>nul
if %errorlevel% equ 0 (py -3 server.py) else (python server.py)
pause
