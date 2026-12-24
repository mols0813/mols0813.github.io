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
REM    注册失败不影响使用，忽略即可
REM ---------------------------------------------------------------
python "%~dp0register_protocol.py" >nul 2>nul
if errorlevel 1 (
  echo [提示] 协议注册未成功（可能需要管理员权限），不影响直接使用。
) else (
  echo [完成] 已注册 jadepage://edit，网页上可直接唤起编辑台。
)

REM ---------------------------------------------------------------
REM 2) 幂等启动：已在运行就直接开页面
REM ---------------------------------------------------------------
netstat -ano | findstr /c:":8123" | findstr "LISTENING" >nul 2>nul
if not errorlevel 1 (
  echo.
  echo [提示] 内容管理已在运行，正在打开页面...
  echo.
  start "" http://127.0.0.1:8123/admin.html
  timeout /t 2 >nul
  exit /b 0
)

echo.
echo 正在启动内容管理服务，编辑、保存、发布都在网页内完成。
echo 关闭本窗口即可停止服务。
echo.
start "" cmd /c "timeout /t 2 >nul && start http://127.0.0.1:8123/admin.html"
python "%~dp0admin_server.py"
