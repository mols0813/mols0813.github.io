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

echo.
echo 编辑台地址:  http://localhost:8123/admin.html
echo 改完发布:    双击 publish.bat
echo 停止服务:    关闭本窗口
echo.

start "" cmd /c "timeout /t 2 >nul && start http://localhost:8123/admin.html"
python -m http.server 8123 --bind 127.0.0.1
