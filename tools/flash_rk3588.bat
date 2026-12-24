@echo off
chcp 65001 >nul
REM ============================================================
REM RK3588 批量烧录脚本
REM 依赖：RKDevTool v3.28（默认安装到 D:\wuyulong\OTG_RK3588）
REM 用法：把固件包放到 firmware\ 目录，修改下面的变量后运行
REM ============================================================

set "RKTOOL=D:\wuyulong\OTG_RK3588\RKDevTool_v3.28_for_window\RKDevTool.exe"
set "LOADER=D:\wuyulong\OTG_RK3588\RKDevTool_v3.28_for_window\bin\rkloader.exe"
set "FIRMWARE_DIR=%~dp0firmware"
set "RETRY=2"

if not exist "%RKTOOL%" (
  echo [错误] 找不到 RKDevTool：%RKTOOL%
  echo 请修改脚本顶部的 RKTOOL 路径，或把脚本放到 RKDevTool 目录旁运行。
  pause
  exit /b 1
)

if not exist "%FIRMWARE_DIR%" (
  echo [错误] 找不到固件目录：%FIRMWARE_DIR%
  echo 请新建该目录并放入 .img 固件包与 update.img(Parameter.txt)。
  pause
  exit /b 1
)

echo.
echo ==== RK3588 批量烧录 ====
echo 工具: %RKTOOL%
echo 固件: %FIRMWARE_DIR%
echo 请将设备进入 Loader 模式（短按/按住 recovery 键上电）
echo.

set /p COUNT=待烧录设备数量（多台请用 2 台以上，先接好第一台）:
if "%COUNT%"=="" set "COUNT=1"

for /L %%i in (1,1,%COUNT%) do (
  echo.
  echo ---- 第 %%i / %COUNT% 台 ----
  set /p READY=接好设备后按回车继续:
  set ATTEMPT=0
  :retry_loop
  set /a ATTEMPT+=1
  echo   正在烧录（尝试 %%ATTEMPT%%/%RETRY%）...
  "%RKTOOL%" -run "%FIRMWARE_DIR%\update.img"
  if errorlevel 1 (
    if %%ATTEMPT%% lss %RETRY% (
      echo   烧录失败，2 秒后重试...
      timeout /t 2 >nul
      goto retry_loop
    )
    echo   [失败] 第 %%i 台烧录未成功，请检查连接后手动重试。
  ) else (
    echo   [成功] 第 %%i 台烧录完成。
  )
)

echo.
echo ==== 批量烧录结束 ====
pause
