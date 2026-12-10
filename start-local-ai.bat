@echo off
setlocal
cd /d "%~dp0"
docker compose version >nul 2>&1
if errorlevel 1 (
  echo Install and start Docker Desktop with Compose first.
  pause
  exit /b 1
)
docker info >nul 2>&1
if errorlevel 1 (
  echo Docker is not running. Start Docker Desktop and try again.
  pause
  exit /b 1
)
echo Preparing local AI model. First download requires internet and disk space.
docker compose stop aircraft ollama
if errorlevel 1 goto fail
docker compose --profile setup run --rm --no-deps model-setup
if errorlevel 1 goto fail
echo Starting AirCraft locally...
docker compose up -d --build --wait --wait-timeout 180
if errorlevel 1 goto fail
start "" "http://127.0.0.1:8765/studio.html"
echo AirCraft is running. Use docker compose down to stop it.
pause
exit /b 0
:fail
echo Setup failed. Check docker compose logs and available RAM/disk space.
pause
exit /b 1
