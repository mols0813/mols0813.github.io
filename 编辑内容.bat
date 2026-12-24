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

REM ---------------------------------------------------------------
REM 启动内容管理服务。Python 会自动挑选可用端口并打开浏览器页面。
REM 如果之前的服务还开着，它会自动改用 8124/8125... 并给出提示。
REM ---------------------------------------------------------------
echo.
echo 正在启动内容管理服务，编辑、保存、提交和发布都在网页内完成。
echo 停止服务: 关闭本窗口
echo.

python "%~dp0admin_server.py"

echo.
echo [提示] 服务器已退出。如果上方有报错信息，请把它截图或复制下来。
pause
