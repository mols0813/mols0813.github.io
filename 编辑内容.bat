@echo off
chcp 65001 >nul
cd /d "%~dp0"

where python >nul 2>nul
if errorlevel 1 (
  echo.
  echo [错误] 没有找到 Python，请先安装：https://www.python.org/downloads/
  echo.
  pause
  exit /b 1
)

netstat -ano | findstr /c:":8123" | findstr "LISTENING" >nul 2>nul
if not errorlevel 1 (
  echo.
  echo [提示] 编辑台已经在运行了，直接打开页面。
  echo.
  start "" http://localhost:8123/admin.html
  timeout /t 3 >nul
  exit /b 0
)

echo.
echo 编辑台地址:  http://localhost:8123/admin.html
echo 改完发布:    双击 publish.bat
echo 停止服务:    关闭本窗口
echo.

start "" cmd /c "timeout /t 2 >nul && start http://localhost:8123/admin.html"
python -m http.server 8123 --bind 127.0.0.1

echo.
echo [提示] 服务器已退出。如果上方有报错信息，请把它截图或复制下来。
pause
