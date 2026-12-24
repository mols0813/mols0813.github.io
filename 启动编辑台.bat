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

REM ---------------------------------------------------------------
REM 1) 尝试注册 jadepage://edit 协议，让网页能一键唤起本工具
REM ---------------------------------------------------------------
python "%~dp0register_protocol.py" >nul 2>nul

REM ---------------------------------------------------------------
REM 2) 启动服务。Python 脚本会自己选择可用端口并打开浏览器，
REM    所以这里不再猜测端口。
REM ---------------------------------------------------------------
echo.
echo 正在启动内容管理服务，编辑、保存、发布都在网页内完成。
echo 关闭本窗口即可停止服务。
echo.
python "%~dp0admin_server.py"

echo.
echo [提示] 服务已退出。
pause
