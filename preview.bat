@echo off
cd /d "%~dp0"

where python >nul 2>nul
if errorlevel 1 (
  echo.
  echo Python not found.
  echo Install Python from https://www.python.org/downloads/ and run this file again.
  echo.
  pause
  exit /b 1
)

echo.
echo Preview:  http://localhost:8000
echo Stop:     close this window
echo.

start "" cmd /c "timeout /t 2 >nul && start http://localhost:8000"
python -m http.server 8000
