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

where git >nul 2>nul
if errorlevel 1 (
  echo.
  echo [错误] 没有找到 git，请先安装 Git for Windows：https://git-scm.com/downloads
  echo.
  pause
  exit /b 1
)

netstat -ano | findstr /c:":8123" | findstr "LISTENING" >nul 2>nul
if not errorlevel 1 (
  echo.
  echo [提示] 内容管理服务已经在运行，直接打开页面。
  echo.
  start "" http://127.0.0.1:8123/admin.html
  timeout /t 3 >nul
  exit /b 0
)

echo.
echo 内容管理地址:  http://127.0.0.1:8123/admin.html
echo 编辑、保存、提交和发布都在网页内完成。
echo 停止服务:      关闭本窗口
echo.

python "%~dp0admin_server.py"

echo.
echo [提示] 服务器已退出。如果上方有报错信息，请把它截图或复制下来。
pause
